'use strict';

// Execute the complete production GetMessage fetch, USER timer scan, message
// predicates, shared ring enqueue/read, and MSG tail. Unrelated message sources
// are disabled at explicit imports; window metadata and locks are synchronous
// seams. Host wake/re-entry is driven explicitly, not an actual event loop.
// LIMIT cases characterize existing unfiltered queue reads, not compliance.
// This does not compile/instantiate the application module.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {imports: sourceImports, compileFixture} = require('./message-source-fixture.cjs');
const root = path.resolve(__dirname, '..');
const TABLE = 4096, SHARED = 8192, MSG = 1024, REGS = 512;
const QUEUES = 16384, STRIDE = 1040, FLAGS = 40000;
const A = 0x10001, B = 0x20001, CHILD = 0x30001, FOREIGN = 0x40001;
const groups = {
  'src/09a5-handlers-window.wat': ['handle_GetMessageA_fetch'],
  'src/09a-handlers.wat': ['shared_post_queue_read', 'timer_check_due', 'timer_consume_due_tick',
    'message_hwnd_matches', 'shared_post_queue_matches', 'thread_msg_queue_addr',
    'thread_msg_input_flags_addr', 'shared_post_queue_enqueue', 'shared_post_queue_enqueue_flags','shared_post_queue_enqueue_observed',
    'shared_post_queue_peek', 'shared_post_queue_peek_tid', 'shared_post_queue_peek_tid_raw',
    'shared_input_queue_peek', 'shared_post_queue_peek_tid_select', 'shared_post_queue_peek_tid_token', 'menu_post_target_disabled'],
  'src/10-helpers.wat': ['msg_store_input_tail', 'post_queue_push', 'post_queue_push_flags','post_queue_push_flags_observed','user_queue_retain_input'],
  'src/09c0-window-table.wat': ['wnd_is_child'],
};
function closure(overrides = {}) {
  const functions = Object.entries(groups).flatMap(([file, names]) => {
    const source = overrides[file] ?? fs.readFileSync(path.join(root, file), 'utf8');
    const extra = file === 'src/09a-handlers.wat' && source.includes('(func $timer_check_due_filtered ')
      ? ['timer_check_due_filtered'] : [];
    return [...names, ...extra].map(name => sourceFunction(source, name));
  }).join('\n');
  const globals = [...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m => m[1]))];
  const values = {TIMER_TABLE:TABLE, TIMER_SHARED:SHARED, TIMER_MAX:16, TIMER_ENTRY_SIZE:20,
    reg_base:REGS, current_thread_id:1, THREAD_MSG_QUEUES:QUEUES,
    THREAD_MSG_QUEUES_HIGH:QUEUES + 8 * STRIDE, THREAD_MSG_QUEUE_STRIDE:STRIDE,
    THREAD_MSG_QUEUE_MAX:64, THREAD_MSG_INPUT_FLAGS:FLAGS, MAX_WINDOWS:64,
    USER_QUEUE_FLAG_INPUT:1, USER_QUEUE_FLAG_MENU:2, last_msg_pos_x:23, last_msg_pos_y:45};
  const wat = `(memory 1 1 shared) (export "memory" (memory 0))
    ${sourceImports(functions, new Set(Object.values(groups).flat().concat('timer_check_due_filtered')), overrides)}
    ${globals.map(n => `(global $${n} (mut i32) (i32.const ${values[n] ?? 0}))`).join('\n')}
    ${functions}
    (export "get" (func $handle_GetMessageA_fetch))
    (export "enqueue" (func $shared_post_queue_enqueue))
    ${["yield_reason","yield_flag","steps","message_wait_msg_ptr"].map(n=>`(export "${n}" (global $${n}))`).join("\n")}
    (export "poll" (func $timer_check_due))
    (export "thread" (global $current_thread_id))`;
  return {wat, bytes:compileFixture(wat)};
}

function fixture(module) {
  let e, depth = 0, clock = 1150, mm = 0, mmConsumed = 0, late = null;
  const calls = {}, idleScopes = [];
  const read = p => new DataView(e.memory.buffer).getUint32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setUint32(p, v, true);
  // Observation epochs are outside this isolated selector; the actual
  // WaitMessage/newness path is exercised by test-waitmessage-new-work.js.
  const disabled=new Set(['user_queue_observe_posts','user_queue_observe','user_queue_input_arrived','user_queue_post_arrived','vsock_pump','tme_poll','native_user_event','host_check_input',
    'host_check_input_token','host_check_input_lparam','input_route_to_owner','keyboard_hook_from_queue',
    'paint_select_next_dirty','host_input_pump_idle','peek_spin_step',
    'mm_timer_thread_owned','ctrl_style_disabled']);
  const impl = {
    host_input_pump_idle:(...scope)=>{assert.equal(depth,0);idleScopes.push(scope);},
    gs32:write, gl32:read, g2w:p=>p,
    paint_drain_native_control_paints:()=>{if(late){const f=late;late=null;f();}return 0;},
    host_get_ticks:() => { assert.equal(depth,0,'clock outside LOCK_WND'); return clock; },
    lock_wnd_acquire:() => { assert.equal(depth,0); depth++; },
    lock_wnd_release:() => { assert.equal(depth,1); depth--; },
    wnd_get_thread:h => h === FOREIGN ? 2 : h ? 1 : 0,
    wnd_table_find:h => [A,B,CHILD,FOREIGN].includes(h) ? 0 : -1,
    wnd_get_style:h => h === CHILD ? 0x40000000 : 0,
    wnd_get_parent:h => h === CHILD ? B : 0,
    mm_timer_due_slot:() => mm,
    mm_timer_consume_slot:() => { mmConsumed++; mm = 0; },
  };
  const seam = Object.fromEntries(WebAssembly.Module.imports(module).map(({name:n}) => [n, (...args) => {
    calls[n] = (calls[n] || 0) + 1;
    if (impl[n]) return impl[n](...args);
    assert.ok(disabled.has(n), `unexpected seam ${n}`);
    return 0;
  }]));
  e = new WebAssembly.Instance(module, {seam}).exports;
  function row(i, hwnd, id, owner = 1) {
    [hwnd,id,1000,0,0x12340000 + id].forEach((v,j)=>write(TABLE + i*20 + j*4,v));
    write(SHARED + 16 + i*4,owner);
  }
  const message = () => Array.from({length:7},(_,i)=>read(MSG+i*4));
  return {e,calls,idleScopes,read,write,row,message,
    last:i=>read(TABLE+i*20+12), count:(tid=1)=>read(QUEUES+(tid-1)*STRIDE),
    clock:v=>{clock=v;}, thread:v=>{e.thread.value=v;},
    clear:i=>{write(TABLE+i*20,0);write(TABLE+i*20+4,0);},
    mm:()=>{mm=10000; [9,100,0x9876,0x7777].forEach((v,i)=>write(mm+i*4,v));},
    mmConsumed:()=>mmConsumed,
    late:fn=>{late=fn;},
    get:(hwnd,min,max,reenter=false)=>{
      write(REGS,0xdead);write(REGS+16,2048);write(2048,0x9999);
      if(!reenter)new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);
      e.yield_flag.value=0;e.yield_reason.value=0;e.steps.value=123;
      e.get(MSG,hwnd,min,max,0,0);
      assert.equal(depth,0); assert.equal(read(REGS+16),e.yield_flag.value?2048:2068,'pending stack or stdcall cleanup');
      return read(REGS);
    },
  };
}

function run(artifacts, overrides) {
  const {wat,bytes}=closure(overrides), module=new WebAssembly.Module(bytes), cases=[];
  const check=(name,fn)=>{try {fn();cases.push({name,pass:true});}
    catch(e){cases.push({name,pass:false,error:e.stack});}};
  const fresh=()=>fixture(module);
  const sentinel=Array(7).fill(0xa5a5a5a5);
  const snapshot=f=>({timers:Buffer.from(new Uint8Array(f.e.memory.buffer,TABLE,16*20)),
    owners:Buffer.from(new Uint8Array(f.e.memory.buffer,SHARED,128)),
    queue:Buffer.from(new Uint8Array(f.e.memory.buffer,QUEUES,8*STRIDE)),
    flags:Buffer.from(new Uint8Array(f.e.memory.buffer,FLAGS,8*64*4))});
  const blocked=f=>{
    assert.equal(f.e.yield_flag.value,1);assert.equal(f.e.yield_reason.value,7);
    assert.equal(f.e.message_wait_msg_ptr.value,MSG);assert.equal(f.e.steps.value,0);
    assert.equal(f.read(REGS),0xdead,'pending call must not fabricate BOOL');
    assert.deepEqual(f.message(),sentinel,'no excluded MSG writes');
  };
  const delivered=(f,hwnd,id)=>{
    assert.equal(f.e.yield_flag.value,0);assert.equal(f.read(REGS),1);
    assert.deepEqual(f.message(),[hwnd,0x113,id,0x12340000+id,1150,23,45]);
    assert.equal(f.count(),0,'GetMessage consumes directly without queue generation');
  };
  for(const [label,min,max] of [['exact',0x113,0x113],['inclusive lower',0x113,0x120],
    ['inclusive upper',0x100,0x113],['containing',0x100,0x120],['all',0,0]]) {
    check(`two due HWNDs ${label}: B selected, excluded A unchanged, later A included`,()=>{
      const f=fresh();f.row(0,A,2);f.row(1,B,4);
      const a=Buffer.from(new Uint8Array(f.e.memory.buffer,TABLE,20));
      assert.equal(f.get(B,min,max),1);delivered(f,B,4);
      assert.deepEqual(Buffer.from(new Uint8Array(f.e.memory.buffer,TABLE,20)),a);
      assert.equal(f.last(1),1000);
      assert.equal(f.get(A,0x113,0x113),1);delivered(f,A,2);assert.equal(f.last(0),1000);
      f.get(0,0x113,0x113);blocked(f);
    });
  }
  for(const [label,hwnd,min,max] of [['excluded HWND',B,0x113,0x113],
    ['thread-only excludes windows',-1,0x113,0x113],['below WM_TIMER',0,0x100,0x112],
    ['above WM_TIMER',0,0x114,0x120],['min zero max below',0,0,0x112],
    ['keyboard range',0,0x100,0x108],['child does not admit parent',CHILD,0x113,0x113]]) {
    check(`${label}: block/re-enter unchanged then include`,()=>{
      const f=fresh();f.row(0,A,2);if(hwnd===CHILD){f.clear(0);f.row(0,B,2);}
      const initial=snapshot(f);
      f.get(hwnd,min,max);blocked(f);assert.deepEqual(snapshot(f),initial);
      f.get(hwnd,min,max,true);blocked(f);assert.deepEqual(snapshot(f),initial);
      assert.deepEqual(f.idleScopes,[[1,hwnd,min,max],[1,hwnd,min,max]],'empty acknowledgements preserve exact query scope');
      f.get(0,0,0,true);delivered(f,hwnd===CHILD?B:A,2);assert.equal(f.last(0),1000);
    });
  }
  check('parent admits due child after excluded unrelated HWND',()=>{
    const f=fresh();f.row(0,A,2);f.row(1,CHILD,4);
    f.get(B,0x113,0x113);delivered(f,CHILD,4);assert.equal(f.last(0),0);
  });
  check('same filtered call stays pending until matching timer exists on re-entry',()=>{
    const f=fresh();f.row(0,A,2);const initial=snapshot(f);
    f.get(B,0x113,0x113);blocked(f);assert.deepEqual(snapshot(f),initial);
    f.get(B,0x113,0x113,true);blocked(f);assert.deepEqual(snapshot(f),initial);
    f.row(1,B,4);f.get(B,0x113,0x113,true);delivered(f,B,4);
    assert.equal(f.last(0),0);assert.equal(f.last(1),1000);
  });
  check('window filter excludes NULL timer and unrelated HWND before matching B',()=>{
    const f=fresh();f.row(0,0,2);f.row(1,A,4);f.row(2,B,6);
    f.get(B,0x113,0x113);delivered(f,B,6);assert.equal(f.last(0),0);assert.equal(f.last(1),0);
    f.get(-1,0x113,0x113);delivered(f,0,2);
  });
  check('-1 admits NULL timer only; later NULL filter admits window timer',()=>{
    const f=fresh();f.row(0,A,2);f.row(1,0,4);
    f.get(-1,0x113,0x113);delivered(f,0,4);assert.equal(f.last(0),0);
    f.get(0,0,0);delivered(f,A,2);
  });
  check('NULL filter includes window and NULL timers in table order',()=>{
    const f=fresh();f.row(0,A,2);f.row(1,0,4);f.get(0,0,0);delivered(f,A,2);
    f.get(0,0,0);delivered(f,0,4);
  });
  check('wrong-thread timers untouched; owner can subsequently consume',()=>{
    const f=fresh();f.row(0,FOREIGN,2,2);f.row(1,0,4,2);const initial=snapshot(f);
    f.get(0,0x113,0x113);blocked(f);assert.deepEqual(snapshot(f),initial);
    f.thread(2);f.get(0,0x113,0x113);delivered(f,FOREIGN,2);
    f.get(-1,0x113,0x113);delivered(f,0,4);
  });
  check('unfiltered empty wait pumps idle and preserves pending stack/MSG',()=>{
    const f=fresh();f.get(0,0,0);blocked(f);assert.equal(f.calls.host_input_pump_idle,1);
    f.row(0,A,2);f.get(0,0,0,true);delivered(f,A,2);
  });
  check('legacy two-arg timer helper remains unfiltered non-consuming',()=>{
    const f=fresh();f.row(0,A,2);assert.equal(f.e.poll(MSG,0),1);
    assert.equal(f.message()[0],A);assert.equal(f.last(0),0);assert.equal(f.count(),0);
  });
  check('WM_TIMER range excludes internal MM fallback; subsequent internal range consumes',()=>{
    const f=fresh();f.mm();f.get(0,0x113,0x113);blocked(f);assert.equal(f.mmConsumed(),0);
    f.get(0,0x7ff0,0x7ff0);assert.equal(f.message()[1],0x7ff0);assert.equal(f.mmConsumed(),1);
  });
  check('actual early queue read precedes timer generation',()=>{
    const f=fresh();f.row(0,A,2);
    assert.equal(f.e.enqueue(A,0x113,8,0x8888),1);assert.equal(f.count(),1);
    f.get(0,0,0);assert.equal(f.message()[2],8);assert.equal(f.count(),0);assert.equal(f.last(0),0);
    f.get(0,0,0);delivered(f,A,2);
  });
  check('actual late queue fallback after excluded due timer',()=>{
    const f=fresh();f.row(0,A,2);
    f.late(()=>{assert.equal(f.e.enqueue(B,0x400,8,0x8888),1);});
    f.get(B,0x400,0x400);assert.equal(f.message()[0],B);assert.equal(f.message()[1],0x400);
    assert.equal(f.read(REGS),1);assert.equal(f.last(0),0);assert.equal(f.count(),0);
  });
  check('early queue excludes queued WM_TIMER and preserves it for matching retrieval',()=>{
    const f=fresh();f.row(0,A,2);assert.equal(f.e.enqueue(A,0x113,8,0x8888),1);
    f.get(B,0x400,0x400);blocked(f);assert.equal(f.count(),1);
    f.get(A,0x113,0x113);assert.equal(f.message()[0],A);assert.equal(f.message()[1],0x113);
    assert.equal(f.last(0),0);assert.equal(f.count(),0);
  });
  check('late queue excludes queued WM_TIMER and preserves it for matching retrieval',()=>{
    const f=fresh();f.late(()=>{assert.equal(f.e.enqueue(A,0x113,8,0x8888),1);});
    f.get(B,0x400,0x400);blocked(f);assert.equal(f.count(),1);
    f.get(A,0x113,0x113);assert.equal(f.message()[0],A);assert.equal(f.message()[1],0x113);
    assert.equal(f.count(),0);
  });
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'closure.wat'),wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),bytes);
    fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');}
  console.log(JSON.stringify(cases,null,2));
  assert.equal(cases.filter(c=>!c.pass).length,0,'GetMessage timer generation respects filters');
}
if(require.main===module)run(process.argv[2]);
module.exports={run,closure,fixture};

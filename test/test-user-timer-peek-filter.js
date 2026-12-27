'use strict';

// Execute the complete production PeekMessage fetch, USER timer scan, message
// predicates, shared ring enqueue/read, and MSG tail. Unrelated message sources
// are disabled at explicit imports; window metadata and locks are synchronous
// seams. This does not compile/instantiate the application module.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {imports: sourceImports, compileFixture} = require('./message-source-fixture.cjs');
const root = path.resolve(__dirname, '..');
const TABLE = 4096, SHARED = 8192, MSG = 1024, REGS = 512;
const QUEUES = 16384, STRIDE = 1040, FLAGS = 40000;
const A = 0x10001, B = 0x20001, CHILD = 0x30001, FOREIGN = 0x40001;
const {queueContract,withQueueContract,queueGlobals}=require('./test-user-timer-getmessage-filter.js');
const groups = withQueueContract({
  'src/09a5-handlers-window.wat': ['handle_PeekMessageA','handle_PeekMessageA_pump','handle_PeekMessageA_fetch'],
  'src/09a-handlers.wat': ['timer_check_due', 'timer_consume_due_tick',
    'message_hwnd_matches', 'shared_post_queue_matches', 'thread_msg_queue_addr',
    'thread_msg_input_flags_addr', 'shared_post_queue_enqueue', 'shared_post_queue_enqueue_flags','shared_post_queue_enqueue_observed',
    'shared_post_queue_peek', 'shared_post_queue_peek_tid', 'shared_post_queue_peek_tid_raw',
    'shared_input_queue_peek', 'shared_post_queue_peek_tid_select', 'shared_post_queue_peek_tid_token', 'menu_post_target_disabled'],
  'src/10-helpers.wat': ['msg_store_input_tail', 'post_queue_push', 'post_queue_push_flags','post_queue_push_flags_observed','user_queue_retain_input'],
  'src/09c0-window-table.wat': ['wnd_is_child'],
});
function closure(overrides = {}) {
  const functions = Object.entries(groups).flatMap(([file, names]) => {
    const source = overrides[file] ?? fs.readFileSync(path.join(root, file), 'utf8');
    const extra = file === 'src/09a-handlers.wat' && source.includes('(func $timer_check_due_filtered ')
      ? ['timer_check_due_filtered'] : [];
    return [...names, ...extra].map(name => sourceFunction(source, name));
  }).join('\n');
  const globals = [...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m => m[1]))];
  const values = {...queueContract.values,TIMER_TABLE:TABLE, TIMER_SHARED:SHARED, TIMER_MAX:16, TIMER_ENTRY_SIZE:20,
    reg_base:REGS, current_thread_id:1, THREAD_MSG_QUEUES:QUEUES,
    THREAD_MSG_QUEUES_HIGH:QUEUES + 8 * STRIDE, THREAD_MSG_QUEUE_STRIDE:STRIDE,
    THREAD_MSG_QUEUE_MAX:64, THREAD_MSG_INPUT_FLAGS:FLAGS, MAX_WINDOWS:64,
    USER_QUEUE_FLAG_INPUT:1, USER_QUEUE_FLAG_MENU:2, last_msg_pos_x:23, last_msg_pos_y:45};
  const wat = `(memory 2 2 shared) (export "memory" (memory 0))
    ${sourceImports(functions, new Set(Object.values(groups).flat().concat('timer_check_due_filtered')), overrides)}
    ${queueContract.regions}
    ${queueGlobals(globals,values)}
    ${functions}
    (export "peek" (func $handle_PeekMessageA_fetch))
    (export "publicPeek" (func $handle_PeekMessageA))
    (export "status" (func $user_queue_status))
    (export "statusRow" (func $user_queue_status_row))
    (export "newness" (func $user_queue_newness))
    (export "enqueueMetadata" (func $shared_post_queue_enqueue_metadata))
    (export "poll" (func $timer_check_due))
    (export "thread" (global $current_thread_id))`;
  return {wat, bytes:compileFixture(wat)};
}

function fixture(module) {
  let e, heap = 100000, depth = 0, clock = 1150, mm = 0, mmConsumed = 0;
  const calls = {};
  const read = p => new DataView(e.memory.buffer).getUint32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setUint32(p, v, true);
  // No paint/tracking/socket registrations; observation runs production bodies.
  const disabled=new Set(['paint_flag_any','nc_flags_scan','vsock_pump','tme_poll','host_check_input',
    'host_check_input_token','host_check_input_lparam','input_route_to_owner','keyboard_hook_from_queue',
    'paint_drain_native_control_paints','paint_select_next_dirty','host_input_pump_idle','peek_spin_step',
    'mm_timer_thread_owned','present_pump','mciavi_tick_all']);
  const impl = {
    paint_scratch_take:()=>90500,
    getmessage_hook_take:()=>{assert.equal(depth,0);return 0;},
    gs32:write, gl32:read, g2w:p=>p,
    memcpy:(d,s,n)=>new Uint8Array(e.memory.buffer).copyWithin(d,s,s+n),
    heap_alloc:n=>{assert.equal(depth,0);const p=heap;heap+=(n+7)&~7;assert.ok(heap<131072);return p;},heap_free:()=>{},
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
  return {e,calls,read,write,row,message,
    last:i=>read(TABLE+i*20+12), count:(tid=1)=>read(QUEUES+(tid-1)*STRIDE),
    clock:v=>{clock=v;}, thread:v=>{e.thread.value=v;},
    clear:i=>{write(TABLE+i*20,0);write(TABLE+i*20+4,0);},
    mm:()=>{mm=10000; [9,100,0x9876,0x7777].forEach((v,i)=>write(mm+i*4,v));},
    mmConsumed:()=>mmConsumed,
    peek:(hwnd,min,max,remove,publicCall=false)=>{
      write(REGS,0xdead);write(REGS+16,2048);write(2048,0x9999);
      new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);
      (publicCall?e.publicPeek:e.peek)(MSG,hwnd,min,max,remove,0);
      assert.equal(depth,0); assert.equal(read(REGS+16),2072,'stdcall cleanup');
      return read(REGS);
    },
  };
}

function run(artifacts, overrides) {
  const {wat,bytes} = closure(overrides), module = new WebAssembly.Module(bytes), cases = [];
  const check = (name, fn) => {try {fn();cases.push({name,pass:true});}
    catch(e) {cases.push({name,pass:false,error:e.stack});}};
  const fresh = () => fixture(module);
  check('Worker quiet polls preserve USER timers and revoke on narrower queries', () => {
    const f = fresh();
    f.e.input_poll_quiet.value = 2;
    f.row(0, A, 2);
    assert.equal(f.peek(0, 0, 0, 0), 1);
    assert.equal(f.message()[1], 0x113);
    assert.equal(f.calls.host_check_input || 0, 0);
    for (const [hwnd, min, max] of [[B, 0, 0], [0, 0x201, 0x209]]) {
      const scoped = fresh();
      scoped.e.input_poll_quiet.value = 2;
      scoped.peek(hwnd, min, max, 0);
      assert.equal(scoped.e.input_poll_quiet.value, 0);
      assert.equal(scoped.calls.host_check_input, 1);
      assert.equal(scoped.calls.host_input_pump_idle, 1);
    }
  });
  for (const remove of [0,1]) {
    for (const [label,min,max] of [['exact',0x113,0x113],['ranged',0x100,0x120],['all',0,0]]) {
      check(`${label} HWND B remove=${remove}: skip due A without consuming/queuing it`,()=>{
        const f=fresh();f.row(0,A,2);f.row(1,B,4);
        assert.equal(f.peek(B,min,max,remove),1);
        assert.deepEqual(f.message(),[B,0x113,4,0x12340004,1150,23,45]);
        assert.equal(f.last(0),0);assert.equal(f.last(1),1000);
        assert.equal(f.count(),remove?0:1);
        assert.equal(f.peek(A,0x113,0x113,1),1);assert.equal(f.message()[0],A);
        assert.equal(f.last(0),1000);assert.equal(f.count(),remove?0:1);
      });
    }
    for (const [label,hwnd,min,max] of [['missing HWND',0x50001,0x113,0x113],
      ['MM only',0,0x7ff0,0x7ff0],['excluding range',0,0x114,0x200],
      ['below timer',0,0x100,0x112],['thread only excludes windows',-1,0x113,0x113]]) {
      check(`${label} remove=${remove}: excluded due timers untouched`,()=>{
        const f=fresh();f.row(0,A,2);f.row(1,B,4);
        assert.equal(f.peek(hwnd,min,max,remove),0);
        assert.deepEqual(f.message(),Array(7).fill(0xa5a5a5a5));
        assert.equal(f.last(0),0);assert.equal(f.last(1),0);assert.equal(f.count(),0);
        assert.equal(f.peek(0,0x113,0x113,1),1);assert.equal(f.message()[0],A);
        assert.equal(f.peek(0,0x113,0x113,1),1);assert.equal(f.message()[0],B);
        assert.equal(f.peek(0,0x113,0x113,1),0);
      });
    }
    check(`NULL hwnd thread isolation remove=${remove}`,()=>{
      const f=fresh();f.row(0,FOREIGN,2,2);f.row(1,0,4);f.row(2,A,6);
      assert.equal(f.peek(0,0x113,0x113,remove),1);assert.equal(f.message()[0],0);
      assert.equal(f.last(0),0);assert.equal(f.last(1),1000);assert.equal(f.last(2),0);
      if(!remove) assert.equal(f.peek(0,0x113,0x113,1),1);
      assert.equal(f.peek(0,0x113,0x113,1),1);assert.equal(f.message()[0],A);
      assert.equal(f.peek(0,0x113,0x113,1),0);
      f.thread(2);assert.equal(f.peek(0,0x113,0x113,1),1);assert.equal(f.message()[0],FOREIGN);
    });
    check(`parent filter admits child remove=${remove}`,()=>{
      const f=fresh();f.row(0,A,2);f.row(1,CHILD,4);
      assert.equal(f.peek(B,0x113,0x113,remove),1);assert.equal(f.message()[0],CHILD);
      assert.equal(f.last(0),0);assert.equal(f.last(1),1000);
    });
  }
  check('PM_NOREMOVE generates once; queued MSG survives timer retirement and excluding peek',()=>{
    const f=fresh();f.row(0,B,4);
    assert.equal(f.peek(B,0x113,0x113,0),1);const msg=f.message();assert.equal(f.count(),1);
    f.clear(0);assert.equal(f.peek(A,0x113,0x113,1),0);assert.equal(f.count(),1);
    assert.equal(f.peek(B,0x113,0x113,0),1);assert.deepEqual(f.message(),msg);assert.equal(f.count(),1);
    assert.equal(f.peek(B,0x113,0x113,1),1);assert.deepEqual(f.message(),msg);assert.equal(f.count(),0);
    assert.equal(f.peek(B,0x113,0x113,1),0);
  });
  check('legacy two-argument readiness poll does not consume or queue',()=>{
    const f=fresh();f.row(0,A,2);
    assert.equal(f.e.poll(MSG,0),1);assert.equal(f.last(0),0);assert.equal(f.count(),0);
  });
  for (const consume of [0,1,2]) {
    check(`legacy poll consume=${consume}: coalescing, wrap, USER before MM and unlocked tail`,()=>{
      const f=fresh();f.row(0,A,2);f.write(TABLE+12,0xfffffff0);f.clock(0x150);f.mm();
      // Wrapped elapsed=352 is less than the initial 1000ms interval.
      f.write(TABLE+8,100);
      assert.equal(f.e.poll(MSG,consume),1);assert.equal(f.message()[1],0x113);
      assert.equal(f.last(0),consume ? 284 : 0xfffffff0);
      assert.equal(f.count(),consume===2 ? 1 : 0);assert.equal(f.mmConsumed(),0);
      f.clear(0);assert.equal(f.e.poll(MSG,consume),1);assert.equal(f.message()[1],0x7ff0);
      assert.equal(f.mmConsumed(),consume===1 ? 1 : 0);
    });
  }
  check('WM_TIMER-only query cannot consume fallback internal MM_TIMER',()=>{
    const f=fresh();f.mm();assert.equal(f.peek(0,0x113,0x113,1),0);
    assert.equal(f.mmConsumed(),0);assert.equal(f.count(),0);
    assert.equal(f.peek(0,0x7ff0,0x7ff0,0),1);assert.equal(f.message()[1],0x7ff0);
    assert.equal(f.mmConsumed(),0);
    assert.equal(f.peek(0,0x7ff0,0x7ff0,1),1);assert.equal(f.mmConsumed(),1);
  });
  for(const remove of [0,1])check(`observer precedes due consumption remove=${remove}`,()=>{
    const f=fresh();f.row(0,B,4);
    assert.equal(f.peek(B,0x113,0x113,remove),1);
    const row=f.e.statusRow(1);
    assert.equal(f.read(row+256),1,'due period was observed');
    assert.equal(f.read(row+256+4+12),0,'observer stored original last tick before generation');
    assert.equal(f.last(0),1000);
    assert.equal(f.e.status(16),remove?0:0x100000,'retained generated timer is occupied, already observed');
    assert.equal(f.e.retrieved_extra_info.value,0,'generated timer carries no posted extra information');
    if(!remove){assert.equal(f.peek(B,0x113,0x113,1),1);assert.equal(f.count(),0);}
  });
  check('posted timer metadata remains stable on nonremove before generated timer',()=>{
    const f=fresh();f.row(0,B,4);
    assert.equal(f.e.enqueueMetadata(B,0x113,8,0x8888,0,0,0xfedcba98),1);
    for(const remove of [0,0,1]){
      assert.equal(f.peek(B,0x113,0x113,remove,true),1);
      assert.deepEqual(f.message(),[B,0x113,8,0x8888,1150,23,45]);
      assert.equal(f.e.msg_extra_info.value>>>0,0xfedcba98);
      assert.equal(f.last(0),0,'queued timer precedes due generation');
      assert.equal(f.count(),remove?0:1);
      assert.equal(f.peek(A,0x400,0x400,1,true),0);
      assert.equal(f.e.msg_extra_info.value>>>0,0xfedcba98,'empty public peek preserves last extra information');
    }
    assert.equal(f.peek(B,0x113,0x113,1,true),1);assert.equal(f.message()[2],4);
    assert.equal(f.e.msg_extra_info.value,0);assert.equal(f.last(0),1000);
  });
  if(artifacts) {fs.mkdirSync(artifacts,{recursive:true});
    fs.writeFileSync(path.join(artifacts,'closure.wat'),wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),bytes);
    fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');}
  console.log(JSON.stringify(cases,null,2));
  assert.equal(cases.filter(c=>!c.pass).length,0,'filtered USER timer delivery');
}
if(require.main===module) run(process.argv[2]);
module.exports={run,closure,fixture};

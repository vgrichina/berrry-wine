'use strict';

// Production Get/PeekMessage fetch + route, flagged shared producer/consumer,
// registry/ancestry, hotkey translation, keyboard frame and return confirmation.
// Seams: compact memory placements, registry/registration publication, identity
// guest addresses, synchronous locks, deterministic host FIFO/clock/allocator,
// capture/console targeting and callback entry. Explicit re-entry replaces the
// scheduler. No application module, x86 callback execution or Windows oracle.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const MSG=1024, REGS=512, WINDOWS=12288, OWNERS=13000, Q=16384, STRIDE=1040, FLAGS=40000;
const A=0x10001, B=0x10002, CHILD=0x10003, POPUP=0x10004, FOREIGN=0x10005;
const groups = {
  'src/09a5-handlers-window.wat': ['handle_GetMessageA_fetch','input_route_to_owner',
    'keyboard_hook_begin','keyboard_hook_from_queue','input_confirm_return'],
  'src/09a-handlers.wat': ['shared_post_queue_read','shared_post_queue_peek','shared_post_queue_peek_tid',
    'shared_post_queue_peek_tid_raw','shared_input_queue_peek','shared_post_queue_peek_tid_select','shared_post_queue_peek_tid_token','shared_post_queue_enqueue',
    'shared_post_queue_enqueue_flags','thread_msg_queue_addr','thread_msg_input_flags_addr',
    'shared_post_queue_matches','message_hwnd_matches','menu_post_target_disabled'],
  'src/09c0-window-table.wat': ['wnd_table_get','wnd_table_find','wnd_get_thread','wnd_get_style',
    'wnd_get_parent','wnd_record_addr','wnd_thread_addr','wnd_is_child'],
  'src/10-helpers.wat': ['post_queue_push_flags','msg_store_input_tail'],
  'src/09a7d-handlers-shell-file.wat': ['hotkey_match','hotkey_current_modifiers','hotkey_store_message'],
  'src/09a-handlers3-sync.wat': ['input_sync_note','input_sync_keyboard_note',
    'input_sync_key_word','input_sync_key_set','input_sync_key_down'],
};
function closure(overrides={}, {peek=false}={}) {
  const sources=Object.fromEntries(Object.keys(groups).concat('src/09a-handlers3-sync.wat')
    .map(file=>[file,overrides[file]??fs.readFileSync(path.join(root,file),'utf8')]));
  const selected={...groups};
  if(sources['src/09a-handlers3-sync.wat'].includes('(func $input_sync_toggle_mask '))
    selected['src/09a-handlers3-sync.wat']=[...groups['src/09a-handlers3-sync.wat'],'input_sync_toggle_mask'];
  if(peek) selected['src/09a5-handlers-window.wat']=[...groups['src/09a5-handlers-window.wat'],'handle_PeekMessageA_fetch'];
  const functions=Object.entries(selected).flatMap(([file,names])=>names.map(n=>sourceFunction(sources[file],n))).join('\n');
  const defined=new Set(Object.values(selected).flat());
  // Read only signatures for out-of-scope callees, never execute their bodies.
  const imports=[...new Set([...functions.matchAll(/\(call \$([^\s()]+)/g)].map(m=>m[1]))]
    .filter(n=>!defined.has(n)).map(n=>{
      let fn;
      for(const src of Object.values(sources)) {try {fn=sourceFunction(src,n);break;}catch {}}
      // Imported host signatures live outside these fragments.
      if(!fn) {
        const signatures={gs32:[2,0],gl32:[1,1],g2w:[1,1],memcpy:[3,0],heap_alloc:[1,1],heap_free:[1,0],
          lock_wnd_acquire:[0,0],lock_wnd_release:[0,0],host_check_input:[0,1],host_check_input_token:[0,1],
          host_check_input_hwnd:[1,1],host_check_input_lparam:[0,1],host_input_validate:[1,1],
          host_input_consumed:[5,1],host_foreground_window:[0,1],host_get_key_down_state:[1,1],
          host_get_ticks:[0,1],host_get_window_rect:[2,0],host_log_i32:[1,0],
          wnd_mouse_msg_origin_x:[1,1],wnd_mouse_msg_origin_y:[1,1],vsock_pump:[0,0],
          defwndproc_do_nccalcsize:[1,0],nc_flags_set:[2,0],nc_flags_clear:[2,0],
          nc_flags_scan_filtered:[5,1],paint_scratch_take:[0,1],ctrl_table_get_class:[1,1],
          ctrl_is_subclassed:[1,1],update_validate_rect:[5,1],peek_spin_step:[0,1],peek_spin_arm:[0,0],
          console_input_target:[2,1],native_user_event:[2,0],input_retarget_stale_capture:[1,0],
          paint_drain_native_control_paints:[0,1],paint_select_next_dirty:[0,1],
          mm_timer_thread_owned:[0,1],mm_timer_due_slot:[0,1],host_input_pump_idle:[4,0],
          wnd_max_get:[1,1],wnd_min_get:[1,1],client_rect_wh_packed:[1,1],
          paint_flag_clear_hwnd:[1,0],paint_seed_child_paints:[1,1],mm_timer_consume_slot:[1,0],
          hook_dispatch_enter:[1,1],ctrl_style_disabled:[1,1]};
        assert.ok(signatures[n], 'declare explicit signature seam '+n);
        const [p,r]=signatures[n];
        return `(import "seam" "${n}" (func $${n} ${p?`(param ${'i32 '.repeat(p)})`:''} ${r?'(result i32)':''}))`;
      }
      const header=fn.slice(0,fn.search(/\(local |\n    (?!  |\(param|\(result)/));
      const params=[...header.matchAll(/\(param[^)]*\)/g)].join(' ');
      const result=header.match(/\(result[^)]*\)/)?.[0]??'';
      return `(import "seam" "${n}" (func $${n} ${params} ${result}))`;
    }).join('\n');
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1]))];
  const values={reg_base:REGS,current_thread_id:1,main_hwnd:A,focus_hwnd:A,
    WND_RECORDS:WINDOWS,WND_THREAD_TABLE:OWNERS,MAX_WINDOWS:8,wnd_find_hint0:-1,wnd_find_hint1:-1,
    THREAD_MSG_QUEUES:Q,THREAD_MSG_QUEUES_HIGH:Q+8*STRIDE,THREAD_MSG_QUEUE_STRIDE:STRIDE,
    THREAD_MSG_QUEUE_MAX:64,THREAD_MSG_INPUT_FLAGS:FLAGS,USER_QUEUE_FLAG_INPUT:1,USER_QUEUE_FLAG_MENU:2,
    last_msg_pos_x:23,last_msg_pos_y:45,font_enum_ret_thunk:0xcaca0011};
  const layout=sources['src/09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const exports={get:['func','handle_GetMessageA_fetch'],enqueue:['func','shared_post_queue_enqueue'],
    enqueueFlags:['func','shared_post_queue_enqueue_flags'],
    keyDown:['func','input_sync_key_down'],
    confirm:['func','input_confirm_return']};
  if(peek) exports.peek=['func','handle_PeekMessageA_fetch'];
  const wat=`(memory 2 2 shared) (export "memory" (memory 0))\n${imports}\n${layout}\n`+
    globals.map(n=>{const type=/^input_sync_keys[0-3]$/.test(n)?'i64':'i32';
      return `(global $${n} (mut ${type}) (${type}.const ${values[n]??0}))\n(export "${n}" (global $${n}))`;}).join('\n')+
    '\n'+functions+'\n'+Object.entries(exports).map(([n,[kind,target]])=>`(export "${n}" (${kind} $${target}))`).join('\n');
  return {wat,bytes:compile(wat,new Map(),{mode:'production'}).wasmBinary};
}
function fixture(module) {
  let e,depth=0,heap=60000,current={},failAlloc=false,consoleTarget=0;
  const fifo=[],calls=[],acks=[],cancelled=new Set();
  const read=p=>new DataView(e.memory.buffer).getUint32(p,true);
  const write=(p,v)=>new DataView(e.memory.buffer).setUint32(p,v,true);
  const disabled=new Set(['vsock_pump','tme_poll','native_user_event','input_retarget_stale_capture',
    'paint_drain_native_control_paints','paint_select_next_dirty','mm_timer_thread_owned',
    'mm_timer_due_slot','timer_check_due','timer_check_due_filtered','ctrl_style_disabled','host_input_pump_idle',
    'peek_spin_step','peek_spin_arm','shared_post_queue_total_count']);
  const impl={gs32:write,gl32:read,g2w:p=>p,
    memcpy:(d,s,n)=>new Uint8Array(e.memory.buffer).copyWithin(d,s,s+n),
    heap_alloc:n=>{if(failAlloc)return 0;const p=heap;heap+=(n+7)&~7;assert.ok(heap<131072);return p;},heap_free:()=>{},
    lock_wnd_acquire:()=>{assert.equal(depth,0);depth++;},lock_wnd_release:()=>{assert.equal(depth,1);depth--;},
    host_get_ticks:()=>{assert.equal(depth,0);return 1150;},host_foreground_window:()=>A,
    host_check_input:()=>{current=fifo.shift()??{};return current.packed??0;},
    host_check_input_token:()=>current.token??0,host_check_input_hwnd:()=>current.hwnd??A,
    host_check_input_lparam:()=>current.lp??0,host_input_validate:t=>!cancelled.has(t),
    console_input_target:h=>consoleTarget||h,host_get_key_down_state:()=>0,
    input_sync_note:()=>{},input_sync_keyboard_note:()=>{},hook_dispatch_enter:()=>0x777777,
    host_input_consumed:(...args)=>{acks.push(args);return 1;}};
  const seam=Object.fromEntries(WebAssembly.Module.imports(module).map(({name})=>[name,(...args)=>{
    calls.push([name,...args]);if(impl[name])return impl[name](...args);
    assert.ok(disabled.has(name),'unexpected seam '+name);return 0;
  }]));
  e=new WebAssembly.Instance(module,{seam}).exports;
  const publish=(slot,h,parent=0,style=0,tid=1)=>{
    [h,0,parent,0,style,0].forEach((v,i)=>write(WINDOWS+slot*24+i*4,v));write(OWNERS+slot*4,tid);};
  publish(0,A);publish(1,B);publish(2,CHILD,A,0x40000000);publish(3,POPUP,A,0x80000000);publish(4,FOREIGN,0,0,2);
  return {e,read,write,calls,acks,publish,fifo,cancelled,
    input:(hwnd=A,msg=0x100,wp=65,token=0,lp=0x12340001)=>fifo.push({hwnd,packed:(wp<<16)|msg,token,lp}),
    cached:(hwnd,msg,wp,token=0,lp=0x12340001)=>{e.pending_input_packed.value=(wp<<16)|msg;
      e.pending_input_hwnd.value=hwnd;e.pending_input_lparam.value=lp;e.pending_input_token.value=token;},
    hotkey:(hwnd=0)=>{[0,hwnd,9,0,65].forEach((v,i)=>write(50000+i*4,v));e.hotkey_head.value=50000;},
    console:h=>{consoleTarget=h;},failAlloc:v=>{failAlloc=v;},
    count:(tid=1)=>read(Q+(tid-1)*STRIDE),
    post:(h,m=0x400,wp=7)=>assert.equal(e.enqueue(h,m,wp,0x8888),1),
    message:()=>Array.from({length:7},(_,i)=>read(MSG+i*4)),
    peek:(hwnd=0,min=0,max=0,remove=1)=>{
      write(REGS,0xdead);write(REGS+16,4096);write(4096,0x9999);
      new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);
      e.peek(MSG,hwnd,min,max,remove,0);assert.equal(depth,0);
      assert.equal(read(REGS+16),4120,'peek stdcall frame');
      return read(REGS);
    },
    get:(hwnd=0,min=0,max=0)=>{
      write(REGS,0xdead);write(REGS+16,4096);write(4096,0x9999);
      new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);
      e.yield_flag.value=0;e.yield_reason.value=0;e.steps.value=123;e.eip.value=0x1111;
      e.get(MSG,hwnd,min,max,0,0);assert.equal(depth,0);
      if(e.eip.value!==0x777777)assert.equal(read(REGS+16),e.yield_flag.value?4096:4116,'stdcall frame');
      assert.equal(read(4096),0x9999,'return address preserved');
      // Execute the actual production confirmation helper at the wrapper seam.
      e.confirm(e.input_return_token.value,MSG,4096,20,1,1);
      return read(REGS);
    },
  };
}

function run(overrides={}) {
  const module = new WebAssembly.Module(closure(overrides, {peek:true}).bytes);
  let checks=0;
  const A=0x10001, B=0x10002, MSG=1024;
  // Disable just the new early input drain: the old overtaking mechanism must
  // reproduce a stuck retrieved-key state, rather than merely different logs.
  const queueFile='src/09a-handlers.wat';
  const queueSource=overrides[queueFile]??fs.readFileSync(path.join(root,queueFile),'utf8');
  const oldPath=queueSource.replace(sourceFunction(queueSource,'shared_input_queue_peek'),
    '(func $shared_input_queue_peek (param i32 i32 i32 i32 i32) (result i32) (i32.const 0))');
  const control=new WebAssembly.Module(closure({...overrides,[queueFile]:oldPath},{peek:true}).bytes);
  for(const [m,expected,state] of [[control,[0x101,0x100],0x8000],[module,[0x100,0x101],0]]) {
    const f=fixture(m), seen=[];
    assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1),1);
    f.input(A,0x101,40,0,0xc1500001);
    for(let i=0;i<2;i++){assert.equal(f.peek(0,0x100,0x108,1),1);seen.push(f.message()[1]);}
    assert.deepEqual(seen,expected);assert.equal(f.e.keyDown(40),state);checks++;
  }
  for(const method of ['get','peek']) for(const origin of ['foreign poller','excluded filter']) {
    const f=fixture(module), delivered=[];
    let held=false;
    const take=(h=0,min=0,max=0,remove=1)=>{
      assert.equal(f[method](h,min,max,remove),1);
      const m=f.message();
      if(remove) { delivered.push(m.slice(0,4)); if(m[1]===0x100)held=true;if(m[1]===0x101)held=false; }
      return m;
    };
    const down=(repeat=false)=>f.input(A,0x100,40,0,repeat?0x41500001:0x01500001);
    const up=()=>f.input(A,0x101,40,0,0xc1500001);
    const park=()=>{
      down();
      if(origin==='foreign poller') {f.fifo[0].hwnd=0;f.e.current_thread_id.value=2;f.e.focus_hwnd.value=0;f[method]();f.e.current_thread_id.value=1;f.e.focus_hwnd.value=A;}
      else f.peek(0,0x200,0x209);
      assert.equal(f.count(),1,'earlier down retained in owner queue');
    };
    park();up();
    if(method==='peek') {
      for(let i=0;i<2;i++)assert.equal(take(0,0x100,0x108,0)[1],0x100,'nonremoving peek keeps oldest matching edge');
      assert.equal(held,false,'inspection alone does not dispatch');
      assert.equal(f.e.keyDown(40),0,'inspection leaves production retrieved-key state released');
    }
    assert.equal(take(0,0x100,0x108)[1],0x100,'earlier matching down before newer up');
    assert.equal(held,true);
    assert.equal(f.e.keyDown(40),0x8000,'production retrieved-key state pressed');
    assert.equal(take(0,0x100,0x108)[1],0x101);assert.equal(held,false,'final consumer state released');
    assert.equal(f.e.keyDown(40),0,'production retrieved-key state released');
    // Two further taps, one with an explicit typematic repeated keydown.
    down();down(true);up();down();up();
    for(const expected of [0x100,0x100,0x101,0x100,0x101])assert.equal(take()[1],expected);
    assert.equal(held,false,'repeated presses end released');
    assert.equal(f.e.keyDown(40),0,'production state released after repeats');
    assert.equal(f.count(),0);assert.equal(f.fifo.length,0);
    assert.equal(f.e.pending_input_packed.value,0);
    assert.ok(f.read(MSG+16)>0,'complete MSG includes timestamp');
    checks++;

    // A caller may intentionally bypass down with a disjoint message filter.
    const g=fixture(module);g.input(A,0x100,40);g.peek(0,0x200,0x209);g.input(A,0x101,40);
    assert.equal(g[method](0,0x101,0x101),1);assert.equal(g.message()[1],0x101);
    assert.equal(g[method](0,0x100,0x100),1);assert.equal(g.message()[1],0x100);
    // An HWND filter may also admit a later message for a different window.
    g.input(A,0x100,40);g.peek(B);g.input(B,0x101,40);
    assert.equal(g[method](B),1);assert.equal(g.message()[0],B);
    assert.equal(g[method](A),1);assert.equal(g.message()[0],A);
    checks++;
  }
  for(const method of ['get','peek']) for(const prefix of [0,64,66]) {
    const f=fixture(module);
    for(let i=0;i<prefix;i++)f.post(A,0x400,i);
    assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1),1);
    f.input(A,0x101,40,0,0xc1500001);
    assert.equal(f[method](0,0x100,0x108),1);
    assert.equal(f.message()[1],0x100,'retained hardware behind ordinary posts and in overflow precedes host');
    assert.equal(f[method](0,0x100,0x108),1);assert.equal(f.message()[1],0x101);
    for(let i=0;i<prefix;i++){assert.equal(f[method](),1);assert.equal(f.message()[2],i,'ordinary post relative order preserved');}
    assert.equal(f.count(),0);checks++;
  }
  for(const remove of [0,1]) {
    const f=fixture(module);f.cancelled.add(19);
    assert.equal(f.e.enqueueFlags(A,0x100,39,0,1|(19<<2)),1);
    assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1),1);
    f.input(A,0x101,40,0,0xc1500001);
    assert.equal(f.peek(0,0x100,0x108,remove),1);
    assert.equal(f.message()[1],0x100);assert.equal(f.message()[2],40,'invalid predecessor cannot expose newer host event');
    if(!remove)assert.equal(f.peek(0,0x100,0x108,1),1);
    assert.equal(f.peek(0,0x100,0x108,1),1);assert.equal(f.message()[1],0x101);checks++;
  }
  for(const method of ['get','peek']) {
    const f=fixture(module);f.input(A,0x100,40,0,0x01500001);
    assert.equal(f.peek(0,0x100,0x108,0),1);assert.equal(f.e.keyDown(40),0);
    // A sibling pump forwards the later release while the owner is parked.
    assert.equal(f.e.enqueueFlags(A,0x101,40,0xc1500001,1),1);
    for(const expected of [0x100,0x101]) {assert.equal(f[method](0,0x100,0x108),1);assert.equal(f.message()[1],expected);}
    assert.equal(f.e.keyDown(40),0);assert.equal(f.count(),0);checks++;
  }
  for(const method of ['get','peek']) {
    const f=fixture(module);
    for(let i=0;i<64;i++)f.post(B,0x400,i);
    f.failAlloc(true);f.input(A,0x100,40,0,0x01500001);
    assert.equal(f.peek(A,0x100,0x108,0),1);
    assert.notEqual(f.e.pending_input_packed.value,0,'failed retention keeps private cache');
    f.failAlloc(false);assert.equal(f.e.enqueueFlags(A,0x101,40,0xc1500001,1),1);
    for(const expected of [0x100,0x101]) {assert.equal(f[method](A,0x100,0x108),1);assert.equal(f.message()[1],expected);}
    assert.equal(f.e.keyDown(40),0);checks++;
  }
  // A release-only PM_NOREMOVE may look past an earlier queued press. Once
  // the filter widens again, the old press still precedes that cached release.
  {
    const f=fixture(module);assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1),1);
    f.input(A,0x101,40,0,0xc1500001);
    assert.equal(f.peek(0,0x101,0x101,0),1);assert.equal(f.message()[1],0x101);
    for(const expected of [0x100,0x101]) {assert.equal(f.peek(0,0x100,0x108,1),1);assert.equal(f.message()[1],expected);}
    assert.equal(f.e.keyDown(40),0);checks++;
  }
  for(const [method,remove,argBytes] of [['get',1,20],['peek',0,24],['peek',1,24]]) {
    const f=fixture(module),lp=0x01500001;
    f.e.keyboard_hook_proc.value=0x5555;
    assert.equal(f.e.enqueueFlags(A,0x100,40,lp,1|(19<<2)),1);
    f.write(REGS+16,4096);f.write(4096,0x9999);
    f.e[method](MSG,0,0x100,0x108,remove,0);
    const sp=4096+argBytes-36;
    assert.equal(f.read(REGS+16),sp,'queued hook owns normal continuation frame');
    assert.deepEqual(Array.from({length:9},(_,i)=>f.read(sp+i*4)),
      [0xcaca0011,remove?0:3,40,lp,0x314b484b,0x9999,0,MSG,remove]);
    assert.equal(f.e.eip.value,0x777777);assert.equal(f.acks.length,0,'callback entry cannot ACK completed USER return');
    assert.equal(f.e.keyDown(40),remove?0x8000:0);checks++;
  }
  console.log(`PASS input retrieval ordering: ${checks} grouped cases; final released state, repeats and legal filter bypass`);
  return {checks};
}
if(require.main===module)run();
module.exports={run};

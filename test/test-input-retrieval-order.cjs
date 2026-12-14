'use strict';

// Direct invocation (Node 24): node test/test-input-retrieval-order.cjs

// Production Get/PeekMessage fetch + route, flagged shared producer/consumer,
// registry/ancestry, hotkey translation, keyboard frame and return confirmation.
// Seams: compact memory placements, registry/registration publication, identity
// guest addresses, synchronous locks, deterministic host FIFO/clock/allocator,
// capture/console targeting, hook publication and callback execution. Explicit re-entry replaces the
// scheduler. No application module, x86 callback execution or Windows oracle.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {imports: sourceImports, compileFixture} = require('./message-source-fixture.cjs');
const root = path.resolve(__dirname, '..');
const MSG=1024, REGS=512, WINDOWS=12288, OWNERS=13000, Q=16384, STRIDE=1040, FLAGS=40000;
const A=0x10001, B=0x10002, CHILD=0x10003, POPUP=0x10004, FOREIGN=0x10005;
const groups = {
  'src/09a5-handlers-window.wat': ['handle_GetMessageA_fetch','input_route_to_owner',
    'keyboard_hook_begin','keyboard_hook_from_queue','input_confirm_return','native_user_event',
    'user_posted_quit_row','user_quit_flag','user_quit_message'],
  'src/09a-handlers.wat': ['shared_post_queue_read','shared_post_queue_peek','shared_post_queue_peek_tid',
    'shared_post_queue_peek_tid_raw','shared_input_queue_peek','shared_post_queue_peek_tid_select','shared_post_queue_peek_tid_token','shared_post_queue_enqueue',
    'shared_post_queue_enqueue_flags','shared_post_queue_enqueue_observed','shared_post_queue_enqueue_metadata',
    'shared_input_refresh_capture','shared_queue_slot_at',
    'thread_msg_queue_addr','thread_msg_input_flags_addr','thread_msg_extra_info_addr',
    'shared_post_queue_total_count','shared_post_queue_total_count_tid',
    'shared_post_queue_matches','message_hwnd_matches','menu_post_target_disabled'],
  'src/09c0-window-table.wat': ['wnd_table_get','wnd_table_find','wnd_get_thread','wnd_get_style',
    'wnd_get_parent','wnd_record_addr','wnd_thread_addr','wnd_is_child','wnd_lookup_generation'],
  'src/09a4-handlers-gdi.wat': ['capture_publication_word','capture_word_addr'],
  'src/09c3-controls.wat': ['ctrl_style_disabled'],
  'src/10-helpers.wat': ['post_queue_push_flags','post_queue_push_flags_observed','user_queue_retain_input',
    'post_queue_base','post_queue_remove_at','post_queue_total_count','msg_store_input_tail'],
  'src/09a5b-handlers-window-late.wat': ['user_queue_newness','user_queue_arrived',
    'user_queue_post_arrived','user_queue_input_arrived','user_queue_observe_posts',
    'user_queue_observe','user_queue_check_new','user_queue_nc_pending','user_queue_input_class',
    'user_queue_value_new','user_queue_timer_new','msgwait_queue_bits'],
  'src/09a0-handlers-base.wat': ['input_idle_queue_wait'],
  'src/09a1-comctl-handlers.wat': ['user_queue_status_row','user_queue_status_class',
    'user_queue_status_arrived','user_queue_status_observe_posts','user_queue_status_observe','user_queue_status'],
  'src/09a7d-handlers-shell-file.wat': ['hotkey_match','hotkey_current_modifiers','hotkey_store_message'],
  'src/09a-handlers3-sync.wat': ['input_sync_note','input_sync_keyboard_note',
    'input_sync_key_word','input_sync_key_set','input_sync_key_down'],
  'src/09a-handlers4-late.wat': ['keyboard_hook_installed','hook_global_cell','hook_global_head',
    'hook_local_head_get','hook_head_get','hook_node_proc','hook_dispatch_enter',
    'hook_dispatch_leave','hook_reap_retired','keyboard_hook_finish','getmessage_hook_begin'],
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
  const imports=sourceImports(functions,defined,overrides);
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1])
    .concat('keyboard_hook_proc'))]; // also written by the authored publication seam
  const values={reg_base:REGS,current_thread_id:1,main_hwnd:A,focus_hwnd:A,
    WND_RECORDS:WINDOWS,WND_THREAD_TABLE:OWNERS,MAX_WINDOWS:8,wnd_find_hint0:-1,wnd_find_hint1:-1,
    THREAD_MSG_QUEUES:Q,THREAD_MSG_QUEUES_HIGH:Q+8*STRIDE,THREAD_MSG_QUEUE_STRIDE:STRIDE,
    THREAD_MSG_QUEUE_MAX:64,THREAD_MSG_INPUT_FLAGS:FLAGS,USER_QUEUE_FLAG_INPUT:1,USER_QUEUE_FLAG_MENU:2,
    USER_QUEUE_NEWNESS:70000,LOCAL_POST_QUEUES:52000,
    last_msg_pos_x:23,last_msg_pos_y:45,font_enum_ret_thunk:0xcaca0011,
    USER_GLOBAL_HOOKS:90400,INPUT_IDLE_STATE:90408};
  const layout=sources['src/09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hookLayout=sources['src/09a-handlers.wat'].match(/\(layout HookNode[\s\S]*?\(field kind\s+i32\)\)/)[0];
  const exports={get:['func','handle_GetMessageA_fetch'],enqueue:['func','shared_post_queue_enqueue'],
    enqueueFlags:['func','shared_post_queue_enqueue_flags'],
    enqueueObserved:['func','shared_post_queue_enqueue_observed'],
    enqueueMetadata:['func','shared_post_queue_enqueue_metadata'],
    statusRow:['func','user_queue_status_row'],newness:['func','user_queue_newness'],
    owner:['func','wnd_get_thread'],matches:['func','message_hwnd_matches'],
    keyDown:['func','input_sync_key_down'],
    confirm:['func','input_confirm_return'],installed:['func','keyboard_hook_installed'],
    finishHook:['func','keyboard_hook_finish'],idleWait:['func','input_idle_queue_wait'],
    queueBits:['func','msgwait_queue_bits']};
  if(peek) exports.peek=['func','handle_PeekMessageA_fetch'];
  // Fixed fixture regions are disjoint from registers, windows, queues, flags,
  // hotkeys and the deterministic heap. Production region expressions remain
  // verbatim, including process-epoch validation of queue-status pointers.
  const wat=`(memory 2 2 shared) (export "memory" (memory 0))\n${imports}\n${layout}\n${hookLayout}\n`+
    `(region.declare-fixed $USER_QUEUE_STATUS (base 90000) (size 80) (align 8))
     (region.declare-fixed $CALLBACK_OWNERSHIP (base 90112) (size 16) (align 8))
     (region.declare-fixed $WND_LOOKUP_GENERATIONS (base 90240) (size 136) (align 8))\n`+
    globals.map(n=>{const type=/^input_sync_keys[0-3]$/.test(n)?'i64':'i32';
      const init=n==='USER_QUEUE_STATUS'?'(region.addr $USER_QUEUE_STATUS 0)':`(${type}.const ${values[n]??0})`;
      return `(global $${n} (mut ${type}) ${init})\n(export "${n}" (global $${n}))`;}).join('\n')+
    '\n'+functions+`
    ;; Authored installation publication, not SetWindowsHookEx execution.
    (func (export "publishHook") (param $global i32) (param $proc i32)
      (local $node i32)
      (local.set $node (select (i32.const 91032) (i32.const 91000) (local.get $global)))
      (store.field HookNode magic (local.get $node) (i32.const 0x314b4f48))
      (store.field HookNode proc (local.get $node) (local.get $proc))
      (store.field HookNode next (local.get $node) (i32.const 0))
      (store.field HookNode retired_next (local.get $node) (i32.const 0))
      (store.field HookNode kind (local.get $node)
        (select (i32.const 0x102) (i32.const 2) (local.get $global)))
      (if (local.get $global)
        (then (i32.atomic.store (global.get $USER_GLOBAL_HOOKS) (local.get $node)))
        (else (global.set $keyboard_hook_head (local.get $node))
              (global.set $keyboard_hook_proc (local.get $proc)))))
    ;; Authored registry publication seam, using the actual layout/accessors.
    (func (export "publish") (param $slot i32) (param $hwnd i32)
      (param $parent i32) (param $style i32) (param $tid i32)
      (local $p i32)
      (local.set $p (call $wnd_record_addr (local.get $slot)))
      (store.field WndRecord wndproc (local.get $p) (i32.const 0x5555))
      (store.field WndRecord parent (local.get $p) (local.get $parent))
      (store.field WndRecord userdata (local.get $p) (i32.const 0))
      (store.field WndRecord style (local.get $p) (local.get $style))
      (store.field WndRecord state_ptr (local.get $p) (i32.const 0))
      (i32.store (call $wnd_thread_addr (local.get $slot)) (local.get $tid))
      (i64.atomic.store
        (i32.add (region.addr $WND_LOOKUP_GENERATIONS 8) (i32.shl (local.get $slot) (i32.const 3)))
        (i64.extend_i32_u (local.get $hwnd)))
      (i32.atomic.store (local.get $p) (local.get $hwnd)))
    `+Object.entries(exports).map(([n,[kind,target]])=>`(export "${n}" (${kind} $${target}))`).join('\n');
  return {wat,bytes:compileFixture(wat)};
}
function fixture(module, {observe=false}={}) {
  let e,depth=0,heap=100000,current={},failAlloc=false,consoleTarget=0;
  const fifo=[],calls=[],acks=[],cancelled=new Set();
  const read=p=>new DataView(e.memory.buffer).getUint32(p,true);
  const write=(p,v)=>new DataView(e.memory.buffer).setUint32(p,v,true);
  // No sockets, tracking, paint or timers are registered; nc_flags_scan is
  // therefore zero and paint_scratch_take supplies disjoint timer scratch.
  // No WH_GETMESSAGE registration exists. Idle-spin scheduling
  // is replaced by explicit test re-entry. Other imports fail closed below.
  const disabled=new Set(['vsock_pump','tme_poll',
    'paint_drain_native_control_paints','paint_select_next_dirty','mm_timer_thread_owned',
    'mm_timer_due_slot','timer_check_due','timer_check_due_filtered','host_input_pump_idle',
    'peek_spin_step','peek_spin_arm','paint_flag_any','nc_flags_bits_pending','nc_flags_scan']);
  const impl={gs32:write,gl32:read,g2w:p=>p,
    memcpy:(d,s,n)=>new Uint8Array(e.memory.buffer).copyWithin(d,s,s+n),
    heap_alloc:n=>{if(failAlloc)return 0;const p=heap;heap+=(n+7)&~7;assert.ok(heap<131072);return p;},heap_free:()=>{},
    lock_wnd_acquire:()=>{assert.equal(depth,0);depth++;},lock_wnd_release:()=>{assert.equal(depth,1);depth--;},
    host_get_ticks:()=>{assert.equal(depth,0);return 1150;},host_foreground_window:()=>A,
    host_check_input:()=>{current=fifo.shift()??{};return current.packed??0;},
    host_check_input_token:()=>current.token??0,host_check_input_hwnd:()=>current.hwnd??A,
    host_check_input_lparam:()=>current.lp??0,
    host_check_input_wparam:()=>current.wp??((current.packed??0)>>>16),
    host_check_input_extra_info:()=>current.extra??0,host_input_validate:t=>!cancelled.has(t),
    host_real_time_ms:()=>{assert.equal(depth,0);assert.equal(e.nuc_armed.value,1);return 12345;},
    input_retarget_stale_capture:packed=>assert.ok((packed&0xffff)<0x200,'authored keyboard capture seam'),
    console_input_target:h=>consoleTarget||h,host_get_key_down_state:()=>0,
    paint_scratch_take:()=>90500,
    // No WH_GETMESSAGE registration in this extraction. Production begin
    // returns immediately on take==0, including after keyboard completion.
    getmessage_hook_take:()=>{assert.equal(depth,0);return 0;},
    host_input_consumed:(...args)=>{acks.push(args);return 1;}};
  const seam=Object.fromEntries(WebAssembly.Module.imports(module).map(({name})=>[name,(...args)=>{
    calls.push([name,...args]);if(impl[name])return impl[name](...args);
    assert.ok(disabled.has(name),'unexpected seam '+name);return 0;
  }]));
  e=new WebAssembly.Instance(module,{seam}).exports;
  assert.equal(e.nuc_armed.value,0,'native observation defaults off');
  e.nuc_armed.value=Number(observe);
  const publish=(slot,h,parent=0,style=0,tid=1)=>e.publish(slot,h,parent,style,tid);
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
      assert.equal(e.hook_dispatch_depth.value,0,'ordinary peek cannot enter a keyboard hook');
      assert.equal(read(REGS+16),4120,'peek stdcall frame');
      e.confirm(e.input_return_token.value,MSG,4096,24,2,remove);
      return read(REGS);
    },
    get:(hwnd=0,min=0,max=0)=>{
      write(REGS,0xdead);write(REGS+16,4096);write(4096,0x9999);
      new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);
      e.yield_flag.value=0;e.yield_reason.value=0;e.steps.value=123;e.eip.value=0x1111;
      e.get(MSG,hwnd,min,max,0,0);assert.equal(depth,0);
      assert.equal(e.hook_dispatch_depth.value,0,'ordinary get cannot enter a keyboard hook');
      if(e.eip.value!==0x777777)assert.equal(read(REGS+16),e.yield_flag.value?4096:4116,'stdcall frame');
      assert.equal(read(4096),0x9999,'return address preserved');
      // Execute the actual production confirmation helper at the wrapper seam.
      e.confirm(e.input_return_token.value,MSG,4096,20,1,1);
      return read(REGS);
    },
  };
}

// Small producer oracle independent of Get/Peek: success must publish the
// payload, flags and extra-information plane to the HWND creator's FIFO.
// "observed" is queue-newness metadata, unrelated to native diagnostics.
function producerCase(module, observed, prefix=0) {
  const f=fixture(module),tid=2;
  for(let i=0;i<prefix;i++)f.post(FOREIGN,0x400,i);
  const epoch=f.e.newness(tid),row=f.e.statusRow(tid);
  const u64=p=>new DataView(f.e.memory.buffer).getBigUint64(p,true);
  const before=u64(epoch),seen=u64(epoch+8),category=u64(row);
  assert.equal(f.e.enqueueObserved(FOREIGN,0x100,40,0x01500001,1,observed),1);
  assert.equal(f.count(tid),Math.min(prefix+1,64),'observed wrapper publishes to creator ring');
  assert.equal(f.count(1),0,'foreign producer cannot publish to caller queue');
  assert.equal(u64(epoch),before+1n,'producer publishes one newness epoch');
  assert.equal(u64(epoch+8),observed&&seen===before?before+1n:seen,'observed transfer preserves unread predecessor');
  assert.equal(u64(row),category+BigInt(!observed),'observed transfer is not a new KEY category');
  f.e.current_thread_id.value=tid;
  assert.equal(f.peek(FOREIGN,0x100,0x100),1);
  assert.deepEqual(f.message().slice(0,4),[FOREIGN,0x100,40,0x01500001]);
  assert.equal(f.e.user_queue_raw_flags.value,1,'producer preserves hardware flags');
  assert.equal(f.e.enqueueMetadata(FOREIGN,0x101,40,0xc1500001,1,0,0xdeadbeef),1);
  assert.equal(f.peek(FOREIGN,0x101,0x101),1);
  assert.equal(f.e.retrieved_extra_info.value>>>0,0xdeadbeef,'ring/overflow extra-information survives retrieval');
  for(let i=0;i<prefix;i++){assert.equal(f.peek(),1);assert.equal(f.message()[2],i);}
  assert.equal(f.count(tid),0);
}

// Installation is an authored registry seam; selection, dispatch entry, frame
// construction and continuation are production. The guest callback execution
// seam pops return+three args explicitly, then enters production KHK1 cleanup.
function hookCase(module,scope,method,observe) {
  const f=fixture(module,{observe}),messages=[],frames=[];
  assert.equal(f.e.installed(),0,'empty local/global chains have no hook');
  if(scope!=='global')f.e.publishHook(0,0x777777);
  if(scope!=='local')f.e.publishHook(1,0x888888);
  assert.equal(f.e.installed(),1,'local or global keyboard hook is installed');
  const proc=scope==='global'?0x888888:0x777777,node=scope==='global'?91032:91000;
  f.post(B,0x400,7);
  assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1|(19<<2)),1);
  assert.equal(f.e.enqueueFlags(A,0x101,40,0xc1500001,1|(20<<2)),1);
  const sequence=method==='peek'?[[0,0x100,3],[0,0x100,3],[1,0x100,2],[1,0x101,1]]:
    [[1,0x100,2],[1,0x101,1]];
  for(const [remove,msg,count] of sequence) {
    const bytes=method==='get'?20:24,kind=method==='get'?1:2,lp=msg===0x100?0x01500001:0xc1500001;
    const acks=f.acks.length;
    f.write(REGS,0xdead);f.write(REGS+16,4096);f.write(4096,0x9999);
    f.write(4060,0xfeedface);f.write(4120,0xabcdef01);
    f.write(MSG-4,0xaabbccdd);f.write(MSG+28,0xddccbbaa);
    f.e[method](MSG,0,0x100,0x108,remove,0);
    const sp=4096+bytes-36;
    assert.equal(f.read(REGS+16),sp,'hook owns continuation frame');
    const frame=Array.from({length:9},(_,i)=>f.read(sp+4*i));frames.push(frame);
    assert.deepEqual(frame,[0xcaca0011,remove?0:3,40,lp,0x314b484b,0x9999,0,MSG,remove]);
    assert.equal(f.e.eip.value,proc,'thread hook precedes process hook');
    assert.equal(f.e.hook_active_node.value,node,'actual dispatch selected published node');
    assert.equal(f.e.hook_dispatch_depth.value,1,'one callback invocation');
    assert.equal(f.e.steps.value,0);
    assert.equal(f.count(),count,'queue removes only on removal');
    assert.equal(f.e.keyDown(40),remove&&msg===0x100?0x8000:0);
    assert.equal(f.acks.length,acks,'callback entry is not completed USER return');
    f.e.confirm(f.e.input_return_token.value,MSG,4096,bytes,kind,remove);
    assert.equal(f.acks.length,acks,'incomplete frame cannot acknowledge');
    // Authored KeyboardProc stdcall completion; its return value is not a
    // fabricated installed predicate or a replacement for the USER BOOL.
    f.write(REGS,0);f.write(REGS+16,sp+16);f.e.finishHook();
    assert.equal(f.e.eip.value,0x9999,'production continuation restores caller');
    assert.equal(f.read(REGS),1,'completed retrieval returns TRUE');
    assert.equal(f.read(REGS+16),4096+bytes,'completed stdcall cleanup');
    assert.equal(f.e.hook_active_node.value,0);assert.equal(f.e.hook_dispatch_depth.value,0);
    assert.equal(f.read(4060),0xfeedface);assert.equal(f.read(4120),0xabcdef01);
    assert.equal(f.read(MSG-4),0xaabbccdd);assert.equal(f.read(MSG+28),0xddccbbaa);
    assert.deepEqual(f.message(),[A,msg,40,lp,1150,23,45]);messages.push(f.message());
    f.e.confirm(f.e.input_return_token.value,MSG,4096,bytes,kind,remove);
    assert.deepEqual(f.acks.at(-1),[msg===0x100?19:20,1,MSG,kind,remove]);
    assert.equal(f.acks.length,acks+1);
  }
  assert.equal(f.e.keyDown(40),0);assert.equal(f.fifo.length,0);
  assert.equal(f.e.pending_input_packed.value,0);
  assert.equal(f[method](),1);assert.deepEqual(f.message().slice(0,4),[B,0x400,7,0x8888]);
  // Ordinary posted key-shaped messages do not invoke WH_KEYBOARD.
  f.post(A,0x100,41);assert.equal(f[method](),1);
  assert.equal(f.e.hook_dispatch_depth.value,0);assert.equal(f.e.eip.value===proc,false);
  assert.equal(f.e.keyDown(41),0);assert.equal(f.count(),0);
  assert.equal(f.peek(),0,'all queued messages actually consumed');
  assert.equal(f.e.nuc_count.value>0,observe);
  return {messages,frames,acks:f.acks,queue:Array.from(new Uint8Array(f.e.memory.buffer,Q,16*STRIDE)),
    calls:f.calls.filter(([name])=>name!=='host_real_time_ms')};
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
  for(const observed of [0,1])for(const prefix of [0,64]){producerCase(module,observed,prefix);checks++;}
  // Mutation controls use source overrides only, never edit production. A
  // lying success result and a lost observed bit must fail the payload/epoch
  // oracle, independently of whether the module compiles.
  const wrapper=sourceFunction(queueSource,'shared_post_queue_enqueue_observed');
  for(const [label,replacement,pattern] of [
    ['lying producer','(func $shared_post_queue_enqueue_observed (param i32 i32 i32 i32 i32 i32) (result i32) (i32.const 1))',/observed wrapper publishes/],
    ['lost observed bit',wrapper.replace('(local.get $observed) (i32.const 0)','(i32.const 0) (i32.const 0)'),/observed transfer/],
  ]) {
    assert.notEqual(replacement,wrapper,label+' mutation applied');
    const mutant=new WebAssembly.Module(closure({...overrides,[queueFile]:queueSource.replace(wrapper,replacement)},{peek:true}).bytes);
    assert.throws(()=>producerCase(mutant,1),pattern,label+' stays RED');checks++;
  }
  for(const [m,expected,state] of [[control,[0x101,0x100],0x8000],[module,[0x100,0x101],0]]) {
    const f=fixture(m), seen=[];
    assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1),1);
    f.input(A,0x101,40,0,0xc1500001);
    for(let i=0;i<2;i++){assert.equal(f.peek(0,0x100,0x108,1),1);seen.push(f.message()[1]);}
    assert.deepEqual(seen,expected);assert.equal(f.e.keyDown(40),state);checks++;
  }
  {
    const f=fixture(control),seen=[];
    assert.equal(f.e.enqueueFlags(A,0x100,40,0x01500001,1),1);
    f.input(A,0x101,40,0,0xc1500001);
    for(let i=0;i<2;i++){assert.equal(f.peek(0,0x100,0x108),1);seen.push(f.message()[1]);}
    assert.throws(()=>assert.deepEqual(seen,[0x100,0x101],'FIFO ordering mutant'),/FIFO ordering mutant/);
    assert.equal(f.e.keyDown(40),0x8000,'ordering mutant reproduces stuck retrieved key');checks++;
  }
  // Native trace output never supplies an input-consumption receipt. Run the
  // exact queue route twice and compare MSGs, FIFO bytes, API returns, receipts
  // and non-diagnostic imports. Each fixture starts explicitly disarmed.
  for(const method of ['get','peek']) {
    const outcomes=[];
    for(const observe of [false,true]) {
      const f=fixture(module,{observe}),messages=[];
      f.input(A,0x100,40,19,0x01500001);
      assert.equal(f.peek(0,0x100,0x108,0),1);messages.push(f.message());
      assert.equal(f.e.keyDown(40),0,'inspection cannot change retrieved key state');
      f.input(A,0x101,40,20,0xc1500001);
      for(let i=0;i<2;i++){assert.equal(f[method](0,0x100,0x108),1);messages.push(f.message());}
      assert.equal(f.e.keyDown(40),0);assert.equal(f.count(),0);
      assert.deepEqual(f.acks,[[19,1,MSG,2,0],[19,1,MSG,method==='get'?1:2,1],[20,1,MSG,method==='get'?1:2,1]]);
      assert.equal(f.e.nuc_count.value>0,observe,'actual native hook obeys explicit armed state');
      assert.equal(f.e.nuc_overflow.value,0);
      outcomes.push({messages,acks:f.acks,queue:Array.from(new Uint8Array(f.e.memory.buffer,Q,16*STRIDE)),
        calls:f.calls.filter(([name])=>name!=='host_real_time_ms')});
    }
    assert.deepEqual(outcomes[0],outcomes[1],'observer on/off preserves queue results and receipts');checks++;
  }
  // Registry/ancestry and hotkey translation stay real production decisions.
  {
    const f=fixture(module);
    assert.equal(f.e.owner(A),1);assert.equal(f.e.owner(FOREIGN),2);
    assert.equal(f.e.wnd_lookup_generation(A),BigInt(A),'live authored registry lifetime');
    assert.equal(f.e.owner(0x99999),0);
    assert.equal(f.e.matches(CHILD,A),1);assert.equal(f.e.matches(POPUP,A),0);
    assert.equal(f.e.matches(A,CHILD),0);assert.equal(f.e.matches(0,-1),1);
    assert.equal(f.e.matches(A,-1),0);
    f.hotkey();f.input(A,0x100,65,19);
    assert.equal(f.get(0,0x312,0x312),1);
    assert.deepEqual(f.message().slice(0,4),[0,0x312,9,65<<16]);
    assert.deepEqual(f.acks,[[19,1,MSG,1,1]]);checks++;
  }
  // Confirmation rejects incomplete, parked and unsuccessful calls. Native
  // diagnostics cannot override these guards or acknowledge callback entry.
  for(const [token,yielded,sp,result] of [[0,0,4116,1],[19,1,4116,1],[19,0,4096,1],[19,0,4116,0]]) {
    const f=fixture(module,{observe:true});
    f.e.yield_flag.value=yielded;f.write(REGS+16,sp);f.write(REGS,result);
    f.e.confirm(token,MSG,4096,20,1,1);assert.equal(f.acks.length,0);checks++;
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
    f.e.publishHook(0,0x777777);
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
  for(const scope of ['local','global','both'])for(const method of ['get','peek']) {
    const outcomes=[];
    for(const observe of [false,true])outcomes.push(hookCase(module,scope,method,observe));
    assert.deepEqual(outcomes[0],outcomes[1],'hook observer on/off equivalence');checks++;
  }
  {
    const f=fixture(module),idle=f.e.INPUT_IDLE_STATE.value;
    assert.equal(f.e.queueBits(),0);f.e.idleWait();assert.equal(f.read(idle),3,'empty queue commits input idle');
    f.write(idle,0);f.post(A);assert.equal(f.e.queueBits(),0x108);
    f.e.idleWait();assert.equal(f.read(idle),0,'pending post prevents idle even outside retrieval filter');
    assert.equal(f.peek(),1);f.e.incoming_send_pending.value=1;
    f.e.idleWait();assert.equal(f.read(idle),0,'incoming send prevents idle');
    f.e.incoming_send_pending.value=0;f.e.idleWait();assert.equal(f.read(idle),3);
    f.post(A);f.e.idleWait();assert.equal(f.read(idle),3,'committed latch remains set');checks++;
  }
  console.log(`PASS input retrieval ordering: ${checks} grouped cases; final released state, repeats and legal filter bypass`);
  return {checks};
}
if(require.main===module)run();
module.exports={run};

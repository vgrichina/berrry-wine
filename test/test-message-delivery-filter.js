'use strict';

// Whole production module, registry, queue and USER timers. Only the host
// hardware FIFO and clock are deterministic. No game or retained run inputs.
// Contract: https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-getmessage
// https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-peekmessagea
const assert = require('node:assert/strict');
const {bootRenderHarness} = require('./render-helper');
const A = 65537, B = 65538, CHILD = 65539, POPUP = 65540;
const MSG = 12288, STACK = 0x20000;
const extraWat = `
(func (export "filter_setup")
  (global.set $current_thread_id (i32.const 1))
  (global.set $main_hwnd (i32.const 65537))
  (call $wnd_table_set (i32.const 65537) (i32.const 1234))
  (call $wnd_table_set (i32.const 65538) (i32.const 1234))
  (call $wnd_table_set (i32.const 65539) (i32.const 1234))
  (call $wnd_table_set (i32.const 65540) (i32.const 1234))
  (drop (call $wnd_set_style (i32.const 65539) (i32.const 0x40000000)))
  (call $wnd_set_parent (i32.const 65539) (i32.const 65538))
  (call $wnd_set_parent (i32.const 65540) (i32.const 65538)))
(func (export "filter_timer") (param $hwnd i32)
  (i32.store (global.get $TIMER_TABLE) (local.get $hwnd))
  (i32.store offset=4 (global.get $TIMER_TABLE) (i32.const 2))
  (i32.store offset=8 (global.get $TIMER_TABLE) (i32.const 1000))
  (i32.store offset=12 (global.get $TIMER_TABLE) (i32.const 0))
  (i32.store offset=16 (global.get $TIMER_TABLE) (i32.const 0))
  (i32.store offset=16 (global.get $TIMER_SHARED) (i32.const 1)))
(func (export "filter_last_tick") (result i32)
  (i32.load offset=12 (global.get $TIMER_TABLE)))
(func (export "filter_fetch") (param $peek i32) (param $hwnd i32)
    (param $min i32) (param $max i32) (param $remove i32) (result i32)
  (global.set $yield_flag (i32.const 0))
  (if (local.get $peek)
    (then (call $handle_PeekMessageA_fetch (i32.const 12288) (local.get $hwnd)
      (local.get $min) (local.get $max) (local.get $remove) (i32.const 0)))
    (else (call $handle_GetMessageA_fetch (i32.const 12288) (local.get $hwnd)
      (local.get $min) (local.get $max) (i32.const 0) (i32.const 0))))
  (i32.load (global.get $reg_base)))
(func (export "filter_quit") (global.set $quit_flag (i32.const 2)))
(func (export "filter_yield") (result i32) (global.get $yield_flag))
`;

async function sourceCases(source) {
  const fifo = [], idle = [];
  let current;
  const {exports:e, memory} = await bootRenderHarness({extraWat, fonts:'none', extraHostOverrides:{
    get_ticks:()=>1150,
    check_input:()=>{current=fifo.shift(); return current ? (65<<16)|current.msg : 0;},
    check_input_hwnd:()=>current.hwnd, check_input_lparam:()=>0x12340001,
    input_pump_idle:(...scope)=>idle.push(scope),
  }});
  e.filter_setup();
  const view = () => new DataView(memory.buffer, e.get_guest_base()+MSG, 28);
  const message = () => Array.from({length:7},(_,i)=>view().getUint32(i*4,true));
  const msg = source==='timer' ? 0x113 : source==='hardware' ? 0x100 : 0x500;
  const seed = hwnd => {
    if(source==='posted') e.post_message_q(hwnd,msg,65,0x12340001);
    if(source==='hardware') fifo.push({hwnd,msg});
    if(source==='timer') e.filter_timer(hwnd);
  };
  const fetch = (peek,h,min,max,remove=1) => {
    e.set_esp(STACK); e.set_eax(0xdead);
    new Uint8Array(memory.buffer,e.get_guest_base()+MSG,28).fill(0xa5);
    return e.filter_fetch(peek,h,min,max,remove);
  };
  const excluded = (peek,h,min,max) => {
    const beforeTick=e.filter_last_tick();
    assert.equal(fetch(peek,h,min,max),peek?0:0xdead);
    assert.equal(e.filter_yield(),peek?0:1);
    assert.equal(e.get_esp(),STACK+(peek?24:0),'empty stack/blocked continuation');
    assert.deepEqual(message(),Array(7).fill(0xa5a5a5a5),'excluded MSG untouched');
    assert.deepEqual(idle.at(-1),[1,h,min,max],'exact host query scope');
    if(source==='timer') assert.equal(e.filter_last_tick(),beforeTick,'excluded timer period retained');
  };
  const delivered = (peek,h,min,max,expected,remove=1) => {
    const before=idle.length;
    assert.equal(fetch(peek,h,min,max,remove),1);
    assert.equal(e.filter_yield(),0);
    assert.equal(e.get_esp(),STACK+(peek?24:20));
    assert.deepEqual(message().slice(0,3),[expected,msg,source==='timer'?2:65]);
    assert.equal(message()[4],1150,'complete MSG tail');
    assert.equal(idle.length,before,'successful retrieval never acknowledges exhaustion');
  };
  for(const peek of [0,1]) {
    seed(A);
    excluded(peek,B,msg,msg); // Original three independent full-module failures.
    excluded(peek,0,msg+1,msg+2);
    excluded(peek,-1,0,0);
    delivered(peek,A,msg,msg,A); // Countercheck: same pending message, no reseed.
    seed(CHILD); delivered(peek,B,msg-1,msg,CHILD); // Inclusive upper endpoint.
    seed(CHILD); delivered(peek,B,msg,msg+1,CHILD); // Inclusive lower endpoint.
    seed(POPUP); excluded(peek,B,0,0); // Parent link without WS_CHILD is excluded.
    delivered(peek,0,0,0,POPUP);
  }
  seed(A);
  delivered(1,A,0,0,A,0);
  const retained=message();
  delivered(1,A,0,0,A,0); assert.deepEqual(message(),retained,'repeat PM_NOREMOVE');
  excluded(1,B,msg,msg);
  delivered(0,A,msg,msg,A); // Peek/Get share a single pending message.
  if(source==='posted') {
    for(const [h,m,id] of [[A,0x500,1],[B,0x501,2],[A,0x500,3]]) e.post_message_q(h,m,id,0);
    assert.equal(fetch(0,B,0x501,0x501),1); assert.equal(message()[2],2);
    for(const id of [1,3]) {assert.equal(fetch(0,A,0,0),1);assert.equal(message()[2],id);}
    e.post_message_q(0,0x502,4,0);
    assert.equal(fetch(0,-1,0,0),1);assert.deepEqual(message().slice(0,3),[0,0x502,4]);
    e.post_message_q(0,0x12,9,0);
    assert.equal(fetch(1,B,0x500,0x500,0),1);assert.equal(message()[1],0x12);
    assert.equal(fetch(0,B,0x500,0x500),0);assert.equal(message()[1],0x12);
  }
  e.filter_quit();
  for(let i=0;i<2;i++) {assert.equal(fetch(1,B,msg,msg,0),1);assert.equal(message()[1],0x12);}
  assert.equal(fetch(0,B,msg,msg),0);assert.equal(message()[1],0x12);
  if(source==='timer') {
    e.filter_timer(0);assert.equal(fetch(0,-1,msg,msg),1);assert.equal(message()[0],0);
  }
  console.log(`PASS full module ${source}: HWND/descendant/range/thread/retention/PM_NOREMOVE/stack/idle scope`);
}

(async()=>{
  for(const name of ['getmessage-hardware-input-filter','getmessage-posted-filter',
    'user-timer-peek-filter','user-timer-getmessage-filter']) require('./test-'+name+'.cjs').run();
  for(const source of ['posted','hardware','timer']) {await sourceCases(source);global.gc?.();}
})()
  .catch(error=>{console.error(error);process.exitCode=1;});

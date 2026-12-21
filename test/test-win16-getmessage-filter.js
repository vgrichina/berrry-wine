'use strict';

// Whole production module: real far USER.108/109 thunks, bridge, selector and
// HWND maps, queue and timers. Synthetic windows/guest code and a fixed host
// clock isolate the API contract; no game or Windows reference is required.
const assert = require('node:assert/strict');
const {bootRenderHarness} = require('./render-helper');
const word = n => [n & 255, n >>> 8 & 255];

(async () => {
  require('./test-win16-getmessage-filter.cjs').run();
  let ticks = 0;
  const idle = [];
  const {exports:e, memory} = await bootRenderHarness({fonts:'none', extraHostOverrides:{
    get_ticks:()=>ticks, input_pump_idle:(...scope)=>idle.push(scope),
  }, extraWat:`
    (func (export "test_init")
      (global.set $is_win16 (i32.const 1))
      (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
      (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
      (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
      ;; Match the NE loader's allocation frontier: these three live segments
      ;; must not be reallocated/zeroed by the first call32 scratch allocation.
      (call $win16_next_seg_set (i32.const 4))
      (global.set $WIN16_THUNK_SEL (call $win16_index_to_sel (i32.const 3)))
      (global.set $code16 (i32.const 1))
      (call $win16_set_sreg (i32.const 1) (call $win16_index_to_sel (i32.const 1)))
      (call $win16_set_sreg (i32.const 2) (call $win16_index_to_sel (i32.const 2)))
      (call $win16_set_sreg (i32.const 3) (call $win16_index_to_sel (i32.const 2))))
    (func (export "test_window") (param $parent i32) (result i32)
      (local $h i32)
      (local.set $h (global.get $next_hwnd))
      (global.set $next_hwnd (i32.add (local.get $h) (i32.const 1)))
      (call $wnd_table_set (local.get $h) (global.get $WNDPROC_CTRL_NATIVE))
      (drop (call $wnd_set_style (local.get $h)
        (select (i32.const 0x40000000) (i32.const 0) (local.get $parent))))
      (call $wnd_set_parent (local.get $h) (local.get $parent))
      (local.get $h))
    (func (export "test_narrow") (param $h i32) (result i32) (call $win16_h16 (local.get $h)))
    (func (export "test_thunk") (param $ordinal i32) (result i32)
      (call $win16_thunk_for (i32.const 2) (local.get $ordinal) (i32.const 0)))
    (func (export "test_post") (param $h i32) (param $m i32) (param $w i32) (param $l i32)
      (drop (call $post_queue_push (local.get $h) (local.get $m) (local.get $w) (local.get $l))))
    (func (export "test_timer") (param $h i32)
      (drop (call $timer_set_id (local.get $h) (i32.const 7) (i32.const 10) (i32.const 0))))
    (func (export "test_quit") (global.set $quit_flag (i32.const 1)))
    (func (export "test_bridge") (result i32) (global.get $win16_in_call32))
  `});
  e.test_init();
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const write = (p,b) => b.forEach((v,i)=>e.guest_write8(p+i,v));
  const rd16 = p => new DataView(memory.buffer).getUint16(e.guest_to_wasm(p)>>>0,true);
  const a=e.test_window(0), b=e.test_window(0), child=e.test_window(a);
  const ha=e.test_narrow(a), hb=e.test_narrow(b), hc=e.test_narrow(child);
  assert.notEqual(ha,a,'fixture needs a mapped HWND');
  function query(h,min,max,peek=false,remove=1) {
    // Pascal pushes lpMsg (segment then offset), HWND, min, max, [remove].
    const args=[0x17,0x900,h,min,max,...(peek?[remove]:[])];
    const code=[...args.flatMap(v=>[0x68,...word(v)]),0x9a,...word(e.test_thunk(peek?109:108)),0x1f,0];
    write(0x100100,code); write(0x100100+code.length,[0xeb,0xfe]);
    e.invalidate_code_range(0x100100,code.length+2);
    const liveCode=Buffer.from([...code,0xeb,0xfe]);
    assert.deepEqual(Buffer.from(raw(0x100100,liveCode.length)),liveCode,'fixture writes complete guest caller');
    raw(0x110800,0x200).fill(0xa5);raw(0x11df00,0x200).fill(0xa5);
    e.set_esp(0x11e000);e.set_eip(0x100100);e.clear_yield();
    e.set_ebp(0x5678);e.set_esi(0x6789);e.set_edi(0x789a);
    const stop=0x100100+code.length;e.set_bp(stop);
    try { e.run(10000); } finally {
      e.set_bp(0);
      assert.deepEqual(Buffer.from(raw(0x100100,liveCode.length)),liveCode,'API preserves live guest caller');
    }
    assert.equal(e.get_eip(),stop,'far return reaches caller');
    assert.equal(e.get_esp(),0x11e000,'far return and all Pascal arguments popped');
    assert.equal(e.get_ebp(),0x5678);assert.equal(e.get_esi(),0x6789);assert.equal(e.get_edi(),0x789a);
    assert.equal(e.test_bridge(),0,'scratch bridge closed');
    assert(raw(0x110800,0x100).every(v=>v===0xa5));
    assert(raw(0x110912,0xee).every(v=>v===0xa5),'MSG is exactly eighteen bytes');
    assert(raw(0x11df00,0x80).every(v=>v===0xa5),'lower stack guard');
    assert(raw(0x11e000,0x100).every(v=>v===0xa5),'upper stack guard');
    const r={ax:e.get_eax()&65535,h:rd16(0x110900),m:rd16(0x110902),w:rd16(0x110904),
      l:e.guest_read32(0x110906)>>>0};
    e.clear_yield();return r;
  }
  const expected=(h,m,w,l)=>({ax:1,h,m,w,l});
  // Exclude the earlier sibling and lower message; both inclusive endpoints
  // must be deliverable, including a child of the explicitly selected HWND.
  e.test_post(b,0x8123,1,11);e.test_post(a,0x8122,2,22);
  e.test_post(child,0x8123,3,33);e.test_post(a,0x8124,4,44);
  assert.deepEqual(query(ha,0x8123,0x8124),expected(hc,0x8123,3,33));
  assert.equal(e.get_post_queue_count(),3);
  assert.deepEqual(query(ha,0x8123,0x8124),expected(ha,0x8124,4,44));
  assert.equal(e.get_post_queue_count(),2);
  assert.deepEqual(query(hb,0x8123,0x8123),expected(hb,0x8123,1,11));
  assert.deepEqual(query(0,0,0),expected(ha,0x8122,2,22));
  assert.equal(e.get_post_queue_count(),0);
  e.test_post(a,0xffff,0xfedc,0x89abcdef);
  assert.deepEqual(query(ha,0xffff,0xffff,true,0),expected(ha,0xffff,0xfedc,0x89abcdef));
  assert.equal(e.get_post_queue_count(),1,'Peek NOREMOVE retains message');
  assert.deepEqual(query(ha,0xffff,0xffff),expected(ha,0xffff,0xfedc,0x89abcdef));
  e.test_timer(b);ticks=10;
  const before=idle.length;
  assert.deepEqual(query(ha,0x113,0x113),expected(0,0,0,0),'existing empty-query WM_NULL bridge');
  assert(idle.length>before);assert.deepEqual(idle.at(-1).slice(1),[a,0x113,0x113],'scoped idle contract');
  assert.deepEqual(query(hb,0x113,0x113),expected(hb,0x113,7,0),'excluded timer remains due');
  e.test_post(a,0x501,5,55);
  assert.deepEqual(query(hb,0x501,0x501),expected(0,0,0,0),'fresh empty query');
  assert.deepEqual(query(ha,0x501,0x501),expected(ha,0x501,5,55),'fresh invocation rereads filters');
  e.test_post(b,0x502,6,66);e.test_quit();
  const quit=query(ha,0x8123,0x8123);assert.equal(quit.ax,0);assert.equal(quit.m,0x12);
  assert.equal(e.get_post_queue_count(),1,'WM_QUIT leaves excluded post');
  console.log('PASS whole-module Win16 far USER GetMessage/PeekMessage filters, FIFO retention, timer, idle, quit and Pascal ABI');
})().catch(err=>{console.error(err);process.exitCode=1;});

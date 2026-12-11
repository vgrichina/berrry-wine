'use strict';
const assert = require('node:assert/strict');
const {bootRenderHarness} = require('./render-helper');
const {modalImage} = require('./helpers/ne-modal-destroy-image');

// The NE loader and relocated USER calls create a genuine far WNDPROC. The
// small seam supplies the scheduler's launched-task registration, not a window
// or callback pointer. DOS termination then reaches ordinary host retirement.
const extraWat = `
 (func (export "test_register_launched_task")
   (global.set $win16_task_module (i32.const 13))
   (global.set $win16_task_slot (i32.const 0)))
`;
function image() {
  const {b} = modalImage(); b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[];
  const emit=(...a)=>c.push(...a),word=n=>emit(n&255,n>>>8&255);
  const push=n=>{emit(0x68);word(n);};
  const store=(o,n)=>{emit(0xc7,0x06);word(o);word(n);};
  const api=n=>{emit(0x9a);relocs.push({at:c.length,n});word(0xffff);word(0);};
  const dataPtr=o=>{emit(0x1e);push(o);};
  // WNDCLASS, including the actual runtime CS and DS selectors.
  store(0x102,0); refs.push(c.length-2);
  emit(0x8c,0x0e,0x04,0x01,0x8c,0x1e,0x18,0x01);
  store(0x116,0x180); dataPtr(0x100); api(57);emit(0xa3,0x02,0);
  dataPtr(0x180);dataPtr(0x180);push(0x8000);push(0);
  for(const n of [10,10,80,40,0,0,0,0,0])push(n);
  api(41);emit(0xa3,0,0);
  // A real timer exercises resource cleanup alongside the far procedure.
  emit(0x50);push(71);push(10);push(0);push(0);api(10);
  emit(0xb8,0x27,0x4c,0xcd,0x21,0xeb,0xfe);
  const proc=c.length;
  // CreateWindow's NCCREATE/CREATE notifications use the true Pascal ABI.
  emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});
  b.set(c,0x200);b.write('ExitWindow\0',0x1800+0x180);
  b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach(({at,n},i)=>{const o=0x1202+i*8;b[o]=3;b[o+1]=1;
    b.writeUInt16LE(at,o+2);b.writeUInt16LE(1,o+4);b.writeUInt16LE(n,o+6);});
  return b;
}
(async()=>{
  const exits=[];
  const {exports:e,memory}=await bootRenderHarness({extraWat,fonts:'none',
    extraHostOverrides:{exit_thread:code=>exits.push(code)}});
  const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());
  assert(e.load_ne(b.length));e.set_current_thread_id(2);e.test_register_launched_task();
  for(let n=0;n<100&&e.get_yield_reason()!==2;n++)e.run(500);
  assert.equal(e.get_yield_reason(),2,'actual DOS 4Ch terminates the launched task');
  assert.deepEqual(exits,[39],'AL is the thread exit status');
  const data=e.win16_seg_base(2),h16=e.guest_read8(data)|(e.guest_read8(data+1)<<8);
  assert(h16,'CreateWindow returned a real HWND');
  const hwnd=e.get_main_hwnd();
  assert.equal(e.get_window_thread(hwnd),2,'the terminated task owns the window');
  assert(e.wnd_get_proc_export(hwnd)>>>16,'the window has a far procedure');
  // This is the same export ThreadManager calls after run returns. Before
  // the fix it treats selector:offset as flat x86 code and traps in teardown.
  assert.doesNotThrow(()=>e.wnd_destroy_thread_windows(2));
  assert.equal(e.wnd_get_proc_export(hwnd),0,'window registration is retired');
  assert.equal(e.wnd_destroy_thread_windows(2),0,'retirement is idempotent');
  assert.equal(e.is_code16(),1,'the retired task keeps its execution personality');
  assert.equal(e.get_eip(),0,'cleanup cannot revive the terminated guest');
  assert.equal(e.get_yield_reason(),2,'cleanup preserves termination');
  console.log('PASS launched NE task termination retires its window without decoding a far pointer as flat code');
})().catch(e=>{console.error(e);process.exitCode=1;});

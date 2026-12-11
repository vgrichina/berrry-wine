'use strict';

// Whole canonical module, genuine NE loader relocations and far USER calls.
// Only the host clock is controlled. No source replacement or extra exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {modalImage} = require('./helpers/ne-modal-destroy-image');

function timerImage() {
  const {b} = modalImage();
  b.fill(0, 0x200, 0x1800);
  const c=[], labels={}, refs=[], relocs=[];
  const emit=(...v)=>c.push(...v), word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const label=n=>{assert.equal(labels[n],undefined);labels[n]=c.length;};
  const ptr=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
  const jump=(op,n)=>{
    if(op!==0xeb)emit(op^1,3); // inverse condition skips a near JMP
    emit(0xe9);refs.push({at:c.length,n,relative:true});word(0);
  };
  const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(0xffff);word(0);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const prologue=()=>emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
  const epilogue=()=>emit(0xb8,1,0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
  const post=(hwnd,msg,id,callback=false)=>{
    if(hwnd) mempush(hwnd);else push(0);
    push(msg);push(id);if(callback)ptr('timer');else {push(0);push(0);}
    api(110);
  };
  // GlobalAlloc and a real Win16 dialog template with a STATIC child.
  push(0);push(0);push(64);api(15,2);save(0);
  emit(0x8e,0xc0,0x33,0xff,0xb9,32,0,0x33,0xc0,0xf3,0xab);
  const esword=(o,v)=>emit(0x26,0xc7,0x06,o,0,v&255,v>>>8&255);
  const esbyte=(o,v)=>emit(0x26,0xc6,0x06,o,0,v);
  esword(0,0x80);esword(2,0x80c8);esbyte(4,1);esword(9,100);esword(11,60);
  esword(16,8);esword(18,8);esword(20,64);esword(22,20);
  esword(24,7);esword(28,0x5000);esbyte(30,0x82);
  // Nested DispatchMessage's opaque MSG16: NULL HWND, WM_TIMER, far callback.
  store(0x82,0x113);store(0x84,0x55);
  emit(0xb8);refs.push({at:c.length,n:'timer'});word(0);save(0x86);
  emit(0x8c,0xc8);save(0x88);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
  emit(0x8b,0xc4);save(0x20);
  emit(0x1e);mempush(0);push(0);ptr('dialog');api(218);save(2);
  emit(0x8b,0xc4);save(0x22);emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0);
  store(0x7e,0x600d);label('done');jump(0xeb,'done');

  label('dialog');prologue();
  emit(0x81,0x7e,12,0x10,1);jump(0x75,'notInit');
  emit(0x8b,0x46,14);save(8);emit(0x50);push(7);api(91);save(10);
  // Subclass the child through real SetWindowLong, giving ordinary timers a
  // different WNDPROC from the dialog and callback.
  emit(0x50);push(0xfffc);ptr('child');api(136);
  post(0,0x113,0x31,true);post(8,0x113,0xfedc,true);post(10,0x113,0xffff,true);
  post(8,0x113,0x44);post(10,0x113,0x45);
  post(0,0x501,0x66,true); // far-looking non-timer thread payload is not callable
  post(0,0x113,0x67);     // no callback and no window
  post(8,0x502,0);
  // Also exercise a real generated thread timer after the posted FIFO drains.
  push(0);push(0);push(10);ptr('timer');api(10);save(6);
  jump(0xeb,'dialogReturn');
  label('notInit');emit(0x81,0x7e,12,0x13,1);jump(0x75,'notTimer');
  emit(0xff,0x06,0x30,0,0x8b,0x46,10);save(0x32);
  emit(0x8b,0x46,6);save(0x34);emit(0x8b,0x46,8);save(0x36);
  label('notTimer');emit(0x81,0x7e,12,2,5);jump(0x75,'dialogReturn');store(0x70,1);
  label('dialogReturn');epilogue();

  label('child');prologue();emit(0x81,0x7e,12,0x13,1);jump(0x75,'childReturn');
  emit(0xff,0x06,0x38,0,0x8b,0x46,10);save(0x3a);
  emit(0x8b,0x46,6);save(0x3c);emit(0x8b,0x46,8);save(0x3e);
  label('childReturn');epilogue();

  label('timer');prologue();
  // Invocation records: HWND, message, ID, tick DWORD, far return, clock DWORD,
  // BP. Real callback code executes RETF 10, including a reentrant callback.
  emit(0x8b,0x3e,0x40,0,0x6b,0xff,20,0x81,0xc7,0,1,0xff,0x06,0x40,0);
  [14,12,10,6,8,2,4].forEach((off,i)=>emit(0x8b,0x46,off,0x89,0x45,2*i));
  api(13);emit(0x89,0x45,14,0x89,0x55,16,0x89,0x6d,18);
  emit(0x83,0x7e,10,0x31);jump(0x75,'notReenter');
  emit(0x8b,0xc4);save(0x42);emit(0x1e);push(0x80);api(114);
  emit(0x8b,0xc4);save(0x44);emit(0xff,0x06,0x46,0);
  label('notReenter');emit(0x8b,0x46,10,0x3b,0x06,6,0);jump(0x75,'timerReturn');
  push(0);mempush(6);api(12);mempush(8);push(42);api(88);
  label('timerReturn');epilogue();
  for(const r of refs) {
    assert.notEqual(labels[r.n],undefined);
    const v=r.relative?labels[r.n]-r.at-2:labels[r.n];
    c[r.at]=v&255;c[r.at+1]=v>>>8&255;
  }
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{
    const p=0x1202+8*i;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);
    b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);
  });
  return b;
}

(async()=>{
  const file=process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  let ticks=0x12345678;
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes),
    extraHostOverrides:{get_ticks:()=>ticks}});
  const image=timerImage();new Uint8Array(memory.buffer).set(image,e.get_staging());assert(e.load_ne(image.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  const until=(offset,value)=>{
    for(let i=0;i<100&&get(offset)!==value;i++){e.clear_yield();e.run(500);}
    assert.equal(get(offset),value,'bounded NE guest checkpoint '+offset);
  };
  until(0x70,1);
  const records=()=>Array.from({length:get(0x40)},(_,i)=>Array.from({length:10},(_,j)=>get(0x100+i*20+j*2)));
  console.log('posted phase '+JSON.stringify({records:records(),dialogTimer:get(0x30),childTimer:get(0x38)}));
  assert.equal(get(0x40),4,'three modal TIMERPROCs plus nested DispatchMessage TIMERPROC');
  const posted=records(), hwnds=[0,0,get(8),get(10)],ids=[0x31,0x55,0xfedc,0xffff];
  posted.forEach((r,i)=>{
    assert.deepEqual(r.slice(0,5),[hwnds[i],0x113,ids[i],0x5678,0x1234]);
    assert.deepEqual(r.slice(7,9),[0x5678,0x1234],'same domain as real USER.GetTickCount');
    assert(r[5]||r[6],'far return address');
  });
  assert.deepEqual(posted[0].slice(5,7),posted[2].slice(5,7),'same modal pump continuation');
  assert.deepEqual(posted[0].slice(5,7),posted[3].slice(5,7));
  assert.notDeepEqual(posted[0].slice(5,7),posted[1].slice(5,7),'nested dispatch returns to callback');
  assert.equal(get(0x42),get(0x44),'reentrant far call pops its full Pascal frame');assert.equal(get(0x46),1);
  assert.deepEqual([get(0x30),get(0x32),get(0x34),get(0x36)],[1,0x44,0,0],'ordinary dialog timer retains WNDPROC payload');
  assert.deepEqual([get(0x38),get(0x3a),get(0x3c),get(0x3e)],[1,0x45,0,0],'ordinary child timer retains WNDPROC payload');
  assert.equal(e.get_post_queue_count(),0,'negative thread controls drained without callback');
  ticks=0x89abcdef;until(0x7e,0x600d);
  const all=records();console.log('generated timer phase '+JSON.stringify(all));
  assert.equal(all.length,5,'generated NULL-HWND timer invokes callback once');
  assert.deepEqual(all[4].slice(0,5),[0,0x113,get(6),0xcdef,0x89ab]);
  assert.deepEqual(all[4].slice(7,9),[0xcdef,0x89ab],'sampled dispatch tick DWORD');
  assert.equal(get(2),42,'callback EndDialog result survives callback return');
  assert.equal(get(0x20),get(0x22),'modal return pops original far Pascal frame');
  assert.deepEqual([get(0x24),get(0x26),get(0x28)],[0x5a5a,0x6b6b,0x7c7c],'nonvolatile registers restored');
  require('./test-win16-modal-timer-routing.cjs');
  console.log('PASS whole-module NE modal TIMERPROC routing, NULL HWND, generated timer, far Pascal return and reentry');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

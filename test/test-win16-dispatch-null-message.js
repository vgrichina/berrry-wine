'use strict';

// Whole shipped module: genuine NE imports, RegisterClass/CreateWindow and
// USER.114 far calls. Callback machine code executes RETF 10 itself. The
// extraction fixture below separately covers the native bridge boundary.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {modalImage} = require('./helpers/ne-modal-destroy-image');

function dispatchImage() {
  const {b} = modalImage(); b.fill(0, 0x200, 0x1800);
  const c=[], refs=[], labels={}, relocs=[], cases=[];
  const emit=(...v)=>c.push(...v), word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const label=n=>{assert.equal(labels[n],undefined);labels[n]=c.length;};
  const pointer=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const codeOffset=(o,n)=>{emit(0xb8);refs.push({at:c.length,n});word(0);save(o);};
  const jump=(op,n)=>{
    if(op!==0xeb)emit(op^1,3);
    emit(0xe9);refs.push({at:c.length,n,relative:true});word(0);
  };
  // WNDCLASS16 at DS:0x80; hInstance is the loader's entry DI.
  emit(0x89,0x3e,0,0); codeOffset(0x82,'window');emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  // Class name is data, no synthetic registration or table writes.
  emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);
  api(41);save(4);store(0x20,1);
  // Nested MSG16 has a separate address and zero payload.
  emit(0xa1,4,0);save(0x120);store(0x124,4);
  function dispatch(name,{hwnd='window',msg=0,wp=0,lp=0,callback=false,want=0,kind='window'}={}) {
    const p=0x800+cases.length*18,o=0x200+cases.length*16;
    const descriptor={name,p,o,hwnd,msg,wp,lp,callback,want,kind};cases.push(descriptor);
    if(hwnd==='window'){emit(0xa1,4,0);save(p);}else store(p,hwnd);
    store(p+2,msg);store(p+4,wp);
    if(callback){codeOffset(p+6,'timer');emit(0x8c,0xc8);save(p+8);}
    else {store(p+6,lp&0xffff);store(p+8,lp>>>16);}
    [0x3344,0x1122,0x7788,0x5566].forEach((v,i)=>store(p+10+i*2,v));
    emit(0x8b,0xc4);save(o+4);
    emit(0xa1,0x40,0);save(o+14);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
    emit(0x1e);push(p);api(114);save(o);emit(0x89,0x16);word(o+2);
    emit(0x8b,0xc4);save(o+6);emit(0x89,0x1e);word(o+8);
    emit(0x89,0x36);word(o+10);emit(0x89,0x3e);word(o+12);
  }
  dispatch('WM_NULL zero parameters and zero result');
  dispatch('WM_NULL high WORD only LONG',{wp:1,lp:0x89abcdef,want:0x80000000});
  dispatch('WM_NULL full LONG',{wp:2,lp:0xffffffff,want:0x76543210});
  dispatch('WM_NULL minus one LONG',{wp:3,want:0xffffffff});
  dispatch('WM_NULL nested dispatch',{wp:5,want:0xfedc3210});
  dispatch('WM_NULL opaque far payload',{wp:2,callback:true,want:0x76543210});
  dispatch('ordinary nonzero message opaque far payload',{msg:0x401,wp:2,callback:true,want:0x76543210});
  dispatch('NULL HWND WM_NULL opaque payload',{hwnd:0,callback:true,kind:'none'});
  dispatch('NULL HWND ordinary message',{hwnd:0,msg:0x401,callback:true,kind:'none'});
  dispatch('NULL HWND timer without callback',{hwnd:0,msg:0x113,kind:'none'});
  // An unregistered low handle avoids Win16 handle-map corruption/sentinels.
  dispatch('unregistered HWND WM_NULL',{hwnd:0x42,callback:true,kind:'none'});
  dispatch('unregistered HWND ordinary message',{hwnd:0x42,msg:0x401,kind:'none'});
  dispatch('window WM_TIMER without callback',{msg:0x113,wp:2,want:0x76543210});
  // TIMERPROC returns void: only its invocation and ABI are asserted.
  dispatch('window TIMERPROC',{msg:0x113,wp:0xfedc,callback:true,kind:'timer'});
  dispatch('NULL HWND TIMERPROC',{hwnd:0,msg:0x113,wp:0xffff,callback:true,kind:'timer'});
  store(0x7e,0x600d);label('done');jump(0xeb,'done');

  const prologue=()=>emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
  function record(kind) {
    emit(0x8b,0x3e,0x40,0,0x6b,0xff,16,0x81,0xc7,0,5,0xff,0x06,0x40,0);
    [14,12,10,6,8,2,4].forEach((off,i)=>emit(0x8b,0x46,off,0x89,0x45,i*2));
    emit(0xc7,0x45,14);word(kind);
  }
  const restore=()=>emit(0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
  label('window');prologue();emit(0x83,0x3e,0x20,0,0);jump(0x74,'creating');
  record(1);
  emit(0x83,0x7e,10,5);jump(0x75,'notNested');
  emit(0x8b,0xc4);save(0x60);emit(0x1e);push(0x120);api(114);save(0x64);
  emit(0x89,0x16,0x66,0,0x8b,0xc4);save(0x62);
  emit(0xb8,0x10,0x32,0xba,0xdc,0xfe);jump(0xeb,'windowReturn');
  label('notNested');emit(0x83,0x7e,10,4);jump(0x75,'notFour');
  emit(0xb8,0x67,0x45,0xba,0xab,0x89);jump(0xeb,'windowReturn');
  label('notFour');emit(0x83,0x7e,10,3);jump(0x75,'notThree');
  emit(0xb8,0xff,0xff,0xba,0xff,0xff);jump(0xeb,'windowReturn');
  label('notThree');emit(0x83,0x7e,10,2);jump(0x75,'notTwo');
  emit(0xb8,0x10,0x32,0xba,0x54,0x76);jump(0xeb,'windowReturn');
  label('notTwo');emit(0x83,0x7e,10,1);jump(0x75,'zeroReturn');
  emit(0x33,0xc0,0xba,0,0x80);jump(0xeb,'windowReturn');
  label('zeroReturn');emit(0x33,0xc0,0x33,0xd2);jump(0xeb,'windowReturn');
  label('creating');emit(0xb8,1,0,0x33,0xd2);
  label('windowReturn');restore();
  label('timer');prologue();record(2);emit(0x33,0xc0,0x33,0xd2);restore();
  refs.forEach(r=>{
    assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-2:labels[r.n];
    c[r.at]=v&255;c[r.at+1]=v>>>8&255;
  });
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{
    const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);
    b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);
  });
  b.write('DispatchNull\0',0x1800+0xc0,'ascii');
  return {b,cases,labels};
}

(async()=>{
  const file=process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes),
    extraHostOverrides:{get_ticks:()=>0x89abcdef}});
  const {b,cases,labels}=dispatchImage();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'bounded real NE guest completion');assert(get(2),'RegisterClass succeeded');assert(get(4),'CreateWindow succeeded');
  const records=Array.from({length:get(0x40)},(_,i)=>Array.from({length:8},(_,j)=>get(0x500+i*16+j*2)));
  console.log('dispatch records '+JSON.stringify(records));
  const failures=[];const check=(name,fn)=>{try{fn();console.log('PASS '+name);}catch(error){failures.push(name);console.error('FAIL '+name+'\n'+error.stack);}};
  for(const [index,t] of cases.entries())check(t.name,()=>{
    const hwnd=t.hwnd==='window'?get(4):t.hwnd;
    const cs=get(0x84),lp=t.callback?(cs*65536+labels.timer)>>>0:t.lp;
    assert.deepEqual(Array.from({length:9},(_,i)=>get(t.p+i*2)),
      [hwnd,t.msg,t.wp,lp&0xffff,lp>>>16,0x3344,0x1122,0x7788,0x5566],'MSG16 stays unchanged');
    assert.equal(get(t.o+4),get(t.o+6),'actual far Pascal stack cleanup');
    assert.deepEqual([get(t.o+8),get(t.o+10),get(t.o+12)],[0x5a5a,0x6b6b,0x7c7c]);
    const first=get(t.o+14),end=index+1<cases.length?get(cases[index+1].o+14):records.length;
    assert.equal(end-first,t.kind==='none'?0:t.wp===5?2:1,'independent callback count');
    if(t.kind==='none')return; // invalid HWND return value is not a historical oracle
    const r=records[first];assert(r,'callback executed');
    assert.deepEqual(r.slice(0,5),[hwnd,t.msg,t.wp,t.kind==='timer'?0xcdef:lp&0xffff,t.kind==='timer'?0x89ab:lp>>>16]);
    assert.equal(r[7],t.kind==='timer'?2:1);assert(r[5]||r[6],'actual far callback return address');
    if(t.kind==='window')assert.deepEqual([get(t.o),get(t.o+2)],[t.want&0xffff,t.want>>>16],'full DX:AX result');
    if(t.wp===5){
      const nested=records[first+1];assert.deepEqual(nested.slice(0,5),[get(4),0,4,0,0]);
      assert.notDeepEqual(nested.slice(5,7),r.slice(5,7),'nested return belongs to outer callback');
    }
  });
  check('exact callback count excludes all NULL/invalid HWND negative controls',()=>
    assert.equal(records.length,cases.filter(t=>t.kind!=='none').length+1));
  check('nested frame and LONG result survive reentry',()=>{
    assert.equal(get(0x60),get(0x62));assert.deepEqual([get(0x64),get(0x66)],[0x4567,0x89ab]);
  });
  check('extracted bridge, modeless procedure and boundary assertions',()=>require('./test-win16-dispatch-null-message.cjs').run());
  assert.equal(failures.length,0,failures.join(', '));
  console.log('PASS whole-module Win16 DispatchMessage WM_NULL, thread messages, TIMERPROC, Pascal ABI and reentry');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

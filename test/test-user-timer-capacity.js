'use strict';

// Full canonical timer capacity contract through loader-relocated far calls and
// public Win32 GetProcAddress thunks. No extracted USER functions in this proof.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {BASE}=require('../lib/region-map.generated');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
function image(){
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],refs=[],labels={},relocs=[],cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(0xffff);word(0);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const ptr=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
  const hwnd=()=>emit(0xff,0x76,14),child=()=>emit(0xff,0x36,10,0),nil=()=>push(0);
  const set=(h,id)=>{h();push(id);push(10);push(0);push(0);api(10);};
  function timer(name,h,id,want,interval=10){
    const o=0x100+cases.length*16;cases.push({name,o,want});
    emit(0x8b,0xc4);save(o+4);emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
    h();push(id);push(interval);push(0);push(0);
    emit(0x66,0xb8,0x44,0x33,0x22,0x11);api(10);emit(0x66,0xa3);word(o);
    emit(0x8b,0xc4);save(o+6);emit(0x89,0x1e);word(o+8);
    emit(0x89,0x36);word(o+10);emit(0x89,0x3e);word(o+12);
    emit(0xa1);word(o);
  }
  const kill=(h,id)=>{h();push(id);api(12);};
  const checkpoint=n=>{store(0x7c,n);const at=c.length;emit(0x83,0x3e,0x7a,0,n,0x75,(at-c.length-7)&255);};
  push(0);push(0);push(64);api(15,2);save(0);
  emit(0x8e,0xc0,0x33,0xff,0xb9,32,0,0x33,0xc0,0xf3,0xab);
  const ew=(o,v)=>emit(0x26,0xc7,0x06,o,0,v&255,v>>>8&255);
  const eb=(o,v)=>emit(0x26,0xc6,0x06,o,0,v);
  ew(0,0x80);ew(2,0x80c8);eb(4,1);ew(9,100);ew(11,60);
  ew(16,8);ew(18,8);ew(20,64);ew(22,20);ew(24,7);ew(28,0x5000);eb(30,0x82);
  emit(0x1e,0xff,0x36,0,0);push(0);ptr('dialog');api(218);save(2);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  labels.dialog=c.length;emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
  emit(0x81,0x7e,12,0x10,1,0x74,3,0xe9);const skip=c.length;word(0);
  emit(0x8b,0x46,14);save(8);emit(0x50);push(7);api(91);save(10);
  timer('ID zero first publication',hwnd,0,1);
  for(let id=1;id<=14;id++)set(hwnd,id);
  set(nil,77);checkpoint(1);
  timer('full new window',child,99,0);
  timer('full explicit thread',nil,99,0);
  timer('full automatic thread',nil,0,0);
  timer('full window ID zero',child,0,0);
  checkpoint(2);
  timer('full window replacement',hwnd,8,8,45);
  timer('full ID zero replacement',hwnd,0,1,55);
  timer('full thread replacement',nil,77,77,65);
  checkpoint(3);
  hwnd();push(0x113);push(8);push(0x7654);push(0x3210);api(110);save(0x30);
  timer('failure with queued timer',child,100,0);
  emit(0x1e);push(0x380);hwnd();push(0x113);push(0x113);push(1);api(109);save(0x32);
  kill(hwnd,8);save(0x34);
  timer('automatic slot reuse',nil,0,'nonzero');save(6);
  nil();emit(0xff,0x36,6,0);api(12);save(0x36);
  for(let id=0;id<=14;id++)if(id!==8){kill(hwnd,id);save(0x280+id*2);}
  kill(nil,77);save(0x38);
  timer('ID zero after drain',child,0,1);kill(child,0);save(0x3a);checkpoint(4);
  hwnd();push(42);api(88);
  const end=c.length;c[skip]=(end-skip-2)&255;c[skip+1]=(end-skip-2)>>>8;
  emit(0xb8,1,0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
  refs.forEach(r=>{c[r.at]=labels[r.n]&255;c[r.at+1]=labels[r.n]>>>8;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  return {b,cases};
}
(async()=>{
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes),failures=[];
  const check=(name,fn)=>{try{fn();console.log('PASS '+name);}catch(error){failures.push(name);console.error('FAIL '+name+'\n'+error.stack);}};
  let ticks=0;
  {
    const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module,extraHostOverrides:{get_ticks:()=>ticks}});
    const {b,cases}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
    const data=e.win16_seg_base_of(3),rd=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    const view=new DataView(memory.buffer),raw=(p,n)=>Buffer.from(new Uint8Array(memory.buffer,p,n));
    const state=()=>({table:raw(BASE.TIMER_TABLE,320).toString('hex'),owners:raw(BASE.TIMER_SHARED+16,64).toString('hex'),count:view.getUint32(BASE.TIMER_SHARED,true)});
    let full;
    for(let phase=1;phase<=4;phase++){
      for(let i=0;i<100&&rd(0x7c)!==phase;i++){e.clear_yield();e.run(500);}
      assert.equal(rd(0x7c),phase,'bounded NE checkpoint');
      check('Win16 registry phase '+phase,()=>{
        const now=state();
        if(phase===1){assert.equal(now.count,16);full=now;}
        if(phase===2)assert.deepEqual(now,full,'failed creations preserve all records, owners and count');
        if(phase===3){assert.equal(now.count,16);assert.equal(now.owners,full.owners);
          for(const [slot,id,interval] of [[0,0,55],[8,8,45],[15,77,65]]){
            const p=BASE.TIMER_TABLE+slot*20;assert.equal(view.getUint32(p+4,true),id);assert.equal(view.getUint32(p+8,true),interval);
          }
        }
        if(phase===4){assert.equal(now.count,0);assert.equal(now.owners,'00'.repeat(64));}
      });
      e.guest_write8(data+0x7a,phase);
    }
    for(let i=0;i<100&&rd(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(rd(0x7e),0x600d,'bounded real NE guest completion');assert.equal(rd(2),42);
    for(const {name,o,want} of cases)check('Win16 '+name,()=>{
      if(want==='nonzero')assert(e.guest_read32(data+o)>>>0);
      else assert.equal(e.guest_read32(data+o)>>>0,want,'full EAX result');
      assert.equal(rd(o+4),rd(o+6),'Pascal SP restored');
      assert.deepEqual([rd(o+8),rd(o+10),rd(o+12)],[0x5a5a,0x6b6b,0x7c7c],'nonvolatile registers');
    });
    check('Win16 queued WM_TIMER and slot reuse preserved',()=>{
      assert(rd(0x30));assert(rd(0x32));assert.equal(rd(0x34),1);assert.equal(rd(0x36),1);assert.equal(rd(0x38),1);assert.equal(rd(0x3a),1);assert.equal(rd(0x380),rd(8));
      for(let id=0;id<=14;id++)if(id!==8)assert.equal(rd(0x280+id*2),1,'original timer '+id+' retained');
      assert.deepEqual([rd(0x382),rd(0x384),rd(0x386),rd(0x388)],[0x113,8,0x3210,0x7654]);
    });
  }
  {
    const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module,extraHostOverrides:{get_ticks:()=>ticks}});
    const b=makeFixture();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(checkLoadPeEntry(e.load_pe(b.length)));e.set_api_log(0);
    const alloc=n=>e.guest_alloc(n)>>>0,wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
    const str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);b.forEach((v,i)=>e.guest_write8(p+i,v));return p;};
    const stack=alloc(16384)+12288;
    function call(entry,...args){wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
      e.set_esp(stack);e.set_eip(entry);e.clear_yield();e.set_eax(0x11223344);
      e.set_ebx(0x5a5a);e.set_ebp(0x4b4b);e.set_esi(0x6b6b);e.set_edi(0x7c7c);
      for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
      assert.equal(e.get_eip(),0);assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp(),stack+4+args.length*4,'stdcall cleanup');
      assert.deepEqual([e.get_ebx(),e.get_ebp(),e.get_esi(),e.get_edi()],[0x5a5a,0x4b4b,0x6b6b,0x7c7c]);return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),str('user32.dll')),entries={};
    for(const name of ['CreateWindowExA','SetTimer','KillTimer','PostMessageA','PeekMessageA','DestroyWindow']){entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name]);}
    const api=(n,...a)=>call(entries[n],...a),klass=str('STATIC'),title=str('SetTimer capacity');
    const create=()=>api('CreateWindowExA',0,klass,title,0x80000000,0,0,40,30,0,0,0x400000,0);
    const a=create(),bwin=create();assert(a&&bwin);const msg=alloc(28);
    const set=(h,id)=>{const v=api('SetTimer',h,id,10,0);assert(v);return v;};
    const kill=(h,id,want)=>assert.equal(api('KillTimer',h,id),want);
    check('Win32 independent ID zero setup control',()=>{
      set(a,0);assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),0);
      ticks=10;assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),1);
      assert.deepEqual([rd(msg),rd(msg+4),rd(msg+8)],[a,0x113,0]);kill(a,0,1);kill(a,0,0);
    });
    const raw=(p,n)=>Buffer.from(new Uint8Array(memory.buffer,p,n));
    const state=()=>({table:raw(BASE.TIMER_TABLE,320).toString('hex'),owners:raw(BASE.TIMER_SHARED+16,64).toString('hex'),count:new DataView(memory.buffer).getUint32(BASE.TIMER_SHARED,true)});
    ticks=100;set(a,0);for(let id=1;id<=14;id++)set(a,id);set(0,77);
    for(const [name,h,id] of [['new window',bwin,99],['explicit thread',0,99],['automatic',0,0],['window zero',bwin,0]])
      check('Win32 full rejects '+name,()=>{const before=state();assert.equal(before.count,16);
        const result=api('SetTimer',h,id,42,0x76543210);assert.deepEqual(state(),before);assert.equal(result,0);});
    check('Win32 window/thread/zero replacement at capacity',()=>{
      assert(api('SetTimer',a,8,45,0));assert(api('SetTimer',a,0,55,0));assert.equal(api('SetTimer',0,77,65,0),77);
      ticks=144;assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),1);assert.notEqual(rd(msg+8),8);
      // Restrict the poll to the replaced HWND after draining other due timers.
      for(let i=0;i<32&&api('PeekMessageA',msg,a,0x113,0x113,1);i++)assert.notEqual(rd(msg+8),8);
      ticks=145;assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),1);assert.equal(rd(msg+8),8);
    });
    check('Win32 failed creation preserves pending WM_TIMER',()=>{
      assert(api('PostMessageA',a,0x113,8,0x76543210));assert.equal(api('SetTimer',bwin,100,10,0),0);
      assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),1);
      assert.deepEqual([rd(msg),rd(msg+4),rd(msg+8),rd(msg+12)],[a,0x113,8,0x76543210]);
    });
    check('Win32 cancel/reuse/drain preserves all active registrations',()=>{
      kill(a,8,1);const auto=set(0,0);assert(auto!==77);kill(0,auto,1);kill(0,auto,0);
      for(let id=0;id<=14;id++)if(id!==8){kill(a,id,1);kill(a,id,0);}
      kill(0,77,1);kill(0,77,0);set(bwin,0);kill(bwin,0,1);assert.equal(state().count,0);
    });
    api('DestroyWindow',a);api('DestroyWindow',bwin);
  }
  // Keep all original capacity, owner and lock assertions as a secondary
  // proof after executing the full module through both public ABIs.
  check('legacy capacity/owner/lock assertions',()=>require('./test-user-timer-capacity.cjs').run());
  assert.equal(failures.length,0,failures.join(', '));
  console.log('PASS full-module Win16/Win32 SetTimer capacity contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

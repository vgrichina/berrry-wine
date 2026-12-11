'use strict';

// Full canonical module and real loader-relocated USER.10/12 far calls, plus
// public Win32 GetProcAddress thunks. No extracted USER functions in this proof.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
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
  function kill(name,h,id,want){
    const o=0x100+cases.length*16;cases.push({name,o,want});
    emit(0x8b,0xc4);save(o+4);emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
    h();if(typeof id==='number')push(id);else emit(0xff,0x36,6,0);
    emit(0x66,0xb8,0x44,0x33,0x22,0x11);api(12);emit(0x66,0xa3);word(o);
    emit(0x8b,0xc4);save(o+6);emit(0x89,0x1e);word(o+8);
    emit(0x89,0x36);word(o+10);emit(0x89,0x3e);word(o+12);
  }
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
  kill('absent',hwnd,73,0);set(hwnd,73);
  kill('wrong ID',hwnd,74,0);kill('wrong HWND same ID',child,73,0);
  kill('live cancellation',hwnd,73,1);kill('repeat cancellation',hwnd,73,0);
  set(hwnd,0);set(child,0);set(nil,0);save(6);
  kill('empty NULL ID zero is not wildcard',nil,0,0);
  kill('NULL wrong ID leaves auto timer',nil,0xfffe,0);
  kill('window ID zero',hwnd,0,1);kill('repeat window ID zero',hwnd,0,0);
  kill('unrelated window ID zero retained',child,0,1);
  kill('NULL auto timer survives window kills',nil,null,1);kill('repeat NULL auto timer',nil,null,0);
  set(hwnd,0xfffe);kill('unsigned high WORD ID',hwnd,0xfffe,1);
  set(hwnd,91);
  // Already-posted WM_TIMER remains queued after both successful and failed kill.
  hwnd();push(0x113);push(91);push(0x7654);push(0x3210);api(110);save(0x30);
  kill('cancel with pending WM_TIMER',hwnd,91,1);kill('repeat with pending WM_TIMER',hwnd,91,0);
  emit(0x1e);push(0x300);hwnd();push(0x113);push(0x113);push(1);api(109);save(0x32);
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
    for(let i=0;i<100&&rd(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(rd(0x7e),0x600d,'bounded real NE guest completion');assert.equal(rd(2),42);
    for(const {name,o,want} of cases)check('Win16 '+name,()=>{
      assert.equal(e.guest_read32(data+o)>>>0,want,'full EAX BOOL result');
      assert.equal(rd(o+4),rd(o+6),'Pascal SP restored');
      assert.deepEqual([rd(o+8),rd(o+10),rd(o+12)],[0x5a5a,0x6b6b,0x7c7c],'nonvolatile registers');
    });
    check('Win16 pending WM_TIMER preserved',()=>{
      assert(rd(0x30));assert(rd(0x32));assert.equal(rd(0x300),rd(8));
      assert.deepEqual([rd(0x302),rd(0x304),rd(0x306),rd(0x308)],[0x113,91,0x3210,0x7654]);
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
    const api=(n,...a)=>call(entries[n],...a),klass=str('STATIC'),title=str('KillTimer');
    const create=()=>api('CreateWindowExA',0,klass,title,0x80000000,0,0,40,30,0,0,0x400000,0);
    const a=create(),bwin=create();assert(a&&bwin);const msg=alloc(28);
    const set=(h,id)=>{const v=api('SetTimer',h,id,10,0);assert(v);return v;};
    const kill=(h,id,want)=>assert.equal(api('KillTimer',h,id),want);
    check('Win32 absent/live/wrong HWND/wrong ID/repeated',()=>{kill(a,73,0);set(a,73);kill(a,74,0);kill(bwin,73,0);kill(a,73,1);kill(a,73,0);});
    check('Win32 window zero and NULL auto ID remain distinct',()=>{
      set(a,0);set(bwin,0);const thread=set(0,0);kill(0,0,0);kill(0,0xfffe,0);
      kill(a,0,1);kill(a,0,0);kill(bwin,0,1);kill(0,thread,1);kill(0,thread,0);
    });
    check('Win32 full-width ID retained',()=>{set(a,0x89abcdef);kill(a,0xcdef,0);kill(a,0x89abcdef,1);kill(a,0x89abcdef,0);});
    check('Win32 queued WM_TIMER preserved and unrelated timers live',()=>{
      const thread=set(0,0);set(bwin,91);set(a,91);assert(api('PostMessageA',a,0x113,91,0x76543210));
      kill(a,91,1);kill(a,91,0);assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),1);
      assert.deepEqual([rd(msg),rd(msg+4),rd(msg+8),rd(msg+12)],[a,0x113,91,0x76543210]);
      ticks+=10;assert.equal(api('PeekMessageA',msg,bwin,0x113,0x113,1),1);assert.equal(rd(msg+8),91);
      kill(bwin,91,1);kill(0,thread,1);assert.equal(api('PeekMessageA',msg,a,0x113,0x113,1),0);
    });
    api('DestroyWindow',a);api('DestroyWindow',bwin);
  }
  // Original assertions remain intact, including owner/lock and noncanonical
  // nonzero BOOL seams; this secondary proof runs after the full module cases.
  check('legacy production/BOOL seam assertions',()=>require('./test-win16-killtimer-result.cjs').run());
  assert.equal(failures.length,0,failures.join(', '));
  console.log('PASS full-module Win16/Win32 KillTimer result contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

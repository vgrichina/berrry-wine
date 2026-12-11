'use strict';

// Win98 emulator guest API compatibility. Public PE imports and real USER far
// calls only; all strings/metadata are allocated guest storage. No OS hooks.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setpropw
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getpropw
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-removepropw
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(x=>x&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function publicPE(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module});
  const {exports:e,memory,hostCtx}=f, allocations=[], shared=[], maps=[], classes=[], live=new Set();
  const put=(p,values)=>{const b=Buffer.from(values);
    if(p>=0x80000000&&p<0x81000000){b.forEach((v,i)=>e.guest_write8(p+i,v));return;}
    for(let i=0;i<b.length;){const n=Math.min(b.length-i,4096-((p+i)&4095));
      new Uint8Array(memory.buffer).set(b.subarray(i,i+n),e.guest_to_wasm(p+i));i+=n;}};
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const text=(s,w=false)=>input(Buffer.from(s+'\0',w?'utf16le':'latin1'));
  const entries={}, results=[];let calls=0,heap=0,api;
  const equal=(label,actual,expected)=>results.push({label,pass:actual===expected,actual,expected});
  try {
    const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
    const stackBase=alloc(16384),stack=stackBase+12288;
    function call(entry,...args) {
      put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
      const before=read(stack,4096),registers={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
      for(const [r,v]of Object.entries(registers))e['set_'+r](v);
      e.set_esp(stack);e.set_eip(entry);e.clear_yield();
      for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall ESP');
      if(Object.entries(entries).some(([n,p])=>/Prop[AW]$/.test(n)&&p===entry))assert.deepEqual(read(stack,4096),before,'property frame');
      assert(read(stackBase,4096).every(b=>b===0xa5),'lower stack guards');
      for(const [r,v]of Object.entries(registers))assert.equal(e['get_'+r]()>>>0,v,r);
      assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
      calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),text('USER32.DLL')),kernel=call(rd(iat('GetModuleHandleA')),text('KERNEL32.DLL'));
    assert(user&&kernel);const instance=call(rd(iat('GetModuleHandleA')),0);assert.equal(instance,0x400000);
    for(const name of ['GetPropA','GetPropW','SetPropA','SetPropW','RemovePropA','RemovePropW',
      'RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW','CreateWindowExA','CreateWindowExW',
      'DestroyWindow','SetWindowLongA','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapValidate','HeapSize',
      'VirtualAlloc','VirtualFree','GlobalAddAtomA','GlobalAddAtomW','GlobalFindAtomA','GlobalFindAtomW','GlobalDeleteAtom']) {
      entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual|Global)/.test(name)?kernel:user,text(name));assert(entries[name],name);
    }
    api=(name,...args)=>call(entries[name],...args);
    const proc=input(Buffer.from('b801000000c21000','hex'));
    function register(name,wide=false,procedure=proc) {
      const p=text(name,wide),wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,procedure);wr(wc+16,instance);wr(wc+36,p);
      const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom>=0xc000&&atom<=0xffff);
      const c={p,atom,wide};classes.push(c);return c;
    }
    const a=register('PropertyWide3388A'),w=register('Caf\u00e93388W',true);
    const title=text('property metadata'),wideTitle=text('property metadata',true);
    function create(c=a,builtin=false) {
      const wide=c.wide,h=api('CreateWindowEx'+(wide?'W':'A'),0,builtin?text('BUTTON'):c.p,wide?wideTitle:title,
        0x80000000,31,47,90,60,0,0,instance,0);assert(h);live.add(h);return h;
    }
    const destroy=h=>{assert.equal(api('DestroyWindow',h),1);live.delete(h);};
    const h=create(),h2=create(),hw=create(w),hb=create(a,true),hz=create();
    assert.equal(api('SetWindowLongA',hz,-4,0),proc,'live zero procedure');
    const wa=text('Alpha.Key',true),wb=text('Amber.Key',true),aa=text('Alpha.Key'),ab=text('Amber.Key');
    equal('set wide Alpha',api('SetPropW',h,wa,0x1234abcd),1);
    equal('set wide Amber',api('SetPropW',h,wb,0xfedc0123),1);
    equal('same first character distinct Alpha',api('GetPropW',h,text('Alpha.Key',true)),0x1234abcd);
    equal('same first character distinct Amber',api('GetPropW',h,wb),0xfedc0123);
    equal('wide Alpha via ANSI',api('GetPropA',h,aa),0x1234abcd);
    equal('wide Amber via ANSI',api('GetPropA',h,ab),0xfedc0123);
    equal('single first character is independent',api('GetPropA',h,text('A')),0);
    equal('case semantics retained',api('GetPropW',h,text('aLPHa.kEY',true)),0x1234abcd);
    equal('cross-window miss',api('GetPropW',h2,wa),0);
    equal('other window same name',api('SetPropA',h2,aa,0x91a2b3c4),1);
    equal('independent window wide lookup',api('GetPropW',h2,wa),0x91a2b3c4);
    equal('ANSI replace wide',api('SetPropA',h,aa,0x87654321),1);
    equal('wide reads ANSI replacement',api('GetPropW',h,wa),0x87654321);
    equal('wide removes ANSI',api('RemovePropW',h,wa),0x87654321);
    equal('removal preserves Amber',api('GetPropW',h,wb),0xfedc0123);
    equal('ANSI removes wide',api('RemovePropA',h,ab),0xfedc0123);
    equal('removed name misses',api('GetPropW',h,wa),0);
    api('RemovePropA',h,aa);api('RemovePropA',h,ab);
    api('RemovePropA',h2,aa);
    // Remove the baseline's truncated key too, so unrelated controls are clean.
    api('RemovePropA',h,text('A'));
    const atomA=api('GlobalAddAtomA',text('Actual.Atom.A')),atomW=api('GlobalAddAtomW',text('Actual.Atom.W',true));
    assert(atomA>=0xc000&&atomW>=0xc000&&atomA!==atomW);
    for(const [atom,name,value]of [[atomA,'Actual.Atom.A',0x81234567],[atomW,'Actual.Atom.W',0x76543210]]) {
      equal('real atom set W '+name,api('SetPropW',h,atom,value),1);
      equal('real atom get A '+name,api('GetPropA',h,atom),value);
      equal('real atom wide name '+name,api('GetPropW',h,text(name,true)),value);
      equal('real atom ANSI name '+name,api('GetPropA',h,text(name)),value);
      equal('real atom remove W '+name,api('RemovePropW',h,atom),value);
    }
    // Current atom conversion is byte-valued through U+00FF; higher units use
    // '?'. These are compatibility boundaries, not full Unicode parity claims.
    for(const [name,narrow,value]of [['','',0x11223344],['Caf\u00e9','Caf\u00e9',0x55667788],['\u03a9.Key','?.Key',0x99aabbcc]]) {
      const key=text(name,true),aKey=text(narrow),original=read(key,(name.length+1)*2);
      equal('encoded set '+name,api('SetPropW',h,key,value),1);
      equal('encoded independent wide '+name,api('GetPropW',h,text(name,true)),value);
      equal('encoded ANSI '+name,api('GetPropA',h,aKey),value);
      assert.deepEqual(read(key,original.length),original,'key storage unchanged');
      equal('encoded remove '+name,api('RemovePropW',h,key),value);
      api('RemovePropA',h,aKey);
    }
    const longName='Length.'+'x'.repeat(248);assert.equal(longName.length,255);
    equal('255 character name set',api('SetPropW',h,text(longName,true),0xddeeff11),1);
    equal('255 character independent ANSI',api('GetPropA',h,text(longName)),0xddeeff11);
    equal('255 character wide remove',api('RemovePropW',h,text(longName,true)),0xddeeff11);
    // Caller mutation and freeing cannot change the stored name.
    const mutable=text('Mutable.Name',true);equal('mutable set',api('SetPropW',h,mutable,0xbadf00d),1);
    put(mutable,Buffer.from('Mutated.Name\0','utf16le'));
    equal('stored copy after mutation',api('GetPropW',h,text('Mutable.Name',true)),0xbadf00d);
    equal('mutated name misses',api('GetPropW',h,mutable),0);
    e.guest_free(mutable);allocations.splice(allocations.indexOf(mutable),1);
    equal('stored copy after free',api('RemovePropA',h,text('Mutable.Name')),0xbadf00d);
    api('RemovePropA',h,text('M'));
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const sp=api('HeapAlloc',heap,8,128);assert(sp>=0x80000000&&sp<0x81000000);shared.push(sp);
    assert.equal(api('HeapSize',heap,0,sp),128);assert.equal(api('HeapValidate',heap,0,sp),1);
    for(const p of [0x30000000,0x28000000,0x30001000]){assert.equal(api('VirtualAlloc',p,4096,0x3000,4),p);maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+4096,'split physical backing');
    const wideBytes=Buffer.from('Split.Name\0','utf16le'),ansiBytes=Buffer.from('Split.Name\0');
    const destinations=[['normal',alloc(128)+32],['shared',sp+32]];
    for(let n=1;n<wideBytes.length;n++)destinations.push(['split-'+n,0x30001000-n]);
    for(const [kind,p]of destinations) {
      put(p,wideBytes);const before=read(p-1,wideBytes.length+2);
      const backing=[sp,...maps].map(q=>[q,read(q,q===sp?128:4096)]);
      equal(kind+' set W',api('SetPropW',hw,p,0xaabbccdd),1);
      equal(kind+' get A',api('GetPropA',hw,text('Split.Name')),0xaabbccdd);
      equal(kind+' get W',api('GetPropW',hw,p),0xaabbccdd);
      equal(kind+' remove W',api('RemovePropW',hw,p),0xaabbccdd);
      assert.deepEqual(read(p-1,wideBytes.length+2),before,'entire key and guards '+kind);
      for(const [q,bytes]of backing)assert.deepEqual(read(q,bytes.length),bytes,'unchanged complete shared/split backing '+kind);
      put(p,ansiBytes);equal(kind+' ANSI set',api('SetPropA',hw,p,0x66778899),1);
      equal(kind+' W reads split ANSI',api('GetPropW',hw,text('Split.Name',true)),0x66778899);
      equal(kind+' ANSI remove',api('RemovePropA',hw,p),0x66778899);
    }
    const key=text('Window.Kind',true),aKey=text('Window.Kind');
    for(const [i,target]of [h,h2,hw,hb,hz].entries()) {
      equal('window kind set '+i,api('SetPropW',target,key,0x34560000+i),1);
      equal('window kind ANSI lookup '+i,api('GetPropA',target,aKey),0x34560000+i);
      equal('window kind remove '+i,api('RemovePropW',target,key),0x34560000+i);
    }
    equal('zero data set',api('SetPropW',h,key,0),1);equal('zero data get',api('GetPropA',h,aKey),0);
    equal('zero data replace',api('SetPropA',h,aKey,0x13572468),1);
    equal('zero data replaced W',api('RemovePropW',h,key),0x13572468);api('RemovePropA',h,aKey);
    api('RemovePropA',h,text('W'));
    // Live DESTROY and NCDESTROY execute x86 public calls. NCDESTROY removes
    // the application's entry, as the SetProp contract requires.
    const log=alloc(64),callbackKey=text('Destroy.Property',true);put(log,Buffer.alloc(64));
    const body=[0x55,0x89,0xe5];
    for(const [msg,base]of [[2,0],[0x82,24]]) {
      body.push(0x81,0x7d,12,...u32(msg),0x0f,0x85);const jump=body.length;body.push(0,0,0,0);
      const invoke=(name,args,offset)=>{for(const arg of [...args].reverse())arg==='hwnd'?body.push(0xff,0x75,8):body.push(0x68,...u32(arg));
        body.push(0xb8,...u32(entries[name]),0xff,0xd0,0xa3,...u32(log+base+offset));};
      invoke('GetPropW',['hwnd',callbackKey],0);
      invoke('SetPropW',['hwnd',callbackKey,msg===2?0x22334455:0x66778899],4);
      invoke('GetPropA',['hwnd',text('Destroy.Property')],8);
      if(msg===0x82){invoke('RemovePropW',['hwnd',callbackKey],12);invoke('RemovePropA',['hwnd',text('Destroy.Property')],16);}
      const delta=body.length-jump-4;u32(delta).forEach((v,i)=>body[jump+i]=v);
    }
    body.push(0xb8,1,0,0,0,0x5d,0xc2,16,0);
    const callback=input(body),cc=register('PropertyCallback3388',false,callback),hc=create(cc);
    const slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===hc);assert.notEqual(slot,undefined);
    equal('live callback seed',api('SetPropA',hc,text('Destroy.Property'),0x11223344),1);destroy(hc);
    for(const [off,want]of [[0,0x11223344],[4,1],[8,0x22334455],[24,0x22334455],[28,1],[32,0x66778899],[36,0x66778899]])
      equal('live destruction public result '+off,rd(log+off),want);
    // Real DestroyWindow, automatic slot reuse, then numeric handle reuse with
    // the existing exported allocator control. No retired-HWND calls or policy.
    const hn=create();assert.equal(e.wnd_lookup_slot(slot),hn);destroy(hn);
    const next=e.get_hwnd_base();e.set_hwnd_base(hc);const reused=create();e.set_hwnd_base(next);assert.equal(reused,hc);
    equal('removed callback key absent in reused window',api('GetPropW',reused,callbackKey),0);destroy(reused);
    // Shared table capacity, zero-valued occupied entry, replacement while full,
    // and slot release: four ordinary live HWNDs, 64 real global atoms each.
    // Use public global atoms so no fabricated integer keys are involved.
    for(const target of [...live])destroy(target);
    const targets=Array.from({length:4},()=>create()),atoms=[];
    for(let i=0;i<64;i++){const atom=api('GlobalAddAtomA',text('Capacity3388.'+i));assert(atom>=0xc000);atoms.push(atom);}
    for(const [j,target]of targets.entries())for(const [i,atom]of atoms.entries())
      equal('capacity set '+j+'/'+i,api('SetPropW',target,atom,i===0?0:0x11220000+j*64+i),1);
    const extra=create();equal('capacity full',api('SetPropW',extra,atoms[0],0x1234),0);
    equal('capacity replace zero entry',api('SetPropW',targets[0],atoms[0],0x88776655),1);
    equal('capacity remove releases',api('RemovePropW',targets[0],atoms[0]),0x88776655);
    equal('capacity released slot',api('SetPropA',extra,atoms[0],0x1234),1);
    equal('capacity extra remove',api('RemovePropW',extra,atoms[0]),0x1234);
    for(const [j,target]of targets.entries())for(const [i,atom]of atoms.entries())
      equal('capacity remove '+j+'/'+i,api('RemovePropA',target,atom),j===0&&i===0?0:i===0?0:0x11220000+j*64+i);
    for(const atom of [...atoms,atomA,atomW])assert.equal(api('GlobalDeleteAtom',atom),0);
  } finally {
    try {
      for(const h of [...live].reverse()){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
      for(const c of [...classes].reverse())assert.equal(api('UnregisterClass'+(c.wide?'W':'A'),c.atom,0x400000),1);
      for(const p of shared.reverse())assert.equal(api('HeapFree',heap,0,p),1);
      if(heap)assert.equal(api('HeapDestroy',heap),1);
      for(const p of maps.reverse())assert.equal(api('VirtualFree',p,0,0x8000),1);
      for(const p of allocations.reverse())e.guest_free(p);
      assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    } finally {hostCtx.stopAudio?.();}
  }
  console.log(JSON.stringify({suite:'publicPE',calls,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,failures:results.filter(x=>!x.pass)}));
  assert.equal(results.filter(x=>!x.pass).length,0,'public properties');
}

// Actual relocated USER.24/.25/.26 and .268 thunks, not a call32 test seam.
// Pascal order, AX HANDLE results, register guards, two public CreateWindows.
function neImage() {
  const b=Buffer.alloc(0x9400),n=0x80;modalImage().b.copy(b,0,0,0x200);
  const w=(p,v)=>b.writeUInt16LE(v,p);
  w(n+0x40,0x40);w(n+0x42,0x3000);w(n+0x46,0x3000);
  w(n+0x48,0x600);w(n+0x4a,0x3000);w(n+0x4e,0xf000);w(n+0x18,0xe000);
  const c=[],relocs=[],refs=[],checks=[],emit=(...x)=>c.push(...x),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);},mem=o=>{emit(0xff,0x36);word(o);};
  const api=o=>{emit(0x9a);relocs.push({at:c.length,o});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  mem(0);emit(0x58);save(0x8a);store(0x96,0x180);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  for(const out of [4,6]) {
    emit(0x1e);push(0x180);push(0);push(0);push(0x8000);push(0);
    for(const v of [0,0,90,60,0,0])push(v);mem(0);push(0);push(0);api(41);save(out);
  }
  emit(0x1e);push(0x1c0);api(268);save(8);
  function property(label,ordinal,h,key,value,expected) {
    const o=0x400+checks.length*24;checks.push({label,o,expected});store(o+16,0x3939);
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    mem(h);if(key==='atom'){push(0);mem(8);}else{emit(0x1e);push(key);}
    if(ordinal===26)push(value);api(ordinal);save(o);
    emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  property('set Atlas',26,4,0x1a0,0x8123,1);
  property('set Amber',26,4,0x1b0,0xfedc,1);
  property('Atlas independent',25,4,0x1a0,0,0x8123);
  property('Amber independent',25,4,0x1b0,0,0xfedc);
  property('second window misses',25,6,0x1a0,0,0);
  property('set second window',26,6,0x1a0,0x7654,1);
  property('first window preserved',25,4,0x1a0,0,0x8123);
  property('real atom set',26,4,'atom',0x9abc,1);
  property('real atom read by name',25,4,0x1c0,0,0x9abc);
  property('real atom remove',24,4,'atom',0,0x9abc);
  property('removed atom name misses',25,4,0x1c0,0,0);
  property('zero value replaces',26,4,0x1b0,0,1);
  property('zero value reads',25,4,0x1b0,0,0);
  property('remove zero',24,4,0x1b0,0,0);
  property('remove Atlas',24,4,0x1a0,0,0x8123);
  property('remove second Atlas',24,6,0x1a0,0,0x7654);
  property('seed live destruction',26,4,0x1d0,0x4455,1);
  mem(8);api(269);save(10);mem(6);api(53);save(12);mem(4);api(53);save(14);
  push(0);mem(2);mem(0);api(403);save(16);store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;emit(0x55,0x8b,0xec,0x53,0x56,0x57);
  for(const [msg,out]of [[2,0x200],[0x82,0x210]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x0f,0x85);const jump=c.length;word(0);
    emit(0xff,0x76,14,0x1e);push(0x1d0);api(25);save(out);
    emit(0xff,0x76,14,0x1e);push(0x1d0);
    if(msg===2){push(0x6677);api(26);}else api(24);save(out+2);
    const delta=c.length-jump-2;c[jump]=delta&255;c[jump+1]=delta>>>8;
  }
  emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x3000);
  b.set(c,0x400);w(0x3400,relocs.length);
  relocs.forEach((r,i)=>{const p=0x3402+8*i;b[p]=3;b[p+1]=1;w(p+2,r.at);w(p+4,1);w(p+6,r.o);});
  for(const [o,s]of [[0x180,'PropertyBridge3388'],[0x1a0,'Atlas.NE'],[0x1b0,'Amber.NE'],[0x1c0,'Actual.Atom.NE'],[0x1d0,'Life.NE']])b.write(s+'\0',0x6000+o);
  return {b,checks};
}
async function publicNE(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
  try {
    const {b,checks}=neImage();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    for(let i=0;i<300&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'finite actual NE');assert(get(2)>=0xc000);assert(get(4)&&get(6)&&get(4)!==get(6));
    assert(get(8)>=0xc000);assert.equal(get(10),0);for(const o of [12,14,16])assert.equal(get(o),1);
    for(const q of checks) {
      assert.equal(get(q.o),q.expected,q.label+' AX');assert.equal(get(q.o+2),get(q.o+4),'Pascal SP');
      assert.deepEqual([6,8,10,12].map(i=>get(q.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatile WORD registers');
      assert.equal(get(q.o+16),0x3939,'output guard');
    }
    assert.deepEqual([0x200,0x202,0x210,0x212].map(get),[0x4455,1,0x6677,0x6677],'actual far live DESTROY/NCDESTROY properties');
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    console.log(JSON.stringify({suite:'actualUSER24-26NE',passed:checks.length,failed:0,cleanup:true}));
  }finally{f.hostCtx.stopAudio?.();}
}

if(require.main===module) {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));
  const module=new WebAssembly.Module(bytes);
  (async()=>{if(!process.argv.includes('--win16'))await publicPE(module);
    if(!process.argv.includes('--public-only'))await publicNE(module);
  })().then(()=>console.log('PASS public wide window properties'))
    .catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}

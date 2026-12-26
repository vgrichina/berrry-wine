'use strict';

// Win98 emulator guest API compatibility: normal public calls, owned metadata.
// Independent Win32 layouts: WNDCLASS=40, WNDCLASSEX=48 bytes.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoa
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoexw
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(x=>x&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const queries = ['GetClassInfoA','GetClassInfoW','GetClassInfoExA','GetClassInfoExW'];
const literal40 = '2300000000000000080000000c000000000040000000000000000000000000000000000000000000';
const literal48 = '300000002300000000000000080000000c00000000004000000000000000000000000000000000000000000000000000';

async function publicPE(module) {
  const f = await bootRenderHarness({fonts:'none',prebuiltModule:module});
  const {exports:e,memory,hostCtx}=f, allocations=[], shared=[], maps=[], classes=[], live=new Set();
  // Translate each guest page independently; never infer adjacency across it.
  const put=(p,values)=>{const b=Buffer.from(values);
    if(p>=0x80000000&&p<0x81000000){b.forEach((v,i)=>e.guest_write8(p+i,v));return;}
    for(let i=0;i<b.length;){const n=Math.min(b.length-i,4096-((p+i)&4095));
    new Uint8Array(memory.buffer).set(b.subarray(i,i+n),e.guest_to_wasm(p+i));i+=n;}};
  const read=(p,n)=>{if(p>=0x80000000&&p<0x81000000)return Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const b=Buffer.alloc(n);for(let i=0;i<n;){const len=Math.min(n-i,4096-((p+i)&4095)),wa=e.guest_to_wasm(p+i);
    b.set(new Uint8Array(memory.buffer,wa,len),i);i+=len;}return b;};
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const text=(s,w=false)=>input(Buffer.from(s+'\0',w?'utf16le':'latin1'));
  const entries={}, results=[], coverage={};let calls=0,heap=0,slotReuse=0,numericReuse=0,api;
  const check=(label,fn)=>{try{fn();results.push({label,pass:true});}
    catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;
      results.push({label,pass:false,error:error.message});}};
  try {
    const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
    const stackBase=alloc(16384),stack=stackBase+12288;
    function call(entry,...args) {
      put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,0);
      args.forEach((v,i)=>wr(stack+4+i*4,v));const before=read(stack,4096);
      for(const [r,v]of Object.entries({ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab}))e['set_'+r](v);
      e.set_esp(stack);e.set_eip(entry);e.clear_yield();
      for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall ESP');
      if(queries.some(name=>entry===entries[name]))
        assert.deepEqual(read(stack,4096),before,'complete query argument frame and upper guards');
      assert(read(stackBase,4096).every(b=>b===0xa5),'lower stack guards');
      for(const [r,v]of Object.entries({ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab}))assert.equal(e['get_'+r]()>>>0,v,r);
      assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
      calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),text('USER32.DLL'));assert(user);
    const kernel=call(rd(iat('GetModuleHandleA')),text('KERNEL32.DLL'));assert(kernel);
    const instance=call(rd(iat('GetModuleHandleA')),0);assert.equal(instance,0x400000);
    for(const name of [...queries,'RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
      'CreateWindowExA','CreateWindowExW','DestroyWindow','SetWindowLongA','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapValidate','HeapSize',
      'VirtualAlloc','VirtualFree']) {
      entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?kernel:user,text(name));assert(entries[name],name);
    }
    api=(name,...args)=>call(entries[name],...args);
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const sharedAlloc=n=>{const p=api('HeapAlloc',heap,8,n);assert(p>=0x80000000&&p<0x81000000);
      shared.push(p);assert.equal(api('HeapSize',heap,0,p),n);assert.equal(api('HeapValidate',heap,0,p),1);return p;};
    const normal=alloc(128),sharedOut=sharedAlloc(128),decoy=sharedAlloc(73);
    for(const p of [0x30000000,0x28000000,0x30001000]){assert.equal(api('VirtualAlloc',p,4096,0x3000,4),p);maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+4096,'nonadjacent physical backing');
    const spans=[[normal,128],[sharedOut,128],[decoy,73],...maps.map(p=>[p,4096])];
    const destinations=[['normal',normal+32],['shared',sharedOut+32]];
    const owned=[];
    const procBytes=Buffer.from('b801000000c21000','hex'),proc=input(procBytes);owned.push([proc,procBytes]);
    assert.equal(call(proc,0,0,0,0),1,'independent owned procedure executes');
    function register(name,wide=false,procedure=proc) {
      const nameBytes=Buffer.from(name+'\0',wide?'utf16le':'latin1'),p=input(nameBytes),wc=alloc(40);
      const literal=Buffer.from(literal40,'hex');assert.equal(literal.length,40);
      literal.writeUInt32LE(procedure,4);literal.writeUInt32LE(p,36);put(wc,literal);
      owned.push([p,nameBytes],[wc,Buffer.from(literal)]);
      const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom>=0xc000&&atom<=0xffff);
      // Registration owns the string; pointer identity with caller storage is
      // not a public contract. Validate the referent before binding its stable
      // address into the independently authored structure/guard oracles.
      const description=alloc(40);assert.equal(api('GetClassInfo'+(wide?'W':'A'),instance,atom,description),1);
      const retained=rd(description+36);assert(retained>=0x10000);assert.notEqual(retained,p);
      assert.deepEqual(read(retained,nameBytes.length),nameBytes,'owned encoded class name');
      literal.writeUInt32LE(retained,36);
      const ex=Buffer.from(literal48,'hex');assert.equal(ex.length,48);literal.copy(ex,4);
      const c={name,wide,p,atom,wc,literal,ex,procedure,registered:true};
      for(const suffix of ['A','W'])c[suffix]=text(name,suffix==='W');
      classes.push(c);return c;
    }
    const a=register('ClassInfoAtom3384A'),w=register('Caf\u00e93384W',true),zero=register('ClassInfoAtom3384Zero',false,0);
    assert.equal(new Set(classes.map(c=>c.atom)).size,3,'independent registrations return distinct atoms');
    function query(c,apiName,key,where,label,valid=true,expectedLiteral=null,hinstance=instance) {
      const ex=apiName.includes('Ex'),size=ex?48:40,p=where[1],buffers=spans.map(([s,n],j)=>{
        const b=Buffer.alloc(n,0xa1+j);put(s,b);return b;});
      if(ex){wr(p,48);for(let i=0;i<4;i++){const j=spans.findIndex(([s,n])=>p+i>=s&&p+i<s+n);buffers[j][p+i-spans[j][0]]=read(p+i,1)[0];}}
      const want=expectedLiteral|| (ex?c.ex:c.literal);
      if(valid)for(let i=0;i<size;i++){const j=spans.findIndex(([s,n])=>p+i>=s&&p+i<s+n);assert(j>=0);buffers[j][p+i-spans[j][0]]=want[i];}
      call(rd(iat('SetLastError')),0x3344);
      const answer=api(apiName,hinstance,key,p),last=call(rd(iat('GetLastError')));
      check(label+'/'+apiName+'/'+where[0],()=>{
        assert.equal(answer,valid?1:0,'BOOL');assert.equal(last,0x3344,'existing LastError preservation');
        if(valid)assert.deepEqual(read(p,size),want,'independent literal full structure');
        spans.forEach(([s,n],j)=>assert.deepEqual(read(s,n),buffers[j],'entire allocation/backing/canaries '+j));
        for(const [s,b]of owned)assert.deepEqual(read(s,b.length),b,'owned input remains unchanged');
      });
      const category=apiName+'/'+where[0]+'/'+(key<0x10000?'atom':'name');coverage[category]=(coverage[category]||0)+1;
    }
    function all(c,label,split=false,valid=true) {
      for(const apiName of queries)for(const [kind,key]of [['name',c[apiName.endsWith('W')?'W':'A']],['atom',c.atom]]) {
        for(const d of destinations)query(c,apiName,key,d,label+'/'+kind,valid);
        if(split)for(let n=1;n<(apiName.includes('Ex')?48:40);n++)query(c,apiName,key,['split',0x30001000-n],label+'/'+kind+'/'+n,valid);
      }
    }
    for(const c of classes){all(c,'registered '+c.name,true);
      for(const name of queries)for(const d of destinations)
        query(c,name,text(c.name.toLowerCase(),name.endsWith('W')),d,'case-insensitive name');}
    // Same independently authored name bytes in actual shared allocations and
    // across nonadjacent guest pages: change the input placement, not the oracle.
    const inputMaps=[0x32000000,0x29000000,0x32001000];
    for(const p of inputMaps){assert.equal(api('VirtualAlloc',p,4096,0x3000,4),p);maps.push(p);}
    assert.notEqual(e.guest_to_wasm(inputMaps[2]),e.guest_to_wasm(inputMaps[0])+4096);
    for(const c of classes)for(const name of queries) {
      const wide=name.endsWith('W'),nameBytes=Buffer.from(c.name+'\0',wide?'utf16le':'latin1');
      assert.deepEqual(read(c[wide?'W':'A'],nameBytes.length),nameBytes,'independent normal input control');
      const key=sharedAlloc(nameBytes.length);put(key,nameBytes);owned.push([key,nameBytes]);
      const size=name.includes('Ex')?48:40;
      for(const d of [...destinations,...Array.from({length:size-1},(_,i)=>['split',0x30001000-i-1])])
        query(c,name,key,d,'shared input name '+c.name);
      for(const cut of [1,3,nameBytes.length-1]) {
        inputMaps.forEach(p=>put(p,Buffer.alloc(4096,0x79)));
        const splitKey=inputMaps[2]-cut;put(splitKey,nameBytes);
        const before=inputMaps.map(p=>read(p,4096));
        for(const d of [...destinations,['split',0x30000ffd]]) {
          query(c,name,splitKey,d,'split input name '+c.name+'/'+cut);
          inputMaps.forEach((p,i)=>assert.deepEqual(read(p,4096),before[i],'complete input backing and decoy unchanged'));
        }
      }
    }
    // Preserve the full documented ANSI class-name bound on the new path.
    const longA=register('ClassInfo3384'.padEnd(256,'x'));
    const longBytes=Buffer.from(longA.name+'\0'),longKey=sharedAlloc(longBytes.length);
    put(longKey,longBytes);owned.push([longKey,longBytes]);
    for(const name of ['GetClassInfoA','GetClassInfoExA'])for(const d of destinations)
      query(longA,name,longKey,d,'256-character ANSI shared input');
    // Independent system-name controls do not borrow registered output as an oracle.
    for(const apiName of queries)for(const key of [0x80,text('BUTTON',apiName.endsWith('W'))]) {
      const literal=Buffer.from(apiName.includes('Ex')?
        '300000000b4000000101feff000000000000000000004000000000000000000000000000000000000000000000000000':
        '0b4000000101feff0000000000000000000040000000000000000000000000000000000000000000','hex');
      literal.writeUInt32LE(key,apiName.includes('Ex')?40:36);
      for(const d of destinations)query(a,apiName,key,d,'builtin/name-or-atom',true,literal);
    }
    for(const apiName of queries)for(const [name,id]of [['BUTTON',1],['msctls_trackbar32',19],['NoClassInfo3384',0]]) {
      const wide=apiName.endsWith('W'),nameBytes=Buffer.from(name+'\0',wide?'utf16le':'latin1'),key=sharedAlloc(nameBytes.length);
      put(key,nameBytes);owned.push([key,nameBytes]);
      const ex=apiName.includes('Ex'),literal=Buffer.from(ex?
        '300000000b4000000101feff000000000000000000000000000000000000000000000000000000000000000000000000':
        '0b4000000101feff0000000000000000000000000000000000000000000000000000000000000000','hex');
      literal.writeUInt32LE((0xfffe0100|id)>>>0,ex?8:4);literal.writeUInt32LE(key,ex?40:36);
      for(const d of [...destinations,['split',0x30000ffd]])query(a,apiName,key,d,'shared system/common/missing '+name,!!id,literal,0);
    }
    // Guest callbacks query a class ATOM during both live destruction messages.
    // They execute public thunks with a valid class independent of the HWND.
    const outputs=queries.map(()=>alloc(64)), logs=alloc(4096);put(logs,Buffer.alloc(4096));
    outputs.forEach(p=>{put(p,Buffer.alloc(64));wr(p,48);});
    const body=[0x55,0x89,0xe5];
    queries.forEach((name,i)=>body.push(0x68,...u32(outputs[i]),0x68,...u32(a.atom),0x68,...u32(instance),
      0xb8,...u32(entries[name]),0xff,0xd0,0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(logs+i*1024)));
    body.push(0xb8,1,0,0,0,0x5d,0xc2,16,0);
    const callback=input(body),callbackClass=register('ClassInfoAtom3384Callback',false,callback);
    const titles=[text('metadata window'),text('metadata window',true)];
    const create=(c,wide=false)=>{const h=api('CreateWindowEx'+(wide?'W':'A'),0,c.p,titles[wide?1:0],0x80000000,31,47,90,60,0,0,instance,0);assert(h);live.add(h);return h;};
    const destroy=h=>{assert.equal(api('DestroyWindow',h),1);live.delete(h);};
    for(const c of [a,w,zero,callbackClass]) {
      // Zero-procedure classes are valid query records. CreateWindow's inherited
      // zero-procedure behavior is outside this lookup test; use a live ordinary window.
      const h=create(c===zero?a:c,c===w),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
      if(c===zero)assert.equal(api('SetWindowLongA',h,-4,0),proc,'live zero-window-procedure control');
      all(c,'hidden live '+c.name);destroy(h);all(c,'after destroy class survives '+c.name);
      const next=create(a);assert.equal(e.wnd_lookup_slot(slot),next);slotReuse++;destroy(next);
      const nextBase=e.get_hwnd_base();e.set_hwnd_base(h);
      const reused=create(a);e.set_hwnd_base(nextBase);assert.equal(reused,h);numericReuse++;
      all(c,'numeric HWND reused class survives '+c.name);destroy(reused);
    }
    for(const msg of [2,0x82])queries.forEach((name,i)=>check('actual live callback '+msg+'/'+name,()=>{
      assert.equal(rd(logs+i*1024+msg*4),1);assert.deepEqual(read(outputs[i],name.includes('Ex')?48:40),name.includes('Ex')?a.ex:a.literal);
    }));
    for(const c of [...classes].reverse()) {
      assert.equal(api('UnregisterClass'+(c.wide?'W':'A'),c===a||c===w?c.p:c.atom,instance),1);c.registered=false;
      if(c.A)all(c,'unregistered name/atom '+c.name,true,false);
    }
    console.log(JSON.stringify({suite:'publicPE',calls,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,slotReuse,numericReuse,coverage,failures:results.filter(x=>!x.pass)}));
  } catch(error) {
    console.error('PRIMARY PUBLIC PE FAILURE',error);throw error;
  } finally {
    try {
      for(const h of [...live].reverse()){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
      for(const c of [...classes].reverse())if(c.registered){assert.equal(api('UnregisterClass'+(c.wide?'W':'A'),c.atom,0x400000),1);c.registered=false;}
      for(const p of shared.reverse())assert.equal(api('HeapFree',heap,0,p),1);
      if(heap)assert.equal(api('HeapDestroy',heap),1);
      for(const p of maps.reverse())assert.equal(api('VirtualFree',p,0,0x8000),1);
      for(const p of allocations.reverse())e.guest_free(p);
      assert.equal(Object.keys(f.renderer.windows).length,0,'all windows unpublished');
      assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
    } finally {hostCtx.stopAudio?.();}
  }
  assert.equal(results.filter(x=>!x.pass).length,0,'all public PE assertions');
}

// Real NE loader relocations, USER.57 -> USER.404 -> USER.403. The far
// Pascal ABI and literal 26-byte WNDCLASS16 are independent of Win32 output.
function neImage() {
  const b=Buffer.alloc(0x9400),n=0x80;modalImage().b.copy(b,0,0,0x200);
  const w=(p,v)=>b.writeUInt16LE(v,p);
  w(n+0x40,0x40);w(n+0x42,0x3000);w(n+0x46,0x3000);
  w(n+0x48,0x600);w(n+0x4a,0x3000);w(n+0x4e,0xf000);w(n+0x18,0xe000);
  const c=[],relocs=[],refs=[],checks=[];
  const emit=(...x)=>c.push(...x),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mem=o=>{emit(0xff,0x36);word(o);};
  const api=o=>{emit(0x9a);relocs.push({at:c.length,o});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0); // DI contains the actual task instance.
  store(0x80,0x23);emit(0xb8);refs.push(c.length);word(0);save(0x82);
  emit(0x8c,0xc8);save(0x84);store(0x86,8);store(0x88,12);
  mem(0);emit(0x58);save(0x8a);store(0x96,0x180);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  let out=0x400;
  function query(label,atom,valid) {
    const p=out,frame=p+96;out+=128;
    for(let i=0;i<96;i+=2)store(p+i,0xa7a7);
    emit(0x8b,0xc4);save(frame+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    mem(0);if(atom){push(0);mem(2);}else{emit(0x1e);push(0x180);}
    emit(0x1e);push(p+16);api(404);save(frame);
    emit(0x8b,0xc4);save(frame+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(frame+r);}
    checks.push({label,p,frame,atom,valid});
  }
  query('registered name',false,true);query('registered returned atom',true,true);
  push(0);mem(2);mem(0);api(403);save(4);
  query('unregistered name',false,false);query('unregistered atom',true,false);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x3000);
  b.set(c,0x400);w(0x3400,relocs.length);
  relocs.forEach((r,i)=>{const p=0x3402+8*i;b[p]=3;b[p+1]=1;w(p+2,r.at);w(p+4,1);w(p+6,r.o);});
  b.write('NEClassInfoAtom3384\0',0x6180);return {b,checks,proc};
}
async function publicNE(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports,results=[];
  try {
    const t=neImage();new Uint8Array(f.memory.buffer).set(t.b,e.get_staging());assert(e.load_ne(t.b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    const read=(o,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(data+o+i)));
    for(let i=0;i<300&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'finite actual NE completion');assert(get(2)>=0xc000);assert.equal(get(4),1);
    const ds=get(0x98),cs=get(0x84);
    for(const q of t.checks) {
      try {
        assert.equal(get(q.frame),q.valid?1:0,'BOOL');
        const expected=Buffer.alloc(96,0xa7);
        if(q.valid) {
          const literal=Buffer.from('23000000000008000c0000000000000000000000000000000000','hex');
          assert.equal(literal.length,26);literal.writeUInt16LE(t.proc,2);literal.writeUInt16LE(cs,4);
          literal.writeUInt16LE(get(0),10);literal.writeUInt16LE(q.atom?get(2):0x180,22);literal.writeUInt16LE(q.atom?0:ds,24);
          literal.copy(expected,16);
        }
        assert.deepEqual(read(q.p,96),expected,'literal WNDCLASS16 and entire guards');
        assert.equal(get(q.frame+2),get(q.frame+4),'Pascal SP');
        assert.deepEqual([6,8,10,12].map(i=>get(q.frame+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatile WORD registers');
        results.push({label:q.label,pass:true});
      }catch(error){results.push({label:q.label,pass:false,error:error.message});}
    }
    assert.equal(Object.keys(f.renderer.windows).length,0);
  }finally{f.hostCtx.stopAudio?.();}
  console.log(JSON.stringify({suite:'actualUSER404NE',passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,results}));
  assert.equal(results.filter(x=>!x.pass).length,0,'actual public Win16 bridge');
}

if(require.main===module) {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  (async()=>{const module=new WebAssembly.Module(bytes);
    if(!process.argv.includes('--win16'))await publicPE(module);
    await publicNE(module);
  })().then(()=>console.log(JSON.stringify({status:'PASS',moduleSHA256:hash(bytes)})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}

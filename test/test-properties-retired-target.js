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
const {BASE,REGIONS}=require('../lib/region-map.generated');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(x=>x&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function publicPE(module) {
  let onClass;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate(ctx,host){
    const original=host.set_window_class;
    host.set_window_class=(...args)=>{const r=original(...args);onClass?.(...args);return r;};
  }});
  const {exports:e,memory,hostCtx}=f, allocations=[], classes=[], live=new Set();
  const put=(p,values)=>{const b=Buffer.from(values);
    if(p>=0x80000000&&p<0x81000000){b.forEach((v,i)=>e.guest_write8(p+i,v));return;}
    for(let i=0;i<b.length;){const n=Math.min(b.length-i,4096-((p+i)&4095));
      new Uint8Array(memory.buffer).set(b.subarray(i,i+n),e.guest_to_wasm(p+i));i+=n;}};
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const text=(s,w=false)=>input(Buffer.from(s+'\0',w?'utf16le':'latin1'));
  const entries={}, results=[];let calls=0,api;
  const equal=(label,actual,expected)=>results.push({label,pass:actual===expected,actual,expected});
  try {
    const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
    let stackBase=alloc(16384),stack=stackBase+12288;
    const nested=alloc(16384);
    function nestedCall(fn){
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const old=[stackBase,stack];stackBase=nested;stack=nested+12288;
      try{return fn();}finally{[stackBase,stack]=old;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    }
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
      'DestroyWindow','SendMessageA','SetWindowLongA','GlobalAddAtomA','GlobalFindAtomA','GlobalFindAtomW','GlobalDeleteAtom']) {
      entries[name]=call(rd(iat('GetProcAddress')),/^Global/.test(name)?kernel:user,text(name));assert(entries[name],name);
    }
    api=(name,...args)=>call(entries[name],...args);
    const proc=input(Buffer.from('b801000000c21000','hex'));
    function register(name,wide=false,procedure=proc) {
      const p=text(name,wide),wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,procedure);wr(wc+16,instance);wr(wc+36,p);
      const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom>=0xc000&&atom<=0xffff);
      const c={p,atom,wide};classes.push(c);return c;
    }
    const a=register('PropertyRetired3396A'),w=register('Caf\u00e93396W',true);
    const title=text('property metadata'),wideTitle=text('property metadata',true);
    function create(c=a,builtin=false) {
      const wide=c.wide,h=api('CreateWindowEx'+(wide?'W':'A'),0,builtin?text('BUTTON'):c.p,wide?wideTitle:title,
        0x80000000,31,47,90,60,0,0,instance,0);assert(h);live.add(h);return h;
    }
    const destroy=h=>{assert.equal(api('DestroyWindow',h),1);live.delete(h);};
    const atoms=[];
    const atom=name=>{const value=api('GlobalAddAtomA',text(name));assert(value>=0xc000);atoms.push(value);return value;};
    const region=n=>Buffer.from(new Uint8Array(memory.buffer,BASE[n],REGIONS[n].size));
    function unchanged(label,fn){
      const before=region('PROP_TABLE');
      const result=fn();equal(label+' table unchanged',hash(region('PROP_TABLE')),hash(before));
      return result;
    }
    function keys(label,suffix,kind){
      return Object.fromEntries(['query','remove','replace','fresh'].map(k=>{
        const name=label+'.'+suffix+'.'+kind+'.'+k;
        return [k,kind==='atom'?atom(name):text(name,suffix==='W')];
      }));
    }
    const dropAtom=value=>{api('GlobalDeleteAtom',value);const i=atoms.indexOf(value);if(i>=0)atoms.splice(i,1);};
    function retired(label,h,configs){
      assert.equal(e.wnd_lookup_retired(h),1);
      for(const q of configs){const {suffix:s,k}=q,l=label+' '+s+' '+q.kind;
        equal(l+' query',unchanged(l+' query',()=>api('GetProp'+s,h,k.query)),0);
        equal(l+' remove',unchanged(l+' remove',()=>api('RemoveProp'+s,h,k.remove)),0);
        equal(l+' replace',unchanged(l+' replace',()=>api('SetProp'+s,h,k.replace,0x76543210)),0);
        equal(l+' create',unchanged(l+' create',()=>api('SetProp'+s,h,k.fresh,0xfedcba98)),0);
        equal(l+' fresh query',api('GetProp'+s,h,k.fresh),0);
        equal(l+' fresh remove',api('RemoveProp'+s,h,k.fresh),0);
        if(q.kind==='string')equal(l+' no fresh atom',api('GlobalFindAtom'+s,k.fresh),0);
      }
    }
    // Live ordinary property operations, with literal independent values.
    function liveProperties(label,h){
      for(const s of ['A','W'])for(const kind of ['string','atom']){
        const k=kind==='atom'?atom(label+'.'+s):text(label+'.'+s,s==='W');
        equal(label+' live set '+s+kind,api('SetProp'+s,h,k,0x89abcdef),1);
        equal(label+' live get '+s+kind,api('GetProp'+s,h,k),0x89abcdef);
        equal(label+' live replace '+s+kind,api('SetProp'+s,h,k,0x12345678),1);
        equal(label+' live remove '+s+kind,api('RemoveProp'+s,h,k),0x12345678);
        equal(label+' live missing '+s+kind,api('GetProp'+s,h,k),0);
        dropAtom(kind==='atom'?k:api('GlobalFindAtom'+s,k));
      }
    }
    // Guest callbacks exercise every A/W string/atom route while still live.
    const log=alloc(1024),callbackChecks=[],body=[0x55,0x89,0xe5];put(log,Buffer.alloc(1024));
    for(const msg of [2,0x82]){
      body.push(0x81,0x7d,12,...u32(msg),0x0f,0x85);const jump=body.length;body.push(0,0,0,0);
      for(const s of ['A','W'])for(const kind of ['string','atom']){
        const k=kind==='atom'?atom('Callback.'+s+msg):text('Callback.'+s+msg,s==='W');
        const invoke=(name,args,want)=>{
          const offset=callbackChecks.length*4;callbackChecks.push([offset,want]);
          for(const arg of [...args].reverse())arg==='hwnd'?body.push(0xff,0x75,8):body.push(0x68,...u32(arg));
          body.push(0xb8,...u32(entries[name]),0xff,0xd0,0xa3,...u32(log+offset));
        };
        invoke('SetProp'+s,['hwnd',k,0x22334455],1);
        invoke('GetProp'+s,['hwnd',k],0x22334455);
        invoke('SetProp'+s,['hwnd',k,0xaabbccdd],1);
        invoke('RemoveProp'+s,['hwnd',k],0xaabbccdd);
        invoke('GetProp'+s,['hwnd',k],0);
      }
      u32(body.length-jump-4).forEach((v,i)=>body[jump+i]=v);
    }
    body.push(0xb8,1,0,0,0,0x5d,0xc2,16,0);
    const callback=input(body),cc=register('PropertyRetiredCallback3396',false,callback);
    const peer=create();
    liveProperties('peer',peer);
    let sequence=0;
    function lifetime(label,h,hasCallbacks=false){
      liveProperties(label,h);
      const phases=['retained','published'].map(phase=>['A','W'].flatMap(suffix=>['string','atom'].map(kind=>{
        const k=keys(label+sequence+phase,suffix,kind),q={suffix,kind,k};
        for(const [key,value]of [['query',0x11223344],['remove',0x55667788],['replace',0x99aabbcc]])
          equal(label+' seed '+phase+suffix+kind+key,api('SetProp'+suffix,h,k[key],value),1);
        return q;
      })));
      const slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
      assert.notEqual(slot,undefined);const registry=f.renderer.windows;let retained=0,published=0;
      onClass=(target,cl)=>{if(target===h&&cl===-2){retained++;assert.equal(e.wnd_lookup_slot(slot),h);
        nestedCall(()=>retired(label+' retained',h,phases[0]));}};
      f.renderer.windows=new Proxy(registry,{deleteProperty(object,key){
        if(Number(key)===h&&!published){published++;assert.equal(f.host.get_window_info(h,4),1);
          nestedCall(()=>retired(label+' published',h,phases[1]));}
        return Reflect.deleteProperty(object,key);
      }});
      try{destroy(h);}finally{onClass=null;f.renderer.windows=registry;}
      assert.equal(retained,1);assert.equal(published,1);
      if(hasCallbacks)for(const [offset,want]of callbackChecks)equal(label+' live callback '+offset,rd(log+offset),want);
      // Once the row is absent, this task deliberately preserves the existing
      // unknown-HWND policy and caller-owned cleanup. Do not infer a purge.
      assert.equal(e.wnd_lookup_retired(h),0);
      for(const phase of phases)for(const {suffix:s,kind,k}of phase)for(const key of Object.values(k)){
        api('RemoveProp'+s,h,key);const value=kind==='atom'?key:api('GlobalFindAtom'+s,key);if(value)dropAtom(value);
      }
      liveProperties('peer after '+label,peer);sequence++;return slot;
    }
    const hc=create(cc),slot=lifetime('hidden custom',hc,true);
    const hn=create();assert.equal(e.wnd_lookup_slot(slot),hn);liveProperties('reused row',hn);destroy(hn);
    const next=e.get_hwnd_base();e.set_hwnd_base(hc);let reused;
    try{reused=create(cc);}finally{e.set_hwnd_base(next);}
    assert.equal(reused,hc);assert.equal(e.wnd_lookup_retired(reused),0);liveProperties('numeric reuse',reused);destroy(reused);
    lifetime('Unicode',create(w));
    lifetime('builtin',create(a,true));
    const hz=create();assert.equal(api('SetWindowLongA',hz,-4,0),proc);lifetime('zero window procedure',hz);
    const hs=create();const sub=input([0xb8,...u32(0x456789ab),0xc2,16,0]);
    assert.equal(api('SetWindowLongA',hs,-4,sub),proc);
    equal('subclass dispatch before properties',api('SendMessageA',hs,0x400,0,0),0x456789ab);
    liveProperties('subclass',hs);
    equal('subclass dispatch after properties',api('SendMessageA',hs,0x400,0,0),0x456789ab);
    lifetime('subclass',hs);
    const hostOnly=f.host.create_window(0x81234567,0x80cf0000,4,8,90,70,0,0,0);assert(hostOnly);
    assert.equal(e.wnd_lookup_live(hostOnly),0);assert.equal(e.wnd_lookup_retired(hostOnly),0);
    for(const [label,h]of [['host only',hostOnly],['desktop',0x10000],['unknown',0x7bad1234]])liveProperties(label,h);
    f.host.destroy_window(hostOnly);
    // NULL uses the existing empty-row sentinel policy; do not extend it.
    for(const s of ['A','W']){
      const k=text('Null.Policy.'+s,s==='W');equal('NULL set '+s,api('SetProp'+s,0,k,0x13572468),1);
      equal('NULL get '+s,api('GetProp'+s,0,k),0x13572468);
      equal('NULL remove '+s,api('RemoveProp'+s,0,k),0x13572468);
    }
    destroy(peer);for(const value of atoms)api('GlobalDeleteAtom',value);
  } catch(error){console.error('fixture error:',error.stack);throw error;} finally {
    try {
      onClass=null;
      for(const h of [...live].reverse()){if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);live.delete(h);}
      for(const c of [...classes].reverse())assert.equal(api('UnregisterClass'+(c.wide?'W':'A'),c.atom,0x400000),1);
      for(const p of allocations.reverse())e.guest_free(p);
      assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    } finally {hostCtx.stopAudio?.();}
  }
  console.log(JSON.stringify({suite:'publicPE',calls,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,failures:results.filter(x=>!x.pass)}));
  assert.equal(results.filter(x=>!x.pass).length,0,'public properties retired target');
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
  })().then(()=>console.log('PASS public retired window properties'))
    .catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}

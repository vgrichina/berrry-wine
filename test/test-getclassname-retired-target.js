'use strict';

// Win98 emulator guest class-name compatibility. Authored PE/NE guests call
// public exports/ordinals in the full module. No real input or Windows oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(x=>x&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

async function publicPE(module) {
  const trace = [];
  const f = await bootRenderHarness({fonts:'none', prebuiltModule:module,
    beforeInstantiate(ctx,host) {
      for (const [name,fn] of Object.entries(host)) if (typeof fn==='function')
        host[name]=(...args)=>{ trace.push([name,...args]); const value=fn(...args);
          trace.onCall?.(name,args); return value; };
    }});
  const {exports:e,memory,renderer,hostCtx}=f;
  const pe=makeFixture(); new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations=[], classes=[], live=new Set(), entries={}, results=[];
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const wr=(p,v)=>e.guest_write32(p,v>>>0), rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const text=(s,wide=false)=>input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
  const continued=alloc(4);wr(continued,0);
  const continuation=input([0xff,0x05,...u32(continued),0xc3]);
  let stackBase=alloc(16384),stack=stackBase+12288;
  const nestedStack=alloc(16384);let calls=0;
  function call(entry,...args) {
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,continuation);
    args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
    const upper=read(stack,4096), previous=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP and continuation RET');
    assert.equal(rd(continued),previous+1,'continuation once');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    if(entry===entries.GetClassNameA||entry===entries.GetClassNameW)
      assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower stack guards');
    assert.equal(e.get_sync_msg_depth(),0);assert.equal(e.guest_span_cursor_bytes(),0);
    calls++;return e.get_eax()>>>0;
  }
  function nested(fn) {
    const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
    const old=[stackBase,stack],oldContinued=rd(continued);stackBase=nestedStack;stack=nestedStack+12288;
    try{return fn();}finally{[stackBase,stack]=old;wr(continued,oldContinued);
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
  }
  const user=call(rd(iat('GetModuleHandleA')),text('user32.dll'));
  const kernel=call(rd(iat('GetModuleHandleA')),text('kernel32.dll'));
  for(const name of ['RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
    'CreateWindowExA','CreateWindowExW','DestroyWindow','GetClassNameA','GetClassNameW',
    'GetClassInfoA','SetWindowLongA','DefWindowProcA','IsWindow',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree']) {
    entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?kernel:user,text(name));
    assert(entries[name],name+' public export');
  }
  const api=(name,...args)=>call(entries[name],...args);
  const check=(name,fn)=>{try{fn();results.push({name,pass:true});}
    catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;
      results.push({name,pass:false,error:error.message});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
  const logs=alloc(2048), counts=alloc(1024);put(logs,Buffer.alloc(2048));put(counts,Buffer.alloc(1024));
  const callbackBuffers=[alloc(128),alloc(128)];
  // Actual x86 callbacks call both public APIs while WM_DESTROY/NCDESTROY
  // still admit the live row. Message-indexed counts prove both callbacks ran.
  const body=[0x55,0x89,0xe5];
  for(const [index,suffix]of ['A','W'].entries()) {
    body.push(0x68,...u32(48),0x68,...u32(callbackBuffers[index]),0xff,0x75,8,
      0xb8,...u32(entries['GetClassName'+suffix]),0xff,0xd0,
      0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(logs+index*1024));
  }
  body.push(0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0xff,0x04,0x8d,...u32(counts),
    0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=input(body);
  function register(name,wide=false,wndproc=proc) {
    const p=text(name,wide),wc=alloc(40);put(wc,Buffer.alloc(40));
    wr(wc+4,wndproc);wr(wc+16,0x400000);wr(wc+36,p);
    assert(api('RegisterClass'+(wide?'W':'A'),wc));classes.push([p,wide]);return p;
  }
  const custom=register('ClassName3372'), unicode=register('Caf\u00e93372',true);
  const extended=register('Caf\u00e9Ansi3372');
  const zero=register('ZeroClass3372');
  // A real registered superclass of STATIC must outrank builtin metadata.
  const wc=alloc(40),superName=text('SuperStatic3372');put(wc,Buffer.alloc(40));
  assert(api('GetClassInfoA',0,text('STATIC'),wc));wr(wc+16,0x400000);wr(wc+36,superName);
  assert(api('RegisterClassA',wc));classes.push([superName,false]);
  function create(cls,wide=false,style=0x80000000,parent=0) {
    const h=api('CreateWindowEx'+(wide?'W':'A'),0,cls,text('Different caption',wide),
      style,31,47,237,139,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);return h;
  }
  const destroy=h=>{assert.equal(api('DestroyWindow',h),1);live.delete(h);};
  const state=()=>['WND_RECORDS','WND_LOOKUP_RETIRED','WND_CLASS_SLOT_TABLE','CLASS_RECORDS',
    'CONTROL_TABLE','OWNER_TABLE','TIMER_TABLE'].map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]);
  let heap=0,shared=0;const maps=[];
  try {
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    shared=api('HeapAlloc',heap,8,128);assert(shared>=0x80000000&&shared<0x81000000);
    for(const at of [0x30000000,0x28000000,0x30001000]) {
      assert.equal(api('VirtualAlloc',at,4096,0x3000,4),at);maps.push(at);
    }
    assert.notEqual(e.guest_to_wasm(0x30001000),e.guest_to_wasm(0x30000000)+4096);
    const linear=alloc(128),outputs=[['linear',linear],['shared',shared],['split',0x30000fef]];
    const ansi=s=>Buffer.from(s,'latin1');
    function query(label,h,name,{retired=false,caps=[-1,0,1,2,5,name.length,name.length+1,48],buffers=outputs}={}) {
      for(const suffix of ['A','W'])for(const [kind,p]of buffers)for(const cap of caps) {
        const width=suffix==='A'?1:2,seed=Buffer.alloc(128,0xa7),expected=Buffer.from(seed);
        const count=retired||cap<=0?0:Math.min(name.length,cap-1);
        put(p,seed);
        if(!retired&&cap>0) {
          const b=suffix==='A'?ansi(name.slice(0,count)):Buffer.from(name.slice(0,count),'utf16le');
          b.copy(expected,16);expected.fill(0,16+count*width,16+(count+1)*width);
        }
        call(rd(iat('SetLastError')),0x12345678);
        const before=state();trace.length=0;
        const value=api('GetClassName'+suffix,h,p+16,cap),effects=trace.slice();
        const after=state(),last=call(rd(iat('GetLastError')));
        check(`${label}/${suffix}/${kind}/${cap}`,()=>{
          assert.equal(value,count,'character count');assert.deepEqual(read(p,128),expected,'literal output, NUL and guards');
          assert.deepEqual(after,before,'class/window metadata unchanged');
          if(retired)assert.deepEqual(effects,[],'no retired host lookup');
          assert.equal(last,0x12345678,'existing emulator LastError policy');
        });
      }
    }
    const root=create(custom);
    for(const suffix of ['A','W'])check('NULL destination '+suffix,()=>assert.equal(api('GetClassName'+suffix,root,0,48),0));
    let nextBase=0x50001;
    for(const [label,cls,wide,name,style,parent]of [
      ['custom hidden',custom,false,'ClassName3372',0x80000000,0],
      // Existing registered-W metadata reads its retained UTF-16 pointer as
      // ANSI. Preserve that known limitation here; this task changes admission.
      ['Unicode W registration existing narrow metadata',unicode,true,'C',0x80000000,0],
      ['ANSI extended conversion',extended,false,'Caf\u00e9Ansi3372',0x80000000,0],
      ['zero procedure',zero,false,'ZeroClass3372',0x80000000,0],
      ['STATIC child',text('STATIC'),false,'Static',0x40000000,root],
      ['BUTTON child',text('BUTTON'),false,'Button',0x40000000,root],
      ['registered superclass',superName,false,'SuperStatic3372',0x40000000,root]]) {
      const h=create(cls,wide,style,parent),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
      if(cls===zero)assert.equal(api('SetWindowLongA',h,-4,0),proc);
      query('live '+label,h,name);
      let retained=0,published=0;
      trace.onCall=(fn,args)=>{if(fn==='set_window_class'&&args[0]===h&&args[1]===-2){
        retained++;assert.equal(e.wnd_lookup_retired(h),1);assert.equal(e.wnd_lookup_slot(slot),h);
        nested(()=>query('retained '+label,h,'',{retired:true,caps:[0,1,5,48]}));
      }};
      const registry=renderer.windows;
      renderer.windows=new Proxy(registry,{deleteProperty(object,key){
        if(Number(key)===h&&!published){published++;assert.equal(e.wnd_lookup_retired(h),1);
          assert.equal(f.host.get_window_info(h,4),1);
          nested(()=>query('published retired '+label,h,'',{retired:true,caps:[1,5,48]}));}
        return Reflect.deleteProperty(object,key);
      }});
      put(counts,Buffer.alloc(1024));
      try{destroy(h);}finally{delete trace.onCall;renderer.windows=registry;}
      assert.equal(retained,1);assert.equal(published,1);
      if(cls===custom||cls===unicode)for(const msg of [2,0x82])check('live actual callback '+label+'/'+msg,()=>{
        assert(rd(counts+msg*4)>0);
        for(const [i,suffix]of ['A','W'].entries()) {
          assert.equal(rd(logs+i*1024+msg*4),name.length,suffix+' live destruction name');
          const expected=suffix==='A'?ansi(name+'\0'):Buffer.from(name+'\0','utf16le');
          assert.deepEqual(read(callbackBuffers[i],expected.length),expected);
        }
      });
      query('destroyed '+label,h,'',{caps:[1,5,48]});
      const replacement=create(text('BUTTON'),false,style,parent);
      assert.equal(e.wnd_lookup_slot(slot),replacement);query('reused slot '+label,replacement,'Button',{caps:[5,48]});
      destroy(replacement);const generation=e.wnd_lookup_generation(h);e.set_hwnd_base(h);
      let reused;try{reused=create(custom,false,style,parent);}finally{e.set_hwnd_base(nextBase);nextBase+=0x1000;}
      assert.equal(reused,h);assert.notEqual(e.wnd_lookup_generation(h),generation);
      query('same numeric HWND new class '+label,reused,'ClassName3372',{caps:[5,48]});destroy(reused);
    }
    // Unknown, desktop and renderer-only domains retain the existing host policy.
    query('unknown existing policy',0x7bad1234,'',{caps:[0,1,5]});
    query('desktop existing host policy',0x10000,'',{caps:[1,5,48]});
    const hostOnly=0x6fff3372;
    renderer.createWindow(hostOnly,0x80000000,31,47,237,139,'Host caption',0,f.instance,memory);
    renderer.windows[hostOnly].className='HostOnly3372';
    try{query('host-only existing policy',hostOnly,'HostOnly3372',{caps:[1,5,48]});}
    finally{api('DestroyWindow',hostOnly);}
    destroy(root);
  } finally {
    delete trace.onCall;
    for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
    for(const [p,wide]of classes.reverse())check('unregister '+p,()=>assert(api('UnregisterClass'+(wide?'W':'A'),p,0x400000)));
    if(shared)assert.equal(api('HeapFree',heap,0,shared),1);
    if(heap)assert.equal(api('HeapDestroy',heap),1);
    for(const p of maps.reverse())assert.equal(api('VirtualFree',p,0,0x8000),1);
    for(const p of allocations.reverse())e.guest_free(p);
    assert.equal(Object.keys(renderer.windows).length,0,'all windows unpublished');
    assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
    hostCtx.stopAudio?.();
  }
  const summary={suite:'publicPE',passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,calls,results};
  console.log(JSON.stringify(summary));return summary;
}

// Small authored executable with real USER.57/41/58/53 relocations. All
// pointers name allocated DGROUP data; actual far Pascal calls test the bridge.
function neImage() {
  const b=Buffer.alloc(0x9400),n=0x80;modalImage().b.copy(b,0,0,0x200);
  const w=(p,v)=>b.writeUInt16LE(v,p);
  w(n+0x40,0x40);w(n+0x42,0x3000);w(n+0x46,0x3000);
  w(n+0x48,0x600);w(n+0x4a,0x3000);w(n+0x4e,0xf000);w(n+0x18,0xe000);
  const c=[],relocs=[],refs=[],checks=[],frames=[];
  const emit=(...x)=>c.push(...x),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mem=o=>{emit(0xff,0x36);word(o);};
  const api=o=>{emit(0x9a);relocs.push({at:c.length,o});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  mem(0);emit(0x58);save(0x8a);store(0x96,0x180);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  const create=()=>{emit(0x1e);push(0x180);push(0);push(0);push(0);push(0);
    for(const v of [0,0,90,60,0,0])push(v);mem(0);push(0);push(0);api(41);save(4);};
  let out=0x400;
  const query=(label,cap,count,name='NEClass3372')=>{
    const p=out;out+=128;const frame=p+96;frames.push(frame);
    for(let i=0;i<96;i+=2)store(p+i,0xa7a7);
    store(frame+14,0x3939);emit(0x8b,0xc4);save(frame+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    mem(4);emit(0x1e);push(p+8);push(cap);api(58);save(frame);
    emit(0x8b,0xc4);save(frame+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(frame+r);}
    checks.push({label,p,frame,cap,count,name});
  };
  create();query('NE live complete',48,11);query('NE live truncation',5,4);query('NE live capacity one',1,0);
  // Destroyed narrow HWNDs widen to NULL. The existing NULL/empty-slot
  // class metadata fallback still returns this name; changing that mapping
  // or unknown-handle policy is outside known-retired admission.
  mem(4);api(53);save(6);query('NE destroyed narrow mapping existing NULL fallback',48,11);
  create();query('NE later lifetime',48,11);mem(4);api(53);store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;
  emit(0x55,0x8b,0xec,0x53,0x56,0x57);
  for(const [msg,o]of [[2,0x30],[0x82,0x32]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
    emit(0xff,0x76,14,0x1e);push(0x200);push(48);api(58);save(o);
    c[jump]=c.length-jump-1;assert(c[jump]<128);
  }
  emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x3000);
  b.set(c,0x400);w(0x3400,relocs.length);
  relocs.forEach((r,i)=>{const p=0x3402+8*i;b[p]=3;b[p+1]=1;w(p+2,r.at);w(p+4,1);w(p+6,r.o);});
  b.write('NEClass3372\0',0x6180);return {b,checks,frames};
}
async function publicNE(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports,results=[];
  const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error.message});}};
  try {
    const t=neImage();new Uint8Array(f.memory.buffer).set(t.b,e.get_staging());assert(e.load_ne(t.b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    for(let i=0;i<300&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'finite actual NE completion');assert(get(2));assert.equal(get(6),1);
    for(const c of t.checks)check(c.label,()=>{
      assert.equal(get(c.frame),c.count);
      assert.deepEqual(Buffer.from(Array.from({length:c.count+1},(_,i)=>e.guest_read8(data+c.p+8+i))),Buffer.from(c.name.slice(0,c.count)+'\0'));
      assert.equal(get(c.p+6),0xa7a7);assert.equal(get(c.p+8+c.count+1),0xa7a7);
    });
    for(const o of t.frames)check('actual Pascal ABI '+o,()=>{
      assert.equal(get(o+2),get(o+4));assert.deepEqual([6,8,10,12].map(i=>get(o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d]);assert.equal(get(o+14),0x3939);
    });
    check('actual far live DESTROY/NCDESTROY',()=>assert.deepEqual([get(0x30),get(0x32)],[11,11]));
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  } finally {f.hostCtx.stopAudio?.();}
  const summary={suite:'publicNE',passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,results};
  console.log(JSON.stringify(summary));return summary;
}
if(require.main===module) {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  const module=new WebAssembly.Module(bytes);
  (async()=>{const results=[await publicPE(module),await publicNE(module)];
    console.log(JSON.stringify({moduleSHA256:hash(bytes),passed:results.reduce((n,r)=>n+r.passed,0),failed:results.reduce((n,r)=>n+r.failed,0)}));
    assert(results.every(r=>!r.failed),'public class-name compatibility');
  })().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
module.exports={publicPE,publicNE,neImage};

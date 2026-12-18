'use strict';

// Win98 guest USER compatibility, through public exports in the full module.
// All pointers name readable, allocated 44-byte structures plus canaries.
// Microsoft WinUser.h: rcDevice is _MAC-only; Windows layout is 44 bytes.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowplacement
// https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/WinUser.h
// Win95 Programmer's Guide p.70 exempts version-3.x apps. This PE is version 4.0;
// no legacy-version exception or numeric Win98 LastError is asserted here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function main() {
  const modulePath = process.argv[2];
  const wasm = modulePath ? fs.readFileSync(modulePath) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + hash(wasm));
  const effects = [], checks = [], allocations = [], windows = [];
  const {exports:e, memory, renderer, hostCtx} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(wasm), beforeInstantiate:(_ctx, imports) => {
      for (const [name, fn] of Object.entries(imports)) if (typeof fn === 'function')
        imports[name] = (...args) => { effects.push([name, ...args]); return fn(...args); };
    }});
  let heap = 0, shared = 0, registered = false, calls = 0, cls;
  const maps = [], entries = {};
  const read = (p,n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const write = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  const wr = (p,n) => e.guest_write32(p,n >>> 0), rd = p => e.guest_read32(p) >>> 0;
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const text = s => {const b=Buffer.from(s+'\0'),p=alloc(b.length);write(p,b);return p;};
  let api;
  try {
    const pe = makeFixture();
    pe.writeUInt16LE(4, pe.readUInt32LE(0x3c) + 0x48);
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
    const stackBase=alloc(16384), stack=stackBase+12288, pc=alloc(256);
    function call(entry,args) {
      const code=[];
      for(const v of args.slice().reverse())code.push(0x68,...u32(v));
      code.push(0xba,...u32(entry),0xff,0xd2,0xc3);assert(code.length<=256);
      const image=Buffer.alloc(256,0xcc);Buffer.from(code).copy(image);write(pc,image);
      write(stackBase,Buffer.alloc(16384,0x6d));wr(stack,0);
      const upper=read(stack,4096);
      const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);
      e.set_eax(0x81234567);e.set_esp(stack);e.set_eip(pc);e.clear_yield();
      for(let n=0;n<128&&e.get_eip()&&!e.get_yield_reason();n++)e.run(2048);
      assert.equal(e.get_eip(),0,'bounded guest CALL/RET');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp()>>>0,stack+4,'stdcall removed exactly the arguments');
      for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
      assert.deepEqual(read(stack,4096),upper,'complete upper caller stack');
      assert(read(stackBase,4096).every(b=>b===0x6d),'lower stack canary');
      assert.deepEqual(read(pc,256),image,'complete guest code allocation');
      assert.equal(e.get_sync_msg_depth(),0);assert.equal(e.guest_span_cursor_bytes(),0);
      assert.equal(e.guest_span_overflow_count(),0);calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),[text('user32.dll')]);assert(user);
    const kernel=call(rd(iat('GetModuleHandleA')),[text('kernel32.dll')]);assert(kernel);
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'DefWindowProcA','SetWindowPlacement','GetWindowPlacement','ShowWindow','IsIconic','IsZoomed',
      'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree','SetWindowLongA']) {
      entries[name]=call(rd(iat('GetProcAddress')),[/^(Heap|Virtual)/.test(name)?kernel:user,text(name)]);
      assert(entries[name],name+' public export');
    }
    api=(name,...args)=>call(entries[name],args);
    const callbackCount=alloc(4);wr(callbackCount,0);
    // Every guest callback increments a counter, then chains the actual public
    // DefWindowProcA with the unchanged four arguments and return address.
    const proc=alloc(32);
    write(proc,[0xff,0x05,...u32(callbackCount),0xb8,...u32(entries.DefWindowProcA),0xff,0xe0]);
    cls=text('SetWindowPlacementLength4');const wc=alloc(40);write(wc,Buffer.alloc(40));
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,cls);assert(api('RegisterClassA',wc));registered=true;
    const title=text('Placement contract');
    const create=(style=0x90000000,parent=0)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,11,17,121,83,parent,0,0x400000,0);
      assert(h);windows.push(h);assert(renderer.windows[h]);return h;
    };
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    shared=api('HeapAlloc',heap,8,80);assert(shared>=0x80000000&&shared<0x81000000);
    // The existing full-module mapping fixture makes adjacent guest pages
    // nonadjacent in backing memory. The setter itself uses public x86 calls.
    const page=0x30000000,spacer=0x28000000;
    for(const p of [page,spacer,page+4096]){
      assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);maps.push(p);
    }
    const backing=[page,spacer,page+4096].map(p=>e.guest_to_wasm(p)>>>0);
    assert.notEqual(backing[0]+4096,backing[2],'split pages have different backing');
    const linear=alloc(80),other=alloc(80);write(other,Buffer.alloc(80,0x53));
    const check=(name,fn)=>{try{fn();checks.push({name,pass:true});}
      catch(error){checks.push({name,pass:false,error:error.message});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
    const state=()=>({regions:['WND_RECORDS','WND_LOOKUP_GENERATIONS','CLIENT_RECT','PAINT_FLAGS',
      'NC_FLAGS','PAINT_WORK_COUNTS','UPDATE_RECT','UPDATE_FLAGS'].map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:rd(callbackCount),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
      foreground:renderer._foregroundWindow?.hwnd||0,
      input:JSON.stringify(renderer.inputQueue),
      windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,w.x,w.y,w.w,w.h,
        !!w._minimized,!!w._maximized,w.clientRect&&{...w.clientRect}])});
    const control=create();
    const targets=[['visible',control],['hidden',create(0x80000000)],['minimized',create()],['maximized',create()],
      ['child',create(0x50000000,control)]];
    api('ShowWindow',targets[2][1],2);api('ShowWindow',targets[3][1],3);
    const formats=[{label:'linear',p:linear+16,guards:[{p:linear,n:80}]},
      {label:'shared',p:shared+17,guards:[{p:shared,n:80}]},
      ...[1,2,3,9,29,43].map(split=>({label:'split='+split,p:page+4096-split,
        guards:backing.map(p=>({p,n:4096,physical:true}))}))];
    const guardBytes=g=>g.physical?Buffer.from(memory.buffer,g.p,g.n):read(g.p,g.n);
    const input=(f,length,show)=>{
      for(const g of f.guards)if(g.physical)new Uint8Array(memory.buffer,g.p,g.n).fill(0x71);
        else write(g.p,Buffer.alloc(g.n,0x71));
      const b=Buffer.alloc(44);[length,2,show,5,7,9,13,31,47,268,186].forEach((v,i)=>b.writeUInt32LE(v,4*i));write(f.p,b);
      return f.guards.map(g=>Buffer.from(guardBytes(g)));
    };
    // Establish the positive control before the failures, also on the original
    // module. Literal rectangle and show state, rather than setter/getter parity.
    for(const f of formats){const guards=input(f,44,1),beforeCount=rd(callbackCount);
      const result=api('SetWindowPlacement',control,f.p),w=renderer.windows[control];
      check(f.label+' valid44 BOOL',()=>assert.equal(result,1));
      check(f.label+' valid44 geometry',()=>assert.deepEqual([w.x,w.y,w.w,w.h],[31,47,237,139]));
      check(f.label+' valid44 callbacks',()=>assert(rd(callbackCount)>beforeCount));
      check(f.label+' valid44 const input/backing',()=>f.guards.forEach((g,i)=>assert.deepEqual(guardBytes(g),guards[i])));
    }
    for(const [target,hwnd]of targets)for(const f of formats)for(const length of [0,28,43,45])for(const show of [1,2,3]){
      const label=target+' '+f.label+' length='+length+' show='+show;
      const guards=input(f,length,show),otherBefore=read(other,80),before=state();
      call(rd(iat('SetLastError')),[0x12345678]);effects.length=0;
      const result=api('SetWindowPlacement',hwnd,f.p),observed=effects.slice(),after=state();
      const lastError=call(rd(iat('GetLastError')),[]);
      console.log(JSON.stringify({label,result,lastError,hostCalls:observed,callbacks:after.callbacks-before.callbacks}));
      check(label+' FALSE',()=>assert.equal(result,0));
      check(label+' no state/callback/activation/input changes',()=>assert.deepEqual(after,before));
      // HEAP_SHARED reads are synchronous authority imports, not window
      // effects. Permit exactly the four byte reads of length, at this pointer.
      check(label+' only length read, no host window effects',()=>assert.deepEqual(observed,
        f.label==='shared'?Array.from({length:4},(_,i)=>['shared_heap',10,(f.p+i)|0,1,0,0]):[]));
      check(label+' const input/backing',()=>f.guards.forEach((g,i)=>assert.deepEqual(guardBytes(g),guards[i])));
      check(label+' unrelated canary',()=>assert.deepEqual(read(other,80),otherBefore));
      // Observed only: Microsoft does not specify a numeric Win98 error here.
    }
    // An empty normal rectangle keeps the window's own size and position.
    // WordPad passes one on its first run; clamping it to the minimum track
    // size opened a 112x27 stub.
    for(const [kind,style]of [['hidden',0x80cf0000],['visible',0x90cf0000]]){
      const hwnd=create(style),w=renderer.windows[hwnd],was=[w.x,w.y,w.w,w.h],p=alloc(44);
      write(p,Buffer.from([44,0,1,0,0,0,0,0,0,0,0].flatMap(u32)));
      check(kind+' empty rectangle BOOL',()=>assert.equal(api('SetWindowPlacement',hwnd,p),1));
      check(kind+' empty rectangle keeps geometry',()=>assert.deepEqual([w.x,w.y,w.w,w.h],was));
      check(kind+' empty rectangle shows',()=>assert.equal(!!api('IsIconic',hwnd)||!w.visible,false));
    }
    // CHANGING overwrites every consumed field while still allocated, frees
    // that caller-owned shared block, then reenters with invalid and valid
    // placements. The outer invocation must retain its entry snapshot.
    const outer=create(0x80000000),inner=create(0x80000000),obs=alloc(32);
    write(obs,Buffer.alloc(32));
    const owned=api('HeapAlloc',heap,8,80);assert(owned);
    const nested=alloc(44),invalid=alloc(44);
    const words=values=>Buffer.from(values.flatMap(u32));
    write(owned+16,words([44,0,1,0,0,0,0,31,47,268,186]));
    write(nested,words([44,0,4,0,0,0,0,59,61,346,254]));
    write(invalid,words([0,0,2,0,0,0,0,101,103,401,303]));
    const invalidBefore=read(invalid,44),nestedBefore=read(nested,44),code=[],branches=[];
    const emit=(...b)=>code.push(...b);
    const branch=()=>{emit(0x0f,0x85);branches.push(code.length);emit(0,0,0,0);};
    const invoke=(name,args,out)=>{
      for(const v of args.slice().reverse())emit(0x68,...u32(v));
      emit(0xb8,...u32(entries[name]),0xff,0xd0,0xa3,...u32(out));
    };
    emit(0x55,0x89,0xe5,0xff,0x05,...u32(callbackCount));
    emit(0x83,0x7d,0x0c,0x46);branch();emit(0x83,0x3d,...u32(obs),0);branch();
    emit(0xc7,0x05,...u32(obs),...u32(1));
    for(const [offset,value]of [[0,0],[8,2],[28,901],[32,903],[36,1101],[40,1103]])
      emit(0xc7,0x05,...u32(owned+16+offset),...u32(value));
    invoke('HeapFree',[heap,0,owned],obs+4);
    invoke('SetWindowPlacement',[inner,invalid],obs+8);
    invoke('SetWindowPlacement',[inner,nested],obs+12);
    const done=code.length;
    emit(0x89,0xec,0x5d,0xb8,...u32(entries.DefWindowProcA),0xff,0xe0);
    for(const at of branches)code.splice(at,4,...u32(done-at-4));
    const reentrant=alloc(code.length);write(reentrant,code);
    const previous=api('SetWindowLongA',outer,-4,reentrant);assert(previous);
    const result=api('SetWindowPlacement',outer,owned+16);
    api('SetWindowLongA',outer,-4,previous);
    check('overwrite/free/reentry outer BOOL',()=>assert.equal(result,1));
    check('overwrite/free/reentry guest executed and returned',()=>assert.deepEqual(
      [rd(obs),rd(obs+4),rd(obs+8),rd(obs+12)],[1,1,0,1]));
    check('freed caller input never reloaded by outer placement',()=>{
      const w=renderer.windows[outer];assert.deepEqual([w.x,w.y,w.w,w.h,w.visible,!!w._minimized],
        [31,47,237,139,true,false]);
    });
    check('nested valid placement geometry',()=>{
      const w=renderer.windows[inner];assert.deepEqual([w.x,w.y,w.w,w.h],[59,61,287,193]);
    });
    check('nested input/canaries preserved',()=>{
      assert.deepEqual(read(nested,44),nestedBefore);assert.deepEqual(read(invalid,44),invalidBefore);
      assert.deepEqual(read(reentrant,code.length),Buffer.from(code));
    });
    console.log(JSON.stringify({checks:checks.length,failed:checks.filter(c=>!c.pass).length,calls,
      version:4,readable44Only:true,shared:true,nonaffine:true,publicCalls:true,moduleSHA256:hash(wasm)}));
    assert.equal(checks.filter(c=>!c.pass).length,0,'documented placement length contract');
  } finally {
    const cleanupErrors=[];
    const clean=fn=>{try{fn();}catch(error){cleanupErrors.push(error);}};
    if(api){
      for(const h of windows.reverse())clean(()=>{
        assert.equal(api('DestroyWindow',h),1);assert(!renderer.windows[h],'renderer window retired');
      });
      if(registered)clean(()=>assert.equal(api('UnregisterClassA',cls,0x400000),1));
      if(shared)clean(()=>assert.equal(api('HeapFree',heap,0,shared),1));
      if(heap)clean(()=>assert.equal(api('HeapDestroy',heap),1));
      for(const p of maps.reverse())clean(()=>assert.equal(api('VirtualFree',p,4096,0x4000),1));
    }
    for(const p of allocations.reverse())clean(()=>e.guest_free(p));
    if(hostCtx.stopAudio)clean(()=>hostCtx.stopAudio());
    assert.deepEqual(cleanupErrors,[],'all cleanup operations succeeded');
    console.log('cleanup PASS windows/class/shared heap/virtual maps/guest allocations/audio');
  }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

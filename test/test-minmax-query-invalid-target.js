'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE/NE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isiconic
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(b=>b&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'SHOW_STATE_TABLE','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

async function guest(module) {
  const trace=[],f=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    beforeInstantiate(ctx,host) {
      for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
        host[name]=(...args)=>{trace.push([name,...args]);const result=fn(...args);trace.onCall?.(name,args);return result;};
    }});
  const {exports:e,memory,hostCtx:ctx}=f;
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
  return actor(e,memory,ctx.renderer,f.host,trace,f);
}
function actor(e,memory,renderer,host,trace,fixture={}) {
  const allocations=[],images=[],entries={},live=new Set();let calls=0;
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const continued=alloc(4);wr(continued,0);
  const continuation=code([0xff,0x05,...u32(continued),0xc3]);
  let stackBase=alloc(16384),stack=stackBase+12288;
  const nested=alloc(16384);
  function call(entry,...args) {
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,continuation);
    args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
    const upper=read(stack,4096),previous=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP + continuation RET');
    assert.equal(rd(continued),previous+1,'continuation once');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0);
    if(entry===entries.IsIconic||entry===entries.IsZoomed)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'IsWindow','IsIconic','IsZoomed','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(2048),counts=alloc(1024);put(log,Buffer.alloc(2048));put(counts,Buffer.alloc(1024));
  // Real callbacks query their still-live HWND, including destruction messages.
  const proc=code([0x55,0x89,0xe5,0xff,0x75,8,0xb8,...u32(entries.IsIconic),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0xff,0x75,8,0xb8,...u32(entries.IsZoomed),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log+1024),
    0xff,0x04,0x8d,...u32(counts),0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const klass=str('MinMaxQuery3296Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
  const wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  function create(cls=klass,style=0x90000000,parent=0) {
    const h=api('CreateWindowExA',0,cls,title,style,31,47,237,139,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  function nestedCall(fn) {
    const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
    const old=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
    try{return fn();}finally{wr(continued,oldContinued);[stackBase,stack]=old;
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
  }
  const state=()=>({regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
    log:hash(read(log,2048)),counts:hash(read(counts,1024)),heap:Array.from({length:8},(_,i)=>e.heap_stat(i).toString()),
    heapPtr:e.get_heap_ptr(),sparsePtr:e.get_heap_sparse_ptr(),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
    windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,w.x,w.y,w.w,w.h,w.parentHwnd,w.ownerHwnd]),
    input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd||0});
  function cleanup() {
    for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
    assert(api('UnregisterClassA',klass,0x400000));
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'code canaries');
    for(const p of allocations.reverse())e.guest_free(p);
  }
  return {...fixture,e,memory,renderer,host,trace,alloc,read,put,wr,rd,str,code,call,api,
    entries,create,destroy,nestedCall,state,cleanup,klass,native,title,log,counts,proc,live,calls:()=>calls};
}

async function main(module) {
  const a=await guest(module),{e,renderer,host}=a,results=[];
  const check=(name,fn)=>{try{fn();results.push({name,pass:true});}
    catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;
      results.push({name,pass:false});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
  function query(label,h,expected) {
    for(const [i,name]of ['IsIconic','IsZoomed'].entries()) {
      a.call(a.rd(iat('SetLastError')),0x12345678);const old=a.state();a.trace.length=0;
      const result=a.api(name,h),effects=a.trace.slice(),after=a.state();
      const last=a.call(a.rd(iat('GetLastError')));
      check(label+' '+name+' BOOL',()=>assert.equal(result,expected[i]));
      check(label+' '+name+' no mutation',()=>assert.deepEqual(after,old));
      // An absent local row may query foreign USER authority; this read is the
      // only permitted host operation. NULL/live/known-retired remain local.
      const authorityRead=h && !e.wnd_lookup_live(h) && !e.wnd_lookup_retired(h)
        ? [['get_window_info',h|0,i===0?7:8]] : [];
      check(label+' '+name+' only authoritative query',()=>assert.deepEqual(effects,authorityRead));
      check(label+' '+name+' inherited LastError',()=>assert.equal(last,0x12345678,
        'preserved emulator policy; no numeric Win98 LastError claim'));
      console.log('OBS '+JSON.stringify({label,name,h,result,expected:expected[i],last}));
    }
  }
  const slot=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
  try {
    query('NULL empty',0,[0,0]);query('desktop existing policy',0x10000,[0,0]);
    for(const h of [1,0x10001,0x7bad1234,0xffffffff])query('unknown '+h,h,[0,0]);
    const root=a.create(),builtin=a.create(a.native),hidden=a.create(a.klass,0x80000000);
    const child=a.create(a.klass,0x50000000,root),owned=a.create(a.klass,0x90000000,root);
    const zero=a.create(a.native);a.api('SetWindowLongA',zero,-4,0);
    for(const [label,h]of [['custom',root],['builtin',builtin],['hidden',hidden],
      ['child',child],['owned popup',owned],['zero WNDPROC',zero]]) {
      query(label+' normal',h,[0,0]);
      a.api('ShowWindow',h,3);query(label+' maximized',h,[0,1]);
      a.api('ShowWindow',h,2);query(label+' minimized from max',h,[1,1]);
      a.api('ShowWindow',h,0);query(label+' hidden min+max',h,[1,1]);
      a.api('ShowWindow',h,5);query(label+' shown in current state',h,[1,1]);
      a.api('ShowWindow',h,9);query(label+' restore to max',h,[0,1]);
      a.api('ShowWindow',h,1);query(label+' normal again',h,[0,0]);
      a.api('ShowWindow',h,6);query(label+' minimized from normal',h,[1,0]);
      a.api('ShowWindow',h,9);query(label+' restored normal',h,[0,0]);
    }
    // DefWindowProc drives SC_MINIMIZE; the custom WNDPROC accepts WM_QUERYOPEN.
    a.api('DefWindowProcA',root,0x112,0xf020,0);query('SC_MINIMIZE',root,[1,0]);
    a.api('DefWindowProcA',root,0x112,0xf120,0);query('SC_RESTORE',root,[0,0]);
    query('NULL partial',0,[0,0]);
    const hostOnly=0x6fff0001;
    renderer.createWindow(hostOnly,0x90000000,31,47,237,139,'host only',0,a.instance,a.memory);
    assert.equal(e.wnd_lookup_live(hostOnly),0);assert.equal(host.get_window_info(hostOnly,4),1);
    query('renderer only policy unchanged',hostOnly,[0,0]);a.destroy(hostOnly);

    // The reproduction uses real public transitions, never written show bits.
    // Keep an unrelated window live so main/focus succession also runs.
    for(const cmd of [2,3]) {
      const target=a.create(),oldSlot=slot(target),generation=e.wnd_lookup_generation(target);
      a.api('ShowWindow',target,cmd);query('live before destroy '+cmd,target,cmd===2?[1,0]:[0,1]);
      let retireSeen=0,unpublishSeen=0;
      const windows=renderer.windows;
      renderer.windows=new Proxy(windows,{deleteProperty(object,key){
        if(Number(key)===target&&!unpublishSeen){unpublishSeen++;
          retireSeen++;assert.equal(e.wnd_lookup_slot(oldSlot),target,'real retirement retains the row');
          assert.equal(e.wnd_lookup_live(target),0);assert.equal(e.wnd_lookup_retired(target),1);
          assert.equal(host.get_window_info(target,4),1);
          a.nestedCall(()=>{query('NULL during host unpublication '+cmd,0,[0,0]);
            query('retired row still published '+cmd,target,[0,0]);});
        }return Reflect.deleteProperty(object,key);
      }});
      try{a.destroy(target);}finally{renderer.windows=windows;delete a.trace.onCall;}
      assert.equal(retireSeen,1,'observe actual row retirement');assert.equal(unpublishSeen,1);
      for(const msg of [2,0x82]) {
        assert(a.rd(a.counts+msg*4)>0);
        check('still live inside destruction callback '+cmd+' '+msg,()=>assert.deepEqual(
          [a.rd(a.log+msg*4),a.rd(a.log+1024+msg*4)],cmd===2?[1,0]:[0,1]));
      }
      query('destroyed target '+cmd,target,[0,0]);query('NULL stale free row '+cmd,0,[0,0]);
      const replacement=a.create();assert.equal(slot(replacement),oldSlot);
      query('slot replacement fresh normal '+cmd,replacement,[0,0]);query('old HWND after reuse '+cmd,target,[0,0]);
      e.set_hwnd_base(target);const reused=a.create();e.set_hwnd_base(0x20001);
      assert.equal(reused,target);assert.notEqual(e.wnd_lookup_generation(reused),generation);
      query('same numeric HWND new normal generation '+cmd,reused,[0,0]);
      a.api('ShowWindow',reused,cmd);query('same numeric HWND new shown state '+cmd,reused,cmd===2?[1,0]:[0,1]);
      a.destroy(reused);a.destroy(replacement);
    }
    // Actual guest callback destroys itself and optionally creates a new
    // generation with the same HWND before the outer SendMessage returns.
    for(const replace of [false,true]) {
      const target=a.create(),out=a.alloc(24);a.put(out,Buffer.alloc(24));
      a.api('ShowWindow',target,3);a.api('ShowWindow',target,2);
      const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
      const queryCode=o=>{for(const [i,name]of ['IsIconic','IsZoomed'].entries()){
        emit(0x68,...u32(target));invoke(a.entries[name]);emit(0xa3,...u32(out+o+i*4));}};
      emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x8002),0x0f,0x85);
      const branch=c.length;emit(0,0,0,0);queryCode(0);
      emit(0x68,...u32(target));invoke(a.entries.DestroyWindow);queryCode(8);
      if(replace){
        for(const v of [0,0x400000,0,0,139,237,47,31,0x90000000,a.title,a.klass,0])emit(0x68,...u32(v));
        invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(out+16));
        emit(0x6a,3,0x50);invoke(a.entries.ShowWindow);
        emit(0x68,...u32(target));invoke(a.entries.IsZoomed);emit(0xa3,...u32(out+20));
      }
      emit(0x31,0xc0,0x5d,0xc2,16,0);const fallback=c.length;
      emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);
      assert(a.api('SetWindowLongA',target,-4,a.code(c)));
      const token=e.wnd_lookup_generation(target);if(replace)e.set_hwnd_base(target);
      try{assert.equal(a.api('SendMessageA',target,0x8002,0,0),0);}finally{if(replace)e.set_hwnd_base(0x20001);}
      check('guest callback live then destroyed '+replace,()=>assert.deepEqual([0,4,8,12].map(o=>a.rd(out+o)),[1,1,0,0]));
      if(replace){assert.equal(a.rd(out+16),target);assert.notEqual(e.wnd_lookup_generation(target),token);
        check('guest callback replacement zoomed',()=>assert.equal(a.rd(out+20),1));a.destroy(target);}
    }
    // Public creation fills the real table; NULL must stay false even when
    // wnd_table_find(NULL) has no empty record to match.
    const filling=[];
    while(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).some(h=>h===0))filling.push(a.create(a.native,0x80000000));
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,256);
    query('NULL full table',0,[0,0]);
    for(const h of filling)a.destroy(h);
    for(const h of [...a.live].reverse())if(e.wnd_lookup_live(h))a.destroy(h);
    query('NULL emptied table',0,[0,0]);
    const last=a.create();a.api('ShowWindow',last,3);a.api('ShowWindow',last,2);a.destroy(last);
    query('NULL empty after final min+max destruction',0,[0,0]);
    assert.equal(Object.keys(renderer.windows).length,0);a.cleanup();
    const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'minmax invalid target public regression');
  }finally{a.hostCtx.stopAudio?.();}
}

function win16Image() {
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  const create=()=>{
    emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
    push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);api(41);save(4);
  };
  function query(label,target,expected){
    for(const [i,ordinal]of [31,272].entries()) {
      const o=0x200+cases.length*32;cases.push({label,ordinal,o,expected:expected[i]});store(o+14,0x3939);
      emit(0x8b,0xc4);save(o+2);
      emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
      if(target==='live')mempush(4);else push(target);api(ordinal);save(o);emit(0x8b,0xc4);save(o+4);
      for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
    }
  }
  const show=cmd=>{mempush(4);push(cmd);api(42);};
  query('NULL empty',0,[0,0]);create();query('normal mapped WORD','live',[0,0]);
  show(3);query('maximized mapped WORD','live',[0,1]);
  show(2);query('minimized from max','live',[1,1]);
  show(0);query('hidden min+max','live',[1,1]);
  show(9);query('restore to max','live',[0,1]);
  show(1);query('restored normal','live',[0,0]);
  show(2);query('minimized from normal','live',[1,0]);
  query('NULL partial',0,[0,0]);query('unknown WORD',0x42,[0,0]);query('FFFF WORD',0xffff,[0,0]);
  show(3);show(2);mempush(4);api(53);save(6);
  query('destroyed narrow mapping','live',[0,0]);query('NULL emptied stale row',0,[0,0]);
  for(const [from,to]of [[0x60,0x70],[0x62,0x72],[0x68,0x74],[0x6a,0x76]]){emit(0xa1);word(from);save(to);}
  create();query('new narrow lifetime normal','live',[0,0]);mempush(4);api(53);save(8);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;
  // Real far WM_DESTROY/WM_NCDESTROY callbacks query before retirement.
  emit(0x55,0x8b,0xec,0x53,0x56,0x57);
  for(const [msg,o]of [[2,0x60],[0x82,0x68]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
    for(const [i,ordinal]of [31,272].entries()){emit(0xff,0x76,14);api(ordinal);save(o+i*2);}
    c[jump]=c.length-jump-1;assert(c[jump]<128);
  }
  emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
  b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('MinMaxQueryBridge\0',0x18c0,'ascii');return {b,cases};
}
async function win16(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports,results=[];
  const check=(name,fn)=>{try{fn();results.push(true);}catch(error){results.push(false);console.error('FAIL '+name+' '+error.message);}};
  try {
    const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'actual NE finite completion');assert(get(2));assert(get(4));assert(get(6));assert(get(8));
    for(const t of cases){check('USER.'+t.ordinal+' '+t.label,()=>assert.equal(get(t.o),t.expected));
      assert.equal(get(t.o+2),get(t.o+4),'Pascal cleanup');
      assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
      assert.equal(get(t.o+14),0x3939,'output guard');}
    assert.deepEqual([0x70,0x72,0x74,0x76].map(get),[1,1,1,1],
      'min+max still live inside actual far destruction callbacks');
    assert.deepEqual([0x60,0x62,0x68,0x6a].map(get),[0,0,0,0]);
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    console.log(JSON.stringify({win16:true,cases:cases.length,passed:results.filter(Boolean).length,failed:results.filter(x=>!x).length,cleanup:true}));
    assert(results.every(Boolean),'actual Win16 query results');
  }finally{f.hostCtx.stopAudio?.();}
}

if(require.main===module){
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));
  (process.argv.includes('--win16')?win16:main)(new WebAssembly.Module(bytes))
    .catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}

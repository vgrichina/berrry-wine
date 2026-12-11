'use strict';

// Original guest USER compatibility in the Win98 emulator. Authored PE calls
// public imports/GetProcAddress thunks; no real input or Windows/Wine oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-findwindowexw
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ProcessDesktop } = require('../lib/process-desktop');
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
let queries = 0;

function fixture() {
  const b = makeFixture(), raw = r => r - 0x1000 + 0x200;
  // Second descriptor, followed by a zero descriptor. Independent USER import.
  b.writeUInt32LE(60, 0x80 + 24 + 108);
  for (const [at, value] of [[0x1814,0x1940],[0x1820,0x18a0],[0x1824,0x1940],
    [0x1940,0x1c00]]) b.writeUInt32LE(value, raw(at));
  b.write('user32.dll\0', raw(0x18a0));
  b.write('FindWindowExW\0', raw(0x1c02));
  return b;
}
async function actor(module, desktop, base) {
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { desktop?.attach(ctx, host); } });
  const e = f.exports, allocations = [], live = new Set(), classes = [], shared = [], maps = [];
  const entries = {};
  let heap = 0, calls = 0;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  const read = (p,n) => Buffer.from(Array.from({length:n},(_,i) => e.guest_read8(p+i)));
  const wr = (p,v) => e.guest_write32(p,v >>> 0), rd = p => e.guest_read32(p) >>> 0;
  const input = b => { const p=alloc(b.length); put(p,b); return p; };
  const text = (s,wide=false) => input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
  const pe=fixture(); new Uint8Array(f.memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.set_hwnd_base(base);
  if(desktop)e.set_process_id(desktop.processId);
  const counter=alloc(4); wr(counter,0);
  const continuation=input([0xff,0x05,...u32(counter),0xc3]);
  const stackBase=alloc(16384), stack=stackBase+12288;
  function call(entry,...args) {
    assert(entry,'public entry'); put(stackBase,Buffer.alloc(16384,0xa5)); wr(stack,continuation);
    args.forEach((v,i)=>wr(stack+4+i*4,v)); wr(stack+4+args.length*4,0);
    const frame=read(stack,4096), count=rd(counter);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'bounded public return'); assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp(),stack+8+args.length*4,'stdcall + continuation RET');
    assert.equal(rd(counter),count+1,'continuation once');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0);
    if(Object.entries(entries).some(([n,p])=>/^FindWindow/.test(n)&&p===entry))
      assert.deepEqual(read(stack,4096),frame,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++; return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),text('user32.dll'));
  const kernel=call(rd(iat('GetModuleHandleA')),text('kernel32.dll'));
  const resolve=n=>call(rd(iat('GetProcAddress')), /^(Heap|Virtual)/.test(n)?kernel:user,text(n));
  const api=(n,...args)=>{if(!entries[n]){entries[n]=resolve(n);assert(entries[n],n+' public export');}return call(entries[n],...args);};
  function create(h,style,parent=0,title='Caf\u00e9',klass='STATIC',wide=true) {
    assert.equal(api('CreateWindowEx'+(wide?'W':'A'),0,text(klass,wide),text(title,wide),style,
      31,47,80,60,parent,0,0x400000,0),h,'literal HWND');
    live.add(h); desktop?.publish(); return h;
  }
  const state=()=>JSON.stringify({windows:Object.values(f.renderer.windows).map(w=>
    [w.hwnd,w.parentHwnd,w.ownerHwnd,w.style,w.visible,w.enabled,w.zOrder,w.title,w.className]),
    rows:Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(h=>h>0).map(h=>
      [h,e.wnd_lookup_live(h),String(e.wnd_lookup_generation(h)),e.wnd_get_parent(h),e.wnd_z_get(h)]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),main:e.get_main_hwnd(),
    input:f.renderer.inputQueue});
  function query(label,args,want,name='FindWindowExW') {
    const filterArgs=name==='FindWindowA'||name==='FindWindowW'?args:args.slice(2);
    const inputs=filterArgs.filter(p=>(p>>>0)>=0x10000).map(p=>{
      const wide=name!=='FindWindowA'&&name!=='FindWindowExA';let n=0;
      do {n+=wide?2:1;} while(n<1024&&(wide?(e.guest_read8(p+n-2)|e.guest_read8(p+n-1)):e.guest_read8(p+n-1)));
      return [p,read(p,n)];
    });
    const before=state(), got=api(name,...args);
    assert.equal(got,want,label+' '+name); assert.equal(state(),before,'read-only query');
    for(const [p,b]of inputs)assert.deepEqual(read(p,b.length),b,'const filter');
    assert.equal(e.guest_span_cursor_bytes(),0,'all input spans released');
    assert.equal(e.guest_span_overflow_count(),0,'no span overflow');
    queries++;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);desktop?.publish();}
  function pos(h,after){assert(api('SetWindowPos',h,after,0,0,0,0,0x13));desktop?.publish();}
  function register(name) {
    const p=text(name,true),wc=alloc(40),proc=input([0xb8,1,0,0,0,0xc2,16,0]);
    put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,p);
    const atom=api('RegisterClassW',wc);assert(atom);classes.push(p);return atom;
  }
  function dialog(h) {
    const b=Buffer.alloc(78);b.writeUInt32LE(0x80000000);b.writeUInt16LE(2,8);
    b.writeUInt16LE(100,14);b.writeUInt16LE(60,16);
    for(const [at,id]of [[24,100],[52,101]]) {
      b.writeUInt32LE(0x40000000,at);b.writeUInt16LE(40,at+12);b.writeUInt16LE(12,at+14);
      b.writeUInt16LE(id,at+16);b.writeUInt16LE(0xffff,at+18);b.writeUInt16LE(0x82,at+20);
    }
    assert.equal(api('CreateDialogIndirectParamW',0x400000,input(b),0,input([0x31,0xc0,0xc2,16,0]),0),h);
    live.add(h);desktop?.publish();assert.equal(f.renderer.windows[h+1],undefined);
  }
  function mappedInputs() {
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const p=api('HeapAlloc',heap,8,256);assert(p>=0x80000000&&p<0x81000000);shared.push(p);
    // Reserve separate valid pages and interleave an unrelated allocation to
    // ensure adjacent guest pages have nonadjacent backing. No invalid inputs.
    for(const at of [0x30000000,0x28000000,0x30001000]) {
      assert.equal(api('VirtualAlloc',at,4096,0x3000,4),at);maps.push(at);
    }
    assert.notEqual(e.guest_to_wasm(0x30001000),e.guest_to_wasm(0x30000000)+4096);
    return p;
  }
  return {...f,e,api,call,resolve,entries,read,put,text,create,query,destroy,pos,register,dialog,mappedInputs,
    async cleanup() {
      for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const p of classes.reverse())assert(api('UnregisterClassW',p,0x400000));
      for(const p of shared.reverse())assert.equal(api('HeapFree',heap,0,p),1);
      if(heap)assert.equal(api('HeapDestroy',heap),1);
      for(const p of maps.reverse())assert.equal(api('VirtualFree',p,0,0x8000),1);
      for(const p of allocations.reverse())e.guest_free(p);
      f.hostCtx.stopAudio?.();assert.equal(Object.keys(f.renderer.windows).length,0);
      console.log(JSON.stringify({cleanup:true,calls,base}));
    }};
}
async function run(module,broker) {
  let d,peer,a,b;
  try {
    if(broker){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
    a=await actor(module,d,0x10001);
    const thunk=a.resolve('FindWindowExW');
    console.log(JSON.stringify({broker,publicFindWindowExW:thunk}));
    assert(thunk,'FindWindowExW must resolve through public GetProcAddress');
    a.entries.FindWindowExW=thunk;
    a.entries.FindWindowExWImport=a.e.guest_read32(0x401940)>>>0;
    a.create(0x10001,0x80000000);
    a.create(0x10002,0x50000000,0x10001);
    a.create(0x10003,0x48000000,0x10001); // hidden disabled sibling
    a.create(0x10004,0x40000000,0x10002,'Nested');
    a.create(0x10005,0x80000000,0x10001); // owned popup, not child
    a.create(0x10006,0x80000000);
    a.create(0x10007,0x40000000,0x10006);
    if(broker){b=await actor(module,peer,0x20001);b.create(0x20001,0x80000000);b.pos(0x20001,0x10005);}
    const clients=()=>b?[a,b]:[a];
    function order(parent,want) {
      for(const c of clients())for(const name of ['FindWindowExW','FindWindowExA']) {
        c.query('first sibling',[parent,0,0,0],want[0]||0,name);
        for(let i=0;i<want.length;i++)c.query('next sibling',[parent,want[i],0,0],want[i+1]||0,name);
      }
    }
    order(0x10001,[0x10002,0x10003]);order(0,broker?[0x10006,0x10005,0x20001,0x10001]:[0x10006,0x10005,0x10001]);
    order(0x10000,broker?[0x10006,0x10005,0x20001,0x10001]:[0x10006,0x10005,0x10001]);
    for(const c of clients()) {
      c.query('wide class/title',[0x10001,0,c.text('sTaTiC',true),c.text('cAF\u00e9',true)],0x10002);
      c.query('NULL class',[0x10001,0,0,c.text('Caf\u00e9',true)],0x10002);
      c.query('builtin ATOM',[0x10001,0,0x82,0],0x10002);
      c.query('after plus ATOM',[0x10001,0x10002,0x82,c.text('Caf\u00e9',true)],0x10003);
      c.query('no descendants',[0x10001,0,0,c.text('Nested',true)],0);
      c.query('nested parent',[0x10002,0,0,0],0x10004);
      for(const after of [0x10001,0x10004,0x10005,0x10007,0x76543210])
        c.query('reject nonchild after',[0x10001,after,0,0],0);
      c.query('invalid parent',[0x76543210,0,0,0],0);
      c.query('unknown atom',[0x10001,0,0xbfff,0],0);
      c.query('absent title',[0x10001,0,0,c.text('absent',true)],0);
      c.query('existing W',[c.text('sTaTiC',true),c.text('Caf\u00e9',true)],0x10006,'FindWindowW');
      c.query('existing A',[c.text('STATIC'),c.text('Caf\u00e9')],0x10006,'FindWindowA');
    }
    a.query('loader W import',[0x10001,0,0x82,a.text('Caf\u00e9',true)],0x10002,'FindWindowExWImport');
    a.pos(0x10003,0);order(0x10001,[0x10003,0x10002]);
    a.destroy(0x10003);order(0x10001,[0x10002]);
    for(const c of clients())c.query('retired after',[0x10001,0x10003,0,0],0);
    a.e.set_hwnd_base(0x10003);a.create(0x10003,0x40000000,0x10001,'Reused');
    order(0x10001,[0x10002,0x10003]);
    a.e.set_hwnd_base(0x10010);a.dialog(0x10010);a.create(0x10013,0x40000000,0x10010,'Rendered');
    order(0x10010,[0x10011,0x10012,0x10013]);
    assert(a.api('SetWindowTextW',0x10011,a.text('Natif Caf\u00e9',true)));d?.publish();
    for(const c of clients())c.query('native class and retained title',[0x10010,0,c.text('sTaTiC',true),c.text('Natif Caf\u00e9',true)],0x10011);
    a.pos(0x10013,0);order(0x10010,[0x10013,0x10011,0x10012]);
    const atom=a.register('Caf\u00e9Pane');a.e.set_hwnd_base(0x10020);
    a.create(0x10020,0x80000000,0,'R\u00e9sum\u00e9','Caf\u00e9Pane');
    a.create(0x10021,0x40000000,0x10020,'R\u00e9sum\u00e9','Caf\u00e9Pane');
    for(const c of clients()) {
      c.query('Unicode class/title',[0x10020,0,c.text('cAF\u00e9pANE',true),c.text('r\u00e9SUM\u00e9',true)],0x10021);
      c.query('Unicode top-level',[c.text('Caf\u00e9Pane',true),c.text('R\u00e9sum\u00e9',true)],0x10020,'FindWindowW');
    }
    a.query('registered ATOM',[0x10020,0,atom,0],0x10021);
    const shared=a.mappedInputs(), klass=Buffer.from('cAF\u00e9pANE\0','utf16le'),title=Buffer.from('r\u00e9SUM\u00e9\0','utf16le');
    a.put(shared,klass);a.put(shared+128,title);
    a.query('HEAP_SHARED filters',[0x10020,0,shared,shared+128],0x10021);
    a.query('HEAP_SHARED existing W',[shared,shared+128],0x10020,'FindWindowW');
    const sharedBefore=a.read(shared,256);
    for(const split of [1,2,7,klass.length-1]) {
      const p=0x30001000-split;a.put(p,klass);const before=a.read(p,klass.length);
      a.query('split valid wide class '+split,[0x10020,0,p,a.text('R\u00e9sum\u00e9',true)],0x10021);
      a.query('existing W split class',[p,a.text('R\u00e9sum\u00e9',true)],0x10020,'FindWindowW');
      assert.deepEqual(a.read(p,klass.length),before);
    }
    for(const split of [1,2,5,title.length-1]) {
      const p=0x30001000-split;a.put(p,title);const before=a.read(p,title.length);
      a.query('split valid wide title '+split,[0x10020,0,atom,p],0x10021);
      a.query('existing W split title',[a.text('Caf\u00e9Pane',true),p],0x10020,'FindWindowW');
      assert.deepEqual(a.read(p,title.length),before);
    }
    assert.deepEqual(a.read(shared,256),sharedBefore,'unrelated shared filters unchanged');
    a.put(shared,Buffer.from('STATIC\0','utf16le'));
    a.query('native shared wide class',[0x10010,0,shared,0],0x10013);
    for(const split of [1,2,7]) {
      const p=0x30001000-split;a.put(p,Buffer.from('STATIC\0','utf16le'));
      a.query('native split wide class',[0x10010,0x10013,p,a.text('Natif Caf\u00e9',true)],0x10011);
    }
    console.log(JSON.stringify({broker,queries,status:'PASS'}));
  } finally {
    await b?.cleanup();await a?.cleanup();await peer?.close();await d?.close();
    if(d?.directory)assert(!fs.existsSync(d.directory),'desktop endpoint removed');
  }
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes);
  const prerequisite=process.argv.find(a=>a.startsWith('--existing-wide-input='))?.split('=')[1];
  if(prerequisite) {
    const a=await actor(module,null,0x10001);
    try {
      a.register('Caf\u00e9Pane');a.create(0x10001,0x80000000,0,'R\u00e9sum\u00e9','Caf\u00e9Pane');
      const shared=a.mappedInputs(),klass=Buffer.from('Caf\u00e9Pane\0','utf16le'),title=Buffer.from('R\u00e9sum\u00e9\0','utf16le');
      a.query('ordinary existing W',[a.text('Caf\u00e9Pane',true),a.text('R\u00e9sum\u00e9',true)],0x10001,'FindWindowW');
      const p=prerequisite==='shared'?shared:0x30000fff;
      a.put(p,klass);a.query('existing W '+prerequisite+' class',[p,a.text('R\u00e9sum\u00e9',true)],0x10001,'FindWindowW');
      a.put(p,title);a.query('existing W '+prerequisite+' title',[a.text('Caf\u00e9Pane',true),p],0x10001,'FindWindowW');
    } finally {await a.cleanup();}
  } else {await run(module,false);await run(module,true);}
  console.log(JSON.stringify({status:'PASS',queries,publicImports:true,stdcall:true,nonvolatiles:true,continuation:true}));
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

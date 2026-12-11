'use strict';

// Emulated Win98 guest APIs only: real public PE thunks, two independent
// process memories, a socket desktop and a shared renderer. No Windows oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {bootRenderHarness} = require('./render-helper');
const {ProcessDesktop} = require('../lib/process-desktop');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const indices = [-26,-24,-20,-18,-16,-14,-12,-10,-8,-34,-32,-36,0,1,2,3,4,0x7fffffff];
const selectors = {'-26':22,'-20':30,'-18':29,'-16':32,'-14':27,'-12':26,'-10':25};
let passed=0, failed=0;
const fields={};
function check(label, actual, expected, index) {
  const ok=actual===expected;
  if(index!==undefined) {fields[index]||={passed:0,failed:0};fields[index][ok?'passed':'failed']++;}
  if(ok)passed++;else {failed++;console.error('FAIL '+label+': '+actual+' expected '+expected);}
}
async function actor(module, desktop, renderer, ordinal) {
  const trace=[];
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);
        return name==='get_window_info'&&Number(process.env.SETCLASS_PUBLICATION_NEGATIVE)===args[1]?0:value;};
  }});
  const {exports:e,memory,hostCtx:ctx,host}=f;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length));e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(desktop?.processId??(36280+ordinal));
  e.set_hwnd_base(desktop?.hwndBase??(ordinal*0x10000+1));
  const allocations=[],guards=[],images=[],live=new Set(),classes=[],entries={};let poisoned=false;
  const alloc=n=>{const p=e.guest_alloc(n+32)>>>0;assert(p);allocations.push(p);
    for(const at of [p,p+16+n]) {guards.push(at);for(let i=0;i<16;i++)e.guest_write8(at+i,0xa5);}
    return p+16;};
  const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=(s,wide=false)=>input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
  const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const continued=alloc(4);wr(continued,0);
  const continuation=code([0xff,0x05,...u32(continued),0xc3]);
  const stackBase=alloc(16384),stack=stackBase+12288;
  function call(entry,...args) {
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,continuation);
    args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
    const frame=read(stack,4096),count=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    try {for(let n=0;n<128&&e.get_eip()&&!e.get_yield_reason();n++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite guest continuation');assert.equal(e.get_yield_reason(),0);
    }catch(error){poisoned=true;throw error;}
    assert.equal(e.get_esp(),stack+8+args.length*4,'stdcall cleanup and continuation');
    assert.equal(rd(continued),count+1,'one continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    if(['GetClassLongA','GetClassLongW','SetClassLongA','SetClassLongW'].some(n=>entries[n]===entry))
      assert.deepEqual(read(stack,4096),frame,'complete metadata frame');
    assert(read(stackBase,4096).every(v=>v===0xa5),'lower stack canary');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(v=>v===0xa5),'upper stack canary');
    assert.equal(e.get_sync_msg_depth(),0);
    return e.get_eax()>>>0;
  }
  const image=call(rd(iat('GetModuleHandleA')),0);
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
    'CreateWindowExA','CreateWindowExW','DestroyWindow','SetClassLongA','SetClassLongW',
    'GetClassLongA','GetClassLongW','GetClassInfoA','GetClassInfoW','SetWindowLongA',
    'SendMessageA','GetWindowThreadProcessId','LoadCursorA','LoadIconA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const proc=code([0xb8,...u32(1),0xc2,16,0]);
  const alternate=code([0xb8,...u32(0x456789ab),0xc2,16,0]);
  const subclass=code([0xb8,...u32(0x3456789a),0xc2,16,0]);
  const cursor=api('LoadCursorA',0,32512),icon=api('LoadIconA',0,32513);
  assert(cursor);assert(icon);
  function register(wide,tag) {
    const name=str('Setter3628'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':icon,'-12':cursor,'-10':6,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Setter'),titleW=str('Setter',true);
  function create(cls=ansi,parent=0,visible=false) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),0,cls.name,cls.wide?titleW:title,
      parent?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000),31,47,80,60,parent,0,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    const tid=api('GetWindowThreadProcessId',h,0);assert(tid>=1&&tid<=16);
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  const state=()=>JSON.stringify({regions:['CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_RECORDS','WND_CLASS_SLOT_TABLE',
    'WND_BG_BRUSH_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WINDOW_EXTRA_TABLE','OWNER_TABLE',
    'TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','PAINT_FLAGS','NC_FLAGS'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))),
    windows:Object.values(ctx.renderer.windows).map(w=>[w.hwnd,w.style,w.visible,w.enabled,w.zOrder]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),lastError:e.test_get_last_error(),input:ctx.renderer.inputQueue});
  function cleanup(){
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
      for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,alternate,subclass,image,user,cursor,icon,read,wr,rd,alloc,str};
}
function get(a,h,index,suffix='A'){return a.api('GetClassLong'+suffix,h,index);}
function set(a,h,index,value,suffix='A'){return a.api('SetClassLong'+suffix,h,index,value);}
function foreignRead(observer,owner,h,index,value,label) {
  const before=owner.state();
  for(const s of ['A','W'])check(label+' observer '+s,get(observer,h,index,s),selectors[index]?value:0,index);
  assert.equal(owner.state(),before,'foreign getter is read only');
}
async function matrix(a,b,publish,label) {
  const ar=a.create(),br=b.create();publish();
  for(const [owner,observer,root]of [[a,b,ar],[b,a,br]])for(const cls of [owner.ansi,owner.unicode]) {
    const target=owner.create(cls,root),sibling=owner.create(cls,root,true);
    const otherClass=cls===owner.ansi?owner.unicode:owner.ansi;
    const unrelated=owner.create(otherClass,root);
    set(owner,target,0,0x11223344);set(owner,unrelated,0,0x55667788);
    const values={...cls.values,0:0x11223344};
    const replacements={'-26':0x208,'-24':owner.alternate,'-20':8,'-18':24,'-16':owner.user,
      '-14':0,'-12':0,'-10':16,'-8':325,0:0x89abcdef};
    for(const suffix of ['A','W'])for(const [indexString,old]of Object.entries(values)) {
      const index=Number(indexString),value=replacements[index];
      const untouched=Object.fromEntries(Object.keys(values).map(i=>[i,get(owner,sibling,Number(i))]));
      check(label+' old '+suffix,set(owner,target,index,value,suffix),old,index);
      check(label+' same class sibling',get(owner,sibling,index),value,index);
      for(const [i,v]of Object.entries(untouched))if(Number(i)!==index)check('unrelated field',get(owner,sibling,Number(i)),v,Number(i));
      publish();foreignRead(observer,owner,target,index,value,label);foreignRead(observer,owner,sibling,index,value,label);
      check('different class unaffected',get(owner,unrelated,0),0x55667788,0);
      check('restore previous',set(owner,sibling,index,old,suffix),value,index);
      check('restore sibling',get(owner,target,index),old,index);
      publish();foreignRead(observer,owner,target,index,old,label+' restored');
    }
    // Both four-byte classes have exactly four declared extra bytes. Offsets
    // 1/2/3 are outside [0, cbClsExtra-4]; a LONG must not cross its allocation.
    for(const suffix of ['A','W'])for(const index of [1,2,3,4,0x7fffffff,-34,-32,-36]) {
      const before=owner.state();owner.trace.length=0;
      const previous=set(owner,target,index,0xdeadbeef,suffix);
      check('unsupported/bounded index return '+suffix,previous,0,index);
      check('unsupported/bounded index state',owner.state(),before,index);
      check('bounded index no host',JSON.stringify(owner.trace),JSON.stringify([]),index);
      check('same class extra canary',get(owner,sibling,0),0x11223344,index);
      check('neighbor class extra canary',get(owner,unrelated,0),0x55667788,index);
      // Restore through public valid setters after the deliberate RED.
      set(owner,target,0,0x11223344);set(owner,unrelated,0,0x55667788);
    }
    // Foreign scalar/menu/extra operations retain the inherited local-only
    // policy. Only WNDPROC rejection has a documented cross-process rule.
    // These controls do not assert undocumented Windows foreign permissions.
    publish();assert.equal(observer.e.wnd_lookup_live(target),0);
    for(const suffix of ['A','W'])for(const index of indices) {
      const ownerBefore=owner.state(),callerBefore=observer.state();observer.trace.length=0;
      check('foreign local-only return',set(observer,target,index,replacements[index]??0xdeadbeef,suffix),0,index);
      check('foreign owner unchanged',owner.state(),ownerBefore,index);
      check('foreign caller unchanged',observer.state(),callerBefore,index);
      check('foreign no host mutation',JSON.stringify(observer.trace),JSON.stringify([]),index);
    }
    // Class subclassing affects future windows; existing per-window procedures
    // and a per-window subclass keep their dispatch.
    set(owner,target,-24,owner.alternate,'W');
    check('existing procedure',owner.api('SendMessageA',target,0x400,0,0),1,-24);
    const newer=owner.create(cls,root);
    check('new class procedure',owner.api('SendMessageA',newer,0x400,0,0),0x456789ab,-24);
    const original=owner.api('SetWindowLongA',sibling,-4,owner.subclass);
    check('window subclass survives',owner.api('SendMessageA',sibling,0x400,0,0),0x3456789a,-24);
    set(owner,target,-24,owner.proc);owner.api('SetWindowLongA',sibling,-4,original);owner.destroy(newer);
    owner.destroy(target);publish();
    for(const index of indices) {
      const before=owner.state();check('retired setter',set(owner,target,index,replacements[index]??0),0,index);
      check('retired state',owner.state(),before,index);
    }
    owner.destroy(sibling);owner.destroy(unrelated);publish();
  }
}
async function main(module) {
  for(const shared of [false,true]) {
    let d,peer,a,b;
    try {
      if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});assert.notEqual(d.processId,peer.processId);}
      a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
      assert.notEqual(a.memory,b.memory);
      await matrix(a,b,()=>{d?.publish();peer?.publish();},shared?'shared':'desktop');
    }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}
    if(d?.directory)assert(!fs.existsSync(d.directory),'desktop closed normally');
  }
}
(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));
  console.log(JSON.stringify({passed,failed,fields}));assert.equal(failed,0,'SetClassLong whole API batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

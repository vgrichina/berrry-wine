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
const indices = [-4,-16,-20,-12,-6,-21,-8];
const selectors = {'-16':33,'-20':10,'-12':11,'-6':21,'-21':20,'-8':19};
let passed=0, failed=0;
const fields={};
function check(label, actual, expected, index) {
  const ok=actual===expected;
  if(index!==undefined) {fields[index]||={passed:0,failed:0};fields[index][ok?'passed':'failed']++;}
  if(ok)passed++;else {failed++;console.error('FAIL '+label+' index='+index+': '+(String(actual).length>160?hash(String(actual)):actual)+' expected '+(String(expected).length>160?hash(String(expected)):expected));}
}
async function actor(module, desktop, renderer, ordinal) {
  const trace=[];
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);
        if(!desktop&&name==='get_window_info'&&args[1]===3&&process.env.SETWINDOW_PUBLICATION_NEGATIVE==='pid')
          return ctx.renderer.windows[args[0]]?.processId||0;
        return name==='get_window_info'&&Number(process.env.SETWINDOW_PUBLICATION_NEGATIVE)===args[1]?0:value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length));e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(desktop?.processId??(36320+ordinal));
  ctx.processId=e.get_process_id()>>>0;
  e.set_hwnd_base(desktop?.hwndBase??(ordinal*0x10000+1));
  const allocations=[],guards=[],images=[],live=new Set(),classes=[],entries={};let poisoned=false,foreignAlias=false;
  const alloc=n=>{const p=e.guest_alloc(n+32)>>>0;assert(p);allocations.push(p);
    for(const at of [p,p+16+n]) {guards.push(at);for(let i=0;i<16;i++)e.guest_write8(at+i,0xa5);}
    return p+16;};
  // Translate each allocated guest page independently; never assume sparse
  // guest allocations are contiguous in the module's linear memory.
  function spans(p,n,visit) {
    for(let offset=0;offset<n;) {
      const length=Math.min(n-offset,4096-((p+offset)&4095));
      const address=e.guest_to_wasm(p+offset)>>>0;
      assert.equal(e.guest_to_wasm(p+offset+length-1)>>>0,address+length-1);
      visit(new Uint8Array(memory.buffer,address,length),offset);offset+=length;
    }
  }
  const put=(p,b)=>spans(p,b.length,(view,offset)=>view.set(b.slice(offset,offset+view.length)));
  const read=(p,n)=>{const b=Buffer.alloc(n);spans(p,n,(view,offset)=>b.set(view,offset));return b;};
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW'].some(n=>entries[n]===entry))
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
    'GetWindowLongA','GetWindowLongW','GetClassInfoA','GetClassInfoW','SetWindowLongA','SetWindowLongW',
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
    const name=str('Setter3632'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':icon,'-12':cursor,'-10':6,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,28);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Setter'),titleW=str('Setter',true);
  function create(cls=ansi,parent=0,visible=false,id=73,exstyle=0x208) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),exstyle,cls.name,cls.wide?titleW:title,
      parent?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000),31,47,80,60,parent,id,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    const tid=api('GetWindowThreadProcessId',h,0);assert(tid>=1&&tid<=16);
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  const state=()=>JSON.stringify({regions:['CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_RECORDS','WND_CLASS_SLOT_TABLE',
    'WND_BG_BRUSH_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WINDOW_EXTRA_TABLE','OWNER_TABLE',
    'WND_HINSTANCE_TABLE','WND_THREAD_TABLE','CONTROL_TABLE','WINDOW_UNICODE_TABLE','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','PAINT_FLAGS','NC_FLAGS'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))),
    windows:Object.values(ctx.renderer.windows).map(w=>[w.hwnd,w.style,w.visible,w.enabled,w.zOrder]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),lastError:e.test_get_last_error(),input:ctx.renderer.inputQueue});
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned&&!foreignAlias){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  function sameProcessThread(h) {
    const main=e;
    const threadCtx={getMemory:()=>memory.buffer,renderer:ctx.renderer,processId:ctx.processId,
      resourceJson:ctx.resourceJson,onExit(){}};
    const imports=require('../lib/host-imports').createHostImports(threadCtx);
    imports.host.memory=memory;
    const instance=new WebAssembly.Instance(module,imports),w=instance.exports;
    threadCtx.exports=w;threadCtx.instance=instance;threadCtx.wasmMemory=memory;
    w.init_thread(1,main.get_image_base(),main.get_code_start(),main.get_code_end(),
      main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
    w.set_process_id(main.get_process_id());w.set_api_log(0);
    assert.equal(w.get_current_thread_id(),2);assert.equal(main.get_window_thread(h),1);
    try {
      for(const suffix of ['A','W'])for(const [index,value]of [[-4,alternate],[-16,0],[-20,0],[-12,0],[-21,0xdeadbeef],[0,0x11223344]]) {
        const old=api('GetWindowLongA',h,index);e=w;
        check('same process other creator thread previous',api('SetWindowLong'+suffix,h,index,value),old,index);
        e=main;check('creator sees thread setter',api('GetWindowLongA',h,index),value,index);
        e=w;check('thread restore previous',api('SetWindowLong'+suffix,h,index,old),value,index);
        e=main;check('creator sees restoration',api('GetWindowLongA',h,index),old,index);
      }
    }finally{e=main;threadCtx.windowLookupLifetime={exited:true};threadCtx.stopAudio?.();}
  }
  return {...f,renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,alternate,subclass,image,user,cursor,icon,read,wr,rd,alloc,str,live,code,sameProcessThread,markForeignAlias(){foreignAlias=true;}};
}
function get(a,h,index,suffix='A'){return a.api('GetWindowLong'+suffix,h,index);}
function set(a,h,index,value,suffix='A'){return a.api('SetWindowLong'+suffix,h,index,value);}
function observe(owner,observer,h,expected,publish,label) {
  publish();
  for(const index of indices)for(const suffix of ['A','W']) {
    check(label+' owner '+index,get(owner,h,index,suffix),expected[index],index);
    check(label+' observer '+index,get(observer,h,index,suffix),index===-4?0:expected[index],index);
  }
}
async function matrix(a,b,publish,label) {
  const roots=[a.create(),b.create()];
  for(const [owner,root]of [[a,roots[0]],[b,roots[1]]]) {
    const child=owner.create(owner.ansi,root);owner.sameProcessThread(child);owner.destroy(child);
  }
  for(const [owner,observer,root]of [[a,b,roots[0]],[b,a,roots[1]]]) {
    for(const cls of [owner.ansi,owner.unicode])for(const visible of [false,true]) {
      const h=owner.create(cls,root,visible),sibling=owner.create(cls,root);
      const expected={'-4':owner.proc,'-16':visible?0x50000000:0x40000000,'-20':0x208,
        '-12':73,'-6':owner.image,'-21':0,'-8':root};
      const extra=Buffer.alloc(28);
      observe(owner,observer,h,expected,publish,label+' created');
      for(const suffix of ['A','W'])for(const index of [-4,-16,-20,-12,-21]) {
        const old=expected[index],value=({'-4':owner.alternate,'-16':0x48000000,
          '-20':0x40081,'-12':0x81234567,'-21':0xfedcba98})[index];
        const other=Object.fromEntries(indices.map(i=>[i,get(owner,sibling,i)]));
        check('previous '+suffix,set(owner,h,index,value,suffix),old,index);expected[index]=value;
        observe(owner,observer,h,expected,publish,label+' changed');
        for(const i of indices)if(i!==index)check('independent target field',get(owner,h,i),expected[i],i);
        for(const i of indices)check('sibling untouched',get(owner,sibling,i),other[i],i);
        if(index===-4)check('replacement actual guest dispatch',owner.api('SendMessageA',h,0x400,0,0),0x456789ab,index);
        check('same replacement previous',set(owner,h,index,value,suffix),value,index);
        check('restore previous',set(owner,h,index,old,suffix),value,index);expected[index]=old;
        observe(owner,observer,h,expected,publish,label+' restored');
      }
      // These indices currently have no setter implementation. Preserve the
      // module and parent getters without pretending a successful mutation.
      for(const suffix of ['A','W'])for(const index of [-6,-8,-99]) {
        const before=owner.state();check('unsupported setter',set(owner,h,index,0x12345678,suffix),0,index);
        check('unsupported state',owner.state(),before,index);
      }
      // Actual existing fixed allocation; no new cbWndExtra/resize policy.
      // Explicitly reserved 28 bytes, independently modeled overlapping LONGs.
      for(const suffix of ['A','W'])for(let offset=0;offset<=24;offset++) {
        const value=(0x81234567+offset*0x10203)>>>0;
        check('extra previous '+suffix+' offset='+offset,set(owner,h,offset,value,suffix),extra.readUInt32LE(offset),offset);
        extra.writeUInt32LE(value,offset);
        for(let i=0;i<=24;i++)check('extra independent byte model offset='+i,get(owner,h,i),extra.readUInt32LE(i),i);
        check('sibling extra untouched',get(owner,sibling,offset),0,offset);
      }
      for(const suffix of ['A','W'])for(const index of [37,38,39,40,0x7fffffff]) {
        const before=owner.state();check('out of stride return',set(owner,h,index,0xdeadbeef,suffix),0,index);
        check('out of stride state',owner.state(),before,index);
      }
      observe(owner,observer,h,expected,publish,label+' extras retain named fields');
      // All inherited scalar/extra foreign setter policies are observed before
      // the demonstrated procedure defect can create a caller-local alias.
      publish();
      for(const suffix of ['A','W'])for(const index of [...indices.filter(i=>i!==-4),0,4,8,12,24,37]) {
        const ob=owner.state(),cb=observer.state();
        check('foreign scalar inherited return',set(observer,h,index,0xdeadbeef,suffix),0,index);
        check('foreign scalar owner unchanged',owner.state(),ob,index);
        check('foreign scalar caller unchanged',observer.state(),cb,index);
      }
      owner.destroy(h);publish();
      assert.equal(owner.e.wnd_lookup_live(h),0,'destroy completed');
      const generation=owner.e.wnd_lookup_generation(h);owner.e.set_hwnd_base(h);
      const reused=owner.create(cls,root);assert.equal(reused,h);
      assert.notEqual(owner.e.wnd_lookup_generation(h),generation);
      check('reused previous zero',set(owner,h,-21,0x12345678),0,-21);
      check('reused current',get(owner,h,-21),0x12345678,-21);
      owner.destroy(reused);owner.destroy(sibling);publish();
    }
  }
  // Run after the local matrix: the original creates private alias rows. Never
  // publish those deliberate baseline artifacts or use them to destroy owners.
  const cases=[],surfaces=[];
  publish();
  for(const [owner,observer,root]of [[a,b,roots[0]],[b,a,roots[1]]])for(const suffix of ['A','W'])for(const noSurface of [false,true]) {
    const h=owner.create(suffix==='A'?owner.ansi:owner.unicode,root,true);
    set(owner,h,-21,0xfedcba98);set(owner,h,0,0x11223344);
    const expected=Object.fromEntries(indices.map(i=>[i,get(owner,h,i)]));
    publish();
    const pid=observer.alloc(4);observer.wr(pid,0xdeadbeef);
    observer.api('GetWindowThreadProcessId',h,pid);
    assert.equal(observer.rd(pid),owner.e.get_process_id()>>>0,'real owner process metadata');
    cases.push({owner,observer,h,suffix,expected,noSurface});
  }
  publish();
  for(const {owner,h,noSurface}of cases)if(noSurface) {
    surfaces.push([owner.renderer,h,owner.renderer.windows[h]]);delete owner.renderer.windows[h];
  }
  for(const {owner,observer,h,suffix,expected,noSurface}of cases) {
    assert.equal(observer.e.wnd_lookup_live(h),0,'genuine foreign target');
    const before=observer.state(),ownerBefore=owner.state();
    check('foreign procedure return',set(observer,h,-4,observer.alternate,suffix),0,-4);
    const alias=observer.e.wnd_lookup_live(h);
    if(alias)observer.markForeignAlias();
    check('foreign procedure no alias noSurface='+noSurface,alias,0,-4);
    check('foreign procedure caller state',observer.state(),before,-4);
    check('foreign procedure owner state',owner.state(),ownerBefore,-4);
    for(const index of indices) {
      check('foreign authority after rejected procedure',get(observer,h,index),index===-4?0:expected[index],index);
      check('owner retains after foreign procedure',get(owner,h,index),expected[index],index);
    }
    for(const index of [-16,-20,-12,-21,0,4,24]) {
      const cb=observer.state();
      check('no acquired setter authority',set(observer,h,index,0x89abcdef,suffix),0,index);
      check('no acquired setter mutation',observer.state(),cb,index);
    }
    check('original owner proc retained',get(owner,h,-4),owner.proc,-4);
    check('owner extra retained',get(owner,h,0),0x11223344,0);
  }
  for(const [renderer,h,surface]of surfaces)if(surface)renderer.windows[h]=surface;
}
async function main(module) {
  for(const shared of [false,true]) {
    let d,peer,a,b;
    try {
      if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});assert.notEqual(d.processId,peer.processId);}
      a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
      assert.equal(a.renderer===b.renderer,shared,'actual shared/independent renderer topology');
      assert.notEqual(a.memory,b.memory);assert.notEqual(a.e.get_process_id(),b.e.get_process_id());
      await matrix(a,b,()=>{d?.publish();peer?.publish();},shared?'shared':'desktop');
    }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}
    if(d?.directory)assert(!fs.existsSync(d.directory),'desktop closed normally');
  }
}
(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));
  console.log(JSON.stringify({passed,failed,fields}));assert.equal(failed,0,'SetWindowLong whole API batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

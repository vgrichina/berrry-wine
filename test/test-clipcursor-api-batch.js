'use strict';
// ClipCursor whole supported surface; emulated guest queues only. Public PE x86 calls and real callbacks;
// host retirement is an existing deterministic lifecycle seam, not a VM oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {bootRenderHarness}=require('./render-helper');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const vm=require('node:vm');
const {createHostImports}=require('../lib/host-imports');
const {inputEventHwnd}=require('../lib/host-window');
const {ThreadManager}=require('../lib/thread-manager');
const hostScope=vm.createContext({console,performance,WebAssembly,createHostImports,inputEventHwnd,
 require:require('node:module').createRequire(require.resolve('../host.js')),setTimeout,clearTimeout,setInterval,clearInterval});
vm.runInContext(fs.readFileSync(require.resolve('../host.js'),'utf8'),hostScope);
const WineAssembly=vm.runInContext('WineAssembly',hostScope);
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
function check(label,actual,expected){if(JSON.stringify(actual)===JSON.stringify(expected))passed++;else{failed++;const show=v=>{const x=JSON.stringify(v)??"undefined";return x.length>500?'SHA256:'+hash(x):x;};console.error('FAIL '+label+': '+show(actual)+' expected '+show(expected));}}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null,createHook=null,showHook=null,geometryHook=null,inputHost=null,production=null,classHook=null,now=1000;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    // Use the ordinary host's real renderer dequeue imports. The render-only
    // harness intentionally leaves check_input unarmed; no test FIFO adapter.
    // Arm dequeue only after the actual instance and main services exist.
    for(const n of ['check_input','check_input_token','check_input_hwnd','check_input_lparam','check_input_wparam'])
      host[n]=(...args)=>production[n](...args);
    host.get_ticks=()=>now;
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);if(name==='set_window_class')classHook?.(...args);if(name==='create_window')createHook?.(...args);if(name==='show_window')showHook?.(...args);if(name==='get_window_rect')geometryHook?.(...args);
        return value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(37880+ordinal));
  ctx.processId=e.get_process_id()>>>0;
  inputHost=owner?.inputHost || new WineAssembly({pid:ctx.processId,exited:false,exitCode:259});
  if(!owner){
    inputHost.renderer=ctx.renderer;inputHost.memory=memory;inputHost.instance=f.instance;inputHost.logToUI=()=>{};
    const main=inputHost.getImports();main.host.memory=memory;inputHost._hostImports=main.host;
    inputHost.threadManager=new ThreadManager(module,memory,f.instance,tid=>{
      let instance;
      const imports=inputHost.getImports({detached:true,threadId:tid,
        instance:()=>instance,exports:()=>instance?.exports});
      imports.host.memory=memory;imports.__setInstance=value=>{instance=value;};return imports;
    });
    inputHost._processObject.mainThread=inputHost.threadManager._mainThreadState;
  }
  // Detached scopes keep their executing instance, while sharing the main
  // process services and durable primary record. No guest thread is launched.
  const mainCtx=inputHost.hostCtx;
  production=inputHost.getImports({detached:true,threadId:ordinal,
    instance:f.instance,exports:e}).host;
  ctx.windowLookupLifetime=inputHost._processObject;
  assert.equal(inputHost.hostCtx===mainCtx,true,'detached imports retain main service context');
  assert.equal(mainCtx.instance===inputHost.instance,true,'main context resolves primary instance');
  assert.equal(inputHost._processDirectory.get(ctx.processId)===ctx.windowLookupLifetime,true,'constructor publishes process identity');
  assert.equal(inputHost.processId,ctx.processId,'dequeue process matches guest');
  assert.equal(inputHost.memory,memory,'dequeue shares guest memory');
  assert.equal(mainCtx.kernelHandleInformation(20,0x7bad1234,0),-6,'unknown handle remains invalid');
  const primary=inputHost._hostImports.duplicate_current_thread(1);
  assert(primary>0,'real primary-thread alias');
  assert.equal(inputHost.threadManager._resolveThreadHandle(primary)===inputHost._processObject.mainThread,true,'primary handle resolves durable record');
  assert.equal(inputHost._hostImports.handle_information(21,primary,5),1,'main context delegates reference flags');
  assert.equal(inputHost._hostImports.handle_information(20,primary,0),1,'reference flag retained');
  assert.equal(inputHost.threadManager.closeSyncHandle(primary),true,'close actual primary alias');
  assert.equal(inputHost._hostImports.handle_information(20,primary,0),-6,'closed primary handle rejected');
  e.set_hwnd_base(desktop?.hwndBase??(ordinal*0x10000+1));
  const allocations=[],guards=[],images=[],live=new Set(),classes=[],entries={};let poisoned=false;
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
  const put=(p,b)=>{
    if(p>=0x80000000){b.forEach((v,i)=>e.guest_write8(p+i,v));return;}
    spans(p,b.length,(view,offset)=>view.set(b.slice(offset,offset+view.length)));
  };
  const read=(p,n)=>{
    if(p>=0x80000000)return Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const b=Buffer.alloc(n);spans(p,n,(view,offset)=>b.set(view,offset));return b;
  };
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=(s,wide=false)=>input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
  const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const continued=alloc(4);wr(continued,0);
  const continuation=code([0xff,0x05,...u32(continued),0xc3]);
  let stackBase=alloc(16384),stack=stackBase+12288;
  const caller=alloc(256);
  function call(entry,...args) {
    const body=[];
    for(const v of [...args].reverse())body.push(0x68,...u32(v));
    body.push(0xba,...u32(entry),0xff,0xd2);
    const returned=caller+body.length;
    body.push(0xba,...u32(continuation),0xff,0xe2);
    assert(body.length<=256);const image=Buffer.alloc(256,0xcc);Buffer.from(body).copy(image);put(caller,image);
    e.invalidate_code_range(caller,256);
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,0);
    const frame=read(stack,4096),count=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(caller);e.clear_yield();
    try {for(let n=0;n<128&&e.get_eip()&&!e.get_yield_reason();n++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite guest continuation');assert.equal(e.get_yield_reason(),0);
    }catch(error){poisoned=true;throw error;}
    assert.equal(e.get_esp(),stack+4,'real PUSH/CALL stdcall cleanup and continuation');
    assert.equal(rd(continued),count+1,'one continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.deepEqual(read(caller,256),image,'complete guest call code');
    const argumentsFrame=words([returned,...args]);
    if(['ClipCursor','GetClipCursor','GetCursorPos','SetCursorPos','TrackMouseEvent','_TrackMouseEvent','GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','EnableWindow','IsWindowEnabled','SetFocus','GetFocus','SetCapture','GetCapture','ReleaseCapture'].some(n=>entries[n]===entry))
      assert.deepEqual(read(stack-argumentsFrame.length,argumentsFrame.length),argumentsFrame,'exact public call frame');
    assert.deepEqual(read(stack,4096),frame,'entire original caller frame');
    assert(read(stackBase,4096).every(v=>v===0xa5),'lower stack canary');
    assert(read(stack+4,4092).every(v=>v===0xa5),'upper stack canary');
    assert.equal(e.get_sync_msg_depth(),0);
    return e.get_eax()>>>0;
  }
  const image=call(rd(iat('GetModuleHandleA')),0);
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  const comctl=call(rd(iat('GetModuleHandleA')),str('comctl32.dll'));assert(comctl);
  for(const name of ['ClipCursor','GetClipCursor','SetCursorPos','GetCursorPos','GetForegroundWindow','SetForegroundWindow','mouse_event','WindowFromPoint','TrackMouseEvent','_TrackMouseEvent','RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
    'CreateWindowExA','CreateWindowExW','DestroyWindow',
    'GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW',
    'GetWindowThreadProcessId','ShowWindow','IsWindow','GetDesktopWindow','IsIconic',
    'IsWindowVisible','EnableWindow','IsWindowEnabled','GetParent','GetWindow','GetDlgCtrlID',
    'SetWindowPos','SetTimer','KillTimer','PostMessageA','PeekMessageA','DispatchMessageA','SetFocus','GetFocus','SetParent','SetCapture','GetCapture','ReleaseCapture','SetActiveWindow','GetActiveWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),name==='_TrackMouseEvent'?comctl:user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  for(const name of ['GetCurrentThreadId','VirtualAlloc','VirtualFree','HeapCreate','HeapAlloc','HeapFree','HeapDestroy']){entries[name]=call(rd(iat('GetProcAddress')),kernel,str(name));assert(entries[name]);}
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code([0xb8,...u32(0x76543210),0xc2,16,0]);
  function register(wide,tag) {
    const name=str('Clip3816'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('ClipCursor batch'),titleW=str('ClipCursor batch',true);
  const ownerInfo=alloc(4);
  function create(cls=ansi,parent=0,visible=false,id=73,exstyle=0x80,owned=false) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),exstyle,cls.name,cls.wide?titleW:title,
      parent&&!owned?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000),31,47,80,60,parent,id,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    wr(ownerInfo,0xa5a5a5a5);
    const tid=api('GetWindowThreadProcessId',h,ownerInfo);
    assert.equal(tid,e.get_current_thread_id(),'actual creator TID');
    assert.equal(rd(ownerInfo),e.get_process_id(),'actual creator PID output');
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  const nestedBase=alloc(16384);let nesting=false;
  function nested(fn){assert(!nesting);nesting=true;const regs={};
    for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
    const savedCaller=read(caller,256),savedBase=stackBase,savedSP=stack,savedCount=rd(continued);stackBase=nestedBase;stack=stackBase+12288;
    try{return fn();}finally{put(caller,savedCaller);e.invalidate_code_range(caller,256);stackBase=savedBase;stack=savedSP;wr(continued,savedCount);
      for(const [r,v]of Object.entries(regs))e['set_'+r](v);nesting=false;}}
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.stopAudio?.();
    if(owner)assert.equal(ctx.windowLookupLifetime.exited,false,'auxiliary cleanup preserves process lifetime');
    else{inputHost.stop({releaseNow:true});assert.equal(ctx.windowLookupLifetime.exited,true,'real Stop retires dequeue lifetime');
      const stale={type:'mouse',hwnd:0,msg:0x200,wParam:0,lParam:0,pointerProcess:ctx.windowLookupLifetime};
      ctx.renderer.inputQueue.push(stale);
      try{assert.equal(production.check_input(),0,'retained dequeue refuses stopped process');
        assert.equal(ctx.renderer.inputQueue.includes(stale),true,'stopped scope cannot consume queued input');
      }finally{const index=ctx.renderer.inputQueue.indexOf(stale);if(index>=0)ctx.renderer.inputQueue.splice(index,1);}
      inputHost.memory=null;inputHost.instance=null;inputHost.renderer=null;}
  }
  return {...f,inputHost,nested,host,desktop,entries,setClock:v=>{now=v;},setClassHook:fn=>{classHook=fn;},setGeometryHook:fn=>{geometryHook=fn;},setShowHook:fn=>{showHook=fn;},setRetireHook:fn=>{retireHook=fn;},setCreateHook:fn=>{createHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}
const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};

// Literal documented contract: guest screen coordinates and NULL release.
// Same-process callers share the cursor resource. No authority/parity claim
// for a foreign desktop, invalid pointers or undocumented degenerate RECTs.
function clip(a,bounds,p=a.alloc(16)){a.put(p,words(bounds));const before=a.read(p,16);check('ClipCursor BOOL',a.api('ClipCursor',p),1);check('const RECT',a.read(p,16),before);return p;}
function query(a){const p=a.alloc(16);a.put(p,Buffer.alloc(16,0xcc));check('GetClipCursor BOOL',a.api('GetClipCursor',p),1);return Array.from({length:4},(_,i)=>a.e.guest_read32(p+i*4)|0);}
function point(a){const p=a.alloc(8);check('GetCursorPos BOOL',a.api('GetCursorPos',p),1);return [a.e.guest_read32(p)|0,a.e.guest_read32(p+4)|0];}

function surface(a){
 // Full independent byte-split coverage; the intervening allocation backs the
 // erroneous affine continuation with a decoy page. Guest memory only.
 const base=0x30000000,decoy=0x28000000;
 for(const p of [base,decoy,base+4096])assert.equal(a.api('VirtualAlloc',p,4096,0x3000,4),p);
 const spans=[base,decoy,base+4096],wa=p=>a.e.guest_to_wasm(p)>>>0;
 assert.notEqual(wa(base+4096),wa(base)+4096);assert.equal(wa(decoy),wa(base)+4096);
 const heap=a.api('HeapCreate',0x04000000,4096,0);assert(heap);
 const shared=a.api('HeapAlloc',heap,0,64);assert(shared);const sharedGuard=Buffer.alloc(64,0xa7);
 const rects=[[101,79,211,167],[0,0,640,480],[7,11,8,12],[-20,-15,30,25],[-800,-600,-1,-2],[-305419896,-16909060,19088743,84281096]];
 try{for(const r of rects)for(const split of [0,...Array.from({length:15},(_,i)=>i+1),16]){
  const p=split===16?shared+16:split?base+4096-split:a.alloc(16);
  for(const page of spans)a.put(page,Buffer.alloc(4096,0xa5));a.put(shared,sharedGuard);
  a.put(p,words(r));const before=spans.map(v=>a.read(v,4096)),beforeShared=a.read(shared,64);
  clip(a,r,p);check('all LONGs independent public query split='+split,query(a),r);
  spans.forEach((v,i)=>check('all mapped page canaries',a.read(v,4096),before[i]));check('shared input allocation unchanged',a.read(shared,64),beforeShared);
  // Output is independently proved from the literal, not a compensating
  // ClipCursor/GetClipCursor round trip at the same split.
  const out=a.alloc(16);a.put(out,words(r));a.api('ClipCursor',out);
  const expected=before.map(b=>Buffer.from(b)),sharedExpected=Buffer.from(beforeShared);
  for(let i=0;i<16;i++){const address=(p+i)>>>0,index=spans.findIndex(v=>address>=v&&address<v+4096);if(index>=0)expected[index][address-spans[index]]=words(r)[i];else if(address>=shared&&address<shared+64)sharedExpected[address-shared]=words(r)[i];}
  a.api('GetClipCursor',p);check('literal output split',a.read(p,16),words(r));
  spans.forEach((v,i)=>check('query whole mapped pages',a.read(v,4096),expected[i]));check('query shared canaries',a.read(shared,64),sharedExpected);
  a.api('ClipCursor',0);check('NULL release desktop',query(a),[0,0,640,480]);
 }}finally{a.api('ClipCursor',0);assert.equal(a.api('HeapFree',heap,0,shared),1);assert.equal(a.api('HeapDestroy',heap),1);for(const p of spans)assert.equal(a.api('VirtualFree',p,0,0x8000),1);}
 const h=a.create(a.ansi,0,true);a.api('SetWindowPos',h,0,0,0,640,480,0x14);
 const bounds=[101,79,211,167],samples=[[[150,120],[150,120]],[[101,120],[101,120]],[[210,120],[210,120]],[[150,79],[150,79]],[[150,166],[150,166]],[[101,79],[101,79]],[[210,79],[210,79]],[[101,166],[101,166]],[[210,166],[210,166]],[[100,78],[101,79]],[[211,167],[210,166]],[[100,167],[101,166]],[[211,78],[210,79]],[[211,120],[210,120]],[[150,167],[150,166]],[[0,0],[101,79]],[[639,479],[210,166]]];
 const msg=a.alloc(28);
 for(const [start,want]of samples){a.api('ClipCursor',0);a.api('SetCursorPos',...start);clip(a,bounds);check('immediate point all edges',point(a),want);
  for(let repeat=0;repeat<3;repeat++){clip(a,bounds);check('repeated clip point',point(a),want);}
  a.api('SetCursorPos',...start);check('later warp clipped',point(a),want);
  // Public guest mouse_event -> production renderer queue -> production host
  // check_input -> public PeekMessage, with no synthetic input FIFO adapter.
  a.renderer.inputQueue.length=0;a.api('mouse_event',0x8001,Math.round(start[0]*65535/639),Math.round(start[1]*65535/479),0,0);
  check('absolute guest input clipped',point(a),want);check('actual guest mouse move retrieved',a.api('PeekMessageA',msg,0,0x200,0x200,1),1);
  check('actual MSG screen point', [a.e.guest_read32(msg+20)|0,a.e.guest_read32(msg+24)|0],want);
  a.renderer.inputQueue.length=0;a.api('mouse_event',1,1000,1000,0,0);check('relative guest movement clipped',point(a),[210,166]);
  a.api('ClipCursor',0);check('NULL release preserves current point',point(a),[210,166]);
  a.api('ClipCursor',0);check('repeat NULL preserves current point',point(a),[210,166]);
  a.api('SetCursorPos',300,250);check('repeat NULL release warp',point(a),[300,250]);
  a.renderer.inputQueue.length=0;a.api('mouse_event',1,20,30,0,0);check('relative guest movement released',point(a),[320,280]);
 }
 // Public observations of existing compatibility for degenerate/inverted
 // rectangles. This is intentionally not an undocumented Windows oracle.
 const observed=[];for(const r of [[10,20,10,40],[10,20,40,20],[40,20,10,50],[10,50,40,20]]){const p=a.alloc(16);a.put(p,words(r));observed.push({rect:r,result:a.api('ClipCursor',p),active:a.e.clip_cursor_active(),query:query(a)});}
 console.log('degenerate compatibility observations '+JSON.stringify(observed));a.api('ClipCursor',0);
 a.canvas.width=800;a.canvas.height=600;check('unconfined current desktop dimensions',query(a),[0,0,800,600]);clip(a,bounds);check('explicit clip independent of desktop dimensions',query(a),bounds);a.api('ClipCursor',0);a.canvas.width=640;a.canvas.height=480;a.destroy(h);
}
function lifetime(a){
 const h=a.create(a.ansi,0,true),other=a.create(a.unicode,0,true),bounds=[101,79,211,167];
 clip(a,bounds);const capture=a.api('GetCapture'),focus=a.api('GetFocus'),foreground=a.api('GetForegroundWindow');
 clip(a,bounds);check('clip does not change capture/focus/foreground',[a.api('GetCapture'),a.api('GetFocus'),a.api('GetForegroundWindow')],[capture,focus,foreground]);
 for(const action of [()=>a.api('SetForegroundWindow',other),()=>a.api('SetActiveWindow',other),()=>a.api('SetFocus',other),()=>a.api('SetWindowPos',h,0,5,9,180,120,0x14),()=>a.api('ShowWindow',h,0),()=>a.api('EnableWindow',h,0)]){action();check('HWND policy does not retarget screen clip',query(a),bounds);}
 const generation=a.e.wnd_lookup_generation(h);a.destroy(h);check('destroy does not replace explicit release',query(a),bounds);a.e.set_hwnd_base(h);const fresh=a.create(a.unicode,0,true);check('actual HWND reuse',fresh,h);check('generation advanced',a.e.wnd_lookup_generation(fresh)!==generation,true);check('reused HWND does not change screen clip',query(a),bounds);
 a.api('ClipCursor',0);a.destroy(fresh);a.destroy(other);
}
async function main(module){const a=await actor(module,null,null,1);try{
 surface(a);lifetime(a);const bounds=[101,79,211,167];clip(a,bounds);check('owner literal query',query(a),bounds);
 for(let ordinal=2;ordinal<=16;ordinal++){
  const b=await actor(module,null,a.renderer,ordinal,a);try{
   check('real TID',b.api('GetCurrentThreadId'),ordinal);
   const h=b.create(b.unicode,0,true),generation=b.e.wnd_lookup_generation(h);
   check('other creator retains original clip',query(b),bounds);
   check('new thread observes extant clip',query(b),bounds);
   check('sibling release BOOL',b.api('ClipCursor',0),1);
   check('owner observes sibling NULL release',query(a),[0,0,640,480]);
   const changed=[97+ordinal,61+ordinal,239+ordinal,181+ordinal];
   const policy=[b.api('GetCapture'),b.api('GetFocus'),b.api('GetForegroundWindow')];
   clip(b,changed);check('owner observes sibling replacement',query(a),changed);
   check('other creator clip preserves policy',[b.api('GetCapture'),b.api('GetFocus'),b.api('GetForegroundWindow')],policy);
   a.renderer.inputQueue.length=0;a.api('mouse_event',0x8001,65535,65535,0,0);check('production guest input uses sibling bounds',point(a),[changed[2]-1,changed[3]-1]);
   b.api('ClipCursor',0);a.api('mouse_event',1,-5,-7,0,0);check('production guest input honors sibling release',point(a),[changed[2]-6,changed[3]-8]);
   clip(a,bounds);check('sibling observes replacement',query(b),bounds);
   b.api('SetCursorPos',300,250);check('sibling point clamps using shared rectangle',point(b),[210,166]);
   b.api('ClipCursor',0);a.api('SetCursorPos',300,250);check('release removes renderer confinement',point(a),[300,250]);clip(a,bounds);
   b.destroy(h);check('sibling destroy retains shared clip',query(a),bounds);b.e.set_hwnd_base(h);const reused=b.create(b.ansi,0,true);check('thread HWND numeric reuse',reused,h);check('thread HWND new generation',b.e.wnd_lookup_generation(reused)!==generation,true);check('reuse retains clip',query(b),bounds);b.destroy(reused);
  }finally{b.cleanup();}
 }
 a.api('ClipCursor',0);
}finally{a.api('ClipCursor',0);a.cleanup();}}

// Native NE controls use real loader-relocated USER.16/.17/.70 far calls.
// This executes the existing signed RECT16 widening and NULL far-pointer path.
async function ne(module){
 const {cursorFixture}=require('./helpers/ne-native-cursor-image');
 const {b}=cursorFixture(),n=0x80,c=[],rel=[];const emit=(...v)=>c.push(...v),word=v=>emit(v&255,(v>>>8)&255),push=v=>{emit(0x68);word(v);};
 const api=ordinal=>{emit(0x9a);const at=0x400+c.length;word(0xffff);word(0);rel.push({at,ordinal});};
 const save=off=>{emit(0xa3);word(off);};
 emit(0x8b,0xc4);save(0x10);emit(0xbb,0x34,0x12,0xbe,0x45,0x23,0xbf,0x56,0x34);
 for(let i=0;i<3;i++){push(300);push(220);api(70);emit(0x1e);push(0x100+i*8);api(16);save(0x20+i*2);emit(0x1e);push(0x140+i*4);api(17);}
 push(0);push(0);api(16);save(0x26);push(300);push(220);api(70);emit(0x1e);push(0x14c);api(17);
 emit(0x89,0x1e,0x30,0,0x89,0x36,0x32,0,0x89,0x3e,0x34,0,0x8b,0xc4);save(0x12);emit(0xc7,0x06,0x7e,0,0x0d,0x60,0xeb,0xfe);
 b.writeUInt16LE(0x400,n+0x14);b.set(c,0x600);b.writeUInt16LE(rel.length,0x1200);
 rel.forEach((r,i)=>{const at=0x1202+i*8;b[at]=3;b[at+1]=1;b.writeUInt16LE(r.at,at+2);b.writeUInt16LE(1,at+4);b.writeUInt16LE(r.ordinal,at+6);});
 const rects=[[101,79,211,167],[-20,-15,30,25],[7,11,8,12]];for(let i=0;i<3;i++)rects[i].forEach((v,j)=>b.writeInt16LE(v,0x1900+i*8+j*2));b.fill(0xa5,0x1938,0x1960);
 const a=await bootRenderHarness({fonts:'none',prebuiltModule:module});const e=a.exports;
 try{new Uint8Array(a.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length)>0);a.hostCtx.instance=a.instance;a.hostCtx.exports=e;a.hostCtx.wasmMemory=a.memory;
 const base=e.win16_seg_base_of(e.get_sreg_ds()>>>3),rd=off=>e.guest_read8(base+off)|(e.guest_read8(base+off+1)<<8);
 const before=Buffer.from(Array.from({length:24},(_,i)=>e.guest_read8(base+0x100+i)));
 for(let i=0;i<100&&rd(0x7e)!==0x600d;i++)e.run(1000);
 assert.equal(rd(0x7e),0x600d,'finite actual NE continuation');check('NE Pascal stack',rd(0x12),rd(0x10));
 check('NE nonvolatile registers',[rd(0x30),rd(0x32),rd(0x34)],[0x1234,0x2345,0x3456]);
 for(let i=0;i<4;i++)check('NE ClipCursor BOOL',rd(0x20+i*2),1);
 check('NE clipped points',[0,1,2,3].map(i=>[rd(0x140+i*4),rd(0x142+i*4)]),[[210,166],[29,24],[7,11],[300,220]]);
 check('NE RECT16 input unchanged',Buffer.from(Array.from({length:24},(_,i)=>e.guest_read8(base+0x100+i))),before);
 check('NE POINT canaries',Buffer.from(Array.from({length:8},(_,i)=>e.guest_read8(base+0x138+i))),Buffer.alloc(8,0xa5));check('NE POINT upper canaries',Buffer.from(Array.from({length:16},(_,i)=>e.guest_read8(base+0x150+i))),Buffer.alloc(16,0xa5));check('NE release',e.clip_cursor_active(),0);
 }finally{e.sync_clip_cursor(0,0,0,0,0);a.hostCtx.stopAudio?.();}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);const mode=process.env.CLIP_MODE||'all';assert(['all','local','ne'].includes(mode));if(mode!=='ne')await main(module);if(mode!=='local')await ne(module);console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'ClipCursor whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

'use strict';
// TrackMouseEvent whole supported surface; emulated guest queues only. Public PE x86 calls and real callbacks;
// host retirement is an existing deterministic lifecycle seam, not a VM oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {bootRenderHarness}=require('./render-helper');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const vm=require('node:vm');
const {createHostImports}=require('../lib/host-imports');
const {inputEventHwnd}=require('../lib/host-window');
const hostScope=vm.createContext({console,performance,WebAssembly,createHostImports,inputEventHwnd,
 require:require('node:module').createRequire(require.resolve('../host.js')),setTimeout,clearTimeout,setInterval,clearInterval});
vm.runInContext(fs.readFileSync(require.resolve('../host.js'),'utf8'),hostScope);
const WineAssembly=vm.runInContext('WineAssembly',hostScope);
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
function check(label,actual,expected){if(JSON.stringify(actual)===JSON.stringify(expected))passed++;else{failed++;const show=v=>{const x=JSON.stringify(v)??"undefined";return x.length>500?'SHA256:'+hash(x):x;};console.error('FAIL '+label+': '+show(actual)+' expected '+show(expected));}}
// Invocation config: action, source HWND, message, target, 12 CreateWindow args.
// Real guest procedures record GetCapture/creator/current TID before reentry.
function procedure(entries,obs,cfg){
 const b=[],labels=new Map(),refs=[];const emit=(...v)=>b.push(...v),label=n=>labels.set(n,b.length);
 const jump=(op,n)=>{emit(...op);refs.push([b.length,n]);emit(0,0,0,0);};
 const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
 emit(0x55,0x89,0xe5);
 emit(0x8b,0x0d,...u32(obs),0x81,0xf9,...u32(300));jump([0x0f,0x83],'logged');emit(0x6b,0xc9,32);
 for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
 for(const [n,args,off]of [['GetCapture',[],16],['GetCurrentThreadId',[],20],['GetWindowThreadProcessId',[[0x6a,0],[0xff,0x75,8]],24],['IsWindow',[[0xff,0x75,8]],28]]){
  emit(0x51,...args.flat());call(n);emit(0x59,0x89,0x81,...u32(obs+64+off));}
 emit(0xff,0x05,...u32(obs));label('logged');
 emit(0x8b,0x45,8,0x3b,0x05,...u32(cfg+4));jump([0x0f,0x85],'done');
 emit(0x8b,0x45,12,0x3b,0x05,...u32(cfg+8));jump([0x0f,0x85],'done');
 emit(0xa1,...u32(cfg),0x85,0xc0);jump([0x0f,0x84],'done');emit(0xc7,0x05,...u32(cfg),...u32(0));
 emit(0x83,0xf8,6);jump([0x0f,0x85],'destroy');emit(0xff,0x35,...u32(cfg+12));call('TrackMouseEvent');emit(0xa3,...u32(obs+4));jump([0xe9],'done');label('destroy');
emit(0x50,0xff,0x35,...u32(cfg+12));call('DestroyWindow');emit(0xa3,...u32(obs+4),0x58);
 emit(0x83,0xf8,3);jump([0x0f,0x85],'done');
 for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(cfg+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+8));
 label('done');emit(0xb8,...u32(0x76543210),0x5d,0xc2,16,0);
 for(const [at,n]of refs)b.splice(at,4,...u32(labels.get(n)-at-4));return b;
}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null,createHook=null,showHook=null,geometryHook=null,inputHost=null,classHook=null,now=1000;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    // Use the ordinary host's real renderer dequeue imports. The render-only
    // harness intentionally leaves check_input unarmed; no test FIFO adapter.
    inputHost=new WineAssembly();inputHost.renderer=ctx.renderer;inputHost.logToUI=()=>{};
    const production=inputHost.getImports({detached:true,threadId:ordinal}).host;
    ctx.windowLookupLifetime=inputHost._processObject;
    for(const n of ['check_input','check_input_token','check_input_hwnd','check_input_lparam','check_input_wparam'])host[n]=production[n];
    host.get_ticks=()=>now;
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);if(name==='set_window_class')classHook?.(...args);if(name==='create_window')createHook?.(...args);if(name==='show_window')showHook?.(...args);if(name==='get_window_rect')geometryHook?.(...args);
        return value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;inputHost.instance=f.instance;inputHost.memory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(37880+ordinal));
  ctx.processId=e.get_process_id()>>>0;inputHost.processId=ctx.processId;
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
    if(['TrackMouseEvent','_TrackMouseEvent','GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','EnableWindow','IsWindowEnabled','SetFocus','GetFocus','SetCapture','GetCapture','ReleaseCapture'].some(n=>entries[n]===entry))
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
  for(const name of ['WindowFromPoint','TrackMouseEvent','_TrackMouseEvent','RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
    'CreateWindowExA','CreateWindowExW','DestroyWindow',
    'GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW',
    'GetWindowThreadProcessId','ShowWindow','IsWindow','GetDesktopWindow','IsIconic',
    'IsWindowVisible','EnableWindow','IsWindowEnabled','GetParent','GetWindow','GetDlgCtrlID',
    'SetWindowPos','SetTimer','KillTimer','PostMessageA','PeekMessageA','DispatchMessageA','SetFocus','GetFocus','SetParent','SetCapture','GetCapture','ReleaseCapture','SetActiveWindow','GetActiveWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),name==='_TrackMouseEvent'?comctl:user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  entries.GetCurrentThreadId=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(entries.GetCurrentThreadId);
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Track3800'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('TrackMouseEvent batch'),titleW=str('TrackMouseEvent batch',true);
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
    ctx.windowLookupLifetime.exited=true;ctx.stopAudio?.();inputHost.memory=null;inputHost.instance=null;inputHost.renderer=null;
  }
  return {...f,nested,host,desktop,entries,setClock:v=>{now=v;},setClassHook:fn=>{classHook=fn;},setGeometryHook:fn=>{geometryHook=fn;},setShowHook:fn=>{showHook=fn;},setRetireHook:fn=>{retireHook=fn;},setCreateHook:fn=>{createHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}
const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
function reset(a){a.put(a.obs,Buffer.alloc(16384));a.put(a.config,Buffer.alloc(128));a.trace.length=0;}
const journal=a=>Array.from({length:a.rd(a.obs)},(_,i)=>Array.from({length:8},(_,j)=>a.rd(a.obs+64+i*32+j*4)));
function configure(a,action,source,msg,target,args=[]){a.put(a.config,words([action,source,msg,target,...args]));}
const H=1,L=2,N=16,Q=0x40000000,C=0x80000000;
function tracking(a){
 const p=a.alloc(16),msg=a.alloc(28);
 const request=(flags,h=0,time=0xffffffff,api='TrackMouseEvent',size=16)=>{a.put(p,words([size,flags,h,time]));const before=a.read(p,16);const ret=a.api(api,p);if(!(flags&Q)||size!==16)check('request input const',a.read(p,16).toString('hex'),before.toString('hex'));return ret;};
 const query=(api='TrackMouseEvent')=>{check('query BOOL',request(Q,0xdeadbeef,0x12345678,api),1);check('query cbSize',a.rd(p),16);return [a.rd(p+4),a.rd(p+8),a.rd(p+12)];};
 const drain=(remove=1)=>{const out=[];for(let i=0;i<32&&a.api('PeekMessageA',msg,0,0x2a0,0x2a3,remove);i++){out.push([a.rd(msg),a.rd(msg+4),a.rd(msg+8),a.rd(msg+12)]);if(remove)a.api('DispatchMessageA',msg);else break;}return out;};
 const point=(h,x=20,y=20)=>{const sx=a.e.wnd_mouse_msg_origin_x(h)+x,sy=a.e.wnd_mouse_msg_origin_y(h)+y;a.renderer.handleMouseMove(sx,sy);for(let i=0;i<32&&a.api('PeekMessageA',msg,0,0x200,0x209,1);i++)a.api('DispatchMessageA',msg);return [sx,sy];};
 return {p,msg,request,query,drain,point};
}
function retirement(a){
 const t=tracking(a);
 for(const flags of [H,L,H|L])for(const how of ['public','frame','retired']){
  const h=a.create(a.ansi,0,true);t.point(h);a.setClock(1000);check('arm before '+how,t.request(flags,h,20),1);
  check('registered before '+how,t.query(),[flags,h,flags&H?20:0]);
  if(how==='public')a.destroy(h);else if(how==='frame')a.e.destroy_dialog_frame(h);else a.host.destroy_window(h);
  check('immediate retirement clears query '+how,t.query(),[0,0,0]);
  if(how==='retired')a.e.destroy_dialog_frame(h);
  a.live.delete(h);a.e.set_hwnd_base(h);const fresh=a.create(a.unicode,0,true);check('actual numeric reuse',fresh,h);
  t.point(fresh);a.setClock(1100);check('replacement inherits no notification '+how,t.drain(),[]);
  check('replacement inherits no tracking '+how,t.query(),[0,0,0]);
  t.request(C|H|L,fresh);a.destroy(fresh);
 }
}
function surface(a){
 const t=tracking(a);let clock=10000;
 for(const kind of ['customA','customW','builtinA','builtinW','subclassA','subclassW'])
 for(const relation of ['top','child','grandchild','owned'])for(const visibility of ['visible','hidden','iconic'])for(const disabled of [0,1]){
  const tag=[kind,relation,visibility,disabled].join('/'),root=a.create(a.ansi,0,true),parent=a.create(a.unicode,root,true);
  const wide=kind.endsWith('W'),native=/builtin|subclass/.test(kind),cls=native?{name:a.str('BUTTON',wide),wide}:wide?a.unicode:a.ansi;
  const par=relation==='child'||relation==='owned'?root:relation==='grandchild'?parent:0;
  const h=a.create(cls,par,true,73,0x80,relation==='owned');
  if(kind.startsWith('subclass'))a.api('SetWindowLongA',h,-4,a.proc);
  if(visibility==='hidden')a.api('ShowWindow',h,0);if(visibility==='iconic')a.api('ShowWindow',h,7);
  if(disabled)a.api('EnableWindow',h,0);
  t.point(h);a.setClock(clock+=1000);
  // Geometric eligibility comes from the same public WindowFromPoint used by
  // TrackMouseEvent, independently queried here. Hidden/disabled/iconic cases
  // retain the established USER hit policy, not a claimed Win98 VM oracle.
  const [x,y]=t.point(h);
  const eligible=a.api('WindowFromPoint',x,y)===h;
  for(const entry of ['TrackMouseEvent','_TrackMouseEvent']){
   check(tag+' arm '+entry,t.request(H|L,h,25,entry),1);
   check(tag+' current request',t.query(entry),eligible?[H|L,h,25]:[0,0,0]);
   reset(a);a.setClock(clock+25);const messages=t.drain();
   check(tag+' hover/immediate leave',messages,eligible?[[h,0x2a1,0,(20<<16)|20]]:[[h,0x2a3,0,0]]);
   check(tag+' actual WNDPROC',journal(a).filter(v=>v[1]>=0x2a0&&v[1]<=0x2a3).map(v=>v.slice(0,4)),kind.startsWith('builtin')?[]:messages);
   t.request(C|H|L,h);check(tag+' cancel all',t.query(),[0,0,0]);a.setClock(clock+=100);
  }
  for(const w of [h,parent,root])a.destroy(w);
 }
 const h=a.create(a.ansi,0,true),other=a.create(a.unicode,0,true);a.api('SetWindowPos',h,0,10,20,180,120,0x14);a.api('SetWindowPos',other,0,300,20,180,120,0x14);
 for(const entry of ['TrackMouseEvent','_TrackMouseEvent']){
  t.point(h);a.setClock(clock+=1000);
  for(const size of [0,1,12,15,17,20,0xffffffff])for(const flags of [H,L,H|L,Q,C|H]){check('bad cbSize returns FALSE',t.request(flags,h,20,entry,size),0);check('bad size state untouched',t.query(),[0,0,0]);}
  check('NULL pointer fails',a.api(entry,0),0);
  for(const flags of [4,8,0x20,0x1000,(1<<29),0x3fffffec,C|4]){check('unsupported flag fails',t.request(flags,h,20,entry),0);check('unsupported state untouched',t.query(),[0,0,0]);}
  for(const flags of [0,N,C,C|N]){check('no service accepted',t.request(flags,h,20,entry),1);check('no service state empty',t.query(),[0,0,0]);check('no service no event',t.drain(),[]);}
  for(const time of [0,1,25,400,0x7fffffff,0xfffffffe,0xffffffff]){
   t.point(h);a.setClock(clock+=1000);check('time request accepted',t.request(H|L,h,time,entry),1);check('query actual hover time',t.query(),[H|L,h,time===0xffffffff?400:time]);
   t.request(C|H,h);check('partial cancel hover',t.query(),[L,h,0]);
   t.request(C|L|N,h);check('wrong area cancel preserves',t.query(),[L,h,0]);
   t.request(C|L,other);check('wrong HWND cancel preserves',t.query(),[L,h,0]);
   t.request(C|L,h);check('cancel final clears',t.query(),[0,0,0]);
  }
  for(const flags of [H,L,H|L]){
   t.point(h);a.setClock(clock+=1000);t.request(flags,h,100,entry);
   const snapshot=t.query();t.request(Q|C|N|H|L,other,7,entry);check('QUERY ignores request fields', [a.rd(t.p+4),a.rd(t.p+8),a.rd(t.p+12)],snapshot);
   t.request(C|H|L,h);t.point(other);t.request(flags,h,100,entry);check('outside ignored hover immediate leave',t.drain(),flags&L?[[h,0x2a3,0,0]]:[]);check('outside no registration',t.query(),[0,0,0]);
  }
  t.point(h);a.setClock(clock+=1000);t.request(H|L,h,100,entry);a.setClock(clock+90);t.request(H,h,200,entry);a.setClock(clock+100);check('rearm resets deadline',t.drain(),[]);a.setClock(clock+289);check('reset not due early',t.drain(),[]);a.setClock(clock+290);check('reset due once',t.drain(),[[h,0x2a1,0,(20<<16)|20]]);check('leave survives hover',t.query(),[L,h,0]);t.request(C|L,h);
  // Filtered PM_NOREMOVE creates a real queued event. Cancellation stops
  // registrations; it cannot retract a message already posted to the guest.
  t.point(h);a.setClock(clock+=1000);t.request(H|L,h,10,entry);a.setClock(clock+10);check('hover pending NOREMOVE',t.drain(0),[[h,0x2a1,0,(20<<16)|20]]);t.request(C|H|L,h);reset(a);check('pending survives cancel',t.drain(),[[h,0x2a1,0,(20<<16)|20]]);check('real callback after cancel',journal(a).filter(v=>v[1]===0x2a1).length,1);
  t.point(h);t.request(L,h,0,entry);t.point(other);check('leave pending NOREMOVE',t.drain(0),[[h,0x2a3,0,0]]);t.request(C|L,h);check('pending leave survives cancel',t.drain(),[[h,0x2a3,0,0]]);
 }

 // Deadline and rectangle controls use production mouse input, including a
 // physical button and Shift/Control state in WM_MOUSEHOVER's MK_* payload.
 t.point(h);a.setClock(clock+=1000);t.request(H|L,h,100);a.setClock(clock+50);t.request(L,h);a.setClock(clock+100);check('adding leave preserves hover deadline',t.drain(),[[h,0x2a1,0,(20<<16)|20]]);t.request(C|L,h);
 t.point(h);a.setClock(clock+=1000);t.request(H,h,100);a.setClock(clock+50);t.point(h,23,20);t.drain();a.setClock(clock+100);check('rectangle move restarts wait',t.drain(),[]);t.point(h,24,21);a.setClock(clock+150);check('small move keeps restarted deadline',t.drain(),[[h,0x2a1,0,(21<<16)|24]]);
 t.point(h);a.setClock(clock+=1000);a.renderer.handleKeyDown(16);a.renderer.handleKeyDown(17);
 a.api('SetCapture',h);a.renderer.handleMouseDown(a.e.wnd_mouse_msg_origin_x(h)+20,a.e.wnd_mouse_msg_origin_y(h)+20,0);
 for(let i=0;i<32&&a.api('PeekMessageA',t.msg,0,0x100,0x209,1);i++)a.api('DispatchMessageA',t.msg);
 t.request(H,h,20);a.setClock(clock+20);check('hover MK button modifiers',t.drain(),[[h,0x2a1,13,(20<<16)|20]]);
 a.renderer.handleMouseUp(a.e.wnd_mouse_msg_origin_x(h)+20,a.e.wnd_mouse_msg_origin_y(h)+20,0);a.renderer.handleKeyUp(16);a.renderer.handleKeyUp(17);t.point(h);a.api('ReleaseCapture');
 // Pending messages belong to the old lifetime, even if CANCEL preserves
 // queued events. Public destroy and frame teardown purge them before reuse.
 for(const how of ['public','frame'])for(const event of ['hover','leave']){
  const dying=a.create(a.unicode,0,true);t.point(dying);a.setClock(clock+=1000);t.request(H|L,dying,10);
  if(event==='hover')a.setClock(clock+10);else t.point(other);
  check('pending before destruction '+how+'/'+event,t.drain(0).length,1);const gen=a.e.wnd_lookup_generation(dying);
  if(how==='public')a.destroy(dying);else {a.e.destroy_dialog_frame(dying);a.live.delete(dying);}
  a.e.set_hwnd_base(dying);const fresh=a.create(a.ansi,0,true);check('pending actual reuse',fresh,dying);check('new generation',a.e.wnd_lookup_generation(fresh)!==gen,true);reset(a);
  check('pending old events purged '+how+'/'+event,t.drain(),[]);check('replacement gets no old callback',journal(a).filter(v=>v[1]>=0x2a0&&v[1]<=0x2a3),[]);a.destroy(fresh);
 }
 // Public caption frame, NC hover/leave coordinates and hit code.
 a.api('SetWindowLongA',h,-16,0x10c00000);a.api('SetWindowPos',h,0,10,20,180,120,0x34);
 for(const entry of ['TrackMouseEvent','_TrackMouseEvent']){
  a.renderer.handleMouseMove(30,25);a.setClock(clock+=1000);t.request(N|H|L,h,20,entry);check('NC query',t.query(),[N|H|L,h,20]);a.setClock(clock+20);check('NC hover payload',t.drain(),[[h,0x2a0,2,(25<<16)|30]]);t.point(other);check('NC leave zero payload',t.drain(),[[h,0x2a2,0,0]]);
 }
 for(const target of [0,a.api('GetDesktopWindow'),0x7bad1234])for(const entry of ['TrackMouseEvent','_TrackMouseEvent']){
  t.point(h);t.request(L,h);check('invalid/desktop refusal',t.request(H|L,target,10,entry),0);check('invalid preserves tracking',t.query(),[L,h,0]);t.request(C|L,h);
 }
 a.destroy(other);a.destroy(h);
}
function reentry(a){
 const t=tracking(a),inner=tracking(a),h=a.create(a.ansi,0,true),other=a.create(a.unicode,0,true);a.api('SetWindowPos',other,0,300,20,100,100,0x14);
 for(const operation of ['poll','arm'])for(const action of ['cancel','replace','destroy-reuse']){
  t.point(h);a.setClock(20000);t.request(H|L,h,20);a.setClock(20100);reset(a);let entered=false,fresh=0;
  a.setGeometryHook(()=>{if(entered)return;entered=true;a.setGeometryHook(null);a.nested(()=>{
   if(action==='cancel')inner.request(C|H|L,h);
   if(action==='replace'){inner.request(C|H|L,h);inner.point(other);inner.request(L,other);}
   if(action==='destroy-reuse'){a.destroy(h);a.e.set_hwnd_base(h);fresh=a.create(a.unicode,0,true);check('geometry actual numeric reuse',fresh,h);}
  });});
  if(operation==='poll')t.drain();else t.request(H|L,h,20);
  a.setGeometryHook(null);check('host geometry reentry happened '+operation+'/'+action,entered,true);
  check('reentry winner tracking '+operation+'/'+action,t.query(),action==='replace'?[L,other,0]:[0,0,0]);
  check('no old event after geometry reentry '+operation+'/'+action,journal(a).filter(v=>v[0]===h&&v[1]>=0x2a0&&v[1]<=0x2a3),[]);
  t.request(C|H|L,other);if(fresh){a.destroy(fresh);a.e.set_hwnd_base(h);check('restore numeric fixture',a.create(a.ansi,0,true),h);}
  t.request(C|H|L,h);t.drain();
 }

 // A reentrant pump may complete hover while an outer LEAVE request is
 // resolving geometry. It must not restore the already-completed hover half.
 t.point(h);a.setClock(29000);t.request(H|L,h,20);a.setClock(29100);let consumed=false;
 a.setGeometryHook(()=>{if(consumed)return;consumed=true;a.setGeometryHook(null);a.nested(()=>inner.drain());});
 t.request(L,h);a.setGeometryHook(null);check('reentrant pump entered',consumed,true);check('reentrant hover completion retained',t.query(),[L,h,0]);t.request(C|H|L,h);

 // A request starting with no registration still needs a target-generation
 // guard: retirement of that target does not change this queue's record.
 t.request(C|H|L,h);t.point(h);let replaced=false;
 a.setGeometryHook(()=>{if(replaced)return;replaced=true;a.setGeometryHook(null);a.nested(()=>{a.destroy(h);a.e.set_hwnd_base(h);check('empty record actual target reuse',a.create(a.unicode,0,true),h);});});
 check('empty registration outer accepted',t.request(H|L,h,50),1);a.setGeometryHook(null);check('empty record reuse entered',replaced,true);check('empty record reuse cannot inherit request',t.query(),[0,0,0]);
 // Teardown clears only the retiring HWND, preserving a new unrelated request
 // completed by host reentry before final slot unpublication.
 a.e.set_hwnd_base(Math.max(h,other)+100);const dying=a.create(a.ansi,0,true);t.point(dying);t.request(H|L,dying,50);let removed=false;
 a.setClassHook((target,cls)=>{if(target!==dying||cls!==-2||removed)return;removed=true;a.setClassHook(null);a.nested(()=>{inner.point(other);inner.request(L,other);});});
 a.e.destroy_dialog_frame(dying);a.live.delete(dying);a.setClassHook(null);check('teardown reentry occurred',removed,true);check('unrelated nested registration survives retirement',t.query(),[L,other,0]);t.request(C|L,other);
 // Real callbacks rearm and then destroy/reuse. Outer dispatch must keep the
 // completed nested request and must never deliver queued events to reuse.
 t.point(h);a.setClock(30000);t.request(H,h,10);a.setClock(30010);a.put(t.p,words([16,H|L,h,50]));configure(a,6,h,0x2a1,t.p);reset(a);configure(a,6,h,0x2a1,t.p);
 check('one real hover callback rearms',t.drain(),[[h,0x2a1,0,(20<<16)|20]]);check('callback rearm BOOL',a.rd(a.obs+4),1);check('nested request retained',t.query(),[H|L,h,50]);
 a.setClock(30060);check('second callback hover',t.drain(),[[h,0x2a1,0,(20<<16)|20]]);t.point(other);t.drain();

 t.point(h);a.setClock(31000);t.request(H|L,h,10);a.setClock(31010);reset(a);const oldGeneration=a.e.wnd_lookup_generation(h);a.e.set_hwnd_base(h);
 configure(a,3,h,0x2a1,h,[0x80,a.ansi.name,a.str('hover callback replacement'),0x90000000,31,47,80,60,0,73,a.image,0]);
 check('destroying hover callback receives old event',t.drain(),[[h,0x2a1,0,(20<<16)|20]]);check('callback real replacement',a.rd(a.obs+8),h);check('callback replacement new generation',a.e.wnd_lookup_generation(h)!==oldGeneration,true);check('callback replacement inherits no registration',t.query(),[0,0,0]);check('callback replacement receives no pending tracking event',t.drain(),[]);
 for(const w of [other,h])a.destroy(w);
}

function geometrySweep(a){
 const t=tracking(a),inner=tracking(a);
 for(const operation of ['poll','arm'])for(const action of ['cancel','destroy-reuse'])for(let trigger=1;trigger<=(operation==='poll'?6:12);trigger++){
  const h=a.create(a.ansi,0,true);t.point(h);a.setClock(40000);t.request(H|L,h,20);a.setClock(40100);reset(a);
  let calls=0,entered=false,fresh=0;
  a.setGeometryHook(()=>{if(++calls!==trigger)return;entered=true;a.setGeometryHook(null);a.nested(()=>{
   if(action==='cancel')inner.request(C|H|L,h);else {a.destroy(h);a.e.set_hwnd_base(h);fresh=a.create(a.unicode,0,true);check('sweep numeric reuse',fresh,h);}
  });});
  if(operation==='poll')t.drain();else t.request(H|L,h,20);
  a.setGeometryHook(null);
  if(entered){check('geometry sweep tracking '+operation+'/'+action+'/'+trigger,t.query(),[0,0,0]);check('geometry sweep no inherited callback '+operation+'/'+action+'/'+trigger,journal(a).filter(v=>v[0]===h&&v[1]>=0x2a0&&v[1]<=0x2a3),[]);}
  t.request(C|H|L,h);if(a.e.wnd_lookup_live(h))a.destroy(h);else a.live.delete(h);t.drain();
 }
}
async function threads(module,a){
 const t=tracking(a);
 for(let ordinal=2;ordinal<=16;ordinal++){
  const b=await actor(module,null,a.renderer,ordinal,a);try{
   const u=tracking(b),h=b.create(b.unicode,0,true);check('real USER TID',b.e.get_current_thread_id(),ordinal);
   u.point(h);b.setClock(1000);check('thread arm',u.request(H|L,h,20),1);check('thread own query',u.query(),[H|L,h,20]);check('first queue independent',t.query(),[0,0,0]);
   b.setClock(1020);reset(b);check('thread hover',u.drain(),[[h,0x2a1,0,(20<<16)|20]]);check('callback real creator/current TIDs',journal(b).filter(v=>v[1]===0x2a1).map(v=>v.slice(5)),[[ordinal,ordinal,1]]);
   // Preserve existing local-other-creator admission; no foreign delivery
   // authority or AttachThreadInput parity is inferred from this observation.
   a.setClock(1000);check('local other-creator existing admission',t.request(L,h),1);check('caller queue registration',t.query(),[L,h,0]);
   b.e.destroy_dialog_frame(h);b.live.delete(h);check('all thread retirement',u.query(),[0,0,0]);check('retirement clears observing queue',t.query(),[0,0,0]);t.drain();
  }finally{b.cleanup();}
 }
}
async function foreign(module){
 for(const shared of [false,true]){let d,peer,a,b;try{
  if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
  a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);const t=tracking(a),u=tracking(b);
  const own=a.create(a.ansi,0,true),h=b.create(b.unicode,0,true);d?.publish();peer?.publish();
  check('known foreign public IsWindow',a.api('IsWindow',h),1);u.point(h);u.request(L,h);t.point(own);t.request(L,own);
  check('known foreign request refused',t.request(H|L,h,20),0);check('local tracking retained',t.query(),[L,own,0]);check('foreign state retained',u.query(),[L,h,0]);
  b.destroy(h);d?.publish();peer?.publish();check('known foreign retired refused',t.request(L,h),0);b.e.set_hwnd_base(h);check('known foreign reuse',b.create(b.unicode,0,true),h);d?.publish();peer?.publish();check('known foreign reused refused',t.request(L,h),0);
  t.request(C|L,own);a.destroy(own);b.destroy(h);
 }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
async function main(module){const mode=process.env.TRACK_MODE||'all';assert(['all','local','threads'].includes(mode));const a=await actor(module,null,null,1);try{a.renderer._buttonHoldFloorMs=-1;a.renderer._coordinatePressHoverMs=-1;if(mode!=='threads'){surface(a);retirement(a);reentry(a);geometrySweep(a);}if(mode!=='local')await threads(module,a);}finally{a.cleanup();}if(mode==='all')await foreign(module);}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'TrackMouseEvent whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

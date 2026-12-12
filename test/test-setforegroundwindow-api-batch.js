'use strict';
// Win98 emulator guest queues only. Public PE x86 calls and real callbacks;
// host retirement is an existing deterministic lifecycle seam, not a VM oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {bootRenderHarness}=require('./render-helper');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
function check(label,actual,expected){if(JSON.stringify(actual)===JSON.stringify(expected))passed++;else{failed++;console.error('FAIL '+label+': '+JSON.stringify(actual)+' expected '+JSON.stringify(expected));}}
// Invocation config: action, source HWND, message, target, 12 CreateWindow args.
// Real guest procedures record GetActiveWindow/creator/current TID before reentry.
function procedure(entries,obs,cfg){
 const b=[],labels=new Map(),refs=[];const emit=(...v)=>b.push(...v),label=n=>labels.set(n,b.length);
 const jump=(op,n)=>{emit(...op);refs.push([b.length,n]);emit(0,0,0,0);};
 const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
 emit(0x55,0x89,0xe5);
 emit(0x8b,0x0d,...u32(obs),0x81,0xf9,...u32(300));jump([0x0f,0x83],'logged');emit(0x6b,0xc9,32);
 for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
 for(const [n,args,off]of [['GetActiveWindow',[],16],['GetCurrentThreadId',[],20],['GetWindowThreadProcessId',[[0x6a,0],[0xff,0x75,8]],24],['IsWindow',[[0xff,0x75,8]],28]]){
  emit(0x51,...args.flat());call(n);emit(0x59,0x89,0x81,...u32(obs+64+off));}
 emit(0xff,0x05,...u32(obs));label('logged');
 emit(0x8b,0x45,8,0x3b,0x05,...u32(cfg+4));jump([0x0f,0x85],'done');
 emit(0x8b,0x45,12,0x3b,0x05,...u32(cfg+8));jump([0x0f,0x85],'done');
 emit(0xa1,...u32(cfg),0x85,0xc0);jump([0x0f,0x84],'done');emit(0xc7,0x05,...u32(cfg),...u32(0));
 emit(0x83,0xf8,1);jump([0x0f,0x85],'destroy');
 emit(0xff,0x35,...u32(cfg+12));call('SetForegroundWindow');emit(0xa3,...u32(obs+4));jump([0xe9],'done');
 label('destroy');emit(0x83,0xf8,4);jump([0x0f,0x85],'remove');
 emit(0x6a,0,0xff,0x35,...u32(cfg+12));call('ShowWindow');jump([0xe9],'done');
 label('remove');emit(0x83,0xf8,8);jump([0x0f,0x85],'remove-real');emit(0xff,0x35,...u32(cfg+16),0xff,0x35,...u32(cfg+12));call('SetParent');jump([0xe9],'done');label('remove-real');emit(0x83,0xf8,9);jump([0x0f,0x85],'remove-final');
 emit(0xff,0x35,...u32(cfg+68),0xff,0x35,...u32(cfg+64));call('SetParent');
 emit(0xff,0x35,...u32(cfg+12));call('DestroyWindow');emit(0xa3,...u32(obs+4));
 for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(cfg+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+8));
 emit(0x50,0xff,0x35,...u32(cfg+64));call('SetParent');emit(0xff,0x35,...u32(obs+8));call('SetForegroundWindow');jump([0xe9],'done');
 label('remove-final');emit(0x50,0xff,0x35,...u32(cfg+12));call('DestroyWindow');emit(0xa3,...u32(obs+4),0x58);
 emit(0x83,0xf8,3);jump([0x0f,0x84],'create');emit(0x83,0xf8,7);jump([0x0f,0x85],'done');
 label('create');emit(0x50);
 for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(cfg+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+8),0x59,0x83,0xf9,7);jump([0x0f,0x85],'done');emit(0x50);call('SetForegroundWindow');
 label('done');emit(0xb8,...u32(0x76543210),0x5d,0xc2,16,0);
 for(const [at,n]of refs)b.splice(at,4,...u32(labels.get(n)-at-4));return b;
}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let showHook=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='show_window')showHook?.(...args);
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
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(37560+ordinal));
  ctx.processId=e.get_process_id()>>>0;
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','EnableWindow','IsWindowEnabled','SetFocus','GetFocus','SetActiveWindow','GetActiveWindow','SetForegroundWindow'].some(n=>entries[n]===entry))
      assert.deepEqual(read(stack-argumentsFrame.length,argumentsFrame.length),argumentsFrame,'exact public call frame');
    assert.deepEqual(read(stack,4096),frame,'entire original caller frame');
    assert(read(stackBase,4096).every(v=>v===0xa5),'lower stack canary');
    assert(read(stack+4,4092).every(v=>v===0xa5),'upper stack canary');
    assert.equal(e.get_sync_msg_depth(),0);
    return e.get_eax()>>>0;
  }
  const image=call(rd(iat('GetModuleHandleA')),0);
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
    'CreateWindowExA','CreateWindowExW','DestroyWindow',
    'GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW',
    'GetWindowThreadProcessId','ShowWindow','IsWindow','GetDesktopWindow','IsIconic',
    'IsWindowVisible','EnableWindow','IsWindowEnabled','GetParent','GetWindow','GetDlgCtrlID',
    'SendMessageA','SendMessageW','SetTimer','KillTimer','PostMessageA','PeekMessageA','SetFocus','GetFocus','SetParent','SetCapture','GetCapture','SetActiveWindow','GetActiveWindow','GetForegroundWindow','SetForegroundWindow','BringWindowToTop','SwitchToThisWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  entries.GetCurrentThreadId=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(entries.GetCurrentThreadId);
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Foreground3756'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Foreground batch'),titleW=str('Foreground batch',true);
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
  const state=()=>JSON.stringify({regions:['CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_RECORDS','WND_CLASS_SLOT_TABLE',
    'WND_BG_BRUSH_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WINDOW_EXTRA_TABLE','OWNER_TABLE',
    'SHOW_STATE_TABLE','WND_HINSTANCE_TABLE','WND_THREAD_TABLE','CONTROL_TABLE','WINDOW_UNICODE_TABLE','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','PAINT_FLAGS','NC_FLAGS'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))),
    windows:Object.values(ctx.renderer.windows).map(w=>[w.hwnd,w.style,w.visible,w.enabled,w.zOrder]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),input:ctx.renderer.inputQueue});
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,host,desktop,entries,setShowHook:fn=>{showHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}
const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
function reset(a){a.put(a.obs,Buffer.alloc(16384));a.put(a.config,Buffer.alloc(128));a.trace.length=0;}
const journal=a=>Array.from({length:a.rd(a.obs)},(_,i)=>Array.from({length:8},(_,j)=>a.rd(a.obs+64+i*32+j*4)));
function configure(a,action,source,msg,target,args=[]){a.put(a.config,words([action,source,msg,target,...args]));}
const activationLog=a=>journal(a).filter(r=>r[1]===6||r[1]===0x86);
const hostActivations=a=>a.trace.filter(r=>r[0]==='activate_window').map(r=>r[1]);
function matrix(a,publish=()=>{},observer=null){
 for(const kind of ['customA','customW','builtinA','builtinW','subclassA','subclassW'])
 for(const relation of ['top','child','owned'])for(const visibility of ['hidden','visible','iconic'])for(const disabled of [0,1]){
  const tag=[kind,relation,visibility,disabled].join('/'),old=a.create(a.ansi,0,true),root=a.create(a.ansi,0,true);
  const wide=kind.endsWith('W'),native=/builtin|subclass/.test(kind),cls=native?{name:a.str('BUTTON',wide),wide}:wide?a.unicode:a.ansi;
  const h=a.create(cls,relation==='top'?0:root,false,73,0x80,relation==='owned');
  if(kind.startsWith('subclass'))a.api('SetWindowLongA',h,-4,a.proc);
  if(visibility==='visible')a.api('ShowWindow',h,4);if(visibility==='iconic')a.api('ShowWindow',h,7);
  if(disabled)a.api('EnableWindow',h,0);
  a.api('SetActiveWindow',old);a.api('SetFocus',old);reset(a);publish();
  const top=relation==='child'?root:h,custom=relation==='child'||!kind.startsWith('builtin');
  const gen=String(a.e.wnd_lookup_generation(h)),min=relation!=='child'&&visibility==='iconic',visible=relation==='child'||visibility==='visible';
  check(tag+' BOOL',a.api('SetForegroundWindow',h),1);publish();
  check(tag+' active queue',a.api('GetActiveWindow'),top);
  check(tag+' focus closing policy',a.api('GetFocus'),relation==='child'||(!disabled&&!min)?top:old);
  check(tag+' WM_ACTIVATE',activationLog(a).filter(r=>r[1]===6).map(r=>r.slice(0,4)),[[old,6,0,top],...(custom?[[top,6,1+(min?65536:0),old]]:[])]);
  check(tag+' callback active state',activationLog(a).filter(r=>r[1]===6).map(r=>r[4]),[old,...(custom?[top]:[])]);
  check(tag+' actual callback TID/liveness',activationLog(a).every(r=>r[5]===a.e.get_current_thread_id()&&r[6]===a.e.get_current_thread_id()&&r[7]===1),true);
  check(tag+' NC emission gap retained',activationLog(a).filter(r=>r[1]===0x86),[]);
  check(tag+' host requested identity',hostActivations(a),[h]);
  check(tag+' renderer top identity',a.renderer._foregroundWindow?.hwnd>>>0,a.desktop&&!visible?0:top);
  check(tag+' public foreground visibility policy',a.api('GetForegroundWindow'),visible?top:a.api('GetDesktopWindow'));
  check(tag+' target generation retained',String(a.e.wnd_lookup_generation(h)),gen);
  if(observer)check(tag+' observer sees target',observer.api('IsWindow',h),1);
  const log=activationLog(a);check(tag+' idempotent BOOL',a.api('SetForegroundWindow',h),1);check(tag+' no duplicate notifications',activationLog(a),log);
  reset(a);const before=a.state();check(tag+' NULL BOOL',a.api('SetForegroundWindow',0),0);check(tag+' NULL active unchanged',a.api('GetActiveWindow'),top);check(tag+' NULL no notifications',activationLog(a),[]);check(tag+' NULL existing host delegation',hostActivations(a),[0]);check(tag+' NULL no mutation',a.state(),before);
  for(const x of [h,root,old])a.destroy(x);
 }
}
function admission(a){
 for(const wide of [false,true]){
  const h=a.create(wide?a.unicode:a.ansi);reset(a);
  for(const v of [0,1])check('explicit NC callback LRESULT',a.api('SendMessage'+(wide?'W':'A'),h,0x86,v,0),0x76543210);
  check('NC journal causal control',activationLog(a).map(r=>r.slice(0,4)),[[h,0x86,0,0],[h,0x86,1,0]]);a.destroy(h);
 }
 const old=a.create(a.ansi,0,true);a.api('SetActiveWindow',old);a.api('SetFocus',old);
 const dead=a.create();a.destroy(dead);
 for(const h of [0,0x7bad1234,a.api('GetDesktopWindow'),dead]){
  reset(a);const before=a.state();check('invalid/desktop/destroyed BOOL',a.api('SetForegroundWindow',h),0);
  check('invalid retains active',a.api('GetActiveWindow'),old);check('invalid retains focus',a.api('GetFocus'),old);
  check('invalid no callback',activationLog(a),[]);check('invalid no mutation',a.state(),before);
 }
 for(const cls of [a.ansi,a.unicode,{name:a.str('BUTTON'),wide:false},{name:a.str('BUTTON',true),wide:true}])for(const relation of ['top','child','owned','retired-parent']){
  const root=a.create(a.ansi,0,true),h=a.create(cls,relation==='top'?0:root,true,73,0x80,relation==='owned'),retiring=relation==='retired-parent'?root:h;
  const generation=a.e.wnd_lookup_generation(h);
  a.api('SetActiveWindow',old);a.api('SetFocus',old);a.host.destroy_window(retiring);reset(a);const before=a.state();
  check('retired row public invalid',a.api('IsWindow',retiring),0);
  check('retired target/ancestor BOOL',a.api('SetForegroundWindow',h),0);
  check('retired no premature deactivation',activationLog(a),[]);check('retired no host activation',hostActivations(a),[]);
  check('retired preserves active',a.api('GetActiveWindow'),old);check('retired preserves focus',a.api('GetFocus'),old);check('retired no mutation',a.state(),before);
  a.e.wnd_destroy_tree(h);a.host.destroy_window(h);a.e.wnd_destroy_tree(root);a.host.destroy_window(root);a.live.delete(root);a.live.delete(h);
  a.e.set_hwnd_base(h);const next=a.create(cls,0,true);check('public numeric reuse',next,h);check('new generation',a.e.wnd_lookup_generation(next)!==generation,true);
  a.api('SetActiveWindow',old);reset(a);check('new generation independently admitted',a.api('SetForegroundWindow',next),1);check('new generation foreground',a.api('GetForegroundWindow'),next);check('new generation host request',hostActivations(a),[next]);a.destroy(next);a.e.set_hwnd_base(h+100);
 }
 for(const wide of [false,true]){
  const previous=a.create(wide?a.unicode:a.ansi,0,true),next=a.create(a.ansi,0,true);a.api('SetActiveWindow',previous);a.host.destroy_window(previous);reset(a);
  check('retired previous BOOL',a.api('SetForegroundWindow',next),1);check('retired previous no callback',activationLog(a).filter(r=>r[0]===previous),[]);check('new active',a.api('GetActiveWindow'),next);check('new foreground',a.api('GetForegroundWindow'),next);
  a.e.wnd_destroy_tree(previous);a.live.delete(previous);a.destroy(next);
 }
 a.destroy(old);
}
function callbacks(a){
 for(const wide of [false,true])for(const relation of ['top','child'])for(const message of [6,7,8])for(const phase of message===6?['deactivate','activate']:['focus'])for(const action of ['redirect','destroy','reuse','retire','replacement-winner']){
  const tag=['callback',wide,relation,message,phase,action].join('/'),old=a.create(a.ansi,0,true),root=a.create(wide?a.unicode:a.ansi,0,true),h=relation==='child'?a.create(a.ansi,root,true):root,chosen=a.create(a.unicode,0,true);
  const top=root,source=phase==='deactivate'||message===8?old:top;
  a.api('SetActiveWindow',old);a.api('SetFocus',old);reset(a);
  const target=action==='redirect'?chosen:h,gen=a.e.wnd_lookup_generation(h);
  if(['reuse','replacement-winner'].includes(action))a.e.set_hwnd_base(h);
  let retired=0;a.setShowHook(x=>{if(x===h){retired++;a.host.destroy_window(h);}});
  configure(a,action==='redirect'?1:action==='destroy'?2:action==='reuse'?3:action==='retire'?4:7,source,message,target,
    [0x80,a.ansi.name,a.str('replacement'),relation==='child'?0x50000000:0x90000000,33,44,80,60,relation==='child'?root:0,73,a.image,0]);
  check(tag+' outer BOOL',a.api('SetForegroundWindow',h),0);a.setShowHook(null);check(tag+' real callback ran',a.rd(a.config),0);
  if(action==='redirect'){
   check(tag+' nested winner active',a.api('GetActiveWindow'),chosen);check(tag+' nested winner focus',a.api('GetFocus'),chosen);check(tag+' nested winner foreground',a.api('GetForegroundWindow'),chosen);check(tag+' no outer publication',hostActivations(a),[chosen]);
  }else if(action==='replacement-winner'){
   check(tag+' reused numeric HWND',a.rd(a.obs+8),h);check(tag+' nested replacement active',a.api('GetActiveWindow'),root===h?h:root);check(tag+' nested replacement only host publication',hostActivations(a),[h]);
  }else{
   if(action==='retire'){check(tag+' host retired',retired,1);check(tag+' IsWindow false',a.api('IsWindow',h),0);}else check(tag+' old generation ended',a.e.wnd_lookup_generation(h)!==gen,true);
   check(tag+' no dead/replacement host publication',hostActivations(a).includes(h),false);
   if(action==='reuse'){
    check(tag+' actual guest replacement HWND',a.rd(a.obs+8),h);check(tag+' replacement live',a.api('IsWindow',h),1);
    a.api('SetActiveWindow',old);reset(a);check(tag+' independent fresh request BOOL',a.api('SetForegroundWindow',h),1);check(tag+' fresh foreground',a.api('GetForegroundWindow'),top);check(tag+' fresh host publication',hostActivations(a),[h]);
   }
  }
  a.wr(a.config,0);for(const x of [...new Set([h,root,chosen,old])]){if(a.e.wnd_lookup_live(x))a.destroy(x);else{a.e.wnd_destroy_tree(x);a.live.delete(x);}}a.e.set_hwnd_base(h+100);
 }
}
function retiredAncestors(a){
 for(const wide of [false,true])for(const retireTop of [false,true]){
  const old=a.create(a.ansi,0,true),root=a.create(a.ansi,0,true),mid=a.create(a.ansi,root,true),parent=a.create(a.ansi,mid,true),h=a.create(wide?a.unicode:a.ansi,parent,true);
  a.api('SetActiveWindow',old);a.api('SetFocus',old);a.host.destroy_window(retireTop?root:mid);reset(a);const before=a.state();
  check('deep target remains live',a.api('IsWindow',h),1);check('deep retired ancestor BOOL',a.api('SetForegroundWindow',h),0);check('deep retired ancestor no notifications',activationLog(a),[]);check('deep retired ancestor no host publication',hostActivations(a),[]);check('deep retired ancestor preserves active',a.api('GetActiveWindow'),old);check('deep retired ancestor preserves focus',a.api('GetFocus'),old);check('deep retired ancestor no mutation',a.state(),before);
  a.e.wnd_destroy_tree(root);a.host.destroy_window(root);for(const x of [h,parent,mid,root])a.live.delete(x);a.destroy(old);
 }
}
function reparentCallbacks(a){
 for(const wide of [false,true])for(const message of [6,7,8]){
  const old=a.create(a.ansi,0,true),root=a.create(a.ansi,0,true),h=a.create(wide?a.unicode:a.ansi,root,true),chosen=a.create(a.ansi,0,true);
  a.api('SetActiveWindow',old);a.api('SetFocus',old);reset(a);
  configure(a,8,message===8?old:root,message,h,[chosen]);
  check('callback reparent outer BOOL',a.api('SetForegroundWindow',h),0);check('reparent callback executed',a.rd(a.config),0);check('new actual parent',a.api('GetParent',h),chosen);
  check('no mismatched outer host publication',hostActivations(a),[]);check('reparent retains previous renderer foreground',a.api('GetForegroundWindow'),old);check('guest top remains admitted root',a.api('GetActiveWindow'),root);check('guest focus remains admitted root',a.api('GetFocus'),root);
  reset(a);check('fresh reparented request BOOL',a.api('SetForegroundWindow',h),1);check('fresh current top active',a.api('GetActiveWindow'),chosen);check('fresh current top foreground',a.api('GetForegroundWindow'),chosen);check('fresh host request',hostActivations(a),[h]);
  for(const x of [h,root,chosen,old])a.destroy(x);
 }
}
function topGenerationCallbacks(a){
 for(const wide of [false,true])for(const message of [6,7,8]){
  const old=a.create(a.ansi,0,true),root=a.create(wide?a.unicode:a.ansi,0,true),h=a.create(a.ansi,root,true),chosen=a.create(a.ansi,0,true),generation=a.e.wnd_lookup_generation(root),childGeneration=a.e.wnd_lookup_generation(h);
  a.api('SetActiveWindow',old);a.api('SetFocus',old);reset(a);a.e.set_hwnd_base(root);
  configure(a,9,message===8?old:root,message,root,[0x80,a.ansi.name,a.str('replacement top'),0x90000000,33,44,80,60,0,73,a.image,0]);a.wr(a.config+64,h);a.wr(a.config+68,chosen);
  check('top reuse outer BOOL',a.api('SetForegroundWindow',h),0);check('top reuse actual callback',a.rd(a.config),0);check('top reuse actual destroy',a.rd(a.obs+4),1);check('top reuse actual creation',a.rd(a.obs+8),root);check('top generation changed',a.e.wnd_lookup_generation(root)!==generation,true);check('child generation unchanged',a.e.wnd_lookup_generation(h)===childGeneration,true);check('child restored to reused parent',a.api('GetParent',h),root);
  check('top reuse nested winner active',a.api('GetActiveWindow'),root);check('top reuse nested winner focus',a.api('GetFocus'),root);check('top reuse nested winner foreground',a.api('GetForegroundWindow'),root);check('only nested top generation published',hostActivations(a),[root]);
  for(const x of [h,root,chosen,old])a.destroy(x);a.e.set_hwnd_base(h+100);
 }
}
function ancestorRetirementCallbacks(a){
 for(const wide of [false,true])for(const message of [6,7,8]){
  const old=a.create(a.ansi,0,true),root=a.create(a.ansi,0,true),mid=a.create(a.ansi,root,true),parent=a.create(a.ansi,mid,true),h=a.create(wide?a.unicode:a.ansi,parent,true);
  a.api('SetActiveWindow',old);a.api('SetFocus',old);reset(a);let retired=0;
  a.setShowHook(x=>{if(x===mid){retired++;a.host.destroy_window(mid);}});configure(a,4,message===8?old:root,message,mid);
  check('callback ancestor retirement BOOL',a.api('SetForegroundWindow',h),0);a.setShowHook(null);check('callback ancestor retirement executed',retired,1);check('callback target still live',a.api('IsWindow',h),1);check('callback ancestor retired',a.api('IsWindow',mid),0);check('callback ancestor no host publication',hostActivations(a),[]);check('callback admitted root stays active',a.api('GetActiveWindow'),root);
  a.e.wnd_destroy_tree(root);a.host.destroy_window(root);for(const x of [h,parent,mid,root])a.live.delete(x);a.destroy(old);
 }
}
async function main(module){
 const mode=process.env.FOREGROUND_MODE||'all';
 if(['all','local','threads'].includes(mode)){
  const a=await actor(module,null,null,1);try{
   if(mode!=='threads'){matrix(a);admission(a);callbacks(a);reparentCallbacks(a);retiredAncestors(a);topGenerationCallbacks(a);ancestorRetirementCallbacks(a);}
   if(mode!=='local')for(let ordinal=2;ordinal<=16;ordinal++){
    const b=await actor(module,null,a.renderer,ordinal,a);try{
     check('real executing TID',b.e.get_current_thread_id(),ordinal);
     const h=b.create(b.unicode,0,true),old=a.create(a.ansi,0,true);b.api('SetActiveWindow',0);a.api('SetActiveWindow',old);a.api('SetFocus',old);reset(a);reset(b);
     check('creator TID',a.api('GetWindowThreadProcessId',h,0),ordinal);
     check('other-thread renderer delegation BOOL',a.api('SetForegroundWindow',h),1);check('caller active unchanged',a.api('GetActiveWindow'),old);check('caller focus unchanged',a.api('GetFocus'),old);check('owner active unchanged',b.api('GetActiveWindow'),0);check('no synthetic owner callback',activationLog(b),[]);check('other-thread foreground',a.api('GetForegroundWindow'),h);
     check('owner foreground call BOOL',b.api('SetForegroundWindow',h),1);check('owner active',b.api('GetActiveWindow'),h);check('actual owner callback TID',activationLog(b).filter(r=>r[0]===h).map(r=>r[5]),[ordinal]);check('caller queue isolated',a.api('GetActiveWindow'),old);
     b.destroy(h);a.destroy(old);
    }finally{b.cleanup();}
   }
  }catch(error){console.error('PRIMARY '+error.stack);throw error;}finally{a.cleanup();}
 }
 if(['all','desktop'].includes(mode))for(const shared of [false,true]){let d,peer,a,b;try{
  if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
  a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);const publish=()=>{d?.publish();peer?.publish();};
  matrix(a,publish,b);admission(a);callbacks(a);reparentCallbacks(a);retiredAncestors(a);topGenerationCallbacks(a);ancestorRetirementCallbacks(a);
  const old=a.create(a.ansi,0,true),h=b.create(b.unicode,0,true);a.api('SetForegroundWindow',old);b.api('SetActiveWindow',0);publish();reset(a);reset(b);
  check('known foreign public IsWindow',a.api('IsWindow',h),1);check('known foreign routing BOOL',a.api('SetForegroundWindow',h),1);peer?.poll();publish();
  check('known foreign caller queue retained',a.api('GetActiveWindow'),old);check('known foreign owner queue retained',b.api('GetActiveWindow'),0);check('foreign no invented callbacks',activationLog(a).concat(activationLog(b)),[]);check('foreign authoritative foreground',a.api('GetForegroundWindow'),h);
  b.destroy(h);publish();check('foreign destroyed invalid',a.api('IsWindow',h),0);check('foreign destroyed foreground revoked',a.api('GetForegroundWindow')===h,false);
  b.e.set_hwnd_base(h);const replacement=b.create(b.unicode,0,true);check('foreign actual numeric reuse',replacement,h);publish();check('foreign replacement does not inherit foreground',a.api('GetForegroundWindow')===replacement,false);b.destroy(replacement);a.destroy(old);
 }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'SetForegroundWindow supported whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

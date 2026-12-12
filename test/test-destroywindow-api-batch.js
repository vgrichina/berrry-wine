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

// Actual x86 callbacks log guest state, disarm their action, then reenter USER.
function procedure(entries,obs,cfg){
 const b=[],labels=new Map(),refs=[];const emit=(...v)=>b.push(...v),label=n=>labels.set(n,b.length);
 const jump=(op,n)=>{emit(...op);refs.push([b.length,n]);emit(0,0,0,0);};
 const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
 emit(0x55,0x89,0xe5);
 emit(0x8b,0x0d,...u32(obs),0x81,0xf9,...u32(300));jump([0x0f,0x83],'logged');
 emit(0x6b,0xc9,48);
 for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
 for(const [n,args,off]of [
  ['GetParent',[[0xff,0x75,8]],16],['GetWindowLongA',[[0x6a,0xeb],[0xff,0x75,8]],20],
  ['GetWindowThreadProcessId',[[0x6a,0],[0xff,0x75,8]],24],
  ['IsWindow',[[0xff,0x35,...u32(cfg+80)]],28],['IsWindow',[[0xff,0x35,...u32(cfg+84)]],32],
  ['GetWindow',[[0x6a,4],[0xff,0x75,8]],36],
  ['IsWindow',[[0xff,0x75,8]],40],['GetCurrentThreadId',[],44]]){
   emit(0x51,...args.flat());call(n);emit(0x59,0x89,0x81,...u32(obs+64+off));
 }
 emit(0xff,0x05,...u32(obs));label('logged');
 emit(0x8b,0x45,8,0x3b,0x05,...u32(cfg+4));jump([0x0f,0x85],'done');
 emit(0x8b,0x45,12,0x3b,0x05,...u32(cfg+8));jump([0x0f,0x85],'done');
 emit(0xa1,...u32(cfg),0x85,0xc0);jump([0x0f,0x84],'done');
 emit(0xc7,0x05,...u32(cfg),...u32(0),0x50);
 emit(0xff,0x35,...u32(cfg+12));call('DestroyWindow');emit(0xa3,...u32(obs+4),0x58);
 emit(0x83,0xf8,2);jump([0x0f,0x85],'done');
 for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(cfg+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+8));
 // A new generation gets independent userdata, timer, post and host input.
 emit(0x50,0x68,...u32(0x5a17cafe),0x6a,0xeb,0x50);call('SetWindowLongA');emit(0x58,0x50,0x6a,0,0x6a,10,0x6a,91,0x50);call('SetTimer');emit(0x58);
 emit(0x6a,0,0x68,...u32(0x1234),0x68,...u32(0x8061),0x50);call('PostMessageA');
 label('done');emit(0xb8,...u32(0x76543210),0x5d,0xc2,16,0);
 for(const [at,n]of refs)b.splice(at,4,...u32(labels.get(n)-at-4));return b;
}

let passed=0,failed=0;
function check(label,actual,expected) {
  if(JSON.stringify(actual)===JSON.stringify(expected))passed++;
  else{failed++;console.error('FAIL '+label+': '+JSON.stringify(actual)+' expected '+JSON.stringify(expected));}
}

async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null,createHook=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);if(name==='create_window')createHook?.(...args);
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
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(36560+ordinal));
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
  const stackBase=alloc(16384),stack=stackBase+12288;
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','EnableWindow','IsWindowEnabled'].some(n=>entries[n]===entry))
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
    'SetTimer','KillTimer','PostMessageA','PeekMessageA','SetFocus','GetFocus','SetCapture','GetCapture','SetActiveWindow','GetActiveWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  entries.GetCurrentThreadId=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(entries.GetCurrentThreadId);
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Destroy3728'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Destroy batch'),titleW=str('Destroy batch',true);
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
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),lastError:e.test_get_last_error(),input:ctx.renderer.inputQueue});
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,desktop,entries,setRetireHook:fn=>{retireHook=fn;},setCreateHook:fn=>{createHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};

function reset(a){a.put(a.obs,Buffer.alloc(16384));a.put(a.config,Buffer.alloc(128));}
const journal=a=>Array.from({length:a.rd(a.obs)},(_,i)=>Array.from({length:12},(_,j)=>a.rd(a.obs+64+i*48+j*4)));
function configure(a,action,source,msg,target,args=[]){a.put(a.config,words([action,source,msg,target,...args]));}
function alive(a,h,want,label){check(label+' IsWindow',a.api('IsWindow',h),want);check(label+' local lifetime',a.e.wnd_lookup_live(h),want);check(label+' renderer',+(!!a.renderer.windows[h]),want);}
function matrix(a,publish=()=>{},observer=null){
 for(const kind of ['customA','customW','builtinA','builtinW','subclassA','subclassW','zeroProc'])
 for(const relation of ['top','child','grandchild','owned'])for(const visibility of ['hidden','visible','iconic'])for(const disabled of [0,1]){
  const tag=[kind,relation,visibility,disabled].join('/');
  const root=a.create(a.ansi,0,true),parent=a.create(a.unicode,root,true),sibling=a.create(a.ansi,0,true);
  const wide=kind.endsWith('W'),native=/builtin|subclass/.test(kind);
  const cls=native?{name:a.str('BUTTON',wide),wide}:wide?a.unicode:a.ansi;
  const par=relation==='child'||relation==='owned'?root:relation==='grandchild'?parent:0;
  const h=a.create(cls,par,false,73,0x80,relation==='owned');
  if(kind.startsWith('subclass'))a.api('SetWindowLongA',h,-4,a.proc);
  if(kind==='zeroProc')a.api('SetWindowLongA',h,-4,0);
  if(visibility==='visible')a.api('ShowWindow',h,4);if(visibility==='iconic')a.api('ShowWindow',h,7);
  if(disabled)a.api('EnableWindow',h,0);
  const child=a.create(a.unicode,h,true,81),grand=a.create(a.ansi,child,true,82);
  const popup=a.create(a.unicode,h,false,83,0x80,true),ownedChild=a.create(a.ansi,popup,true,84);
  const nestedPopup=a.create(a.ansi,popup,true,85,0x80,true);
  const targets=[h,child,grand,popup,ownedChild,nestedPopup];
  const generations=targets.map(x=>String(a.e.wnd_lookup_generation(x)));
  for(const x of targets){a.api('SetWindowLongA',x,-21,0x12340000+x);assert(a.api('SetTimer',x,71,10,0));a.api('PostMessageA',x,0x8060,7,9);a.renderer.inputQueue.push({hwnd:x,type:'destroy-batch-queued'});}
  a.api('SetWindowLongA',sibling,-21,0x22abcdef);a.api('SetTimer',sibling,72,10,0);a.api('PostMessageA',sibling,0x8060,11,13);
  const input={hwnd:sibling,type:'destroy-batch-survivor'};a.renderer.inputQueue.push(input);
  const siblingGeneration=String(a.e.wnd_lookup_generation(sibling));
  reset(a);a.wr(a.config+80,child);a.wr(a.config+84,grand);publish();
  check(tag+' public destruction BOOL',a.api('DestroyWindow',h),1);publish();
  const log=journal(a),msg=log.filter(r=>r[1]===2||r[1]===0x82),custom=!kind.startsWith('builtin')&&kind!=='zeroProc';
  for(const x of targets){alive(a,x,0,tag+' destroyed '+x);check(tag+' old HWND timer retired',a.api('KillTimer',x,71),0);
   if(observer)check(tag+' publication removed',observer.api('IsWindow',x),0);a.live.delete(x);}
  check(tag+' no old generation survives',targets.map(x=>String(a.e.wnd_lookup_generation(x))),targets.map(()=> '0'));
  check(tag+' actual old generations allocated',generations.every(x=>x!=='0'),true);
  for(const x of custom?targets:targets.slice(1)){
   const rows=msg.filter(r=>r[0]===x);check(tag+' destruction notifications '+x,rows.map(r=>r[1]),[2,0x82]);
   check(tag+' callback userdata '+x,rows.map(r=>r[5]),[0x12340000+x,0x12340000+x]);
   check(tag+' callback creator '+x,rows.map(r=>r[6]),[a.e.get_current_thread_id(),a.e.get_current_thread_id()]);
   check(tag+' callback own HWND live '+x,rows.map(r=>r[10]),[1,1]);
   check(tag+' actual executing callback TID '+x,rows.map(r=>r[11]),[a.e.get_current_thread_id(),a.e.get_current_thread_id()]);
   const expectedParent=new Map([[h,par],[child,h],[grand,child],[popup,h],[ownedChild,popup],[nestedPopup,popup]]).get(x);
   const expectedOwner=x===popup?h:x===nestedPopup?popup:x===h&&relation==='owned'?root:0;
   check(tag+' callback parent/owner '+x,rows.map(r=>[r[4],r[9]]),[[expectedParent,expectedOwner],[expectedParent,expectedOwner]]);
  }
  if(custom){const rows=msg.filter(r=>r[0]===h);check(tag+' WM_DESTROY children still live',rows.find(r=>r[1]===2)?.slice(7,9),[1,1]);
   check(tag+' WM_NCDESTROY children gone',rows.find(r=>r[1]===0x82)?.slice(7,9),[0,0]);
   for(const x of [child,grand])check(tag+' parent destruction brackets child '+x,
    msg.findIndex(r=>r[0]===h&&r[1]===2)<msg.findIndex(r=>r[0]===x&&r[1]===2)&&msg.findIndex(r=>r[0]===x&&r[1]===0x82)<msg.findIndex(r=>r[0]===h&&r[1]===0x82),true);
  }
  alive(a,sibling,1,tag+' unrelated sibling');check(tag+' sibling generation',String(a.e.wnd_lookup_generation(sibling)),siblingGeneration);
  check(tag+' sibling userdata',a.api('GetWindowLongA',sibling,-21),0x22abcdef);check(tag+' sibling timer',a.api('KillTimer',sibling,72),1);
  check(tag+' no dead input',a.renderer.inputQueue.some(ev=>targets.includes(ev.hwnd)),false);check(tag+' live input retained',a.renderer.inputQueue.includes(input),true);
  const out=a.alloc(28);check(tag+' retained sibling post',a.api('PeekMessageA',out,0,0x8060,0x8060,1),1);
  check(tag+' post identity',[a.rd(out),a.rd(out+4),a.rd(out+8),a.rd(out+12)],[sibling,0x8060,11,13]);
  for(const x of [sibling,parent,root])if(a.e.wnd_lookup_live(x))a.destroy(x);
  // Baseline can leave owned guest records after removing their publication.
  for(const x of [...targets].reverse())if(a.e.wnd_lookup_generation(x)!==0n)a.e.wnd_destroy_tree(x);
 }
}

function callbacks(a,publish=()=>{},observer=null){
 for(const wide of [false,true])for(const relation of ['top','child','owned'])for(const message of [2,0x82])for(const action of ['self','parent','sibling'])for(const reuse of [false,true]){
  const tag=['callback',wide,relation,message,action,reuse].join('/'),root=a.create(a.ansi,0,true),parent=a.create(a.unicode,root,true);
  const cls=wide?a.unicode:a.ansi,h=a.create(cls,relation==='top'?0:root,true,73,0x80,relation==='owned');
  const child=a.create(a.unicode,h,true),sibling=a.create(a.ansi,0,true);
  const trigger=action==='parent'?child:h,target=action==='self'?h:action==='parent'?h:sibling;
  const next=target+1;const args=[0x80,a.ansi.name,a.str('replacement'),0x90000000,33,44,80,60,0,73,a.image,0];
  const old=String(a.e.wnd_lookup_generation(target)),replacementInput={hwnd:target,type:'new-generation-input'};
  a.setCreateHook(created=>{if(created===target&&String(a.e.wnd_lookup_generation(target))!==old)a.renderer.inputQueue.push(replacementInput);});
  a.e.set_hwnd_base(target);reset(a);
  configure(a,reuse?2:1,trigger,message,target,args);publish();
  check(tag+' outer BOOL',a.api('DestroyWindow',h),1);publish();
  check(tag+' action actually reached guest callback',a.rd(a.config),0);check(tag+' nested destruction BOOL',a.rd(a.obs+4),1);
  if(reuse){const replacement=a.rd(a.obs+8);check(tag+' actual numeric reuse',replacement,target);
   alive(a,target,1,tag+' replacement');check(tag+' replacement input retained',a.renderer.inputQueue.includes(replacementInput),true);check(tag+' generation advanced',String(a.e.wnd_lookup_generation(target))!==old,true);
   check(tag+' replacement own userdata',a.api('GetWindowLongA',target,-21),0x5a17cafe);
   check(tag+' replacement timer',a.api('KillTimer',target,91),1);
   const out=a.alloc(28);check(tag+' replacement retained post',a.api('PeekMessageA',out,target,0x8061,0x8061,1),1);
   check(tag+' replacement post args',[a.rd(out),a.rd(out+8)],[target,0x1234]);
   if(observer)check(tag+' replacement published',observer.api('IsWindow',target),1);
  }else alive(a,target,0,tag+' nested target dead');
  a.setCreateHook(null);a.wr(a.config,0);for(const x of [child,sibling,h,parent,root])if(a.e.wnd_lookup_live(x))a.destroy(x);else a.live.delete(x);
  a.e.set_hwnd_base(Math.max(next,root,parent,h,child,sibling)+100);publish();
 }
}
function admission(a){
 const root=a.create(),child=a.create(a.unicode,root,true);const dead=a.create();a.destroy(dead);
 for(const h of [0,a.api('GetDesktopWindow'),dead,0xffffffff,0x7bad1234]){
  reset(a);check('rejected HWND '+h,a.api('DestroyWindow',h),0);check('no rejection notifications',journal(a).filter(r=>r[1]===2||r[1]===0x82),[]);alive(a,root,1,'rejection preserves root');alive(a,child,1,'rejection preserves child');
 }
 const retired=a.create();a.host.destroy_window(retired);reset(a);check('retired row rejected',a.api('DestroyWindow',retired),0);check('retired no callbacks',journal(a),[]);a.e.wnd_destroy_tree(retired);a.live.delete(retired);a.destroy(root);a.live.delete(child);
}
function notifications(a){
 for(const wide of [false,true])for(const ex of [0,4]){
  const root=a.create(wide?a.unicode:a.ansi,0,true),h=a.create(a.ansi,root,true,0x83a7,ex);
  reset(a);check('child notification BOOL',a.api('DestroyWindow',h),1);
  check('documented parent destroy notification '+wide+'/'+ex,journal(a).filter(r=>r[0]===root&&r[1]===0x210).map(r=>[r[2],r[3]]),ex?[]:[[(0x83a7<<16|2)>>>0,h]]);
  a.live.delete(h);a.destroy(root);
 }
 // The original child's ID and HWND reach both parent and top-level ancestor.
 for(const wide of [false,true])for(const ex of [0,4]){
  const root=a.create(a.ansi,0,true),parent=a.create(a.unicode,root,true),h=a.create(wide?a.unicode:a.ansi,parent,true,0xb731,ex);
  reset(a);check('grandchild notification BOOL',a.api('DestroyWindow',h),1);
  const rows=journal(a).filter(r=>r[1]===0x210);
  for(const target of [root,parent])check('documented ancestor notification '+target+'/'+ex,rows.filter(r=>r[0]===target).map(r=>[r[2],r[3]]),ex?[]:[[(0xb731<<16|2)>>>0,h]]);
  a.live.delete(h);a.destroy(parent);a.destroy(root);
 }
 // Public source replacement from a real parent-notification callback.
 for(const wide of [false,true]){
  const root=a.create(wide?a.unicode:a.ansi,0,true),h=a.create(a.ansi,root,true,73,0),old=String(a.e.wnd_lookup_generation(h));
  a.e.set_hwnd_base(h);reset(a);configure(a,2,root,0x210,h,[0x80,a.ansi.name,a.str('notification replacement'),0x90000000,33,44,80,60,0,73,a.image,0]);
  check('parent callback outer BOOL',a.api('DestroyWindow',h),1);check('parent callback actually reached',a.rd(a.config),0);check('parent callback numeric reuse',a.rd(a.obs+8),h);
  alive(a,h,1,'parent notification replacement');check('parent notification generation',String(a.e.wnd_lookup_generation(h))!==old,true);
  check('parent notification timer',a.api('KillTimer',h,91),1);check('parent notification userdata',a.api('GetWindowLongA',h,-21),0x5a17cafe);
  a.wr(a.config,0);if(a.e.wnd_lookup_live(h))a.destroy(h);a.destroy(root);a.e.set_hwnd_base(h+100);
 }
}
function mainLifetime(a){
 for(const focusOwned of [false,true]){
 const root=a.create(a.ansi,0,true),popup=a.create(a.unicode,root,true,73,0x80,true),nested=a.create(a.ansi,popup,true,73,0x80,true),successor=a.create(a.unicode,0,true);
 a.api('SetFocus',focusOwned?nested:root);a.api('SetActiveWindow',root);a.api('SetCapture',popup);reset(a);
 check('main owned tree BOOL',a.api('DestroyWindow',root),1);
 for(const h of [root,popup,nested]){alive(a,h,0,'main owned descendant');a.live.delete(h);}
 check('main owned tree surviving main',a.e.get_main_hwnd(),successor);check('main owned tree focus continuation',a.api('GetFocus'),successor);check('main owned tree capture released',a.api('GetCapture'),0);a.destroy(successor);
 for(const h of [nested,popup])if(a.e.wnd_lookup_generation(h)!==0n){a.e.wnd_destroy_tree(h);a.host.destroy_window(h);a.live.delete(h);}
 }
 for(const msg of [2,0x82]){
  const owner=a.create(a.unicode,0,true),source=a.create(a.ansi,owner,true,73,0x80,true);
  a.api('SetActiveWindow',source);const old=String(a.e.wnd_lookup_generation(owner));a.e.set_hwnd_base(owner);reset(a);
  configure(a,2,source,msg,owner,[0x80,a.ansi.name,a.str('new owner generation'),0x90000000,33,44,80,60,0,73,a.image,0]);a.trace.length=0;
  check('owner replacement outer BOOL',a.api('DestroyWindow',source),1);check('owner replacement nested action reached',a.rd(a.config),0);check('owner replacement numeric reuse',a.rd(a.obs+8),owner);
  alive(a,owner,1,'owner replacement remains live');check('owner replacement new lifetime',String(a.e.wnd_lookup_generation(owner))!==old,true);
  check('outer cannot activate later owner generation',a.trace.filter(r=>r[0]==='activate_window'&&r[1]===owner).length,0);
  a.wr(a.config,0);if(a.e.wnd_lookup_live(source))a.destroy(source);else a.live.delete(source);if(a.e.wnd_lookup_live(owner))a.destroy(owner);a.e.set_hwnd_base(source+100);
 }
}
async function main(module){
 const mode=process.env.DESTROY_MODE||'all';
 if(mode==='all'||mode==='local'||mode==='threads'){
  const a=await actor(module,null,null,1);try{
   if(mode!=='threads'){matrix(a);callbacks(a);notifications(a);admission(a);mainLifetime(a);}
   if(mode!=='local')for(let ordinal=2;ordinal<=16;ordinal++){
    const b=await actor(module,null,a.renderer,ordinal,a);try{
     const root=b.create(b.unicode,0,true),child=b.create(b.ansi,root,true),owned=b.create(b.unicode,root,true,73,0x80,true);
     const owner=b.e.get_current_thread_id();check('real guest TID '+ordinal,owner,ordinal);
     for(const x of [root,child,owned]){check('published creator before reject',a.api('GetWindowThreadProcessId',x,0),owner);const g=String(b.e.wnd_lookup_generation(x));
      check('reject another real creator',a.api('DestroyWindow',x),0);alive(b,x,1,'foreign-thread tree retained');check('foreign-thread generation retained',String(b.e.wnd_lookup_generation(x)),g);}
     check('real owning TID admitted',b.api('DestroyWindow',root),1);
     for(const x of [root,child,owned])alive(b,x,0,'owner tree teardown');
     // Keep a failing baseline's surviving owned row available for ordinary
     // cleanup, after every public assertion has observed the defect.
     for(const x of [owned,child,root])if(b.e.wnd_lookup_live(x))b.destroy(x);else b.live.delete(x);
    }finally{b.cleanup();}
   }
  }catch(error){console.error('BODY FAILURE',error.stack);throw error;}finally{a.cleanup();}
 }
 if(mode==='all'||mode==='desktop')for(const shared of [false,true]){let d,peer,a,b;try{
  if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
  a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);const publish=()=>{d?.publish();peer?.publish();};
  matrix(a,publish,b);callbacks(a,publish,b);
  const h=b.create(b.unicode,0,true);publish();const before=b.state();check('known foreign no destroy authority',a.api('DestroyWindow',h),0);check('known foreign owner unchanged',b.state(),before);alive(b,h,1,'known foreign owner');if(b.e.wnd_lookup_live(h))b.destroy(h);else {b.e.wnd_destroy_tree(h);b.live.delete(h);}publish();check('foreign publication retired',a.api('IsWindow',h),0);
 }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'DestroyWindow supported whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

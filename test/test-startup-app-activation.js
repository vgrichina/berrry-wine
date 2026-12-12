'use strict';

// Win98 startup application activation: actual PE thunks and x86 callbacks.
// The public WM_ACTIVATEAPP contract includes hidden/disabled top-level HWNDs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const WS_DISABLED = 1 << 27; // public GWL_STYLE flag, not a memory address
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

// A real guest WNDPROC observes entry state, nests a public ShowWindow,
// or destroys itself during WM_SHOWWINDOW.
function procedure(entries, obs, config, cdecl=false) {
  const b=[], labels=new Map(), fix=[];
  const emit=(...v)=>b.push(...v), label=n=>labels.set(n,b.length);
  const branch=(op,n)=>{emit(...op);fix.push([b.length,n]);emit(0,0,0,0);};
  const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
  emit(0x55,0x89,0xe5);
  // Bounded notification journal in allocated guest storage.
  emit(0x8b,0x0d,...u32(obs+32),0x81,0xf9,...u32(400));branch([0x0f,0x83],'logged');
  emit(0xc1,0xe1,4);
  for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
  emit(0xff,0x05,...u32(obs+32));label('logged');
  emit(0x83,0x7d,12,28);branch([0x0f,0x85],'ordinary');
  emit(0xa1,...u32(config),0x83,0xf8,7);branch([0x0f,0x82],'ordinary');
  emit(0x83,0x3d,...u32(config+8),0);branch([0x0f,0x84],'selectedRecipient');emit(0x8b,0x55,8,0x3b,0x15,...u32(config+8));branch([0x0f,0x85],'ordinary');label('selectedRecipient');
  emit(0xc7,0x05,...u32(config),...u32(0));
  emit(0x83,0xf8,10);branch([0x0f,0x85],'notTrap');emit(0x0f,0x0b);label('notTrap');
  emit(0x83,0xf8,9);branch([0x0f,0x85],'notSleep');emit(0x6a,0);call('Sleep');branch([0xe9],'done');label('notSleep');
  emit(0x83,0xf8,7);branch([0x0f,0x85],'makeOnly');emit(0xff,0x35,...u32(config+4));call('DestroyWindow');label('makeOnly');
  for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(config+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(config+80));branch([0xe9],'done');
  label('ordinary');
  label('done');emit(0xb8,...u32(1),0x5d,...(cdecl?[0xc3]:[0xc2,16,0]));
  for(const [at,n]of fix)b.splice(at,4,...u32(labels.get(n)-at-4));
  return b;
}

let passed=0, failed=0;
function check(label, actual, expected, index) {
  const ok=actual===expected;
  if(ok)passed++;else {failed++;console.error('FAIL '+label+' index='+index+': '+(String(actual).length>160?hash(String(actual)):actual)+' expected '+(String(expected).length>160?hash(String(expected)):expected));}
}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);
        return name==='get_window_info'&&Number(process.env.SHOW_PUBLICATION_NEGATIVE)===args[1]?0:value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  if(!owner&&ordinal>1)e.init_thread(ordinal-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert.equal(e.get_current_thread_id(),ordinal,'actual fixture TID');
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
  let yields=0;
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
    try {for(let n=0;n<128&&e.get_eip();n++){e.run(2048);if(e.get_last_run_halt()===3){assert.equal(e.get_yield_reason(),0,'fixture Sleep(0) is a ready cooperative yield');assert.equal(e.get_sleep_timeout(),0,'ready zero-duration sleeper');yields++;e.clear_yield();}}
      assert.equal(e.get_eip(),0,'finite guest continuation');assert.equal(e.get_yield_reason(),0);
    }catch(error){poisoned=true;throw error;}
    assert.equal(e.get_esp(),stack+4,'real PUSH/CALL stdcall cleanup and continuation');
    assert.equal(rd(continued),count+1,'one continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.deepEqual(read(caller,256),image,'complete guest call code');
    const argumentsFrame=words([returned,...args]);
    // Bytes below entry ESP are callee scratch; resumable ShowWindow
    // callbacks may reuse its already-consumed argument frame.
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement'].some(n=>entries[n]===entry))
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
    'SendMessageA','GetWindowThreadProcessId',
    'GetWindowPlacement','SetWindowPlacement','ShowWindow','GetActiveWindow','SetActiveWindow','IsWindow','GetDesktopWindow','IsIconic','IsZoomed','IsWindowVisible','GetWindowRect','GetClientRect','GetWindow','GetTopWindow','SetWindowPos','EnableWindow','GetFocus','GetForegroundWindow',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','VirtualFree','Sleep','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual|Sleep)/.test(name)?call(rd(iat('GetModuleHandleA')),str('kernel32.dll')):user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(8192),config=alloc(128);put(obs,Buffer.alloc(8192));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Show3656'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Show batch'),titleW=str('Show batch',true);
  function create(cls=ansi,parent=0,visible=false,id=73,exstyle=0x80,owned=false) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),exstyle,cls.name,cls.wide?titleW:title,
      parent&&!owned?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000),31,47,80,60,parent,id,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    const tid=api('GetWindowThreadProcessId',h,0);assert(tid>=1&&tid<=16);
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,get yields(){return yields;},setRetireHook:fn=>{retireHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,proc,image,user,entries,read,put,wr,rd,alloc,str,live,code,obs,config};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};


const journal=a=>Array.from({length:a.rd(a.obs+32)},(_,i)=>Array.from({length:4},(_,j)=>a.rd(a.obs+64+i*16+4*j)));
const reset=a=>{a.wr(a.obs+32,0);a.wr(a.config,0);};
function callbackCreate(a,mode,victim=0){a.wr(a.config,mode);a.wr(a.config+4,victim);[0,a.ansi.name,a.str('notification-created'),0x80000000,13,17,40,30,0,90,a.image,0].forEach((v,i)=>a.wr(a.config+16+4*i,v));}
async function scenario(module,tid,mode=0){
 let a=await actor(module,null,null,tid);
 try{
  const hidden=a.create(a.ansi,0,false,70,0),disabled=a.create(a.ansi,0,false,71,0),owned=a.create(a.ansi,hidden,false,72,0,true),child=a.create(a.ansi,hidden,false,73,0),message=a.create(a.ansi,-3,false,74,0),shown=a.create(a.ansi,0,false,75,0);
  a.api('EnableWindow',disabled,0);reset(a);
  if(mode===7||mode===8)callbackCreate(a,mode,hidden);else if(mode===9||mode===10){a.wr(a.config,mode);a.wr(a.config+8,hidden);}else if(mode===11)a.api('SetWindowLongA',hidden,-4,a.code(procedure(a.entries,a.obs,a.config,true)));
  const y=a.yields;
  if(mode===10){let trapped=false;try{a.api('ShowWindow',shown,1);}catch(error){trapped=error instanceof WebAssembly.RuntimeError;}check('real callback chain trap must propagate',trapped,true,tid);check('trap stops later notification delivery',journal(a).filter(e=>e[1]===28).length,2,tid);return;}
  check('prior invisible ShowWindow result',a.api('ShowWindow',shown,1),0,tid);
  const events=journal(a),activation=events.filter(e=>e[1]===28);
  for(const h of [shown,hidden,disabled,owned])check('one TRUE application activation for existing top-level '+h,activation.filter(e=>e[0]===h&&e[2]===1).length,mode===7&&(h===hidden||h===owned)?0:1,tid);
  for(const h of [child,message])check('no application activation for child/message HWND '+h,activation.filter(e=>e[0]===h).length,0,tid);
  check('all application activation before target window activation',events.findIndex(e=>e[0]===shown&&e[1]===6)>events.map(e=>e[1]).lastIndexOf(28),true,tid);
  check('active remains shown target',a.api('GetActiveWindow'),shown,tid);
  check('hidden recipient stays invisible',a.api('IsWindowVisible',hidden),0,tid);
  check('disabled recipient remains disabled',!!(a.api('GetWindowLongA',disabled,-16)&WS_DISABLED),true,tid);
  if(mode===7||mode===8){const created=a.rd(a.config+80);assert(created);a.live.add(created);check('entry snapshot excludes callback-created top-level',activation.filter(e=>e[0]===created).length,0,tid);if(mode===7){check('actual destroyed recipient invalid',a.api('IsWindow',hidden),0,tid);check('owner destruction also retires owned recipient',a.api('IsWindow',owned),0,tid);}}
  if(mode===9)check('actual Sleep(0) yield resumed once',a.yields-y,1,tid);
  reset(a);check('reassert shown result',a.api('ShowWindow',shown,5),1,tid);check('no duplicate application activation',journal(a).filter(e=>e[1]===28).length,0,tid);
 }finally{a.cleanup();a=null;global.gc?.();}
}
(async()=>{const module=await WebAssembly.compile(fs.readFileSync(process.env.STARTUP_ACTIVATION_WASM||require('node:path').join(__dirname,'../build/wine-assembly.wasm')));for(let tid=1;tid<=16;tid++)await scenario(module,tid);for(const mode of [7,8,9,10,11])await scenario(module,1,mode);console.log(JSON.stringify({passed,failed,tids:[1,16],sameChecks:true}));if(failed)process.exitCode=1;})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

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

// Every action is a public guest call. The retirement hook below only steers
// the numeric allocator; it cannot supply a generation or a callback result.
function procedure(entries, obs, config) {
  const b=[], labels=new Map(), fix=[];
  const emit=(...v)=>b.push(...v), label=n=>labels.set(n,b.length);
  const branch=(op,n)=>{emit(...op);fix.push([b.length,n]);emit(0,0,0,0);};
  const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
  emit(0x55,0x89,0xe5);
  emit(0x83,0x7d,12,0x46);branch([0x0f,0x84],'changing');
  emit(0x83,0x7d,12,0x47);branch([0x0f,0x85],'ordinary');
  emit(0xff,0x05,...u32(obs+132),0xba,...u32(obs+64));branch([0xe9],'record');
  label('changing');emit(0xff,0x05,...u32(obs+128),0xba,...u32(obs));
  label('record');emit(0x8b,0x45,20);
  for(let i=0;i<28;i+=4)emit(0x8b,0x48,i,0x89,0x4a,i);
  // Query the live public rectangle while still in the notification.
  emit(0x52,0x83,0xc2,32,0x52,0xff,0x75,8);call('GetWindowRect');
  emit(0x6a,0xf0,0xff,0x75,8);call('GetWindowLongA');emit(0x5a,0x89,0x42,48);
  emit(0x8b,0x45,12,0x3b,0x05,...u32(config+4));branch([0x0f,0x85],'done');
  emit(0xa1,...u32(config),0xc7,0x05,...u32(config),...u32(0));
  emit(0x83,0xf8,1);branch([0x0f,0x84],'destroy');
  emit(0x83,0xf8,2);branch([0x0f,0x84],'reuse');
  emit(0x83,0xf8,3);branch([0x0f,0x84],'nested');
  emit(0x83,0xf8,4);branch([0x0f,0x85],'done');
  emit(0x8b,0x45,20);
  for(let i=4;i<28;i+=4)emit(0x8b,0x15,...u32(config+80+i),0x89,0x50,i);
  branch([0xe9],'done');
  label('destroy');emit(0xff,0x75,8);call('DestroyWindow');branch([0xe9],'done');
  label('reuse');emit(0xff,0x75,8);call('DestroyWindow');
  for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(config+16+i*4));
  call('CreateWindowExA');emit(0xa3,...u32(obs+136));
  // Drain only the newly created guest window's preexisting NC work. Any
  // later NC message must come from the retired outer transaction.
  for(let i=0;i<2;i++){
    emit(0x6a,1,0x68,...u32(0x85),0x68,...u32(0x85),0xff,0x35,...u32(obs+136),0x68,...u32(obs+320));call('PeekMessageA');
  }
  branch([0xe9],'done');
  label('nested');
  for(let i=6;i>=0;i--)emit(0xff,0x35,...u32(config+80+i*4));
  call('SetWindowPos');emit(0xa3,...u32(obs+140));
  emit(0x8b,0x45,20);
  for(let i=0;i<28;i+=4)emit(0x8b,0x50,i,0x89,0x15,...u32(obs+224+i));
  label('done');emit(0x31,0xc0,0x5d,0xc2,16,0);
  label('ordinary');emit(0xb8,...u32(1),0x5d,0xc2,16,0);
  for(const [at,n]of fix)b.splice(at,4,...u32(labels.get(n)-at-4));
  return b;
}
let passed=0,failed=0;
function check(label,actual,expected){
  if(JSON.stringify(actual)===JSON.stringify(expected))passed++;
  else{failed++;console.error('FAIL '+label+': '+JSON.stringify(actual)+' expected '+JSON.stringify(expected));}
}

async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);
        return name==='get_window_info'&&Number(process.env.POSITION_PUBLICATION_NEGATIVE)===args[1]?0:value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(36840+ordinal));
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','SetWindowPos'].some(n=>entries[n]===entry))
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
    'SendMessageA','PeekMessageA','GetWindowThreadProcessId',
    'GetWindowPlacement','SetWindowPlacement','ShowWindow','GetActiveWindow','SetActiveWindow','IsWindow','GetDesktopWindow','IsIconic','IsZoomed','IsWindowVisible','GetWindowRect','GetClientRect','GetWindow','GetTopWindow','SetWindowPos','EnableWindow','GetFocus','GetForegroundWindow',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','VirtualFree','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?call(rd(iat('GetModuleHandleA')),str('kernel32.dll')):user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(8192),config=alloc(128);put(obs,Buffer.alloc(8192));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Position3684'+ordinal+tag,wide),wc=alloc(40);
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
  return {...f,setRetireHook:fn=>{retireHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
const longs=b=>Array.from({length:b.length/4},(_,i)=>b.readInt32LE(i*4));
function rect(a,h){const p=a.alloc(16);a.put(p,Buffer.alloc(16,0xa5));check('GetWindowRect succeeds',a.api('GetWindowRect',h,p),1);return longs(a.read(p,16));}
function placement(a,h){const p=a.alloc(44);a.put(p,words([44,0,0,0,0,0,0,0,0,0,0]));check('placement succeeds',a.api('GetWindowPlacement',h,p),1);return longs(a.read(p,44));}
function reset(a){a.put(a.obs,Buffer.alloc(8192));a.put(a.config,Buffer.alloc(128));}
function order(a,parent){const out=[];let h=a.api('GetTopWindow',parent);while(h){assert(!out.includes(h),'acyclic public order');out.push(h);assert(out.length<100);h=a.api('GetWindow',h,2);}return out;}
function coherence(a,parent,tag){const expected=Object.values(a.renderer.windows).filter(w=>parent?w.isChild&&w.parentHwnd===parent:!w.isChild).sort((a,b)=>b.zOrder-a.zOrder).map(w=>w.hwnd);check('public/renderer order '+tag,order(a,parent),expected);}

async function matrix(a,b,publish,label){
  const root=a.create(a.ansi,0,true),anchor=a.create(a.unicode,0,true);
  const classes=[a.ansi,a.unicode,{name:a.str('STATIC'),wide:false},a.ansi,a.unicode,a.ansi];
  for(let kind=0;kind<classes.length;kind++)for(const initial of ['hidden','normal','iconic','maximized','disabled']){
    const parent=kind===3?root:kind===4?anchor:0;
    const h=a.create(classes[kind],parent,initial!=='hidden',73,0x80,kind===4);
    if(kind===5)a.api('SetWindowLongA',h,-4,0);
    if(initial==='iconic')a.api('ShowWindow',h,7);
    if(initial==='maximized')a.api('ShowWindow',h,3);
    if(initial==='disabled')a.api('EnableWindow',h,0);
    const data=(0x61360000+h)>>>0;a.api('SetWindowLongA',h,-21,data);
    const sibling=a.create(a.ansi,kind===3?root:0,true);
    for(let bits=0;bits<128;bits++){
      if((bits&48)===48)continue; // simultaneous SHOW/HIDE has no asserted precedence
      a.api('ShowWindow',h,{hidden:0,normal:8,iconic:7,maximized:3,disabled:8}[initial]);
      // Establish order through public positioning after ShowWindow setup;
      // creation/show ordering is not this transaction's order oracle.
      a.api('SetWindowPos',h,(bits&1)?0:1,0,0,0,0,0x13);
      a.api('SetActiveWindow',anchor);
      const flags=(bits&15)|((bits&16)?0x40:0)|((bits&32)?0x80:0)|((bits&64)?0x20:0);
      // bit 3 selects NOACTIVATE; NOREDRAW is independently interleaved.
      const actualFlags=(flags&~8)|((bits&8)?0x10:0)|((bits%3===0)?8:0);
      // Top-level persistent topmost bands/owner groups are not implemented
      // completely. Their separate audit below makes no full-band oracle.
      const handles=kind===3?[0,1,-1,-2,h,sibling]:[0,1,h,sibling];
      const insertion=handles[bits%handles.length];
      const before=rect(a,h),style=a.api('GetWindowLongA',h,-16),active=a.api('GetActiveWindow'),renderVisible=!!a.renderer.windows[h].visible;
      const priorOrder=order(a,kind===3?root:0),ico=a.api('IsIconic',h);
      reset(a);publish();
      const x=-19+bits,y=27-bits,w=51+(bits%5),height=39+(bits%7);
      check(label+' SetWindowPos result',a.api('SetWindowPos',h,insertion,x,y,w,height,actualFlags),1);
      const got=rect(a,h),want=[(actualFlags&2)?before[0]:x,(actualFlags&2)?before[1]:y];
      if(kind===3&&!(actualFlags&2)){const r=rect(a,root);want[0]+=r[0];want[1]+=r[1];}
      want.push(want[0]+((actualFlags&1)?before[2]-before[0]:w),want[1]+((actualFlags&1)?before[3]-before[1]:height));
      check('geometry '+kind+'/'+initial+'/'+bits,got,want);
      const visible=(actualFlags&0x80)?0:(actualFlags&0x40)?1:!!(style&0x10000000);
      check('local visibility',!!(a.api('GetWindowLongA',h,-16)&0x10000000),!!visible);
      check('complete current style',a.api('GetWindowLongA',h,-16),((style&~0x10000000)|(visible?0x10000000:0))>>>0);
      check('renderer visibility',a.renderer.windows[h].visible,(actualFlags&0x80)?false:(actualFlags&0x40)?true:renderVisible);
      check('iconic state preserved',a.api('IsIconic',h),ico);
      check('local owner data preserved',a.api('GetWindowLongA',h,-21),data);
      if(actualFlags&0x10)check('NOACTIVATE queue preserved',a.api('GetActiveWindow'),active);
      if(actualFlags&4)check('NOZORDER preserved',order(a,kind===3?root:0),priorOrder);
      coherence(a,kind===3?root:0,kind+'/'+initial+'/'+bits);
      if(kind!==2&&kind!==5){
        check('one changing',a.rd(a.obs+128),1);check('one changed',a.rd(a.obs+132),1);
        check('changing sees prior rectangle',longs(a.read(a.obs+32,16)),before);
        check('changing sees prior owner style',a.rd(a.obs+48),style);
        check('changed sees committed rectangle',longs(a.read(a.obs+96,16)),got);
        check('changed sees current owner style',a.rd(a.obs+112),a.api('GetWindowLongA',h,-16));
        check('WINDOWPOS inputs',longs(a.read(a.obs,28)),[h,insertion,x,y,w,height,actualFlags]);
        check('WINDOWPOS committed proposal',longs(a.read(a.obs+64,24)),[h,insertion,x,y,w,height]);
      }
      publish();
      if(b){check('no foreign alias',b.e.wnd_lookup_live(h),0);check('owner placement',placement(b,h),placement(a,h));check('owner visibility',b.api('IsWindowVisible',h),a.api('IsWindowVisible',h));check('published owner data',b.api('GetWindowLongA',h,-21),data);check('published owner style',b.api('GetWindowLongA',h,-16),a.api('GetWindowLongA',h,-16));}
    }
    a.destroy(sibling);a.destroy(h);
  }
  for(const insertion of [-1,-2]){
    const h=a.create(a.unicode,0,true),before=rect(a,h),active=a.api('GetActiveWindow');
    check('recognized top-level special insertion',a.api('SetWindowPos',h,insertion,0,0,0,0,0x13),1);
    check('special insertion preserves geometry',rect(a,h),before);
    check('special insertion NOACTIVATE',a.api('GetActiveWindow'),active);
    check('special insertion retains target',a.api('IsWindow',h),1);
    a.destroy(h);publish();
  }
  // Invalid, desktop, retired, and known foreign setters retain local policy.
  const dead=a.create();a.destroy(dead);
  for(const h of [0,0x6fff1234,a.api('GetDesktopWindow'),dead,...(b?[b.create(b.unicode,0,true)]:[])]){
    publish();const owner=b?.live.has(h)?placement(b,h):null;
    for(const flags of [0,0x17,0x40,0x80,0x37])check('nonlocal/invalid refusal',a.api('SetWindowPos',h,0,13,17,61,43,flags),0);
    check('no accidental local row',a.e.wnd_lookup_live(h),0);
    if(owner){publish();check('foreign owner preserved',placement(b,h),owner);b.destroy(h);}
  }
  a.destroy(anchor);a.destroy(root);
}

function lifetime(a){
  for(const cls of [a.ansi,a.unicode])for(const child of [false,true])for(const flags of [0x10,0x17,0x50,0x90,0x37])for(const phase of [0x46,0x47]){
    const parent=child?a.create(a.ansi,0,true):0,h=a.create(cls,parent,true),old=a.e.wnd_lookup_generation(h);
    reset(a);a.wr(a.config+4,phase);a.wr(a.config,2);
    const args=[0x80,a.ansi.name,a.str('replacement'),(child?0x40000000:0x80000000)|(phase===0x47?0x10000000:0),31,47,80,60,parent,73,a.image,0];
    args.forEach((v,i)=>a.wr(a.config+16+i*4,v));
    a.setRetireHook(dead=>{if(dead===h)a.e.set_hwnd_base(h);});
    const result=a.api('SetWindowPos',h,1,111,113,117,119,flags);
    check('callback actually recreates HWND',a.rd(a.obs+136),h);
    check('new generation',a.e.wnd_lookup_generation(h)!==old,true);
    if(phase===0x46)check('changing old transaction refuses replacement',result,0);
    else check('changed completed original transaction',result,1);
    const origin=parent?rect(a,parent).slice(0,2):[0,0];
    check('replacement geometry untouched',rect(a,h),[31+origin[0],47+origin[1],111+origin[0],107+origin[1]]);
    check('replacement visibility untouched',a.api('IsWindowVisible',h),phase===0x47?1:0);
    check('replacement receives no stale changed',a.rd(a.obs+132),phase===0x46?0:1);
    check('replacement receives no stale NC paint',a.api('PeekMessageA',a.obs+320,h,0x85,0x85,1),0);
    a.setRetireHook(null);a.wr(a.config,0);a.destroy(h);if(parent)a.destroy(parent);
  }
  const retired=a.create(a.ansi,0,true);a.host.destroy_window(retired);
  for(const flags of [0x10,0x17,0x50,0x90,0x37]){
    reset(a);
    check('retired row admission',a.api('SetWindowPos',retired,0,113,117,119,121,flags),0);
    check('retired no resurrection',!!a.renderer.windows[retired],false);
    check('retired receives no changing',a.rd(a.obs+128),0);
    check('retired receives no changed',a.rd(a.obs+132),0);
  }
  a.e.wnd_destroy_tree(retired);a.live.delete(retired);
  // Force the supported child NOTOPMOST projection to cross another rank;
  // merely repeating it on an already top child would miss disagreement.
  const parent=a.create(a.ansi,0,true),child=a.create(a.ansi,parent,true),other=a.create(a.unicode,parent,true);
  a.api('SetWindowPos',child,1,0,0,0,0,0x13);
  a.api('SetWindowPos',child,-2,0,0,0,0,0x13);
  coherence(a,parent,'child NOTOPMOST after BOTTOM');
  a.destroy(other);a.destroy(child);a.destroy(parent);
  // Mutable proposal, immutable NOACTIVATE, nested invocation storage and
  // ordinary destruction exercise the same complete transaction.
  for(const mode of [1,3,4]){
    const h=a.create(a.ansi,0,true),sibling=a.create(a.unicode,0,true);reset(a);
    a.wr(a.config,mode);a.wr(a.config+4,0x46);
    const proposal=[mode===3?sibling:h,1,151,157,61,43,0x24];
    proposal.forEach((v,i)=>a.wr(a.config+80+i*4,v));
    const original=[h,0,101,103,71,53,0x10];
    check('callback action result',a.api('SetWindowPos',...original),mode===1?0:1);
    if(mode===1){check('destroyed stays absent',a.api('IsWindow',h),0);a.live.delete(h);}
    if(mode===3){check('nested result',a.rd(a.obs+140),1);check('outer proposal remains invocation owned',longs(a.read(a.obs+224,28)),original);check('outer geometry',rect(a,h),[101,103,172,156]);}
    if(mode===4){check('mutated geometry',rect(a,h),[151,157,212,200]);check('immutable NOACTIVATE',a.rd(a.obs+88)&0x10,0x10);}
    a.wr(a.config,0);if(a.e.wnd_lookup_live(h))a.destroy(h);a.destroy(sibling);
  }
}

async function main(module){
  if(process.env.POSITION_BATCH_LOCAL==='1'){const a=await actor(module,null,null,1);try{await matrix(a,null,()=>{},'local');lifetime(a);await threadControl(module,a);}finally{a.cleanup();}return;}
  for(const shared of [false,true]){
    let d,peer,a,b;
    try{
      if(!shared){d=new ProcessDesktop({endpoint:null,observeDirectory:null});peer=new ProcessDesktop({endpoint:d.endpoint,observeDirectory:null});}
      a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
      assert.notEqual(a.memory,b.memory);assert.notEqual(a.e.get_process_id(),b.e.get_process_id());
      const publish=()=>{d?.publish();peer?.publish();};
      await matrix(a,b,publish,shared?'shared':'desktop');lifetime(a);await threadControl(module,a);
    }finally{b?.cleanup();a?.cleanup();await peer?.close();await d?.close();}
  }
}
async function threadControl(module,a){
  const b=await actor(module,null,a.renderer,2,a);
  try{
    check('actual shared process memory',b.memory===a.memory,true);
    check('initialized thread 2',b.e.get_current_thread_id(),2);
    const h=a.create(a.ansi,0,true),before=rect(a,h);
    check('same-process thread position',b.api('SetWindowPos',h,0,61,67,71,73,0x14),1);
    check('thread committed geometry',rect(a,h),[61,67,132,140]);
    check('thread remains actual creator',a.api('GetWindowThreadProcessId',h,0),1);
    check('different prior geometry',JSON.stringify(before)!==JSON.stringify(rect(a,h)),true);a.destroy(h);
  }finally{b.cleanup();}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'SetWindowPos whole API batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

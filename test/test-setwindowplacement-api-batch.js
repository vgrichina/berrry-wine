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

// A real guest WNDPROC observes entry visibility, can overwrite the caller's
// placement, nest a second placement, or destroy itself during WM_SHOWWINDOW.
function procedure(entries, obs, config) {
  const b=[], labels=new Map(), fix=[];
  const emit=(...v)=>b.push(...v), label=n=>labels.set(n,b.length);
  const branch=(op,n)=>{emit(...op);fix.push([b.length,n]);emit(0,0,0,0);};
  const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
  emit(0x55,0x89,0xe5,0x83,0x7d,12,0x18);branch([0x0f,0x85],'done');
  emit(0xff,0x05,...u32(obs));
  emit(0x8b,0x45,16,0xa3,...u32(obs+4));
  emit(0x6a,0xf0,0xff,0x75,8);call('GetWindowLongA');emit(0xa3,...u32(obs+8));
  emit(0xff,0x75,8);call('IsIconic');emit(0xa3,...u32(obs+12));
  emit(0xff,0x75,8);call('IsZoomed');emit(0xa3,...u32(obs+16));
  emit(0x83,0x3d,...u32(config),0);branch([0x0f,0x84],'done');
  emit(0xa1,...u32(config),0xc7,0x05,...u32(config),...u32(0));
  emit(0x83,0xf8,1);branch([0x0f,0x85],'nested');
  emit(0xff,0x75,8);call('DestroyWindow');branch([0xe9],'done');
  label('nested');emit(0x8b,0x15,...u32(config+4),0xc7,0x42,8,...u32(3));
  emit(0xff,0x35,...u32(config+8),0xff,0x75,8);call('SetWindowPlacement');
  emit(0xa3,...u32(obs+20));
  label('done');emit(0xb8,...u32(1),0x5d,0xc2,16,0);
  for(const [at,n]of fix)b.splice(at,4,...u32(labels.get(n)-at-4));
  return b;
}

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
        return name==='get_window_info'&&Number(process.env.PLACEMENT_PUBLICATION_NEGATIVE)===args[1]?0:value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length));e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(desktop?.processId??(36320+ordinal));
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
    'GetWindowPlacement','SetWindowPlacement','ShowWindow','IsIconic','IsZoomed','IsWindowVisible','GetWindowRect','GetClientRect',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','VirtualFree','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?call(rd(iat('GetModuleHandleA')),str('kernel32.dll')):user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(64),config=alloc(16);put(obs,Buffer.alloc(64));put(config,Buffer.alloc(16));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Placement3644'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Setter'),titleW=str('Setter',true);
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
  return {...f,renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
const rectangle=[53,67,211,173];
function placement(show,flags=0,points=[0,0,-1,-1],rect=rectangle,length=44) {
  return words([length,flags,show,...points,...rect]);
}
function query(a,h) {
  const p=a.alloc(44);a.put(p,placement(0));
  assert.equal(a.api('GetWindowPlacement',h,p),1,'live public query');
  return a.read(p,44);
}
function shown(a,h,visible,min,max,label) {
  check(label+' public visibility',a.api('IsWindowVisible',h),visible);
  check(label+' public iconic',a.api('IsIconic',h),min);
  check(label+' public zoomed',a.api('IsZoomed',h),max);
  check(label+' USER visible style',!!(a.api('GetWindowLongA',h,-16)&0x10000000),!!visible);
  const surface=a.renderer.windows[h];assert(surface,'real renderer window');
  // The renderer does not draw top-level icons; USER WS_VISIBLE remains set.
  check(label+' renderer visibility',!!surface.visible,!!visible&&(!min||surface.isChild));
  const q=query(a,h);
  check(label+' all getter fields',q.subarray(0,28).toString('hex'),words([44,min&&max?2:0,min?2:max?3:1,0,0,-1,-1]).toString('hex'));
}
async function matrix(a,b,publish,label) {
  const root=a.create(a.ansi,0,true), sibling=a.create(a.ansi,0,true);
  const heap=a.api('HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=a.api('HeapAlloc',heap,8,128);assert(shared>=0x80000000&&shared<0x81000000);
  const direct=a.alloc(128),unrelated=a.alloc(128);a.put(unrelated,Buffer.alloc(128,0x71));
  const page=0x30000000,spacer=0x28000000;
  for(const p of [page,spacer,page+4096])assert.equal(a.e.test_virtual_map_commit(p,4096)>>>0,p);
  const backing=[page,spacer,page+4096].map(p=>a.e.guest_to_wasm(p)>>>0);
  assert.notEqual(backing[2],backing[0]+4096,'real nonaffine structure');
  const buffers=[{label:'linear',p:direct+19,base:direct},{label:'shared',p:shared+17,base:shared},
    ...Array.from({length:43},(_,i)=>({label:'split'+(i+1),p:page+4096-i-1,split:true}))];
  const transports=buffers;
  function invoke(h,fields,out=transports[0],expected=1,tag='') {
    if(out.split)backing.forEach((p,i)=>new Uint8Array(a.memory.buffer,p,4096).fill(0x61+i));
    else a.put(out.base,Buffer.alloc(128,0x6a));
    a.put(out.p,fields);
    const before=out.split?backing.map(p=>Buffer.from(a.memory.buffer,p,4096)): [a.read(out.base,128)];
    // Buffer.from(ArrayBuffer,...) is a view; retain independent snapshots.
    const snapshots=before.map(v=>Buffer.from(v)),other=a.read(unrelated,128);
    check(label+tag+' setter '+out.label,a.api('SetWindowPlacement',h,out.p),expected);
    const after=out.split?backing.map(p=>Buffer.from(a.memory.buffer,p,4096)):[a.read(out.base,128)];
    check('const entire input/backing/canaries',after.every((v,i)=>v.equals(snapshots[i])),true);
    check('unrelated allocated bytes',a.read(unrelated,128).equals(other),true);
    return out.p;
  }
  try {
    // Target classes share one show/geometry/structure matrix. All complete
    // 44-byte structures are allocated; no malformed pointers are used.
    for(const kind of ['topA','topW','child','owned','builtin','zero']) {
      const cls=kind==='topW'?a.unicode:kind==='builtin'?{name:a.str('STATIC'),wide:false}:a.ansi;
      const h=a.create(cls,['child','owned'].includes(kind)?root:0,true,73,0x80,kind==='owned');
      if(kind==='zero')assert.equal(a.api('SetWindowLongA',h,-4,0),a.proc);
      const ownerTid=a.api('GetWindowThreadProcessId',h,0);assert(ownerTid>=1&&ownerTid<=16);
      for(const show of [0,1,2,3,4,5,6,7,8,9,10,11]) {
        a.api('ShowWindow',h,1);a.put(a.obs,Buffer.alloc(64));
        const prior=a.api('GetWindowLongA',h,-16),siblingBefore=query(a,sibling);
        const flags=show===2?0:show%5;
        // Distinct point values with SETMINPOSITION clear are supplied while
        // normal/hidden; preserved point-policy gaps are documented separately.
        const points=[0,0,-1,-1];
        invoke(h,placement(show,flags,points),transports[show%transports.length],1,kind+' cmd='+show);
        const min=[2,6,7,11].includes(show)?1:0,max=show===3?1:0,visible=show===0?0:1;
        shown(a,h,visible,min,max,kind+' cmd='+show);
        if(![2,3,6,7,11].includes(show))
          check('normal rectangle all four coordinates',query(a,h).subarray(28).equals(words(rectangle)),true);
        if(show===0&&kind!=='builtin'&&kind!=='zero') {
          check('actual WM_SHOWWINDOW once',a.rd(a.obs),1);
          check('hide callback wParam',a.rd(a.obs+4),0);
          check('callback sees previous USER visibility',a.rd(a.obs+8),prior);
        }
        check('sibling complete placement retained',query(a,sibling).equals(siblingBefore),true);
        publish();
        if(b) {
          check('foreign observer full owner placement',query(b,h).equals(query(a,h)),true);
          check('no caller-local alias',b.e.wnd_lookup_live(h),0);
        }
      }
      // Reassert hide from every established show state, then show again.
      for(const initial of [0,1,2,3]) {
        a.api('ShowWindow',h,initial);
        const previous=[a.api('IsWindowVisible',h),a.api('IsIconic',h),a.api('IsZoomed',h)];
        a.put(a.obs,Buffer.alloc(64));invoke(h,placement(0));
        check('hide every initial state',a.api('IsWindowVisible',h),0);
        if(previous[0]&&kind!=='builtin'&&kind!=='zero') {
          check('hide callback sees previous iconic',a.rd(a.obs+12),previous[1]);
          check('hide callback sees previous zoomed',a.rd(a.obs+16),previous[2]);
        }
        check('hide retains previous iconic state',a.api('IsIconic',h),previous[1]);
        check('hide retains previous zoomed state',a.api('IsZoomed',h),previous[2]);
        invoke(h,placement(1));shown(a,h,1,0,0,kind+' show after hide');
      }
      for(const out of transports) {
        for(const length of [0,28,43,45]) {
          const before=a.state(),other=b?.state();
          invoke(h,placement(6,3,[13,17,23,29],rectangle,length),out,0,' bad length');
          check('bad length no USER/renderer effects',a.state(),before);
          if(b)check('bad length no other process effects',b.state(),other);
        }
        // All normal coordinates and point DWORDs are read across the complete
        // transport matrix. Point fields retain the preexisting output policy.
        invoke(h,placement(1,0,[13,17,-1,-1]),out);
        check('normal rectangle transport',query(a,h).subarray(28).equals(words(rectangle)),true);
      }
      // Existing foreign setter policy rejects, without scalar transport or
      // borrowing another process's WNDPROC. This is not a Windows parity claim.
      publish();
      if(b)for(const show of [0,1,2,3,6,7,9,11]) {
        const p=b.alloc(44);b.put(p,placement(show,3,[31,37,41,43]));
        b.api('SetWindowPlacement',h,p); // seed existing failure LastError
        const owner=a.state(),caller=b.state(),input=b.read(p,44);
        check('foreign inherited refusal',b.api('SetWindowPlacement',h,p),0);
        check('foreign owner USER memory unchanged',a.state(),owner);
        check('foreign caller memory unchanged',b.state(),caller);
        check('foreign const structure',b.read(p,44).equals(input),true);
        check('foreign no alias',b.e.wnd_lookup_live(h),0);
      }
      a.destroy(h);publish();
      const p=a.alloc(44);a.put(p,placement(6));a.api('SetWindowPlacement',h,p);
      const before=a.state();check('retired refusal',a.api('SetWindowPlacement',h,p),0);
      check('retired stable',a.state(),before);
      const generation=a.e.wnd_lookup_generation(h);a.e.set_hwnd_base(h);
      const reused=a.create(a.ansi,0,true);assert.equal(reused,h);assert.notEqual(a.e.wnd_lookup_generation(h),generation);
      invoke(reused,placement(0));check('new numeric lifetime hides',a.api('IsWindowVisible',reused),0);a.destroy(reused);
    }
    for(const target of [0,0xdead,0x10000]) {
      const p=a.alloc(44);a.put(p,placement(6));a.api('SetWindowPlacement',target,p);
      const before=a.state();check('NULL/unknown/desktop inherited refusal',a.api('SetWindowPlacement',target,p),0);
      check('nonlocal target stable',a.state(),before);
    }
    // Real nested WM_SHOWWINDOW, invocation-owned input and destruction.
    let h=a.create(a.ansi,0,true),outer=a.alloc(44),inner=a.alloc(44);
    a.put(outer,placement(0));a.put(inner,placement(1,0,[0,0,-1,-1],[71,79,227,191]));
    a.wr(a.config,2);a.wr(a.config+4,outer);a.wr(a.config+8,inner);
    check('nested outer success',a.api('SetWindowPlacement',h,outer),1);
    check('nested public placement executed',a.rd(a.obs+20),1);
    check('outer snapshotted show despite callback overwrite',a.api('IsWindowVisible',h),0);
    check('callback did overwrite original',a.rd(outer+8),3);a.destroy(h);
    h=a.create(a.ansi,0,true);a.wr(a.config,1);a.put(outer,placement(0));
    check('destruction during show reports failure',a.api('SetWindowPlacement',h,outer),0);
    check('destruction remains retired',a.e.wnd_lookup_live(h),0);
    if(!a.e.wnd_lookup_live(h))a.live.delete(h);
  } finally {
    for(const p of [page,spacer,page+4096])assert.equal(a.api('VirtualFree',p,0,0x8000),1);
    assert.equal(a.api('HeapFree',heap,0,shared),1);assert.equal(a.api('HeapDestroy',heap),1);
  }
}
async function main(module) {
  if(process.env.PLACEMENT_BATCH_LOCAL==='1') {
    const a=await actor(module,null,null,1);
    try {await matrix(a,null,()=>{},'local');} finally {a.cleanup();}
    return;
  }
  for(const shared of [false,true]) {
    let d,peer,a,b;
    try {
      if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});assert.notEqual(d.processId,peer.processId);}
      a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
      assert.equal(a.renderer===b.renderer,shared);assert.notEqual(a.memory,b.memory);
      assert.notEqual(a.e.get_process_id(),b.e.get_process_id());
      await matrix(a,b,()=>{d?.publish();peer?.publish();},shared?'shared':'desktop');
    }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}
    if(d?.directory)assert(!fs.existsSync(d.directory),'desktop closed normally');
  }
}
(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));
  console.log(JSON.stringify({passed,failed,fields}));assert.equal(failed,0,'SetWindowPlacement whole API batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

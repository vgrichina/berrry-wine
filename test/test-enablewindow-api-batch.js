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

// Every callback has its own x86 frame. Actions are disarmed before reentry.
// Journal: HWND/message/wParam/lParam/own style/own enabled/creator TID.
function procedure(entries, obs, config) {
  const b=[],labels=new Map(),fix=[];
  const emit=(...v)=>b.push(...v),label=n=>labels.set(n,b.length);
  const branch=(op,n)=>{emit(...op);fix.push([b.length,n]);emit(0,0,0,0);};
  const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
  emit(0x55,0x89,0xe5);
  emit(0x8b,0x0d,...u32(obs),0x81,0xf9,...u32(400));branch([0x0f,0x83],'logged');
  emit(0xc1,0xe1,5);
  for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
  emit(0x51,0x6a,0xf0,0xff,0x75,8);call('GetWindowLongA');emit(0x59,0x89,0x81,...u32(obs+80));
  emit(0x51,0xff,0x75,8);call('IsWindowEnabled');emit(0x59,0x89,0x81,...u32(obs+84));
  emit(0x51,0x6a,0,0xff,0x75,8);call('GetWindowThreadProcessId');emit(0x59,0x89,0x81,...u32(obs+88));
  emit(0xff,0x05,...u32(obs));label('logged');
  emit(0x8b,0x45,12,0x3b,0x05,...u32(config+4));branch([0x0f,0x85],'done');
  emit(0xa1,...u32(config),0x85,0xc0);branch([0x0f,0x84],'done');
  emit(0xc7,0x05,...u32(config),...u32(0));
  emit(0x83,0xf8,1);branch([0x0f,0x85],'style');
  emit(0xff,0x35,...u32(config+12),0xff,0x35,...u32(config+8));call('EnableWindow');emit(0xa3,...u32(obs+4));branch([0xe9],'done');
  label('style');emit(0x83,0xf8,2);branch([0x0f,0x85],'destroy');
  emit(0xff,0x35,...u32(config+12),0x6a,0xf0,0xff,0x75,8);call('SetWindowLongA');branch([0xe9],'done');
  label('destroy');emit(0x50,0xff,0x75,8);call('DestroyWindow');emit(0xa3,...u32(obs+8),0x58);
  emit(0x83,0xf8,4);branch([0x0f,0x85],'done');
  for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(config+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+12));
  label('done');emit(0xb8,...u32(0x76543210),0x5d,0xc2,16,0);
  for(const [at,n]of fix)b.splice(at,4,...u32(labels.get(n)-at-4));
  return b;
}
let passed=0,failed=0;
function check(label,actual,expected) {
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
    'IsWindowVisible','EnableWindow','IsWindowEnabled']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Enable3716'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Enable batch'),titleW=str('Enable batch',true);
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
  return {...f,desktop,entries,setRetireHook:fn=>{retireHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};

const BOOLS=[0,1,2,0x100,0x10000,0x80000000,0xffffffff,0xfffffffe];
const DISABLED=1<<27;
const style=(a,h)=>a.api('GetWindowLongA',h,-16);
const journal=a=>Array.from({length:a.rd(a.obs)},(_,i)=>Array.from({length:7},(_,j)=>a.rd(a.obs+64+i*32+j*4)))
  .filter(r=>r[1]===0x1f||r[1]===10);
function reset(a){a.put(a.obs,Buffer.alloc(16384));a.put(a.config,Buffer.alloc(128));}
function configure(a,action,message,target=0,value=0){a.put(a.config,words([action,message,target,value]));}
function enabled(a,h,want,label){
  check(label+' query',a.api('IsWindowEnabled',h),want);
  check(label+' style',+(!!(style(a,h)&DISABLED)),1-want);
  check(label+' renderer USER authority',a.host.get_window_info(h,6),want);
}
function matrix(a,b,publish,label){
  const parent=a.create(a.ansi,0,true),sibling=a.create(a.unicode,0,true);
  const siblingBefore=style(a,sibling);
  for(const kind of ['customA','customW','childA','childW','ownedA','ownedW','builtinA','builtinW','zeroProc'])
    for(const visibility of ['hidden','visible','iconic'])for(const previous of [0,1])for(const value of BOOLS){
      const wide=kind.endsWith('W'),builtin=kind.startsWith('builtin');
      const cls=builtin?{name:a.str('BUTTON',wide),wide}:wide?a.unicode:a.ansi;
      const h=a.create(cls,kind.startsWith('child')||kind.startsWith('owned')?parent:0,false,73,0x80,kind.startsWith('owned'));
      if(kind==='zeroProc')a.api('SetWindowLongA',h,-4,0);
      if(visibility==='visible')a.api('ShowWindow',h,4);
      if(visibility==='iconic')a.api('ShowWindow',h,7);
      // Initial disabled state is established by its documented creation/style API.
      a.api('SetWindowLongA',h,-16,previous?(style(a,h)|DISABLED):(style(a,h)&~DISABLED));
      const before=style(a,h),iconic=a.api('IsIconic',h),visible=a.api('IsWindowVisible',h);
      reset(a);const tag=[label,kind,visibility,previous,value>>>0].join(' '),want=+!!value;
      check(tag+' previous disabled return',a.api('EnableWindow',h,value),previous);
      enabled(a,h,want,tag);
      check(tag+' unrelated style',style(a,h)&~DISABLED,before&~DISABLED);
      check(tag+' iconic',a.api('IsIconic',h),iconic);check(tag+' visibility',a.api('IsWindowVisible',h),visible);
      if(!builtin&&kind!=='zeroProc'){
        const rows=journal(a),expected=[];
        if(!want)expected.push([h,0x1f,0,0]);
        if(previous===want)expected.push([h,10,want,0]);
        check(tag+' notification arguments',rows.map(r=>r.slice(0,4)),expected);
        check(tag+' callback creator metadata',rows.every(r=>r[6]===a.e.get_current_thread_id()),true);
        for(const row of rows.filter(r=>r[1]===10)){
          check(tag+' state committed at WM_ENABLE',row[5],want);
          check(tag+' style committed at WM_ENABLE',+!!(row[4]&DISABLED),1-want);
        }
      }
      check(tag+' sibling untouched',style(a,sibling),siblingBefore);
      publish();
      if(b){check(tag+' observer enabled',b.api('IsWindowEnabled',h),want);
        check(tag+' observer no local alias',b.e.wnd_lookup_live(h),0);
        if(a.desktop){const row=b.desktop.lookup(h);
          check(tag+' published owner PID',row.processId,a.e.get_process_id());
          check(tag+' published owner state',row.enabled,!!want);
          check(tag+' published USER style',row.windowStyle,style(a,h));
          check(tag+' published generation',row.generation,String(a.e.wnd_lookup_generation(h)));}}
      a.destroy(h);publish();
    }
  const child=a.create(a.ansi,parent,true),owned=a.create(a.unicode,parent,true,73,0x80,true);
  for(const value of BOOLS){const cs=style(a,child),os=style(a,owned);reset(a);
    a.api('EnableWindow',parent,value);
    check('parent change preserves child own style',style(a,child),cs);
    check('parent change preserves owned own style',style(a,owned),os);
    check('no propagated child/owner notification',journal(a).every(r=>r[0]===parent),true);
    enabled(a,child,1,'child own flag under disabled parent');
  }
  a.destroy(child);a.destroy(owned);a.destroy(parent);a.destroy(sibling);publish();
}

function callbacks(a,publish=()=>{},observer=null){
  const parent=a.create(a.ansi,0,true),sibling=a.create(a.unicode,0,true);
  for(const kind of ['customA','customW','childA','childW','ownedA','ownedW','subclassBuiltinA','subclassBuiltinW'])
    for(const visibility of ['hidden','visible','iconic'])for(const previous of [0,1])for(const value of BOOLS)
    for(const action of ['inert','style','nestedSelf','nestedSibling','destroy','replace'])for(const message of [0x1f,10]){
      const want=+!!value,willRun=message===0x1f?!want:previous===want;
      const wide=kind.endsWith('W'),cls=kind.startsWith('subclass')?{name:a.str('BUTTON',wide),wide}:wide?a.unicode:a.ansi;
      const h=a.create(cls,kind.startsWith('child')||kind.startsWith('owned')?parent:0,false,73,0x80,kind.startsWith('owned'));
      if(kind.startsWith('subclass'))assert(a.api('SetWindowLong'+(wide?'W':'A'),h,-4,a.proc));
      if(visibility==='visible')a.api('ShowWindow',h,4);
      if(visibility==='iconic')a.api('ShowWindow',h,7);
      a.api('SetWindowLongA',h,-16,previous?style(a,h)|DISABLED:style(a,h)&~DISABLED);
      const before=style(a,h),gen=a.e.wnd_lookup_generation(h),next=a.e.get_hwnd_base(),tag='callback '+[kind,visibility,previous,value>>>0,action,message].join(' ');
      reset(a);
      if(action==='style')configure(a,2,message,h,before|0x00400000);
      if(action==='nestedSelf')configure(a,1,message,h,previous?1:0);
      if(action==='nestedSibling')configure(a,1,message,sibling,0);
      if(action==='destroy'||action==='replace')configure(a,action==='destroy'?3:4,message);
      if(action==='replace'){
        a.put(a.config+16,words([0,a.ansi.name,a.str('replacement'),0x80400000,7,9,21,23,0,0,a.image,0]));
        a.setRetireHook(target=>{if(target===h)a.e.set_hwnd_base(h);});
      }
      check(tag+' invocation previous return',a.api('EnableWindow',h,value),previous);
      a.setRetireHook(null);
      if(willRun&&(action==='destroy'||action==='replace')){
        check(tag+' actual guest destruction',a.rd(a.obs+8),1);
        if(action==='replace'){
          check(tag+' actual guest numeric reuse',a.rd(a.obs+12),h);
          check(tag+' generation advances',a.e.wnd_lookup_generation(h)!==gen,true);
          enabled(a,h,1,tag+' replacement has no outer authority');
          check(tag+' replacement own style',style(a,h),0x80400000);
          check(tag+' no enable delivered to replacement',journal(a).filter(r=>r[1]===10).length,message===10?1:0);
        }else check(tag+' no resurrection',a.api('IsWindow',h),0);
      }else{
        let final=want;
        if(willRun&&action==='style'&&message===10)final=1-previous;
        if(willRun&&action==='nestedSelf'&&message===10)final=previous?1:0;
        enabled(a,h,final,tag);
        if(willRun&&action==='style')check(tag+' callback unrelated style preserved',!!(style(a,h)&0x00400000),true);
        if(willRun&&action==='nestedSelf')check(tag+' nested previous return',a.rd(a.obs+4),message===10?1-want:previous);
        if(willRun&&action==='nestedSibling')enabled(a,sibling,0,tag+' sibling callback actually ran');
      }
      publish();if(observer&&a.e.wnd_lookup_live(h))check(tag+' published final owner flag',observer.api('IsWindowEnabled',h),a.api('IsWindowEnabled',h));
      a.wr(a.config,0);if(a.e.wnd_lookup_live(h))a.destroy(h);else a.live.delete(h);
      a.e.set_hwnd_base(next);a.api('EnableWindow',sibling,1);
    }
  a.destroy(sibling);a.destroy(parent);publish();
}

function admission(a){
  const dead=a.create();a.destroy(dead);const replacement=a.create();
  for(const h of [0,a.api('GetDesktopWindow'),dead,0x7bad1234,0xffffffff])for(const value of BOOLS){
    reset(a);const before=a.state();check('invalid existing admission '+h,a.api('EnableWindow',h,value),0);
    check('invalid state unchanged '+h,a.state(),before);check('invalid no callback',journal(a),[]);
  }
  a.destroy(replacement);
  const h=a.create();a.host.destroy_window(h);assert.equal(a.e.wnd_lookup_retired(h),1);
  for(const value of BOOLS){const before=a.state();check('retired admission',a.api('EnableWindow',h,value),0);check('retired state unchanged',a.state(),before);}
  a.e.wnd_destroy_tree(h);a.live.delete(h);
}

async function main(module){
  // Sequential scopes keep memory and weighted emulator slots bounded.
  const a=await actor(module,null,null,1);
  try{
    matrix(a,null,()=>{},'local');callbacks(a);admission(a);
    for(let ordinal=2;ordinal<=16;ordinal++){
    const b=await actor(module,null,a.renderer,ordinal,a);
    try{
      const h=b.create(b.unicode,0,true);check('real creator TID',a.api('GetWindowThreadProcessId',h,0),b.e.get_current_thread_id());
      for(const value of BOOLS){const prior=+!!(style(b,h)&DISABLED);
        check('same process other real TID old disabled',a.api('EnableWindow',h,value),prior);enabled(b,h,+!!value,'same process other TID');}
      b.destroy(h);
    }finally{b.cleanup();}
    }
  }finally{a.cleanup();}
  for(const shared of [false,true]){let d,peer,a,b;
    try{
      if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
      a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
      const publish=()=>{d?.publish();peer?.publish();};
      matrix(a,b,publish,shared?'shared renderer':'socket desktop');callbacks(a,publish,b);
      const h=b.create(b.unicode,0,true);publish();
      for(const value of BOOLS){const before=b.state();
        // Existing local-row setter support boundary, not a Windows permission oracle.
        check('known foreign setter current local-row boundary',a.api('EnableWindow',h,value),0);
        check('foreign setter owner unchanged',b.state(),before);
        enabled(b,h,1,'foreign owner remains enabled');}
      b.destroy(h);publish();check('removed foreign query',a.api('IsWindowEnabled',h),0);
    }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}
    if(d?.directory)assert(!fs.existsSync(d.directory));
  }
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'EnableWindow supported whole API batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

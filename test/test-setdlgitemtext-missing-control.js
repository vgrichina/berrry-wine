'use strict';

// Win98 guest dialog/control/message compatibility only. Whole canonical
// module, loader-resolved public imports, actual x86 CALL/RET and WNDPROCs.
// Every non-NULL input is allocated, terminated guest storage.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
function neImage(){
 const {b}=require('./helpers/ne-modal-destroy-image').modalImage();b.fill(0,0x200,0x1800);
 const c=[],refs=[],relocs=[],labels={};
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(0xffff);word(0);};
 const ptr=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
 const save=o=>{emit(0xa3);word(o);},esword=(o,v)=>emit(0x26,0xc7,0x06,o,0,v&255,v>>>8&255);
 const esbyte=(o,v)=>emit(0x26,0xc6,0x06,o,0,v);
 // Real GlobalAlloc template, STATIC ID 7, far USER.218 modal creation.
 push(0);push(0);push(64);api(15,2);save(0);
 emit(0x8e,0xc0,0x33,0xff,0xb9,32,0,0x33,0xc0,0xf3,0xab);
 esword(0,0x80);esword(2,0x80c8);esbyte(4,1);esword(9,100);esword(11,60);
 esword(16,8);esword(18,8);esword(20,64);esword(22,20);esword(24,7);esword(28,0x5000);esbyte(30,0x82);
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x30);
 emit(0x1e,0xff,0x36,0,0);push(0);ptr('dialog');api(218);save(2);
 emit(0x8b,0xc4);save(0x32);emit(0x89,0x1e,0x34,0,0x89,0x36,0x36,0,0x89,0x3e,0x38,0);
 emit(0xc7,0x06,0x7e,0,0x0d,0x60,0xeb,0xfe);
 labels.dialog=c.length;emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
 emit(0x81,0x7e,12,0x10,1,0x74,3,0xe9);const skip=c.length;word(0);
 emit(0x8b,0xc4);save(0x20);
 // Public USER.92, Pascal HWND/ID/selector:offset arguments; VOID result.
 for(const [id,off]of [[999,4],[7,6]]){emit(0xff,0x76,14);push(id);ptr('text');api(92);save(off);}
 emit(0x8b,0xc4);save(0x22);
 emit(0xff,0x76,14);push(7);emit(0x1e);push(0x100);push(32);api(93);save(8);
 emit(0xff,0x76,14);push(42);api(88);
 const end=c.length;const delta=end-skip-2;c[skip]=delta&255;c[skip+1]=delta>>>8;
 emit(0xb8,1,0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
 labels.text=c.length;emit(...Buffer.from('Native16\0'));
 for(const r of refs){assert.notEqual(labels[r.n],undefined);c[r.at]=labels[r.n]&255;c[r.at+1]=labels[r.n]>>>8;}
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);});return b;
}
async function win16(bytes){
 const {exports:e,memory,hostCtx}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
 const image=neImage();new Uint8Array(memory.buffer).set(image,e.get_staging());assert(e.load_ne(image.length));e.set_api_log(0);
 const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
 for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
 assert.equal(get(0x7e),0x600d,'finite actual NE dialog route');assert.equal(get(2),42);
 assert.equal(get(4),0,'existing Win16 VOID return');assert.equal(get(6),0);
 assert.equal(get(8),8);assert.equal(Buffer.from(Array.from({length:9},(_,i)=>e.guest_read8(data+0x100+i))).toString(),'Native16\0');
 assert.equal(get(0x20),get(0x22),'USER.92 Pascal stack');assert.equal(get(0x30),get(0x32),'modal far stack');
 assert.deepEqual([get(0x34),get(0x36),get(0x38)],[0x5a5a,0x6b6b,0x7c7c]);
 assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
 if(hostCtx.stopAudio)hostCtx.stopAudio();console.log('PASS actual NE USER.92 missing/valid text, USER.93 readback, Pascal frames and teardown');
}
async function run(){
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
 const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
 console.log('module SHA256='+hash(bytes));
 const cases=[],effects=[],allocations=[],images=[],live=[];let calls=0,onRetire,lastHeapDelta;
 const {exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes),
  beforeInstantiate:(_ctx,host)=>{for(const n of ['set_window_text','invalidate_rect','invalidate_frame']){
   const old=host[n];host[n]=(...a)=>{effects.push([n,...a]);return old(...a);};}}});
 renderer.windows=new Proxy(renderer.windows,{deleteProperty(target,key){if(onRetire)onRetire(Number(key));return Reflect.deleteProperty(target,key);}});
 const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
 const raw=(p,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
 const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
 const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
 const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
 const str=(s,w=false)=>input(Buffer.from(s+'\0',w?'utf16le':'latin1'));
 let stackSize=262144,stackBase=alloc(stackSize),stack=stackBase+stackSize-4096;
 const continued=alloc(4);
 function call(entry,...args){
  const b=[];for(const a of args.slice().reverse())b.push(0x68,...u32(a));
  b.push(0xba,...u32(entry),0xff,0xd2,0xc7,5,...u32(continued),1,0,0,0,0xc3);
  const pc=code(b);wr(continued,0);raw(stackBase,stackSize).fill(0xa5);wr(stack,0);
  const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
  for(const [r,v]of Object.entries(saved))e['set_'+r](v);
  e.set_esp(stack);e.set_eip(pc);e.clear_yield();
  const heapBefore=[e.heap_stat(0),e.heap_stat(1)];
  for(let i=0;i<256&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
  lastHeapDelta=[Number(e.heap_stat(0)-heapBefore[0]),Number(e.heap_stat(1)-heapBefore[1])];
  assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
  assert.equal(e.get_esp()>>>0,stack+4,'stdcall ESP');assert.equal(rd(continued),1,'guest continuation');
  for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
  assert.equal(e.get_sync_msg_depth(),0,'callback depth');
  assert(raw(stack+4,4092).every(b=>b===0xa5),'upper stack guard');
  assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack guard');calls++;return e.get_eax()>>>0;
 }
 const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
 for(const name of ['RegisterClassA','CreateWindowExA','CreateDialogIndirectParamA','GetDlgItem','GetDlgCtrlID',
  'SetDlgItemTextA','SetDlgItemTextW','GetDlgItemTextA','GetDlgItemTextW','SendMessageA',
  'GetWindowTextA','GetWindowTextW','GetWindowLongA','DestroyWindow','IsWindow','DefWindowProcA','UnregisterClassA']){
  entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
 }
 const api=(n,...a)=>call(entries[n],...a);
 const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
 const log=alloc(32);raw(log,32).fill(0);wr(log+16,1);
 // The custom procedure logs WM_SETTEXT and either forwards, refuses, or
 // accepts without default processing. Other messages use real DefWindowProc.
 const proc=code([0x83,0x7c,0x24,8,12,0x74,7,0xb8,...u32(entries.DefWindowProcA),0xff,0xe0,
  0xff,5,...u32(log),0x8b,0x44,0x24,4,0xa3,...u32(log+4),
  0x8b,0x44,0x24,12,0xa3,...u32(log+8),0x8b,0x44,0x24,16,0xa3,...u32(log+12),
  0x83,0x3d,...u32(log+16),1,0x75,7,0xb8,...u32(entries.DefWindowProcA),0xff,0xe0,
  0xa1,...u32(log+20),0xc2,16,0]);
 const klass=str('SetDlgTextPublicGuest'),wc=alloc(40);raw(wc,40).fill(0);wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
 const initial=str('Initial'),ansi=str('Fresh ANSI e\xe9'),wide=str('Fresh Wide e\xe9',true),dest=alloc(1024);
 const create=(cls,parent,id)=>{const h=api('CreateWindowExA',0,typeof cls==='string'?str(cls):cls,initial,parent?0x50000000:0x90000000,0,0,90,40,parent,id,0x400000,0);assert(h);live.push(h);assert.equal(api('IsWindow',h),1);if(parent)assert.equal(api('GetDlgItem',parent,id),h,'supported real ID lookup');return h;};
 function read(h,text,suffix='A'){
  raw(dest,1024).fill(0xa7);assert.equal(api('GetWindowText'+suffix,h,dest+16,400),text.length);
  const b=Buffer.from(text+'\0',suffix==='W'?'utf16le':'latin1');assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b);
  assert(raw(dest,16).every(b=>b===0xa7));assert(raw(dest+16+b.length,1008-b.length).every(b=>b===0xa7));
 }
 const title=h=>{const p=e.wnd_lookup_title(h);if(!p)return '';let n=0;while(new Uint8Array(memory.buffer)[p+n])n++;return Buffer.from(memory.buffer,p,n).toString('hex');};
 const state=()=>({regions:Object.fromEntries(['WND_RECORDS','TITLE_TABLE','NC_FLAGS','PAINT_FLAGS'].map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
  host:[...(hostCtx._windowText||new Map())],windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.title,w.style,w.visible]),log:Buffer.from(raw(log,32)).toString('hex')});
 function rejects(label,parent,id){for(const [s,p]of [['A',ansi],['W',wide],['A',0],['W',0]])check(label+' '+s+' text='+!!p,()=>{
  const before=state();effects.length=0;const r=api('SetDlgItemText'+s,parent,id,p),after=state();
  console.log('OBS '+JSON.stringify({label,parent,id,s,text:!!p,result:r,heap:lastHeapDelta,effects:effects.slice(),unchanged:JSON.stringify(before)===JSON.stringify(after)}));
  assert.equal(r,0);assert.deepEqual(effects,[]);assert.deepEqual(after,before);
  if(s==='W')assert.deepEqual(lastHeapDelta,[0,0],'missing target rejected before text staging');
 });}
 rejects('NULL before windows',0,0);
 // Genuine DLGTEMPLATE, public dialog creation and public child lookup.
 const template=Buffer.alloc(64);template.writeUInt32LE(0x90000000,0);template.writeUInt16LE(1,8);template.writeUInt16LE(100,14);template.writeUInt16LE(60,16);
 template.write('Dialog\0',22,'utf16le');template.writeUInt32LE(0x50000000,36);template.writeUInt16LE(40,48);template.writeUInt16LE(12,50);template.writeUInt16LE(100,52);template.writeUInt16LE(0xffff,54);template.writeUInt16LE(0x82,56);
 const dlgproc=code([0x31,0xc0,0xc2,16,0]);
 const dialog=api('CreateDialogIndirectParamA',0x400000,input(template),0,dlgproc,0);assert(dialog);live.push(dialog);
 const resource=api('GetDlgItem',dialog,100);assert(resource);live.push(resource);
 const parent2=create('STATIC',0,0),edit=create('EDIT',dialog,101),button=create('BUTTON',dialog,102),statik=create('STATIC',dialog,103),custom=create(klass,dialog,104),other=create('EDIT',parent2,101),idzero=create('STATIC',dialog,0),high=create('STATIC',dialog,0x8123);
 check('independent dialog/control creation and normal text readback',()=>{assert.equal(api('GetDlgItem',dialog,100),resource);assert.equal(api('GetDlgCtrlID',edit),101);read(edit,'Initial');read(custom,'Initial');assert.equal(api('SendMessageA',edit,12,0,ansi),1);read(edit,'Fresh ANSI e\xe9');assert.equal(api('SendMessageA',custom,12,0,ansi),1);read(custom,'Fresh ANSI e\xe9');});
 for(const [label,p,id]of [['missing ID',dialog,999],['unknown dialog',0x7bad1234,101],['NULL dialog with root ID zero',0,0],['wrong parent ID',parent2,104],['negative ID',dialog,-222]])rejects(label,p,id);
 for(const [name,h,id,p]of [['resource static',resource,100,dialog],['edit',edit,101,dialog],['button',button,102,dialog],['static',statik,103,dialog],['custom registered child',custom,104,dialog],['different parent same ID',other,101,parent2],['ID zero',idzero,0,dialog],['high ID',high,0x8123,dialog]]){
  for(const [suffix,ptr,text]of [['A',ansi,'Fresh ANSI e\xe9'],['W',wide,'Fresh Wide e\xe9']])check(name+' '+suffix+' repeat/owned/read/NULLclear',()=>{
   for(let repeat=0;repeat<2;repeat++){
    const source=Buffer.from(raw(ptr,Buffer.byteLength(text+'\0',suffix==='W'?'utf16le':'latin1')));
    assert.notEqual(api('SetDlgItemText'+suffix,p,id,ptr),0);assert.equal(api('GetDlgItem',p,id),h);assert.equal(api('GetDlgCtrlID',h),id);
    read(h,text);read(h,text,'W');assert.deepEqual(Buffer.from(raw(ptr,source.length)),source);
    raw(ptr,source.length-(suffix==='W'?2:1)).fill(0x58);read(h,text);raw(ptr,source.length).set(source);
    assert.notEqual(api('SetDlgItemText'+suffix,p,id,0),0);read(h,'');read(h,'','W');
   }
  });
 }
 // Independent ordinary SendMessage proves that a refusing/opaque custom
 // procedure owns its result and that only default forwarding changes title.
 for(const result of [0,1,0x12340000,0xffffffff])check('independent WM_SETTEXT custom reply '+result,()=>{
  wr(log+16,0);wr(log+20,result);const before=title(custom),n=rd(log);effects.length=0;
  assert.equal(api('SendMessageA',custom,12,0,ansi),result);assert.equal(rd(log),n+1);assert.equal(title(custom),before);assert.deepEqual(effects,[]);
 });
 for(const result of [0,1,0x12340000,0xffffffff])for(const [suffix,p]of [['A',ansi],['W',wide]])check('custom '+suffix+' reply/title '+result,()=>{
  wr(log+16,0);wr(log+20,result);const before=title(custom),n=rd(log);effects.length=0;
  const reply=api('SetDlgItemText'+suffix,dialog,104,p);console.log('custom BOOL '+JSON.stringify({result,reply}));
  if(result===0)assert.equal(reply,0);else assert.notEqual(reply,0);assert.equal(rd(log),n+1);
  assert.deepEqual([rd(log+4),rd(log+8)],[custom,0]);assert(rd(log+12));assert.equal(title(custom),before,'no eager caption before custom processing');assert.deepEqual(effects,[]);
 });wr(log+16,1);
 const dead=create('EDIT',dialog,105),generation=e.wnd_lookup_generation(dead);assert.equal(api('DestroyWindow',dead),1);rejects('deleted control ID',dialog,105);
 check('deletion and same ID replacement',()=>{const h=create('EDIT',dialog,105);assert.notEqual(h,dead);assert.equal(api('SetDlgItemTextA',dialog,105,ansi),1);read(h,'Fresh ANSI e\xe9');assert.equal(api('GetDlgItem',parent2,105),0);});
 check('real retired-control host reentry',()=>{
  const h=create(klass,dialog,106),nested=alloc(stackSize);let seen=0;
  onRetire=target=>{if(target!==h)return;onRetire=null;assert.equal(e.wnd_lookup_retired(h),1);assert(renderer.windows[h],'publication still exists');
   const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
   const saved=[stackBase,stack],old=rd(continued);stackBase=nested;stack=nested+stackSize-4096;
   try{rejects('retired control lingering publication',dialog,106);seen++;}
   finally{[stackBase,stack]=saved;wr(continued,old);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
  };try{assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);}finally{onRetire=null;}
 });
 check('numeric HWND reuse and repeated ID new lifetime',()=>{e.set_hwnd_base(dead);let h;try{h=create('STATIC',dialog,107);}finally{e.set_hwnd_base(0x30001);}assert.equal(h,dead);assert.notEqual(e.wnd_lookup_generation(h),generation);assert.equal(api('SetDlgItemTextW',dialog,107,wide),1);read(h,'Fresh Wide e\xe9');});
 const nativePath=process.env.WINE_TEST_RICHED20;
 if(nativePath){
  const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));e.set_esp(stack);
  const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
  const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
  const h=create('RichEdit20A',dialog,108);assert.equal(e.ctrl_get_class(h),0,'authentic native DLL route');
  const nativeProc=api('GetWindowLongA',h,-4);assert(nativeProc>=loaded.loadAddr&&nativeProc<loaded.loadAddr+0x100000,'WNDPROC resides in authentic DLL');
  check('independent authentic RichEdit WM_SETTEXT document',()=>{assert.equal(api('SendMessageA',h,12,0,ansi),1);raw(dest,1024).fill(0xa7);assert.equal(api('SendMessageA',h,13,400,dest),13);assert.deepEqual(Buffer.from(raw(dest,14)),Buffer.from('Fresh ANSI e\xe9\0','latin1'));});
  for(const [suffix,p,text]of [['A',ansi,'Fresh ANSI e\xe9'],['W',wide,'Fresh Wide e\xe9']])check('authentic native RichEdit '+suffix,()=>{assert.equal(api('SetDlgItemText'+suffix,dialog,108,p),1);raw(dest,1024).fill(0xa7);assert.equal(api('SendMessageA',h,13,400,dest),text.length);assert.deepEqual(Buffer.from(raw(dest,text.length+1)),Buffer.from(text+'\0','latin1'));assert.equal(api('SetDlgItemText'+suffix,dialog,108,0),1);assert.equal(api('SendMessageA',h,14,0,0),0);});
  assert.equal(api('DestroyWindow',h),1);
  const unloaded=loader.drainDllUnload({exports:e,memoryBuffer:memory.buffer,log:console.log,onLoadLibraryYield:ex=>ex.get_yield_reason()===5&&loader.serviceDllUnload({exports:ex,memoryBuffer:memory.buffer,log:console.log})},loaded.loadAddr);assert(!unloaded.terminal);assert.equal(e.get_dll_index(loaded.loadAddr),-1);
 }
 assert.equal(api('DestroyWindow',dialog),1);rejects('destroyed dialog',dialog,101);
 for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
 rejects('NULL after cleanup',0,0);
 check('cleanup and guest code preserved',()=>{assert.equal(Object.keys(renderer.windows).length,0);assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);assert.equal(api('UnregisterClassA',klass,0x400000),1);for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);});
 for(const h of hostCtx._windowText.keys())hostCtx.forgetWindowText(h);
 for(const p of allocations.reverse())e.guest_free(p);if(hostCtx.stopAudio)hostCtx.stopAudio();
 await win16(bytes);
 const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public SetDlgItemText');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};

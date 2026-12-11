'use strict';
// Public guest USER calls against the full canonical module. Valid allocated buffers only.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(){
 const names=['RegisterClassExA','RegisterClassExW','CreateWindowExA','CreateWindowExW','IsWindowUnicode',
 'SendMessageA','SendMessageW','CallWindowProcA','CallWindowProcW','GetWindowLongW','GetWindowTextA','GetWindowTextW',
 'GetDlgItemTextA','GetDlgItemTextW',
 'DefWindowProcA','DefWindowProcW','DestroyWindow','UnregisterClassA','UnregisterClassW'];
 const p=new MiniPe({imports:{'USER32.dll':names}});
 p.data('continued',4);
 for(const s of ['A','W']){
  p.data('class'+s,s==='A'?'ReaderGuestA':Buffer.from('ReaderGuestW\0','utf16le'));
  p.data('wc'+s,48);p.dataLabel('wc'+s,8,'proc'+s);
  const wc=p.blobs.find(b=>b.at===p.addr('wc'+s)-0x401000).bytes;
  wc.writeUInt32LE(48,0);wc.writeUInt32LE(0x400000,20);wc.writeUInt32LE(p.addr('class'+s),40);
  p.data(s+'doc',4096);p.data(s+'count',4);p.data(s+'pointer',4);p.data(s+'length',4);
 }
 p.label('entry');p.ret();
 for(const s of ['A','W']){
  const emit=(...b)=>p._b(...b),unit=s==='W'?2:1;
  p.label('proc'+s);p.cmpArg(8,12);p.jz(s+'set');p.cmpArg(8,13);p.jz(s+'get');p.cmpArg(8,14);p.jz(s+'len');p.jmpImport('DefWindowProc'+s);
  p.label(s+'len');p.loadEax(s+'length');p.ret(16);
  p.label(s+'set');p.incMem(s+'count');emit(0x8b,0x44,0x24,16);p.storeEax(s+'pointer');
  emit(0x56,0x57,0x53,0x89,0xc6,0xbf);p._d(p.addr(s+'doc'));emit(0x31,0xc0,0x85,0xf6);p.jz(s+'setend');
  p.label(s+'setloop');emit(0x0f,s==='W'?0xb7:0xb6,0x1e,0x85,0xdb);p.jz(s+'setend');
  if(unit===2)emit(0x66);emit(unit===2?0x89:0x88,0x1f,0x83,0xc6,unit,0x83,0xc7,unit,0x40);p.jmp(s+'setloop');
  p.label(s+'setend');p.storeEax(s+'length');if(unit===2)emit(0x66,0xc7,7,0,0);else emit(0xc6,7,0);
  emit(0x5b,0x5f,0x5e);p.movEax(0x13572468);p.ret(16);
  p.label(s+'get');emit(0x56,0x57,0x53,0xbe);p._d(p.addr(s+'doc'));
  emit(0x8b,0x7c,0x24,28,0x8b,0x4c,0x24,24,0x31,0xc0,0x85,0xc9);p.jz(s+'getdone');emit(0x49);
  p.label(s+'getloop');emit(0x85,0xc9);p.jz(s+'getend');emit(0x0f,s==='W'?0xb7:0xb6,0x1e,0x85,0xdb);p.jz(s+'getend');
  if(unit===2)emit(0x66);emit(unit===2?0x89:0x88,0x1f,0x83,0xc6,unit,0x83,0xc7,unit,0x40,0x49);p.jmp(s+'getloop');
  p.label(s+'getend');if(unit===2)emit(0x66,0xc7,7,0,0);else emit(0xc6,7,0);
  p.label(s+'getdone');emit(0x5b,0x5f,0x5e);p.ret(16);
 }
 return {p,bytes:p.build('entry')};
}
(async()=>{
  const moduleFile=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=moduleFile?fs.readFileSync(moduleFile):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));
  const cases=[],allocations=[],live=[];
  let stackBase,stack,stackSize=262144,calls=0;
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  const {p,bytes:pe}=fixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
  const addr=n=>typeof n==='string'?p.addr(n):n;
  const rd=n=>e.guest_read32(addr(n))>>>0,wr=(n,v)=>e.guest_write32(addr(n),v>>>0);
  const raw=(a,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(a)>>>0,n);
  const alloc=n=>{const a=e.guest_alloc(n)>>>0;assert(a);allocations.push(a);return a;};
  const input=b=>{const a=alloc(b.length);raw(a,b.length).set(b);return a;};
  const str=(s,wide=false)=>{const b=Buffer.from(s+'\0',wide?'utf16le':'latin1'),a=alloc(b.length+128);raw(a,b.length+128).fill(0);raw(a,b.length).set(b);return a;};
  stackBase=alloc(stackSize);stack=stackBase+stackSize-4096;
  function call(entry,...args) {
    const body=[];for(const v of args.slice().reverse())body.push(0x68,...u32(v));
    body.push(0xba,...u32(entry),0xff,0xd2,0xc7,5,...u32(addr('continued')),1,0,0,0,0xc3);
    const pc=input(body);
    raw(stackBase,stackSize).fill(0xa5);wr(stack,0);wr('continued',0);
    for(const [r,v]of Object.entries({ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab}))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(pc);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
    assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4,'exact stdcall ESP');assert.equal(rd('continued'),1,'guest continuation');
    assert.deepEqual(['ebx','ebp','esi','edi'].map(r=>e['get_'+r]()>>>0),
      [0x12345678,0x23456789,0x3456789a,0x456789ab],'nonvolatile registers');
    assert.equal(e.get_sync_msg_depth(),0);
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    assert(raw(stack+4,4092).every(b=>b===0xa5),'upper stack perimeter');
    calls++;return e.get_eax()>>>0;
  }
  const api=(n,...a)=>call(rd(p.iat.get(n)),...a);
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  for(const s of ['A','W'])assert(api('RegisterClassEx'+s,addr('wc'+s)));
  let id=700;
  const create=(cls,s,parent=0)=>{
    const childID=id++,h=api('CreateWindowEx'+s,0,cls,str('Cap',s==='W'),parent?0x40000000:0,0,0,90,40,parent,childID,0x400000,0);
    assert(h);live.push(h);assert.equal(api('IsWindowUnicode',h),+(s==='W'));return {h,id:childID};
  };
  const parent=create(addr('classA'),'A').h,dest=alloc(4096);

  function read(c,entry,q,value,max){
    raw(dest,4096).fill(0xa7);const out=dest+16,n=Math.max(0,Math.min(value.length,max-1));
    let result;
    if(entry==='SendMessage'||entry==='DefWindowProc')result=api(entry+q,c.h,13,max,out);
    else if(entry==='CallWindowProc')result=api(entry+q,api('GetWindowLongW',c.h,-4),c.h,13,max,out);
    else if(entry==='GetWindowText')result=api(entry+q,c.h,out,max);
    else result=api(entry+q,parent,c.id,out,max);
    assert.equal(result,n,'count');
    const bytes=max?Buffer.from(value.slice(0,n)+'\0',q==='W'?'utf16le':'latin1'):Buffer.alloc(0);
    assert.deepEqual(Buffer.from(raw(out,bytes.length)),bytes,'literal '+q+' output');
    assert(raw(dest,16).every(v=>v===0xa7),'prefix');
    assert(raw(out+bytes.length,4096-16-bytes.length).every(v=>v===0xa7),'suffix including unused capacity');
  }
  const text='Owned e\xe9 \xa3 document '+('long independent text; '.repeat(16));
  for(const cls of ['EDIT','STATIC','BUTTON','RichEdit20A'])for(const s of ['A','W']){
    const c=create(str(cls,s==='W'),s,parent),wide=s==='W'&&['EDIT','RichEdit20A'].includes(cls);
    for(const value of [text,'',null]){
      const source=value===null?0:str(value,s==='W');
      assert.equal(api('CallWindowProc'+s,api('GetWindowLongW',c.h,-4),c.h,12,0,source),1,'creation-matching setup');
      if(source)raw(source,(value.length+1)*(s==='W'?2:1)).fill(0x58);
      for(const entry of ['SendMessage','GetWindowText','GetDlgItemText'])for(const q of ['A','W'])for(const max of [0,1,2,7,1024])
        check(s+' '+cls+' '+entry+q+' '+(value===null?'NULL':value===''?'empty':'long-accent')+' max '+max,()=>read(c,entry,q,value||'',max));
      for(const max of [0,1,2,7,1024])check(s+' '+cls+' independent CallWindowProcW '+JSON.stringify(value?.slice(0,5))+' max '+max,()=>read(c,'CallWindowProc','W',value||'',max));
      for(const max of [0,1,7,1024])check(s+' '+cls+' independent CallWindowProc '+(wide?'W':'A')+' '+JSON.stringify(value?.slice(0,5))+' max '+max,()=>read(c,'CallWindowProc',wide?'W':'A',value||'',max));
    }
  }
  for(const s of ['A','W']){
    const c=create(addr('class'+s),s,parent),value='Custom e\xe9';
    assert.equal(api('SendMessage'+s,c.h,12,0,str(value,s==='W')),0x13572468);
    for(const entry of ['SendMessage','GetWindowText','GetDlgItemText'])for(const q of (entry==='SendMessage'&&s==='A'?['A']:['A','W']))for(const max of [0,1,2,7,1024])
      check(s+' custom '+entry+q+' max '+max,()=>read(c,entry,q,value,max));
    for(const max of [0,1,7,1024])check(s+' custom matching CallWindowProc max '+max,()=>read(c,'CallWindowProc',s,value,max));
  }

  for(const q of ['A','W']){
    const c=create(addr('class'+q),q,parent),value='Default caption e\xe9 \xa3';
    assert.equal(api('DefWindowProc'+q,c.h,12,0,str(value,q==='W')),1);
    for(const max of [0,1,2,7,1024])check(q+' independent default procedure max '+max,()=>read(c,'DefWindowProc',q,value,max));
  }
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath){
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));
    e.set_esp(stack);const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});
    loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const c=create(str('RichEdit20A'),'A',parent);assert.equal(e.ctrl_get_class(c.h),0,'authentic native DLL procedure');
    const proc=api('GetWindowLongW',c.h,-4),imageSize=dll.readUInt32LE(dll.readUInt32LE(0x3c)+80);
    assert(proc>=loaded.loadAddr&&proc<loaded.loadAddr+imageSize,'procedure belongs to native DLL');
    const value='Native owned text unlike Cap e\xe9 \xa3',source=str(value);
    assert.notEqual(api('SendMessageA',c.h,12,0,source),0);assert.equal(api('DefWindowProcA',c.h,12,0,str('Cap')),1);
    raw(source,value.length+1).fill(0x58);
    // Native A WM_GETTEXT's short buffer may be filled through capacity;
    // supported window/dialog wrappers enforce their terminating NUL. Keep
    // independent direct native controls on full capacity (no native-W claim).
    for(const entry of ['GetWindowText','GetDlgItemText'])for(const q of ['A','W'])for(const max of [0,1,2,7,1024])
      check('native A '+entry+q+' max '+max,()=>read(c,entry,q,value,max));
    for(const entry of ['SendMessage','CallWindowProc'])check('native A independent '+entry,()=>read(c,entry,'A',value,1024));
    assert.notEqual(api('SendMessageA',c.h,12,0,0),0);
    for(const entry of ['GetWindowText','GetDlgItemText'])for(const q of ['A','W'])check('native A '+entry+q+' cleared',()=>read(c,entry,q,'',1024));
    assert.equal(api('DestroyWindow',c.h),1);
    const unloaded=loader.drainDllUnload({exports:e,memoryBuffer:memory.buffer,log:console.log,
      onLoadLibraryYield:ex=>ex.get_yield_reason()===5&&loader.serviceDllUnload({exports:ex,memoryBuffer:memory.buffer,log:console.log})},loaded.loadAddr);
    assert(!unloaded.terminal);assert.equal(e.get_dll_index(loaded.loadAddr),-1);
  }else console.log('SKIP optional authentic native ANSI RichEdit: WINE_TEST_RICHED20');
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  for(const s of ['A','W'])assert(api('UnregisterClass'+s,addr('class'+s),0x400000));
  for(const a of allocations.reverse())e.guest_free(a);
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,calls,cases,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public stock-control text reads');
})().catch(error=>{console.error(error);process.exitCode=1;});

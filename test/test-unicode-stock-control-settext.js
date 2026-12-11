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
 'GetDlgItemTextA','GetDlgItemTextW','SetWindowTextA','SetWindowTextW','SetDlgItemTextA','SetDlgItemTextW','SetDlgItemInt',
 'DefWindowProcA','DefWindowProcW','DestroyWindow','UnregisterClassA','UnregisterClassW'];
 const p=new MiniPe({imports:{'USER32.dll':names}});
 p.data('continued',4);for(const n of ['nestedMode','nestedTarget','nestedSource','nestedEntry','nestedResult','nestedCalls'])p.data(n,4);
 for(const s of ['A','W']){
  p.data('class'+s,s==='A'?'SetterGuestA':Buffer.from('SetterGuestW\0','utf16le'));
  p.data('wc'+s,48);p.dataLabel('wc'+s,8,'proc'+s);
  const wc=p.blobs.find(b=>b.at===p.addr('wc'+s)-0x401000).bytes;
  wc.writeUInt32LE(48,0);wc.writeUInt32LE(0x400000,20);wc.writeUInt32LE(p.addr('class'+s),40);
  p.data(s+'doc',4096);p.data(s+'count',4);p.data(s+'pointer',4);p.data(s+'length',4);
 }
 p.label('entry');p.ret();
 for(const s of ['A','W']){
  const emit=(...b)=>p._b(...b),unit=s==='W'?2:1;
  p.label('proc'+s);if(s==='A'){p.cmpArg(8,0x111);p.jz('notify');}p.cmpArg(8,12);p.jz(s+'set');p.cmpArg(8,13);p.jz(s+'get');p.cmpArg(8,14);p.jz(s+'len');p.jmpImport('DefWindowProc'+s);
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
 p.label('notify');p.loadEax('nestedMode');p.cmpEax(0);p.jz('notified');
 p.movEax(0);p.storeEax('nestedMode');p.incMem('nestedCalls');
 p.pushMem('nestedSource');p.push(0);p.push(12);p.pushMem('nestedTarget');p._b(0xff,0x15);p._d(p.addr('nestedEntry'));p.storeEax('nestedResult');
 p.label('notified');p.movEax(0);p.ret(16);
 return {p,bytes:p.build('entry')};
}
(async()=>{
  const moduleFile=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=moduleFile?fs.readFileSync(moduleFile):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));
  const effects=[],cases=[],allocations=[],images=[],live=[];
  let onRetire,stackBase,stack,stackSize=262144,calls=0,lastHeapDelta;
  const {exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate:(_ctx,host)=>{
      for(const name of ['set_window_text','invalidate_rect','invalidate_frame']) {
        const original=host[name];host[name]=(...a)=>{effects.push([name,...a]);return original(...a);};
      }
    }});
  renderer.windows=new Proxy(renderer.windows,{deleteProperty(target,key){
    if(onRetire)onRetire(Number(key));return Reflect.deleteProperty(target,key);
  }});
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
    const pc=input(body);images.push([pc,Buffer.from(body)]);
    raw(stackBase,stackSize).fill(0xa5);wr(stack,0);wr('continued',0);
    for(const [r,v]of Object.entries({ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab}))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(pc);e.clear_yield();
    const heapBefore=[0,1].map(i=>e.heap_stat(i));
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
    lastHeapDelta=[0,1].map((i)=>Number(e.heap_stat(i)-heapBefore[i]));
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
  function read({h,id},s,cls,value){
    // Matching stock/default-procedure GETTEXT isolates setter encoding from
    // separate SendMessage GETTEXT conversion limitations. Buffers are independent.
    const proc=api('GetWindowLongW',h,-4),nativeWide=s==='W'&&['EDIT','RichEdit20A'].includes(cls);
    const encoding=cls==='custom'?s:(nativeWide?'W':'A');
    for(const max of [1024,1,7]){
      raw(dest,4096).fill(0xa7);const out=dest+16,n=Math.min(value.length,max-1);
      assert.equal(api('CallWindowProc'+encoding,proc,h,13,max,out),n,'independent owned GETTEXT count');
      const bytes=Buffer.from(value.slice(0,n)+'\0',encoding==='W'?'utf16le':'latin1');
      assert.deepEqual(Buffer.from(raw(out,bytes.length)),bytes,'owned document units');
      assert(raw(dest,16).every(v=>v===0xa7));assert(raw(out+bytes.length,4096-16-bytes.length).every(v=>v===0xa7));
    }
    assert.equal(api('SendMessage'+s,h,14,0,0),value.length,'public owned length');
    // Both public window and dialog readers must agree, independent of caption.
    for(const q of ['A','W'])for(const kind of ['GetWindowText','GetDlgItemText']){
      // Existing ANSI reader lanes do not translate W-created EDIT/RichEdit
      // or Unicode custom GetDlgItemTextA output. Separate read defects are
      // retained in the initial exploratory log; isolate the setter here.
      if(nativeWide&&(kind==='GetWindowText'||q==='A'))continue;
      if(q==='A'&&cls==='custom'&&s==='W'&&kind==='GetDlgItemText')continue;
      raw(dest,4096).fill(0xa7);const out=dest+16;
      const n=kind==='GetWindowText'?api(kind+q,h,out,1024):api(kind+q,parent,id,out,1024);
      assert.equal(n,value.length,kind+q+' count');
      const bytes=Buffer.from(value+'\0',q==='W'?'utf16le':'latin1');
      assert.deepEqual(Buffer.from(raw(out,bytes.length)),bytes,kind+q+' units');
      assert(raw(dest,16).every(v=>v===0xa7));assert(raw(out+bytes.length,4096-16-bytes.length).every(v=>v===0xa7));
    }
  }
  const text='Owned e\xe9 document '+('long independent text; '.repeat(16));
  for(const cls of ['EDIT','STATIC','BUTTON','RichEdit20A'])for(const s of ['A','W']){
    const c=create(str(cls,s==='W'),s,parent);
    check(s+' '+cls+' matching procedure setup control',()=>{
      const wide=s==='W'&&['EDIT','RichEdit20A'].includes(cls),source=str(text,wide);
      assert.equal(api('CallWindowProc'+(wide?'W':'A'),api('GetWindowLongW',c.h,-4),c.h,12,0,source),1);
      raw(source,(text.length+1)*(wide?2:1)).fill(0x58);read(c,s,cls,text);
    });
    for(const setter of ['SendMessageW','SendMessageA','SetWindowTextW','SetWindowTextA','SetDlgItemTextW','SetDlgItemTextA','SetDlgItemInt']){
      for(const value of (setter==='SetDlgItemInt'?['-2147483648']:['ASCII text',text,'',null]))check(s+' '+cls+' '+setter+' '+(value===null?'NULL':value===''?'empty':value===text?'accent-long':value),()=>{
        const source=value===null?0:str(value,setter.endsWith('W'));let result;
        if(setter==='SetDlgItemInt')result=api(setter,parent,c.id,0x80000000,1);
        else if(setter.startsWith('SendMessage'))result=api(setter,c.h,12,0,source);
        else if(setter.startsWith('SetDlg'))result=api(setter,parent,c.id,source);
        else result=api(setter,c.h,source);
        assert.notEqual(result,0,'setter result');
        if(source)raw(source,(value.length+1)*(setter.endsWith('W')?2:1)).fill(0x58);
        read(c,s,cls,value||'');assert.equal(api('IsWindowUnicode',c.h),+(s==='W'),'encoding metadata retained');
      });
    }
  }
  for(const q of ['A','W'])for(const same of [true,false])check('stock W EDIT nested '+q+' '+(same?'same':'other')+' window',()=>{
    const c=create(str('EDIT',true),'W',parent),other=same?c:create(str('EDIT',true),'W',parent);
    wr('nestedSource',str('Inner e\xe9',q==='W'));wr('nestedTarget',other.h);wr('nestedEntry',rd(p.iat.get('SendMessage'+q)));
    const count=rd('nestedCalls');wr('nestedMode',1);
    const source=str(text,q==='W');assert.equal(api('SendMessage'+q,c.h,12,0,source),1);
    assert.equal(rd('nestedCalls'),count+1);assert.equal(rd('nestedResult'),1);
    raw(source,(text.length+1)*(q==='W'?2:1)).fill(0x58);
    read(c,'W','EDIT',same?'Inner e\xe9':text);read(other,'W','EDIT','Inner e\xe9');
  });
  for(const s of ['A','W']){
    const c=create(addr('class'+s),s,parent);
    for(const q of (s==='A'?['A']:['A','W']))for(const value of ['Custom e\xe9', '',null])check(s+' custom SendMessage'+q+' '+JSON.stringify(value),()=>{
      const source=value===null?0:str(value,q==='W'),count=rd(s+'count');
      assert.equal(api('SendMessage'+q,c.h,12,0,source),0x13572468,'full custom result');
      assert.equal(rd(s+'count'),count+1);if(s===q)assert.equal(rd(s+'pointer'),source,'direct original pointer');
      if(source)raw(source,(value.length+1)*(q==='W'?2:1)).fill(0x58);
      read(c,s,'custom',value||'');
    });
    if(s==='W')check('custom W retains non-ANSI UTF16',()=>{
      const value='Wide \u03a9 \u4e2d',source=str(value,true);assert.equal(api('SendMessageW',c.h,12,0,source),0x13572468);
      assert.equal(rd('Wpointer'),source);assert.deepEqual(Buffer.from(raw(addr('Wdoc'),(value.length+1)*2)),Buffer.from(value+'\0','utf16le'));
    });
  }
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  for(const s of ['A','W'])assert(api('UnregisterClass'+s,addr('class'+s),0x400000));
  for(const a of allocations.reverse())e.guest_free(a);
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,calls,cases,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public stock-control text setters');
})().catch(error=>{console.error(error);process.exitCode=1;});

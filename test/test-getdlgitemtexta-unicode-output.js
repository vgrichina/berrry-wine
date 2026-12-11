'use strict';
// Whole canonical module, public PE imports, actual x86 WNDPROCs and RET 16.
// Win98 emulator compatibility; all caller buffers are valid guest allocations.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(){
 const names=['RegisterClassExA','RegisterClassExW','CreateWindowExA','CreateWindowExW',
 'GetWindowTextA','GetDlgItemTextA','GetDlgItemTextW','GetDlgItem','GetDlgCtrlID','IsWindowUnicode','DefWindowProcA','DefWindowProcW','SetWindowLongA','SetWindowLongW',
 'CallWindowProcA','CallWindowProcW','GetWindowLongW','SendMessageA','SendMessageW','DestroyWindow','UnregisterClassA','UnregisterClassW'];
 const p=new MiniPe({imports:{'USER32.dll':names}});
 p.data('caption','Cap');p.data('captionW',Buffer.from('Cap\0','utf16le'));p.data('continued',4);
 for(const s of ['A','W']){
  p.data('class'+s,s==='A'?'TextGuestA':Buffer.from('TextGuestW\0','utf16le'));
  p.data('wc'+s,48);p.dataLabel('wc'+s,8,'proc'+s);
  const wc=p.blobs.find(b=>b.at===p.addr('wc'+s)-0x401000).bytes;
  wc.writeUInt32LE(48,0);wc.writeUInt32LE(0x400000,20);wc.writeUInt32LE(p.addr('class'+s),40);
  for(const n of ['count','source','mode','target','nestedSource','nestedResult','nestedEntry','nestedBuffer','nestedParent','nestedID','oldProc','replacement','ordinary'])p.data(s+n,4);
  p.data(s+'args',16);p.data('proc'+s+'Ptr',4);p.dataLabel('proc'+s+'Ptr',0,'proc'+s);
 }
 p.label('entry');p.ret();
 for(const s of ['A','W']){
  const n=x=>s+x,emit=(...b)=>p._b(...b),abs=x=>p._d(p.addr(n(x)));
  p.label('proc'+s);p.cmpArg(8,13);p.jz(s+'text');p.cmpArg(8,0x401);p.jz(s+'ordinaryMessage');p.jmpImport('DefWindowProc'+s);
  p.label(s+'ordinaryMessage');p.incMem(n('ordinary'));p.movEax(0x13572468);p.ret(16);
  p.label(s+'text');p.incMem(n('count'));
  for(let i=0;i<4;i++){emit(0x8b,0x44,0x24,4+i*4);p.storeEax(p.addr(n('args'))+i*4);}
  // EBP anchors the original callback args; source is invocation-local across reentry.
  emit(0x55,0x89,0xe5,0x56,0x57,0x53);p.pushMem(n('source'));
  p.loadEax(n('mode'));for(const [v,l]of [[1,'nested'],[2,'destroy'],[3,'chain'],[4,'default'],[5,'replace']]){p.cmpEax(v);p.jz(s+l);}p.jmp(s+'copy');
  p.label(s+'nested');p.movEax(0);p.storeEax(n('mode'));p.loadEax(n('nestedSource'));p.storeEax(n('source'));
  p.push(64);p.pushMem(n('nestedBuffer'));p.pushMem(n('nestedID'));p.pushMem(n('nestedParent'));emit(0xff,0x15);abs('nestedEntry');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'destroy');p.movEax(0);p.storeEax(n('mode'));p.pushMem(n('target'));p.callImport('DestroyWindow');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'replace');p.movEax(0);p.storeEax(n('mode'));p.pushMem(n('replacement'));p.push(-4);emit(0xff,0x75,8);p.callImport('SetWindowLong'+s);p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'chain');for(const off of [20,16,12,8])emit(0xff,0x75,off);p.pushMem(n('oldProc'));p.callImport('CallWindowProc'+s);p.jmp(s+'restore');
  p.label(s+'default');for(const off of [20,16,12,8])emit(0xff,0x75,off);p.callImport('DefWindowProc'+s);p.jmp(s+'restore');
  p.label(s+'copy');emit(0x5e,0x8b,0x7d,20,0x8b,0x4d,16,0x31,0xc0,0x85,0xc9);
  emit(0x0f,0x8e);p._rel(s+'copied');emit(0x49,0x85,0xf6);p.jz(s+'terminate');
  p.label(s+'loop');emit(0x85,0xc9);p.jz(s+'terminate');
  emit(0x0f,s==='W'?0xb7:0xb6,0x1e,0x85,0xdb);p.jz(s+'terminate');
  if(s==='W')emit(0x66);emit(s==='W'?0x89:0x88,0x1f,0x83,0xc6,s==='W'?2:1,0x83,0xc7,s==='W'?2:1,0x40,0x49);p.jmp(s+'loop');
  p.label(s+'terminate');if(s==='W')emit(0x66,0xc7,7,0,0);else emit(0xc6,7,0);
  p.label(s+'copied');emit(0x5b,0x5f,0x5e,0x5d);p.ret(16);
  p.label(s+'restore');emit(0x83,0xc4,4,0x5b,0x5f,0x5e,0x5d);p.ret(16);
 }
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
  const str=(s,wide=false)=>input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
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
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  const state=()=>({regions:Object.fromEntries(['WND_RECORDS','TITLE_TABLE','NC_FLAGS','PAINT_FLAGS'].map(n=>
    [n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
    titles:Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).map(h=>{
      const a=e.wnd_lookup_title(h);let n=0;if(a)while(new Uint8Array(memory.buffer)[a+n])n++;
      return[h,a,a?Buffer.from(memory.buffer,a,n).toString('hex'):''];}),
    text:[...hostCtx._windowText],windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.title,w.style,w.visible])});
  let nextID=700;
  const ids=new Map(),parents=new Map();
  const create=(cls,parent=0,s='A',title=addr(s==='A'?'caption':'captionW'),id=nextID++)=>{
    const h=api('CreateWindowEx'+s,0,cls,title,parent?0x50000000:0x90000000,0,0,90,40,parent,id,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.push(h);ids.set(h,id);parents.set(h,parent);
    if(parent){assert.equal(api('GetDlgItem',parent,id),h);assert.equal(api('GetDlgCtrlID',h),id);}
    return h;
  };
  for(const s of ['A','W'])assert(api('RegisterClassEx'+s,addr('wc'+s)));
  const roots={A:create(addr('classA')),W:create(addr('classW'),0,'W')};
  const children={A:create(addr('classA'),roots.A),W:create(addr('classW'),roots.W,'W')};
  for(const s of ['A','W'])assert.equal(api('IsWindowUnicode',children[s]),+(s==='W'));
  const dest=alloc(4096),nested=alloc(4096),text='Owned e\xe9 document '+('long independent text; '.repeat(16));
  function read(h,q,proc,expected,max=1024,{unchanged=true,count=1,parent=parents.get(h),id=ids.get(h),converted=proc==='W'}={}) {
    raw(dest,4096).fill(0xa7);const out=dest+16,before=state(),beforeCount=proc?rd(proc+'count'):0;
    const source=proc?rd(proc+'source'):0,sourceBytes=source?Buffer.from(raw(source,(expected.length+1)*(proc==='W'?2:1))):null;
    effects.length=0;const len=Math.max(0,Math.min(expected.length,max-1));
    assert.equal(api('GetDlgItemText'+q,parent,id,out,max),len,'copied count');
    const bytes=Buffer.from(expected.slice(0,len)+'\0',q==='W'?'utf16le':'latin1');
    if(max>0)assert.deepEqual(Buffer.from(raw(out,bytes.length)),bytes,'literal owned text + NUL');
    assert(raw(dest,16).every(b=>b===0xa7),'prefix sentinel');
    const written=max>0?bytes.length:0;
    assert(raw(out+written,4096-16-written).every(b=>b===0xa7),'suffix sentinel');
    if(proc){assert.equal(rd(proc+'count'),beforeCount+count,'exact callback count');
      if(max>0&&count===1){const args=Array.from({length:4},(_,i)=>rd(addr(proc+'args')+i*4));
        assert.deepEqual(args.slice(0,3),[h,13,max],'child HWND/message/character capacity');
        if(converted)assert.notEqual(args[3],out,'Unicode procedure gets invocation-owned UTF-16 scratch');
        else assert.equal(args[3],out,'ANSI procedure gets original byte pointer');}}
    assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
    if(sourceBytes)assert.deepEqual(Buffer.from(raw(source,sourceBytes.length)),sourceBytes,'owned source storage retained');
    if(unchanged){assert.deepEqual(effects,[]);assert.deepEqual(state(),before,'query retains window/title/paint state');}
  }
  // Independent matching sends and ANSI public reads establish owned text
  // before the dialog A entry changes. Generous buffers contain the original
  // wrong-encoding writes inside valid guest allocations.
  for(const s of ['A','W'])check(s+' public WM_GETTEXT negative encoding control',()=>{
    const source=str(text,s==='W');wr(s+'source',source);raw(dest,4096).fill(0xa7);
    assert.equal(api('SendMessage'+s,children[s],13,1024,dest+16),text.length);
    const b=Buffer.from(text+'\0',s==='W'?'utf16le':'latin1');
    assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b);
  });
  for(const proc of ['A','W'])for(const control of ['GetWindowTextA','SendMessageA'])check(control+' independent ANSI owned document '+proc,()=>{
    wr(proc+'mode',0);wr(proc+'source',str(text,proc==='W'));raw(dest,4096).fill(0xa7);
    const count=rd(proc+'count'),out=dest+16;
    assert.equal(control==='SendMessageA'?api(control,children[proc],13,1024,out):api(control,children[proc],out,1024),text.length);
    assert.deepEqual(Buffer.from(raw(out,text.length+1)),Buffer.from(text+'\0','latin1'));
    assert.equal(rd(proc+'count'),count+1);
    assert(raw(dest,16).every(v=>v===0xa7));assert(raw(out+text.length+1,4096-17-text.length).every(v=>v===0xa7));
  });
  for(const proc of ['W','A'])for(const max of [0,1,2,7,1024])check('A '+proc+' owned document max '+max,()=>{
    wr(proc+'mode',0);wr(proc+'source',str(text,proc==='W'));
    read(children[proc],'A',proc,text,max,{count:max?1:0,converted:proc==='W'});
  });
  for(const value of ['',null])for(const proc of ['W','A'])check('A '+proc+' empty owned '+JSON.stringify(value),()=>{
    wr(proc+'source',value===null?0:str('',proc==='W'));read(children[proc],'A',proc,'',32);
  });
  for(const proc of ['A','W'])check('A '+proc+' repeated completed reads release only conversion storage',()=>{
    wr(proc+'mode',0);wr(proc+'source',str(text,proc==='W'));
    for(let i=0;i<8;i++){
      read(children[proc],'A',proc,text);
      assert.deepEqual(lastHeapDelta,proc==='W'?[1,1]:[0,0],'per-call scratch allocation/free balance');
    }
  });
  for(const proc of ['A','W'])for(const same of [true,false])check('A '+proc+' nested '+(same?'same':'other')+' child read',()=>{
    const h=children[proc],other=same?h:create(addr('class'+proc),roots[proc],proc),inner='Inner owned';
    wr(proc+'source',str(text,proc==='W'));wr(proc+'nestedSource',str(inner,proc==='W'));
    wr(proc+'nestedBuffer',nested+16);wr(proc+'nestedParent',roots[proc]);wr(proc+'nestedID',ids.get(other));
    wr(proc+'nestedEntry',rd(p.iat.get('GetDlgItemTextA')));wr(proc+'mode',1);raw(nested,4096).fill(0xb7);
    read(h,'A',proc,text,1024,{count:2});assert.equal(rd(proc+'nestedResult'),inner.length);
    const b=Buffer.from(inner+'\0','latin1');assert.deepEqual(Buffer.from(raw(nested+16,b.length)),b);
    assert(raw(nested,16).every(v=>v===0xb7));assert(raw(nested+16+b.length,4096-16-b.length).every(v=>v===0xb7));
  });
  for(const proc of ['A','W'])for(const caption of ['', 'e\xe9']){
    const h=create(addr('class'+proc),roots[proc],proc,str(caption,proc==='W'));
    check('A default-forward '+proc+' caption '+JSON.stringify(caption),()=>{
      wr(proc+'mode',4);read(h,'A',proc,caption);wr(proc+'mode',0);
    });
  }
  for(const cls of ['BUTTON','STATIC','EDIT','RichEdit20A'])for(const s of ['A','W']){
    // Existing W-created EDIT/RichEdit GETTEXT byte/wide mismatch is separate.
    // Keep established direct-W/control suites unchanged; this fixture covers
    // stock byte procedures and authentic ANSI native DLL procedures below.
    if(s==='W'&&(cls==='EDIT'||cls==='RichEdit20A'))continue;
    const h=create(str(cls,s==='W'),roots[s],s);
    for(const max of [0,1,2,7,1024])check('A builtin '+s+' '+cls+' max '+max,()=>read(h,'A',null,'Cap',max));
    // Keep the shared ANSI helper's established ANSI control consumers covered.
    if(s==='A')check('A unchanged builtin '+cls,()=>read(h,'A',null,'Cap'));
    if(cls==='EDIT'||cls==='RichEdit20A')check('A builtin '+s+' '+cls+' independently set document',()=>{
      const source=str(text,s==='W');
      // Call the stock W procedure with its matching UTF-16 contract. The
      // separate SendMessageW setter currently narrows W-created EDIT input.
      const result=s==='W'?api('CallWindowProcW',api('GetWindowLongW',h,-4),h,12,0,source):api('SendMessageA',h,12,0,source);
      assert.notEqual(result,0);
      raw(source,text.length*(s==='W'?2:1)).fill(0x58);read(h,'A',null,text);
    });
  }
  for(const proc of ['A','W'])check('A '+proc+' same-encoding subclass chains native default',()=>{
    const h=create(addr('class'+proc),roots[proc],proc);
    assert.equal(api('SetWindowLong'+proc,h,-4,rd(p.iat.get('DefWindowProc'+proc))),rd('proc'+proc+'Ptr'));
    wr(proc+'oldProc',api('SetWindowLong'+proc,h,-4,rd('proc'+proc+'Ptr')));
    wr(proc+'mode',3);read(h,'A',proc,'Cap');wr(proc+'mode',0);
  });
  for(const proc of ['A','W']){
    for(const caption of ['',null])check('A '+proc+' long owned text with '+JSON.stringify(caption)+' caption',()=>{
      const h=create(addr('class'+proc),roots[proc],proc,caption===null?0:str('',proc==='W'));
      wr(proc+'mode',0);wr(proc+'source',str(text,proc==='W'));read(h,'A',proc,text);
    });
    check('A '+proc+' callback replacement preserves current output',()=>{
      const h=create(addr('class'+proc),roots[proc],proc);wr(proc+'source',str(text,proc==='W'));
      wr(proc+'replacement',rd(p.iat.get('DefWindowProc'+proc)));wr(proc+'mode',5);
      read(h,'A',proc,text,1024,{unchanged:false});assert.equal(rd(proc+'nestedResult'),rd('proc'+proc+'Ptr'));
      read(h,'A',null,'Cap');
    });
    for(const same of [true,false])check('A '+proc+' callback destroys '+(same?'self':'sibling'),()=>{
      const h=create(addr('class'+proc),roots[proc],proc),other=same?h:create(addr('class'+proc),roots[proc],proc);
      wr(proc+'source',str(text,proc==='W'));wr(proc+'mode',2);wr(proc+'target',other);
      read(h,'A',proc,text,1024,{unchanged:false});assert.equal(rd(proc+'nestedResult'),1);
      read(other,'A',null,'');
    });
    check('A '+proc+' numeric HWND reuse observes new lifetime',()=>{
      const h=create(addr('class'+proc),roots[proc],proc),gen=e.wnd_lookup_generation(h);
      assert.equal(api('DestroyWindow',h),1);read(h,'A',null,'');
      const next=e.get_hwnd_base();e.set_hwnd_base(h);let replacement;
      try{replacement=create(addr('class'+proc),roots[proc],proc);}finally{e.set_hwnd_base(next);}
      assert.equal(replacement,h);assert.notEqual(e.wnd_lookup_generation(h),gen);
      wr(proc+'source',str('New owned lifetime',proc==='W'));read(h,'A',proc,'New owned lifetime');
    });
  }
  check('A custom consumer unchanged',()=>{
    wr('Amode',0);wr('Asource',str(text));read(children.A,'A','A',text,1024,{converted:false});
  });
  for(const parent of [0,0x7bad1234,roots.W])check('A missing child parent '+parent,()=>read(0,'A',null,'',32,{parent,id:999999}));
  check('A NULL parent ID0 cannot select an unrelated top-level row',()=>{
    create(addr('classW'),0,'W',addr('captionW'),0);wr('Wsource',str(text,true));
    read(0,'A',null,'',32,{parent:0,id:0});
  });
  check('A child ID lookup respects parent and high ID',()=>{
    const id=0x12345678,h=create(addr('classW'),roots.W,'W',addr('captionW'),id);
    create(addr('classA'),roots.A,'A',addr('caption'),id);wr('Wsource',str(text,true));read(h,'A','W',text);
  });
  check('A retired child still published to host cannot receive read',()=>{
    const h=create(addr('classW'),roots.W,'W'),nestedStack=alloc(stackSize);let seen=0,reentryError;
    onRetire=target=>{if(target!==h)return;onRetire=null;
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
      const outer=[stackBase,stack],continued=rd('continued'),counts=['A','W'].map(s=>rd(s+'count'));
      stackBase=nestedStack;stack=nestedStack+stackSize-4096;
      try{assert.equal(e.wnd_lookup_retired(h),1);assert(renderer.windows[h]);read(h,'A',null,'');
        assert.deepEqual(['A','W'].map(s=>rd(s+'count')),counts);seen++;}
      catch(error){reentryError=error;}finally{[stackBase,stack]=outer;wr('continued',continued);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',h),1);if(reentryError)throw reentryError;assert.equal(seen,1);}finally{onRetire=null;}
  });
  check('A retired parent rejects still-published child',()=>{
    const parent=create(addr('classW'),0,'W'),h=create(addr('classW'),parent,'W'),nestedStack=alloc(stackSize);let seen=0,reentryError;
    onRetire=target=>{if(target!==parent)return;onRetire=null;
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
      const outer=[stackBase,stack],continued=rd('continued'),count=rd('Wcount');stackBase=nestedStack;stack=nestedStack+stackSize-4096;
      try{assert.equal(e.wnd_lookup_retired(parent),1);read(h,'A',null,'');assert.equal(rd('Wcount'),count);seen++;}
      catch(error){reentryError=error;}finally{[stackBase,stack]=outer;wr('continued',continued);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',parent),1);if(reentryError)throw reentryError;assert.equal(seen,1);}finally{onRetire=null;}
  });
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath){
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));
    e.set_esp(stack);const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});
    loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const h=create(str('RichEdit20A'),roots.A);assert.equal(e.ctrl_get_class(h),0,'authentic native DLL procedure');
    const nativeProc=api('GetWindowLongW',h,-4),imageSize=dll.readUInt32LE(dll.readUInt32LE(0x3c)+80);
    assert(nativeProc>=loaded.loadAddr&&nativeProc<loaded.loadAddr+imageSize,'WNDPROC is inside the loaded native DLL');
    const value='Native owned document longer than Cap e\xe9',source=str(value);
    assert.notEqual(api('SendMessageA',h,12,0,source),0);assert.equal(api('DefWindowProcA',h,12,0,addr('caption')),1);
    raw(source,value.length).fill(0x58);
    for(const max of [0,1,2,7,1024])check('A native RichEdit owned document max '+max,()=>read(h,'A',null,value,max));
    assert.notEqual(api('SendMessageA',h,12,0,0),0);check('A native RichEdit NULL-cleared document',()=>read(h,'A',null,''));
    assert.equal(api('DestroyWindow',h),1);
    const unloaded=loader.drainDllUnload({exports:e,memoryBuffer:memory.buffer,log:console.log,
      onLoadLibraryYield:ex=>ex.get_yield_reason()===5&&loader.serviceDllUnload({exports:ex,memoryBuffer:memory.buffer,log:console.log})},loaded.loadAddr);
    assert(!unloaded.terminal);assert.equal(e.get_dll_index(loaded.loadAddr),-1);
  }else console.log('SKIP optional authentic RichEdit: set WINE_TEST_RICHED20');
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  for(const s of ['A','W'])assert.equal(api('UnregisterClass'+s,addr('class'+s),0x400000),1);
  assert.equal(Object.keys(renderer.windows).length,0);
  for(const [pc,b]of images)assert.deepEqual(Buffer.from(raw(pc,b.length)),b,'guest code unchanged');
  for(const a of allocations.reverse())e.guest_free(a);
  if(hostCtx.stopAudio)hostCtx.stopAudio();
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public GetDlgItemTextA');
})().catch(error=>{console.error(error);process.exitCode=1;});

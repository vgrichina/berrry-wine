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
 const names=['RegisterClassA','RegisterClassW','CreateWindowExA','CreateWindowExW',
 'GetWindowTextA','GetWindowTextW','DefWindowProcA','DefWindowProcW','SetWindowLongA','SetWindowLongW',
 'CallWindowProcA','CallWindowProcW','SendMessageA','SendMessageW','DestroyWindow','UnregisterClassA','UnregisterClassW'];
 const p=new MiniPe({imports:{'USER32.dll':names}});
 p.data('caption','Cap');p.data('captionW',Buffer.from('Cap\0','utf16le'));p.data('continued',4);
 for(const s of ['A','W']){
  p.data('class'+s,s==='A'?'TextGuestA':Buffer.from('TextGuestW\0','utf16le'));
  p.data('wc'+s,40);p.dataLabel('wc'+s,4,'proc'+s);
  const wc=p.blobs.find(b=>b.at===p.addr('wc'+s)-0x401000).bytes;
  wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(p.addr('class'+s),36);
  for(const n of ['count','source','mode','target','nestedSource','nestedResult','nestedEntry','nestedBuffer','oldProc','replacement','ordinary'])p.data(s+n,4);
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
  p.push(64);p.pushMem(n('nestedBuffer'));p.pushMem(n('target'));emit(0xff,0x15);abs('nestedEntry');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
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
  let onRetire,stackBase,stack,stackSize=262144,calls=0;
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
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  const state=()=>({regions:Object.fromEntries(['WND_RECORDS','TITLE_TABLE','NC_FLAGS','PAINT_FLAGS'].map(n=>
    [n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
    titles:Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).map(h=>{
      const a=e.wnd_lookup_title(h);let n=0;if(a)while(new Uint8Array(memory.buffer)[a+n])n++;
      return[h,a,a?Buffer.from(memory.buffer,a,n).toString('hex'):''];}),
    text:[...hostCtx._windowText],windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.title,w.style,w.visible])});
  const create=(cls,parent=0,s='A',title=addr(s==='A'?'caption':'captionW'))=>{
    const h=api('CreateWindowEx'+s,0,cls,title,parent?0x50000000:0x90000000,0,0,90,40,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.push(h);return h;
  };
  for(const s of ['A','W'])assert(api('RegisterClass'+s,addr('wc'+s)));
  const roots={A:create(addr('classA')),W:create(addr('classW'),0,'W')};
  const children={A:create(addr('classA'),roots.A),W:create(addr('classW'),roots.W,'W')};
  const dest=alloc(1024),nested=alloc(1024),text='Owned text is longer than Cap e\xe9';
  function read(label,h,s,proc,expected,max=64,{unchanged=true,count=1,converted=false,entry='GetWindowText'}={}) {
    raw(dest,1024).fill(0xa7);const out=dest+16,before=state(),beforeCount=proc?rd(proc+'count'):0;
    effects.length=0;const len=Math.max(0,Math.min(expected.length,max-1));
    assert.equal(api(entry+s,h,out,max),len,'copied count');
    const bytes=Buffer.from(expected.slice(0,len)+'\0',s==='W'?'utf16le':'latin1');
    if(max>0)assert.deepEqual(Buffer.from(raw(out,bytes.length)),bytes,'literal owned text + NUL');
    assert(raw(dest,16).every(b=>b===0xa7),'prefix sentinel');
    const written=max>0?bytes.length:0;
    assert(raw(out+written,1024-16-written).every(b=>b===0xa7),'suffix sentinel');
    if(proc){assert.equal(rd(proc+'count'),beforeCount+count,'exactly once unless explicit nested read');
      if(max>0&&count===1){const args=Array.from({length:4},(_,i)=>rd(addr(proc+'args')+i*4));
        assert.deepEqual(args.slice(0,3),[h,13,max],'HWND/message/maxcount');
        if(converted)assert.notEqual(args[3],out,'ANSI procedure gets invocation-owned scratch');
        else assert.equal(args[3],out,'original caller pointer');}}
    if(unchanged){assert.deepEqual(effects,[],'no text/paint publication');assert.deepEqual(state(),before,'query has no window side effects');}
  }
  for(const s of ['A','W'])for(const proc of ['A','W'])for(const [kind,h]of [['top',roots[proc]],['child',children[proc]]]) {
    for(const max of [1,2,7,64])check(s+' '+proc+' custom '+kind+' max '+max,()=>{
      wr(proc+'mode',0);wr(proc+'source',str(text,proc==='W'));
      read(kind,h,s,proc,text,max,{converted:s!==proc});
    });
    for(const source of ['',null])check(s+' '+proc+' '+kind+' independent '+JSON.stringify(source)+' content',()=>{
      wr(proc+'source',source===null?0:str('',proc==='W'));read(kind,h,s,proc,'',64,{converted:s!==proc});
    });
    check(s+' '+proc+' '+kind+' max0 keeps valid buffer untouched',()=>read(kind,h,s,proc,'',0,{count:0}));
    check(s+' '+proc+' '+kind+' ordinary SendMessage negative control',()=>{
      const n=rd(proc+'count');assert.equal(api('SendMessage'+s,h,0x401,7,9),0x13572468);assert.equal(rd(proc+'count'),n);
    });
  }
  // Matched public SendMessage is an independent proof these procedures work
  // before the GetWindowText repair, using their own string, not caption data.
  for(const s of ['A','W'])check(s+' independent public WM_GETTEXT',()=>{
    const h=roots[s],source=str(text,s==='W');wr(s+'source',source);raw(dest,1024).fill(0xa7);
    assert.equal(api('SendMessage'+s,h,13,64,dest+16),text.length);
    assert.deepEqual(Buffer.from(raw(dest+16,(text.length+1)*(s==='W'?2:1))),Buffer.from(text+'\0',s==='W'?'utf16le':'latin1'));
    raw(source,text.length*(s==='W'?2:1)).fill(0x58); // Procedure-owned source is independent of caption.
  });
  check('A caller converts independent Unicode owned output',()=>{
    const value='Wide e\xe9';wr('Wsource',str(value,true));wr('Wmode',0);
    read('A-to-W',roots.W,'A','W',value,32,{converted:true});
  });
  for(const [s,proc]of [['A','A'],['A','W'],['W','W'],['W','A']])for(const same of [true,false])check(s+' '+proc+' nested '+(same?'same':'other')+' preserves outer source and output',()=>{
    const h=roots[proc],other=same?h:children[proc],outer=str(text,proc==='W'),inner='Inner owned';
    wr(proc+'source',outer);wr(proc+'nestedSource',str(inner,proc==='W'));wr(proc+'nestedBuffer',nested+16);
    wr(proc+'target',other);wr(proc+'nestedEntry',rd(p.iat.get('GetWindowText'+s)));wr(proc+'mode',1);
    raw(nested,1024).fill(0xb7);read('nested',h,s,proc,text,64,{count:2,converted:s!==proc});
    assert.equal(rd(proc+'nestedResult'),inner.length);const b=Buffer.from(inner+'\0',s==='W'?'utf16le':'latin1');
    assert.deepEqual(Buffer.from(raw(nested+16,b.length)),b);assert(raw(nested,16).every(v=>v===0xb7));
    assert(raw(nested+16+b.length,1024-16-b.length).every(v=>v===0xb7));
  });
  for(const cls of ['BUTTON','STATIC','EDIT','COMBOBOX','RichEdit20A']){
    const h=create(str(cls),roots.A),top=create(str(cls));
    for(const target of [h,top])for(const s of ['A','W'])check(s+' builtin '+cls+' '+(h===target?'child':'top'),()=>read(cls,target,s,null,'Cap'));
    for(const s of ['A','W'])check(s+' subclass '+cls+' owns text then forwards native',()=>{
      // Procedure encoding follows the HWND's existing creation marker.
      const target=s==='W'?create(str(cls,true),roots.W,'W'):h;
      const old=api('SetWindowLong'+s,target,-4,rd('proc'+s+'Ptr'));assert(old);wr(s+'oldProc',old);
      try{wr(s+'mode',0);wr(s+'source',str(text,s==='W'));read(cls,target,s,s,text);
        wr(s+'mode',3);read(cls,target,s,s,'Cap');}finally{api('SetWindowLong'+s,target,-4,old);wr(s+'mode',0);}
    });
  }
  for(const proc of ['A','W'])for(const caption of ['', 'e\xe9']){
    const h=create(addr('class'+proc),0,proc,str(caption,proc==='W'));wr(proc+'mode',4);
    for(const s of ['A','W'])check(s+' default-forward '+proc+' caption '+JSON.stringify(caption),()=>read('default',h,s,proc,caption,64,{converted:s!==proc}));
    wr(proc+'mode',0);
  }
  for(const [s,proc]of [['A','A'],['A','W'],['W','W'],['W','A']]){
    check(s+' '+proc+' callback procedure replacement preserves current output',()=>{
      const h=create(addr('class'+proc),roots[proc],proc);wr(proc+'source',str(text,proc==='W'));
      wr(proc+'mode',5);wr(proc+'replacement',rd(p.iat.get('DefWindowProc'+proc)));
      read('replace',h,s,proc,text,64,{unchanged:false,converted:s!==proc});
      assert.equal(rd(proc+'nestedResult'),rd('proc'+proc+'Ptr'));read('new proc',h,s,null,'Cap');
    });
    for(const same of [true,false])check(s+' '+proc+' destroys '+(same?'self':'other')+' keeps outer output',()=>{
      const h=create(addr('class'+proc),roots[proc],proc),other=same?h:create(addr('class'+proc),roots[proc],proc);
      wr(proc+'source',str(text,proc==='W'));wr(proc+'mode',2);wr(proc+'target',other);
      read('destroy',h,s,proc,text,64,{unchanged:false,converted:s!==proc});
      assert.equal(rd(proc+'nestedResult'),1);assert.equal(e.wnd_lookup_live(other),0);
      read('destroyed',other,s,null,'');
    });
  }
  for(const [q,proc]of [['A','A'],['A','W'],['W','A'],['W','W']])for(const caption of ['',null])check(q+' '+proc+' owned text with '+JSON.stringify(caption)+' caption',()=>{
    const h=create(addr('class'+proc),0,proc,caption===null?0:str('',proc==='W'));
    wr(proc+'mode',0);wr(proc+'source',str(text,proc==='W'));
    read('no caption',h,q,proc,text,64,{converted:q!==proc});
  });
  check('W procedure writes original UTF-16 units',()=>{
    const value='Wide \u03a9 \u4e2d';wr('Wmode',0);wr('Wsource',str(value,true));read('UTF16',roots.W,'W','W',value);
  });
  for(const s of ['A','W'])check(s+' numeric HWND reuse observes new procedure lifetime',()=>{
    const h=create(addr('class'+s),roots[s],s),generation=e.wnd_lookup_generation(h);
    assert.equal(api('DestroyWindow',h),1);read('dead',h,s,null,'');
    const next=e.get_hwnd_base();e.set_hwnd_base(h);let replacement;
    try{replacement=create(addr('class'+s),roots[s],s);}finally{e.set_hwnd_base(next);}
    assert.equal(replacement,h);assert.notEqual(e.wnd_lookup_generation(h),generation);
    wr(s+'source',str('New owned lifetime',s==='W'));read('new lifetime',h,s,s,'New owned lifetime');
  });
  check('retirement outranks still-published renderer without entering dead procedure',()=>{
    const h=create(addr('classA')),nestedStack=alloc(stackSize);let seen=0,reentryError;
    onRetire=target=>{if(target!==h)return;onRetire=null;
      try{assert.equal(e.wnd_lookup_retired(h),1);assert(renderer.windows[h]);}catch(error){reentryError=error;return;}
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
      const outer=[stackBase,stack],continued=rd('continued'),counts=['A','W'].map(s=>rd(s+'count'));
      stackBase=nestedStack;stack=nestedStack+stackSize-4096;
      try{for(const q of ['A','W'])read('retired',h,q,null,'');assert.deepEqual(['A','W'].map(s=>rd(s+'count')),counts);seen++;}
      catch(error){reentryError=error;}finally{[stackBase,stack]=outer;wr('continued',continued);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',h),1);if(reentryError)throw reentryError;assert.equal(seen,1);}finally{onRetire=null;}
  });
  for(const s of ['A','W'])for(const h of [0,0x7bad1234])check(s+' absent '+h,()=>read('absent',h,s,null,''));
  const mirror=0x6bad1234;renderer.createWindow(mirror,0x90000000,0,0,90,40,'Host caption',0);
  for(const s of ['A','W'])check(s+' renderer-only caption fallback',()=>read('host-only',mirror,s,null,'Host caption'));
  assert.equal(api('DestroyWindow',mirror),1);
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath){
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));
    e.set_esp(stack);const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});
    loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const h=create(str('RichEdit20A'),roots.A);assert.equal(e.ctrl_get_class(h),0,'authentic native DLL procedure');
    const source=str(text);assert.notEqual(api('SendMessageA',h,12,0,source),0);
    assert.equal(api('DefWindowProcA',h,12,0,addr('caption')),1);raw(source,text.length).fill(0x58);
    for(const s of ['A','W'])for(const max of [1,7,64])check(s+' authentic RichEdit document max '+max,()=>read('native',h,s,null,text,max));
    assert.notEqual(api('SendMessageA',h,12,0,0),0);
    for(const s of ['A','W'])check(s+' authentic RichEdit NULL-cleared document',()=>read('native empty',h,s,null,''));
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
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public GetWindowText');
})().catch(error=>{console.error(error);process.exitCode=1;});

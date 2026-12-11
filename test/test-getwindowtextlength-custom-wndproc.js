'use strict';

// Whole production module, public USER imports and real guest x86 WNDPROCs.
// Opaque callback answers deliberately differ from the independently kept caption.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

function fixture() {
  const names = ['RegisterClassA','RegisterClassW','CreateWindowExA','CreateWindowExW',
    'GetWindowTextLengthA','GetWindowTextLengthW','DefWindowProcA','DefWindowProcW',
    'SetWindowLongA','SetWindowLongW','CallWindowProcA','CallWindowProcW',
    'SendMessageA','SendMessageW','DestroyWindow','UnregisterClassA','UnregisterClassW'];
  const p = new MiniPe({imports:{'USER32.dll':names}});
  p.data('caption','Caption'); p.data('captionW',Buffer.from('Caption\0','utf16le'));
  p.data('empty',''); p.data('continued',4);
  for(const s of ['A','W']) {
    p.data('class'+s,s==='A'?'LengthGuestA':Buffer.from('LengthGuestW\0','utf16le'));
    p.data('wc'+s,40); p.dataLabel('wc'+s,4,'proc'+s);
    const wc=p.blobs.find(b=>b.at===p.addr('wc'+s)-0x401000).bytes;
    wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(p.addr('class'+s),36);
    for(const n of ['count','result','mode','target','nestedValue','nestedResult','oldProc','chainResult','ordinary'])p.data(s+n,4);
    p.data(s+'args',16);p.data('proc'+s+'Ptr',4);p.dataLabel('proc'+s+'Ptr',0,'proc'+s);
  }
  p.label('entry');p.ret();
  for(const s of ['A','W']) {
    const n=x=>s+x;
    p.label('proc'+s);p.cmpArg(8,14);p.jz(s+'length');
    p.cmpArg(8,0x401);p.jz(s+'ordinaryMessage');p.jmpImport('DefWindowProc'+s);
    p.label(s+'ordinaryMessage');p.incMem(n('ordinary'));p.movEax(0x13572468);p.ret(16);
    p.label(s+'length');p.incMem(n('count'));
    for(let i=0;i<4;i++){p._b(0x8b,0x44,0x24,4+i*4);p.storeEax(p.addr(n('args'))+i*4);}
    // Keep the outer answer on this invocation's guest stack while it reenters.
    p.pushMem(n('result'));
    p.loadEax(n('mode'));p.cmpEax(1);p.jz(s+'nested');
    p.cmpEax(2);p.jz(s+'destroy');p.cmpEax(3);p.jz(s+'chain');
    p.cmpEax(4);p.jz(s+'defaultLength');p.jmp(s+'done');
    p.label(s+'nested');p.movEax(0);p.storeEax(n('mode'));
    p.loadEax(n('nestedValue'));p.storeEax(n('result'));
    p.pushMem(n('target'));p.callImport('GetWindowTextLengthW');p.storeEax(n('nestedResult'));p.jmp(s+'done');
    p.label(s+'destroy');p.movEax(0);p.storeEax(n('mode'));
    p.pushMem(n('target'));p.callImport('DestroyWindow');p.storeEax(n('nestedResult'));p.jmp(s+'done');
    p.label(s+'chain');
    p.push(0);p.push(0);p.push(14);p.pushMem(n('args'));p.pushMem(n('oldProc'));
    p.callImport('CallWindowProc'+s);p.storeEax(n('chainResult'));
    p.label(s+'done');p._b(0x58);p.ret(16);
    p.label(s+'defaultLength');p._b(0x58);p.jmpImport('DefWindowProc'+s);
  }
  return {p,bytes:p.build('entry')};
}

async function win16(bytes) {
  // Preserve USER.38's existing caption bridge. A far procedure must never
  // receive the redirected Win32 frame introduced for PE callers.
  const {b}=require('./helpers/ne-modal-destroy-image').modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],rows=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,6);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0); // DI = loader hInstance
  emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  emit(0x1e);push(0xc0);emit(0x1e);push(0xe0);push(0x9000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);api(41);save(4);
  function query(name,target,expected) {
    const o=0x200+rows.length*16;rows.push({name,o,expected});
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target==='live')mempush(4);else push(target);api(38);save(o);
    emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  query('live far-procedure caption bridge','live',7);
  // Independent public far SendMessage proves the same procedure is callable.
  mempush(4);push(14);push(0);push(0);push(0);api(111);save(8);
  query('NULL Win16 length',0,0);query('unknown Win16 length',0x42,0);
  mempush(4);api(53);save(6);query('destroyed Win16 length','live',0);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;
  emit(0x55,0x8b,0xec,0x83,0x7e,12,14,0x75,13,
    0xff,6,0x10,0,0xb8,0x54,0x76,0x33,0xd2,0xc9,0xca,10,0);
  emit(0xb8,1,0,0x33,0xd2,0xc9,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
  b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const a=0x1202+i*8;b[a]=3;b[a+1]=1;
    b.writeUInt16LE(r.at,a+2);b.writeUInt16LE(1,a+4);b.writeUInt16LE(r.ordinal,a+6);});
  b.write('LengthBridge\0',0x18c0,'latin1');b.write('Caption\0',0x18e0,'latin1');
  const {exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'finite public NE completion');assert(get(2)&&get(4)&&get(6));
  assert.equal(get(8),0x7654,'independent far WM_GETTEXTLENGTH callback');assert.equal(get(0x10),1,'only explicit send enters far procedure');
  for(const row of rows){assert.equal(get(row.o),row.expected,row.name);
    assert.equal(get(row.o+2),get(row.o+4),'USER.38 Pascal cleanup');
    assert.deepEqual([6,8,10,12].map(i=>get(row.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'Win16 nonvolatiles');
    console.log('PASS '+row.name);}
  assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  if(hostCtx.stopAudio)hostCtx.stopAudio();return rows.length;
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
  function query(label,h,s,proc,result,count=1) {
    const before=state(),beforeCount=proc?rd(proc+'count'):0;effects.length=0;
    assert.equal(api('GetWindowTextLength'+s,h),result,'independent expected count');
    if(proc){assert.equal(rd(proc+'count'),beforeCount+count,'exactly once');
      assert.deepEqual(Array.from({length:4},(_,i)=>rd(addr(proc+'args')+i*4)),[h,14,0,0],'message ABI');}
    assert.deepEqual(effects,[],'query has no text/paint mutation');assert.deepEqual(state(),before,'window state unchanged');
  }
  for(const s of ['A','W'])for(const proc of ['A','W'])for(const [kind,h]of [['top',roots[proc]],['child',children[proc]]]) {
    for(const result of [0,37,0x12345678])check(s+' '+proc+' custom '+kind+' answer '+result,()=>{
      wr(proc+'result',result);wr(proc+'mode',0);query(kind,h,s,proc,result);
    });
    check(s+' '+proc+' ordinary send independent '+kind,()=>{
      const before=rd(proc+'ordinary');assert.equal(api('SendMessage'+s,h,0x401,7,9),0x13572468);
      assert.equal(rd(proc+'ordinary'),before+1);
    });
  }
  for(const s of ['A','W']) {
    const h=roots[s],other=children[s==='A'?'W':'A'];
    check(s+' nested another window keeps outer answer',()=>{
      const o=s==='A'?'W':'A';wr(s+'result',73);wr(o+'result',19);
      wr(s+'mode',1);wr(s+'target',other);wr(s+'nestedValue',27);
      const before=state(),n=rd(s+'count'),m=rd(o+'count');
      assert.equal(api('GetWindowTextLength'+s,h),73);assert.equal(rd(s+'nestedResult'),19);
      assert.equal(rd(s+'count'),n+1);assert.equal(rd(o+'count'),m+1);assert.deepEqual(state(),before);
    });
    check(s+' nested same window keeps invocation-local answer',()=>{
      wr(s+'result',83);wr(s+'mode',1);wr(s+'target',h);wr(s+'nestedValue',29);
      const before=state(),n=rd(s+'count');assert.equal(api('GetWindowTextLength'+s,h),83);
      assert.equal(rd(s+'nestedResult'),29);assert.equal(rd(s+'count'),n+2);assert.deepEqual(state(),before);
    });
  }
  for(const cls of ['BUTTON','STATIC','EDIT','COMBOBOX','RichEdit20A']) {
    const h=create(str(cls),roots.A),top=create(str(cls));
    for(const target of [h,top])for(const s of ['A','W'])check(s+' builtin '+cls+' '+(target===h?'child':'top'),()=>{
      const expected=api('SendMessageA',target,14,0,0);assert.equal(expected,7);query(cls,target,s,null,expected);
    });
    for(const s of ['A','W'])check(s+' subclass '+cls+' chains native once',()=>{
      const old=api('SetWindowLong'+s,h,-4,rd('proc'+s+'Ptr'));assert(old);wr(s+'oldProc',old);
      wr(s+'mode',3);wr(s+'result',53);wr(s+'chainResult',0);
      try{query(cls,h,s,s,53);assert.equal(rd(s+'chainResult'),7,'native chained caption count');}
      finally{api('SetWindowLong'+s,h,-4,old);wr(s+'mode',0);}
    });
  }
  for(const s of ['A','W'])for(const text of ['','caf\xe9']) {
    const h=create(addr('class'+s),0,s,str(text,s==='W'));
    // A real registered procedure forwards this query to the matching default.
    wr(s+'mode',4);
    for(const q of ['A','W'])check(q+' default '+s+' caption '+JSON.stringify(text),()=>query('default',h,q,s,text.length));
    wr(s+'mode',0);
  }
  for(const s of ['A','W'])for(const h of [0,0x7bad1234,0x7bad1235,0xffffffff])check(s+' absent '+h,()=>{
    const counts=['A','W'].map(p=>rd(p+'count'));query('absent',h,s,null,0);
    assert.deepEqual(['A','W'].map(p=>rd(p+'count')),counts);
  });
  const noProc=create(addr('classA'));
  api('SetWindowLongA',noProc,-4,0);
  for(const s of ['A','W'])check(s+' live zero procedure keeps caption fallback',()=>query('zero proc',noProc,s,null,7));
  const mirror=0x6bad1234;
  renderer.createWindow(mirror,0x90000000,0,0,90,40,'Host caption',0);
  for(const s of ['A','W'])check(s+' renderer-only caption fallback preserved',()=>query('host-only',mirror,s,null,12));
  assert.equal(api('DestroyWindow',mirror),1);
  for(const s of ['A','W'])check(s+' target destroys itself during query',()=>{
    const h=create(addr('class'+s),roots[s],s);wr(s+'result',97);wr(s+'mode',2);wr(s+'target',h);
    const n=rd(s+'count');assert.equal(api('GetWindowTextLength'+s,h),97);
    assert.equal(rd(s+'count'),n+1);assert.equal(rd(s+'nestedResult'),1);assert.equal(e.wnd_lookup_live(h),0);
    query('destroyed',h,s,null,0);assert.equal(rd(s+'count'),n+1);
    const replacement=create(addr('class'+s),roots[s],s);assert.notEqual(h,replacement);query('reused slot',h,s,null,0);
  });
  for(const s of ['A','W'])check(s+' query destroys another window without losing outer answer',()=>{
    const h=create(addr('class'+s),roots[s],s),other=create(addr('class'+s),roots[s],s);
    wr(s+'result',101);wr(s+'mode',2);wr(s+'target',other);const n=rd(s+'count');
    assert.equal(api('GetWindowTextLength'+s,h),101);assert.equal(rd(s+'count'),n+1);
    assert.equal(e.wnd_lookup_live(h),1);assert.equal(e.wnd_lookup_live(other),0);
    query('after other destruction',h,s,s,101);query('other destroyed',other,s,null,0);
  });
  for(const s of ['A','W'])check(s+' numeric HWND reuse observes the new procedure lifetime',()=>{
    const h=create(addr('class'+s),roots[s],s),generation=e.wnd_lookup_generation(h);
    assert.equal(api('DestroyWindow',h),1);const next=e.get_hwnd_base();e.set_hwnd_base(h);
    let replacement;try{replacement=create(addr('class'+s),roots[s],s);}finally{e.set_hwnd_base(next);}
    assert.equal(replacement,h);assert.notEqual(e.wnd_lookup_generation(h),generation);
    wr(s+'mode',0);wr(s+'result',113);query('new lifetime',h,s,s,113);
    assert.equal(api('DestroyWindow',h),1);query('reused then destroyed',h,s,null,0);
  });
  check('retired row with lingering renderer publication cannot call old procedure',()=>{
    const h=create(addr('classA')),nested=alloc(stackSize);let seen=0,reentryError;
    onRetire=target=>{if(target!==h)return;onRetire=null;assert.equal(e.wnd_lookup_retired(h),1);assert(renderer.windows[h]);
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
      const outer=[stackBase,stack],continued=rd('continued'),counts=['A','W'].map(s=>rd(s+'count'));
      stackBase=nested;stack=nested+stackSize-4096;
      try{for(const s of ['A','W'])query('retired',h,s,null,0);assert.deepEqual(['A','W'].map(s=>rd(s+'count')),counts);seen++;}
      catch(error){reentryError=error;}
      finally{[stackBase,stack]=outer;wr('continued',continued);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',h),1);if(reentryError)throw reentryError;assert.equal(seen,1);}finally{onRetire=null;}
  });
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath) {
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));
    e.set_esp(stack);const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,
      {maxBlocks:100000,requireCompletion:true,strictReturn:true});loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const h=create(str('RichEdit20A'),roots.A);assert.equal(e.ctrl_get_class(h),0,'authentic native DLL procedure');
    const text='Native document is longer than caption',source=str(text),dest=alloc(256);
    assert.notEqual(api('SendMessageA',h,12,0,source),0);
    assert.equal(api('DefWindowProcA',h,12,0,addr('caption')),1);
    assert.equal(api('SendMessageA',h,13,256,dest),text.length);
    assert.deepEqual(Buffer.from(raw(dest,text.length+1)),Buffer.from(text+'\0','latin1'));
    assert.equal(hostCtx._windowText.get(h),'Caption','separate caption');raw(source,text.length).fill(0x58);
    for(const s of ['A','W'])check(s+' authentic RichEdit document differs from caption',()=>query('native',h,s,null,text.length));
    assert.notEqual(api('SendMessageA',h,12,0,0),0);
    for(const s of ['A','W'])check(s+' authentic RichEdit empty document with nonempty caption',()=>query('native empty',h,s,null,0));
    assert.equal(api('DestroyWindow',h),1);
    const unloaded=loader.drainDllUnload({exports:e,memoryBuffer:memory.buffer,log:console.log,
      onLoadLibraryYield:ex=>ex.get_yield_reason()===5&&loader.serviceDllUnload({exports:ex,memoryBuffer:memory.buffer,log:console.log})},loaded.loadAddr);
    assert(!unloaded.terminal);assert.equal(e.get_dll_index(loaded.loadAddr),-1);
  } else console.log('SKIP optional authentic RichEdit: set WINE_TEST_RICHED20');
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  for(const s of ['A','W'])assert.equal(api('UnregisterClass'+s,addr('class'+s),0x400000),1);
  assert.equal(Object.keys(renderer.windows).length,0);
  for(const [pc,b]of images)assert.deepEqual(Buffer.from(raw(pc,b.length)),b,'guest code unchanged');
  for(const a of allocations.reverse())e.guest_free(a);
  if(hostCtx.stopAudio)hostCtx.stopAudio();
  const win16Cases=await win16(bytes);
  const summary={cases,calls,win16Cases,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public GetWindowTextLength');
})().catch(error=>{console.error(error);process.exitCode=1;});

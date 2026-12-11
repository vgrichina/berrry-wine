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
 'GetDlgItemInt','GetDlgItemTextA','GetDlgItemTextW','GetDlgItem','GetDlgCtrlID','IsWindowUnicode','DefWindowProcA','DefWindowProcW','SetWindowLongA','SetWindowLongW',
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
  p.loadEax(n('mode'));for(const [v,l]of [[1,'nested'],[2,'destroy'],[3,'chain'],[4,'default'],[5,'replace'],[6,'integer'],[7,'refuse'],[8,'incomplete']]){p.cmpEax(v);p.jz(s+l);}p.jmp(s+'copy');
  p.label(s+'nested');p.movEax(0);p.storeEax(n('mode'));p.loadEax(n('nestedSource'));p.storeEax(n('source'));
  p.push(64);p.pushMem(n('nestedBuffer'));p.pushMem(n('nestedID'));p.pushMem(n('nestedParent'));emit(0xff,0x15);abs('nestedEntry');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'integer');p.movEax(0);p.storeEax(n('mode'));p.loadEax(n('nestedSource'));p.storeEax(n('source'));
  p.push(1);p.pushMem(n('nestedBuffer'));p.pushMem(n('nestedID'));p.pushMem(n('nestedParent'));p.callImport('GetDlgItemInt');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'incomplete');p.jmp(s+'incomplete');
  p.label(s+'refuse');p.movEax(0);p.jmp(s+'restore');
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
 // Real USER.94 Pascal SetDlgItemInt, with independent USER.93 reads.
 for(const [index,value,sign]of [[0,0,1],[1,0xffff,1],[2,0xffff,0],[3,0x8000,1]]){
  emit(0xff,0x76,14);push(7);push(value);push(sign);api(94);save(4+index*2);
  emit(0xff,0x76,14);push(7);emit(0x1e);push(0x100+index*32);push(32);api(93);save(0x40+index*2);
  emit(0xc7,0x06);word(0x300+index*8);word(0xbeef);
  emit(0xc7,0x06);word(0x302+index*8);word(0xa7a7);
  emit(0xc7,0x06);word(0x304+index*8);word(0xcafe);
  emit(0xff,0x76,14);push(7);emit(0x1e);push(0x302+index*8);push(sign);api(95);save(0x60+index*2);
 }
 emit(0xff,0x76,14);push(999);push(42);push(1);api(94);save(0x48);
 emit(0x8b,0xc4);save(0x22);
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
 // Preserve the existing win16_coord(0x8000) CW_USEDEFAULT sentinel widening.
 // This is an emulator compatibility control, not a Windows numeric claim.
 for(const [index,text]of ['0','-1','65535','-2147483648'].entries()){
  assert.equal(get(4+index*2),0,'existing Win16 VOID result');assert.equal(get(0x40+index*2),text.length);
  assert.equal(Buffer.from(Array.from({length:text.length+1},(_,i)=>e.guest_read8(data+0x100+index*32+i))).toString(),text+'\0');
 }assert.equal(get(0x48),0);
 for(const [index,value]of [0,65535,65535,0].entries()){assert.equal(get(0x60+index*2),value);assert.equal(get(0x300+index*8),0xbeef);assert.equal(get(0x302+index*8),1);assert.equal(get(0x304+index*8),0xcafe);}
 assert.equal(get(0x20),get(0x22),'USER.94 Pascal stack');assert.equal(get(0x30),get(0x32),'modal far stack');
 assert.deepEqual([get(0x34),get(0x36),get(0x38)],[0x5a5a,0x6b6b,0x7c7c]);
 assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
 if(hostCtx.stopAudio)hostCtx.stopAudio();console.log('PASS actual NE USER.95 UINT/WORD translated output, independent USER.94/93 controls, Pascal frames and teardown');
}

(async()=>{
  const moduleFile=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=moduleFile?fs.readFileSync(moduleFile):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));
  if(process.argv.includes('--win16'))return win16(bytes);
  const effects=[],cases=[],allocations=[],images=[],live=[];
  let inGuestCall=false,onRetire,stackBase,stack,stackSize=262144,calls=0,lastHeapDelta;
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
    inGuestCall=true;const heapBefore=[0,1].map(i=>e.heap_stat(i));
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
    lastHeapDelta=[0,1].map((i)=>Number(e.heap_stat(i)-heapBefore[i]));
    assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4,'exact stdcall ESP');assert.equal(rd('continued'),1,'guest continuation');
    assert.deepEqual(['ebx','ebp','esi','edi'].map(r=>e['get_'+r]()>>>0),
      [0x12345678,0x23456789,0x3456789a,0x456789ab],'nonvolatile registers');
    assert.equal(e.get_sync_msg_depth(),0);
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    assert(raw(stack+4,4092).every(b=>b===0xa5),'upper stack perimeter');
    inGuestCall=false;calls++;return e.get_eax()>>>0;
  }
  const api=(n,...a)=>call(rd(p.iat.get(n)),...a);
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){if(inGuestCall)throw error;cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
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
  const refusal=process.argv.find(a=>a.startsWith('--acquire-refusal='));
  if(refusal){
    const s=refusal.split('=')[1];assert(['A','W'].includes(s));const output=alloc(64);
    raw(output,64).fill(0xa7);wr(s+'mode',0);wr(s+'source',str('123',s==='W'));
    for(let i=0;i<63;i++)e.test_arena_depth_enter();
    const token=e.null_diag_token(),count=rd(s+'count');
    assert.throws(()=>api('GetDlgItemInt',roots[s],ids.get(children[s]),output+16,1),WebAssembly.RuntimeError);
    assert.equal(rd('continued'),0);assert(raw(output,64).every(v=>v===0xa7));assert.equal(rd(s+'count'),count,'no procedure on refused invocation');
    assert.equal(e.null_diag_token(),token,'no replacement invocation');assert.equal(e.get_sync_msg_depth(),63);
    console.log('PASS '+s+' full production invocation capacity refuses before callback/output/continuation; process scope closes');return;
  }
  const incomplete=process.argv.find(a=>a.startsWith('--incomplete='));
  if(incomplete){
    const s=incomplete.split('=')[1];assert(['A','W'].includes(s));
    const output=alloc(64);raw(output,64).fill(0xa7);wr(s+'mode',8);wr(s+'source',str('123',s==='W'));
    const count=rd(s+'count'),stats=[0,1].map(i=>e.heap_stat(i));
    assert.throws(()=>api('GetDlgItemInt',roots[s],ids.get(children[s]),output+16,1),WebAssembly.RuntimeError,'incomplete callback must trap');
    assert.equal(rd('continued'),0,'no caller continuation');assert(raw(output,64).every(v=>v===0xa7),'no translated output');
    assert.equal(rd(s+'count'),count+1,'real procedure entered once');
    const delta=[0,1].map(i=>Number(e.heap_stat(i)-stats[i]));
    assert.deepEqual(delta,s==='A'?[3,0]:[2,0],'live output allocations retained until process closes');
    console.log('PASS '+s+' bounded incomplete callback: no parse/free/translated output/continuation; process scope closes');return;
  }
  const dest=alloc(4096),nested=alloc(4096),translated=alloc(64);
  function integer(h,value,ok,{sign=1,nullp=false,proc=null,count=proc?1:0,parent=parents.get(h),id=ids.get(h),unchanged=true}={}) {
    raw(translated,64).fill(0xa7);const before=state(),beforeCount=proc?rd(proc+'count'):0;
    const source=proc?rd(proc+'source'):0,sourceBytes=source?Buffer.from(raw(source,32)):null;
    effects.length=0;
    assert.equal(api('GetDlgItemInt',parent,id,nullp?0:translated+16,sign),value>>>0,'literal integer result');
    const expected=Buffer.alloc(64,0xa7);if(!nullp)expected.writeUInt32LE(ok,16);
    assert.deepEqual(Buffer.from(raw(translated,64)),expected,'one BOOL output; complete surrounding perimeter');
    if(proc){if(count===null)assert(rd(proc+'count')>beforeCount,'WM_GETTEXT owns long document');else assert.equal(rd(proc+'count'),beforeCount+count,'exact WM_GETTEXT callbacks');
      if(count===1){const args=Array.from({length:4},(_,i)=>rd(addr(proc+'args')+i*4));
        assert.deepEqual(args.slice(0,2),[h,13]);assert(args[2]>11,'decimal boundaries fit');
        assert(args[3]&&args[3]!==translated+16,'separate allocated retrieval buffer');}}
    assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
    if(sourceBytes)assert.deepEqual(Buffer.from(raw(source,32)),sourceBytes,'control document retained');
    if(unchanged){assert.deepEqual(effects,[]);assert.deepEqual(state(),before,'query retains titles/paint/window metadata');}
  }
  // Public matching message reads prove that the real x86 controls own 123,
  // independently of the caption and independently of GetDlgItemInt.
  for(const s of ['A','W'])check(s+' public CreateWindow/controlID/GetDlgItem/WM_GETTEXT owns 123 unlike Cap',()=>{
    wr(s+'source',str('123',s==='W'));raw(dest,4096).fill(0xa7);
    assert.equal(api('SendMessage'+s,children[s],13,100,dest+16),3);
    assert.deepEqual(Buffer.from(raw(dest+16,s==='W'?8:4)),Buffer.from('123\0',s==='W'?'utf16le':'latin1'));
    assert.equal(api('SendMessage'+s,children[s],0x401,0,0),0x13572468,'independent ordinary message');
  });
  const numeric=[['123',1,123,1],['0',1,0,1],['0',0,0,1],['-42',1,-42,1],['-2147483648',1,0x80000000,1],
    ['2147483647',1,2147483647,1],['2147483648',1,0,0],['4294967295',0,0xffffffff,1],['4294967296',0,0,0],
    ['9999999999999999999999999999999999999999',1,0,0],['9999999999999999999999999999999999999999',0,0,0],
    ['   123tail',1,123,1],['  -42tail',1,-42,1],['',1,0,0],['word',1,0,0],['-42',0,0,0],[' '.repeat(256)+'123',1,123,1],['0'.repeat(256)+'42',1,42,1]];
  for(const s of ['A','W'])for(const [text,sign,value,ok]of numeric)for(const nullp of [false,true])check(s+' owned '+JSON.stringify(text)+' sign '+sign+' translated '+!nullp,()=>{
    wr(s+'mode',0);wr(s+'source',str(text,s==='W'));integer(children[s],value,ok,{sign,nullp,proc:s,count:text.length>62?null:1});
  });
  // Independent builtins keep all established decimal/parser oracles live.
  for(const cls of ['EDIT','BUTTON','STATIC','RichEdit20A'])for(const s of ['A','W']){
    const h=create(str(cls,s==='W'),roots[s],s);
    for(const [text,sign,value,ok]of numeric)check(s+' builtin '+cls+' '+JSON.stringify(text)+' sign '+sign,()=>{
      const source=str(text,s==='W');assert.notEqual(api('CallWindowProc'+s,api('GetWindowLongW',h,-4),h,12,0,source),0);
      integer(h,value,ok,{sign});
    });
  }
  for(const s of ['A','W']){
    for(const caption of ['123','0','-42'])check(s+' default forwarding numeric caption '+caption,()=>{
      const h=create(addr('class'+s),roots[s],s,str(caption,s==='W'));wr(s+'mode',4);
      integer(h,Number(caption),1,{proc:s});wr(s+'mode',0);
    });
    check(s+' completed callback refusal leaves empty text/translated FALSE',()=>{
      wr(s+'mode',7);wr(s+'source',str('123',s==='W'));integer(children[s],0,0,{proc:s});wr(s+'mode',0);
      assert.deepEqual(lastHeapDelta,s==='W'?[1,1]:[2,2],'completed invocation allocations balanced');
    });
    for(const mode of [1,6])for(const same of [true,false])check(s+' nested '+(mode===1?'text':'integer')+' query '+(same?'same':'other')+' child',()=>{
      const h=children[s],other=same?h:create(addr('class'+s),roots[s],s);
      wr(s+'source',str('123',s==='W'));wr(s+'nestedSource',str('42',s==='W'));
      raw(nested,4096).fill(0xb7);wr(s+'nestedBuffer',nested+16);wr(s+'nestedParent',roots[s]);wr(s+'nestedID',ids.get(other));
      wr(s+'nestedEntry',rd(p.iat.get('GetDlgItemText'+s)));wr(s+'mode',mode);
      integer(h,123,1,{proc:s,count:2});assert.equal(rd(s+'nestedResult'),mode===1?2:42);
      const b=mode===1?Buffer.from('42\0',s==='W'?'utf16le':'latin1'):Buffer.from([1,0,0,0]);
      assert.deepEqual(Buffer.from(raw(nested+16,b.length)),b);assert(raw(nested,16).every(v=>v===0xb7));assert(raw(nested+16+b.length,4096-16-b.length).every(v=>v===0xb7));
    });
    for(const same of [true,false])check(s+' callback destroys '+(same?'self':'sibling')+' after acquiring output',()=>{
      const h=create(addr('class'+s),roots[s],s),other=same?h:create(addr('class'+s),roots[s],s);
      wr(s+'source',str('123',s==='W'));wr(s+'mode',2);wr(s+'target',other);
      integer(h,123,1,{proc:s,unchanged:false});assert.equal(rd(s+'nestedResult'),1);
      integer(other,0,0);
    });
    check(s+' repeated completed retrieval frees only invocation storage',()=>{
      wr(s+'source',str('123',s==='W'));wr(s+'mode',0);
      for(let i=0;i<8;i++){integer(children[s],123,1,{proc:s});assert.deepEqual(lastHeapDelta,s==='W'?[1,1]:[2,2]);}
    });
    for(const caption of ['',null])check(s+' owned text independent of empty/NULL caption '+caption,()=>{
      const h=create(addr('class'+s),roots[s],s,caption===null?0:str('',s==='W'));wr(s+'source',str('123',s==='W'));integer(h,123,1,{proc:s});
    });
  }
  for(const parent of [0,0x7bad1234,roots.A])for(const nullp of [false,true])check('missing target '+parent+' NULLtranslated '+nullp,()=>integer(0,0,0,{parent,id:999999,nullp}));
  check('NULL parent ID0 excludes unrelated top-level control',()=>{
    create(addr('classA'),0,'A',str('123'),0);wr('Asource',str('123'));integer(0,0,0,{parent:0,id:0});
  });
  for(const which of ['child','parent'])check('retired '+which+' remains host-published during real teardown',()=>{
    const parent=create(addr('classA')),h=create(addr('classA'),parent),target=which==='child'?h:parent;
    const nestedStack=alloc(stackSize);let seen=0,reentryError;
    onRetire=hwnd=>{if(hwnd!==target)return;onRetire=null;
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
      const outer=[stackBase,stack],continued=rd('continued'),counts=['A','W'].map(s=>rd(s+'count'));
      stackBase=nestedStack;stack=nestedStack+stackSize-4096;
      try{assert.equal(e.wnd_lookup_retired(target),1);assert(renderer.windows[target]);integer(h,0,0);
        assert.deepEqual(['A','W'].map(s=>rd(s+'count')),counts);seen++;}
      catch(error){reentryError=error;}finally{[stackBase,stack]=outer;wr('continued',continued);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',target),1);if(reentryError)throw reentryError;assert.equal(seen,1);integer(h,0,0);}finally{onRetire=null;}
  });
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath){
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));
    e.set_esp(stack);const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});
    loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const h=create(str('RichEdit20A'),roots.A);assert.equal(e.ctrl_get_class(h),0,'authentic native DLL procedure');
    const nativeProc=api('GetWindowLongW',h,-4),imageSize=dll.readUInt32LE(dll.readUInt32LE(0x3c)+80);
    assert(nativeProc>=loaded.loadAddr&&nativeProc<loaded.loadAddr+imageSize,'WNDPROC inside native DLL');
    for(const [text,sign,value,ok]of numeric)check('actual native RichEdit owned '+JSON.stringify(text)+' sign '+sign,()=>{
      const source=str(text);assert.notEqual(api('SendMessageA',h,12,0,source),0);
      assert.equal(api('DefWindowProcA',h,12,0,addr('caption')),1);raw(source,text.length).fill(0x58);
      raw(dest,4096).fill(0xa7);assert.equal(api('SendMessageA',h,13,4096,dest+16),text.length);
      assert.deepEqual(Buffer.from(raw(dest+16,text.length+1)),Buffer.from(text+'\0'));
      integer(h,value,ok,{sign});
    });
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
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public GetDlgItemInt');
})().catch(error=>{console.error(error);process.exitCode=1;});

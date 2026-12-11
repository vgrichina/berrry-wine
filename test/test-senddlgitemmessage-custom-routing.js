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
 'SendDlgItemMessageA','SendDlgItemMessageW','GetDlgItemInt','GetDlgItemTextA','GetDlgItemTextW','GetDlgItem','GetDlgCtrlID','IsWindowUnicode','DefWindowProcA','DefWindowProcW','SetWindowLongA','SetWindowLongW',
 'CallWindowProcA','CallWindowProcW','GetWindowLongW','SendMessageA','SendMessageW','DestroyWindow','UnregisterClassA','UnregisterClassW'];
 const p=new MiniPe({imports:{'USER32.dll':names}});
 p.data('caption','Cap');p.data('captionW',Buffer.from('Cap\0','utf16le'));p.data('continued',4);
 for(const s of ['A','W']){
  p.data('class'+s,s==='A'?'TextGuestA':Buffer.from('TextGuestW\0','utf16le'));
  p.data('wc'+s,48);p.dataLabel('wc'+s,8,'proc'+s);
  const wc=p.blobs.find(b=>b.at===p.addr('wc'+s)-0x401000).bytes;
  wc.writeUInt32LE(48,0);wc.writeUInt32LE(0x400000,20);wc.writeUInt32LE(p.addr('class'+s),40);
  for(const n of ['count','source','mode','target','nestedSource','nestedResult','nestedEntry','nestedBuffer','nestedParent','nestedID','oldProc','replacement','ordinary','answer','setCount','setWord'])p.data(s+n,4);
  p.data(s+'args',16);p.data('proc'+s+'Ptr',4);p.dataLabel('proc'+s+'Ptr',0,'proc'+s);
 }
 p.label('entry');p.ret();
 for(const s of ['A','W']){
  const n=x=>s+x,emit=(...b)=>p._b(...b),abs=x=>p._d(p.addr(n(x)));
  p.label('proc'+s);p.cmpArg(8,12);p.jz(s+'set');p.cmpArg(8,0x401);p.jz(s+'text');p.cmpArg(8,13);p.jz(s+'text');p.cmpArg(8,0x401);p.jz(s+'ordinaryMessage');p.jmpImport('DefWindowProc'+s);
  p.label(s+'set');p.incMem(n('setCount'));emit(0x8b,0x44,0x24,16,0x8b,0x00);p.storeEax(n('setWord'));p.movEax(1);p.ret(16);
  p.label(s+'ordinaryMessage');p.incMem(n('ordinary'));p.movEax(0x13572468);p.ret(16);
  p.label(s+'text');p.incMem(n('count'));
  for(let i=0;i<4;i++){emit(0x8b,0x44,0x24,4+i*4);p.storeEax(p.addr(n('args'))+i*4);}
  // EBP anchors the original callback args; source is invocation-local across reentry.
  emit(0x55,0x89,0xe5,0x56,0x57,0x53);p.pushMem(n('source'));
  p.loadEax(n('mode'));for(const [v,l]of [[1,'nested'],[2,'destroy'],[3,'chain'],[4,'default'],[5,'replace'],[6,'integer'],[7,'refuse'],[8,'incomplete']]){p.cmpEax(v);p.jz(s+l);}p.jmp(s+'copy');
  p.label(s+'nested');p.movEax(0);p.storeEax(n('mode'));p.loadEax(n('nestedSource'));p.storeEax(n('source'));
  p.pushMem(n('nestedBuffer'));p.push(0xdeadbeef);p.push(0x401);p.pushMem(n('nestedID'));p.pushMem(n('nestedParent'));emit(0xff,0x15);abs('nestedEntry');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'integer');p.movEax(0);p.storeEax(n('mode'));p.loadEax(n('nestedSource'));p.storeEax(n('source'));
  p.push(1);p.pushMem(n('nestedBuffer'));p.pushMem(n('nestedID'));p.pushMem(n('nestedParent'));p.callImport('GetDlgItemInt');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'incomplete');p.jmp(s+'incomplete');
  p.label(s+'refuse');p.movEax(0);p.jmp(s+'restore');
  p.label(s+'destroy');p.movEax(0);p.storeEax(n('mode'));p.pushMem(n('target'));p.callImport('DestroyWindow');p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'replace');p.movEax(0);p.storeEax(n('mode'));p.pushMem(n('replacement'));p.push(-4);emit(0xff,0x75,8);p.callImport('SetWindowLong'+s);p.storeEax(n('nestedResult'));p.jmp(s+'copy');
  p.label(s+'chain');for(const off of [20,16,12,8])emit(0xff,0x75,off);p.pushMem(n('oldProc'));p.callImport('CallWindowProc'+s);p.jmp(s+'restore');
  p.label(s+'default');for(const off of [20,16,12,8])emit(0xff,0x75,off);p.callImport('DefWindowProc'+s);p.jmp(s+'restore');
  p.label(s+'copy');emit(0x83,0x7d,12,0x0d);p.jz(s+'copyText');p.loadEax(n('answer'));p.jmp(s+'restore');p.label(s+'copyText');emit(0x5e,0x8b,0x7d,20,0x8b,0x4d,16,0x31,0xc0,0x85,0xc9);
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
 esword(16,8);esword(18,8);esword(20,64);esword(22,20);esword(24,7);esword(28,0x5000);esword(26,3);esbyte(30,0x80);
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x30);
 emit(0x1e,0xff,0x36,0,0);push(0);ptr('dialog');api(218);save(2);
 emit(0x8b,0xc4);save(0x32);emit(0x89,0x1e,0x34,0,0x89,0x36,0x36,0,0x89,0x3e,0x38,0);
 emit(0xc7,0x06,0x7e,0,0x0d,0x60,0xeb,0xfe);
 labels.dialog=c.length;emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
 emit(0x81,0x7e,12,0x10,1,0x74,3,0xe9);const skip=c.length;word(0);
 emit(0x8b,0xc4);save(0x20);
 // USER.101 Pascal native BUTTON messages: preserve Win16 renumbering.
 for(const [index,msg,wp,id]of [[0,0x401,1,7],[1,0x400,0,7],[2,0x401,0,7],[3,0x400,0,7],[4,0x401,1,999]]){
  emit(0xff,0x76,14);push(id);push(msg);push(wp);push(0);push(0);api(101);save(4+index*4);
  emit(0x89,0x16);word(6+index*4);
 }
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
 assert.equal(get(8),1,'USER.101 BM_GETCHECK after set');assert.equal(get(10),0,'DX high result');
 assert.equal(get(16),0,'USER.101 BM_GETCHECK after clear');assert.equal(get(18),0);
 assert.equal(get(20),0,'missing ID');assert.equal(get(22),0);
 assert.equal(get(0x20),get(0x22),'USER.101 Pascal stack');assert.equal(get(0x30),get(0x32),'modal far stack');
 assert.deepEqual([get(0x34),get(0x36),get(0x38)],[0x5a5a,0x6b6b,0x7c7c]);
 assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
 if(hostCtx.stopAudio)hostCtx.stopAudio();console.log('PASS actual NE USER.101 native control message renumbering, DX:AX, Pascal stack/registers and teardown');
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
      for(const name of ['set_window_text','invalidate_rect','invalidate_frame','send_ctrl_msg']) {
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
  const check=(name,fn)=>{if(process.env.WINE_TEST_FILTER&&!name.includes(process.env.WINE_TEST_FILTER))return;try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){if(inGuestCall)throw error;cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  const state=()=>({regions:Object.fromEntries(['WND_RECORDS','TITLE_TABLE','NC_FLAGS','PAINT_FLAGS'].map(n=>
    [n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
    titles:Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).map(h=>{
      const a=e.wnd_lookup_title(h);let n=0;if(a)while(new Uint8Array(memory.buffer)[a+n])n++;
      return[h,a,a?Buffer.from(memory.buffer,a,n).toString('hex'):''];}),
    text:[...hostCtx._windowText],windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.title,w.style,w.visible])});
  let nextID=700;
  const ids=new Map(),parents=new Map();
  const create=(cls,parent=0,s='A',title=addr(s==='A'?'caption':'captionW'),id=nextID++,unique=true)=>{
    const h=api('CreateWindowEx'+s,0,cls,title,parent?0x50000000:0x90000000,0,0,90,40,parent,id,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.push(h);ids.set(h,id);parents.set(h,parent);
    if(parent){if(unique)assert.equal(api('GetDlgItem',parent,id),h);assert.equal(api('GetDlgCtrlID',h),id);}
    return h;
  };
  for(const s of ['A','W'])assert(api('RegisterClassEx'+s,addr('wc'+s)));
  const roots={A:create(addr('classA')),W:create(addr('classW'),0,'W')};
  const children={A:create(addr('classA'),roots.A),W:create(addr('classW'),roots.W,'W')};
  for(const s of ['A','W'])assert.equal(api('IsWindowUnicode',children[s]),+(s==='W'));
  if(process.argv.includes('--incomplete')||process.argv.includes('--acquire-refusal')){
    const refused=process.argv.includes('--acquire-refusal'),out=alloc(128);
    raw(out,128).fill(0xa7);wr('Wsource',str('Owned',true));wr('Wmode',refused?0:8);
    if(refused)for(let i=0;i<63;i++)e.test_arena_depth_enter();
    const count=rd('Wcount'),token=e.null_diag_token();
    assert.throws(()=>api('SendDlgItemMessageA',roots.W,ids.get(children.W),13,32,out+16),WebAssembly.RuntimeError);
    assert.equal(rd('continued'),0,'no caller continuation on refused/incomplete converted send');
    assert(raw(out,128).every(x=>x===0xa7),'no copy before completed send');
    assert.equal(rd('Wcount'),count+(refused?0:1),'exact callback admission');
    if(refused){assert.equal(e.null_diag_token(),token);assert.equal(e.get_sync_msg_depth(),63);}
    if(hostCtx.stopAudio)hostCtx.stopAudio();
    console.log('PASS dialog ANSI-to-Unicode '+(refused?'invocation-capacity refusal':'incomplete callback completion guard')+'; terminal process scope, no VM reuse');return;
  }

  const dest=alloc(4096),nested=alloc(4096);
  const dlg=(s,h,msg,wp,lp)=>api('SendDlgItemMessage'+s,parents.get(h),ids.get(h),msg,wp,lp);
  const setAnswer=s=>{wr(s+'mode',0);wr(s+'answer',0x89abcdef);};
  // Direct SendMessage controls run independently before the dialog wrappers.
  for(const s of ['A','W'])check(s+' independent direct sender scalar and owned text',()=>{
    setAnswer(s);wr(s+'source',str('Owned',s==='W'));const c=rd(s+'count');
    assert.equal(api('SendMessage'+s,children[s],0x401,0xdeadbeef,0xfedcba98),0x89abcdef);
    assert.deepEqual(Array.from({length:4},(_,i)=>rd(addr(s+'args')+i*4)),[children[s],0x401,0xdeadbeef,0xfedcba98]);
    assert.equal(rd(s+'count'),c+1);raw(dest,4096).fill(0xa7);
    assert.equal(api('SendMessage'+s,children[s],13,32,dest+16),5);
    assert.deepEqual(Buffer.from(raw(dest+16,s==='W'?12:6)),Buffer.from('Owned\0',s==='W'?'utf16le':'latin1'));
  });
  // Existing real progress must work before the synthetic fallback is removed.
  const progress=create(str('msctls_progress32'),roots.A);
  check('ordinary existing real progress direct then dialog public messages',()=>{
    for(const entry of ['SendMessageA','SendDlgItemMessageA','SendDlgItemMessageW']){
      const send=(m,w,l)=>entry==='SendMessageA'?api(entry,progress,m,w,l):api(entry,roots.A,ids.get(progress),m,w,l);
      assert.equal(send(0x401,0,100<<16),100<<16);
      send(0x402,0,0);
      assert.equal(send(0x402,37,0),0,'PBM_SETPOS previous position');
      assert.equal(send(0x403,5,0),37,'PBM_DELTAPOS previous position');
      assert.equal(send(0x402,0,0),42,'real progress retains updated position');
    }
  });
  for(const s of ['A','W'])for(const result of [0,0x12345678,0x80000000,0xffffffff])check(s+' dialog opaque scalar result '+result,()=>{
    wr(s+'mode',0);wr(s+'answer',result);const count=rd(s+'count');
    assert.equal(dlg(s,children[s],0x401,0xdeadbeef,0xfedcba98),result);
    assert.equal(rd(s+'count'),count+1,'exact custom callback count');
    assert.deepEqual(Array.from({length:4},(_,i)=>rd(addr(s+'args')+i*4)),[children[s],0x401,0xdeadbeef,0xfedcba98]);
  });
  for(const s of ['A','W'])for(const capacity of [0,1,4,32])check(s+' dialog matching custom WM_GETTEXT capacity '+capacity,()=>{
    wr(s+'mode',0);wr(s+'source',str('Owned',s==='W'));raw(dest,4096).fill(0xa7);
    const count=rd(s+'count'),n=capacity?Math.min(5,capacity-1):0;
    assert.equal(dlg(s,children[s],13,capacity,dest+16),n);
    assert.equal(rd(s+'count'),count+1);
    const expected=Buffer.alloc(4096,0xa7);if(capacity)Buffer.from('Owned'.slice(0,n)+'\0',s==='W'?'utf16le':'latin1').copy(expected,16);
    assert.deepEqual(Buffer.from(raw(dest,4096)),expected,'complete valid buffer perimeter');
  });
  for(const target of ['A','W'])for(const caller of ['A','W'])check(caller+' dialog custom '+target+' WM_SETTEXT retained direct encoding',()=>{
    const input=str('Qé',caller==='W'),c=rd(target+'setCount');
    assert.equal(api('SendMessage'+caller,children[target],12,0,input),1);
    // Current W-to-custom-A sends retain WCHAR input: preserving that route
    // is a compatibility control, not a new mixed-encoding translation claim.
    const word=target==='W'||caller==='W'?0x00e90051:0x0000e951;
    assert.equal(rd(target+'setWord'),word);
    assert.equal(dlg(caller,children[target],12,0,input),1);
    assert.equal(rd(target+'setCount'),c+2);
    assert.equal(rd(target+'setWord'),word);
  });
  // ANSI -> Unicode read conversion is an existing sender contract.
  check('A dialog Unicode custom WM_GETTEXT owned conversion',()=>{
    wr('Wmode',0);wr('Wsource',str('Owned',true));raw(dest,4096).fill(0xa7);
    assert.equal(dlg('A',children.W,13,32,dest+16),5);
    assert.deepEqual(Buffer.from(raw(dest+16,6)),Buffer.from('Owned\0'));
    assert(raw(dest+22,4096-22).every(x=>x===0xa7));
  });
  for(const s of ['A','W'])for(const cls of ['EDIT','BUTTON','STATIC','RichEdit20A']){
    const h=create(str(cls,s==='W'),roots[s],s);
    for(const caller of ['A','W'])check(caller+' builtin '+s+' '+cls+' text stock boundary',()=>{
      const text='Stock é',source=str(text,caller==='W');
      assert.equal(dlg(caller,h,12,0,source),1);
      for(const entry of ['SendMessage'+caller,'SendDlgItemMessage'+caller]){
        raw(dest,4096).fill(0xa7);
        assert.equal(entry.startsWith('SendDlg')?dlg(caller,h,13,32,dest+16):api(entry,h,13,32,dest+16),text.length);
        const b=Buffer.from(text+'\0',caller==='W'?'utf16le':'latin1');
        assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b);
        assert(raw(dest,16).every(x=>x===0xa7));assert(raw(dest+16+b.length,4096-16-b.length).every(x=>x===0xa7));
      }
    });
    check(s+' subclass '+cls+' exact native chain',()=>{
      const old=api('SetWindowLong'+s,h,-4,rd('proc'+s+'Ptr'));wr(s+'oldProc',old);
      setAnswer(s);const c=rd(s+'count');assert.equal(dlg(s,h,0x401,0xdeadbeef,0xfedcba98),0x89abcdef);assert.equal(rd(s+'count'),c+1);
      wr(s+'mode',3);raw(dest,4096).fill(0xa7);assert.equal(dlg(s,h,13,32,dest+16),'Stock é'.length);
      assert.deepEqual(Buffer.from(raw(dest+16,s==='W'?16:8)),Buffer.from('Stock é\0',s==='W'?'utf16le':'latin1'));
      api('SetWindowLong'+s,h,-4,old);wr(s+'mode',0);
    });
  }
  for(const s of ['A','W'])for(const same of [true,false])check(s+' nested dialog scalar '+(same?'same':'other')+' control',()=>{
    const h=children[s],other=same?h:create(addr('class'+s),roots[s],s);
    setAnswer(s);wr(s+'nestedEntry',rd(p.iat.get('SendDlgItemMessage'+s)));
    wr(s+'nestedParent',roots[s]);wr(s+'nestedID',ids.get(other));wr(s+'nestedBuffer',0xfedcba98);wr(s+'mode',1);
    const c=rd(s+'count');assert.equal(dlg(s,h,0x401,0xdeadbeef,0xfedcba98),0x89abcdef);
    assert.equal(rd(s+'nestedResult'),0x89abcdef);assert.equal(rd(s+'count'),c+2);
  });
  for(const [caller,s]of [['A','A'],['W','W'],['A','W']])for(const same of [true,false])check(caller+' nested owned '+s+' text '+(same?'same':'other')+' child',()=>{
    const h=children[s],other=same?h:create(addr('class'+s),roots[s],s);
    setAnswer(s);wr(s+'source',str('Outer',s==='W'));wr(s+'nestedSource',str('Inner',s==='W'));
    wr(s+'nestedEntry',rd(p.iat.get('SendDlgItemMessage'+s)));wr(s+'nestedParent',roots[s]);
    wr(s+'nestedID',ids.get(other));wr(s+'nestedBuffer',0xfedcba98);wr(s+'mode',1);
    const c=rd(s+'count');raw(dest,4096).fill(0xa7);
    assert.equal(dlg(caller,h,13,32,dest+16),5);assert.equal(rd(s+'count'),c+2);
    assert.equal(rd(s+'nestedResult'),0x89abcdef);
    const b=Buffer.from('Outer\0',caller==='W'?'utf16le':'latin1');
    assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b,'outer invocation retains its source');
    assert(raw(dest,16).every(x=>x===0xa7));assert(raw(dest+16+b.length,4096-16-b.length).every(x=>x===0xa7));
  });
  for(const s of ['A','W'])check(s+' procedure replacement affects next send only',()=>{
    const h=create(addr('class'+s),roots[s],s),other=s==='A'?'W':'A';
    setAnswer(s);setAnswer(other);wr(other+'answer',0x13572468);wr(s+'replacement',rd('proc'+other+'Ptr'));wr(s+'mode',5);
    assert.equal(dlg(s,h,0x401,0,0),0x89abcdef);assert.equal(rd(s+'nestedResult'),rd('proc'+s+'Ptr'));
    const c=rd(other+'count');assert.equal(dlg(s,h,0x401,0,0),0x13572468);assert.equal(rd(other+'count'),c+1);
  });
  for(const s of ['A','W'])for(const same of [true,false])check(s+' destruction during callback '+(same?'self':'sibling'),()=>{
    const h=create(addr('class'+s),roots[s],s),other=same?h:create(addr('class'+s),roots[s],s);
    setAnswer(s);wr(s+'target',other);wr(s+'mode',2);assert.equal(dlg(s,h,0x401,0,0),0x89abcdef);
    assert.equal(rd(s+'nestedResult'),1);const c=rd(s+'count');assert.equal(dlg(s,other,0x401,0,0),0);assert.equal(rd(s+'count'),c);
  });
  check('different parents same ID and ambiguous ID follow GetDlgItem selection',()=>{
    const a=create(addr('classA'),roots.A,'A',undefined,7777),b=create(addr('classW'),roots.W,'W',undefined,7777);
    setAnswer('A');setAnswer('W');wr('Wanswer',0x13572468);
    assert.equal(dlg('A',a,0x401,0,0),0x89abcdef);assert.equal(dlg('W',b,0x401,0,0),0x13572468);
    create(addr('classW'),roots.A,'W',undefined,7777,false);
    const selected=api('GetDlgItem',roots.A,7777);assert([a,...live.filter(h=>parents.get(h)===roots.A&&ids.get(h)===7777)].includes(selected));
    assert.equal(api('SendDlgItemMessageA',roots.A,7777,0x401,0,0),api('SendMessageA',selected,0x401,0,0));
  });
  for(const s of ['A','W'])for(const parent of [0,0x7bad1234,roots.A])check(s+' missing child no synthetic progress '+parent,()=>{
    effects.length=0;const before=state(),c=['A','W'].map(x=>rd(x+'count'));raw(dest,4096).fill(0xa7);
    assert.equal(api('SendDlgItemMessage'+s,parent,0x7ffe,0x402,37,0),0);
    assert.deepEqual(effects,[]);assert.deepEqual(state(),before);assert.deepEqual(['A','W'].map(x=>rd(x+'count')),c);
    assert.equal(api('SendDlgItemMessage'+s,parent,0x7ffe,13,32,dest+16),0);assert(raw(dest,4096).every(x=>x===0xa7));
  });
  check('NULL parent ID0 excludes existing top-level row',()=>{
    create(addr('classA'),0,'A',undefined,0);setAnswer('A');const c=rd('Acount');
    assert.equal(api('SendDlgItemMessageA',0,0,0x401,0,0),0);assert.equal(rd('Acount'),c);
  });
  for(const s of ['A','W'])for(const which of ['child','parent'])check(s+' retired '+which+' remains published during host teardown',()=>{
    const parent=create(addr('class'+s),0,s),h=create(addr('class'+s),parent,s),target=which==='child'?h:parent;
    const nestedStack=alloc(stackSize);let seen=0,reentryError;
    onRetire=hwnd=>{if(hwnd!==target)return;onRetire=null;
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
      const outer=[stackBase,stack],continued=rd('continued'),counts=['A','W'].map(x=>rd(x+'count'));
      stackBase=nestedStack;stack=nestedStack+stackSize-4096;
      try{assert.equal(e.wnd_lookup_retired(target),1);assert(renderer.windows[target]);assert.equal(dlg(s,h,0x401,0,0),0);
        assert.deepEqual(['A','W'].map(x=>rd(x+'count')),counts);seen++;}
      catch(error){reentryError=error;}finally{[stackBase,stack]=outer;wr('continued',continued);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',target),1);if(reentryError)throw reentryError;assert.equal(seen,1);assert.equal(dlg(s,h,0x401,0,0),0);}finally{onRetire=null;}
  });
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath){
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+hash(dll));
    e.set_esp(stack);const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});
    loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const h=create(str('RichEdit20A'),roots.A);assert.equal(e.ctrl_get_class(h),0);
    const nativeProc=api('GetWindowLongW',h,-4),imageSize=dll.readUInt32LE(dll.readUInt32LE(0x3c)+80);
    assert(nativeProc>=loaded.loadAddr&&nativeProc<loaded.loadAddr+imageSize,'real DLL WNDPROC');
    check('A actual native RichEdit independent document and dialog text',()=>{
      const text='Native document',source=str(text);
      assert.equal(api('SendMessageA',h,12,0,source),1);
      raw(dest,4096).fill(0xa7);assert.equal(api('SendMessageA',h,13,64,dest+16),text.length);
      assert.deepEqual(Buffer.from(raw(dest+16,text.length+1)),Buffer.from(text+'\0'));
      assert.equal(dlg('A',h,12,0,source),1);
      raw(dest,4096).fill(0xa7);assert.equal(dlg('A',h,13,64,dest+16),text.length);
      assert.deepEqual(Buffer.from(raw(dest+16,text.length+1)),Buffer.from(text+'\0'));
      assert(raw(dest+17+text.length,4096-17-text.length).every(x=>x===0xa7));
    });
    check('W native RichEdit preserves direct sender byte output boundary',()=>{
      // Executable ANSI DLL procedures retain the existing W send boundary.
      // Compare exact direct output, without claiming native Unicode parity.
      raw(dest,4096).fill(0xa7);const direct=api('SendMessageW',h,13,64,dest+16),b=Buffer.from(raw(dest,4096));
      raw(dest,4096).fill(0xa7);
      assert.equal(dlg('W',h,13,64,dest+16),direct);assert.deepEqual(Buffer.from(raw(dest,4096)),b);
    });
    for(const s of ['A','W'])check(s+' actual native RichEdit subclass opaque scalar',()=>{
      const old=api('SetWindowLong'+s,h,-4,rd('proc'+s+'Ptr'));setAnswer(s);const c=rd(s+'count');
      assert.equal(dlg(s,h,0x401,0xdeadbeef,0xfedcba98),0x89abcdef);assert.equal(rd(s+'count'),c+1);
      api('SetWindowLong'+s,h,-4,old);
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
  for(const a of allocations.reverse())e.guest_free(a);if(hostCtx.stopAudio)hostCtx.stopAudio();
  const summary={calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'public SendDlgItemMessage');
})().catch(error=>{console.error(error);process.exitCode=1;});

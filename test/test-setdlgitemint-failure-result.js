'use strict';

// Guest Win98 dialog integer/control compatibility. Whole production module,
// loader-resolved public imports, actual x86 CALL/RET and registered WNDPROCs.
// All non-NULL input strings are allocated, terminated guest storage.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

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
 assert.equal(get(0x20),get(0x22),'USER.94 Pascal stack');assert.equal(get(0x30),get(0x32),'modal far stack');
 assert.deepEqual([get(0x34),get(0x36),get(0x38)],[0x5a5a,0x6b6b,0x7c7c]);
 assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
 if(hostCtx.stopAudio)hostCtx.stopAudio();console.log('PASS actual NE USER.94 missing/valid signed/unsigned integers, USER.93 readback, Pascal frames and teardown');
}
async function run() {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('test SHA256='+crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'));
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const effects = [], cases = [], allocations = [], images = [], live = [];
  let calls = 0,onRetire,lastHeapDelta,inGuestCall=false;
  const {exports:e, memory, renderer, hostCtx} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, host) => {
      for (const name of ['set_window_text','destroy_window','invalidate_rect','invalidate_frame']) {
        const original = host[name];
        host[name] = (...args) => {
          effects.push([name,...args]);
          const result = original(...args);
          return result;
        };
      }
    }});
  renderer.windows=new Proxy(renderer.windows,{deleteProperty(target,key){if(onRetire)onRetire(Number(key));return Reflect.deleteProperty(target,key);}});
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const code = b => {const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const str = (s,wide=false) => {const b=Buffer.from(s+'\0',wide?'utf16le':'latin1'),p=alloc(b.length+128);raw(p,b.length+128).fill(0);raw(p,b.length).set(b);return p;};
  let stackSize=262144, stackBase=alloc(stackSize), stack=stackBase+stackSize-4096;
  const continued=alloc(4),publicArgs=alloc(4);
  function call(entry,...args) {
    const body=[];
    for (const v of args.slice().reverse()) body.push(0x68,...u32(v));
    body.push(0x89,0x25,...u32(publicArgs),0xba,...u32(entry),0xff,0xd2,0xc7,5,...u32(continued),1,0,0,0,0xc3);
    const pc=code(body);wr(continued,0);raw(stackBase,stackSize).fill(0xa5);wr(stack,0);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(pc);e.clear_yield();
    inGuestCall=true;
    const heapBefore=[e.heap_stat(0),e.heap_stat(1)];
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    lastHeapDelta=[Number(e.heap_stat(0)-heapBefore[0]),Number(e.heap_stat(1)-heapBefore[1])];
    assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4,'stdcall ESP');assert.equal(rd(continued),1,'guest continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0,'callback depth restored');
    assert(raw(stack+4,4092).every(b=>b===0xa5),'upper stack perimeter');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    inGuestCall=false;calls++;return e.get_eax()>>>0;
  }
  const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['SetDlgItemInt','GetDlgItem','GetDlgCtrlID','CreateDialogIndirectParamA','RegisterClassExA','RegisterClassExW','IsWindowUnicode','SetWindowLongW','RegisterClassA','CreateWindowExA','SetWindowLongA','GetWindowLongA',
    'SetWindowTextA','SetWindowTextW','GetWindowTextA','GetWindowTextW',
    'DestroyWindow','IsWindow','SendMessageA','SendMessageW','UnregisterClassA','UnregisterClassW',
    'DefWindowProcA','DefWindowProcW','CallWindowProcA','CallWindowProcW','RegisterClassW','CreateWindowExW']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){if(inGuestCall)throw error;cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  // Tiny label assembler for authored stdcall WNDPROCs, never host callbacks.
  function asm() {
    const b=[],labels={},fix=[];
    return {b, emit(...v){b.push(...v);},label(n){labels[n]=b.length;},
      jump(op,n){b.push(...op);fix.push([b.length,n]);b.push(0,0,0,0);},
      finish(){for(const [p,n]of fix){assert(n in labels,n);b.splice(p,4,...u32(labels[n]-p-4));}return code(b);}};
  }
  const dest=alloc(1024),initial=str('Initial caption');
  function read(h,expected) {
    for(const suffix of ['A','W']) {
      raw(dest,1024).fill(0xa7);
      assert.equal(api('GetWindowText'+suffix,h,dest+16,400),expected.length);
      const b=Buffer.from(expected+'\0',suffix==='W'?'utf16le':'latin1');
      assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b,'actual caption '+suffix);
      assert(raw(dest,16).every(b=>b===0xa7));
      assert(raw(dest+16+b.length,1024-16-b.length).every(b=>b===0xa7));
    }
  }
  const narrow=p=>{let s='';if(p)for(let i=0;i<80&&raw(p+i,1)[0];i++)s+=String.fromCharCode(raw(p+i,1)[0]);return s;};
  function procedure(wide) {
    const log=alloc(8192);raw(log,8192).fill(0);
    const a=asm(),emit=(...b)=>a.emit(...b),j=(op,n)=>a.jump(op,n);
    const push=v=>emit(0x68,...u32(v)),apiCall=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
    // Non-text messages tail-call the encoding-matched default procedure.
    emit(0x83,0x7c,0x24,8,12);j([0x0f,0x84],'text');
    emit(0xb8,...u32(entries['DefWindowProc'+(wide?'W':'A')]),0xff,0xe0);
    a.label('text');emit(0x55,0x89,0xe5,0x83,0xec,4);
    emit(0xa1,...u32(log),0xc1,0xe0,7,0x05,...u32(log+128),0x89,0x45,0xfc,
      0xff,5,...u32(log));
    // Record the unchanged public API arguments before the callback's nested APIs.
    emit(0x8b,0x15,...u32(publicArgs));
    for(let i=0;i<4;i++)emit(0x8b,0x4a,i*4,0x89,0x0d,...u32(log+48+i*4));
    // Retain exact HWND, wParam, lParam and text before/after nested APIs.
    for(const [src,off]of [[8,0],[16,4],[20,8]])emit(0x8b,0x55,src,0x89,0x50,off);
    emit(0x8b,0x55,20,0x85,0xd2);j([0x0f,0x84],'preNull');
    emit(0x8b,0x0a,0x89,0x48,12);
    for(let i=0;i<16;i++){if(wide)emit(0x0f,0xb7,0x4a,i*2,0x66,0x89,0x48,64+i*2);else emit(0x0f,0xb6,0x4a,i,0x88,0x48,64+i);emit(0x85,0xc9);j([0x0f,0x84],'preNull');}
    emit(0x8b,0x12,0x89,0x50,12);a.label('preNull');
    // GetWindowTextA inside WNDPROC proves no premature title mutation.
    push(32);emit(0x83,0xc0,32,0x50,0xff,0x75,8);apiCall('GetWindowTextA');
    for(const [mode,label]of [[1,'refuse'],[2,'forward'],[3,'nested'],[4,'nested'],
      [5,'alter'],[6,'replace'],[7,'destroy'],[8,'nested'],[9,'chain']]) {
      emit(0x83,0x3d,...u32(log+4),mode);j([0x0f,0x84],label);
    }
    emit(0xa1,...u32(log+20));j([0xe9],'done');
    a.label('refuse');emit(0x31,0xc0);j([0xe9],'done');
    a.label('nested');emit(0x83,0x3d,...u32(log+8),0);j([0x0f,0x85],'forward');
    emit(0xc7,5,...u32(log+8),1,0,0,0,0xff,0x35,...u32(log+16),0xff,0x35,...u32(log+12),
      0xa1,...u32(log+36),0xff,0xd0,0xa3,...u32(log+40),0xc7,5,...u32(log+8),0,0,0,0);
    emit(0x83,0x3d,...u32(log+4),4);j([0x0f,0x85],'forward');
    emit(0xb8,1,0,0,0);j([0xe9],'done');
    a.label('replace');emit(0xff,0x35,...u32(log+24));push(-4);emit(0xff,0x75,8);apiCall('SetWindowLong'+(wide?'W':'A'));j([0xe9],'forward');
    a.label('destroy');emit(0xff,0x75,8);apiCall('DestroyWindow');emit(0xb8,1,0,0,0);j([0xe9],'done');
    a.label('alter');emit(0xff,0x35,...u32(log+32));push(0);push(12);emit(0xff,0x75,8);
    apiCall('DefWindowProc'+(wide?'W':'A'));emit(0x31,0xc0);j([0xe9],'done');
    a.label('chain');emit(0xff,0x75,20,0xff,0x75,16,0xff,0x75,12,0xff,0x75,8,0xff,0x35,...u32(log+28));
    apiCall('CallWindowProc'+(wide?'W':'A'));j([0xe9],'done');
    a.label('forward');emit(0xff,0x75,20,0xff,0x75,16,0xff,0x75,12,0xff,0x75,8);apiCall('DefWindowProc'+(wide?'W':'A'));
    a.label('done');emit(0x8b,0x4d,0xfc,0x89,0x41,20,0x8b,0x55,20,0x85,0xd2);j([0x0f,0x84],'postNull');
    emit(0x8b,0x02,0x89,0x41,16);
    for(let i=0;i<16;i++){if(wide)emit(0x0f,0xb7,0x42,i*2,0x66,0x89,0x41,96+i*2);else emit(0x0f,0xb6,0x42,i,0x88,0x41,96+i);emit(0x85,0xc0);j([0x0f,0x84],'postNull');}
    emit(0x8b,0x12,0x89,0x51,16);a.label('postNull');emit(0x8b,0x41,20);emit(0x89,0xec,0x5d,0xc2,16,0);
    const proc=a.finish();wr(log+20,1);return {proc,log,wide};
  }
  const classes=[];
  function custom(p,parent,id) {
    const name=str('IntegerChild'+classes.length,p.wide),wc=alloc(48);raw(wc,48).fill(0);
    wr(wc,48);wr(wc+8,p.proc);wr(wc+20,0x400000);wr(wc+40,name);
    assert(api('RegisterClassEx'+(p.wide?'W':'A'),wc));classes.push([name,p.wide]);
    const h=api('CreateWindowEx'+(p.wide?'W':'A'),0,name,str('Initial caption',p.wide),
      0x50000000,0,0,90,40,parent,id,0x400000,0);assert(h);live.push(h);
    assert.equal(api('GetDlgItem',parent,id),h);assert.equal(api('IsWindowUnicode',h),+p.wide);return h;
  }
  const events=p=>Array.from({length:rd(p.log)},(_,i)=>{const b=p.log+128+i*128;
    return {hwnd:rd(b),wp:rd(b+4),lp:rd(b+8),before:rd(b+12),after:rd(b+16),result:rd(b+20),caption:narrow(b+32)};});
  const reset=(p,mode)=>{raw(p.log,8192).fill(0);wr(p.log+4,mode);wr(p.log+20,1);effects.length=0;};
  const title=h=>{const p=e.wnd_lookup_title(h);if(!p)return '';let n=0;while(new Uint8Array(memory.buffer)[p+n])n++;return Buffer.from(memory.buffer,p,n).toString('hex');};
  const state=()=>({regions:Object.fromEntries(['WND_RECORDS','TITLE_TABLE','NC_FLAGS','PAINT_FLAGS'].map(n=>[n,crypto.createHash('sha256').update(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size)).digest('hex')])),
    host:[...(hostCtx._windowText||new Map())],windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.title,w.style,w.visible])});
  function rejects(label,parent,id) {check(label,()=>{const before=state();effects.length=0;
    assert.equal(api('SetDlgItemInt',parent,id,0xffffffff,1),0,'failure BOOL');
    assert.deepEqual(lastHeapDelta,[0,0],'reject nonlive target before formatting');
    assert.deepEqual(effects,[]);assert.deepEqual(state(),before);});}
  rejects('NULL before windows',0,0);
  const template=Buffer.alloc(64);template.writeUInt32LE(0x90000000,0);template.writeUInt16LE(1,8);template.writeUInt16LE(100,14);template.writeUInt16LE(60,16);
  template.write('Dialog\0',22,'utf16le');template.writeUInt32LE(0x50000000,36);template.writeUInt16LE(40,48);template.writeUInt16LE(12,50);template.writeUInt16LE(100,52);template.writeUInt16LE(0xffff,54);template.writeUInt16LE(0x82,56);
  const dialog=api('CreateDialogIndirectParamA',0x400000,input(template),0,code([0x31,0xc0,0xc2,16,0]),0);assert(dialog);live.push(dialog);
  const resource=api('GetDlgItem',dialog,100);assert(resource);live.push(resource);
  const create=(cls,parent,id)=>{const h=api('CreateWindowExA',0,str(cls),initial,parent?0x50000000:0x90000000,0,0,90,40,parent,id,0x400000,0);assert(h);live.push(h);if(parent)assert.equal(api('GetDlgItem',parent,id),h);return h;};
  const parent2=create('STATIC',0,0),edit=create('EDIT',dialog,101),button=create('BUTTON',dialog,102),statik=create('STATIC',dialog,103),other=create('EDIT',parent2,101),zero=create('STATIC',dialog,0),high=create('STATIC',dialog,0x8123);
  if(process.argv.includes('--incomplete')) {
    // Separate process scope: after a bounded incomplete send traps, do not
    // call any guest exports or attempt to resume its abandoned execution.
    const p={wide:false,proc:code([0x83,0x7c,0x24,8,12,0x74,7,
      0xb8,...u32(entries.DefWindowProcA),0xff,0xe0,0xeb,0xfe])};
    const h=custom(p,dialog,150);assert(h);
    try {assert.throws(()=>api('SetDlgItemInt',dialog,150,42,1),WebAssembly.RuntimeError);}
    finally {if(hostCtx.stopAudio)hostCtx.stopAudio();}
    console.log('PASS incomplete synchronous send traps before formatter free/return');return;
  }
  check('independent real dialog, child ID and ordinary message acceptance',()=>{assert.equal(api('GetDlgCtrlID',edit),101);assert.equal(api('SendMessageA',edit,12,0,str('42')),1);read(edit,'42');});
  for(const [label,p,id]of [['missing ID',dialog,999],['unknown parent',0x7bad1234,101],['NULL with root ID zero',0,0],['wrong parent ID',parent2,103],['negative ID',dialog,-222]])rejects(label,p,id);
  // Literal independent decimal expectations preserve the old formatter's boundaries.
  const numbers=[[0,0,'0'],[0,1,'0'],[1,0,'1'],[1,1,'1'],[0xffffffff,1,'-1'],[0xffffffff,0,'4294967295'],[0x80000000,1,'-2147483648'],[0x80000000,0,'2147483648'],[0x7fffffff,1,'2147483647'],[0xffffffff,0x80000000,'-1']];
  for(const [name,h,id,p]of [['resource',resource,100,dialog],['Edit',edit,101,dialog],['Button',button,102,dialog],['Static',statik,103,dialog],['sibling parent',other,101,parent2],['ID zero',zero,0,dialog],['high ID',high,0x8123,dialog]])
    check(name+' decimal formatting and retained owned text',()=>{for(const [v,s,text]of numbers){assert.notEqual(api('SetDlgItemInt',p,id,v,s),0);read(h,text);assert.equal(api('GetDlgItem',p,id),h);} });
  const copy=(p,index,offset,text)=>{const b=Buffer.from(text+'\0',p.wide?'utf16le':'latin1');assert.deepEqual(Buffer.from(raw(p.log+128+index*128+offset,b.length)),b,'complete formatted callback string');};
  for(const wide of [false,true]) {
    const p=procedure(wide),h=custom(p,dialog,wide?111:110),q=procedure(wide),oh=custom(q,dialog,wide?113:112),id=wide?111:110;
    const send='SendMessage'+(wide?'W':'A');
    check((wide?'W':'A')+' independent custom refusal/accept/default forwarding',()=>{for(const [mode,result]of [[1,0],[0,0x12340000],[2,1]]){reset(p,mode);wr(p.log+20,result);const before=title(h);assert.equal(api(send,h,12,0,str('Independent',wide)),result);assert.equal(rd(p.log),1);if(mode!==2)assert.equal(title(h),before);} });
    for(const result of [0,1,0x12340000,0xffffffff])check((wide?'W':'A')+' custom BOOL '+result+' owns caption',()=>{
      reset(p,0);wr(p.log+20,result);const before=title(h);effects.length=0;
      const r=api('SetDlgItemInt',dialog,id,0x80000000,1);assert.equal(r===0,result===0);
      assert.equal(lastHeapDelta[0],lastHeapDelta[1],'completed temporaries released');
      assert.equal(rd(p.log),1);assert.deepEqual([events(p)[0].hwnd,events(p)[0].wp],[h,0]);copy(p,0,64,'-2147483648');copy(p,0,96,'-2147483648');
      assert.deepEqual(Array.from({length:4},(_,i)=>rd(p.log+48+i*4)),[dialog,id,0x80000000,1]);assert.equal(title(h),before);assert.deepEqual(effects,[]);
      assert.equal(events(p)[0].caption,Buffer.from(before,'hex').toString('latin1'),'no premature caption inside callback');
    });
    check((wide?'W':'A')+' default forwarding all decimal strings',()=>{reset(p,2);for(const [v,s,text]of numbers){const i=rd(p.log),before=title(h);assert.equal(api('SetDlgItemInt',dialog,id,v,s),1);copy(p,i,64,text);copy(p,i,96,text);assert.equal(events(p)[i].caption,Buffer.from(before,'hex').toString('latin1'));read(h,text);} });
    // Real x86 adapter: nested SetDlgItemInt with a distinct live formatter allocation.
    const a=asm();a.emit(0x6a,1,0x68,...u32(0xffffffff),0xff,0x74,0x24,12,0x68,...u32(dialog),0xb8,...u32(entries.SetDlgItemInt),0xff,0xd0,0xc2,8,0);const nested=a.finish();
    for(const same of [false,true])check((wide?'W':'A')+' nested '+(same?'same':'sibling')+' control keeps outer formatter',()=>{
      reset(p,3);reset(q,2);wr(p.log+12,same?id:(wide?113:112));wr(p.log+16,0);wr(p.log+36,nested);
      assert.equal(api('SetDlgItemInt',dialog,id,0x80000000,1),1);assert.equal(rd(p.log),same?2:1);assert.equal(rd(p.log+40),1);
      copy(p,0,64,'-2147483648');copy(p,0,96,'-2147483648');read(h,'-2147483648');
      if(same){copy(p,1,64,'-1');assert.notEqual(events(p)[0].lp,events(p)[1].lp);}else{copy(q,0,64,'-1');read(oh,'-1');}
    });
    check((wide?'W':'A')+' callback changes text then refuses outer',()=>{
      reset(p,5);wr(p.log+32,str('Chosen caption',wide));assert.equal(api('SetDlgItemInt',dialog,id,42,1),0);
      copy(p,0,64,'42');copy(p,0,96,'42');read(h,'Chosen caption');
    });
    check((wide?'W':'A')+' callback replaces procedure without redispatch',()=>{
      reset(p,6);reset(q,1);wr(p.log+24,q.proc);assert.equal(api('SetDlgItemInt',dialog,id,42,1),1);
      assert.equal(rd(p.log),1);assert.equal(rd(q.log),0);read(h,'42');
      assert.equal(api('SetDlgItemInt',dialog,id,43,1),0);assert.equal(rd(q.log),1);read(h,'42');
      api('SetWindowLong'+(wide?'W':'A'),h,-4,p.proc);
    });
    check((wide?'W':'A')+' callback destroys child, no later caption',()=>{reset(p,7);assert.equal(api('SetDlgItemInt',dialog,id,42,1),1);assert.equal(rd(p.log),1);copy(p,0,64,'42');copy(p,0,96,'42');assert.equal(api('IsWindow',h),0);assert.equal(effects.filter(x=>x[0]==='set_window_text'&&x[1]===h).length,0);rejects('destroyed custom child '+wide,dialog,id);});
  }
  const dead=create('EDIT',dialog,120),generation=e.wnd_lookup_generation(dead);assert.equal(api('DestroyWindow',dead),1);rejects('deleted child',dialog,120);
  check('same ID replacement and numeric HWND new generation',()=>{e.set_hwnd_base(dead);let h;try{h=create('STATIC',dialog,120);}finally{e.set_hwnd_base(0x30001);}assert.equal(h,dead);assert.notEqual(e.wnd_lookup_generation(h),generation);assert.equal(api('SetDlgItemInt',dialog,120,0xffffffff,0),1);read(h,'4294967295');});
  for(const parentDies of [false,true])check('real retirement host reentry '+(parentDies?'parent':'child'),()=>{
    const par=parentDies?create('STATIC',0,0):dialog,h=create('EDIT',par,121),target=parentDies?par:h,nested=alloc(stackSize);let seen=0;
    onRetire=hwnd=>{if(hwnd!==target)return;onRetire=null;assert.equal(e.wnd_lookup_retired(target),1);assert(renderer.windows[target]);
      const regs={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();const saved=[stackBase,stack],old=rd(continued);stackBase=nested;stack=nested+stackSize-4096;
      try{rejects('retired '+(parentDies?'parent':'child')+' lingering publication',par,121);seen++;}finally{[stackBase,stack]=saved;wr(continued,old);for(const [r,v]of Object.entries(regs))e['set_'+r](v);}
    };try{assert.equal(api('DestroyWindow',target),1);assert.equal(seen,1);}finally{onRetire=null;}
  });
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath){const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);console.log('native RichEdit SHA256='+crypto.createHash('sha256').update(dll).digest('hex'));e.set_esp(stack);
    const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');assert(loaded.dllMain);const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,{maxBlocks:100000,requireCompletion:true,strictReturn:true});loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const h=create('RichEdit20A',dialog,130);assert.equal(e.ctrl_get_class(h),0);const proc=api('GetWindowLongA',h,-4);assert(proc>=loaded.loadAddr&&proc<loaded.loadAddr+0x100000);
    check('authentic native RichEdit independent and integer document',()=>{assert.equal(api('SendMessageA',h,12,0,str('42')),1);for(const [v,s,text]of numbers){assert.equal(api('SetDlgItemInt',dialog,130,v,s),1);raw(dest,1024).fill(0xa7);assert.equal(api('SendMessageA',h,13,400,dest),text.length);assert.deepEqual(Buffer.from(raw(dest,text.length+1)),Buffer.from(text+'\0'));}});
    assert.equal(api('DestroyWindow',h),1);const unloaded=loader.drainDllUnload({exports:e,memoryBuffer:memory.buffer,log:console.log,onLoadLibraryYield:ex=>ex.get_yield_reason()===5&&loader.serviceDllUnload({exports:ex,memoryBuffer:memory.buffer,log:console.log})},loaded.loadAddr);assert(!unloaded.terminal);assert.equal(e.get_dll_index(loaded.loadAddr),-1);
  }
  assert.equal(api('DestroyWindow',dialog),1);rejects('destroyed parent',dialog,101);
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  rejects('NULL after cleanup',0,0);
  for(const [name,wide]of classes)assert.equal(api('UnregisterClass'+(wide?'W':'A'),name,0x400000),1);
  assert.equal(Object.keys(renderer.windows).length,0);assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
  for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
  for(const h of hostCtx._windowText.keys())hostCtx.forgetWindowText(h);
  for(const p of allocations.reverse())e.guest_free(p);if(hostCtx.stopAudio)hostCtx.stopAudio();
  await win16(bytes);
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public SetDlgItemInt');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};

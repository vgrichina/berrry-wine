'use strict';
// Authored NE with real imported far USER calls and Pascal argument frames.
// Microsoft Windows 3.0 SDK DefFrameProc: NULL client uses DefWindowProc;
// MDI command selection, focus and sizing use the actual MDICLIENT/tree.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#defframeproc
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
function image() {
  const { b } = modalImage(); b.fill(0, 0x200);
  const c=[], refs=[], labels={}, relocs=[], cases=[];
  const emit=(...v)=>c.push(...v), word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  const ptr=o=>{emit(0x1e);push(o);};
  const codeptr=n=>{emit(0xb8);refs.push({at:c.length,n});word(0);};
  // Register a real application class, then create its frame.
  emit(0x89,0x3e,0,0); codeptr('window');save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  ptr(0x80);api(57);save(2);
  function create(cls,parent,id,param) {
    ptr(cls);push(0);push(0);push(parent?0x5000:0x10c0);push(0);
    push(0);push(0);push(80);push(60);parent?mempush(parent):push(0);push(id);mempush(0);
    param?ptr(param):(push(0),push(0));api(41);
  }
  create(0xc0,0,0,0);save(4);
  // CLIENTCREATESTRUCT16: menu WORD, first child WORD.
  store(0xe0,0);store(0xe2,0x7000);create(0xd0,4,0x77,0xe0);save(6);
  create(0xc0,6,0x7000,0);save(8);
  create(0xc0,6,0x7001,0);save(10);
  create(0xc0,4,0x55,0);save(12);
  // Creating an ordinary child under MDICLIENT does not select it through
  // WM_MDICREATE. Establish the old active child through the public frame
  // command before checking the subsequent two-sided activation transition.
  mempush(4);mempush(6);push(0x111);push(0x7001);push(0);push(0);api(445);
  for(let o=0x120;o<0x150;o+=2)store(o,0);
  // WM_MDIACTIVATE callbacks will run synchronously inside DefFrameProc.
  function test(name,msg,wp,lp,{client=6,frame=4,want,wantMem=0,far=false,lpMem=0}={}) {
    const o=0x200+cases.length*32;cases.push({name,o,want,wantMem});
    push(0xcafe);emit(0x8b,0xc4);save(o+4);
    emit(0x8c,0xd8);save(o+16);emit(0x8c,0xc0);save(o+20);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    frame?mempush(frame):push(0);client?mempush(client):push(0);
    push(msg);push(wp);
    if(lpMem){mempush(lpMem+2);mempush(lpMem);}
    else {far?emit(0x1e):push(lp>>>16);push(lp);}
    api(445);
    save(o);emit(0x89,0x16);word(o+2);emit(0x8b,0xc4);save(o+6);
    emit(0x89,0x1e);word(o+8);emit(0x89,0x36);word(o+10);emit(0x89,0x3e);word(o+12);
    emit(0x89,0x2e);word(o+14);emit(0x8c,0xd8);save(o+18);emit(0x8c,0xc0);save(o+22);
    emit(0x58);save(o+24);
  }
  test('WM_NCCREATE returns TRUE through default procedure',0x81,0,0,{want:1});
  test('WM_SETTEXT converts a far string',0x0c,0,0x100,{want:1,far:true});
  test('WM_GETTEXTLENGTH preserves nonzero default result',0x0e,0,0,{want:13});
  test('NULL client still forwards default result',0x0e,0,0,{client:0,want:13});
  store(0x17e,0xa5a5);store(0x1a0,0x5a5a);
  test('WM_GETTEXT converts a far output buffer',0x0d,32,0x180,{want:13,far:true});
  // Use the real frame's client area, as the SDK specifies; a forged size
  // unrelated to that area is not a Windows behavior oracle.
  mempush(4);ptr(0x158);api(33);
  test('MDI WM_SIZE fits actual frame client area',5,0,0,{want:0,lpMem:0x15c});
  mempush(6);ptr(0x160);api(33);
  test('NULL client WM_SIZE leaves MDI geometry alone',5,0,0x00990088,{client:0,want:0});
  mempush(6);ptr(0x168);api(33);
  test('Window menu command selects first actual MDI child',0x111,0x7000,0,{want:0});
  api(23);save(0x140);
  emit(0xa1,0x20,1);save(0x142); // snapshot callback count before any pump
  test('unknown menu command retains active child',0x111,0x7fff,0,{want:0});
  api(23);save(0x144);
  test('control notification does not select matching menu ID',0x111,0x7001,0x00010001,{want:0});
  api(23);save(0x14a);
  mempush(12);api(22);
  test('frame focus returns to active MDI child',7,0,0,{want:0});
  api(23);save(0x146);emit(0xa1,0x78,1);save(0x17a);
  store(0x170,0);store(0x172,0);
  // Compare forwarding against the public frame default result, rather
  // than asserting a new return contract for the existing default handler.
  mempush(4);push(0x86);push(1);push(0);push(0);api(107);
  save(0x174);emit(0x89,0x16);word(0x176);
  test('nonclient activation completes child callback then frame default',0x86,1,0,{wantMem:0x174});
  // Subclass the real client, retaining its native class/state. This route
  // must enter a far procedure now, rather than posting WM_SIZE for later.
  mempush(6);push(0xfffc);emit(0x0e);codeptr('window');emit(0x50);api(136);
  test('subclassed client sizing completes before returning',5,0,0,{want:0,lpMem:0x15c});
  emit(0xa1,0x32,1);save(0x148);
  mempush(12);api(22);
  test('frame focus reaches the subclassed MDI client',7,0,0,{want:0});
  api(23);save(0x14c);emit(0xa1,0x30,1);save(0x14e);
  test('NULL client retains full LONG parent callback result',0x21,0,0x02010001,{frame:12,client:0,want:0x8123fedc});
  test('unknown message forwards untouched',0x0401,0xfedc,0x89abcdef,{want:0});
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const branches=[];
  const jne=n=>{emit(0x0f,0x85);branches.push({at:c.length,n});word(0);};
  const label=n=>{labels[n]=c.length;};
  label('window');emit(0x55,0x8b,0xec);
  emit(0x81,0x7e,12,0x22,2);jne('notMDI');
  emit(0xff,0x06,0x20,1); // activation notification count
  emit(0x83,0x7e,10,0);jne('active');
  for(const [src,dst] of [[10,0x122],[6,0x124],[8,0x126]]){emit(0x8b,0x46,src);save(dst);}
  label('active');
  for(const [src,dst] of [[10,0x128],[6,0x12a],[8,0x12c]]){emit(0x8b,0x46,src);save(dst);}
  label('notMDI');emit(0x83,0x7e,12,7);jne('notFocus');
  emit(0xff,0x06,0x2e,1,0x8b,0x46,14);save(0x130);
  emit(0x8b,0x46,10);save(0x178);
  label('notFocus');emit(0x83,0x7e,12,5);jne('notSize');
  emit(0xff,0x06,0x32,1);
  for(const [src,dst] of [[6,0x134],[8,0x136]]){emit(0x8b,0x46,src);save(dst);}
  label('notSize');emit(0x81,0x7e,12,0x86,0);jne('notNCActivate');
  emit(0xff,0x06,0x70,1,0x8b,0x46,14);save(0x172);
  // The child's return must not replace the frame default result.
  emit(0xb8,0xdc,0xfe,0xba,0x23,0x81,0xc9,0xca,10,0);
  label('notNCActivate');emit(0x83,0x7e,12,0x21);jne('ordinary');
  for(const [src,dst] of [[14,0x150],[10,0x152],[6,0x154],[8,0x156]]){emit(0x8b,0x46,src);save(dst);}
  emit(0xb8,0xdc,0xfe,0xba,0x23,0x81,0xc9,0xca,10,0);
  label('ordinary');emit(0xb8,1,0,0x33,0xd2,0xc9,0xca,10,0);
  refs.forEach(r=>{c[r.at]=labels[r.n]&255;c[r.at+1]=labels[r.n]>>>8;});
  branches.forEach(r=>{const delta=labels[r.n]-r.at-2;c[r.at]=delta&255;c[r.at+1]=delta>>>8&255;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('DefFrameTest\0',0x18c0);b.write('MDICLIENT\0',0x18d0);b.write('Frame caption\0',0x1900);
  return {b,cases};
}
(async()=>{
  const module=new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm'));
  const {exports:e,memory}=await bootRenderHarness({prebuiltModule:module,fonts:'none'});
  const {b,cases}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const d=e.win16_seg_base_of(3),get=o=>e.guest_read8(d+o)|(e.guest_read8(d+o+1)<<8);
  try {
    for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  } catch(error) {
    console.error('Win16 trap module='+e.win16_last_module()+' ordinal='+e.win16_last_ordinal());
    throw error;
  }
  assert.equal(get(0x7e),0x600d,'DefFrameProc returns through actual USER.445 far thunk');
  for(const off of [2,4,6,8,10,12])assert(get(off),'real class/window handle '+off);
  for(const t of cases){assert.equal((get(t.o)+get(t.o+2)*65536)>>>0,
    t.wantMem?(get(t.wantMem)+get(t.wantMem+2)*65536)>>>0:t.want,t.name);
    assert.equal(get(t.o+4),get(t.o+6),t.name+' Pascal cleanup');
    assert.deepEqual([get(t.o+8),get(t.o+10),get(t.o+12),get(t.o+14)],[0x5a5a,0x6b6b,0x7c7c,0x4d4d],t.name+' preserved registers');
    assert.equal(get(t.o+16),get(t.o+18),t.name+' preserved DS');
    assert.equal(get(t.o+20),get(t.o+22),t.name+' preserved ES');
    assert.equal(get(t.o+24),0xcafe,t.name+' caller stack guard');}
  const rect=off=>[0,2,4,6].map(n=>get(off+n));
  assert(get(0x15c)>0&&get(0x15e)>0,'frame has a real client area');
  assert.deepEqual(rect(0x160),rect(0x158),'actual client fits frame client area');
  assert.deepEqual(rect(0x168),rect(0x160),'NULL client did not resize retained client');
  assert.equal(get(0x140),get(8),'menu command changed actual focus');
  assert.equal(get(0x142),2,'both activation callbacks completed before API return');
  assert.equal(get(0x122),0);assert.equal(get(0x124),get(8));assert.equal(get(0x126),get(10));
  assert.equal(get(0x128),1);assert.equal(get(0x12a),get(8));assert.equal(get(0x12c),get(10));
  assert.equal(get(0x144),get(8),'unknown command did not change focus');
  assert.equal(get(0x14a),get(8),'control notification did not activate an MDI child');
  assert.equal(get(0x146),get(8),'frame focus reached active child');
  assert.equal(get(0x17a),get(6),'native client hands focus on synchronously as the previous focus window');
  assert.equal(get(0x170),1,'child nonclient callback completed synchronously');
  assert.equal(get(0x172),get(8),'nonclient activation reached active child');
  assert(get(0x148)>0,'subclass saw synchronous WM_SIZE');
  assert.deepEqual([get(0x134),get(0x136)],[get(0x15c),get(0x15e)],'far client received full packed dimensions');
  assert.equal(get(0x14c),get(6),'subclass controls focus instead of being bypassed');
  assert.equal(get(0x14e),get(6),'subclass received WM_SETFOCUS before frame API returned');
  assert.equal(Buffer.from(Array.from({length:14},(_,i)=>e.guest_read8(d+0x180+i))).toString(),'Frame caption\0');
  assert.equal(get(0x17e),0xa5a5);assert.equal(get(0x1a0),0x5a5a);
  assert.deepEqual([get(0x150),get(0x152),get(0x154),get(0x156)],[get(4),0,1,0x0201],'parent callback preserves target and payload');
  console.log('PASS '+cases.length+' USER.445 calls: real MDI geometry/selection, synchronous callbacks, NULL-client forwarding, far text, full LONG and Pascal ABI');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

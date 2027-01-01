'use strict';
// RMTOOLS-style popup owner: remember WM_MENUSELECT while HMENU is alive,
// commit that tool on the closing notification, then destroy after USER416.
// Runs authored NE instructions through the unmodified production module.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {modalImage} = require('./helpers/ne-modal-destroy-image');

function image() {
  const b = Buffer.from(modalImage().b), c = [], relocs = [], refs = [], labels = {};
  b.fill(0, 0x200);
  const emit = (...v) => c.push(...v);
  const word = v => emit(v & 255, (v >>> 8) & 255);
  const push = v => { emit(0x68); word(v); };
  const mem = o => { emit(0xff, 0x36); word(0x200 + o); };
  const save = o => { emit(0xa3); word(0x200 + o); };
  const store = (o,v) => { emit(0xc7,6); word(0x200 + o); word(v); };
  const api = o => { emit(0x9a); relocs.push({at:c.length,o}); word(0xffff); word(0); };
  const branch = (op,n) => { emit(...op); refs.push({at:c.length,n,relative:true}); word(0); };
  const far = n => { emit(0x0e,0x68); refs.push({at:c.length,n}); word(0); };
  emit(0x1e); push(0x100); emit(0x1e); push(0x120); push(0x1000); push(0);
  for (const v of [10,10,160,100,0,0]) push(v);
  emit(0x1e); push(0); push(0); api(41); save(2);
  mem(2); push(0xfffc); far('wndproc'); api(136);
  mem(2); emit(0x58); save(0x1a);
  emit(0x1e); push(0x100); emit(0x1e); push(0x120); push(0x5000); push(0);
  for (const v of [10,10,120,70]) push(v);
  mem(0x1a); push(1002); emit(0x1e); push(0); push(0); api(41); save(2);
  mem(2); push(0xfffc); far('wndproc'); api(136);
  api(151); save(0);
  for (const [id,text,flags] of [[731,0x140,8],[732,0x160,0]]) {
    mem(0); push(flags); push(id); emit(0x1e); push(text); api(411);
  }
  emit(0x8b,0xc4); save(0x20);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  mem(0); push(0); push(40); push(40); push(0); mem(2); push(0); push(0); api(416); save(4);
  emit(0x8b,0xc4); save(0x22);
  store(0x10,1); mem(0); api(152); save(6);
  store(0x7e,0x600d); emit(0xeb,0xfe);
  labels.wndproc=c.length;
  emit(0x55,0x8b,0xec,0x81,0x7e,12,0x16,1); branch([0x0f,0x85],'select');
  // RMTOOLS initializes its active-menu word from WM_INITMENU.wParam.
  emit(0x8b,0x46,10); save(0x16); emit(0xff,6,0x18,2); branch([0xe9],'done');
  labels.select=c.length;
  emit(0x81,0x7e,12,0x11,1); branch([0x0f,0x85],'menuSelect');
  // The actual toolbox consequence: child sends parent command/id+0410.
  emit(0x81,0x7e,8,0x10,4); branch([0x0f,0x85],'done');
  emit(0x8b,0x46,10); save(0x12); branch([0xe9],'done');
  labels.menuSelect=c.length;
  emit(0x81,0x7e,12,0x1f,1); branch([0x0f,0x85],'done');
  // The actual Win16 payload is WORD item, MAKELONG(flags, HMENU).
  emit(0x8b,0x46,8,0x3b,6,0x16,2); branch([0x0f,0x85],'closing');
  emit(0xff,6,8,2,0x8b,0x46,10); save(10);
  emit(0x8b,0x46,6); save(12); branch([0xe9],'done');
  labels.closing=c.length;
  emit(0x83,0x7e,8,0); branch([0x0f,0x85],'done');
  emit(0x83,0x7e,6,0xff); branch([0x0f,0x85],'done');
  emit(0xff,6,14,2);
  emit(0xa1,0x10,2); save(0x14);
  mem(0x1a); push(0x111); mem(10); push(0x410); mem(2); api(111);
  labels.done=c.length;
  emit(0x33,0xc0,0x33,0xd2,0xc9,0xca,10,0);
  for (const r of refs) {
    const v=r.relative ? labels[r.n]-r.at-2 : labels[r.n];
    c[r.at]=v&255; c[r.at+1]=(v>>>8)&255;
  }
  assert(c.length<0x1000); b.set(c,0x200); b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.o,p+6);});
  for (const [o,s] of [[0x100,'STATIC'],[0x120,'Popup owner'],[0x140,'Coal'],[0x160,'Nuclear']]) b.write(s+'\0',0x1800+o);
  return b;
}

async function main() {
  const modulePath=process.env.WINE_TEST_WASM || __dirname+'/../build/wine-assembly.wasm';
  const bytes=fs.readFileSync(modulePath), module=new WebAssembly.Module(bytes), results=[];
  for (const scenario of [{name:'Coal',point:[65,50],id:731},{name:'Nuclear',point:[65,70],id:732},{name:'outside cancellation',point:[300,300],id:0}]) {
    const h=await bootRenderHarness({fonts:'none',prebuiltModule:module});
    try {
      const e=h.exports, fixture=image();new Uint8Array(h.memory.buffer).set(fixture,e.get_staging());assert(e.load_ne(fixture.length));
      const data=e.win16_seg_base_of(3), get=o=>e.guest_read8(data+0x200+o)|(e.guest_read8(data+0x201+o)<<8);
      for(let n=0;n<40&&!e.menu_track_parked();n++){e.clear_yield();e.run(500);}
      assert.equal(e.menu_track_parked(),1);assert.equal(get(6),0);
      assert.equal(e.menu_handle_mouse_open(...scenario.point),1);
      for(let n=0;n<40&&!get(0x7e);n++){e.clear_yield();e.run(500);}
      const result={name:scenario.name,initNotifications:get(0x18),selectedNotifications:get(8),lastItem:get(10),itemFlags:get(12),closeNotifications:get(14),committedTool:get(0x12),returnedAtClose:get(0x14),returned:get(4),destroyed:get(6),marker:get(0x7e)};
      console.log(JSON.stringify(result));
      assert.equal(get(0x7e),0x600d);assert.equal(get(4),1);assert.equal(get(6),1);
      assert.equal(get(0x20),get(0x22),'Pascal frame restored');
      assert.equal(get(0x18),1,'WM_INITMENU associates the active HMENU');
      assert.equal(get(14),1,'closing WM_MENUSELECT must reach owner before USER416 returns');
      assert.equal(get(0x14),0,'owner must still be inside TrackPopupMenu');
      assert.equal(get(0x12),scenario.id,'RMTOOLS-style owner commits selected tool on close');
      if(scenario.id){assert(get(8)>0,'selected WM_MENUSELECT');assert.equal(get(10),scenario.id);assert(get(12)&0x80,'MF_HILITE');}
      results.push(result);
    } finally {h.hostCtx.stopAudio?.();}
  }
  console.log(JSON.stringify({pass:true,modulePath,moduleSHA256:crypto.createHash('sha256').update(bytes).digest('hex'),results}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={image};

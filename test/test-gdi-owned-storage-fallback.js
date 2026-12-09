'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const snap = require('../lib/snapshot/wasm-state');
const regions = require('../lib/region-map.generated');

// Real arena pressure, indexed native pixels, public GDI handlers and the
// production snapshot memory/global serializer. No game files or scratch input.
(async () => {
  const source = process.env.GDI_STORAGE_MODULE ? fs.readFileSync(process.env.GDI_STORAGE_MODULE)
    : require('./compile-src').compileSrcWasm();
  const twin = snap.prepareModuleBytes(source), globals = snap.mutableGlobals(twin);
  let refusePresentation = false;
  const h = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(twin),
    beforeInstantiate: (_ctx, host) => {
      const create = host.gdi_surface_create;
      host.gdi_surface_create = (...args) => refusePresentation ? 0 : create(...args);
    } });
  const { exports: e, memory } = h;
  const pe = require('../tools/kernel32-native-fixture').makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length)));
  const dv = new DataView(memory.buffer), bytes = new Uint8Array(memory.buffer);
  const alloc = n => { const p=e.guest_alloc(n)>>>0; assert(p); return p; };
  const str = text => { const p=alloc(64); Buffer.from(text+'\0').forEach((v,i)=>e.guest_write8(p+i,v)); return p; };
  const pages = () => bytes.subarray(regions.BASE.DIB_PAGE_USED,
    regions.BASE.DIB_PAGE_USED + regions.SIZE.DIB_BACKING_BASE/4096).reduce((a,b)=>a+!!b,0);
  const bmp = Buffer.alloc(1078+800*560);
  bmp.write('BM'); bmp.writeUInt32LE(bmp.length,2); bmp.writeUInt32LE(1078,10);
  bmp.writeUInt32LE(40,14); bmp.writeInt32LE(800,18); bmp.writeInt32LE(560,22);
  bmp.writeUInt16LE(1,26); bmp.writeUInt16LE(8,28);
  for(let i=0;i<256;i++) bmp.writeUInt32LE((i<<16)|((255-i)<<8)|((i*3)&255),54+4*i);
  for(let y=0;y<560;y++) for(let x=0;x<800;x++) bmp[1078+y*800+x]=(x+3*y)&255;
  h.hostCtx.vfs.files.set('c:\\indexed.bmp',{data:new Uint8Array(bmp),attrs:32});
  const name=str('C:\\indexed.bmp'), out=alloc(1100), output=alloc(800*560);
  const dc=e.test_call_CreateCompatibleDC(0), targetDC=e.test_call_CreateCompatibleDC(0);
  const target=e.test_call_CreateCompatibleBitmap(targetDC,3,2);
  const oldTarget=e.test_call_SelectObject(targetDC,target);
  const initial=pages(), reservation=e.test_dib_alloc((16047-initial)*4096); assert(reservation);
  assert.equal(pages(),16047);
  const load=()=>e.test_call_LoadImageA(0,name,0,0,0,0x2010)>>>0;
  let bitmap=load(); assert(bitmap,'indexed bitmap survives arena pressure');
  const record=e.test_gdi_object_record(bitmap), storage=e.test_gdi_bitmap_storage(bitmap)>>>0;
  assert.equal(dv.getUint32(record+20,true)&0x24,0x24,'heap ownership retained');
  assert.equal(pages(),16047,'fallback consumes no DIB pages');
  assert.equal(e.test_call_GetObjectA(bitmap,84,out),84);
  const bits=e.guest_read32(out+20)>>>0;
  assert.equal(e.guest_to_wasm(bits)>>>0,storage); assert.equal(e.guest_read32(out+12),800);
  assert.equal(e.guest_read32(out+16)>>>16,8);
  assert.deepEqual(Buffer.from(bytes.subarray(storage,storage+448000)),bmp.subarray(1078));
  const palette=e.test_gdi_bitmap_palette(bitmap)>>>0;
  assert.deepEqual(Buffer.from(bytes.subarray(palette,palette+1024)),bmp.subarray(54,1078));
  const old=e.test_call_SelectObject(dc,bitmap); assert(old);
  assert.equal(e.test_call_DeleteObject(bitmap),0,'selected storage remains live');
  assert.equal(e.test_gdi_hdc_bitblt(targetDC,0,0,3,2,dc,7,9,0x00cc0020),1);
  const idx=(7+3*(559-9))&255, rgb=bmp.readUInt32LE(54+4*idx);
  assert.equal(e.test_call_GetPixel(targetDC,0,0)>>>0,((rgb&255)<<16)|(rgb&0xff00)|(rgb>>>16));
  e.guest_write8(bits+19,73); assert.equal(bytes[storage+19],73,'guest pointer writes native storage');
  assert.equal(e.test_call_SelectObject(dc,old),bitmap);
  bytes.fill(0,e.guest_to_wasm(out),e.guest_to_wasm(out)+1100);
  e.guest_write32(out,40); e.guest_write32(out+4,800); e.guest_write32(out+8,560);
  e.guest_write16(out+12,1); e.guest_write16(out+14,8);
  assert.equal(e.test_gdi_get_dibits(dc,bitmap,0,560,e.guest_to_wasm(output),e.guest_to_wasm(out),0),560);
  assert.equal(e.guest_read8(output+19),73); assert.equal(e.guest_read32(out+40+4*73)>>>0,bmp.readUInt32LE(54+4*73));
  const savedMemory=snap.saveMemory(memory), savedGlobals=snap.saveGlobals([e],globals);
  assert.equal(e.test_call_DeleteObject(bitmap),1);
  bitmap=load(); assert(bitmap); assert.equal(e.test_gdi_bitmap_storage(bitmap)>>>0,storage,'delete permits heap reuse');
  assert.equal(e.test_call_DeleteObject(bitmap),1);
  snap.restoreMemory(memory,savedMemory.data); snap.restoreGlobals([e],globals,savedGlobals);
  assert.equal(dv.getUint32(record+20,true)&0x24,0x24,'snapshot restores allocator identity');
  assert.equal(bytes[storage+19],73); assert.equal(e.test_call_DeleteObject(dv.getUint32(record,true)),1);
  bitmap=load(); assert(bitmap); assert.equal(e.test_gdi_bitmap_storage(bitmap)>>>0,storage,'restored deletion reclaims heap block');
  assert.equal(e.test_call_DeleteObject(bitmap),1);
  const ddb=e.test_call_LoadImageA(0,name,0,0,0,0x10)>>>0; assert(ddb);
  assert.equal(e.test_call_GetObjectA(ddb,24,out),24);
  assert.equal(e.guest_read32(out+20),0,'heap-backed DDB still hides private bits');
  assert.equal(e.test_call_DeleteObject(ddb),1);
  // Invalid RLE fails after acquiring storage. Repeated failures must reclaim
  // that same allocation, rather than consume the finite heap.
  const malformed=Buffer.from(bmp); malformed.writeUInt32LE(1,30); malformed.writeUInt32LE(1,34);
  malformed[1078]=255;
  h.hostCtx.vfs.files.set('c:\\indexed.bmp',{data:new Uint8Array(malformed),attrs:32});
  for(let i=0;i<8;i++) assert.equal(load(),0);
  h.hostCtx.vfs.files.set('c:\\indexed.bmp',{data:new Uint8Array(bmp),attrs:32});
  bitmap=load(); assert(bitmap); assert.equal(e.test_gdi_bitmap_storage(bitmap)>>>0,storage,'failure rollback reuses full pixel/palette block');
  assert.equal(e.test_call_DeleteObject(bitmap),1); assert.equal(pages(),16047);
  refusePresentation=true;
  for(let i=0;i<8;i++) assert.equal(load(),0,'host creation refusal rolls back handle and storage');
  refusePresentation=false;
  bitmap=load(); assert(bitmap); assert.equal(e.test_gdi_bitmap_storage(bitmap)>>>0,storage);
  assert.equal(e.test_call_DeleteObject(bitmap),1);
  e.test_dib_free(reservation); assert.equal(pages(),initial);
  e.test_call_SelectObject(targetDC,oldTarget); assert.equal(e.test_call_DeleteObject(target),1);
  assert.equal(e.test_call_DeleteDC(dc),1); assert.equal(e.test_call_DeleteDC(targetDC),1);
  console.log('PASS indexed GDI pressure, palette/pixels, Blt/GetDIBits, selected lifetime, rollback, delete/reuse, snapshot ownership');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

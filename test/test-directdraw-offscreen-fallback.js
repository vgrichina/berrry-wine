#!/usr/bin/env node
'use strict';
// Exhaust video storage through CreateSurface, without editing allocator state.
// Unlocated OFFSCREENPLAIN surfaces may fall back to system memory; an explicit
// VIDEOMEMORY request must still fail. All operations use production handlers.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const extraWat = String.raw`
(global $fallback_dd (mut i32) (i32.const 0))
(func (export "fallback_init")
 (global.set $fallback_dd (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW))))
(func (export "fallback_mode") (param $bpp i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x300000))
 (call $handle_IDirectDraw_SetDisplayMode (global.get $fallback_dd) (i32.const 800) (i32.const 600) (local.get $bpp) (i32.const 0) (i32.const 0)))
(func (export "fallback_create") (param $desc i32) (param $out i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x300000))
 (call $handle_IDirectDraw_CreateSurface (global.get $fallback_dd) (local.get $desc) (local.get $out) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "fallback_lock") (param $surface i32) (param $out i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x300000))
 (call $handle_IDirectDrawSurface_Lock (local.get $surface) (i32.const 0) (local.get $out) (i32.const 1) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "fallback_unlock") (param $surface i32)
 (call $handle_IDirectDrawSurface_Unlock (local.get $surface) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))
(func (export "fallback_blt") (param $dst i32) (param $src i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x300000))
 (call $handle_IDirectDrawSurface_Blt (local.get $dst) (i32.const 0) (local.get $src) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "fallback_release") (param $surface i32) (result i32)
 (call $dx_surface_release (local.get $surface)))
`;
(async () => {
 const { exports: e, memory } = await bootRenderHarness({ extraWat, fonts: 'none' });
 const pe = fs.readFileSync(__dirname + '/binaries/calc.exe');
 // Initialize the ordinary COM vtables rather than fabricating surface records.
 new Uint8Array(memory.buffer).set(pe, e.get_staging());
 assert(checkLoadPeEntry(e.load_pe(pe.length))); e.init_dx_com_thunks(); e.fallback_init();
 const desc=e.guest_alloc(108), out=e.guest_alloc(4), query=e.guest_alloc(108);
 const read=p=>e.guest_read32(p)>>>0, write=(p,v)=>e.guest_write32(p,v);
 function create(caps, w=800, h=560) {
  for(let n=0;n<108;n+=4) write(desc+n,0);
  write(desc,108); write(desc+4,7); write(desc+8,h); write(desc+12,w); write(desc+104,caps);
  write(out,0xa5a5a5a5);
  const hr=e.fallback_create(desc,out)>>>0;
  if(hr) assert.equal(read(out),0,'failed create clears output');
  return {hr,surface:read(out)};
 }
 function lock(surface,bpp,w=800,h=560,system=true) {
  write(query,108); assert.equal(e.fallback_lock(surface,query),0);
  assert.equal(read(query+8),h); assert.equal(read(query+12),w);
  assert.equal(read(query+84),bpp); assert.equal(read(query+16),(w*bpp/8+3)&~3);
  assert.deepEqual([88,92,96].map(n=>read(query+n)),bpp===16?[0xf800,0x7e0,0x1f]:[0xff0000,0xff00,0xff]);
  const caps=read(query+104);
  assert.equal(caps&0x40,0x40);
  assert.equal(caps&0x10004800,system?0x800:0x10004000,'truthful memory location');
  return {pixels:read(query+36),pitch:read(query+16)};
 }
 for(const bpp of [32,16]) {
  e.fallback_mode(bpp);
  const held=[];
  for(let n=0;n<200;n++) {const r=create(0x4040); if(r.hr){assert.equal(r.hr,0x8876017c);break;} held.push(r.surface);}
  assert(held.length>10&&held.length<200,'actually bounded video exhaustion');
  const r=create(0x40,801,560);
  assert.equal(r.hr,0,'unlocated OFFSCREENPLAIN falls back after video exhaustion');
  lock(r.surface,bpp,801,560); e.fallback_unlock(r.surface);
  // Odd width above also checks DWORD pitch padding for RGB565 storage.
  const full=create(0x40); assert.equal(full.hr,0,'full sheet fallback');
  const a=lock(full.surface,bpp), color=bpp===16?0xf81f:0x00c84d23;
  if(bpp===16) e.guest_write16(a.pixels+7*a.pitch+6,color); else write(a.pixels+7*a.pitch+12,color);
  e.fallback_unlock(full.surface);
  const dst=create(0x840); assert.equal(dst.hr,0);
  assert.equal(e.fallback_blt(dst.surface,full.surface),0,'heap-backed real Blt');
  const b=lock(dst.surface,bpp);
  assert.equal(bpp===16?read(b.pixels+7*b.pitch+6)&65535:read(b.pixels+7*b.pitch+12),color,'pixel and pitch preserved');
  e.fallback_unlock(dst.surface);
  assert.equal(create(0x4040).hr,0x8876017c,'explicit video still fails');
  for(const s of [r.surface,full.surface,dst.surface,...held]) assert.equal(e.fallback_release(s),0);
  const again=create(0x40); assert.equal(again.hr,0);
  lock(again.surface,bpp,800,560,false); e.fallback_unlock(again.surface);
  assert.equal(e.fallback_release(again.surface),0,'release restores video capacity');
  console.log('PASS default offscreen fallback, explicit video refusal, caps/format/pitch/Blt/reclaim',bpp,held.length);
 }
})().catch(error => { console.error(error); process.exitCode = 1; });

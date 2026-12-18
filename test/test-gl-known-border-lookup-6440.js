#!/usr/bin/env node
'use strict';

// Software GL compatibility/performance: each LOD texel performs one ordered
// border-record lookup. Literal mip/filter/wrap and indexed-alpha oracles
// retain sampling semantics; complete memory/globals support C/V comparison.

const assert = require('assert');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {instrument} = require('./helpers/gl-6440-fixture.cjs');
const { bootRenderHarness } = require('./render-helper');
const { CALL_INDEX } = require('../lib/gl-command-stream');

const MODELVIEW = 0x1700, PROJECTION = 0x1701;
const VERT_BYTES = 60, VERT_FLOATS = 15;  // w is the 15th float
const VP = 32;
const GL_TEXTURE_2D = 0x0DE1;
const RED = 0xFFFF0000, GREEN = 0xFF00FF00, BLUE = 0xFF0000FF;

async function main() {
  const modulePath=process.argv[2]||'build/wine-assembly.wasm';
  const factsPath=process.argv[3]||'build/watx-facts.json';
  const bytes=fs.readFileSync(modulePath),facts=JSON.parse(fs.readFileSync(factsPath));
  const { exports: e, memory } = await bootRenderHarness({fonts:'none',beforeInstantiate:async ctx=>{ctx.entropySeed=6440;ctx.guestNowMs=()=>123456;ctx.realNowMs=()=>123456;},
    prebuiltModule:new WebAssembly.Module(instrument(bytes,facts))});
  let samples=0;
  const guestBase = e.get_guest_base() >>> 0, imageBase = e.get_image_base() >>> 0;
  const toWasm = guest => guestBase + (guest >>> 0) - imageBase;
  const verts = toWasm(e.guest_alloc(VERT_BYTES * 3));
  const stack = toWasm(e.guest_alloc(64));

  const glCall = (op, ...args) => {
    const words = new Int32Array(memory.buffer, stack, 16);
    words.fill(0);
    args.forEach((v, i) => { words[1 + i] = v; });
    e.gl_sw_observe(op, stack);
  };

  const words = new Int32Array(memory.buffer, stack, 16);
  words.fill(0);
  words.set([0, 0, 0, VP, VP], 0);
  e.gl_mtx_observe(CALL_INDEX.glViewport, stack);
  e.gl_mtx_set_mode(MODELVIEW);
  e.gl_mtx_load_identity();
  e.gl_mtx_set_mode(PROJECTION);
  e.gl_mtx_load_identity();
  e.gl_mtx_ortho(-1, 1, -1, 1, -1, 1);
  e.gl_sw_set_enabled(1);

  const quad = span => {
    const tri = pts => {
      pts.forEach(([x, y], i) => {
        const f = new Float32Array(memory.buffer, verts + i * VERT_BYTES, VERT_FLOATS);
        f.fill(0);
        f[14] = 1;
        f.set([x, y, 0, 1, 1, 1, 1, (x + 1) / 2 * span, (y + 1) / 2 * span, 0, 0, 1, 0, 0]);
      });
      e.gl_sw_emit_triangles(verts, 3);
    };
    tri([[-1, -1], [1, -1], [1, 1]]);
    tri([[-1, -1], [1, 1], [-1, 1]]);
  };

  const level = (lvl, size, rgb) => {
    const bytes = size * size * 3;
    const texels = e.guest_alloc(bytes) >>> 0;
    const view = new Uint8Array(memory.buffer, toWasm(texels), bytes);
    for (let i = 0; i < size * size; i++) view.set(rgb, i * 3);
    glCall(CALL_INDEX.glTexImage2D, GL_TEXTURE_2D, lvl, 0x1907, size, size, 0, 0x1907, 0x1401, texels);
  };
  const minFilter = f => glCall(CALL_INDEX.glTexParameteri, GL_TEXTURE_2D, 0x2801, f);

  glCall(CALL_INDEX.glBindTexture, GL_TEXTURE_2D, 5);
  glCall(CALL_INDEX.glPixelStorei, 0x0CF5, 1);
  glCall(CALL_INDEX.glTexParameteri, GL_TEXTURE_2D, 0x2800, 0x2600);  // MAG_FILTER NEAREST
  level(0, 64, [255, 0, 0]);
  glCall(CALL_INDEX.glEnable, GL_TEXTURE_2D);

  const pixel = () => {
    const entry = e.gl_sw_entry() >>> 0;
    const u16 = o => new Uint16Array(memory.buffer.slice(entry + o, entry + o + 2))[0];
    const dib = new Int32Array(memory.buffer.slice(entry + 20, entry + 24))[0] >>> 0;
    return new Uint32Array(memory.buffer.slice(dib, dib + u16(18) * u16(14)))[
      (VP / 2) * (u16(18) / 4) + VP / 2] >>> 0;
  };
  const hex = v => `0x${v.toString(16)}`;
  const expect = (span, want, what) => {
    const before=[e.__gl6440_0.value,e.__gl6440_1.value];
    quad(span);
    const lod=e.__gl6440_0.value-before[0],lookup=e.__gl6440_1.value-before[1];
    if(lod){if(!process.env.SAM6440_ALLOW_OLD)assert.equal(lookup,lod,what+': one lookup per LOD texel, including miss');samples+=lod;}
    assert.strictEqual(pixel(), want, `${what}: got ${hex(pixel())}`);
  };

  // GL1.1 3.8.1 p97: an incomplete required chain disables texturing.
  // White is the incoming vertex color here, not a sampled texture value.
  expect(1, 0xFFFFFFFF, 'no levels above 0 disables texture');

  level(1, 32, [0, 255, 0]);
  level(2, 16, [0, 0, 255]);
  for (let l = 3; l <= 6; l++) level(l, 64 >> l, [0, 0, 255]);
  expect(0.5, RED, 'magnified face takes level 0');
  expect(1, GREEN, 'rho 2 takes level 1');
  expect(2, BLUE, 'rho 4 takes level 2');

  // A non-mipmap MIN_FILTER samples level 0 however small the face.
  minFilter(0x2601);
  expect(2, RED, 'MIN_FILTER LINEAR ignores the chain');
  minFilter(0x2700);
  expect(2, BLUE, 'NEAREST_MIPMAP_NEAREST uses it again');

  for(const filter of [0x2700,0x2701,0x2702,0x2703]) {
    minFilter(filter);
    for(const wrap of [0x2901,0x2900,0x812f,0x8370]) {
      for(const axis of [0x2802,0x2803])glCall(CALL_INDEX.glTexParameteri,GL_TEXTURE_2D,axis,wrap);
      expect(1,GREEN,'filter '+filter+' wrap '+wrap+' exact integer LOD');
    }
  }
  minFilter(0x2700);
  for(const axis of [0x2802,0x2803])glCall(CALL_INDEX.glTexParameteri,GL_TEXTURE_2D,axis,0x2901);

  // Re-specifying level 0 keeps the other levels, as GL does.
  level(0, 64, [255, 0, 0]);
  expect(1, GREEN, 'level 0 re-upload keeps level 1');

  // Missing required levels disable the whole texture, not just that level.
  glCall(CALL_INDEX.glBindTexture, GL_TEXTURE_2D, 6);
  level(0, 64, [255, 0, 0]);
  level(1, 32, [0, 255, 0]);
  expect(2, 0xFFFFFFFF, 'missing level 2 disables texture');

  // A real indexed DDSurface attached to the GL slot exercises the metadata
  // and palette reads between the first search and the old repeated search.
  // Layout offsets come from the maintained schema, never region addresses.
  glCall(CALL_INDEX.glBindTexture,GL_TEXTURE_2D,5);
  const slot=e.__gl6440_fn1(0),view=new DataView(memory.buffer),
    entry=e.__gl6440_fn2(view.getUint32(slot,true)),
    fields=require('../tools/layout-offsets.json').layouts.DxObject.fields,
    off=n=>fields.find(f=>f.name===n).offset,
    field=(ptr,n,value)=>{const f=fields.find(f=>f.name===n);view[f.size===2?'setUint16':'setUint32'](ptr+f.offset,value,true);};
  const indices=toWasm(e.guest_alloc(4)),palette=toWasm(e.guest_alloc(1024));
  new Uint8Array(memory.buffer,indices,4).fill(7);
  view.setUint32(palette+7*4,0x40c08040,true);
  const palEntry=e.__gl6440_fn3(3),palWrapper=e.__gl6440_fn5(e.__gl6440_fn4(palEntry),0x1234);
  field(palEntry,'misc1',palette);field(entry,'width',2);field(entry,'height',2);
  field(entry,'pitch',2);field(entry,'bpp',8);field(entry,'misc1',indices);
  e.__gl6440_fn6(entry,palWrapper);e.__gl6440_fn7(entry,0);
  const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
  for(const alpha of [false,true]) {
    field(palEntry,'misc2',alpha?0x400:0);
    const before=sha(Buffer.from(memory.buffer));
    for(const au of [1,2,3,0x2900])for(const av of [1,2,3,0x2900])for(const linear of [0,1]){
      const counts=[e.__gl6440_0.value,e.__gl6440_1.value];
      assert.equal(e.__gl6440_fn0(slot,0,.5,.5,au,av,linear,0x12345678)>>>0,alpha?0x404080c0:0xff4080c0,'indexed palette RGBA including alpha');
      if(!process.env.SAM6440_ALLOW_OLD)assert.equal(e.__gl6440_1.value-counts[1],1,'one palette-path lookup');
    }
    assert.equal(sha(Buffer.from(memory.buffer)),before,'entire guest memory unchanged by indexed sampling');
  }
  field(entry,'misc1',memory.buffer.byteLength-1);
  assert.throws(()=>e.__gl6440_fn0(slot,0,.75,.75,3,3,0,0),WebAssembly.RuntimeError,'invalid backing retains original Wasm access trap');
  assert(samples>0,'real LOD sampler executed');
  const globals=Object.keys(e).filter(k=>k.startsWith('__wrg')).map(k=>[k,String(e[k].value)]);
  globals.splice(-2); // diagnostic counters alone are excluded
  console.log('GL6440_STATE '+JSON.stringify({samples,memoryBytes:memory.buffer.byteLength,memorySHA256:sha(Buffer.from(memory.buffer)),globalsSHA256:sha(JSON.stringify(globals)),globalCount:globals.length}));
  console.log('PASS software GL mipmaps: level selection, MIN_FILTER modes, level 0 re-upload, incomplete texture disabled');
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});

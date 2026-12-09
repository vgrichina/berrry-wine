#!/usr/bin/env node
'use strict';
// The D3D9 GPU-stream buffer cache (src/09akg-d3d9-gps.wat $d9g_buffer,
// 64 slots, round-robin eviction) must not evict the index buffer an indexed
// draw has just looked up when the same draw then looks up its vertex buffer.
//
// GTA III (RenderWare on D3D8) crashed in its first controllable frame with
// "software executor: DRAW ...: ibuf N was never created or was released":
// DrawIndexedPrimitive looked up the bound index buffer first, a cache hit on
// the very slot the round-robin pointer named; the vertex buffer then missed
// and evicted that slot, releasing the index buffer's executor id ahead of
// the DRAW that names it.
//
// The frame below reproduces that order: one DIP puts the index buffer in
// slot 0, 62 DrawPrimitive calls on fresh vertex buffers fill slots 2..63 so
// the pointer wraps to 0, and a last DIP on a 64th vertex buffer hits the
// index buffer at the pointer and misses the vertex buffer. The executor
// throws on the DRAW, so before the fix this test dies at Present.
const assert = require('assert');
const { openD3d9GpsSession, triangleXyzrhw, RED, BLUE } = require('./helpers/d3d9-gps-session');

// vb0 + 62 DrawPrimitive buffers + the last DIP's buffer.
const VBUFS = 64;

(async () => {
  const s = await openD3d9GpsSession();
  try {
    const ok = async (name, args) => assert.strictEqual(await s.call(name, args), 0, name);
    await ok('IDirect3D9_CreateDevice', '[0,0,1,exports.get_main_hwnd(),0,ctx.d9g.pp,ctx.d9g.out]');
    await s.evaluate(`(()=>{const p=ctx.d9g;p.device=exports.guest_read32(p.out)>>>0;p.vbs=[];
      p.put=(ga,b)=>new Uint8Array(memory.buffer).set(b,exports.guest_to_wasm(ga));return true})()`);
    await s.evaluate(triangleXyzrhw());
    // A MANAGED buffer filled from guest bytes at $src; returns its expression.
    const buffer = async (index) => {
      const len = index ? 6 : 60;
      await ok(index ? 'IDirect3DDevice9_CreateIndexBuffer' : 'IDirect3DDevice9_CreateVertexBuffer',
        `[ctx.d9g.device,${len},0,${index ? 101 : 0x44},1,ctx.d9g.out,0]`);
      const ref = await s.evaluate('ctx.d9g.vbs.push(exports.guest_read32(ctx.d9g.out)>>>0)-1');
      await ok('IDirect3DBuffer9_Lock', `[ctx.d9g.vbs[${ref}],0,0,ctx.d9g.out,0]`);
      await s.evaluate(index
        ? 'ctx.d9g.put(exports.guest_read32(ctx.d9g.out)>>>0,[0,0,1,0,2,0]);true'
        : `ctx.d9g.put(exports.guest_read32(ctx.d9g.out)>>>0,
            [...new Uint8Array(memory.buffer,exports.guest_to_wasm(ctx.d9g.vertices),60)]);true`);
      await ok('IDirect3DBuffer9_Unlock', `[ctx.d9g.vbs[${ref}]]`);
      return `ctx.d9g.vbs[${ref}]`;
    };
    const ib = await buffer(true);
    const vbs = [];
    for (let i = 0; i < VBUFS; i++) vbs.push(await buffer(false));

    await ok('IDirect3DDevice9_SetRenderState', '[ctx.d9g.device,137,0]');
    await ok('IDirect3DDevice9_SetRenderState', '[ctx.d9g.device,22,1]');
    await ok('IDirect3DDevice9_SetFVF', '[ctx.d9g.device,0x44]');
    // Stage 0 passes the diffuse colour through (COLOROP / ALPHAOP =
    // SELECTARG2, ARG2 = CURRENT): no stage reads a texture set the FVF
    // lacks, so the draw goes out as a DRAW from the cached buffers.
    await ok('IDirect3DDevice9_SetTextureStageState', '[ctx.d9g.device,0,1,3]');
    await ok('IDirect3DDevice9_SetTextureStageState', '[ctx.d9g.device,0,4,3]');
    await ok('IDirect3DDevice9_Clear', `[ctx.d9g.device,0,0,1,${BLUE},0x3f800000,0]`);
    await ok('IDirect3DDevice9_SetIndices', `[ctx.d9g.device,${ib}]`);
    const dip = async (vb) => {
      await ok('IDirect3DDevice9_SetStreamSource', `[ctx.d9g.device,0,${vb},0,20]`);
      await ok('IDirect3DDevice9_DrawIndexedPrimitive', '[ctx.d9g.device,4,0,0,3,0,1]');
    };
    await dip(vbs[0]);
    for (let i = 1; i < VBUFS - 1; i++) {
      await ok('IDirect3DDevice9_SetStreamSource', `[ctx.d9g.device,0,${vbs[i]},0,20]`);
      await ok('IDirect3DDevice9_DrawPrimitive', '[ctx.d9g.device,4,0,1]');
    }
    await dip(vbs[VBUFS - 1]);
    await ok('IDirect3DDevice9_Present', '[ctx.d9g.device,0,0,0,0]');

    const st = await s.stats();
    // gps_stat 74 counts DRAWs from cached buffers, 72 buffer uploads, 73 cache hits.
    for (const [name, i] of [['bufferDraws', 74], ['bufferUploads', 72], ['bufferHits', 73]]) {
      st[name] = await s.evaluate(`exports.d3d9_gps_stat(${i})>>>0`);
    }
    assert.strictEqual(st.dead, 0, `the executor survived ${JSON.stringify(st)}\n${s.output().slice(-2000)}`);
    assert.strictEqual(st.declines, 0, JSON.stringify(st.reasons));
    assert.strictEqual(st.bufferDraws, VBUFS, `every draw went out from the buffer cache ${JSON.stringify(st)}`);
    assert.strictEqual(st.bufferHits, 1, `only the last DIP's index buffer hit ${JSON.stringify(st)}`);
    assert.strictEqual(st.gpuFrames, 1, JSON.stringify(st));
    assert.strictEqual(await s.call('IDirect3DDevice9_GetBackBuffer', '[ctx.d9g.device,0,0,0,ctx.d9g.surface]'), 0);
    await s.evaluate('ctx.d9g.bb=exports.guest_read32(ctx.d9g.surface)>>>0');
    await ok('IDirect3DSurface9_LockRect', '[ctx.d9g.bb,ctx.d9g.lr,0,1<<4]');
    const px = await s.evaluate(`(()=>{const p=ctx.d9g,pitch=exports.guest_read32(p.lr)|0,
      wa=exports.guest_to_wasm(exports.guest_read32(p.lr+4)>>>0),v=new DataView(memory.buffer),
      at=(x,y)=>v.getUint32(wa+y*pitch+x*4,true)>>>0;return {tl:at(1,1),br:at(7,7)}})()`);
    await ok('IDirect3DSurface9_UnlockRect', '[ctx.d9g.bb]');
    assert.strictEqual(px.tl >>> 0, RED, `inside the triangle ${px.tl.toString(16)}`);
    assert.strictEqual(px.br >>> 0, BLUE, `cleared outside ${px.br.toString(16)}`);
    const code = await s.close();
    assert.strictEqual(code, 0, s.output().slice(-2000));
    console.log(`PASS indexed draw keeps its index buffer across a vertex-buffer eviction: ${JSON.stringify(st)}`);
  } catch (error) {
    await s.close();
    console.error(s.output().split('\n').filter(l => /CRASH|Error/.test(l)).slice(0, 5).join('\n'));
    throw error;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

#!/usr/bin/env node
'use strict';
// Real public COM calls, indexed GPU-stream draws, and LockRect pixels.
// UT2003's narrow LINEAR Z interval must survive float state transport.
// Table fog overrides vertex/range fog and preserves alpha/discard/blending.
const assert = require('assert');
const { openD3d9GpsSession } = require('./helpers/d3d9-gps-session');
const bits = n => { const b = Buffer.alloc(4); b.writeFloatLE(n); return b.readUInt32LE(); };
const SRC = [192, 96, 32, 192], FOG = [32, 64, 128];
const argb = a => ((a[3] << 24) | (a[0] << 16) | (a[1] << 8) | a[2]) >>> 0;
async function run(gps, extra) {
  const s = await openD3d9GpsSession({ gps, size: 8, extra });
  try {
    const ok = async (n, a) => assert.strictEqual(await s.call(n, a), 0, n);
    const rs = (n, v) => ok('IDirect3DDevice9_SetRenderState', `[ctx.d9g.device,${n},${v >>> 0}]`);
    await ok('IDirect3D9_CreateDevice', '[0,0,1,exports.get_main_hwnd(),0,ctx.d9g.pp,ctx.d9g.out]');
    await s.evaluate('ctx.d9g.device=exports.guest_read32(ctx.d9g.out)>>>0;true');
    await ok('IDirect3DDevice9_GetBackBuffer', '[ctx.d9g.device,0,0,0,ctx.d9g.surface]');
    await s.evaluate('ctx.d9g.bb=exports.guest_read32(ctx.d9g.surface)>>>0;true');
    // The window backbuffer is opaque; use an explicit A8 render target
    // so alpha preservation is observable rather than hidden by X8 storage.
    await ok('IDirect3DDevice9_CreateRenderTarget', '[ctx.d9g.device,8,8,21,0,0,1,ctx.d9g.out,0]');
    await s.evaluate('ctx.d9g.target=exports.guest_read32(ctx.d9g.out)>>>0;true');
    await ok('IDirect3DDevice9_SetRenderTarget', '[ctx.d9g.device,0,ctx.d9g.target]');
    await rs(22, 1); await rs(137, 0); await rs(28, 1); await rs(34, argb([...FOG, 255]));
    await rs(140, 99); await rs(48, 1); // irrelevant under table fog
    await ok('IDirect3DDevice9_SetTextureStageState', '[ctx.d9g.device,0,1,2]'); // SELECTARG1
    await ok('IDirect3DDevice9_SetTextureStageState', '[ctx.d9g.device,0,2,0]'); // DIFFUSE
    await ok('IDirect3DDevice9_SetTextureStageState', '[ctx.d9g.device,0,4,2]');
    await ok('IDirect3DDevice9_SetTextureStageState', '[ctx.d9g.device,0,5,0]');
    await ok('IDirect3DDevice9_CreateVertexBuffer', '[ctx.d9g.device,240,0,0,1,ctx.d9g.out,0]');
    await s.evaluate('ctx.d9g.vb=exports.guest_read32(ctx.d9g.out)>>>0;true');
    await ok('IDirect3DDevice9_CreateIndexBuffer', '[ctx.d9g.device,7734,0,101,1,ctx.d9g.out,0]');
    await s.evaluate('ctx.d9g.ib=exports.guest_read32(ctx.d9g.out)>>>0;true');
    await ok('IDirect3DBuffer9_Lock', '[ctx.d9g.ib,0,0,ctx.d9g.out,0]');
    await s.evaluate(`(()=>{const p=ctx.d9g,wa=exports.guest_to_wasm(exports.guest_read32(p.out));
      new Uint16Array(memory.buffer,wa,3867).fill(0);new Uint16Array(memory.buffer,wa+7710,12).set([0,1,3,3,1,4,1,2,4,4,2,5]);return true})()`);
    await ok('IDirect3DBuffer9_Unlock', '[ctx.d9g.ib]');
    await ok('IDirect3DDevice9_SetIndices', '[ctx.d9g.device,ctx.d9g.ib]');
    await ok('IDirect3DDevice9_SetStreamSource', '[ctx.d9g.device,0,ctx.d9g.vb,0,40]');
    let frames = 0;
    const draw = async ({mode = 3, z = .5, start = 0, end = 1, density = 1, transformed = false, enabled = 1, discard = false, blend = false, ramp = false}, label, factor) => {
      await rs(35, mode); await rs(36, bits(start)); await rs(37, bits(end)); await rs(38, bits(density)); await rs(28, enabled);
      for (const [state, expected] of [[35,mode],[36,bits(start)],[37,bits(end)],[38,bits(density)],[28,enabled]]) {
        await ok('IDirect3DDevice9_GetRenderState',`[ctx.d9g.device,${state},ctx.d9g.out]`);
        assert.strictEqual(await s.evaluate('exports.guest_read32(ctx.d9g.out)>>>0'), expected, 'fog state roundtrip');
      }
      await rs(15, +discard); await rs(25, 5); await rs(24, 200);
      await rs(27, +blend); await rs(19, 5); await rs(20, 6);
      await ok('IDirect3DDevice9_SetFVF', `[ctx.d9g.device,${transformed ? 0x244 : 0x242}]`);
      await ok('IDirect3DBuffer9_Lock', '[ctx.d9g.vb,0,0,ctx.d9g.out,0]');
      await s.evaluate(`(()=>{const p=ctx.d9g,wa=exports.guest_to_wasm(exports.guest_read32(p.out)),v=new DataView(memory.buffer);
        new Uint8Array(memory.buffer,wa,240).fill(0);
        [[0,0],[4,0],[8,0],[0,8],[4,8],[8,8]].forEach(([x,y],i)=>{const a=wa+i*40;
          v.setFloat32(a,${transformed} ? x : x/4-1,true);v.setFloat32(a+4,${transformed} ? y : 1-y/4,true);
          v.setFloat32(a+8,${ramp} ? .25+x/16 : ${z},true);if(${transformed})v.setFloat32(a+12,1,true);
          v.setUint32(a+${transformed ? 16 : 12},${argb(SRC)},true);});return true})()`);
      await ok('IDirect3DBuffer9_Unlock', '[ctx.d9g.vb]');
      await ok('IDirect3DDevice9_Clear', '[ctx.d9g.device,0,0,1,0xff000000,0x3f800000,0]');
      await ok('IDirect3DDevice9_DrawIndexedPrimitive', '[ctx.d9g.device,4,0,0,6,3855,4]');
      await ok('IDirect3DDevice9_Present', '[ctx.d9g.device,0,0,0,0]');
      await ok('IDirect3DSurface9_LockRect', '[ctx.d9g.target,ctx.d9g.lr,0,16]');
      const pixels = await s.evaluate(`(()=>{const p=ctx.d9g,wa=exports.guest_to_wasm(exports.guest_read32(p.lr+4)),pitch=exports.guest_read32(p.lr),v=new DataView(memory.buffer),a=[];
        for(let y=1;y<7;y++)for(let x=1;x<7;x++)a.push(v.getUint32(wa+y*pitch+x*4,true)>>>0);return a})()`);
      await ok('IDirect3DSurface9_UnlockRect', '[ctx.d9g.target]');
      for (const [i, p] of pixels.entries()) {
        // Integer D3D pixel centres; z is screen-linear, even though the
        // nonlinear fog factor must be evaluated after interpolation.
        const f = ramp ? Math.exp(-Math.pow(.25+(1+i%6)/16, mode===1?1:2)) : factor;
        const expected = discard ? [0,0,0,255] : [...SRC.slice(0,3).map((c,i)=>(c*f+FOG[i]*(1-f))*(blend?192/255:1)), blend ? 192*192/255+63 : 192];
        const got = [(p>>>16)&255,(p>>>8)&255,p&255,p>>>24];
        got.forEach((v,c)=>assert(Math.abs(v-expected[c])<=1.1, `${gps} ${label} pixel${i} channel${c}: ${got} expected ${expected}`));
      }
      frames++;
    };
    for (const transformed of [false, true]) {
      const start = 1-1/65536;
      for (const [z, f] of [[start-1/65536,1],[start,1],[(start+1)/2,.5],[1,0]])
        await draw({transformed,z,start,end:1}, `UT LINEAR ${z} POSITIONT=${transformed}`, f);
      for (const mode of [1,2]) await draw({transformed,mode}, `EXP mode${mode} POSITIONT=${transformed}`, Math.exp(mode===1?-.5:-.25));
      for (const mode of [1,2]) await draw({transformed,mode,ramp:true}, `per-pixel EXP mode${mode} POSITIONT=${transformed}`);
      await draw({transformed,enabled:0}, 'disabled', 1);
      await draw({transformed,discard:true}, 'alpha discard', .5);
      await draw({transformed,blend:true}, 'alpha framebuffer blend', .5);
    }
    // A programmed VS need not write oFog when the raster uses table fog.
    await s.evaluate(`ctx.d9g.tokens=exports.guest_alloc(96)>>>0;ctx.d9g.u32(ctx.d9g.tokens,[0xfffe0101,
      31,0x80000000,0x900f0000,31,0x8000000a,0x900f0001,
      1,0xc00f0000,0x90e40000,1,0xd00f0000,0x90e40001,0xffff]);true`);
    await ok('IDirect3DDevice9_CreateVertexShader','[ctx.d9g.device,ctx.d9g.tokens,ctx.d9g.out]');
    await s.evaluate('ctx.d9g.vs=exports.guest_read32(ctx.d9g.out)>>>0;true');
    await ok('IDirect3DDevice9_SetVertexShader','[ctx.d9g.device,ctx.d9g.vs]');
    await draw({}, 'guest VS without oFog', .5);
    await s.evaluate('ctx.d9g.u32(ctx.d9g.tokens,[0xffff0101,1,0x800f0000,0x90e40000,0xffff]);true');
    await ok('IDirect3DDevice9_CreatePixelShader','[ctx.d9g.device,ctx.d9g.tokens,ctx.d9g.out]');
    await s.evaluate('ctx.d9g.ps=exports.guest_read32(ctx.d9g.out)>>>0;true');
    await ok('IDirect3DDevice9_SetPixelShader','[ctx.d9g.device,ctx.d9g.ps]');
    await draw({}, 'guest VS+PS1.1 table fog', .5);
    await ok('IDirect3DDevice9_SetVertexShader','[ctx.d9g.device,0]');
    await draw({}, 'fixed VS+PS1.1 table fog', .5);
    const stats = await s.stats();
    assert.strictEqual(stats.declines, 0, JSON.stringify(stats));
    assert.strictEqual(stats.gpuFrames, frames);
    await s.call('IDirect3DDevice9_SetPixelShader','[ctx.d9g.device,0]');
    for (const n of ['vs','ps']) await s.call('IDirect3DShader9_Release',`[ctx.d9g.${n}]`);
    await s.evaluate('exports.guest_free(ctx.d9g.tokens);true');
    for (const name of ['vb','ib']) await s.call('IDirect3DBuffer9_Release', `[ctx.d9g.${name}]`);
    await s.call('IDirect3DDevice9_SetRenderTarget','[ctx.d9g.device,0,ctx.d9g.bb]');
    await s.call('IDirect3DSurface9_Release','[ctx.d9g.target]');
    await s.call('IDirect3DSurface9_Release','[ctx.d9g.bb]');
    await s.call('IDirect3DDevice9_Release','[ctx.d9g.device]');
    assert.strictEqual(await s.close(), 0, s.output());
    console.log(`PASS ${gps}: ${frames} indexed tablefog API/render frames, 36 interior pixels each, stride40/INDEX16/start3855/prims4`);
  } catch (e) { console.error(s.output().slice(-3500)); await s.close(); throw e; }
}
(async()=>{
  await run('software', []);
  if(process.argv.includes('--webgl')) await run('webgl', ['--headless-gl']);
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});

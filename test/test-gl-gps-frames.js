#!/usr/bin/env node
'use strict';
// Software GL on the GPU stream v2 ring (src/09a8gt-gl-gps.wat, --gl-gps):
// one scene through the real opengl32 thunks on the software path and on
// the producer + software executor, compared pixel for pixel (within 1 per
// channel) on the presented front buffer.
//
//   1. A GPU frame: clear, a Gouraud quad, a logic-op quad (XOR) and a
//      partial colour mask, all on the executor (no decline, no readback
//      until the front is fetched).
//   2. A decline-to-software frame: polygon stipple (reason 3) sends the whole
//      frame to the CPU; the next frame stays software, the one after is GPU.
//   3. Stencil: the first stencil draw declines (4: the executor's depth
//      target is D16 and holds no stencil); the next full depth+stencil clear
//      makes it D24S8 and the stencil frame runs on the GPU.
//   4. Multitexture with two textures that hash to the same producer
//      texture-cache bucket (Quake 3 q3dm1 on the WebGL/null executors,
//      2026-11-18): making unit 1's executor texture must not release unit
//      0's, which the primitive's BIND then names ("BIND ...: slot 0
//      texture N was never created or was released").
const assert = require('assert');
const { bothArms, bootGlGps } = require('./helpers/gl-gps-context');

const GL_COLOR_LOGIC_OP = 0xbf2, GL_XOR = 0x1506, GL_POLYGON_STIPPLE = 0xb42, GL_STENCIL_TEST = 0xb90;
const GL_DEPTH_TEST = 0xb71;
const CAP_DS_READBACK = require('../lib/gpu-stream.generated').CONST.CAP_DS_READBACK;
const DECLINES = require('../lib/gl-gps-declines.generated');
// The return address the helper's call() leaves on the guest stack.
const CALL_RET = 0x12345678;
const ALL = 0x4000 | 0x100 | 0x400;

(async () => {
  // 1. GPU frame.
  {
    const r = await bothArms(g => {
      g.clear([0.1, 0.2, 0.3, 1], ALL);
      g.prim(7, [{ x: -1, y: -1, c: [1, 0, 0, 1] }, { x: 0.5, y: -1, c: [0, 1, 0, 1] },
        { x: 0.5, y: 0.5, c: [0, 0, 1, 1] }, { x: -1, y: 0.5, c: [1, 1, 1, 1] }]);
      g.call('glLogicOp', [GL_XOR]); g.call('glEnable', [GL_COLOR_LOGIC_OP]);
      g.quad(-0.5, -0.5, 1, 1, [1, 1, 0, 1]);
      g.call('glDisable', [GL_COLOR_LOGIC_OP]);
      g.call('glColorMask', [0, 1, 0, 1]);
      g.quad(0, -1, 1, 0, [1, 0.5, 1, 1]);
      g.call('glColorMask', [1, 1, 1, 1]);
      g.swap();
    });
    const s = r.gp.stats();
    assert.ok(r.cmp.ok, `GPU frame matches software within 1: ${JSON.stringify(r.cmp)}`);
    assert.ok(r.cmp.differ < r.swPic.px.length, 'scene is not empty');
    assert.strictEqual(s.declines, 0, `no declines: ${JSON.stringify(s.reasons)}`);
    assert.ok(s.gpuFrames >= 1 && s.swFrames === 0, `GPU frame: ${JSON.stringify(s)}`);
    assert.ok(s.draws >= 3, 'the producer took the draws');
    console.log(`PASS GPU frame (logic op + colour mask) worst=${r.cmp.worst} differ=${r.cmp.differ}`);
  }
  // 2. A declined frame, then a GPU frame.
  {
    let mid;
    const r = await bothArms(g => {
      const pat = g.e.guest_alloc(128) >>> 0;
      new Uint8Array(g.memory.buffer, g.wa(pat), 128).fill(0xaa);
      g.call('glPolygonStipple', [pat]);
      g.clear([0, 0, 0, 1], ALL);
      g.call('glEnable', [GL_POLYGON_STIPPLE]);
      g.quad(-1, -1, 1, 1, [1, 1, 1, 1]);
      g.call('glDisable', [GL_POLYGON_STIPPLE]);
      g.swap();
      mid = g.front();
      // A frame after a declined one stays software (09a8gt $glg_armed);
      // the one after that is GPU again.
      for (let i = 0; i < 2; i++) {
        g.clear([0, 0, 0, 1], ALL);
        g.quad(-1, -1, 0, 0, [0, 1, 0, 1]);
        g.swap();
      }
      return mid;
    });
    const s = r.gp.stats();
    // Last-decline diagnostics: reason, guest return address of the GL call
    // (glEnd) it happened in, and the fallback sequence counter.
    assert.strictEqual(r.gp.e.gl_gps_last_decline(), 3, 'last decline is the stipple');
    assert.strictEqual(DECLINES.name(r.gp.e.gl_gps_last_decline()), 'polygon stipple');
    assert.strictEqual(r.gp.e.gl_gps_last_decline_eip() >>> 0, CALL_RET, 'decline EIP is the GL call return address');
    assert.strictEqual(r.gp.e.gl_gps_decline_seq(), s.declines, 'sequence counts every decline');
    assert.ok(r.gp.e.gl_gps_readback_count() >= s.readbacks, 'readback count includes colour readbacks');
    assert.strictEqual(r.sw.e.gl_gps_decline_seq(), 0, 'no fallback without the producer');
    assert.strictEqual(r.sw.e.gl_gps_last_decline(), 0);
    assert.ok(r.cmp.ok, `frame after the declined one matches: ${JSON.stringify(r.cmp)}`);
    const { comparePictures } = require('./helpers/gl-gps-context');
    const c1 = comparePictures(r.swOut, r.gpOut, 1);
    assert.ok(c1.ok, `declined (software) frame matches: ${JSON.stringify(c1)}`);
    assert.strictEqual(s.reasons[3], 1, `one stipple decline: ${JSON.stringify(s.reasons)}`);
    assert.ok(s.swFrames === 2 && s.gpuFrames === 1, `two SW frames, then a GPU one: sw=${s.swFrames} gpu=${s.gpuFrames}`);
    console.log(`PASS decline-to-software frame then GPU (sw=${s.swFrames} gpu=${s.gpuFrames} sites=${JSON.stringify(s.sites)})`);
  }
  // GPU depth must survive a mid-frame CPU fallback (Q3 glEnd trap).
  {
    const scene = g => {
      g.clear([0, 0, 0, 1], ALL);
      g.call('glEnable', [0xb71]); // DEPTH_TEST, default LESS and writes on
      const q = (x0, y0, x1, y1, z, c) => g.prim(7,
        [{x:x0,y:y0,z}, {x:x1,y:y0,z}, {x:x1,y:y1,z}, {x:x0,y:y1,z}], c);
      q(-1, -1, 0, 0, -1, [0, 1, 0, 1]);
      q(0, 0, 1, 1, 0.5, [0, 0, 1, 1]);
      const pat = g.e.guest_alloc(128) >>> 0;
      new Uint8Array(g.memory.buffer, g.wa(pat), 128).fill(255);
      g.call('glPolygonStipple', [pat]); g.call('glEnable', [GL_POLYGON_STIPPLE]);
      // Near green must survive LESS; nearer red replaces blue;
      // red also fills the two untouched (clear-depth) quadrants.
      q(-1, -1, 1, 1, -0.5, [1, 0, 0, 1]);
      g.call('glDisable', [GL_POLYGON_STIPPLE]);
      q(-1, -1, 1, 1, 0, [1, 1, 1, 1]); // must remain occluded by CPU writes
      g.swap();
    };
    const r = await bothArms(scene);
    assert.ok(r.cmp.ok, `GPU depth -> CPU depth matches native software: ${JSON.stringify(r.cmp)}`);
    assert.deepStrictEqual([...new Set(r.gpPic.px)].sort(), [0x00ff00, 0xff0000].sort(), 'both depth outcomes visible');
    assert.ok(r.gp.stats().draws >= 1 && r.gp.stats().reasons[3] >= 1, `GPU writes precede stipple fallback: ${JSON.stringify(r.gp.stats())}`);
    const unsupported = await bootGlGps({ dropCaps: 1024 });
    assert.throws(() => scene(unsupported), WebAssembly.RuntimeError, 'missing depth-readback capability retains lost-depth trap');
    assert.strictEqual(unsupported.failCode(), 20, 'the trap is the lost-depth $glg_fail(20)');
    console.log('PASS depth handoff: occlusion, orientation, CPU writes and missing-capability guard');
  }
  // Strict mode: the first fallback traps at the declining draw with
  // $glg_fail(100 + reason), and the diagnostics already name it.
  {
    const g = await bootGlGps();
    g.e.gl_gps_strict(1);
    const pat = g.e.guest_alloc(128) >>> 0;
    new Uint8Array(g.memory.buffer, g.wa(pat), 128).fill(0xaa);
    g.call('glPolygonStipple', [pat]);
    g.clear([0, 0, 0, 1], ALL);
    g.quad(-1, -1, 0, 0, [0, 1, 0, 1]);
    assert.strictEqual(g.e.gl_gps_decline_seq(), 0, 'no fallback before the stipple');
    g.call('glEnable', [GL_POLYGON_STIPPLE]);
    assert.throws(() => g.quad(-1, -1, 1, 1, [1, 1, 1, 1]), WebAssembly.RuntimeError, 'strict mode traps');
    assert.strictEqual(g.failCode(), 100 + 3, 'trap code is 100 + reason');
    assert.strictEqual(g.e.gl_gps_last_decline(), 3);
    assert.strictEqual(g.e.gl_gps_last_decline_eip() >>> 0, CALL_RET);
    assert.strictEqual(g.e.gl_gps_decline_seq(), 1);
    assert.strictEqual(g.stats().declines, 0, 'trapped before the decline moved any state');
    assert.strictEqual(DECLINES.strictTrapBase, 100);
    console.log('PASS strict mode: trap 103 at the stipple draw, last decline 3 @ call return');
  }
  // D24S8: GPU depth and stencil survive a mid-frame CPU fallback. Two
  // stencil frames first (the first declines 4 and asks for D24S8, whose
  // full clear in the second remakes the DS), then a GPU frame writes depth
  // and stencil and a stipple sends it to software. $combined: the first CPU
  // draw needs depth and stencil together (one D24S8 readback); otherwise
  // a stencil-only draw, then a depth-only one (two readbacks).
  {
    const scene = combined => g => {
      const prep = () => {
        g.call('glClearStencil', [0]);
        g.clear([0, 0, 0, 1], ALL);
        g.call('glEnable', [GL_STENCIL_TEST]);
        g.call('glStencilFunc', [0x207, 1, 255]); g.call('glStencilOp', [0x1e00, 0x1e00, 0x1e01]);
        g.quad(-1, -1, 1, 1, [0, 0, 0, 1]);
        g.call('glDisable', [GL_STENCIL_TEST]);
        g.swap();
      };
      prep(); prep();
      const before = g.stats();
      const q = (x0, y0, x1, y1, z, c) => g.prim(7,
        [{x:x0,y:y0,z}, {x:x1,y:y0,z}, {x:x1,y:y1,z}, {x:x0,y:y1,z}], c);
      g.call('glClearStencil', [0]);
      g.clear([0, 0, 0, 1], ALL);
      g.call('glEnable', [GL_DEPTH_TEST]);
      q(-1, -1, 0, 0, -1, [0, 1, 0, 1]);                       // green, near, bottom-left
      g.call('glEnable', [GL_STENCIL_TEST]);
      g.call('glStencilOp', [0x1e00, 0x1e00, 0x1e01]);
      g.call('glStencilFunc', [0x207, 1, 255]); q(0, 0, 1, 1, 0.5, [0, 0, 1, 1]);   // blue top-right, s=1
      g.call('glStencilFunc', [0x207, 2, 255]); q(-1, 0, 0, 1, 0.9, [1, 0, 1, 1]);  // magenta top-left, s=2
      const mid = g.stats();
      const pat = g.e.guest_alloc(128) >>> 0;
      new Uint8Array(g.memory.buffer, g.wa(pat), 128).fill(255);
      g.call('glPolygonStipple', [pat]); g.call('glEnable', [GL_POLYGON_STIPPLE]);
      g.call('glStencilOp', [0x1e00, 0x1e00, 0x1e00]);
      g.call('glStencilFunc', [0x202, 1, 255]);                // EQUAL 1: only the GPU's top-right
      if (!combined) g.call('glDisable', [GL_DEPTH_TEST]);
      q(-1, -1, 1, 1, -0.5, [1, 0, 0, 1]);                     // red where stencil 1
      // Still stippled: a draw after a declined one would otherwise go back
      // to the GPU mid-frame ($glg_enter) and never test the CPU depth.
      g.call('glDisable', [GL_STENCIL_TEST]);
      g.call('glEnable', [GL_DEPTH_TEST]);
      q(-1, -1, 1, 1, 0.8, [1, 1, 1, 1]);                      // white: beats magenta (0.95) and clear
      g.call('glDisable', [GL_POLYGON_STIPPLE]);
      g.call('glDisable', [GL_DEPTH_TEST]);
      g.call('glEnable', [GL_STENCIL_TEST]);
      g.call('glStencilFunc', [0x202, 2, 255]);
      q(-1, -1, 1, 1, 0, [0, 1, 1, 1]);                        // cyan where stencil 2
      g.call('glDisable', [GL_STENCIL_TEST]);
      g.swap();
      return { before, mid, after: g.stats() };
    };
    for (const combined of [true, false]) {
      const r = await bothArms(scene(combined));
      const { before, mid, after } = r.gpOut;
      assert.ok(mid.draws - before.draws >= 2 && mid.declines === before.declines,
        `depth+stencil frame starts on the GPU: ${JSON.stringify({ before, mid })}`);
      assert.ok(after.reasons[3] >= 1, 'stipple sends it to software');
      assert.strictEqual(after.dsReadbacks, combined ? 1 : 2, `D24S8 readbacks: ${JSON.stringify(after)}`);
      assert.ok(r.cmp.ok, `D24S8 GPU depth+stencil -> CPU matches software: ${JSON.stringify(r.cmp)}`);
      assert.deepStrictEqual([...new Set(r.gpPic.px)].sort(), [0x00ff00, 0xff0000, 0x00ffff, 0xffffff].sort(),
        'green (depth), red (stencil 1 + depth), cyan (stencil 2) and white all visible');
      console.log(`PASS D24S8 handoff (${combined ? 'depth+stencil in one readback' : 'stencil, then depth'}): readbacks=${after.dsReadbacks}`);
    }
    const unsupported = await bootGlGps({ dropCaps: CAP_DS_READBACK });
    assert.throws(() => scene(true)(unsupported), WebAssembly.RuntimeError, 'missing D24S8 readback capability retains the lost-depth trap');
    assert.strictEqual(unsupported.failCode(), 20);
    console.log('PASS D24S8 missing-capability guard: $glg_fail(20)');
  }
  // 3. Stencil.
  {
    const scene = g => {
      g.call('glClearStencil', [0]);
      g.clear([0, 0, 0, 1], ALL);
      g.call('glEnable', [GL_STENCIL_TEST]);
      g.call('glStencilFunc', [0x207, 1, 255]); g.call('glStencilOp', [0x1e00, 0x1e00, 0x1e01]);
      g.quad(-1, -1, 0, 1, [0, 0, 1, 1]);
      g.call('glStencilFunc', [0x202, 1, 255]); g.call('glStencilOp', [0x1e00, 0x1e00, 0x1e00]);
      g.quad(-1, -1, 1, 0, [1, 0, 0, 1]);
      g.call('glDisable', [GL_STENCIL_TEST]);
      g.swap();
    };
    const r = await bothArms(g => [1, 2, 3, 4].map(() => { scene(g); return g.stats(); }));
    const per = r.gpOut;
    console.log('stencil frames', JSON.stringify(per.map(s => ({ gpu: s.gpuFrames, sw: s.swFrames, d: s.declines, r: s.reasons }))));
    assert.ok(r.cmp.ok, `stencil frame matches: ${JSON.stringify(r.cmp)}`);
    assert.ok(per[0].reasons[4] >= 1 && per[0].swFrames === 1, 'the first stencil frame declines (D16 executor depth)');
    assert.strictEqual(per[3].gpuFrames - per[2].gpuFrames, 1, 'a later stencil frame runs on the GPU');
    assert.strictEqual(per[3].declines, per[2].declines, 'and declines nothing');
    console.log(`PASS stencil: declined first, then on the GPU (worst=${r.cmp.worst})`);
  }
  // 5. The drawable grows (Warcraft III's maximized window after the page
  //    goes full size): the producer binds larger RTs and stays on the
  //    executor. It used to turn itself off for the run (reason 24, "target
  //    grew past the executor's device size") and left the browser black.
  {
    const frame = g => {
      g.clear([0.2, 0.1, 0.3, 1], ALL);
      g.prim(4, [{ x: -1, y: -1, c: [1, 0, 0, 1] }, { x: 1, y: -1, c: [0, 1, 0, 1] }, { x: 0, y: 1, c: [0, 0, 1, 1] }]);
      g.swap();
    };
    const r = await bothArms(g => {
      frame(g);
      const n = g.size * 2;
      g.e.probe_window(42, n, n);
      g.call('glViewport', [0, 0, n, n]);
      frame(g);
      return g.stats();
    });
    const s = r.gpOut;
    assert.strictEqual(r.gpPic.w, 32, `the drawable grew: ${r.gpPic.w}x${r.gpPic.h}`);
    assert.ok(r.cmp.ok, `grown frame matches software: ${JSON.stringify(r.cmp)}`);
    assert.strictEqual(s.declines, 0, `no declines: ${JSON.stringify(s.reasons)}`);
    assert.strictEqual(s.gpuFrames, 2, `both frames on the executor: ${JSON.stringify(s)}`);
    assert.strictEqual(r.gp.e.gl_gps_active(), 1, 'the arm stays on');
    console.log(`PASS grown drawable: 16x16 then 32x32 on the executor (worst=${r.cmp.worst})`);
  }
  // 6. A scissored clear over the whole target is a full clear: it puts the
  //    depths back in step after CPU depth writes. Warcraft III scissors
  //    every clear to its window, and used to stay in software for the whole
  //    run ("depth not in sync"). One pixel less stays partial, and a clear
  //    under glDepthMask(0) leaves both depths alone.
  {
    const scene = box => g => {
      const q = (z, c) => g.prim(7, [{ x: -1, y: -1, z }, { x: 1, y: -1, z }, { x: 1, y: 1, z }, { x: -1, y: 1, z }], c);
      const pat = g.e.guest_alloc(128) >>> 0;
      new Uint8Array(g.memory.buffer, g.wa(pat), 128).fill(255);
      g.call('glPolygonStipple', [pat]);
      g.call('glEnable', [GL_DEPTH_TEST]);
      g.clear([0, 0, 0, 1], ALL);
      g.call('glEnable', [GL_POLYGON_STIPPLE]);
      q(-0.5, [1, 0, 0, 1]);                       // CPU depth is now ahead
      g.call('glDisable', [GL_POLYGON_STIPPLE]);
      g.swap();
      g.call('glEnable', [0xc11]);
      g.call('glScissor', [0, 0, box(g.size), g.size]);
      for (let i = 0; i < 4; i++) {
        g.clear([0, 0, 0.5, 1], 0x4100);
        q(0.5, [0, 1, 0, 1]);
        g.swap();
      }
      return g.stats();
    };
    const full = await bothArms(scene(n => n)), part = await bothArms(scene(n => n - 1));
    for (const [name, r] of [['full', full], ['partial', part]])
      assert.ok(r.cmp.ok, `${name} scissored clear matches software: ${JSON.stringify(r.cmp)}`);
    assert.ok(full.gpOut.gpuFrames >= 3, `covering scissor returns to the GPU: ${JSON.stringify(full.gpOut)}`);
    assert.strictEqual(part.gpOut.gpuFrames, 0, `partial scissor keeps the CPU depth: ${JSON.stringify(part.gpOut)}`);
    const masked = await bothArms(g => {
      const q = (z, c) => g.prim(7, [{ x: -1, y: -1, z }, { x: 0, y: -1, z }, { x: 0, y: 1, z }, { x: -1, y: 1, z }], c);
      g.call('glEnable', [GL_DEPTH_TEST]);
      g.clear([0, 0, 0, 1], ALL);
      q(-0.5, [1, 0, 0, 1]);
      g.call('glDepthMask', [0]);
      g.clear([0, 0, 0.5, 1], 0x4100);             // colour only
      g.call('glDepthMask', [1]);
      q(0.5, [0, 1, 0, 1]);                        // still hidden
      g.swap();
    });
    assert.ok(masked.cmp.ok, `masked depth clear matches software: ${JSON.stringify(masked.cmp)}`);
    assert.strictEqual(new Set(masked.gpPic.px).size, 1, 'the far quad stays hidden');
    console.log(`PASS scissored clears: full box gpu=${full.gpOut.gpuFrames}, one short gpu=0; masked depth clear kept`);
  }
  // 4. Unit 0's executor texture survives the cache eviction unit 1's makes.
  {
    const TEX2D = 0xde1, T0 = 0x84c0, T1 = 0x84c1, N = 96, BASE = 100;
    const make = (g, name) => {
      const px = g.e.guest_alloc(64) >>> 0, v = new Uint8Array(g.memory.buffer, g.wa(px), 64);
      for (let i = 0; i < 16; i++) v.set([(name * 53 + i * 37) & 255, (name * 29 + i * 91) & 255, (name * 71 + i * 15) & 255, 255], i * 4);
      g.call('glBindTexture', [TEX2D, name]);
      g.call('glTexImage2D', [TEX2D, 0, 0x1908, 4, 4, 0, 0x1908, 0x1401, px]);
      g.call('glTexParameteri', [TEX2D, 0x2801, 0x2600]);
      g.call('glTexParameteri', [TEX2D, 0x2800, 0x2600]);
    };
    // N textures, each drawn once on unit 0: name -> producer cache bucket.
    // The same calls on every boot, so the texel addresses (and buckets) of
    // the probe run are the ones the scene's producer arm gets.
    const fill = g => {
      const bucket = new Map();
      g.clear([0, 0, 0, 1], ALL);
      g.call('glEnable', [TEX2D]);
      for (let k = 0; k < N; k++) {
        make(g, BASE + k);
        g.quad(-1, -1, 1, 1, [1, 1, 1, 1], { t: [[0, 0], [1, 0], [1, 1], [0, 1]] });
        bucket.set(BASE + k, g.e.probe_tex_bucket());
      }
      return bucket;
    };
    const probe = await bootGlGps();
    const seen = new Map(), buckets = fill(probe);
    let pair = null;
    for (const [name, b] of buckets) {
      if (seen.has(b)) { pair = [seen.get(b), name]; break; }
      seen.set(b, name);
    }
    assert.ok(pair, `two of ${N} textures share a texture-cache bucket`);
    const [A, B] = pair;
    // Unit 0 = A (B, drawn after it, holds their bucket), unit 1 = B.
    const scene = g => {
      const b = fill(g);
      g.clear([0, 0, 0, 1], ALL);
      g.call('glBindTexture', [TEX2D, A]);
      g.call('glActiveTextureARB', [T1]);
      g.call('glBindTexture', [TEX2D, B]);
      g.call('glEnable', [TEX2D]);
      g.call('glColor4f', [1, 1, 1, 1].map(g.f));
      g.call('glBegin', [7]);
      for (const [x, y, s, t] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
        g.call('glMultiTexCoord2fARB', [T0, g.f(s), g.f(t)]);
        g.call('glMultiTexCoord2fARB', [T1, g.f(1 - t), g.f(s)]);
        g.call('glVertex3f', [g.f(x), g.f(y), g.f(0)]);
      }
      g.call('glEnd');
      g.call('glDisable', [TEX2D]);
      g.call('glActiveTextureARB', [T0]);
      g.call('glDisable', [TEX2D]);
      g.swap();
      return { same: b.get(A) === b.get(B), stats: g.stats() };
    };
    const r = await bothArms(scene);
    const st = r.gpOut.stats;
    assert.ok(r.gpOut.same, `textures ${A} and ${B} share a bucket on the producer arm too`);
    assert.ok(r.cmp.ok, `two-unit draw matches software: ${JSON.stringify(r.cmp)}`);
    assert.strictEqual(st.declines, 0, `no declines: ${JSON.stringify(st.reasons)}`);
    assert.ok(st.gpuFrames >= 1, `a GPU frame: ${st.gpuFrames}`);
    console.log(`PASS bucket-sharing units: textures ${A}/${B} bound together (worst=${r.cmp.worst})`);
  }
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; });

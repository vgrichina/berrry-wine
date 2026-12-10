#!/usr/bin/env node
'use strict';

// Ordinary Quake II GL demo1 movement/camera/fire, fixed deterministic work.
// Run under native-supervise.cjs on an owned quiet benchmark box. This is a
// direct process-CPU recipe, not a WARP or native-engine receipt adapter.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
let state;
// PERF_CTL_FIFO=path: `perf stat -D -1 --control fifo:path` counts only the
// window (enable at install, disable at finish).
const perfCtl = cmd => { if (process.env.PERF_CTL_FIFO) fs.writeFileSync(process.env.PERF_CTL_FIFO, cmd + '\n'); };

exports.install = ({renderer, ctx, exports: e}) => {
  assert(!state);
  const original = renderer.observePresentationPublication, events = [], seen = new Map();
  // Seed the last published layers so the first counted event must be new.
  for (const w of Object.values(renderer.windows)) if (w._gpuFrameLayer)
    seen.set(w.hwnd, w._gpuFrameLayer.writeSeq);
  const clock = () => {
    const v = ctx.snapshot.get('clock').save();
    const c = process.mainModule.require('../lib/snapshot/codec.js').decode(v.json, v.blobs);
    return {tick: c.tick, epoch: c.epoch};
  };
  const hook = function(display, sequence) {
    const result = original.call(this, display, sequence);
    assert.equal(this._currentDisplayRecord.display, display);
    assert.equal(this._immutablePublicationSequence, sequence);
    for (const w of Object.values(renderer.windows)) {
      const l = w._gpuFrameLayer;
      if (!w.visible || !l || l !== w._dxFrameLayer || l.api !== 'gl-gps' ||
          l.kind !== 'gpu' || l.stale() || seen.get(w.hwnd) === l.writeSeq) continue;
      const b = ctx.getGlGpsBridge();
      assert(b && !b.nodeOwner && !b.endpointReady && b.options.backend === 'software');
      assert.equal(b.layer, l); assert.equal(b.win, w); assert.equal(b.ring.errorCode, 0);
      assert.equal(w.wasm.exports, e); assert.equal(w.wasmMemory.buffer, ctx.getMemory());
      seen.set(w.hwnd, l.writeSeq);
      events.push({sequence, hwnd: w.hwnd, writeSeq: l.writeSeq,
        width: l.width || l.canvas.width, height: l.height || l.canvas.height,
        ring: b.ring.addr, doneSeq: b.ring.doneSeq});
      break;
    }
    return result;
  };
  renderer.observePresentationPublication = hook;
  perfCtl('enable');
  state = {renderer, hook, events, clock, cpu: process.cpuUsage(),
    wallNs: process.hrtime.bigint(), before: clock(), counter: e.get_present_frame_ends(),
    endCounter: () => e.get_present_frame_ends()};
  return {armed: true, before: state.before, startCounter: state.counter};
};

exports.finish = (file, menu = false) => {
  assert(state);
  perfCtl('disable');
  const s = state, cpu = process.cpuUsage(s.cpu), after = s.clock();
  const wallNs = process.hrtime.bigint() - s.wallNs;
  assert.equal(s.renderer.observePresentationPublication, s.hook);
  delete s.renderer.observePresentationPublication;
  const guestAt = c => c.epoch.ms + (c.tick.batch - c.epoch.batch) * c.epoch.step + c.tick.pausedMs;
  const result = {schemaVersion: 1, kind: 'direct-active-process-cpu',
    source: 'fresh native software GL layer writeSeq after normal compositor publication',
    cpuSource: 'process.cpuUsage RUSAGE_SELF delta, all threads; excludes boot/restore',
    userMicroseconds: cpu.user, systemMicroseconds: cpu.system,
    wallNanoseconds: wallNs.toString(), before: s.before, after,
    guestMilliseconds: guestAt(after) - guestAt(s.before), guestFps: null,
    guestFpsReason: 'No independent logical-frame counter; virtual presentation rate is separate',
    swapCounterBefore: s.counter, swapCounterAfter: s.endCounter(),
    completedPresentations: s.events.length, events: s.events, engine: process.versions};
  assert(result.completedPresentations >= 100, 'active window too short');
  const swaps = result.swapCounterAfter - result.swapCounterBefore;
  // The menu runs at Quake's 75 fps cap, 1.5 frames per 20 ms batch: every
  // frame is published (751 for 10 guest seconds), while the frame-end
  // counter steps once per batch with a present (501). Gameplay keeps its
  // one-publication-per-count check. Both divide by publications.
  if (!menu) assert.equal(swaps, result.completedPresentations);
  result.frameEndCount = swaps;
  result.userMsPerPresentation = cpu.user / 1000 / result.completedPresentations;
  fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
  state = null;
  return {...result, events: undefined};
};

async function main() {
  const arg = n => process.argv.slice(2).find(a => a.startsWith('--' + n + '='))?.slice(n.length + 3);
  const out = arg('out'), wasm = arg('wasm'), snapshot = arg('snapshot');
  if (!out || !wasm || !path.isAbsolute(out) || !path.isAbsolute(wasm))
    throw Error('usage: node tools/perf-quake2-active.cjs --out=ABS --wasm=ABS [--snapshot=ABS] [--profile] [--menu] [--probe=ABS.cjs]');
  if (fs.existsSync(out)) throw Error('output must be fresh');
  fs.mkdirSync(out, {recursive: true});
  const root = path.resolve(__dirname, '..');
  // --menu: the ordinary main menu (the app's own launch args), no input;
  // the same 500-batch window, so a menu frame's fixed cost is measured.
  const menu = process.argv.includes('--menu');
  const args = [root + '/test/run.js', '--app=quake2_demo', '--args=' + (menu ? '+set vid_ref gl +menu_main' : '+set vid_ref gl +map demo1'),
    '--no-build', '--wasm=' + wasm, '--screen=800x600', '--batch-size=100000',
    '--tick-ms-per-batch=20', '--entropy-seed=42', '--repaint-every=1', '--live-present',
    '--no-threads', '--quiet-api', '--quiet-blocks', '--trace-input-dispatch', '--no-close',
    '--stuck-after=0', '--control-stdin', '--frozen', '--snapshot-control',
    '--max-seconds=600', '--max-batches=1600'];
  if (snapshot) args.push('--snapshot-load=' + snapshot);
  // --sw-quality=exact|fast|fastest|0..31: the software executor's quality arm.
  if (arg('sw-quality')) args.push('--sw-quality=' + arg('sw-quality'));
  if (process.argv.includes('--profile')) args.push('--cpu-prof-window=1000:1507:' + out + '/active.cpuprofile');
  // Optional steady-tier comparison: compile outside the measured window.
  if (process.argv.includes('--optimized-wasm'))
    args.unshift('--no-liftoff', '--no-wasm-lazy-compilation', '--no-wasm-async-compilation');
  fs.writeFileSync(out + '/args.json', JSON.stringify(args, null, 2));
  const result = await require('./bounded-control-driver.cjs').runControlled({args,
    directory: out + '/runtime', timeoutMs: 650000, ackTimeoutMs: 300000,
    maxReplyBytes: 120000, maxLogBytes: 8 << 20,
    spawnOptions: {env: {...process.env, NODE_OPTIONS: '', WINE_PROCESS_DESKTOP: '',
      WINE_PROCESS_DESKTOP_CLAIM: '', WINE_PROCESS_DESKTOP_OBSERVE: ''}}}, async ({send}) => {
    let seq = 0;
    const s = async request => {
      fs.appendFileSync(out + '/commands.jsonl', JSON.stringify({request}) + '\n');
      const reply = await send({id: 'quake-active-' + (++seq), ...request});
      fs.appendFileSync(out + '/commands.jsonl', JSON.stringify({reply}) + '\n');
      assert(!reply.error, reply.error);
      return reply;
    };
    const ping = await s({action: 'ping'});
    if (!snapshot) {
      assert.equal(ping.batch, 0);
      await s({action: 'step', n: 1000});
      await s({action: 'snapshot-save', path: out + '/start.wasnap'});
      await s({action: 'step', n: 6});
    } else {
      assert.equal(ping.batch, 1001);
      await s({action: 'step', n: 5});
    }
    await s({action: 'png', path: out + '/start.png'});
    await s({action: 'eval', code: 'process.mainModule.require(' + JSON.stringify(__filename) + ').install({renderer,ctx,exports})'});
    // Executor counters at both edges of the window (draws, clears, uploads,
    // presents, CPU split); the difference is the window's work.
    // A counter build (an uncommitted patch exporting rs_get) adds its raw
    // raster/VM counters.
    const stats = 'Object.assign(ctx.getGlGpsBridge().executor.stats(), {rs: typeof exports.rs_get === "function" ? Array.from({length: 16}, (_, i) => String(exports.rs_get(i))) : null})';
    fs.writeFileSync(out + '/stats-before.json', JSON.stringify(await s({action: 'eval', code: stats})) + '\n');
    // --probe=ABS.cjs: a diagnostic module whose install({ctx,renderer,exports})
    // runs at the window start and finish(dir) at its end (draw census etc.).
    const probe = arg('probe');
    if (probe) await s({action: 'eval', code: 'process.mainModule.require(' + JSON.stringify(probe) + ').install({renderer,ctx,exports})'});
    if (menu) await s({action: 'step', n: 500});
    else for (const [key, n] of [[87,100],[39,50],[13,100],[83,100],[37,50],[65,100]]) {
      await s({cmd: 'keydown:' + key}); await s({action: 'step', n}); await s({cmd: 'keyup:' + key});
    }
    await s({action: 'step', n: 1});
    await s({action: 'eval', code: 'process.mainModule.require(' + JSON.stringify(__filename) + ').finish(' + JSON.stringify(out + '/measurement.json') + ',' + menu + ')'});
    if (probe) await s({action: 'eval', code: 'process.mainModule.require(' + JSON.stringify(probe) + ').finish(' + JSON.stringify(out) + ')'});
    fs.writeFileSync(out + '/stats-after.json', JSON.stringify(await s({action: 'eval', code: stats})) + '\n');
    await s({action: 'png', path: out + '/end.png'});
    await s({action: 'eval', code: `(()=>{const ex=ctx.getGlGpsBridge().executor,r=ex.res.get(ex.target.color),im=ex.native.readColor(ex._colorRes(r)),fs=process.mainModule.require('fs');fs.writeFileSync(${JSON.stringify(out + '/render-target.bgra')},im.pixels);return ex.stats();})()`});
  });
  fs.writeFileSync(out + '/close.json', JSON.stringify(result, null, 2));
  assert(result.pass, result.error);
}
if (require.main === module) main().catch(e => {console.error(e.stack); process.exitCode = 1;});

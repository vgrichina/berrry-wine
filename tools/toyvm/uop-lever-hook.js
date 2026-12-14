'use strict';

// The µop tier (uop-live.js) inside a real game run, one lever arm at a time:
//
//   node tools/toyvm/dos-app-run.js --app=dos_doom --guest-seconds=N --input=... \
//     --hook=tools/toyvm/uop-lever-hook.js [--lever-config=all] [--lever-chain] \
//     [--lever-top=8] [--lever-after=2m] [--lever-window=2m] [--lever-every=0] \
//     [--lever-from=S] [--lever-perf-ctl=FIFO] [--lever-cold=N] --json=OUT.json
//
// --lever-config names an ablation config (uop-opt.js ablationConfigs: 'all',
// 'allRP', '-PASS' = all but one pass, ...), so each lever's arm is the tier
// with that one pass off. --lever-config=off attaches nothing: the L1 arm,
// through the same hook, for the same fixed work. dos-app-run.js reports host
// CPU per guest second (perSecond[].cpuMs); this adds the tier's report, the
// optimizer's own time (off the session clock, as run-dos.js counts it), CPU
// from --lever-from on, and the end state (guest RAM hash, dispatches,
// handbacks) that must match across arms for the run to be exact.
// --lever-cold=N (straight/loopfn engines): build a head only once its block
// has been sampled for N dispatches per body instruction (uop-live.js
// coldSteps; default 30k, 0 builds every pick at once).

const H = require('./uop-harness');
const fs = require('fs');
const OPT = require('./uop-opt');

function attach({ run, s, now, arg }) {
  const vm = run.vm;
  const cfg = arg('lever-config', 'all');
  const count = (v, d) => { if (v === undefined) return d; const m = /^([\d.]+)([km]?)$/i.exec(String(v)); return Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1); };
  const from = Number(arg('lever-from', 0));
  const perfCtl = arg('lever-perf-ctl', null);
  let uop = null, ready = null, buildMs = 0, cpuFrom = null, dispFrom = 0;
  if (cfg !== 'off') {
    const hit = OPT.ablationConfigs().find(([n]) => n === cfg);
    if (!hit) throw new Error(`uop-lever-hook: no config ${cfg}`);
    const { UopLive } = require('./uop-live');
    uop = new UopLive({ session: s, vm, passes: hit[1], chain: arg('lever-chain') !== undefined,
      top: Number(arg('lever-top', 8)), maxHeads: Number(arg('lever-max-heads', 16)),
      sampleAfter: count(arg('lever-after'), 2e6), profileFor: count(arg('lever-window'), 2e6),
      every: count(arg('lever-every'), 0), engine: arg('lever-engine', 'e1'),
      coldSteps: count(arg('lever-cold'), null) });
  }
  const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
  let first = true;
  const step = async () => {
    if (first) { first = false; if (uop) ready = await uop.init(); }
    if (cpuFrom === null && now() >= from) {
      cpuFrom = cpu(); dispFrom = s.dispatched;
      // perf stat --control fifo:PATH -D -1: count user instructions from the
      // window start only, the same span as cpuMsFrom.
      if (perfCtl) { const fd = fs.openSync(perfCtl, 'w'); fs.writeSync(fd, 'enable\n'); fs.closeSync(fd); }
    }
    if (!ready) return;
    // A straight program compiles in the background (uop-live.js build):
    // give the event loop a turn so it can land. Same guest work either way.
    if (ready.pending) await new Promise(setImmediate);
    // After the previous slice: run-dos.js samples at every slice end.
    // performance.now(), not hrtime.bigint(): this runs at every slice, and
    // two BigInts per slice were a cost of the tier arm that L1's has not.
    const t0 = performance.now();
    ready.sample({ left: vm.raw('left') | 0, dispatched: s.dispatched });
    buildMs += performance.now() - t0;
  };
  const report = () => ({
    config: cfg, chain: arg('lever-chain') !== undefined, engine: arg('lever-engine', 'e1'),
    cpuMsFrom: cpuFrom === null ? null : Math.round(cpu() - cpuFrom), from,
    dispatchedFrom: s.dispatched - dispFrom, dispatched: s.dispatched, handbacks: s.handbacks,
    optimizerMs: Math.floor(buildMs), memHash: H.memHash(vm),
    volResident: s.stats().volResident,
    uop: uop ? uop.report() : null,
  });
  return { step, report };
}

module.exports = { attach };

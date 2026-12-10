'use strict';
// tl;dr: `node --require tools/perf-window-preload.cjs test/run.js ... --cpu-window=A:B`
// makes perf's counters (tools/perf-window.cjs) cover exactly batches A..B.
//
// test/run.js's --cpu-window samples process.cpuUsage() with no argument at the
// top of batch A and process.cpuUsage(start) at the top of batch B; nothing
// else in run.js or lib/ calls cpuUsage. Hooking those two calls gives a
// counting window aligned to the same batches without editing run.js, and it
// works unchanged on every build back to the 2026-11 releases, which is what
// lets the perf suite measure an OLD release with today's harness. Only the
// first window is metered; later ones still print their own [cpu-window] line.
const { isMainThread } = require('worker_threads');

if (isMainThread && process.env.PERF_SUITE_CTL) {
  const perfWindow = require('./perf-window.cjs');
  const cpuUsage = process.cpuUsage.bind(process);
  let state = 'idle';
  process.cpuUsage = function cpuUsageWithPerfWindow(previous) {
    if (previous === undefined && state === 'idle') {
      state = 'open';
      perfWindow.enable();
      return cpuUsage();
    }
    if (previous !== undefined && state === 'open') {
      const delta = cpuUsage(previous);
      perfWindow.disable();
      state = 'closed';
      return delta;
    }
    return cpuUsage(previous);
  };
}

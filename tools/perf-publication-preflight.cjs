'use strict';

// Diagnostic eligibility only. Use the actual completed DirectDraw compositor
// ledger without installing an import/export or memory-crossing observer.
// This does not create an ORIGINAL capability, recording or suite receipt.
const fs = require('node:fs');
const path = require('node:path');
const {isDeepStrictEqual: equal} = require('node:util');
const D = require('./perf-original-directdraw-adapter.cjs');
const E = require('./perf-earned-snapshot.cjs');
const check = (v, m) => { if (!v) throw Error('publication preflight: ' + m); };
function write(file, value) {
  const fd = fs.openSync(file, 'wx');
  try {fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n'); fs.fsyncSync(fd);}
  finally {fs.closeSync(fd);}
}
function configure(args) {
  const flags = args.filter(a => a.startsWith('--perf-publication-preflight='));
  check(flags.length === 1, 'one diagnostic configuration required');
  const configFile = path.resolve(flags[0].slice(flags[0].indexOf('=') + 1));
  const c = JSON.parse(fs.readFileSync(configFile));
  check(c.kind === 'diagnostic-directdraw-eligibility-v1', 'explicit diagnostic kind required');
  check(path.isAbsolute(c.directory) && Number.isSafeInteger(c.startBatch) && c.startBatch > 0 &&
    Number.isSafeInteger(c.endBatch) && c.endBatch > c.startBatch, 'new absolute directory and exact window required');
  check(!args.some(a => /^--(?:perf-(?:original|record)=|replay-|snapshot-(?!load=)|threads(?:=|$)|control|frozen|real-|gdi-display-audit|video|gpu-stream-dump|profile)/.test(a)),
    'exclusive cooperative diagnostic without other capture/control modes required');
  check(args.includes('--no-build') && args.includes('--live-present') &&
    args.some(a => /^--max-batches=\d+$/.test(a) && +a.split('=')[1] > c.endBatch) &&
    args.some(a => /^--max-seconds=\d+$/.test(a) && +a.split('=')[1] > 0 && +a.split('=')[1] <= 2400),
    'pinned live renderer and finite bounds required');
  const executionArgs = args.filter(a => a !== flags[0]);
  const modules = executionArgs.filter(a => a.startsWith('--wasm='));
  check(modules.length === 1, 'one pinned module required');
  const source = fs.readFileSync(modules[0].slice(7));
  const loads = executionArgs.filter(a => a.startsWith('--snapshot-load='));
  check(loads.length <= 1 && !!loads.length === !!c.snapshotLoad, 'snapshot load requires exact earned recipe');
  const load = loads.length ? E.open({recipePin: c.snapshotLoad, source,
    args: executionArgs, startBatch: c.startBatch}) : null;
  if (load) check(path.resolve(loads[0].slice(16)) === JSON.parse(fs.readFileSync(c.snapshotLoad.path)).snapshot.path,
    'load path differs from recipe');
  fs.mkdirSync(c.directory);
  write(path.join(c.directory, 'invocation.json'), {diagnosticOnly: true, config: c,
    configFile: E.pin(configFile), executionArgs, node: process.execPath});
  const files = ['start.wasnap', 'end.wasnap'].map(f => path.join(c.directory, f));
  args.push('--snapshot-save=' + c.startBatch + ':' + files[0] + ',' + c.endBatch + ':' + files[1],
    '--snapshot-save-exit');
  let adapter, memory, finished = false, completed = false, lastBatch = null;
  const boundaries = [];
  function attach({sourceBytes, memory: actualMemory, ctx, base, renderer, registry, exe, executableBytes}) {
    check(!adapter && Buffer.from(sourceBytes).equals(source), 'one exact runtime module required');
    if (load) load.admitExecutable(exe, executableBytes);
    memory = actualMemory;
    adapter = D.attach({renderer, ctx, ...base, registry, identity: {diagnosticOnly: true,
      kind: c.kind, config: E.pin(configFile), source: E.pin(modules[0].slice(7))}});
  }
  function restored({snap, batch}) {
    check(load && adapter, 'unexpected restore');
    write(path.join(c.directory, 'load-proof.json'), load.prove({snap, batch, memory}));
  }
  function top(batch) {
    check(adapter && !completed && (!load || load.proved), 'actual restore before first STEP required');
    check(!finished, 'execution after diagnostic END');
    lastBatch = batch;
    if (batch !== c.startBatch && batch !== c.endBatch) return;
    check(boundaries.length === (batch === c.startBatch ? 0 : 1), 'complete ordered endpoints required');
    const snapshot = files[boundaries.length];
    boundaries.push({batch, presentation: {directDraw: adapter.endpoint(batch, snapshot)}});
    if (batch !== c.endBatch) return;
    const ledger = adapter.finish();
    const report = D.validateChain(ledger, boundaries, files);
    check(equal(report, ledger.report), 'actual ledger report differs');
    adapter.release(); finished = true;
    write(path.join(c.directory, 'directdraw-ledger.json'), ledger);
    write(path.join(c.directory, 'eligibility.json'), {schemaVersion: 1,
      kind: c.kind, diagnosticOnly: true, original: false, record: false, entry: false,
      startBatch: c.startBatch, endBatch: c.endBatch, minimumPresentations: 100,
      eligible: report.presentations >= 100, presentedFrames: report.presentations,
      publications: report.publications, logicalGameFrames: null, physicalFPS: null,
      mandatoryIndependentProductionStateAndCrossingChecks: true});
  }
  function complete({terminationSignal}) {
    check(!completed && finished && lastBatch === c.endBatch && !terminationSignal,
      'complete unsignaled exact diagnostic window required');
    completed = true;
    write(path.join(c.directory, 'closure.json'), {diagnosticOnly: true,
      exactSnapshotStop: true, lastBatch, terminationSignal});
  }
  return {executionArgs, attach, restored, top, complete};
}
module.exports = {configure};

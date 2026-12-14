'use strict';
// Invoke the ordinary CLI cleanup statements, holding each async boundary.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
let source = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
const mutant = process.env.CLI_RETIREMENT_MUTANT;
if (mutant === 'stop') source = source.replace('if (workerThreadHost) await workerThreadHost.stop();', 'if (workerThreadHost) workerThreadHost.stop();');
if (mutant === 'namespace') source = source.replace('await ThreadManager.retireNamedEventInfrastructure();', 'ThreadManager.retireNamedEventInfrastructure();');
if (mutant === 'client') source = source.replace('await threadManager?.closeNamedEventAuthority();', 'threadManager?.closeNamedEventAuthority();');
const start = source.indexOf('  if (workerThreadHost) await workerThreadHost.stop();');
const alternate = source.indexOf('  if (workerThreadHost) workerThreadHost.stop();');
const at = start < 0 ? alternate : start;
const end = source.indexOf('\n  if (CHILD_MEMORY) {', at);
assert(at > 0 && end > at);
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject}; };
const turn = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  const calls = [], stop = deferred(), client = deferred(), infrastructure = deferred();
  const bindings = {
    workerThreadHost: { stop: () => { calls.push('stop'); return stop.promise; } },
    closeD3DRender: async () => { calls.push('render'); },
    threadManager: { closeNamedEventAuthority: () => { calls.push('client'); return client.promise; } },
    processDesktop: { retire: () => calls.push('retire'), close: async () => calls.push('desktop-join') },
    ThreadManager: { retireNamedEventInfrastructure: () => { calls.push('infrastructure'); return infrastructure.promise; } },
    nativeTree: { close: () => calls.push('nativeTree') }, hostExitRequested: true, terminationSignal: null,
    livePipeChildren: [], pipeChildClosures: [Promise.resolve()],
  };
  const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
  const run = new AsyncFunction(...Object.keys(bindings), source.slice(at, end));
  let result = false;
  const completion = run(...Object.values(bindings)).then(() => { result = true; });
  await turn(); assert.deepEqual(calls, ['stop']);
  stop.resolve(); await turn(); assert.deepEqual(calls, ['stop', 'render', 'client']);
  client.resolve(); await turn();
  assert.deepEqual(calls, ['stop', 'render', 'client', 'retire', 'nativeTree', 'desktop-join', 'infrastructure']);
  assert.equal(result, false, 'no final result/EOF before the namespace joins');
  infrastructure.resolve(); await completion; assert.equal(result, true);
  console.log('PASS ordinary CLI awaits Stop, client shutdown, child EOF and namespace retirement before final completion');
})().catch(error => { console.error(error); process.exitCode = 1; });

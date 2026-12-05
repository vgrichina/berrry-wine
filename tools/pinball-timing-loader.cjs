'use strict';

const path = require('node:path');
const {sha} = require('./pinball-queue-adapter.cjs');

// This pin is a newly admitted Git candidate. The original0025 census did not
// record an observed hash for this helper; do not describe it as a replay.
const candidate = Object.freeze({
  base: '6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7',
  file: 'test/main-timing-waits.js',
  bytes: 1805,
  sha256: '3ec365fd8f0f01aaba54433e5b6547f0017915ecc7fbc3fe686f3a95e6e4b6d0',
  historicalObservedSha256: null,
});
const declaration = "const {serviceMainTimingWait} = require('./main-timing-waits');";
// opening-source-pins-before.json observed the runner, but omitted the helper.
// Matching this pin authenticates declaration provenance only.
const originalConsumerSha256 = 'afcff230db33f39c915b1b9cbac712e23360eaf34088cca93060b1ee770102eb';

// Extend the caller's authenticated recovery before adapter.create/run. No
// filesystem reads, global require cache or live-tree recovery is permitted.
function prepareTiming({sources, pins, root, timingBytes}) {
  if (!path.isAbsolute(root)) throw Error('ABSOLUTE_ROOT_REQUIRED');
  const entry = path.join(root, 'test/run.js');
  const helper = path.join(root, candidate.file);
  const consumer = path.join(root, 'test/.pinball-timing-consumer.cjs');
  const run = sources.get(entry);
  if (!Buffer.isBuffer(run) || !pins[entry] || sha(run) !== pins[entry]) throw Error('CONSUMER_DRIFT');
  if (!Buffer.isBuffer(timingBytes) || timingBytes.length !== candidate.bytes || sha(timingBytes) !== candidate.sha256)
    throw Error('TIMING_CANDIDATE_DRIFT');
  if (sources.has(helper) && sha(sources.get(helper)) !== candidate.sha256)
    throw Error('TIMING_EXISTING_DRIFT');
  if (pins[helper] && pins[helper] !== candidate.sha256) throw Error('TIMING_PIN_CONFLICT');
  const lines = run.toString().split('\n');
  if (lines.filter(line => line === declaration).length !== 1)
    throw Error('TIMING_CONSUMER_EDGE_MISSING');
  if (sources.has(consumer) || pins[consumer]) throw Error('TIMING_CONSUMER_COLLISION');
  // Execute the actual selected import declaration, with its original relative
  // resolution, without running any of the CLI runner's startup/body. This is
  // a derived, newly pinned module, not a claim to have imported all of run.js.
  const selected = Buffer.from(lines[lines.indexOf(declaration)] + '\nmodule.exports = {serviceMainTimingWait};\n');
  const retained = new Map([...sources].map(([file, bytes]) => [file, Buffer.from(bytes)]));
  retained.set(helper, Buffer.from(timingBytes));
  retained.set(consumer, selected);
  return {
    sources: retained,
    pins: {...pins, [helper]: candidate.sha256, [consumer]: sha(selected)},
    entry, helper, consumer,
    selectedFiles: [entry, consumer, helper],
    selection: Object.freeze({entry, entrySha256: sha(run),
      originalDeclarationAuthenticated: sha(run) === originalConsumerSha256,
      historicalHelperIdentity: 'unknown', fullRunnerImported: false,
      line: lines.indexOf(declaration) + 1,
      declaration, consumer, consumerSha256: sha(selected), candidate}),
  };
}

// Run only inside adapter.run's admitted callback. adapter.load compiles the
// derived consumer and follows its require into the retained helper Map.
function loadTiming(context, prepared) {
  const exports = context.load('guest', prepared.consumer);
  if (typeof exports.serviceMainTimingWait !== 'function') throw Error('TIMING_EXPORT_CONTRACT');
  return exports;
}

// This function is serialized into a fresh Node process. Only builtins and
// transferred Map bytes are available; it never requires this checkout.
async function consumeTransfer(body, expected, waits) {
  if (sha(body) !== expected) throw Error('TRANSFER_DIGEST');
  const bundle = JSON.parse(body);
  if (!Array.isArray(bundle.records) || bundle.records.length !== 3) throw Error('TRANSFER_RECORDS');
  const sources = new Map(), pins = {};
  for (const record of bundle.records) {
    if (sources.has(record.file)) throw Error('TRANSFER_DUPLICATE');
    const bytes = Buffer.from(record.base64, 'base64');
    if (sha(bytes) !== record.sha256) throw Error('TRANSFER_SOURCE_DRIFT');
    sources.set(record.file, bytes); pins[record.file] = record.sha256;
  }
  const entry = path.join(bundle.root, 'test/run.js');
  const consumer = path.join(bundle.root, 'test/.pinball-timing-consumer.cjs');
  const selected = sources.get(consumer);
  sources.delete(consumer); const selectedPin = pins[consumer]; delete pins[consumer];
  // Re-derive the selected declaration from authenticated runner bytes. Neither
  // transferred selection metadata nor a historical receipt is authority.
  const prepared = prepareTiming({root: bundle.root, sources, pins,
    timingBytes: sources.get(path.join(bundle.root, candidate.file))});
  if (!selected || sha(selected) !== prepared.pins[consumer] || selectedPin !== prepared.pins[consumer])
    throw Error('TRANSFER_SELECTION_DRIFT');
  if (!Array.isArray(waits) || waits.length > 32 || waits.some(w =>
    !w || ![w.reason, w.deadline, w.step].every(Number.isSafeInteger) || typeof w.serviceClock !== 'boolean'))
    throw Error('TRANSFER_WAIT_CONTRACT');
  const roles = Object.fromEntries(['guest', 'native', 'authority', 'client'].map(role => [role, prepared.selectedFiles]));
  const adapter = create({own: {}, historical: {}, roles, reconstruct: () => prepared,
    guard() {}, read() {throw Error('CHILD_LIVE_SOURCE_READ_FORBIDDEN');}});
  const results = await adapter.run({admission: async (_, enter) => enter({slots: [], fds: []}),
    async consume(context) {
      const {serviceMainTimingWait} = loadTiming(context, prepared), results = [];
      for (const w of waits) {
        let reads = 0, clears = 0;
        const tickState = {pausedMs: 7, lastTick: 100};
        const vblank = {waits: 0, guestMsAdded: 0};
        const spin = {clockWaits: 0, peekWaits: 0, guestMsAdded: 0};
        const handled = await serviceMainTimingWait({async read() {reads++; return {
          get_yield_reason: w.reason, get_vblank_deadline_ms: w.deadline, get_spin_deadline_ms: w.deadline};
        }, async call(name) {if (name !== 'clear_yield') throw Error('CHILD_OWNER_CALL'); clears++;}},
        {batchClock: {getTickMsPerBatch: () => w.step, batchTicks: () => 100},
          tickState, vblank, spin, serviceClock: w.serviceClock});
        results.push({handled, reads, clears, tickState, vblank, spin});
      }
      return results;
    }});
  return {pid: process.pid, entrySha256: prepared.pins[entry], selection: prepared.selection,
    results, fullRunnerImported: false, historicalHelperObservedSha256: null};
}

function childProgram(expected, waits) {
  const {create} = require('./pinball-queue-adapter.cjs');
  return `'use strict';
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const candidate=${JSON.stringify(candidate)},declaration=${JSON.stringify(declaration)},originalConsumerSha256=${JSON.stringify(originalConsumerSha256)};
const create=${create.toString()},prepareTiming=${prepareTiming.toString()},loadTiming=${loadTiming.toString()};
const consumeTransfer=${consumeTransfer.toString()};
let size=0;const chunks=[];
process.stderr.write('TIMING_CHILD_READY\\n');
process.stdin.on('data',b=>{size+=b.length;if(size>4000000){console.error('TRANSFER_LIMIT');process.exit(1);}chunks.push(b);});
process.stdin.on('end',()=>consumeTransfer(Buffer.concat(chunks),${JSON.stringify(expected)},${JSON.stringify(waits)})
.then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.message);process.exitCode=1;}));`;
}

// Observe the actual target's close event as well as native supervision's
// exit/cleanup receipt. Instrument spawn only in this isolated supervisor
// process, before supervise launches its one target (probes use spawnSync).
const supervisorProgram = `'use strict';
const cp=require('node:child_process');
const native=require(process.argv[1]);
const spawn=cp.spawn;let targetClosed;
cp.spawn=function(...args){const child=spawn(...args);
 targetClosed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({pid:child.pid??null,code,signal})));
 return child;};
(async()=>{let receipt,error;
 try{receipt=await native.supervise(process.argv[2],[process.execPath,'-e',process.argv[5]],{
 deadline:Number(process.argv[3]),cleanup_deadline:Number(process.argv[4]),grace:0.1});}
 catch(e){error=e;}
 if(targetClosed)console.error('TIMING_TARGET_CLOSE '+JSON.stringify(await targetClosed));
 if(error){console.error(error.message);process.exitCode=1;}else process.exitCode=native.exitStatus(receipt);
})();`;

// Invoke inside the admitted callback. The sole source of transferred bytes is
// context.bytes, already retained privately before queue acquisition. Transport
// digest is passed separately from stdin; child rechecks every source and edge.
async function runTimingChild(context, prepared, {run, guard, signal, runtimeMs = 3000,
  waits = [{reason: 13, deadline: 110, step: 10, serviceClock: false}],
  setup = () => {}}) {
  const fs = require('node:fs'), cp = require('node:child_process');
  if (typeof guard !== 'function' || !path.isAbsolute(run) ||
      !Number.isSafeInteger(runtimeMs) || runtimeMs < 100 || runtimeMs > 30000) throw Error('CHILD_OPTIONS');
  if (signal?.aborted) throw Error('CHILD_CANCELLED_BEFORE_SETUP');
  const sources = context.bytes('guest');
  const records = [prepared.entry, prepared.helper, prepared.consumer].map(file => {
    const bytes = sources.get(file);
    if (!bytes || sha(bytes) !== prepared.pins[file]) throw Error('CHILD_SOURCE_DRIFT ' + file);
    return {file, sha256: prepared.pins[file], base64: bytes.toString('base64')};
  });
  const body = Buffer.from(JSON.stringify({root: path.dirname(path.dirname(prepared.entry)), records}));
  if (body.length > 4000000) throw Error('TRANSFER_LIMIT');
  // Supervisor writes one small receipt. No transfer or recovered source file
  // is staged; stdin is a one-shot pipe closed by end(body).
  guard(32768);
  const now = Date.now() / 1000;
  const child = cp.spawn(process.execPath, ['-e', supervisorProgram,
    path.join(__dirname, 'native-supervise.cjs'), run,
    String(now + runtimeMs / 1000), String(now + runtimeMs / 1000 + 2), childProgram(sha(body), waits)],
  {stdio: ['pipe', 'pipe', 'pipe'], env: {...process.env, NODE_OPTIONS: '', NODE_PATH: ''}});
  let stdout = '', stderr = '', stdoutEOF = false, stderrEOF = false, error, cancelled = false;
  let bytes = 0;
  const stop = () => {cancelled = true; child.kill('SIGTERM');};
  // All lifecycle observers precede setup hooks, writes or cancellation.
  const closed = new Promise(resolve => {
    child.once('error', e => {error = e;});
    child.stdout.on('end', () => {stdoutEOF = true;});
    child.stderr.on('end', () => {stderrEOF = true;});
    child.stdout.on('data', b => {bytes += b.length; if (bytes > 65536) stop(); else stdout += b;});
    child.stderr.on('data', b => {bytes += b.length; if (bytes > 65536) stop(); else stderr += b;});
    child.stdin.on('error', e => {if (e.code !== 'EPIPE') {error ||= e; stop();}});
    child.once('close', (code, sig) => resolve({code, signal: sig}));
  });
  const onAbort = () => stop();
  // Native supervision owns the target process group and cleanup deadline.
  // This outer timer bounds a supervisor setup failure as well.
  const timer = setTimeout(stop, runtimeMs + 3000);
  try {
    try {
      signal?.addEventListener('abort', onAbort, {once: true});
      setup(child); if (signal?.aborted) stop(); child.stdin.end(body);
    }
    catch (e) {error = e; child.stdin.destroy(); stop();}
    const terminal = await closed;
    let receipt = null;
    try {receipt = JSON.parse(fs.readFileSync(path.join(run, 'receipt.json')));} catch {}
    let compactReceipt = null;
    if (receipt) {
      const {command, wrapped, ...fields} = receipt;
      compactReceipt = {...fields, commandSha256: sha(Buffer.from(JSON.stringify(command))),
        wrappedSha256: sha(Buffer.from(JSON.stringify(wrapped)))};
    }
    const closeLine = stderr.split('\n').find(line => line.startsWith('TIMING_TARGET_CLOSE '));
    const targetClose = closeLine ? JSON.parse(closeLine.slice('TIMING_TARGET_CLOSE '.length)) : null;
    const observation = {supervisorPid: child.pid ?? null, closed: true, targetClose,
      stdoutEOF, stderrEOF, ...terminal, receipt: compactReceipt};
    if (error || cancelled || terminal.code !== 0 || !stdoutEOF || !stderrEOF || !receipt ||
        receipt.leaked || receipt.exit !== 0 || !targetClose || targetClose.pid !== receipt.pid) {
      const failure = error || Error(cancelled ? 'CHILD_CANCELLED' : 'CHILD_FAILED ' + stderr.trim());
      failure.observation = observation; throw failure;
    }
    return {observation, consumed: JSON.parse(stdout)};
  } finally {clearTimeout(timer); signal?.removeEventListener('abort', onAbort); child.stdin.destroy();}
}

module.exports = {candidate, originalConsumerSha256, prepareTiming, loadTiming, runTimingChild,
  childProgram, supervisorProgram};

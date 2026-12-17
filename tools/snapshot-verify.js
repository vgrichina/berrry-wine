#!/usr/bin/env node
// snapshot-verify.js -- the VERIFY gate for host snapshots (docs/snapshot.md).
//
//   tl;dr
//   node tools/snapshot-verify.js --out=DIR --at=N --k=K -- <run.js args...>
//
//   run A  boot -> N (save S) -> N+K      report A.json  + A.png
//   run C         load S -> N -> N+K      report C.json  + C.png
//   run R         load S, save S' at N    round trip: S' == S chunk for chunk
//                                         (META's wall time aside)
//   PASS iff  memory hash, import-crossing digest + count, every part digest
//             and the end PNG of A and C are equal, and the round trip holds.
//   A refusal at N ("[snapshot] refused ...") is reported as REFUSE with the
//   part and reason; --slide makes the save B+ (first quiet batch >= N);
//   --slide=M slides at most M batches (B+M).
//   --expect-live=REGEX: ERROR unless the save's live notes (host state saved
//   as data, registry.live) match -- the row saves WHILE that state is live.
//   Writes DIR/verdict.json; exit 0 pass, 1 fail, 2 refuse, 3 error.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const format = require('../lib/snapshot/format');

async function main() {
const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
const own = dash < 0 ? argv : argv.slice(0, dash);
const runArgs = dash < 0 ? [] : argv.slice(dash + 1);
const opt = (name, dflt) => {
  const a = own.find(x => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : dflt;
};
const flag = name => own.includes(`--${name}`);
const references = flag('reference-snapshots');
const pageDeltaBase = opt('page-delta-snapshots', null);
const sharePagePayloads = flag('share-page-payloads');
if (sharePagePayloads && !pageDeltaBase) throw Error('--share-page-payloads requires --page-delta-snapshots');
if (pageDeltaBase && opt('delta-snapshots', null)) throw Error('choose encoded or decoded-page delta storage');
const deltaBase = opt('delta-snapshots', pageDeltaBase);
const deltaEndBase = opt('delta-end-base', deltaBase);
if (deltaEndBase && !deltaBase) throw Error('--delta-end-base requires --delta-snapshots');
if (references && deltaBase) throw Error('choose reference or delta snapshot storage');
const gzipReports = flag('gzip-reports');
const compact = flag('compact-snapshots') || references || !!deltaBase;
const compactLimits = compact ? {
  minimumFreeBytes: +opt('compact-min-free-bytes', 'NaN'),
  maxOutputBytes: +opt('compact-max-bytes', 'NaN'), timeoutMs: 60000,
} : null;
if (compact && (!Number.isSafeInteger(compactLimits.minimumFreeBytes) || compactLimits.minimumFreeBytes < 1500000000 ||
  !Number.isSafeInteger(compactLimits.maxOutputBytes) || compactLimits.maxOutputBytes <= 0))
  throw Error('--compact-snapshots requires explicit --compact-min-free-bytes (including peer reservations) and --compact-max-bytes');
const out = opt('out', null);
const at = +opt('at', 'NaN');
const k = +opt('k', '20');
const timeoutS = +opt('timeout', '300');
const seed = opt('from-snapshot', null);
const reuseSeed = flag('reuse-from-snapshot');
let seedBatch;
if (reuseSeed && !seed) throw Error('--reuse-from-snapshot requires --from-snapshot');
if (runArgs.some(a => a.startsWith('--snapshot-load=')))
  throw Error('use verifier --from-snapshot=FILE so only A loads the seed and C/R load their own earned S');
if (seed) {
  const chunks = format.readSnapshot(seed), metas = chunks.filter(c => c.tag === 'META');
  if (metas.length !== 1 || JSON.parse(metas[0].data).batch > at)
    throw Error('--from-snapshot must contain one META at or before --at');
  seedBatch = JSON.parse(metas[0].data).batch;
  if (reuseSeed && (seedBatch !== at || flag('slide') || opt('slide', null) !== null || opt('expect-live', null)))
    throw Error('--reuse-from-snapshot needs the exact --at batch, without slide or expect-live; the actual session must still admit the source');
  // The actual session still authenticates exact module, fingerprint, schema,
  // all state and restore admission. This option never rewrites the seed.
}
if (!out || !Number.isInteger(at) || !Number.isInteger(k) || k <= 0) {
  console.error('usage: snapshot-verify.js --out=DIR --at=N [--k=K] [--slide[=M]] [--no-png] -- <run.js args>');
  process.exit(3);
}
fs.mkdirSync(out, { recursive: true });
if ((references || deltaBase) && fs.readdirSync(out).length) throw Error('compact inbound snapshots require a fresh output directory; retained base dependencies must not be overwritten');
const snapFile = reuseSeed ? path.resolve(seed) : path.join(out, 'S.wasnap');
const reportFile = name => path.join(out, name + '.json' + (gzipReports ? '.gz' : ''));
const readReport = file => JSON.parse(gzipReports ? require('node:zlib').gunzipSync(fs.readFileSync(file)) : fs.readFileSync(file, 'utf8'));
const referenceArgs = (base, end = false) => !references && !deltaBase ? [] : [
  ...(pageDeltaBase ? ['--snapshot-save-delta-pages'] : []),
  `--snapshot-save-${deltaBase ? 'delta' : 'reference'}-base=` + (deltaBase ? path.resolve(end ? deltaEndBase : deltaBase) : base),
  `--snapshot-save-${deltaBase ? 'delta' : 'reference'}-max-bytes=` + compactLimits.maxOutputBytes,
  `--snapshot-save-${deltaBase ? 'delta' : 'reference'}-min-free-bytes=` + compactLimits.minimumFreeBytes,
];
// This tool's own outputs from an earlier run must not pass for this one's.
for (const f of ['S.wasnap', 'S2.wasnap', 'A-end.wasnap', 'C-end.wasnap', 'A.json', 'C.json', 'A.parts.json', 'C.parts.json', 'A.png', 'C.png', 'A.xlog', 'C.xlog', 'verdict.json'])
  fs.rmSync(path.join(out, f), { force: true });
const md5 = f => fs.existsSync(f) ? crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex') : null;

// run.js stops at 200 batches by default; --snapshot-verify-at ends each run.
const ceiling = runArgs.some(x => x.startsWith('--max-batches=')) ? [] : [`--max-batches=${at + k + 100000}`];
const base = ['--no-build', '--quiet-api', '--quiet-blocks', '--stuck-after=0', ...ceiling, ...runArgs];
const run = (name, extra) => {
  const log = path.join(out, `${name}.log`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(ROOT, 'test', 'run.js'), ...base, ...extra], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30, timeout: timeoutS * 1000,
  });
  fs.writeFileSync(log, (r.stdout || '') + (r.stderr || ''));
  const text = fs.readFileSync(log, 'utf8');
  return { status: r.status, signal: r.signal, log, text, ms: Date.now() - t0 };
};
const pngArgs = name => flag('no-png') ? [] : [`--png=${path.join(out, name + '.png')}`, '--no-close'];

const xlog = name => flag('xlog') ? [`--snapshot-crossing-log=${path.join(out, name + '.xlog')}`] : [];
const verdict = { at, k, args: runArgs, runs: {}, referenceSnapshots: references, deltaSnapshots: deltaBase ? path.resolve(deltaBase) : null, pageDeltaSnapshots: !!pageDeltaBase, gzipReports, reusedEarnedSeed: reuseSeed };
const compactSnapshot = async (file, base) => {
  if (!compact || references || deltaBase) return;
  const storage = require('./snapshot-phase-storage.cjs');
  const record = await storage.archive(file, base, file + '.patch.zst', compactLimits);
  const manifest = file + '.recovery.json', fd = fs.openSync(manifest, 'wx');
  try { fs.writeFileSync(fd, JSON.stringify(record, null, 2) + '\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  const dir = fs.openSync(path.dirname(manifest), 'r');
  try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  storage.verified(record.original); storage.verified(record.base); storage.verified(record.patch);
  fs.unlinkSync(file);
  (verdict.compactSnapshots ||= []).push({ manifest, original: record.original, patch: record.patch,
    recovery: 'snapshot-phase-storage.restore(manifest, NEW_PATH, explicit output/disk limits); exact original SHA256 and length checked' });
};
const finish = (status, detail) => {
  Object.assign(verdict, { status }, detail || {});
  fs.writeFileSync(path.join(out, 'verdict.json'), JSON.stringify(verdict, null, 1));
  console.log(`[snapshot-verify] ${status}` + (detail && detail.reason ? `: ${detail.reason}` : '') +
    (detail && detail.diffs ? `: ${detail.diffs.join('; ')}` : ''));
  process.exit({ PASS: 0, FAIL: 1, REFUSE: 2 }[status] ?? 3);
};

// A
const slide = flag('slide') ? '+' : opt('slide', null) !== null ? `+${opt('slide')}` : '';
const A = run('A', [`--snapshot-save=${reuseSeed ? '' : `${at}${slide}:${snapFile},`}${at + k}:${path.join(out, 'A-end.wasnap')}`,
  ...(deltaBase ? referenceArgs(deltaBase) : []),
  ...(deltaBase && deltaEndBase !== deltaBase ? [`--snapshot-save-delta-base-at=${at + k}:${path.resolve(deltaEndBase)}`] : []),
  ...(seed ? [`--snapshot-load=${path.resolve(seed)}`] : []),
  `--snapshot-verify-at=${at + k}:${reportFile('A')}`, ...pngArgs('A'), ...xlog('A')]);
if (seed) verdict.seed = { path: path.resolve(seed), bytes: fs.statSync(seed).size,
  sha256: crypto.createHash('sha256').update(fs.readFileSync(seed)).digest('hex') };
verdict.runs.A = { status: A.status, ms: A.ms };
const refused = /\[snapshot\] refused at batch (\d+): (.*)/.exec(A.text) ||
  /^\[snapshot\] batch \d+ not quiet \((.*)\); sliding/m.exec(A.text) && !fs.existsSync(snapFile) &&
  [null, null, /^\[snapshot\] batch \d+ not quiet \((.*)\); sliding/m.exec(A.text)[1]];
// A compare point (N+k) that is not quiet refuses too, after a good save.
if (refused && (!fs.existsSync(snapFile) || / \(VERIFY compare point\)/.test(A.text))) finish('REFUSE', { reason: refused[2] });
if (!fs.existsSync(snapFile)) {
  const err = /Error[^\n]*/.exec(A.text);
  finish('ERROR', { reason: `run A saved nothing (exit ${A.status}${A.signal ? ' ' + A.signal : ''})` +
    (err ? ': ' + err[0] : '') + `; log ${A.log}` });
}
const savedAt = reuseSeed ? seedBatch : +/^\[snapshot\] saved batch (\d+)/m.exec(A.text)[1];
verdict.savedAt = savedAt;
// --expect-live=REGEX: the row exists to save WHILE some host state is live
// (a pending host request, a parked read, a watch); the save's live notes
// ("[snapshot] saved live: ...") must name it, or the row proves nothing.
const expectLive = opt('expect-live', null);
if (expectLive) {
  const m = /\[snapshot\] saved live: (.*)/.exec(A.text);
  verdict.live = m ? m[1] : '';
  if (!m || !new RegExp(expectLive).test(m[1]))
    finish('ERROR', { reason: `save at ${savedAt} was not taken while /${expectLive}/ was live (live: ${verdict.live || 'none'})` });
}
if (!fs.existsSync(reportFile('A')))
  finish('ERROR', { reason: `run A never reached batch ${at + k}; log ${A.log}` });

// C
const C = run('C', [`--snapshot-load=${snapFile}`, ...referenceArgs(path.join(out, 'A-end.wasnap'), true),
  `--snapshot-save=${at + k}:${path.join(out, 'C-end.wasnap')}`,
  `--snapshot-verify-at=${at + k}:${reportFile('C')}`, ...pngArgs('C'), ...xlog('C')]);
verdict.runs.C = { status: C.status, ms: C.ms };
if (!fs.existsSync(reportFile('C'))) {
  const err = /(snapshot[^\n]*|Error[^\n]*)/.exec(C.text.split('\n').filter(l => /Error|snapshot/.test(l)).join('\n'));
  finish('FAIL', { reason: `run C produced no report (exit ${C.status}): ${err ? err[0] : ''}; log ${C.log}` });
}

const a = readReport(reportFile('A'));
const c = readReport(reportFile('C'));
const diffs = [];
if (A.status !== 0 || C.status !== 0) diffs.push('a continuation verifier run did not exit successfully');
if (a.instances !== c.instances || JSON.stringify(a.globals) !== JSON.stringify(c.globals) || !a.globals)
  diffs.push('all-instance mutable globals differ or are absent');
try {
  const left = format.readSnapshot(path.join(out, 'A-end.wasnap'));
  const right = format.readSnapshot(path.join(out, 'C-end.wasnap'));
  const byKey = new Map(right.map(ch => [ch.tag + '/' + ch.id, ch]));
  for (const ch of left) {
    if (ch.tag === 'META') continue;
    const key = ch.tag + '/' + ch.id, other = byKey.get(key);
    if (!other) { diffs.push(`continuation: missing ${key}`); continue; }
    if (ch.tag === 'HOST' && ch.id === 'shared-heap') {
      const compared = compareHeapChunks(ch, other);
      verdict.continuationSharedHeapIdentityMapping = compared.mapping;
      if (!compared.equal) diffs.push(`continuation: entire ${key} differs under checked identity bijection`);
    } else if (!ch.data.equals(other.data)) diffs.push(`continuation: entire ${key} differs`);
  }
  if (left.length !== right.length) diffs.push('continuation: chunk count differs');
  verdict.continuation = { chunks: left.length, instances: a.instances, globalsPerInstance: a.globals.map(g => g.length),
    fullMemory: true, allGlobals: true, allHostParts: true };
} catch (error) { diffs.push(`continuation: full endpoint unavailable: ${error.message}`); }
// Compare the complete endpoint first, then retire only the recoverable C
// duplicate before R creates another full capsule. S and A-end stay retained.
if (!diffs.length) {
  await compactSnapshot(path.join(out, 'C-end.wasnap'), path.join(out, 'A-end.wasnap'));
  if (sharePagePayloads) {
    const base = JSON.parse(fs.readFileSync(path.join(out, 'A-end.wasnap'))).payload.path;
    (verdict.sharedPagePayloads ||= []).push(require('../lib/snapshot/page-delta').compactPayload(
      path.join(out, 'C-end.wasnap'), base, { ...compactLimits, maximumRawBytes: 536870912 }));
  }
}
if (a.memHash.join() !== c.memHash.join()) diffs.push(`memory hash ${a.memHash.join(':')} != ${c.memHash.join(':')}`);
if (a.crossings !== c.crossings) diffs.push(`crossings ${a.crossings} != ${c.crossings}`);
if (a.crossingDigest.join() !== c.crossingDigest.join()) diffs.push('import-crossing digest differs');
for (const id of new Set([...Object.keys(a.parts), ...Object.keys(c.parts)])) {
  if (a.parts[id] === c.parts[id]) continue;
  let where = '';
  try {
    const pa = readReport(reportFile('A.parts'))[id];
    const pc = readReport(reportFile('C.parts'))[id];
    where = ' at ' + require('../lib/snapshot/session').firstDiff(pa, pc, '$');
  } catch (_) { /* no part dump */ }
  diffs.push(`part ${id} digest differs${where}`);
}
if (!flag('no-png')) {
  const pa = md5(path.join(out, 'A.png')), pc = md5(path.join(out, 'C.png'));
  verdict.png = { A: pa, C: pc };
  if (pa !== pc) diffs.push(`end PNG ${pa} != ${pc}`);
}
// R: round trip. Every comparison below still runs on actual full snapshots.
const S2 = path.join(out, 'S2.wasnap');
const R = run('R', [`--snapshot-load=${snapFile}`, ...referenceArgs(snapFile), `--snapshot-save=${savedAt}:${S2}`, '--snapshot-save-exit']);
verdict.runs.R = { status: R.status, ms: R.ms };
if (R.status !== 0) diffs.push('round-trip verifier run did not exit successfully');
if (!fs.existsSync(S2)) diffs.push(`round trip: no S' (exit ${R.status}); log ${R.log}`);
else {
  const c1 = format.readSnapshot(snapFile), c2 = format.readSnapshot(S2);
  const key = ch => ch.tag + '/' + ch.id;
  const m2 = new Map(c2.map(ch => [key(ch), ch]));
  for (const ch of c1) {
    if (ch.tag === 'META') continue;
    const o = m2.get(key(ch));
    if (!o) diffs.push(`round trip: chunk ${key(ch)} missing in S'`);
    else if (ch.tag === 'HOST' && ch.id === 'shared-heap') {
      try {
        const compared = compareHeapChunks(ch, o);
        verdict.sharedHeapIdentityMapping = compared.mapping;
        if (!compared.equal)
          diffs.push(`round trip: chunk ${key(ch)} differs under checked identity bijection`);
      } catch (error) { diffs.push(`round trip: chunk ${key(ch)} invalid: ${error.message}`); }
    } else if (!o.data.equals(ch.data)) diffs.push(`round trip: chunk ${key(ch)} differs`);
  }
  if (c1.length !== c2.length) diffs.push(`round trip: ${c1.length} chunks != ${c2.length}`);
}
if (!diffs.length) {
  await compactSnapshot(S2, snapFile);
  if (sharePagePayloads) {
    const base = JSON.parse(fs.readFileSync(snapFile)).payload.path;
    (verdict.sharedPagePayloads ||= []).push(require('../lib/snapshot/page-delta').compactPayload(
      S2, base, { ...compactLimits, maximumRawBytes: 536870912 }));
  }
}
if (flag('xlog') && diffs.length) {
  const xa = fs.readFileSync(path.join(out, 'A.xlog'), 'utf8').split('\n');
  const xc = fs.readFileSync(path.join(out, 'C.xlog'), 'utf8').split('\n');
  const i = xa.findIndex((l, n) => l !== xc[n]);
  if (i >= 0) {
    verdict.firstDivergence = { index: i, A: xa.slice(Math.max(0, i - 3), i + 3), C: xc.slice(Math.max(0, i - 3), i + 3) };
    console.log('[snapshot-verify] first divergent crossing #' + i + '\n  A: ' + xa[i] + '\n  C: ' + xc[i]);
  }
}
verdict.snapshotBytes = fs.statSync(snapFile).size;
verdict.memHash = a.memHash; verdict.crossings = a.crossings;
finish(diffs.length ? 'FAIL' : 'PASS', diffs.length ? { diffs } : {});

function compareHeapChunks(a, b) {
  const codec = require('../lib/snapshot/codec');
  const { compareSnapshotStates } = require('../lib/snapshot/shared-heap-part');
  const decode = chunk => {
    const zero = chunk.data.indexOf(0);
    const header = JSON.parse(chunk.data.subarray(0, zero));
    const packed = format.decodeHost(chunk.data.subarray(zero + 1));
    return { header, state: codec.decode(packed.json, packed.blobs) };
  };
  const source = decode(a), target = decode(b);
  const compared = compareSnapshotStates(source.state, target.state);
  return { ...compared, equal: codec.digest(source.header) === codec.digest(target.header) && compared.equal };
}
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 3; });

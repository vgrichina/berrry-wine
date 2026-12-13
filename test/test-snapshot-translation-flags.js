#!/usr/bin/env node
'use strict';
// A snapshot saved under one µop translation policy loads under others
// (lib/snapshot/session.js TRANSLATION_ONLY, 07d xlat_policy_*/xlat_reset).
//
//   tl;dr
//   save   boot (default flags) -> S                       S.wasnap
//   per arm X (sse off, ladder 7/15, census, hot gate, tier off, same flags):
//     F    boot under X -> S (arm) -> M                    F.json + F.png
//     L    load S.wasnap under X -> M                      L.json + L.png
//   PASS iff for every arm F and L agree on guestHash (memory minus the
//   translation regions), every host part digest, the import-crossing count
//   and digest since S, the API call count and the frame at M; a load under
//   other flags retranslates (and says so), one under the same flags does not
//   and stays byte-exact (memHash too).
//
// Both clocks run --branch-clock: under the block clock a tier config moves
// the block count, which IS the guest clock (docs/uop-tier-design.md), so two
// fresh boots under different flags already differ there.
//
//   node test/test-snapshot-translation-flags.js [--out-dir=DIR] [--app=ID]
//        [--save=S] [--at=M]
// Writes DIR/verdict.json; exit 0 pass, 1 fail.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const opt = (n, d) => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const app = opt('app', 'dx_boids');
const S = +opt('save', '150'), M = +opt('at', '300');
const out = path.resolve(opt('out-dir', fs.mkdtempSync(path.join(os.tmpdir(), 'snap-xlat-'))));
fs.mkdirSync(out, { recursive: true });
const md5 = f => fs.existsSync(f) ? crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex') : null;
const common = [`--app=${app}`, '--no-build', '--quiet-api', '--quiet-blocks', '--branch-clock', '--entropy-seed=7',
  '--stuck-after=0', '--no-close', `--max-batches=${M + 100}`];
const run = (name, args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'test', 'run.js'), ...common, ...args],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 180000 });
  const log = (r.stdout || '') + (r.stderr || '');
  fs.writeFileSync(path.join(out, name + '.log'), log);
  if (r.status !== 0) throw new Error(`${name}: run.js exit ${r.status} (${path.join(out, name + '.log')})`);
  const api = /Stats: (\d+) API calls/.exec(log);
  return { log, api: api ? +api[1] : null };
};

// Every part digest, except that two BOOTS (F boots on its own, L restores
// the saving boot) draw their own random COM session oxid
// (lib/com-owned-channel.js): part `desktop` is compared with it masked.
const partsEqual = (fa, fb, da, db) => {
  const keys = new Set([...Object.keys(da), ...Object.keys(db)]);
  for (const k of keys) if (k !== 'desktop' && da[k] !== db[k]) return false;
  const mask = f => JSON.stringify(JSON.parse(fs.readFileSync(f, 'utf8')).desktop,
    (k, v) => k === 'oxid' && typeof v === 'string' ? '*' : v);
  return mask(fa) === mask(fb);
};
const snap = path.join(out, 'S.wasnap');
run('save', [`--snapshot-save=${S}:${snap}`, '--snapshot-save-exit']);
const ARMS = [
  { id: 'same', flags: [] },
  { id: 'sse-off', flags: ['--no-uop-sse'] },
  { id: 'ladder7', flags: ['--uop-retry-ladder=7'] },
  { id: 'ladder15-ssen-off', flags: ['--uop-retry-ladder=15', '--no-uop-sse-native'] },
  { id: 'census', flags: ['--uop-census'] },
  { id: 'hotgate', flags: ['--uop-hot-age=512', '--block-exec-walk-k=64'] },
  { id: 'tier-off', flags: ['--no-uop'] },
];
const rows = [];
let failed = 0;
for (const arm of ARMS) {
  const f = path.join(out, arm.id);
  const F = run(arm.id + '.F', [...arm.flags, `--snapshot-save=${S}:${f}.F.wasnap`,
    `--snapshot-verify-at=${M}:${f}.F.json`, `--png=${f}.F.png`]);
  const L = run(arm.id + '.L', [...arm.flags, `--snapshot-load=${snap}`,
    `--snapshot-verify-at=${M}:${f}.L.json`, `--png=${f}.L.png`]);
  const a = JSON.parse(fs.readFileSync(f + '.F.json', 'utf8')), b = JSON.parse(fs.readFileSync(f + '.L.json', 'utf8'));
  const retranslated = /\[snapshot\] retranslate:/.test(L.log);
  const compiled = (/uop: .*compiled=(\d+)/.exec(L.log) || [])[1];
  const checks = {
    guestHash: a.guestHash === b.guestHash,
    parts: partsEqual(f + '.F.parts.json', f + '.L.parts.json', a.parts, b.parts),
    crossings: a.crossings === b.crossings && a.crossingDigest.join() === b.crossingDigest.join(),
    api: F.api !== null && F.api === L.api,
    png: md5(f + '.F.png') !== null && md5(f + '.F.png') === md5(f + '.L.png'),
    retranslate: retranslated === (arm.flags.length > 0),
  };
  // Same flags: no retranslation, so the load is the byte-exact restore.
  if (!arm.flags.length) checks.memHash = a.memHash.join() === b.memHash.join();
  const ok = Object.values(checks).every(Boolean);
  if (!ok) failed++;
  rows.push({ arm: arm.id, flags: arm.flags, ok, checks, guestHash: [a.guestHash, b.guestHash],
    crossings: [a.crossings, b.crossings], api: [F.api, L.api], png: md5(f + '.L.png'), retranslated,
    loadCompiled: compiled === undefined ? null : +compiled });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${arm.id.padEnd(18)} ${Object.entries(checks).filter(([, v]) => !v).map(([k]) => k).join(',') || ''}`);
}
const verdict = { app, save: S, at: M, pass: failed === 0, arms: rows };
fs.writeFileSync(path.join(out, 'verdict.json'), JSON.stringify(verdict, null, 1));
console.log(`${failed ? 'FAIL' : 'PASS'} ${ARMS.length - failed}/${ARMS.length} arms -> ${path.join(out, 'verdict.json')}`);
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
// tl;dr: --control/--control-stdin sessions can snapshot. With
// --snapshot-control, `snapshot-save {path}` queues a save at the next quiet
// loop top and `snapshot-load {path}` restores over boot while the run is
// parked --frozen before its first step. Run A (sol, frozen): step 20, save,
// step on to the verify point; run C: load, step on. Both write a
// --snapshot-verify-at report at the same batch, and memory hash, guest
// crossings and part digests must agree; a load after a step, a load with no
// --snapshot-control and a save with no path are refused.
//   node test/test-snapshot-control.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-control-'));
const snap = path.join(dir, 'ctl.wasnap');
const AT = 60;
const run = (name, commands, extra = []) => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'run.js'), '--no-build', '--quiet-api', '--app=sol',
    '--control-stdin', '--frozen', '--max-seconds=120', ...extra],
  { input: commands.map(c => JSON.stringify(c)).join('\n') + '\n', encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 28 });
  const out = (r.stdout || '') + (r.stderr || '');
  fs.writeFileSync(path.join(dir, `${name}.log`), out);
  const replies = out.split('\n').filter(l => l.startsWith('[ctl] ')).map(l => JSON.parse(l.slice(6)));
  return { status: r.status, out, replies };
};
const reply = (r, id) => r.replies.find(x => x.id === id) || assert.fail(`no reply ${id}; log ${dir}`);

const A = run('A', [
  { id: 's1', action: 'step', n: 20 },
  { id: 'save', action: 'snapshot-save', path: snap },
  { id: 's2', action: 'step', n: 1 },
  { id: 'st', action: 'snapshot-status' },
  { id: 's3', action: 'step', n: 200 },
], ['--snapshot-control', `--snapshot-verify-at=${AT}:${path.join(dir, 'A.json')}`, '--input=30:click:200:200,40:click:260:220']);
assert.ok(reply(A, 'save').ok, JSON.stringify(reply(A, 'save')));
assert.match(A.out, /\[snapshot\] saved batch 21 /, 'the queued save is taken at the next loop top');
assert.deepStrictEqual(reply(A, 'st').value.map(s => [s.control, s.done, s.batch]), [[true, true, 21]]);

const C = run('C', [
  { id: 'load', action: 'snapshot-load', path: snap },
  { id: 's1', action: 'step', n: 200 },
], ['--snapshot-control', `--snapshot-verify-at=${AT}:${path.join(dir, 'C.json')}`, '--input=30:click:200:200,40:click:260:220']);
assert.ok(reply(C, 'load').ok, JSON.stringify(reply(C, 'load')));
assert.strictEqual(reply(C, 'load').value.batch, 21);
const ra = JSON.parse(fs.readFileSync(path.join(dir, 'A.json'))), rc = JSON.parse(fs.readFileSync(path.join(dir, 'C.json')));
assert.deepStrictEqual([rc.batch, rc.from], [AT, 21]);
assert.deepStrictEqual(rc.memHash, ra.memHash, 'memory hash');
assert.deepStrictEqual([rc.crossings, rc.crossingDigest], [ra.crossings, ra.crossingDigest], 'guest crossings');
assert.deepStrictEqual(rc.parts, ra.parts, 'part digests');
assert.ok(ra.crossings > 0, 'the compare window ran guest code');

const late = run('late', [{ id: 's', action: 'step', n: 2 }, { id: 'load', action: 'snapshot-load', path: snap }],
  ['--snapshot-control', '--max-batches=5']);
assert.match(reply(late, 'load').error, /restores over boot: start the run --frozen and load before the first step/);
const off = run('off', [{ id: 'load', action: 'snapshot-load', path: snap }, { id: 'save', action: 'snapshot-save', path: snap }], ['--max-batches=3']);
assert.match(reply(off, 'load').error, /needs a run started with --snapshot-control/);
assert.match(reply(off, 'save').error, /needs a run started with --snapshot-control/);
const nopath = run('nopath', [{ id: 'save', action: 'snapshot-save' }], ['--snapshot-control', '--max-batches=3']);
assert.match(reply(nopath, 'save').error, /needs a path/);
console.log(`PASS test-snapshot-control (save 21, compare ${AT}: ${ra.crossings} crossings; ${dir})`);

#!/usr/bin/env node
// tl;dr: a --gpu-stream-dump tee no longer refuses a snapshot. Unit: a
// DumpWriter resumed at {bytes, records} cuts the file back and appends, so
// header + records 0..k + resume + records k+1..n equals one straight writer.
// App (dx_boids, D3DIM over the GPU stream software executor): a straight run
// to batch 90 and a run saved at 75 then loaded and run to 90 against the
// SAME dump path write byte-identical dumps.
//   node test/test-snapshot-gps-dump-resume.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const GS = require('../lib/gpu-stream');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gps-dump-resume-'));
// The writer copies raw record bytes and input blobs; their meaning is not its business.
const rec = n => ({ size: 8, raw: new Uint8Array(8).fill(n + 1), refs: [{ input: true, pos: n * 4, len: 3 }],
  arena: (pos, len) => new Uint8Array(len).fill(pos & 0xff) });

// Unit: writer resume.
{
  const write = (w, from, to) => { for (let i = from; i < to; i++) w.writeRecord(rec(i)); };
  const straight = path.join(dir, 'u-straight.gpsd'), resumed = path.join(dir, 'u-resumed.gpsd');
  let w = new GS.DumpWriter(straight); write(w, 0, 6); w.close();
  w = new GS.DumpWriter(resumed); write(w, 0, 3);
  const saved = { bytes: w.bytes, records: w.records };
  write(w, 3, 5); w.close(); // a run that went on past the save
  assert.strictEqual(saved.records, 3);
  w = new GS.DumpWriter(resumed, saved);
  assert.deepStrictEqual([w.bytes, w.records], [saved.bytes, 3]);
  write(w, 3, 6); w.close();
  assert.deepStrictEqual(fs.readFileSync(resumed), fs.readFileSync(straight), 'resumed dump == straight dump');
  assert.throws(() => new GS.DumpWriter(path.join(dir, 'missing.gpsd'), saved), /cannot resume .* gone/);
  // A sink resumes too: no second header, the counts go on.
  const sunk = [];
  const s = new GS.DumpWriter(b => sunk.push(b.slice()), saved);
  assert.deepStrictEqual([s.bytes, s.records], [saved.bytes, 3]);
  write(s, 3, 6);
  const straightBytes = fs.readFileSync(straight);
  assert.deepStrictEqual(Buffer.concat(sunk), straightBytes.subarray(saved.bytes), 'a resumed sink gets the records after the save');
  assert.strictEqual(s.bytes, straightBytes.length);
}

// App: save inside the stream, load, finish.
const run = (name, args) => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'run.js'), '--no-build', '--quiet-api',
    '--app=dx_boids', '--max-batches=90', ...args], { encoding: 'utf8', timeout: 240000, maxBuffer: 1 << 28 });
  fs.writeFileSync(path.join(dir, `${name}.log`), (r.stdout || '') + (r.stderr || ''));
  assert.strictEqual(r.status, 0, `${name} exit ${r.status}; log ${dir}/${name}.log`);
  return r.stdout + r.stderr;
};
const straight = path.join(dir, 'straight.gpsd'), snapDump = path.join(dir, 'snap.gpsd'), snap = path.join(dir, 's75.wasnap');
run('straight', [`--gpu-stream-dump=${straight}`]);
const a = run('save', [`--gpu-stream-dump=${snapDump}`, `--snapshot-save=75:${snap}`]);
assert.match(a, /\[snapshot\] saved batch 75 /);
fs.truncateSync(snapDump, 8); // what the load run must NOT depend on: anything past the saved offset
assert.throws(() => run('load-short', [`--gpu-stream-dump=${snapDump}`, `--snapshot-load=${snap}`]), /exit/);
fs.unlinkSync(snapDump);
run('save2', [`--gpu-stream-dump=${snapDump}`, `--snapshot-save=75:${snap}`]);
const c = run('load', [`--gpu-stream-dump=${snapDump}`, `--snapshot-load=${snap}`]);
assert.match(c, /\[snapshot\] loaded .*batch 75/);
const A = fs.readFileSync(straight), C = fs.readFileSync(snapDump);
assert.ok(A.length > 4096, `straight dump has records (${A.length} bytes)`);
assert.ok(A.equals(C), `save+load dump (${C.length} bytes) == straight dump (${A.length} bytes)`);
console.log(`PASS test-snapshot-gps-dump-resume (${A.length} bytes, ${dir})`);

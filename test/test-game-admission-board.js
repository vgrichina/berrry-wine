'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {AdmissionBoard} = require('../tools/game-admission-board.cjs');
const stamp = '2026-12-06T00:00:00Z';
const record = (who, op, scopes, note = '') => `${stamp} ${who} ${op} ${scopes}; ${note}\n`;
const a = 'scratch/runs/heroes3-first/';
const b = 'scratch/runs/heroes-iii-second/';

if (process.argv.includes('--large')) {
  // A virtual 64MiB board exercises the real chunk/line parser under a 32MiB
  // heap without allocating a large string or consuming scarce disk space.
  const line = Buffer.from('ordinary history '.padEnd(127, '.') + '\n');
  const size = 64 * 1024 * 1024;
  let read = 0, closed = 0;
  const io = {openSync: () => 1, closeSync: () => closed++,
    fstatSync: () => ({dev: 1, ino: 1, size}),
    readSync(fd, buffer, offset, length, position) {
      assert.equal(position, read);
      assert.equal(length % line.length, 0);
      buffer.fill(line, offset, offset + length);
      read += length;
      return length;
    }};
  const reader = new AdmissionBoard('generated', {io});
  let state;
  do { state = reader.poll(); } while (!state.complete);
  assert.equal(state.blocked, false);
  for (let i = 0; i < 10000; i++) reader.sample(1600000000, reader.poll());
  assert.equal(read, size);
  assert.equal(reader.bytesRead, size);
  assert.equal(reader.samples.length, 32);
  assert.equal(reader.pending.length, 0);
  assert.equal(reader.active.size, 0);
  assert.equal(closed, 10064);
  console.log(JSON.stringify({virtualBytes: size, repeatedPolls: 10000,
    bytesRead: read, samples: reader.samples.length, heapUsed: process.memoryUsage().heapUsed}));
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'admission-board-'));
  const file = path.join(dir, 'board');
  try {
    fs.writeFileSync(file, record('heroes2-owner', 'OWN', 'scratch/runs/heroes2-game/') +
      record('heroes3-notes', 'OWN', 'docs/heroes3.md', a) +
      record('coordinator', 'OWN', 'scratch/usage-watch/heroes3.task.txt') +
      record('heroes3-log', 'OWN', a + 'native.log'));
    const reader = new AdmissionBoard(file, {chunkBytes: 7, maxPollBytes: 77, maxSamples: 3});
    const drain = () => { let s; do { s = reader.poll(); } while (!s.complete && !s.uncertainty?.includes('capacity')); return s; };
    assert.equal(reader.poll().blocked, true); // History not yet reconstructed.
    assert.equal(drain().blocked, false);
    fs.appendFileSync(file, record('dated', 'OWN', 'scratch/runs/19990101-heroes3-generated'));
    assert.equal(drain().owners[0].scope, 'scratch/runs/19990101-heroes3-generated/');
    fs.appendFileSync(file, record('dated', 'RELEASE', 'scratch/runs/19990101-heroes3-generated/'));
    assert.equal(drain().blocked, false);
    fs.appendFileSync(file, record('worker', 'OWN', `${a} ${b}`) + record('other', 'OWN', a));
    assert.equal(drain().owners.length, 3);
    fs.appendFileSync(file, record('worker', 'RELEASE', a));
    assert.deepEqual(drain().owners.map(o => [o.owner, o.scope]), [['worker', b], ['other', a]]);
    fs.appendFileSync(file, record('worker', 'RELEASE', 'docs/other.md'));
    assert.equal(drain().owners.length, 2);
    // Abbreviated releases cannot prove which scope ended; retain uncertainty.
    fs.appendFileSync(file, record('worker', 'RELEASE', 'all done'));
    assert.equal(drain().blocked, true);
    const release = Buffer.from(record('worker', 'RELEASE', b) + record('other', 'RELEASE', a));
    fs.appendFileSync(file, release.subarray(0, release.length - 1));
    while (reader.position < fs.statSync(file).size) reader.poll();
    assert.equal(reader.poll().uncertainty, 'board-not-complete');
    fs.appendFileSync(file, '\n');
    assert.equal(drain().blocked, false);
    const read = reader.bytesRead;
    for (let i = 0; i < 100; i++) reader.sample(1600000000, reader.poll());
    assert.equal(reader.bytesRead, read);
    assert.equal(reader.samples.length, 3);
    // No silent age expiry, even for an ancient owner.
    fs.appendFileSync(file, record('old', 'OWN', a).replace('2026', '2000'));
    assert.equal(drain().uncertainty, 'owner-liveness-unverified; no automatic expiry');
    fs.truncateSync(file, 0);
    assert.equal(reader.poll().uncertainty, 'board-replaced-or-truncated');
    fs.writeFileSync(file, record('a', 'OWN', a) + record('b', 'OWN', b));
    assert.equal(new AdmissionBoard(file, {maxScopes: 1}).poll().uncertainty, 'ownership-capacity-exceeded');
    fs.writeFileSync(file, record('history', 'OWN', 'docs/generated.md', 'x'.repeat(180000)));
    assert.equal(new AdmissionBoard(file).poll().blocked, false);
    fs.writeFileSync(file, 'x'.repeat(100));
    assert.equal(new AdmissionBoard(file, {maxLineBytes: 10}).poll().uncertainty, 'line-capacity-exceeded');
    const replacement = new AdmissionBoard(file);
    replacement.poll();
    fs.renameSync(file, file + '.old');
    fs.writeFileSync(file, '\n');
    assert.equal(replacement.poll().uncertainty, 'board-replaced-or-truncated');
    // UTF-8 bytes split between polls are retained as bytes until newline.
    fs.writeFileSync(file, record('héro', 'OWN', a));
    const utf = new AdmissionBoard(file, {chunkBytes: 1, maxPollBytes: 1});
    let s; do { s = utf.poll(); } while (!s.complete);
    assert.equal(s.owners[0].owner, 'héro');
    const child = cp.spawnSync(process.execPath, ['--max-old-space-size=32', __filename, '--large'],
      {encoding: 'utf8', timeout: 30000});
    assert.equal(child.status, 0, child.stderr);
    process.stdout.write(child.stdout);
    console.log('game admission board: PASS');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
}

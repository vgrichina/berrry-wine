'use strict';
// Authored closed-file controls only: no game, engine, perf, or retained run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { packClosedEvidence, verifyRetainedEvidence } = require('../tools/wasm-replay-profile.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-retention-test-'));
try {
  const chunk = crypto.randomBytes(256 * 1024), unique = crypto.randomBytes(9000);
  const entries = [];
  function source(name, data) {
    const file = path.join(root, name); fs.writeFileSync(file, data);
    const row = { path: name, file, bytes: data.length, sha256: sha(data) }; entries.push(row); return row;
  }
  source('trial1-start.dump', Buffer.concat([chunk, unique]));
  source('trial1-end.dump', Buffer.concat([chunk, unique]));
  source('trial2-start.dump', Buffer.concat([chunk, Buffer.from('unique PID/address/module observation')]));
  source('empty', Buffer.alloc(0));
  source('profile', Buffer.from('unique sample period\n'.repeat(10000)));
  const output = path.join(root, 'closed.wce');
  const config = { files: entries, output, maxBytes: 2000000, guardBytes: 1500000000 };
  // Isolate bounded codec-positive fixtures at the owner floor. Separately
  // prove that omitting the option retains the stricter production default.
  const actualStatfs = fs.statfsSync;
  fs.statfsSync = function(...args) {
    const disk = actualStatfs(...args);
    return { ...disk, bavail: Math.min(disk.bavail, Math.floor(1530000000 / disk.bsize)) };
  };
  try { assert.throws(() => packClosedEvidence({ ...config, guardBytes: undefined }), /disk guard/); }
  finally { fs.statfsSync = actualStatfs; }
  assert(!fs.existsSync(output));
  const report = packClosedEvidence(config);
  assert.equal(report.complete, true);
  assert.equal(report.manifest.files.length, 5);
  assert.equal(report.manifest.objects.length, 4);
  assert(report.uniqueBytes < report.rawBytes / 2);
  assert(report.bytes < report.rawBytes / 2);
  assert.deepEqual(verifyRetainedEvidence(output, { expectedBytes: report.bytes, expectedSha256: report.sha256 }), report);
  // Independent format recovery: reproduce every original file into a digest,
  // with no raw extraction. This does not use the maintained verifier.
  const archive = fs.readFileSync(output), length = archive.readUInt32LE(8);
  assert.equal(archive.subarray(0, 8).toString(), 'WARPCE01');
  const manifest = JSON.parse(archive.subarray(12, 12 + length)); let offset = 12 + length;
  const objects = new Map();
  for (const o of manifest.objects) {
    const b = archive.subarray(offset, offset + o.gzipBytes); offset += o.gzipBytes;
    assert.equal(sha(b), o.gzipSha256); objects.set(o.sha256, zlib.gunzipSync(b));
  }
  assert.equal(offset, archive.length);
  for (const row of manifest.files) {
    const recovered = Buffer.concat(row.chunks.map(h => objects.get(h)));
    assert.equal(sha(recovered), row.sha256);
    assert.deepEqual(recovered, fs.readFileSync(entries.find(r => r.path === row.path).file));
  }
  assert.throws(() => packClosedEvidence(config), /destination exists/);
  const failed = path.join(root, 'failed.wce');
  assert.throws(() => packClosedEvidence({ ...config, output: failed, maxBytes: 10 }), /cap exceeded/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, guardBytes: Number.MAX_SAFE_INTEGER }), /disk guard/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, guardBytes: 1499999999 }), /invalid retention disk guard/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, timeoutMs: Infinity }), /deadline/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, files: [entries[0], entries[0]] }), /identity/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, files: [{ ...entries[0], sha256: '0'.repeat(64) }] }), /hash mismatch/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, files: [{ ...entries[0], bytes: 1 }] }), /size mismatch/);
  const link = path.join(root, 'link'); fs.symlinkSync(entries[0].file, link);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, files: [{ ...entries[0], file: link }] }), /ELOOP/);
  assert.throws(() => packClosedEvidence({ ...config, output: failed, files: [{ ...entries[0], file: root }] }), /regular/);
  assert.throws(() => verifyRetainedEvidence(output, { expectedSha256: '0'.repeat(64) }), /archive hash mismatch/);
  const bad = path.join(root, 'bad.wce');
  fs.writeFileSync(bad, archive.subarray(0, archive.length - 1));
  assert.throws(() => verifyRetainedEvidence(bad), /truncated/);
  const corrupt = Buffer.from(archive); corrupt[corrupt.length - 10] ^= 1; fs.writeFileSync(bad, corrupt);
  assert.throws(() => verifyRetainedEvidence(bad), /compressed object mismatch/);
  fs.writeFileSync(bad, Buffer.concat([archive, Buffer.from('extra')]));
  assert.throws(() => verifyRetainedEvidence(bad), /trailing bytes/);
  // Simulate mutation between planning and emission. The original source is
  // preserved by the test and restored in finally; no partial gets published.
  const readSync = fs.readSync; let fullReads = 0;
  fs.readSync = function(fd, b, at, n, position) {
    const got = readSync(fd, b, at, n, position);
    if (position === 0 && n === chunk.length && ++fullReads === 4) b[at] ^= 1;
    return got;
  };
  try { assert.throws(() => packClosedEvidence({ ...config, output: failed }), /changed during retention/); }
  finally { fs.readSync = readSync; }
  const statfsSync = fs.statfsSync;
  fs.statfsSync = function(...args) {
    const disk = statfsSync(...args);
    return fs.readdirSync(root).some(n => n.includes('.partial-')) ? { ...disk, bavail: 1 } : disk;
  };
  try { assert.throws(() => packClosedEvidence({ ...config, output: failed }), /disk guard/); }
  finally { fs.statfsSync = statfsSync; }
  assert(!fs.existsSync(failed));
  assert(!fs.readdirSync(root).some(n => n.includes('.partial-')));
  console.log(JSON.stringify({ ok: true, files: entries.length, rawBytes: report.rawBytes, uniqueBytes: report.uniqueBytes, archiveBytes: report.bytes, controls: 'independent full recovery; dedup; unique samples; empty; cap; guard; deadline; pins; symlink; nonregular; mutation; truncation; corruption; trailing; no partial publication' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }

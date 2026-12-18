'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const z = require('node:zlib');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const E = require('../tools/evidence-delta.cjs');

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-delta-'));
  try {
    const base = crypto.randomBytes(128 * 1024), changed = Buffer.concat([Buffer.from('shifted-prefix'), base, Buffer.from('unique-tail')]);
    const donor = path.join(dir, 'donor.gz'), target = path.join(dir, 'target.gz');
    fs.writeFileSync(donor, z.gzipSync(base)); fs.writeFileSync(target, z.gzipSync(changed));
    const pins = [await E.hash(donor), await E.hash(target)];
    const archive = path.join(dir, 'archive');
    const m = await E.pack(target, donor, archive, { source: 'literal test fixture', command: 'gzip level 6' });
    assert(m.references > base.length * 0.9); assert(m.payload.bytes < pins[1].bytes / 10);
    assert(m.proof.byteCompared); assert(!fs.existsSync(path.join(archive, 'proof')));
    const r = await E.restore(archive, donor, path.join(dir, 'recovered'));
    assert.deepEqual(fs.readFileSync(r.path), fs.readFileSync(target));
    assert.deepEqual([await E.hash(donor), await E.hash(target)], pins);
    // Deterministic archive bytes, sizes and conservative peak reservation.
    const m2 = await E.pack(target, donor, path.join(dir, 'archive2'), { source: 'literal test fixture', command: 'gzip level 6' });
    assert.deepEqual(m2.payload, m.payload); assert.deepEqual(m2.bounds, m.bounds);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'archive2/delta.gz')), fs.readFileSync(path.join(archive, 'delta.gz')));
    const missingOut = path.join(dir, 'missing-out');
    await assert.rejects(E.restore(archive, donor + '.missing', missingOut)); assert(!fs.existsSync(missingOut));
    const badDonor = path.join(dir, 'bad.gz'); fs.copyFileSync(donor, badDonor);
    const fd = fs.openSync(badDonor, 'r+'); fs.writeSync(fd, Buffer.from([255]), 0, 1, 25); fs.closeSync(fd);
    await assert.rejects(E.restore(archive, badDonor, missingOut), /donor identity/);
    // Compressed identity includes header bytes, even if raw bytes match.
    const headerTarget = path.join(dir, 'header.gz'), hb = fs.readFileSync(target); hb[4] = 123; fs.writeFileSync(headerTarget, hb);
    const rejected = path.join(dir, 'rejected');
    await assert.rejects(E.pack(headerTarget, donor, rejected, { fixture: 'noncanonical gzip header' }), /compressed reconstruction/);
    assert(!fs.existsSync(rejected)); assert.deepEqual(fs.readFileSync(headerTarget), hb);
    // Recovery output failure never touches existing files or deletes their directory.
    const occupied = path.join(dir, 'occupied'); fs.mkdirSync(occupied); fs.writeFileSync(path.join(occupied, 'keep'), 'keep');
    await assert.rejects(E.restore(archive, donor, occupied), /EEXIST/);
    assert.equal(fs.readFileSync(path.join(occupied, 'keep'), 'utf8'), 'keep');
    // Corruption is rejected before creating recovery staging.
    const delta = path.join(archive, 'delta.gz'), original = fs.readFileSync(delta);
    fs.writeFileSync(delta, original.subarray(0, original.length - 1));
    await assert.rejects(E.restore(archive, donor, missingOut), /payload identity/); assert(!fs.existsSync(missingOut));
    fs.writeFileSync(delta, original);
    // A correctly hashed payload with a wrong expected raw identity must fail
    // during recovery and remove only the newly created output directory.
    const manifestFile = path.join(archive, 'manifest.json'), manifest = fs.readFileSync(manifestFile);
    const wrong = JSON.parse(manifest); wrong.raw.sha256 = '0'.repeat(64);
    fs.writeFileSync(manifestFile, JSON.stringify(wrong));
    await assert.rejects(E.restore(archive, donor, missingOut), /raw reconstruction mismatch/);
    assert(!fs.existsSync(missingOut)); fs.writeFileSync(manifestFile, manifest);
    // Bound a hostile decoded input independently of compressed size. Repeated
    // zero bytes hit the finite index-entry cap before any target is consumed.
    const huge = path.join(dir, 'huge.gz');
    fs.writeFileSync(huge, z.gzipSync(Buffer.alloc(9 * 1024 * 1024)));
    await assert.rejects(E.pack(target, huge, rejected, { fixture: 'bounded index' }), /index bound/);
    assert(!fs.existsSync(rejected));
    // A real interrupted writer leaves no consumable proof, retains both inputs,
    // and cannot be mistaken for a completed pack or overwrite on retry.
    const interrupted = path.join(dir, 'interrupted');
    const child = spawn(process.execPath, ['-e', `const E=require(${JSON.stringify(require.resolve('../tools/evidence-delta.cjs'))});E.pack(${JSON.stringify(target)},${JSON.stringify(donor)},${JSON.stringify(interrupted)},{test:'interrupt'}).catch(()=>process.exit(1));`], { stdio: 'ignore' });
    const exit = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
    const deadline = Date.now() + 10000;
    while (!fs.existsSync(interrupted) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 1));
    assert(fs.existsSync(interrupted)); child.kill('SIGKILL'); assert.equal((await exit).signal, 'SIGKILL');
    assert(!fs.existsSync(path.join(interrupted, 'proof.json')));
    await assert.rejects(E.restore(interrupted, donor, missingOut));
    await assert.rejects(E.pack(target, donor, interrupted, { test: 'retry' }), /EEXIST/);
    assert.deepEqual([await E.hash(donor), await E.hash(target)], pins);
    console.log('PASS evidence delta: shifted bytes, exact gzip, deterministic bounds, donor/corruption/recovery/interrupt failures');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });

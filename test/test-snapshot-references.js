'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const F = require('../lib/snapshot/format');
const R = require('../lib/snapshot/references');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-references-'));
try {
  const base = path.join(dir, 'base.wasnap'), ordinary = path.join(dir, 'ordinary.wasnap');
  const chunks = meta => [{ tag:'META', data:Buffer.from(meta) },
    { tag:'MEMM', data:crypto.randomBytes(200000), compress:true },
    { tag:'GLOB', data:Buffer.from('ALL raw words, no masks'), compress:true }];
  const before = chunks('short original metadata'), after = before.map(c => ({...c}));
  after[0].data = Buffer.from('different longer metadata; stored offsets slide');
  F.writeSnapshot(base, before); F.writeSnapshot(ordinary, after);
  const options = { base, maxOutputBytes:8192, minimumFreeBytes:1500000000 };
  const ref = path.join(dir, 'reference.wasnap'); F.writeSnapshot(ref, after, options);
  assert.deepEqual(R.read(ref), fs.readFileSync(ordinary));
  assert.deepEqual(F.readSnapshot(ref), F.readSnapshot(ordinary));
  const m = JSON.parse(fs.readFileSync(ref));
  assert.equal(m.parts.find(p => p.key === 'MEMM/').baseOffset, 8 + 60 + before[0].data.length);
  assert(!m.payload); assert(fs.statSync(ref).size < 8192);
  // Unknown writer changes are preserved in a bounded unique payload, never
  // silently treated as matching the base. A smaller cap refuses and cleans up.
  const changed = chunks('unknown writer'), full = path.join(dir, 'changed.wasnap');
  const small = path.join(dir, 'too-small.wasnap');
  assert.throws(() => F.writeSnapshot(small, changed, options), /cap exceeded/);
  assert(!fs.readdirSync(dir).some(f => f.startsWith('too-small')));
  const unique = path.join(dir, 'unique.wasnap');
  F.writeSnapshot(unique, changed, {...options, maxOutputBytes:300000}); F.writeSnapshot(full, changed);
  assert.deepEqual(R.read(unique), fs.readFileSync(full));
  assert(JSON.parse(fs.readFileSync(unique)).payload.bytes > 190000);
  assert.throws(() => F.writeSnapshot(unique, changed, options), /fresh output/);
  const payload = JSON.parse(fs.readFileSync(unique)).payload.path;
  const original = fs.readFileSync(payload); original[3] ^= 1; fs.writeFileSync(payload, original);
  assert.throws(() => F.readSnapshot(unique), /drift/);
  // Envelopes require exact pins even when chunk hash checking is disabled.
  const b = fs.readFileSync(base); b[10] ^= 1; fs.writeFileSync(base, b);
  assert.throws(() => F.readSnapshot(ref, {verify:false}), /drift/);
  assert.throws(() => F.writeSnapshot(path.join(dir,'no-limit'), after, {base}), /finite output/);
  console.log('PASS snapshot references: exact encoding/offset slides/full parser/unknown writer/cap cleanup/input drift');
} finally { fs.rmSync(dir, {recursive:true, force:true}); }

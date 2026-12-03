'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { SYSTEM_DATA_FILES } = require('../lib/process-boot');
const { BUNDLED_BITMAP_FONTS, fontMounts } = require('../lib/font-substitutions');
const { enumerateStandardInputs, hashStandardInputs, verifyStandardInputs } =
  require('../tools/runtime-standard-input-inventory.cjs');

function put(root, name, bytes = 'tiny fixture') {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  return file;
}

function fixture(t, manifest = {
  faces: [
    { win98: 'First', styles: { regular: 'original/shared.ttf', bold: 'other/shared.ttf' },
      win98Files: { regular: 'first.ttf', bold: 'second.ttf' } },
    { win98: 'Case', styles: { regular: 'original/Shared.ttf' }, win98Files: { regular: 'case.ttf' } },
  ],
  optional: [{ ansiCodePage: 950, win98File: 'optional.ttc',
    candidates: ['fetched/first.ttc', 'fetched/second.ttc'] }],
}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-standard-input-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  put(root, 'fonts/substitutions.json', JSON.stringify(manifest));
  for (const name of enumerateStandardInputs({ root }).paths)
    if (name !== 'fonts/substitutions.json') put(root, name, 'fixture:' + name);
  return root;
}

test('canonical standard declarations include both previously omitted inputs', t => {
  const root = fixture(t);
  const inventory = hashStandardInputs({ root });
  for (const name of ['fonts/System.fon', 'test/binaries/tlbs/stdole2.tlb']) {
    assert(inventory.paths.includes(name), name);
    // A strict exact-file guard built from the old incomplete list refuses
    // precisely the input; the new declared set permits that fixture read.
    const old = new Set(inventory.paths.filter(file => file !== name));
    const guardedRead = (allowed, file) => {
      assert(allowed.has(file), 'read guard refused ' + file);
      return fs.readFileSync(path.join(root, file));
    };
    assert.throws(() => guardedRead(old, name), /read guard refused/);
    const actualReads = [];
    const bytes = guardedRead(new Set(inventory.paths), name);
    actualReads.push(name);
    assert.deepEqual(actualReads, [name]);
    assert.equal(inventory.files.find(file => file.path === name).sha256,
      createHash('sha256').update(bytes).digest('hex'));
  }
  for (const file of SYSTEM_DATA_FILES) assert(inventory.paths.includes(file.url));
  for (const name of BUNDLED_BITMAP_FONTS) assert(inventory.paths.includes('fonts/' + name));
});

for (const name of ['fonts/System.fon', 'test/binaries/tlbs/stdole2.tlb', 'fonts/subset/shared.ttf']) {
  test('missing declared file refuses hashing: ' + name, t => {
    const root = fixture(t);
    fs.unlinkSync(path.join(root, name));
    assert(enumerateStandardInputs({ root }).paths.includes(name));
    assert.throws(() => hashStandardInputs({ root }), { code: 'ENOENT' });
  });
}

test('missing declarations refuse enumeration rather than assuming an empty font set', t => {
  const root = fixture(t);
  fs.unlinkSync(path.join(root, 'fonts/substitutions.json'));
  assert.throws(() => enumerateStandardInputs({ root }), { code: 'ENOENT' });
});

test('subset paths deduplicate host files, preserve case, and exclude original full fonts/media', t => {
  const root = fixture(t);
  put(root, 'fonts/unrelated.ttf');
  put(root, 'media/app.dat');
  const list = enumerateStandardInputs({ root }).paths;
  assert.equal(list.filter(file => file === 'fonts/subset/shared.ttf').length, 1);
  assert(list.includes('fonts/subset/Shared.ttf'));
  assert(!list.includes('fonts/original/shared.ttf'));
  assert(!list.includes('fonts/unrelated.ttf'));
  assert(!list.includes('media/app.dat'));
  assert.deepEqual(list, [...new Set(list)].sort());
});

test('real canonical font manifest is projected using maintained subset mounts', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'fonts/substitutions.json'), 'utf8'));
  const expected = [...new Set(['fonts/substitutions.json',
    ...SYSTEM_DATA_FILES.map(file => file.url),
    ...BUNDLED_BITMAP_FONTS.map(name => 'fonts/' + name),
    ...fontMounts(manifest, { subset: true }).map(mount => 'fonts/' + mount.file)])].sort();
  assert.deepEqual(enumerateStandardInputs({ root }).paths, expected);
});

test('JSON-roundtripped inventory verifies unchanged identity and bytes', t => {
  const root = fixture(t);
  const before = JSON.parse(JSON.stringify(hashStandardInputs({ root })));
  assert.deepEqual(verifyStandardInputs(before), before);
  assert(before.files.every(file => file.size > 0 && /^[a-f0-9]{64}$/.test(file.sha256)));
  assert.throws(() => verifyStandardInputs({}), /invalid standard input inventory/);
});

test('same-length changed bytes fail verification', t => {
  const root = fixture(t);
  const before = hashStandardInputs({ root });
  const file = path.join(root, 'fonts/System.fon');
  const bytes = fs.readFileSync(file);
  bytes[0] ^= 1;
  fs.writeFileSync(file, bytes);
  assert.throws(() => verifyStandardInputs(before), /inventory changed/);
});

test('atomic replacement with identical bytes changes identity', t => {
  const root = fixture(t);
  const before = hashStandardInputs({ root });
  const file = path.join(root, 'fonts/System.fon');
  fs.writeFileSync(file + '.new', fs.readFileSync(file));
  fs.renameSync(file + '.new', file);
  assert.throws(() => verifyStandardInputs(before), /inventory changed/);
});

test('hard-linked declared names remain distinct exact-file guard entries', t => {
  const root = fixture(t);
  const first = path.join(root, 'fonts/System.fon');
  const second = path.join(root, 'fonts/Fixedsys.fon');
  fs.unlinkSync(second);
  fs.linkSync(first, second);
  const inventory = hashStandardInputs({ root });
  const a = inventory.files.find(file => file.path === 'fonts/System.fon');
  const b = inventory.files.find(file => file.path === 'fonts/Fixedsys.fon');
  assert.equal(a.identity.ino, b.identity.ino);
  assert.equal(a.sha256, b.sha256);
  assert.notEqual(a.path, b.path);
});

test('mutation during an inventory read refuses instead of returning a stale hash', t => {
  const root = fixture(t);
  const original = fs.readFileSync;
  let mutated = false;
  fs.readFileSync = function (file, ...args) {
    const bytes = original.call(this, file, ...args);
    if (typeof file === 'number' && !mutated) {
      mutated = true;
      fs.appendFileSync(path.join(root, 'fonts/substitutions.json'), ' ');
    }
    return bytes;
  };
  try { assert.throws(() => hashStandardInputs({ root }), /changed during read/); }
  finally { fs.readFileSync = original; }
  assert(mutated);
});

test('optional codepage selection reports absence, honors first candidate, detects new preferred input', t => {
  const root = fixture(t);
  assert.deepEqual(enumerateStandardInputs({ root }).optionalProbes, []);
  const absent = hashStandardInputs({ root, codePage: 950 });
  assert.deepEqual(absent.optionalProbes, [
    { path: 'fonts/fetched/first.ttc', present: false },
    { path: 'fonts/fetched/second.ttc', present: false },
  ]);
  put(root, 'fonts/fetched/second.ttc');
  assert.throws(() => verifyStandardInputs(absent), /inventory changed/);
  const fallback = hashStandardInputs({ root, codePage: 950 });
  assert(fallback.paths.includes('fonts/fetched/second.ttc'));
  put(root, 'fonts/fetched/first.ttc');
  assert.throws(() => verifyStandardInputs(fallback), /inventory changed/);
  const preferred = hashStandardInputs({ root, codePage: 950 });
  assert(preferred.paths.includes('fonts/fetched/first.ttc'));
  assert(!preferred.paths.includes('fonts/fetched/second.ttc'));
  assert.deepEqual(preferred.optionalProbes, [{ path: 'fonts/fetched/first.ttc', present: true }]);
  fs.unlinkSync(path.join(root, 'fonts/fetched/first.ttc'));
  assert.throws(() => verifyStandardInputs(preferred), /inventory changed/);
});

test('normalized optional paths deduplicate without weakening containment', t => {
  const root = fixture(t, { optional: [{ ansiCodePage: 950, win98File: 'x.ttf',
    candidates: ['./subset/../System.fon'] }] });
  const inventory = hashStandardInputs({ root, codePage: 950 });
  assert.equal(inventory.paths.filter(file => file === 'fonts/System.fon').length, 1);
  for (const candidate of ['../../../escape.ttf', '/../../escape.ttf', 'C:\\escape.ttf', 'bad\0.ttf']) {
    put(root, 'fonts/substitutions.json', JSON.stringify({ optional: [
      { ansiCodePage: 950, win98File: 'x.ttf', candidates: [candidate] },
    ] }));
    assert.throws(() => enumerateStandardInputs({ root, codePage: 950 }), /invalid standard input|escapes root/);
  }
});

test('file symlink alias retains spelling and identity; link replacement is detected', t => {
  const root = fixture(t);
  const name = 'fonts/System.fon';
  fs.renameSync(path.join(root, name), path.join(root, 'fonts/target.fon'));
  fs.symlinkSync('target.fon', path.join(root, name));
  const before = hashStandardInputs({ root });
  const record = before.files.find(file => file.path === name);
  assert.equal(record.link, 'target.fon');
  assert.equal(record.realPath, path.join(root, 'fonts/target.fon'));
  assert.deepEqual(verifyStandardInputs(before), before);
  fs.symlinkSync('./target.fon', path.join(root, name + '.new'));
  fs.renameSync(path.join(root, name + '.new'), path.join(root, name));
  assert.throws(() => verifyStandardInputs(before), /inventory changed/);
});

test('outside symlinks, directory aliases, and non-files refuse admission', t => {
  const root = fixture(t);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-standard-outside-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  put(outside, 'outside.fon');
  const file = path.join(root, 'fonts/System.fon');
  fs.unlinkSync(file);
  fs.symlinkSync(path.join(outside, 'outside.fon'), file);
  assert.throws(() => hashStandardInputs({ root }), /target escapes root/);
  fs.unlinkSync(file);
  fs.mkdirSync(file);
  assert.throws(() => hashStandardInputs({ root }), /not a regular file/);
  fs.rmSync(file, { recursive: true });
  put(root, 'fonts/System.fon');
  fs.renameSync(path.join(root, 'fonts/subset'), path.join(root, 'fonts/real-subset'));
  fs.symlinkSync('real-subset', path.join(root, 'fonts/subset'));
  assert.throws(() => hashStandardInputs({ root }), /directory symlink/);
});

test('invalid codepage and malformed manifest fail explicitly', t => {
  const root = fixture(t);
  for (const codePage of [-1, 1.5, '950', 65536, NaN])
    assert.throws(() => enumerateStandardInputs({ root, codePage }), /codePage/);
  put(root, 'fonts/substitutions.json', '{broken');
  assert.throws(() => hashStandardInputs({ root }), SyntaxError);
});

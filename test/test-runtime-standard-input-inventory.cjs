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

const localOnlyPath = SYSTEM_DATA_FILES.find(file => file.localOnly).url;
const cliOptions = root => ({ root, mode: 'cli-mounted' });

test('CLI-mounted mode records absent localOnly declarations and preserves canonical v1', t => {
  const root = fixture(t);
  const canonical = hashStandardInputs({ root });
  assert(!Object.hasOwn(canonical, 'mode'));
  assert(!Object.hasOwn(canonical, 'localOnlySelections'));
  assert.deepEqual(hashStandardInputs({ root, mode: 'canonical' }), canonical);
  fs.unlinkSync(path.join(root, localOnlyPath));
  assert.throws(() => hashStandardInputs({ root }), { code: 'ENOENT' });
  const before = JSON.parse(JSON.stringify(hashStandardInputs(cliOptions(root))));
  assert.equal(before.mode, 'cli-mounted');
  assert.deepEqual(before.localOnlySelections, SYSTEM_DATA_FILES.filter(file => file.localOnly)
    .map(file => ({ path: file.url, present: file.url !== localOnlyPath,
      selected: file.url !== localOnlyPath })));
  assert(!before.paths.includes(localOnlyPath));
  assert(!before.files.some(file => file.path === localOnlyPath));
  assert.deepEqual(verifyStandardInputs(before), before);
  assert.throws(() => enumerateStandardInputs({ root, mode: 'cli' }), /standard input mode/);
});

test('CLI-mounted presence is hashed; appearance, disappearance and selection tampering refuse', t => {
  const root = fixture(t);
  const present = hashStandardInputs(cliOptions(root));
  assert.equal(present.files.find(file => file.path === localOnlyPath).sha256,
    createHash('sha256').update(fs.readFileSync(path.join(root, localOnlyPath))).digest('hex'));
  const tampered = JSON.parse(JSON.stringify(present));
  tampered.localOnlySelections[0].selected = false;
  assert.throws(() => verifyStandardInputs(tampered), /inventory changed/);
  fs.unlinkSync(path.join(root, localOnlyPath));
  assert.throws(() => verifyStandardInputs(present), /inventory changed/);
  const absent = hashStandardInputs(cliOptions(root));
  put(root, localOnlyPath);
  assert.throws(() => verifyStandardInputs(absent), /inventory changed/);
});

test('CLI-mounted inventory still requires bitmap, subset and manifest inputs', t => {
  for (const name of ['fonts/System.fon', 'fonts/subset/shared.ttf', 'fonts/substitutions.json']) {
    const root = fixture(t);
    fs.unlinkSync(path.join(root, name));
    assert.throws(() => hashStandardInputs(cliOptions(root)), { code: 'ENOENT' });
  }
});

test('CLI-mounted localOnly selection equals the actual CLI source mount policy', t => {
  // Evaluate only the production system-data mount statement with tiny files,
  // never the CLI entry point, guest VM, or a retained run artifact.
  const source = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
  const statement = source.match(/mountSystemDataFiles\(ctx\.vfs, SYSTEM_DATA_FILES\s*\n[\s\S]*?\}\)\)\);/);
  assert(statement, 'production system-data mount statement must be reviewed if it changes');
  const execute = new Function('ctx', 'SYSTEM_DATA_FILES', 'fs', 'path', 'ROOT',
    'mountSystemDataFiles', statement[0]);
  const root = fixture(t);
  const check = () => {
    let mounted;
    execute({ vfs: {} }, SYSTEM_DATA_FILES, fs, path, root,
      (_vfs, files) => { mounted = files; });
    const inventory = hashStandardInputs(cliOptions(root));
    assert.deepEqual(mounted.map(file => file.url),
      SYSTEM_DATA_FILES.filter(file => inventory.paths.includes(file.url)).map(file => file.url));
    for (const file of mounted) assert.equal(
      inventory.files.find(record => record.path === file.url).sha256,
      createHash('sha256').update(file.bytes).digest('hex'));
  };
  check();
  for (const file of SYSTEM_DATA_FILES.filter(file => file.localOnly)) {
    fs.unlinkSync(path.join(root, file.url));
    check();
  }
});

test('CLI-mounted localOnly symlinks retain identity and refuse dangling/escaping/directory aliases', t => {
  const root = fixture(t);
  const file = path.join(root, localOnlyPath);
  fs.renameSync(file, file + '.target');
  fs.symlinkSync(path.basename(file) + '.target', file);
  const before = hashStandardInputs(cliOptions(root));
  assert.equal(before.files.find(record => record.path === localOnlyPath).link,
    path.basename(file) + '.target');
  assert.deepEqual(verifyStandardInputs(before), before);
  fs.unlinkSync(file + '.target');
  assert.throws(() => hashStandardInputs(cliOptions(root)), { code: 'ENOENT' });
  fs.unlinkSync(file);
  fs.symlinkSync(__filename, file);
  assert.throws(() => hashStandardInputs(cliOptions(root)), /target escapes root/);
  fs.unlinkSync(file);
  fs.mkdirSync(file);
  assert.throws(() => hashStandardInputs(cliOptions(root)), /not a regular file/);
  fs.rmSync(file, { recursive: true });
  const parent = path.dirname(file);
  fs.renameSync(parent, parent + '.target');
  fs.symlinkSync(path.basename(parent) + '.target', parent);
  // Even an absent leaf beneath a directory alias must refuse.
  assert.throws(() => hashStandardInputs(cliOptions(root)), /directory symlink/);
});

test('CLI-mounted probes conservatively refuse non-ENOENT errors and post-lstat disappearance', t => {
  const root = fixture(t);
  for (const code of ['EACCES', 'EIO', 'ENOTDIR', 'ELOOP']) {
    const original = fs.lstatSync;
    fs.lstatSync = function (file, ...args) {
      if (file === path.join(root, localOnlyPath)) throw Object.assign(new Error(code), { code });
      return original.call(this, file, ...args);
    };
    try { assert.throws(() => hashStandardInputs(cliOptions(root)), { code }); }
    finally { fs.lstatSync = original; }
  }
  const original = fs.realpathSync;
  fs.realpathSync = function (file, ...args) {
    if (file === path.join(root, localOnlyPath))
      throw Object.assign(new Error('target disappeared'), { code: 'ENOENT' });
    return original.call(this, file, ...args);
  };
  try { assert.throws(() => hashStandardInputs(cliOptions(root)), /target disappeared/); }
  finally { fs.realpathSync = original; }
});

test('CLI-mounted repeat enumeration detects optional appearance during hashing', t => {
  const root = fixture(t);
  fs.unlinkSync(path.join(root, localOnlyPath));
  const original = fs.readFileSync;
  let created = false;
  fs.readFileSync = function (file, ...args) {
    const bytes = original.call(this, file, ...args);
    if (typeof file === 'number' && !created && bytes.toString().startsWith('fixture:')) {
      created = true;
      put(root, localOnlyPath);
    }
    return bytes;
  };
  try { assert.throws(() => hashStandardInputs(cliOptions(root)), /declarations changed during inventory/); }
  finally { fs.readFileSync = original; }
  assert(created);
});

test('CLI-mounted selected localOnly read mutation refuses', t => {
  const root = fixture(t);
  const original = fs.readFileSync;
  let mutated = false;
  fs.readFileSync = function (file, ...args) {
    const bytes = original.call(this, file, ...args);
    if (typeof file === 'number' && bytes.toString() === 'fixture:' + localOnlyPath) {
      mutated = true;
      fs.appendFileSync(path.join(root, localOnlyPath), '!');
    }
    return bytes;
  };
  try { assert.throws(() => hashStandardInputs(cliOptions(root)), /changed during read/); }
  finally { fs.readFileSync = original; }
  assert(mutated);
});

test('CLI-mounted verification retains codepage font selection with missing localOnly data', t => {
  const root = fixture(t);
  fs.unlinkSync(path.join(root, localOnlyPath));
  put(root, 'fonts/fetched/second.ttc');
  const before = hashStandardInputs({ ...cliOptions(root), codePage: 950 });
  assert(before.paths.includes('fonts/fetched/second.ttc'));
  assert.deepEqual(verifyStandardInputs(before), before);
  put(root, 'fonts/fetched/first.ttc');
  assert.throws(() => verifyStandardInputs(before), /inventory changed/);
});

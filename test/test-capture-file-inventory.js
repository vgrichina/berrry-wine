'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert/strict');
const { captureFileInventory } = require('../tools/capture-file-inventory.cjs');

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-inventory-'));
const root = path.join(fixture, 'source');
fs.mkdirSync(path.join(root, 'phase', 'evidence'), { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(root, name), data);
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
function exact(manifest, expected) {
  assert.deepEqual(manifest.files.map(f => f.path), [...expected].sort());
  for (const f of manifest.files) {
    const data = fs.readFileSync(path.join(root, f.path));
    assert.equal(f.bytes, data.length);
    assert.equal(f.sha256, sha(data));
  }
}
function patched(method, replacement, run) {
  const saved = fs[method];
  fs[method] = (...args) => replacement(saved, ...args);
  try { run(); } finally { fs[method] = saved; }
}
try {
  write('phase/evidence/original.json', 'genuine evidence');
  write('phase/start.wasnap', Buffer.from([0, 1, 0, 255]));
  write('phase/empty.log', '');
  write('module.wasm', 'module');
  write('files-old-original-44.json', 'invalid historical diagnostic bytes');
  write('unrelated-original-44-manifest.json', 'unrelated manifest');
  const expected = ['phase/empty.log', 'phase/evidence/original.json', 'phase/start.wasnap',
    'module.wasm', 'files-old-original-44.json'];
  const output = path.join(root, 'phase', 'inventory.json');
  const args = { root, trees: ['phase'], files: ['module.wasm', 'files-old-original-44.json'], output };
  const first = captureFileInventory(args);
  const firstBytes = fs.readFileSync(output);
  exact(first, expected);
  const second = captureFileInventory(args);
  assert.deepEqual(second, first);
  assert.deepEqual(fs.readFileSync(output), firstBytes);
  exact(second, expected);
  assert(!fs.existsSync(output + '.tmp'));
  console.log('PASS repeated in-tree output excludes only its own resolved output/temp; exact binary/empty/diagnostic evidence');

  const external = path.join(fixture, 'external.json');
  const extArgs = { ...args, output: external, trees: [], files: expected };
  assert.deepEqual(captureFileInventory(extArgs), first);
  assert.deepEqual(captureFileInventory(extArgs), first);
  exact(JSON.parse(fs.readFileSync(external)), expected);
  // A genuinely different inventory inside the tree is evidence when selected.
  const withOtherManifest = captureFileInventory({ ...args, output: external });
  exact(withOtherManifest, [...expected, 'phase/inventory.json']);
  console.log('PASS external output repeat and genuine other manifest inclusion; unrelated label match absent');

  fs.symlinkSync(path.join(root, 'phase'), path.join(fixture, 'output-alias'));
  assert.deepEqual(captureFileInventory({ ...args, output: path.join(fixture, 'output-alias', 'inventory.json') }), first);
  console.log('PASS output parent alias resolves to the same excluded destination');

  write('phase/evidence/original.json', 'changed genuine source data with a different length');
  const changed = captureFileInventory(args);
  exact(changed, expected);
  assert.notDeepEqual(changed, first);
  write('phase/new-proof.json', 'new evidence');
  exact(captureFileInventory(args), [...expected, 'phase/new-proof.json']);
  console.log('PASS genuine changed and added source data remains included with new exact SHA/length');

  const prior = fs.readFileSync(output);
  function fails(extra, pattern) {
    assert.throws(() => captureFileInventory({ ...args, ...extra }), pattern);
    assert.deepEqual(fs.readFileSync(output), prior);
    assert(!fs.existsSync(output + '.tmp'));
  }
  fails({ files: ['missing.json'] }, /ENOENT/);
  fails({ trees: ['missing-tree'] }, /ENOENT/);
  fails({ files: ['../escape'] }, /relative/);
  fails({ files: ['phase/inventory.json'] }, /overlaps output/);
  fs.symlinkSync(path.join(root, 'module.wasm'), path.join(root, 'phase', 'alias'));
  fails({}, /non-regular/);
  fs.unlinkSync(path.join(root, 'phase', 'alias'));
  fs.symlinkSync(path.join(root, 'phase'), path.join(root, 'alias-dir'));
  fails({ trees: ['alias-dir'] }, /symlink/);
  fs.unlinkSync(path.join(root, 'alias-dir'));
  fails({ trees: ['module.wasm'] }, /directory/);
  fails({ files: ['phase'] }, /regular/);
  fs.linkSync(output, path.join(fixture, 'hardlink-output'));
  fails({}, /hardlink/);
  fs.unlinkSync(path.join(fixture, 'hardlink-output'));
  fs.writeFileSync(output + '.tmp', 'foreign reserved temporary bytes');
  assert.throws(() => captureFileInventory(args), /EEXIST/);
  assert.equal(fs.readFileSync(output + '.tmp', 'utf8'), 'foreign reserved temporary bytes');
  fs.unlinkSync(output + '.tmp');
  fs.symlinkSync(output, path.join(fixture, 'symlink-output'));
  fails({ output: path.join(fixture, 'symlink-output') }, /regular file/);
  console.log('PASS missing/unsafe/overlapping sources and occupied temp fail without publishing or deleting foreign bytes');

  const changing = path.join(root, 'phase', 'start.wasnap');
  const initial = fs.readFileSync(changing);
  const isChanging = fd => fs.fstatSync(fd).ino === fs.statSync(changing).ino;
  let injected = false;
  patched('readSync', (read, fd, buffer, offset, length, position) => {
    const n = read(fd, buffer, offset, length, position);
    if (!injected && isChanging(fd)) {
      injected = true;
      fs.appendFileSync(changing, 'grew during read');
    }
    return n;
  }, () => fails({}, /grew|changed/));
  assert(injected);
  fs.writeFileSync(changing, initial);
  fs.writeFileSync(changing, Buffer.alloc(1048592, 7));
  injected = false;
  patched('readSync', (read, fd, buffer, offset, length, position) => {
    const n = read(fd, buffer, offset, length, position);
    if (!injected && isChanging(fd)) {
      injected = true;
      fs.truncateSync(changing, 1);
    }
    return n;
  }, () => fails({}, /incomplete read/));
  assert(injected);
  fs.writeFileSync(changing, initial);
  patched('readSync', (read, fd, buffer, offset, length, position) => {
    if (isChanging(fd) && length > 1) return 0;
    return read(fd, buffer, offset, length, position);
  }, () => fails({}, /incomplete read/));
  // Exercise an actual source mutation between the two complete hashing passes.
  patched('fsyncSync', (sync, fd) => {
    sync(fd);
    fs.writeFileSync(changing, Buffer.from([255, 0, 255, 0]));
  }, () => fails({}, /source bytes changed/));
  fs.writeFileSync(changing, initial);
  patched('fsyncSync', (sync, fd) => {
    sync(fd);
    write('phase/late-proof.json', 'late evidence');
  }, () => fails({}, /membership changed/));
  fs.unlinkSync(path.join(root, 'phase', 'late-proof.json'));
  patched('fsyncSync', (sync, fd) => {
    sync(fd);
    fs.unlinkSync(changing);
  }, () => fails({}, /membership changed/));
  fs.writeFileSync(changing, initial);
  // Legitimate short reads must be accumulated rather than silently truncated.
  patched('readSync', (read, fd, buffer, offset, length, position) =>
    read(fd, buffer, offset, Math.min(2, length), position), () =>
    exact(captureFileInventory(args), [...expected, 'phase/new-proof.json']));
  exact(captureFileInventory(args), [...expected, 'phase/new-proof.json']);
  console.log('PASS growth, real truncation, incomplete read, same-size change and added/deleted membership fail closed; valid short reads exact');
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}

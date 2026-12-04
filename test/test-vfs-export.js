#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { saveVfsToHost, mergeVfsTreeBack, saveCompletedChildState,
  mergeCompletedChildState } = require('../lib/vfs-export');
const { VirtualFS } = require('../lib/filesystem');

const tempRoots = [];
try {
const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-assembly-vfs-export-'));
tempRoots.push(outputRoot);
const logs = [];
const vfs = {
  files: new Map([
    ['c:\\tree', { data: Uint8Array.from([1, 2, 3]) }],
    ['c:\\tree\\child.bin', { data: Uint8Array.from([4, 5]) }],
    ['c:\\normal.bin', { data: Uint8Array.from([6]) }],
    ['c:\\app.exe', { data: Uint8Array.from([7]) }],
    ['d:\\disc.bin', {
      _provider: { readRange() {} },
      get data() { throw new Error('lazy media must not be materialized by export'); },
    }],
  ]),
  dirs: new Set(['c:', 'c:\\', 'c:\\tree']),
};

const written = saveVfsToHost(vfs, outputRoot, {
  skipPaths: ['c:\\app.exe'],
  log: line => logs.push(line),
});

assert.deepStrictEqual(
  [...fs.readFileSync(path.join(outputRoot, 'tree.__vfs_file__'))],
  [1, 2, 3],
  'a file that collides with a guest directory should survive under the collision suffix');
assert.deepStrictEqual(
  [...fs.readFileSync(path.join(outputRoot, 'tree', 'child.bin'))],
  [4, 5],
  'the colliding directory tree should remain intact');
assert.deepStrictEqual([...fs.readFileSync(path.join(outputRoot, 'normal.bin'))], [6]);
assert(!fs.existsSync(path.join(outputRoot, 'app.exe')), 'explicitly skipped files should not export');
assert(!fs.existsSync(path.join(outputRoot, 'd:', 'disc.bin')), 'lazy source media should not export');
assert.strictEqual(written.filter(entry => entry.collision).length, 1);
assert(logs.some(line => /file\/directory collision: c:\\tree -> tree\.__vfs_file__/.test(line)),
  'the lossy host namespace translation should be visible in the log');
assert(logs.some(line => /skip lazy media file d:\\disc\.bin/.test(line)),
  'skipped provider-backed media should be visible in the log');

console.log('PASS vfs export preserves file/directory collisions');

// --save-vfs-prefix: an installer capture keeps only the tree it installed.
// A disc file the installer READ is resident (no _provider) yet must not be
// exported -- Myth's retail Setup reads 30MB off D: and the unfiltered dump
// copied it, filling the host disk.
const prefixRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-assembly-vfs-export-prefix-'));
tempRoots.push(prefixRoot);
const prefixed = saveVfsToHost({
  files: new Map([
    ['c:\\program files\\game\\game.exe', { data: Uint8Array.from([1]) }],
    ['c:\\program files\\gamex\\other.exe', { data: Uint8Array.from([2]) }],
    ['d:\\tags\\read-by-setup.gor', { data: Uint8Array.from([3]) }],
  ]),
  dirs: new Set(['c:', 'c:\\']),
}, prefixRoot, { prefix: 'C:\\Program Files\\Game\\' });
assert.deepStrictEqual(prefixed.length, 1, 'only the prefixed tree exports');
assert(fs.existsSync(path.join(prefixRoot, 'program files', 'game', 'game.exe')));
assert(!fs.existsSync(path.join(prefixRoot, 'program files', 'gamex', 'other.exe')),
  'a sibling sharing the prefix string is not inside the tree');
console.log('PASS vfs export --save-vfs-prefix keeps only the named guest tree');

// Exercise the exported transports, not a copied implementation of the merge.
// Real VFS failures below use its public notification/locking/read-only APIs;
// explicit wrappers model otherwise exceptional write/close implementations.
let cases = 0, failures = 0;
function check(name, run) {
  cases++;
  try { run(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}: ${error.stack}`); }
}
function fixture(completed) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-vfs-merge-'));
  tempRoots.push(root);
  const vfs = new VirtualFS();
  const out = path.join(root, 'out');
  const data = Buffer.from('child bytes');
  const guest = 'c:\\merge.bin';
  const child = { files: new Map([[guest, { data }]]), dirs: new Set(['c:']) };
  const reg = path.join(root, 'reg'), receipt = path.join(root, 'receipt');
  if (completed) saveCompletedChildState(child, { exportStore: () => ({}) }, out, reg, receipt, 'owned');
  else { fs.mkdirSync(out); fs.writeFileSync(path.join(out, 'merge.bin'), data); }
  let registryCalls = 0;
  const storage = { clearStore() { registryCalls++; }, importStore() { registryCalls++; return 0; } };
  const before = new Map();
  const originalClose = vfs.closeHandle;
  const live = () => [...vfs.handles.values()].filter(h => !h.closed).length;
  return { vfs, data, guest, before, out, root, live,
    registryCalls: () => registryCalls,
    merge: () => completed
      ? mergeCompletedChildState(vfs, storage, before, out, reg, receipt, 'owned')
      : mergeVfsTreeBack(vfs, before, out),
    retire() {
      // Even deliberately broken cleanup implementations cannot leak fixtures.
      for (const [h, record] of vfs.handles) if (!record.closed) originalClose.call(vfs, h);
      for (const h of vfs.changeNotifications.keys()) vfs.closeChangeNotification(h);
      assert.strictEqual(live(), 0);
    },
  };
}
for (const completed of [false, true]) {
  const transport = completed ? 'completed child' : 'tree';
  function test(name, fn) {
    check(`${transport}: ${name}`, () => {
      const f = fixture(completed);
      try { fn(f); } finally { f.retire(); }
    });
  }
  test('successful write and close leave only closed tombstones', f => {
    assert.strictEqual(f.merge().written, 1);
    assert.deepStrictEqual(Buffer.from(f.vfs.files.get(f.guest).data), f.data);
    assert.strictEqual(f.live(), 0);
    assert.strictEqual(f.vfs.handles.size, 1);
  });
  test('actual read-only open failure never writes or closes', f => {
    f.vfs.readOnlyDrives.add('c');
    assert.strictEqual(f.merge().written, 0);
    assert.strictEqual(f.vfs.handles.size, 0);
    assert(!f.vfs.files.has(f.guest));
  });
  test('actual locked write failure is not counted', f => {
    const h = f.vfs.createFile(f.guest, 0x40000000, 2);
    assert.strictEqual(f.vfs.lockFile(h, 0, 0, 1, 0), 0);
    assert.strictEqual(f.merge().written, 0);
    assert.strictEqual(f.live(), 1, 'only the pre-existing lock owner remains open');
    assert.strictEqual(f.vfs.files.get(f.guest).data.length, 0, 'CREATE_ALWAYS is not rolled back');
    f.vfs.closeHandle(h);
  });
  test('actual write notification exception still closes acquired handle', f => {
    const error = new Error('authored notification signal failure');
    assert(f.vfs.registerChangeNotification(123, 'c:\\', true, 8, {
      signal() { throw error; }, // SIZE: create of an empty file does not signal.
    }));
    assert.throws(f.merge, caught => caught === error);
    assert.strictEqual(f.live(), 0);
    assert.deepStrictEqual(Buffer.from(f.vfs.files.get(f.guest).data), f.data,
      'observer failed after mutation; no atomic rollback is promised');
    assert.strictEqual(f.registryCalls(), 0);
  });
  for (const writeThrows of [false, true]) for (const closeThrows of [false, true]) {
    if (!writeThrows && !closeThrows) continue;
    test(`synthetic write throw=${writeThrows}, close throw=${closeThrows}`, f => {
      const writeError = new Error('synthetic write failure'), closeError = new Error('synthetic close failure');
      const close = f.vfs.closeHandle;
      let attempts = 0;
      if (writeThrows) f.vfs.writeFile = () => { throw writeError; };
      f.vfs.closeHandle = function(h) {
        attempts++;
        if (closeThrows) throw closeError;
        return close.call(this, h);
      };
      assert.throws(f.merge, caught => caught === (writeThrows ? writeError : closeError));
      assert.strictEqual(attempts, 1);
      assert.strictEqual(f.live(), closeThrows ? 1 : 0);
      assert.strictEqual(f.registryCalls(), 0);
    });
  }
  test('synthetic falsy thrown value survives cleanup failure', f => {
    let attempts = 0;
    f.vfs.writeFile = () => { throw undefined; };
    f.vfs.closeHandle = () => { attempts++; throw new Error('cleanup'); };
    let caught = false;
    try { f.merge(); } catch (error) { caught = true; assert.strictEqual(error, undefined); }
    assert(caught); assert.strictEqual(attempts, 1);
  });
  test('synthetic short success is not a complete file write', f => {
    // Current resident VirtualFS returns the full requested count or failure;
    // this is a contract-shaped guard, not an observed production short write.
    const write = f.vfs.writeFile;
    f.vfs.writeFile = function(h, data, length) { return write.call(this, h, data, length - 1); };
    assert.strictEqual(f.merge().written, 0);
    assert.strictEqual(f.live(), 0);
    assert.strictEqual(f.vfs.files.get(f.guest).data.length, f.data.length - 1);
  });
}
check('tree: unchanged file skipped, deletion and empty write counted', () => {
  const f = fixture(false);
  try {
    for (const [name, data] of [['merge.bin', f.data], ['gone', Buffer.from('old')]]) {
      const guest = 'c:\\' + name, file = path.join(f.root, 'before-' + name);
      fs.writeFileSync(file, data); f.before.set(guest, file);
      const h = f.vfs.createFile(guest, 0x40000000, 2);
      f.vfs.writeFile(h, data, data.length); f.vfs.closeHandle(h);
    }
    fs.writeFileSync(path.join(f.out, 'empty'), Buffer.alloc(0));
    const handles = f.vfs.handles.size;
    assert.deepStrictEqual(f.merge(), { written: 1, deleted: 1 });
    assert.strictEqual(f.vfs.handles.size, handles + 1, 'unchanged file never opened');
    assert(!f.vfs.files.has('c:\\gone')); assert.strictEqual(f.live(), 0);
  } finally { f.retire(); }
});
console.log(`VFS merge lifetime: ${cases - failures}/${cases} passed`);
if (failures) process.exitCode = 1;
} finally {
  for (const root of tempRoots) fs.rmSync(root, { recursive: true, force: true });
}

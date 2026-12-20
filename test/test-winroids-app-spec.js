'use strict';

// Original-package identity and launch metadata; no media or run-directory reads.
const assert = require('assert');
const crypto = require('crypto');
const zlib = require('zlib');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const ID = 'winroids_original_shareware';
const ROOT = 'binaries/shareware/winroids-original-10/';
const GUEST = 'C:\\WINROIDS';
const ZIP_SIZE = 220445;
const ZIP_SHA256 = '4b7f8aa3dda1cd4ba48f4ddc4342a7a67d9c71f654abcfe289d13b93d34e9be4';
const INVENTORY = [
  ['WINROIDS.EXE', 346880, 'f46088e9', 'c1d18817ffc7729d088a4ac846910edcaeccc3d932a27f62bb90ced2ddfa53bc'],
  ['WINROIDS.HLP', 24379, '5714ca2b', '8a3534fe4d2fcfefded940d42dc8f9ac2175227ce7c55bb20dba06f9d59e9da1'],
  ['DREAMS.MID', 59873, '5c38f3c3', '2107e3c98a1d50b73c4093309dff94cae9a90444f20b84bfb0589226c09bb48f'],
  ['WINROIDS.MID', 67715, '792b2d93', '698953b82b0416b7fd19b874511fd1dc904ccf520c75c0099b6f0d1f4deb6cf0'],
  ['README.TXT', 1087, '62e8c4e6', '59f3eef687bb692f7563739ccf9f0f6d29b595b514dd37fe3ba1df483132670d'],
];
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}
function verifyInventory(rows) {
  assert.deepStrictEqual(rows, INVENTORY, 'exact complete original five-file catalog');
  assert.strictEqual(rows.reduce((n, row) => n + row[1], 0), 499934);
}
function verifyMembers(members) {
  assert(members instanceof Map, 'caller supplies member buffers');
  assert.deepStrictEqual([...members.keys()].sort(), INVENTORY.map(r => r[0]).sort(),
    'exact five-file closure and case');
  for (const [name, size, crc, hash] of INVENTORY) {
    const bytes = members.get(name);
    assert(Buffer.isBuffer(bytes), name + ' buffer');
    assert.strictEqual(bytes.length, size, name + ' length');
    assert.strictEqual(crc32(bytes), crc, name + ' CRC32');
    assert.strictEqual(sha(bytes), hash, name + ' SHA256');
  }
  return members;
}
// Exact original ZIP format, not a general extractor. All output stays in RAM.
function verifyZip(bytes) {
  assert(Buffer.isBuffer(bytes), 'caller supplies whole ZIP buffer');
  assert.strictEqual(bytes.length, ZIP_SIZE, 'whole original ZIP length');
  assert.strictEqual(sha(bytes), ZIP_SHA256, 'whole original ZIP SHA256');
  const end = bytes.length - 22;
  assert.strictEqual(bytes.readUInt32LE(end), 0x06054b50, 'EOCD, no trailing data');
  assert.strictEqual(bytes.readUInt32LE(end + 4), 0, 'single disk');
  assert.strictEqual(bytes.readUInt16LE(end + 8), 5, 'disk count');
  assert.strictEqual(bytes.readUInt16LE(end + 10), 5, 'complete central count');
  assert.strictEqual(bytes.readUInt16LE(end + 20), 0, 'no ZIP comment');
  let central = bytes.readUInt32LE(end + 16), local = 0;
  assert.strictEqual(central + bytes.readUInt32LE(end + 12), end, 'central extent');
  const centralStart = central, members = new Map(), rows = [];
  for (const [expected, size, crc, hash] of INVENTORY) {
    assert(central + 46 <= end, 'bounded central header');
    assert.strictEqual(bytes.readUInt32LE(central), 0x02014b50, 'central signature');
    const nameLength = bytes.readUInt16LE(central + 28);
    assert(central + 46 + nameLength <= end, 'bounded central name');
    const name = bytes.toString('ascii', central + 46, central + 46 + nameLength);
    assert.strictEqual(name, expected, 'safe exact root name and order');
    assert.strictEqual(nameLength, Buffer.byteLength(expected), 'ASCII name');
    assert(bytes.subarray(central + 46, central + 46 + nameLength).equals(Buffer.from(expected)), 'raw name');
    assert.strictEqual(bytes.readUInt16LE(central + 8), 2, 'unencrypted, no descriptor');
    assert.strictEqual(bytes.readUInt16LE(central + 10), 8, 'deflated member');
    assert.strictEqual(bytes.readUInt32LE(central + 16), parseInt(crc, 16), 'central CRC');
    assert.strictEqual(bytes.readUInt32LE(central + 24), size, 'central length');
    assert.strictEqual(bytes.readUInt16LE(central + 30), 0, 'no central extra');
    assert.strictEqual(bytes.readUInt16LE(central + 32), 0, 'no member comment');
    assert.strictEqual(bytes.readUInt16LE(central + 34), 0, 'member disk');
    assert.strictEqual(bytes.readUInt32LE(central + 38), 0x130020, 'original regular DOS file attributes');
    assert.strictEqual(bytes.readUInt32LE(central + 42), local, 'contiguous unique local extent');
    const packed = bytes.readUInt32LE(central + 20);
    assert(local + 30 + nameLength + packed <= centralStart, 'bounded local payload');
    assert.strictEqual(bytes.readUInt32LE(local), 0x04034b50, 'local signature');
    assert(bytes.subarray(local + 6, local + 26).equals(bytes.subarray(central + 8, central + 28)),
      'local/central flags method timestamp CRC and lengths agree');
    assert.strictEqual(bytes.readUInt16LE(local + 26), nameLength, 'local name length');
    assert.strictEqual(bytes.readUInt16LE(local + 28), 0, 'no local extra');
    assert(bytes.subarray(local + 30, local + 30 + nameLength).equals(Buffer.from(expected)), 'local exact name');
    const start = local + 30 + nameLength;
    const decoded = zlib.inflateRawSync(bytes.subarray(start, start + packed), {
      maxOutputLength: size, info: true,
    });
    assert.strictEqual(decoded.engine.bytesWritten, packed, 'entire compressed member consumed');
    members.set(name, decoded.buffer);
    rows.push([name, decoded.buffer.length, crc32(decoded.buffer), sha(decoded.buffer)]);
    local = start + packed;
    central += 46 + nameLength;
  }
  assert.strictEqual(local, centralStart, 'no hidden local entries or payload gaps');
  assert.strictEqual(central, end, 'complete central catalog, no hidden entries');
  verifyInventory(rows);
  return verifyMembers(members);
}
function verify(app) {
  assert(app, 'original WinRoids registered');
  assert.strictEqual(app.name, 'WinRoids 1.0 (Stephen Baxter, 1993 Shareware)', 'source edition and terms label');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.exe, ROOT + 'WINROIDS.EXE', 'exact executable host path');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\WINROIDS.EXE', 'exact executable guest path');
  assert.strictEqual(app.workingDirectory, GUEST, 'direct-copy working directory');
  assert.strictEqual(app.requiredFiles, true, 'all original companions required');
  assert.deepStrictEqual(app.files, INVENTORY.slice(1).map(([name, size]) => ({
    url: ROOT + name, vfsPath: GUEST + '\\' + name, size,
  })), 'exact full companion manifest');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
  ].sort(), 'minimal direct-copy descriptor');
  const policy = normalizeLazyFiles(app, app.files, { isWin16: true });
  assert(policy.files.every(f => !f.httpRange && !['lazy', 'background'].includes(f.loadMode)),
    'eager synchronous Win16 companions');
}
function verifyRegistration(apps, desktop) {
  verify(apps[ID]);
  assert.deepStrictEqual(Object.entries(apps).filter(([id, a]) =>
    /winroids/i.test(id + ' ' + a.name + ' ' + a.exe)).map(([id]) => id), [ID], 'single original registration');
  assert(!desktop.some(([id]) => id === ID), 'no desktop publication');
}
function run() {
  verifyRegistration(APPS, DESKTOP_APPS);
  verifyInventory(INVENTORY.map(r => [...r]));
  assert.strictEqual(crc32(Buffer.from('123456789')), 'cbf43926', 'independent standard CRC vector');
  const faults = [
    ['label', a => { a.name = 'WinRoids Freeware'; }, /terms label/],
    ['local', a => { a.localOnly = false; }, /local preparation/],
    ['EXE case', a => { a.exe = ROOT + 'winroids.exe'; }, /host path/],
    ['EXE traversal', a => { a.exe = ROOT + '../WINROIDS.EXE'; }, /host path/],
    ['guest EXE', a => { a.exeGuestPath = 'C:\\WINROIDS.EXE'; }, /guest path/],
    ['cwd', a => { a.workingDirectory = 'C:\\'; }, /working directory/],
    ['optional', a => { a.requiredFiles = false; }, /companions required/],
    ['absent manifest', a => { delete a.files; }, /companion manifest/],
    ['extra DLL', a => { a.files.push({ url: ROOT + 'MMSYSTEM.DLL' }); }, /companion manifest/],
    ['duplicate', a => { a.files.push({ ...a.files[0] }); }, /companion manifest/],
    ...INVENTORY.slice(1).flatMap(([name], i) => [
      [name + ' missing', a => { a.files.splice(i, 1); }, /companion manifest/],
      [name + ' case', a => { a.files[i].url = ROOT + name.toLowerCase(); }, /companion manifest/],
      [name + ' guest', a => { a.files[i].vfsPath = 'C:\\' + name; }, /companion manifest/],
      [name + ' size', a => { a.files[i].size++; }, /companion manifest/],
      [name + ' optional', a => { a.files[i].optional = true; }, /companion manifest/],
    ]),
    ...['args', 'startupRegistry', 'osVersion', 'skipIntro', 'bigMemory', 'threads', 'localFileManifest']
      .map(key => [key, a => { a[key] = {}; }, /minimal direct-copy/]),
  ];
  for (const [label, mutate, error] of faults) {
    const copy = JSON.parse(JSON.stringify(APPS[ID]));
    mutate(copy);
    assert.throws(() => verify(copy), error, label);
  }
  for (const column of [0, 1, 2, 3]) {
    const rows = INVENTORY.map(r => [...r]);
    rows[0][column] = column === 1 ? 1 : 'wrong';
    assert.throws(() => verifyInventory(rows), /five-file catalog/);
  }
  assert.throws(() => verifyInventory(INVENTORY.slice(1)), /five-file catalog/);
  assert.throws(() => verifyInventory([...INVENTORY, INVENTORY[0]]), /five-file catalog/);
  assert.throws(() => verifyMembers(new Map()), /five-file closure/);
  const bad = new Map(INVENTORY.map(([name, size]) => [name, Buffer.alloc(size)]));
  assert.throws(() => verifyMembers(bad), /WINROIDS.EXE CRC32/);
  bad.set('WINROIDS.EXE', Buffer.alloc(0));
  assert.throws(() => verifyMembers(bad), /WINROIDS.EXE length/);
  assert.throws(() => verifyZip(Buffer.alloc(0)), /ZIP length/);
  assert.throws(() => verifyZip(Buffer.alloc(ZIP_SIZE)), /ZIP SHA256/);
  assert.throws(() => verifyRegistration({ ...APPS, another: APPS[ID] }, DESKTOP_APPS), /single original/);
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'WinRoids', '']]), /desktop publication/);
  console.log(`PASS original WinRoids five-file spec and ${faults.length + 13} intended faults; no runtime claim`);
}
module.exports = { ID, ROOT, GUEST, ZIP_SIZE, ZIP_SHA256, INVENTORY, crc32, verifyInventory,
  verifyMembers, verifyZip, verify, verifyRegistration };
if (require.main === module) run();

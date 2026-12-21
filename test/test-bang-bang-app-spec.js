'use strict';

// Original-package identity and launch metadata; no media or run-directory reads.
const assert = require('assert');
const crypto = require('crypto');
const { inflateRawSync } = require('zlib');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const ID = 'bang_bang_original_shareware';
const ROOT = 'binaries/shareware/bang-bang-original-100/';
const GUEST = 'C:\\BANGBANG';
const ZIP_SIZE = 33307;
const ZIP_SHA256 = '3f2fad9951905735591ba85874897ef0479d961e03f654d85a14c17e657581e2';
const INVENTORY = [
  ['BANGBANG.EXE', 73216, 'f4e09f6a', 'bf72dfcb55be20a62ad359fbb2731c623cc47ca09d9d4068d215bfb1239b6e82'],
  ['BANGBANG.HLP', 16594, '1fd488be', '7c9b164e93129df8ee8eaab4a0cfab36358d4bc1f75b041da93c8f723ac61d7a'],
];
const ZIP_ORDER = INVENTORY.map(row => row[0]);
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
  assert.deepStrictEqual(rows, INVENTORY, 'exact complete original two-file catalog');
  assert.strictEqual(rows.reduce((n, row) => n + row[1], 0), 89810);
}
function verifyMembers(members) {
  assert(members instanceof Map, 'caller supplies member buffers');
  assert.deepStrictEqual([...members.keys()].sort(), INVENTORY.map(r => r[0]).sort(),
    'exact two-file closure and case');
  for (const [name, size, crc, hash] of INVENTORY) {
    const bytes = members.get(name);
    assert(Buffer.isBuffer(bytes), name + ' buffer');
    assert.strictEqual(bytes.length, size, name + ' length');
    assert.strictEqual(crc32(bytes), crc, name + ' CRC32');
    assert.strictEqual(sha(bytes), hash, name + ' SHA256');
  }
  return members;
}
// Exact original ZIP catalog, not a general extractor. Decoded output stays in RAM.
function verifyZip(bytes) {
  assert(Buffer.isBuffer(bytes), 'caller supplies whole ZIP buffer');
  assert.strictEqual(bytes.length, ZIP_SIZE, 'whole original ZIP length');
  assert.strictEqual(sha(bytes), ZIP_SHA256, 'whole original ZIP SHA256');
  const end = 33209; // Exact retained EOCD; 76-byte historical BBS comment.
  assert.strictEqual(bytes.readUInt32LE(end), 0x06054b50, 'exact EOCD');
  assert.strictEqual(bytes.readUInt32LE(end + 4), 0, 'single disk');
  assert.strictEqual(bytes.readUInt16LE(end + 8), 2, 'disk count');
  assert.strictEqual(bytes.readUInt16LE(end + 10), 2, 'complete central count');
  assert.strictEqual(bytes.readUInt16LE(end + 20), 76, 'original BBS comment length');
  assert.strictEqual(end + 22 + 76, bytes.length, 'no trailing data');
  let central = bytes.readUInt32LE(end + 16), local = 0;
  assert.strictEqual(central + bytes.readUInt32LE(end + 12), end, 'central extent');
  const centralStart = central, members = new Map(), entries = [];
  for (const expected of ZIP_ORDER) {
    const [, size, crc] = INVENTORY.find(row => row[0] === expected);
    assert(central + 46 <= end, 'bounded central header');
    assert.strictEqual(bytes.readUInt32LE(central), 0x02014b50, 'central signature');
    assert.strictEqual(bytes.readUInt16LE(central + 4), 20, 'original DOS creator version');
    const nameLength = bytes.readUInt16LE(central + 28);
    assert(central + 46 + nameLength <= end, 'bounded central name');
    const name = bytes.toString('ascii', central + 46, central + 46 + nameLength);
    assert.strictEqual(name, expected, 'safe exact root name and order');
    assert.strictEqual(nameLength, Buffer.byteLength(expected), 'ASCII name');
    assert(bytes.subarray(central + 46, central + 46 + nameLength).equals(Buffer.from(expected)), 'raw name');
    assert.strictEqual(bytes.readUInt16LE(central + 8), 2, 'deflate maximum compression, unencrypted, no descriptor');
    assert.strictEqual(bytes.readUInt16LE(central + 10), 8, 'original deflate method');
    assert.strictEqual(bytes.readUInt32LE(central + 16), parseInt(crc, 16), 'central CRC');
    assert.strictEqual(bytes.readUInt32LE(central + 24), size, 'central length');
    assert.strictEqual(bytes.readUInt16LE(central + 30), 0, 'no central extra');
    assert.strictEqual(bytes.readUInt16LE(central + 32), 0, 'no member comment');
    assert.strictEqual(bytes.readUInt16LE(central + 34), 0, 'member disk');
    assert.strictEqual(bytes.readUInt16LE(central + 36), 0, 'original internal attributes');
    assert.strictEqual(bytes.readUInt32LE(central + 38), 0x20, 'original regular DOS file attributes');
    assert.strictEqual(bytes.readUInt32LE(central + 42), local, 'contiguous unique local extent');
    const packed = bytes.readUInt32LE(central + 20);
    assert(local + 30 + nameLength + packed <= centralStart, 'bounded local payload');
    assert.strictEqual(bytes.readUInt32LE(local), 0x04034b50, 'local signature');
    // This exact historical ZIP sets reserved bit 15 only in both local headers.
    // Pin that spelling; encryption and data-descriptor bits are still clear.
    assert.strictEqual(bytes.readUInt16LE(local + 6), 0x8002, 'original local flags');
    assert.strictEqual(bytes.readUInt16LE(local + 4), 20, 'local decoder version');
    assert.strictEqual(bytes.readUInt16LE(central + 6), 20, 'central decoder version');
    assert(bytes.subarray(local + 8, local + 26).equals(bytes.subarray(central + 10, central + 28)),
      'local/central method timestamp CRC and lengths agree');
    assert.strictEqual(bytes.readUInt16LE(local + 26), nameLength, 'local name length');
    assert.strictEqual(bytes.readUInt16LE(local + 28), 0, 'no local extra');
    assert(bytes.subarray(local + 30, local + 30 + nameLength).equals(Buffer.from(expected)), 'local exact name');
    const start = local + 30 + nameLength;
    entries.push({ name, size, packed, start });
    local = start + packed;
    central += 46 + nameLength;
  }
  assert.strictEqual(local, centralStart, 'no hidden local entries or payload gaps');
  assert.strictEqual(central, end, 'complete central catalog, no hidden entries');
  // Validate the entire safe catalog before decoding any member into RAM.
  for (const { name, size, packed, start } of entries) {
    const decoded = inflateRawSync(bytes.subarray(start, start + packed), { maxOutputLength: size });
    assert(Buffer.isBuffer(decoded), name + ' decoded buffer');
    members.set(name, decoded);
  }
  return verifyMembers(members);
}
function verify(app) {
  assert(app, 'original Bang! Bang! registered');
  assert.strictEqual(app.name, 'Bang! Bang! 1.00 (David B. Lutton II, original Shareware, 1990)', 'source edition and terms label');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.exe, ROOT + 'BANGBANG.EXE', 'exact executable host path');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\BANGBANG.EXE', 'exact executable guest path');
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
    /bang.*bang/i.test(id + ' ' + a.name + ' ' + a.exe)).map(([id]) => id), [ID], 'single original registration');
  assert(!desktop.some(([id]) => id === ID), 'no desktop publication');
}
function run() {
  verifyRegistration(APPS, DESKTOP_APPS);
  verifyInventory(INVENTORY.map(r => [...r]));
  assert.strictEqual(crc32(Buffer.from('123456789')), 'cbf43926', 'independent standard CRC vector');
  const faults = [
    ['label', a => { a.name = 'Bang! Bang! Freeware'; }, /terms label/],
    ['registered edition', a => { a.name = 'Bang! Bang! 1.00 Registered'; }, /terms label/],
    ['wrong version', a => { a.name = a.name.replace('1.00', '2.0'); }, /terms label/],
    ['local', a => { a.localOnly = false; }, /local preparation/],
    ['EXE case', a => { a.exe = ROOT + 'bangbang.exe'; }, /host path/],
    ['EXE traversal', a => { a.exe = ROOT + '../BANGBANG.EXE'; }, /host path/],
    ['guest EXE', a => { a.exeGuestPath = 'C:\\BANGBANG.EXE'; }, /guest path/],
    ['cwd', a => { a.workingDirectory = 'C:\\'; }, /working directory/],
    ['optional', a => { a.requiredFiles = false; }, /companions required/],
    ['absent manifest', a => { delete a.files; }, /companion manifest/],
    ['extra DLL', a => { a.files.push({ url: ROOT + 'MMSYSTEM.DLL' }); }, /companion manifest/],
    ...['FILE_ID.DIZ', 'README.TXT', 'LICENSE.TXT'].map(name =>
      [name + ' invented', a => { a.files.push({ url: ROOT + name }); }, /companion manifest/]),
    ['duplicate', a => { a.files.push({ ...a.files[0] }); }, /companion manifest/],
    ...INVENTORY.slice(1).flatMap(([name], i) => [
      [name + ' missing', a => { a.files.splice(i, 1); }, /companion manifest/],
      [name + ' case', a => { a.files[i].url = ROOT + name.toLowerCase(); }, /companion manifest/],
      [name + ' guest', a => { a.files[i].vfsPath = 'C:\\' + name; }, /companion manifest/],
      [name + ' size', a => { a.files[i].size++; }, /companion manifest/],
      [name + ' optional', a => { a.files[i].optional = true; }, /companion manifest/],
    ]),
    ...['args', 'startupRegistry', 'osVersion', 'skipIntro', 'bigMemory', 'threads', 'localFileManifest', 'config', 'saveFile']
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
    assert.throws(() => verifyInventory(rows), /two-file catalog/);
  }
  assert.throws(() => verifyInventory(INVENTORY.slice(1)), /two-file catalog/);
  assert.throws(() => verifyInventory([...INVENTORY, INVENTORY[0]]), /two-file catalog/);
  assert.throws(() => verifyMembers(new Map()), /two-file closure/);
  const bad = new Map(INVENTORY.map(([name, size]) => [name, Buffer.alloc(size)]));
  assert.throws(() => verifyMembers(bad), /BANGBANG.EXE CRC32/);
  bad.set('BANGBANG.EXE', Buffer.alloc(0));
  assert.throws(() => verifyMembers(bad), /BANGBANG.EXE length/);
  assert.throws(() => verifyZip(Buffer.alloc(0)), /ZIP length/);
  assert.throws(() => verifyZip(Buffer.alloc(ZIP_SIZE)), /ZIP SHA256/);
  assert.throws(() => verifyRegistration({ ...APPS, another: APPS[ID] }, DESKTOP_APPS), /single original/);
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'Bang! Bang!', '']]), /desktop publication/);
  console.log(`PASS original Bang! Bang! two-file spec and ${faults.length + 13} intended faults; no runtime claim`);
}
module.exports = { ID, ROOT, GUEST, ZIP_SIZE, ZIP_SHA256, INVENTORY, ZIP_ORDER, crc32, verifyInventory,
  verifyMembers, verifyZip, verify, verifyRegistration };
if (require.main === module) run();

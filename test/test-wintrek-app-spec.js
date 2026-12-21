'use strict';

// Original-package identity and launch metadata; no media or run-directory reads.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const ID = 'wintrek_original_shareware';
const ROOT = 'binaries/shareware/wintrek-original-100/';
const GUEST = 'C:\\WINTREK';
const ZIP_SIZE = 594727;
const ZIP_SHA256 = '901aeb1822d0000171207ee1e8b7540d3952dd344141907f3cb4bcf32631171b';
const INVENTORY = [
  ['WINTREK.EXE', 144144, 'bd9d64ff', 'f937c721c431c2ac333381424d195e127a1205eb4211bd22899b4f9101d17616'],
  ['WINTREK1.DLL', 242112, '9c2b8677', '6c2647235b6bd2c163b9b0183f49e1e2c2d35624564e9c6c3967c7cfb77d931b'],
  ['WINTREK2.DLL', 519136, '681c2bc4', '5d308d7fc48bc7cd9e61da2888b5a5befad7e7c246172a48067e7f64a4edd382'],
  ['WINTREK.HLP', 7109, '6472c355', '393bee56b8c9c7bb39f85c427a1c01ed65ff283aa16cd012fe39b4d230d67ff0'],
  ['README.WRI', 4224, '017d9472', 'c138f8946657cea0a4830ac8df4c0950da91d864860dee7546ad63fbd16fe084'],
];
const ZIP_ORDER = ['WINTREK1.DLL', 'WINTREK2.DLL', 'WINTREK.EXE', 'WINTREK.HLP', 'README.WRI'];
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
  assert.strictEqual(rows.reduce((n, row) => n + row[1], 0), 916725);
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
// Exact original ZIP catalog, not a general extractor. Decoded output stays in RAM.
function verifyZip(bytes, decode) {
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
  const centralStart = central, members = new Map(), entries = [];
  for (const expected of ZIP_ORDER) {
    const [, size, crc] = INVENTORY.find(row => row[0] === expected);
    assert(central + 46 <= end, 'bounded central header');
    assert.strictEqual(bytes.readUInt32LE(central), 0x02014b50, 'central signature');
    const nameLength = bytes.readUInt16LE(central + 28);
    assert(central + 46 + nameLength <= end, 'bounded central name');
    const name = bytes.toString('ascii', central + 46, central + 46 + nameLength);
    assert.strictEqual(name, expected, 'safe exact root name and order');
    assert.strictEqual(nameLength, Buffer.byteLength(expected), 'ASCII name');
    assert(bytes.subarray(central + 46, central + 46 + nameLength).equals(Buffer.from(expected)), 'raw name');
    assert.strictEqual(bytes.readUInt16LE(central + 8), 0, 'unencrypted, no descriptor');
    assert.strictEqual(bytes.readUInt16LE(central + 10), 6, 'original imploded member');
    assert.strictEqual(bytes.readUInt32LE(central + 16), parseInt(crc, 16), 'central CRC');
    assert.strictEqual(bytes.readUInt32LE(central + 24), size, 'central length');
    assert.strictEqual(bytes.readUInt16LE(central + 30), 0, 'no central extra');
    assert.strictEqual(bytes.readUInt16LE(central + 32), 0, 'no member comment');
    assert.strictEqual(bytes.readUInt16LE(central + 34), 0, 'member disk');
    assert.strictEqual(bytes.readUInt32LE(central + 38), 0x20, 'original regular DOS file attributes');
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
    entries.push({ name, size, packed, start });
    local = start + packed;
    central += 46 + nameLength;
  }
  assert.strictEqual(local, centralStart, 'no hidden local entries or payload gaps');
  assert.strictEqual(central, end, 'complete central catalog, no hidden entries');
  // Method 6 (PKZIP implode) is deliberately supplied by the operator's decoder.
  // Validate the ENTIRE safe catalog before invoking it; no test reads media.
  assert.strictEqual(typeof decode, 'function', 'caller supplies bounded implode decoder');
  for (const { name, size, packed, start } of entries) {
    const decoded = decode(name, bytes.subarray(start, start + packed), size);
    assert(Buffer.isBuffer(decoded), name + ' decoded buffer');
    members.set(name, decoded);
  }
  return verifyMembers(members);
}
function verify(app) {
  assert(app, 'original WinTrek registered');
  assert.strictEqual(app.name, 'WinTrek 1.00 (Joseph Jaworski, original Shareware)', 'source edition and terms label');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.exe, ROOT + 'WINTREK.EXE', 'exact executable host path');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\WINTREK.EXE', 'exact executable guest path');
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
    /wintrek/i.test(id + ' ' + a.name + ' ' + a.exe)).map(([id]) => id), [ID], 'single original registration');
  assert(!desktop.some(([id]) => id === ID), 'no desktop publication');
}
function run() {
  verifyRegistration(APPS, DESKTOP_APPS);
  verifyInventory(INVENTORY.map(r => [...r]));
  assert.strictEqual(crc32(Buffer.from('123456789')), 'cbf43926', 'independent standard CRC vector');
  const faults = [
    ['label', a => { a.name = 'WinTrek Freeware'; }, /terms label/],
    ['local', a => { a.localOnly = false; }, /local preparation/],
    ['EXE case', a => { a.exe = ROOT + 'winroids.exe'; }, /host path/],
    ['EXE traversal', a => { a.exe = ROOT + '../WINTREK.EXE'; }, /host path/],
    ['guest EXE', a => { a.exeGuestPath = 'C:\\WINTREK.EXE'; }, /guest path/],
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
  assert.throws(() => verifyMembers(bad), /WINTREK.EXE CRC32/);
  bad.set('WINTREK.EXE', Buffer.alloc(0));
  assert.throws(() => verifyMembers(bad), /WINTREK.EXE length/);
  assert.throws(() => verifyZip(Buffer.alloc(0)), /ZIP length/);
  assert.throws(() => verifyZip(Buffer.alloc(ZIP_SIZE)), /ZIP SHA256/);
  assert.throws(() => verifyRegistration({ ...APPS, another: APPS[ID] }, DESKTOP_APPS), /single original/);
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'WinTrek', '']]), /desktop publication/);
  console.log(`PASS original WinTrek five-file spec and ${faults.length + 13} intended faults; no runtime claim`);
}
module.exports = { ID, ROOT, GUEST, ZIP_SIZE, ZIP_SHA256, INVENTORY, ZIP_ORDER, crc32, verifyInventory,
  verifyMembers, verifyZip, verify, verifyRegistration };
if (require.main === module) run();

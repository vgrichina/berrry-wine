'use strict';

// Original-package identity and launch metadata; no media or run-directory reads.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const ID = 'castle_winds_part1_original_shareware';
const ROOT = 'binaries/shareware/castle-winds-part1-original-11/';
const GUEST = 'C:\\CASTLE';
const ZIP_SIZE = 408184;
const ZIP_SHA256 = '74fde2631790b9bbec593f09f399385469a7bbee820c69235c2de10fe2c00dba';
const INVENTORY = [
  [
    "CASTLE1.EXE",
    838288,
    "ae0e3f72",
    "cfc4470f271a5ce61384c9faa8aeffe5d1e56259c39355fe67b97a5efb496cf2"
  ],
  [
    "CASTLE1.HLP",
    101235,
    "68f39504",
    "61ee5932828d691043b65378ba0ac7d5f28ab3a2f34409bd81990543d98ccd42"
  ],
  [
    "COMMDLG.DLL",
    89248,
    "32fed56e",
    "853574d46a8e0103028354883cc597e762bafd034b60c15aedc8cdc097629ec8"
  ],
  [
    "INSTALL.TXT",
    693,
    "a7d25dbd",
    "577c3cfacab88fc75ddaf17bd8bacb497dc467e15cdfc52f077b477762a0a048"
  ],
  [
    "ORDER.TXT",
    2069,
    "7adf90eb",
    "02439181ed7c5274d1d979158bada14b9b9fea3297891ceb51026aca2a02187c"
  ],
  [
    "VENDOR.TXT",
    2189,
    "7763596c",
    "d2deea0da68f549e9d79279d54605ca0e555a2d6d6fd6eaa78430374b4f50607"
  ],
  [
    "SYSOP.TXT",
    1200,
    "af39e255",
    "3f1b5a239a39bc11a4eb66e09d25e2d4a0f4a3983097ba620623bfdd7ae42538"
  ],
  [
    "FOREIGN.DOC",
    3043,
    "32d1bb44",
    "a5d78b67c74b1ff27734c533045747df17cb78135b5007f475564675a68d434f"
  ],
  [
    "CHANGES.TXT",
    4808,
    "8687f9cd",
    "b8ed9c0d4484861319c23eefa1979ef4fa2a60f437e85fd8d1865de12763b392"
  ],
  [
    "CASTLE.INI",
    268,
    "c4f9cb5c",
    "18e163f7b72135cf74fa04cc8ff1d5232c39bb18d0ee2958e01ac30ebac11890"
  ]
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
  assert.deepStrictEqual(rows, INVENTORY, 'exact complete original ten-file catalog');
  assert.strictEqual(rows.reduce((n, row) => n + row[1], 0), 1043041);
}
function verifyMembers(members) {
  assert(members instanceof Map, 'caller supplies member buffers');
  assert.deepStrictEqual([...members.keys()].sort(), INVENTORY.map(r => r[0]).sort(),
    'exact ten-file closure and case');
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
  assert.strictEqual(bytes.readUInt16LE(end + 8), 10, 'disk count');
  assert.strictEqual(bytes.readUInt16LE(end + 10), 10, 'complete central count');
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
    assert.strictEqual(bytes.readUInt16LE(central + 10), expected === 'CASTLE.INI' ? 1 : 6, 'original implode/shrink method');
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
  // Methods 6/1 (PKZIP implode/shrink) are supplied by the operator's decoder.
  // Validate the ENTIRE safe catalog before invoking it; no test reads media.
  assert.strictEqual(typeof decode, 'function', 'caller supplies bounded implode/shrink decoder');
  for (const { name, size, packed, start } of entries) {
    const decoded = decode(name, bytes.subarray(start, start + packed), size);
    assert(Buffer.isBuffer(decoded), name + ' decoded buffer');
    members.set(name, decoded);
  }
  return verifyMembers(members);
}
function verify(app) {
  assert(app, 'original Castle of the Winds Part I registered');
  assert.strictEqual(app.name, 'Castle of the Winds Part I 1.1 (original Shareware)', 'source edition and terms label');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.exe, ROOT + 'CASTLE1.EXE', 'exact executable host path');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\CASTLE1.EXE', 'exact executable guest path');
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
    /castle.*winds|castle1/i.test(id + ' ' + a.name + ' ' + a.exe)).map(([id]) => id), [ID], 'single original registration');
  assert(!desktop.some(([id]) => id === ID), 'no desktop publication');
}
function run() {
  verifyRegistration(APPS, DESKTOP_APPS);
  verifyInventory(INVENTORY.map(r => [...r]));
  assert.strictEqual(crc32(Buffer.from('123456789')), 'cbf43926', 'independent standard CRC vector');
  const faults = [
    ['label', a => { a.name = 'Castle of the Winds Part I Freeware'; }, /terms label/],
    ['local', a => { a.localOnly = false; }, /local preparation/],
    ['EXE case', a => { a.exe = ROOT + 'castle1.exe'; }, /host path/],
    ['EXE traversal', a => { a.exe = ROOT + '../CASTLE1.EXE'; }, /host path/],
    ['guest EXE', a => { a.exeGuestPath = 'C:\\CASTLE1.EXE'; }, /guest path/],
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
    assert.throws(() => verifyInventory(rows), /ten-file catalog/);
  }
  assert.throws(() => verifyInventory(INVENTORY.slice(1)), /ten-file catalog/);
  assert.throws(() => verifyInventory([...INVENTORY, INVENTORY[0]]), /ten-file catalog/);
  assert.throws(() => verifyMembers(new Map()), /ten-file closure/);
  const bad = new Map(INVENTORY.map(([name, size]) => [name, Buffer.alloc(size)]));
  assert.throws(() => verifyMembers(bad), /CASTLE1.EXE CRC32/);
  bad.set('CASTLE1.EXE', Buffer.alloc(0));
  assert.throws(() => verifyMembers(bad), /CASTLE1.EXE length/);
  assert.throws(() => verifyZip(Buffer.alloc(0)), /ZIP length/);
  assert.throws(() => verifyZip(Buffer.alloc(ZIP_SIZE)), /ZIP SHA256/);
  assert.throws(() => verifyRegistration({ ...APPS, another: APPS[ID] }, DESKTOP_APPS), /single original/);
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'Castle of the Winds Part I', '']]), /desktop publication/);
  console.log(`PASS original Castle of the Winds Part I ten-file spec and ${faults.length + 13} intended faults; no runtime claim`);
}
module.exports = { ID, ROOT, GUEST, ZIP_SIZE, ZIP_SHA256, INVENTORY, ZIP_ORDER, crc32, verifyInventory,
  verifyMembers, verifyZip, verify, verifyRegistration };
if (require.main === module) run();

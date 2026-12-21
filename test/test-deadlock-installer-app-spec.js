'use strict';

// Independent original installer inventory; caller-supplied bytes only.
// This test has no media, filesystem, network or retained-run dependencies.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const ID = 'deadlock_demo_120_installer';
const ROOT = 'binaries/candidates/deadlock-demo-120-installer/';
const GUEST = 'C:\\DLSETUP';
const SFX_SIZE = 7305599;
const SFX_SHA256 = 'fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4';
const OFFSET = 1636;
// Archive order: exact name, decoded length, SHA256, LZH method, packed length,
// LHA CRC16 (not ZIP CRC32), original DOS timestamp.
const INVENTORY = [
  ["_SETUP32.LIB",186364,"6d27975b6db68eb9b6d20712743bbd381c66ec48a3f3d72268c27cc78f9a91c4","-lh5-",185048,18819,552366214],
  ["_INST32I.EX_",306666,"8f20ff25f8fc4c529ba0ec16577a95c65de321551e08725ba33d0e486b3e8006","-lh5-",306393,62488,540420361],
  ["_ISDEL.EXE",8192,"b526045cdf964674851fe70b54c1b486a78647be1aecb66bccc61d0a56eba183","-lh5-",3793,25634,522689236],
  ["_SETUP.DLL",10752,"3c0ef26df26da559b609299ac5692e1b258d08e3029023d255d651fd74cd5d23","-lh5-",3001,17107,523895869],
  ["_SETUP.LIB",147529,"aee975c0c4cabd91f035978535217669313640ae1e51ad57b796622c9ba9f545","-lh5-",146252,9021,552508257],
  ["_INST16.EX_",276270,"ec2022e46bd05daa45c1282d7296c5b2760b5bdc11686bb44d0cdbb0a7f8c702","-lh5-",275861,56115,540568169],
  ["DEADLOCK.Z",6380803,"7d78e99596f0a3807b8966486df676e63d36613b071f69cb3318ddf4873e8300","-lh5-",6331495,1427,554656549],
  ["DISK1.ID",10,"38d53d489a465fb4f7ac2866933e2bfc25a66da08caaf89badb5801ed21dd6cd","-lh0-",10,56644,554656553],
  ["README.TXT",10432,"abe13b71c53061ab39d581b25e5e2cdf53f9fd26ffce99a0392cb57466dd1b9a","-lh5-",4431,28947,554656083],
  ["SETUP.EXE",47616,"321f5230b44b427cf691254f16e8b96c9828c39b016d94ee8084b8bdadb8c723","-lh5-",24432,12100,540419952],
  ["SETUP.INI",59,"19116df03afd7ca8df92a17256a8c1d07dab2b36717eacba04a6709d40bdcf5e","-lh0-",59,45791,552173353],
  ["SETUP.INS",74025,"8cb79cb046bf4e1481d397955a0e2171ca552b79f0cd9b5572dbd67abb9cd10d","-lh5-",21660,48232,554656486],
  ["SETUP.PKG",2508,"7a53afba4f5d09fe4d275e9ea25737a3ef9a664775933ba13f565b8959978386","-lh5-",1086,22452,554656550],
];
const companions = INVENTORY.filter(r => r[0] !== 'SETUP.EXE')
  .slice().sort((a, b) => a[0] < b[0] ? -1 : 1);
function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xa001 : 0);
  }
  return crc;
}
function verifyInventory(rows) {
  assert.deepStrictEqual(rows, INVENTORY, 'complete original 13-file LZH catalog pins');
  assert.strictEqual(rows.reduce((n, r) => n + r[1], 0), 7451226, 'complete decoded byte total');
}
function parseCatalog(bytes, offset = OFFSET) {
  assert(Buffer.isBuffer(bytes), 'LZH input buffer');
  const entries = [], seen = new Set();
  let p = offset;
  while (p < bytes.length && bytes[p] !== 0) {
    const n = bytes[p], end = p + n + 2;
    assert(n >= 24 && end <= bytes.length, 'bounded LZH header');
    assert.strictEqual(bytes[p + 20], 0, 'original LZH header level zero');
    assert.strictEqual(bytes[p + 19], 0x20, 'original DOS regular file attribute');
    let sum = 0;
    for (let i = p + 2; i < end; i++) sum = (sum + bytes[i]) & 255;
    assert.strictEqual(sum, bytes[p + 1], 'LZH header checksum');
    const k = bytes[p + 21];
    assert.strictEqual(n, k + 24 - 2, 'complete level-zero header without extensions');
    const raw = bytes.subarray(p + 22, p + 22 + k);
    const name = raw.toString('ascii');
    assert(raw.equals(Buffer.from(name, 'ascii')) && /^[A-Z0-9_]+\.[A-Z0-9_]+$/.test(name),
      'safe exact-case root regular name');
    assert(!seen.has(name.toUpperCase()), 'unique casefold member');
    seen.add(name.toUpperCase());
    const method = bytes.subarray(p + 2, p + 7).toString('ascii');
    assert(['-lh0-', '-lh5-'].includes(method), 'supported original LZH methods');
    const packed = bytes.readUInt32LE(p + 7), size = bytes.readUInt32LE(p + 11);
    assert(size > 0 && size <= 6380803 && end + packed <= bytes.length, 'bounded LZH payload');
    if (method === '-lh0-') assert.strictEqual(packed, size, 'stored LZH size equality');
    entries.push({ name, size, packed, method, crc: bytes.readUInt16LE(p + 22 + k),
      stamp: bytes.readUInt32LE(p + 15), start: end });
    assert(entries.length <= 13, 'bounded 13-member catalog');
    p = end + packed;
  }
  assert.strictEqual(p, bytes.length - 1, 'complete catalog with no trailing data');
  assert.strictEqual(bytes[p], 0, 'single LZH terminator');
  return entries;
}
function verifyMembers(members) {
  assert(members instanceof Map, 'decoded member map');
  assert.deepStrictEqual([...members.keys()].sort(), INVENTORY.map(r => r[0]).sort(),
    'complete exact-case 13-file decoded closure');
  for (const [name, size, hash, , , crc] of INVENTORY) {
    const bytes = members.get(name);
    assert(Buffer.isBuffer(bytes), name + ' decoded buffer');
    assert.strictEqual(bytes.length, size, name + ' decoded length');
    assert.strictEqual(crc16(bytes), crc, name + ' LHA CRC16');
    assert.strictEqual(sha(bytes), hash, name + ' decoded SHA256');
  }
  return members;
}
function verifySfx(bytes, decode) {
  assert.strictEqual(bytes.length, SFX_SIZE, 'whole SFX length');
  assert.strictEqual(sha(bytes), SFX_SHA256, 'whole SFX SHA256');
  const entries = parseCatalog(bytes);
  verifyInventory(entries.map(e => [
    e.name, e.size, INVENTORY.find(r => r[0] === e.name)?.[2],
    e.method, e.packed, e.crc, e.stamp,
  ]));
  assert.strictEqual(typeof decode, 'function', 'established bounded decoder required');
  // Full safe pinned catalog is validated before invoking the decoder.
  return verifyMembers(new Map(entries.map(e => [e.name, decode(e)])));
}
function verify(app) {
  assert(app, 'original demo installer registered');
  assert.strictEqual(app.name,
    'Deadlock: Planetary Conquest (downloadable demo 1.20 installer/setup)', 'demo installer label');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.exe, ROOT + 'SETUP.EXE', 'real SETUP host path');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\SETUP.EXE', 'exact installer guest path');
  assert.strictEqual(app.workingDirectory, GUEST, 'documented installer working directory');
  assert.strictEqual(app.requiredFiles, true, 'all installer companions required');
  assert.deepStrictEqual(app.files, companions.map(([name, size]) => ({
    url: ROOT + name, vfsPath: GUEST + '\\' + name, size,
  })), 'exact full 12-companion required manifest');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
  ].sort(), 'minimal installer descriptor');
  const policy = normalizeLazyFiles(app, app.files, { isWin16: true });
  assert(policy.files.every(f => !f.httpRange && !['lazy', 'background'].includes(f.loadMode)),
    'eager Win16 installer companions');
}
function verifyRegistration(apps, desktop) {
  verify(apps[ID]);
  assert.deepStrictEqual(Object.entries(apps).filter(([id, a]) =>
    /deadlock/i.test(id + ' ' + a.name + ' ' + a.exe)).map(([id]) => id), [ID],
    'single installer registration without direct game payload');
  assert(!desktop.some(([id]) => id === ID), 'no desktop publication');
}
function run() {
  verifyRegistration(APPS, DESKTOP_APPS);
  verifyInventory(INVENTORY.map(r => [...r]));
  assert.strictEqual(crc16(Buffer.from('123456789')), 0xbb3d, 'standard ARC/LHA CRC16 vector');
  const faults = [
    ['game label', a => { a.name = 'Deadlock 1.20'; }, /installer label/],
    ['public', a => { a.localOnly = false; }, /local preparation/],
    ['SFX launch', a => { a.exe = ROOT + 'dlddemo.exe'; }, /SETUP host/],
    ['game launch', a => { a.exe = ROOT + 'DEADLOCK.EXE'; }, /SETUP host/],
    ['host case', a => { a.exe = ROOT + 'setup.exe'; }, /SETUP host/],
    ['guest case', a => { a.exeGuestPath = GUEST + '\\setup.exe'; }, /guest path/],
    ['guest root', a => { a.exeGuestPath = 'C:\\SETUP.EXE'; }, /guest path/],
    ['cwd', a => { a.workingDirectory = 'C:\\'; }, /working directory/],
    ['optional', a => { a.requiredFiles = false; }, /companions required/],
    ['no manifest', a => { delete a.files; }, /required manifest/],
    ['extra payload', a => { a.files.push({ url: ROOT + 'DEADLOCK.EXE' }); }, /required manifest/],
    ['duplicate', a => { a.files.push({ ...a.files[0] }); }, /required manifest/],
    ['reorder', a => { a.files.reverse(); }, /required manifest/],
    ...companions.flatMap(([name], i) => [
      [name + ' omitted', a => { a.files.splice(i, 1); }, /required manifest/],
      [name + ' case', a => { a.files[i].url = ROOT + name.toLowerCase(); }, /required manifest/],
      [name + ' guest', a => { a.files[i].vfsPath = 'C:\\' + name; }, /required manifest/],
      [name + ' length', a => { a.files[i].size++; }, /required manifest/],
      [name + ' optional', a => { a.files[i].optional = true; }, /required manifest/],
    ]),
    ...['args', 'osVersion', 'dlls', 'startupRegistry', 'config', 'saveFile',
      'bigMemory', 'threads', 'localFileManifest', 'launchPrefs']
      .map(key => [key, a => { a[key] = {}; }, /minimal installer descriptor/]),
  ];
  for (const [label, mutate, error] of faults) {
    const copy = JSON.parse(JSON.stringify(APPS[ID]));
    mutate(copy);
    assert.throws(() => verify(copy), error, label);
  }
  let byteFaults = 0;
  function refuses(fn, error) { assert.throws(fn, error); byteFaults++; }
  for (let col = 0; col < 7; col++) {
    const rows = INVENTORY.map(r => [...r]);
    rows[0][col] = col === 1 ? 1 : 'changed';
    refuses(() => verifyInventory(rows), /catalog pins/);
  }
  refuses(() => verifyInventory(INVENTORY.slice(1)), /catalog pins/);
  refuses(() => verifyMembers(new Map()), /decoded closure/);
  const wrong = new Map(INVENTORY.map(([name, size]) => [name, Buffer.alloc(size)]));
  refuses(() => verifyMembers(wrong), /LHA CRC16/);
  wrong.set(INVENTORY[0][0], Buffer.alloc(0));
  refuses(() => verifyMembers(wrong), /decoded length/);
  refuses(() => verifySfx(Buffer.alloc(0)), /SFX length/);
  refuses(() => verifySfx(Buffer.alloc(SFX_SIZE)), /SFX SHA256/);
  // Authored level-zero stored fixture tests parser fault paths without original media.
  function fixture(name = 'A.TXT') {
    const raw = Buffer.from(name), n = raw.length + 22;
    const b = Buffer.alloc(n + 2 + 1 + 1);
    b[0] = n; b.write('-lh0-', 2); b.writeUInt32LE(1, 7); b.writeUInt32LE(1, 11);
    b[19] = 0x20; b[21] = raw.length; raw.copy(b, 22);
    checksum(b); return b;
  }
  function checksum(b) {
    b[1] = 0;
    for (let i = 2; i < b[0] + 2; i++) b[1] = (b[1] + b[i]) & 255;
  }
  assert.strictEqual(parseCatalog(fixture(), 0)[0].name, 'A.TXT');
  for (const [change, error] of [
    [b => { b[20] = 1; }, /level zero/],
    [b => { b[19] = 0x10; }, /regular file/],
    [b => { b[21]--; }, /without extensions/],
    [b => { b.write('-lh9-', 2); }, /methods/],
    [b => { b.writeUInt32LE(99, 7); }, /bounded LZH payload/],
    [b => { b.writeUInt32LE(2, 11); }, /stored LZH size/],
  ]) {
    const b = fixture(); change(b); checksum(b);
    refuses(() => parseCatalog(b, 0), error);
  }
  const badSum = fixture(); badSum[1] ^= 1;
  refuses(() => parseCatalog(badSum, 0), /header checksum/);
  refuses(() => parseCatalog(fixture('../X'), 0), /safe exact-case/);
  refuses(() => parseCatalog(fixture('a.txt'), 0), /safe exact-case/);
  refuses(() => parseCatalog(Buffer.concat([fixture(), Buffer.from([1])]), 0), /trailing data/);
  const first = fixture().subarray(0, -1);
  refuses(() => parseCatalog(Buffer.concat([first, fixture()]), 0), /casefold/);
  refuses(() => verifyRegistration({ ...APPS, direct: APPS[ID] }, DESKTOP_APPS), /single installer/);
  refuses(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'Deadlock', '']]), /desktop publication/);
  console.log('PASS Deadlock installer-only 13-file spec and ' + (faults.length + byteFaults) +
    ' intended faults; runtime unrun');
}
module.exports = { ID, ROOT, GUEST, SFX_SIZE, SFX_SHA256, OFFSET, INVENTORY,
  crc16, parseCatalog, verifyInventory, verifyMembers, verifySfx, verify, verifyRegistration };
if (require.main === module) run();

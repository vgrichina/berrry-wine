#!/usr/bin/env node
'use strict';
// HKLM\SOFTWARE\Microsoft\DirectX is a seeded machine fact (lib/storage.js):
// DirectX 9.0c, exactly as Wine's wine.inf writes it. An app's startupRegistry
// overrides a value; `directx: 'absent'` (CLI --directx=absent) removes the key,
// which is what Shadow Man's genuine DSETUP qualification (58e90870a) runs on.
const assert = require('assert');
const storage = require('../lib/storage');
const { APPS } = require('../lib/apps');
const { g2w } = require('../lib/mem-utils');
const memory = new ArrayBuffer(0x30000), bytes = new Uint8Array(memory), dv = new DataView(memory);
const base = 0x400000, wa = p => g2w(p, base);
const api = storage.createStorageImports({getMemory: () => memory, exports: {get_image_base: () => base}});
const key = base + 0x1000, name = base + 0x1100, type = base + 0x1200;
const data = base + 0x1300, size = base + 0x1400;
const put = (p, s, wide = 0) => bytes.set(Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), wa(p));
const u32 = p => dv.getUint32(wa(p), true);
const set32 = (p, n) => dv.setUint32(wa(p), n, true);
const open = () => api.reg_open_key(0x80000002, wa(key), 0);
const query = (h, valueName, wide = 0) => {
  put(name, valueName, wide); set32(size, 64);
  bytes.fill(0xa5, wa(data), wa(data) + 64);
  const rc = api.reg_query_value(h, wa(name), type, data, size, wide);
  return { rc, type: u32(type), bytes: Buffer.from(bytes.subarray(wa(data), wa(data) + u32(size))) };
};
put(key, 'Software\\Microsoft\\Directx');

// 1. Fresh machine: DirectX 9.0c, A and W, case-insensitive names.
storage.clearStore();
let h = open();
assert(h, 'fresh state has the DirectX key');
for (const wide of [0, 1]) {
  const expected = Buffer.from('4.09.00.0904\0', wide ? 'utf16le' : 'latin1');
  const v = query(h, 'vErSiOn', wide);
  assert.strictEqual(v.rc, 0); assert.strictEqual(v.type, 1);
  assert.deepStrictEqual(v.bytes, expected);
  // ERROR_MORE_DATA with the size and an untouched buffer.
  bytes.fill(0xa5, wa(data), wa(data) + 64); set32(size, expected.length - 1);
  assert.strictEqual(api.reg_query_value(h, wa(name), type, data, size, wide), 234);
  assert.strictEqual(u32(size), expected.length);
  assert(bytes.subarray(wa(data), wa(data) + 64).every(b => b === 0xa5));
}
{
  const v = query(h, 'InstalledVersion');
  assert.strictEqual(v.rc, 0); assert.strictEqual(v.type, 3);
  assert.deepStrictEqual([...v.bytes], [0, 0, 0, 9, 0, 0, 0, 0], 'two big-endian DWORDs {9, 0}');
}

// 2. Per-app override wins (an app's startupRegistry is applied with setRegValue).
storage.setRegValue('HKLM\\Software\\Microsoft\\DirectX', 'Version', 1, '4.08.01.0881');
h = open();
assert.deepStrictEqual(query(h, 'Version').bytes, Buffer.from('4.08.01.0881\0', 'latin1'));
assert.deepStrictEqual([...query(h, 'InstalledVersion').bytes], [0, 0, 0, 9, 0, 0, 0, 0],
  'values the override does not name stay');

// 3. Installer/save-bundle values survive import and are not re-seeded over.
const snapshot = storage.exportStore();
storage.clearStore();
assert.deepStrictEqual(query(open(), 'Version').bytes, Buffer.from('4.09.00.0904\0', 'latin1'),
  'clearStore re-seeds the machine fact');
storage.importStore(snapshot);
assert.deepStrictEqual(query(open(), 'Version').bytes, Buffer.from('4.08.01.0881\0', 'latin1'),
  'imported installer metadata retained verbatim');

// 4. Opt-out: the key and any subkey are gone, so a reader sees ordinary
// absence (DSETUP's DirectXSetupGetVersion path), and a later startupRegistry
// entry can still supply values on top.
storage.setRegValue('HKLM\\SOFTWARE\\Microsoft\\DirectX\\Sub', 'x', 1, 'y');
assert(storage.applyDirectXPolicy('absent') >= 2);
assert.strictEqual(open(), 0, 'absent: RegOpenKey fails');
put(key, 'Software\\Microsoft\\DirectX\\Sub');
assert.strictEqual(open(), 0, 'absent: subkeys removed too');
put(key, 'Software\\Microsoft\\Directx');
assert.strictEqual(storage.applyDirectXPolicy(undefined), 0, 'default policy changes nothing');
assert.strictEqual(storage.applyDirectXPolicy('default'), 0);
assert.throws(() => storage.applyDirectXPolicy('7'), /unknown directx policy/);
assert.strictEqual(open(), 0);
storage.clearStore();
assert(open(), 'reset restores the default after an opt-out');

// 5. Registry entries use only known policies; pirates_2004 no longer needs
// its own Version entry (it equals the default).
for (const [id, app] of Object.entries(APPS)) {
  if (app && app.directx !== undefined) assert(['absent', 'default'].includes(app.directx), id);
}
const pirates = (APPS.pirates_2004.startupRegistry || [])
  .filter(e => /microsoft\\directx$/i.test(e.keyPath));
assert.strictEqual(pirates.length, 0, 'pirates_2004 relies on the default key');
console.log('PASS DirectX registry default 9.0c, A/W sizes, override, import/reset, opt-out');

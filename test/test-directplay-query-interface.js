#!/usr/bin/env node
'use strict';

const { createHostImports } = require('../lib/host-imports');
const { compileSrcWasm } = require('./compile-src');
const apis = require('../src/api_table.json');
const apiId = name => {
  const api = apis.find(api => api.name === name);
  if (!api) throw new Error(`Missing API ${name}`);
  return api.id;
};

const extraWat = String.raw`
  (func (export "test_create_directplay3") (result i32)
    (call $dx_create_com_obj (i32.const 26) (global.get $DX_VTBL_DPLAY3)))

  (func (export "test_create_directplay_lobby2") (result i32)
    (call $dx_create_com_obj (i32.const 27) (global.get $DX_VTBL_DPLAYLOBBY2)))

  (func (export "test_dx_refcount") (param $obj i32) (result i32)
    (load.field DxObject refcount (call $dx_from_this (local.get $obj))))

  (func (export "test_dx_live_count") (result i32)
    (local $i i32) (local $count i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $DX_MAX)))
      (if (i32.load (i32.add (global.get $DX_OBJECTS)
            (i32.mul (local.get $i) (i32.const 32))))
        (then (local.set $count (i32.add (local.get $count) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $count))

  (func (export "test_cocreate")
      (param $clsid i32) (param $outer i32) (param $iid i32) (param $out i32)
      (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $handle_CoCreateInstance
      (local.get $clsid) (local.get $outer) (i32.const 1)
      (local.get $iid) (local.get $out) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))

  (func (export "test_call_directplay3_qi")
      (param $obj i32) (param $iid i32) (param $out i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $handle_IDirectPlay3_QueryInterface
      (local.get $obj) (local.get $iid) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))

  (func (export "test_call_lobby2_qi")
      (param $obj i32) (param $iid i32) (param $out i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $handle_IDirectPlayLobby2_QueryInterface
      (local.get $obj) (local.get $iid) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))

  (func (export "test_call_directplay3_release") (param $obj i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $handle_IDirectPlay3_Release
      (local.get $obj) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))

  (func (export "test_call_dplay4w_release") (param $obj i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $dispatch_api_table (i32.const ${apiId('IDirectPlay4W_Release')})
      (local.get $obj) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))

  (func (export "test_call_lobby2_release") (param $obj i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $dispatch_api_table (i32.const ${apiId('IDirectPlayLobby2_Release')})
      (local.get $obj) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
`;

async function main() {
  const wasm = compileSrcWasm((file, source) =>
    file === '13-exports.wat' ? `${source}\n${extraWat}\n` : source);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = createHostImports({ getMemory: () => memory.buffer, renderer: null, resourceJson: {} });
  imports.host.memory = memory;
  Object.assign(imports.host, {
    create_thread: () => 0, exit_thread: () => 0, terminate_thread: () => 0,
    create_event: () => 0,
    set_event: () => 0, reset_event: () => 0, wait_single: () => 0,
    wait_multiple: () => 0, com_create_instance: () => 0x80004002,
  });
  const { instance } = await WebAssembly.instantiate(wasm, imports);
  const e = instance.exports;
  e.init_dx_com_thunks();
  const dv = new DataView(memory.buffer);
  const wa = gp => gp - e.get_image_base() + e.get_guest_base();
  const alloc = n => e.guest_alloc(n) >>> 0;
  let pass = 0;
  let fail = 0;
  const check = (name, ok) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
    ok ? pass++ : fail++;
  };
  const writeGuid = words => {
    const value = alloc(16);
    words.forEach((word, i) => dv.setUint32(wa(value) + i * 4, word, true));
    return value;
  };

  const iunknown = writeGuid([0, 0, 0x000000c0, 0x46000000]);
  const clsidDirectPlay = writeGuid([0xd1eb6d20, 0x11d08923, 0xa000979d, 0xcb430ac9]);
  const clsidDirectPlayWrongSuffix = writeGuid([0xd1eb6d20, 0, 0, 0]);
  const clsidLobby = writeGuid([0x2fe8f810, 0x11d0b2a5, 0x000087a7, 0xfcab03f8]);
  const dplay2a = writeGuid([0x9d460580, 0x11cfa822, 0x80000c96, 0x824e53c7]);
  const dplay3a = writeGuid([0x133efe41, 0x11d032dc, 0xa000fb9c, 0xcb430ac9]);
  const dplay3w = writeGuid([0x133efe40, 0x11d032dc, 0xa000fb9c, 0xcb430ac9]);
  const dplay4a = writeGuid([0x0ab1c531, 0x11d14745, 0x0000a1a7, 0xfcab03f8]);
  const lobbyA = writeGuid([0x26c66a70, 0x11cfb367, 0xaa0024a0, 0xac576100]);
  const lobby2a = writeGuid([0x1bb4af80, 0x11d0a303, 0xa0004f9c, 0x5e4205c9]);
  const lobby2w = writeGuid([0x0194c220, 0x11d0a303, 0xa0004f9c, 0x5e4205c9]);
  const sameData1WrongSuffix = writeGuid([0x133efe41, 0, 0, 0]);
  const out = alloc(4);

  const dplay = e.test_create_directplay3() >>> 0;
  check('creates the bounded ANSI DirectPlay3 object',
    dplay !== 0 && e.test_dx_refcount(dplay) === 1);
  check('DirectPlay3 QueryInterface returns E_POINTER without AddRef',
    (e.test_call_directplay3_qi(dplay, dplay3a, 0) >>> 0) === 0x80004003 &&
    e.test_dx_refcount(dplay) === 1 && (e.get_esp() >>> 0) === 0x00300010);
  dv.setUint32(wa(out), 0xfeedface, true);
  check('DirectPlay3 rejects a same-Data1 partial GUID and clears output',
    (e.test_call_directplay3_qi(dplay, sameData1WrongSuffix, out) >>> 0) === 0x80004002 &&
    dv.getUint32(wa(out), true) === 0 && e.test_dx_refcount(dplay) === 1);
  // The Unicode sibling IID_IDirectPlay3 is now served by the IDirectPlay4W
  // wrapper as a slot-for-slot prefix (Populous TB's weanetr.dll asks for it):
  // a distinct interface pointer sharing the object's reference count.
  dv.setUint32(wa(out), 0, true);
  check('DirectPlay3 serves the Unicode sibling through its 4W wrapper',
    e.test_call_directplay3_qi(dplay, dplay3w, out) === 0 &&
    dv.getUint32(wa(out), true) !== 0 && dv.getUint32(wa(out), true) !== dplay &&
    e.test_dx_refcount(dplay) === 2);
  check('Unicode sibling query reference balances through the wrapper',
    e.test_call_dplay4w_release(dv.getUint32(wa(out), true)) === 1 && e.test_dx_refcount(dplay) === 1);
  const oldTable = dv.getUint32(wa(dplay), true);
  check('DirectPlay3 upgrades DirectPlay4A to a full vtable with the same identity',
    e.test_call_directplay3_qi(dplay, dplay4a, out) === 0 &&
    dv.getUint32(wa(out), true) === dplay && e.test_dx_refcount(dplay) === 2 &&
    dv.getUint32(wa(dplay), true) !== oldTable);
  check('DirectPlay4A query reference balances', e.test_call_directplay3_release(dplay) === 1);
  check('DirectPlay3 accepts inherited IDirectPlay2A and AddRefs',
    e.test_call_directplay3_qi(dplay, dplay2a, out) === 0 &&
    dv.getUint32(wa(out), true) === dplay && e.test_dx_refcount(dplay) === 2);
  check('DirectPlay2A query reference balances', e.test_call_directplay3_release(dplay) === 1);
  check('DirectPlay3 accepts its own live Bellhop IID and AddRefs',
    e.test_call_directplay3_qi(dplay, dplay3a, out) === 0 &&
    dv.getUint32(wa(out), true) === dplay && e.test_dx_refcount(dplay) === 2);
  check('DirectPlay3 own-IID query reference balances', e.test_call_directplay3_release(dplay) === 1);
  check('DirectPlay3 accepts IUnknown and AddRefs',
    e.test_call_directplay3_qi(dplay, iunknown, out) === 0 && e.test_dx_refcount(dplay) === 2);
  check('DirectPlay3 references balance to destruction',
    e.test_call_directplay3_release(dplay) === 1 && e.test_call_directplay3_release(dplay) === 0);

  const lobby = e.test_create_directplay_lobby2() >>> 0;
  check('creates the bounded ANSI DirectPlayLobby2 object',
    lobby !== 0 && e.test_dx_refcount(lobby) === 1);
  // e13dae03b added the Unicode lobby: IID_IDirectPlayLobby2 (W) is served on
  // the same identity through the 19-slot Lobby3W vtable, and a later ANSI
  // query re-pins the ANSI vtable (checked below via IDirectPlayLobbyA).
  check('Lobby2 accepts the Unicode sibling on the same identity and AddRefs',
    e.test_call_lobby2_qi(lobby, lobby2w, out) === 0 &&
    dv.getUint32(wa(out), true) === lobby && e.test_dx_refcount(lobby) === 2);
  check('Unicode lobby query reference balances', e.test_call_lobby2_release(lobby) === 1);
  check('Lobby2 rejects an IID from the DirectPlay object family',
    (e.test_call_lobby2_qi(lobby, dplay3a, out) >>> 0) === 0x80004002 &&
    e.test_dx_refcount(lobby) === 1);
  check('Lobby2 accepts inherited IDirectPlayLobbyA and AddRefs',
    e.test_call_lobby2_qi(lobby, lobbyA, out) === 0 &&
    dv.getUint32(wa(out), true) === lobby && e.test_dx_refcount(lobby) === 2);
  check('LobbyA query reference balances', e.test_call_lobby2_release(lobby) === 1);
  check('Lobby2 accepts its own live Bellhop IID and AddRefs',
    e.test_call_lobby2_qi(lobby, lobby2a, out) === 0 &&
    dv.getUint32(wa(out), true) === lobby && e.test_dx_refcount(lobby) === 2);
  check('Lobby2 own-IID query reference balances', e.test_call_lobby2_release(lobby) === 1);
  check('Lobby2 accepts IUnknown and AddRefs',
    e.test_call_lobby2_qi(lobby, iunknown, out) === 0 && e.test_dx_refcount(lobby) === 2);
  check('Lobby2 references balance to destruction',
    e.test_call_lobby2_release(lobby) === 1 && e.test_call_lobby2_release(lobby) === 0);

  const liveBeforeFactories = e.test_dx_live_count();
  check('CoCreateInstance validates the complete DirectPlay CLSID',
    e.test_cocreate(clsidDirectPlayWrongSuffix, 0, dplay3a, out) !== 0 &&
    dv.getUint32(wa(out), true) === 0 && e.test_dx_live_count() === liveBeforeFactories);
  // The Unicode sibling is served through the IDirectPlay4W wrapper (see the
  // DirectPlay3 query above); its one reference releases the new object.
  check('CoCreateInstance serves the Unicode DirectPlay sibling through its 4W wrapper',
    e.test_cocreate(clsidDirectPlay, 0, dplay3w, out) === 0 &&
    dv.getUint32(wa(out), true) !== 0 && e.test_dx_live_count() === liveBeforeFactories + 1);
  check('the Unicode DirectPlay factory reference releases to destruction',
    e.test_call_dplay4w_release(dv.getUint32(wa(out), true)) === 0 &&
    e.test_dx_live_count() === liveBeforeFactories);
  // Icewind Dale asks for this IID at 0x008d3680 during menu initialization.
  // Change this baseline to a full-vtable success test when DP4A is implemented.
  dv.setUint32(wa(out), 0xfeedface, true);
  check('CoCreateInstance accepts the exact IWD DirectPlay4A activation request',
    e.test_cocreate(clsidDirectPlay, 0, dplay4a, out) === 0 &&
    dv.getUint32(wa(out), true) !== 0 && e.test_dx_live_count() === liveBeforeFactories + 1);
  check('IWD DirectPlay4A factory reference balances',
    e.test_call_directplay3_release(dv.getUint32(wa(out), true)) === 0 &&
    e.test_dx_live_count() === liveBeforeFactories);
  check('CoCreateInstance rejects DirectPlay aggregation and clears output',
    (e.test_cocreate(clsidDirectPlay, 1, dplay3a, out) >>> 0) === 0x80040110 &&
    dv.getUint32(wa(out), true) === 0 && e.test_dx_live_count() === liveBeforeFactories);
  check('CoCreateInstance returns DirectPlay3A with one caller-owned reference',
    e.test_cocreate(clsidDirectPlay, 0, dplay3a, out) === 0 &&
    (dv.getUint32(wa(out), true) >>> 0) !== 0 &&
    e.test_dx_refcount(dv.getUint32(wa(out), true)) === 1);
  check('the CoCreateInstance DirectPlay reference releases to destruction',
    e.test_call_directplay3_release(dv.getUint32(wa(out), true)) === 0 &&
    e.test_dx_live_count() === liveBeforeFactories);

  check('CoCreateInstance rejects a cross-family lobby IID without leaking',
    (e.test_cocreate(clsidLobby, 0, dplay3a, out) >>> 0) === 0x80004002 &&
    dv.getUint32(wa(out), true) === 0 && e.test_dx_live_count() === liveBeforeFactories);
  check('CoCreateInstance returns Lobby2A with one caller-owned reference',
    e.test_cocreate(clsidLobby, 0, lobby2a, out) === 0 &&
    (dv.getUint32(wa(out), true) >>> 0) !== 0 &&
    e.test_dx_refcount(dv.getUint32(wa(out), true)) === 1);
  check('the CoCreateInstance lobby reference releases to destruction',
    e.test_call_lobby2_release(dv.getUint32(wa(out), true)) === 0 &&
    e.test_dx_live_count() === liveBeforeFactories);

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

(async () => {
  const calls = [];
  const fault = new Error('expected unsupported import');
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none',
    extraHostOverrides: { crash_unimplemented: (...args) => { calls.push(args); throw fault; } },
    extraWat: `
      (func (export "optional_load") (param $name i32) (result i32)
        (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
        (call $handle_LoadLibraryA (local.get $name) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
        (i32.load (global.get $reg_base)))
      (func (export "optional_gpa") (param $module i32) (param $name i32) (result i32)
        (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
        (call $handle_GetProcAddress (local.get $module) (local.get $name) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
        (i32.load (global.get $reg_base)))
      (func (export "optional_id") (param $name i32) (result i32)
        (call $lookup_api_id (call $g2w (local.get $name))))
      (func (export "optional_abi") (param $id i32) (result i32)
        (call $api_stdcall_stack_bytes (local.get $id)))
      (func (export "optional_invoke") (param $id i32) (param $name i32) (param $out i32)
        (i32.store (global.get $reg_base) (i32.const 0x12345678))
        (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
        (call $dispatch_api_table (local.get $id)
          (local.get $out) (local.get $out) (local.get $out) (local.get $out) (local.get $out)
          (call $g2w (local.get $name))))
    ` });
  // x86 DWORD argument cells, including the two-cell by-value CY/DATE.
  const entries = [
    ['StartServiceCtrlDispatcherA', 1], ['SetServiceStatus', 2],
    ['RegisterServiceCtrlHandlerA', 2], ['QueryServiceStatus', 2],
    ['OpenServiceA', 3], ['DeleteService', 1], ['CreateServiceA', 13],
    ['ControlService', 3], ['SafeArrayRedim', 2], ['VarBstrFromBool', 4],
    ['VarBstrFromDate', 5], ['VarBstrFromCy', 5], ['VarBoolFromStr', 4],
    ['VarCyFromStr', 4], ['VarDateFromStr', 4], ['VarR8FromStr', 4],
    ['VarNot', 2], ['VarNeg', 2], ['VariantChangeTypeEx', 5], ['WSAIoctl', 9],
  ];
  const name = e.guest_alloc(128) >>> 0, out = e.guest_alloc(64) >>> 0;
  const bytes = new Uint8Array(memory.buffer), nameWA = e.guest_to_wasm(name) >>> 0;
  const setName = text => { bytes.fill(0, nameWA, nameWA + 128); bytes.set(Buffer.from(text), nameWA); };
  const modules = {};
  for (const dll of ["advapi32.dll", "oleaut32.dll", "ws2_32.dll"]) {
    setName(dll); modules[dll] = e.optional_load(name) >>> 0;
    assert.ok(modules[dll], `${dll} resolves through actual LoadLibraryA`);
  }
  const ids = new Set(), thunks = new Set();
  for (const [text, words] of entries) {
    setName(text);
    const id = e.optional_id(name);
    assert.ok(id >= 0 && id < 0xffff, `${text} has a declared import`);
    assert.ok(!ids.has(id), 'each import keeps its own identity'); ids.add(id);
    const dll = entries.indexOf(entries.find(row => row[0] === text)) < 8 ? 'advapi32.dll' : text === 'WSAIoctl' ? 'ws2_32.dll' : 'oleaut32.dll';
    const thunk = e.optional_gpa(modules[dll], name) >>> 0;
    assert.ok(thunk && !thunks.has(thunk), `${dll}.${text} has a distinct GetProcAddress thunk`); thunks.add(thunk);
    assert.equal(e.get_esp() >>> 0, 0x074ff00c, 'GetProcAddress returns with normal two-argument stdcall cleanup');
    assert.equal(e.optional_abi(id), 4 * (words + 1), `${text} x86 ABI footprint`);
    for (let i = 0; i < 64; i++) e.guest_write8(out + i, 0xa5);
    e.test_call_SetLastError(0x4567);
    assert.throws(() => e.optional_invoke(id, name, out), error => error === fault,
      `${text} cannot silently return success or a fabricated result`);
    const record = calls.at(-1);
    assert.equal(record[0] >>> 0, nameWA, 'named diagnostic survives actual dispatch');
    assert.equal(record[1] >>> 0, 0x074ff000, 'diagnostic has the original parent ESP');
    assert.equal(e.get_eax() >>> 0, 0x12345678, 'no fabricated return value');
    assert.equal(e.get_esp() >>> 0, 0x074ff000, 'trap does not pretend a normal stdcall return');
    assert.equal(e.test_call_GetLastError(), 0x4567);
    for (let i = 0; i < 64; i++) assert.equal(e.guest_read8(out + i), 0xa5, 'no output mutation');
  }
  setName('__not_a_declared_optional_import');
  assert.equal(e.optional_id(name), 0xffff, 'unknown names retain the existing unresolved sentinel');
  assert.equal(calls.length, entries.length);
  console.log('PASS optional imports: 20 actual LoadLibrary/GetProcAddress thunks and real lookups, x86 ABI metadata, named fail-fast dispatch, unchanged outputs/registers/error and unknown-name refusal');
})().catch(error => { console.error(error); process.exitCode = 1; });

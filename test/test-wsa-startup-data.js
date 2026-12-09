#!/usr/bin/env node

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createHostImports } = require('../lib/host-imports');
const { compileSrcWasm } = require('./compile-src');
// $GUEST_BASE, from the map declared in src/00-regions.wat.
const RegionMap = require('../lib/region-map.generated.js');

async function main() {
  // The full src tree through the canonical compiler; the legacy compileWat
  // path lowers the tree's region-symbolic operands to traps (24b79256).
  const wasm = compileSrcWasm();
  const memory = new WebAssembly.Memory({
    initial: 8192, maximum: 8192, shared: true,
  });
  const ctx = {
    exports: null,
    getMemory: () => memory.buffer,
    renderer: null,
    resourceJson: {},
  };
  const imports = createHostImports(ctx);
  imports.host.memory = memory;
  const module = await WebAssembly.compile(wasm);
  for (const entry of WebAssembly.Module.imports(module)) {
    imports[entry.module] = imports[entry.module] || {};
    if (entry.kind === 'function' &&
        typeof imports[entry.module][entry.name] !== 'function') {
      imports[entry.module][entry.name] = () => 0;
    }
  }
  const instance = await WebAssembly.instantiate(module, imports);
  ctx.exports = instance.exports;
  const e = instance.exports;
  const imageBase = e.get_image_base() >>> 0;
  const wsadata = e.guest_alloc(400) >>> 0;
  const wa = RegionMap.g2w(wsadata, imageBase);
  const bytes = new Uint8Array(memory.buffer, wa, 400);
  const dv = new DataView(memory.buffer, wa, 400);

  bytes.fill(0xa5);
  assert.strictEqual(e.test_call_WSAStartup(0x0101, wsadata), 0);
  assert.strictEqual(dv.getUint16(0, true), 0x0101,
    'WSAStartup negotiates the requested WinSock 1.1 version');
  assert.strictEqual(dv.getUint16(2, true), 0x0202,
    'WSAStartup advertises the provider high version');
  // The table grew to 128 records for SimCity 2000 Network Edition
  // (2b1e1bb09), and datagrams travel the virtual LAN in frames of at most
  // VLN_MAX_PAYLOAD bytes. Read both from the source, not a copy of them.
  const winsock = fs.readFileSync(path.join(__dirname, '../src/09d-winsock.wat'), 'utf8');
  const constant = name => Number(new RegExp('\\(global \\$' + name + ' i32 \\(i32\\.const (\\d+)\\)\\)').exec(winsock)[1]);
  const VSOCK_MAX = constant('VSOCK_MAX'), VLN_MAX_PAYLOAD = constant('VLN_MAX_PAYLOAD');
  assert(VSOCK_MAX >= 65, 'the table holds 64 players plus a listener');
  assert.strictEqual(dv.getUint16(390, true), VSOCK_MAX,
    'WSADATA.iMaxSockets reports the real virtual socket table size');
  assert(dv.getUint16(390, true) > 12,
    'Half-Life Uplink socket-capacity check accepts the provider');
  assert.strictEqual(dv.getUint16(392, true), VLN_MAX_PAYLOAD,
    'WSADATA.iMaxUdpDg reports the largest datagram the virtual LAN carries');
  assert.strictEqual(dv.getUint32(396, true), 0,
    'WSADATA.lpVendorInfo is NULL');
  assert.strictEqual(bytes[4], 0,
    'WSADATA description storage is initialized');
  assert.strictEqual(bytes[389], 0,
    'WSADATA system-status storage is NUL-terminated');
  assert.strictEqual(bytes[394], 0,
    'WSADATA alignment padding is initialized');

  console.log('PASS WSAStartup fills Win32 WSADATA capacity and provider fields');
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});

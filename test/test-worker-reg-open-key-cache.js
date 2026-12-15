#!/usr/bin/env node
'use strict';
// A guest Worker answers a repeated reg_open_key of a missing key under a
// predefined root itself, while the page's store write generation
// (SLOT.REG_GEN, lib/storage.js) has not moved. Any store write -- another
// Worker's RegCreateKey, an in-process call, a page-side setRegValue, a delete
// -- makes the next open ask the page again. Found keys and non-root handles
// always ask. Registry tracing declines the cache.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const RPC = require('../lib/guest-rpc');
const Storage = require('../lib/storage');
const { sigs } = require('../lib/host-import-sigs.generated.json');

(async () => {
  const h = await bootRenderHarness({ fonts: 'none' });
  const e = h.exports;
  const putA = (s) => {
    const g = e.guest_alloc(s.length + 1), wa = e.guest_to_wasm(g);
    const u8 = new Uint8Array(h.memory.buffer);
    for (let i = 0; i < s.length; i++) u8[wa + i] = s.charCodeAt(i);
    u8[wa + s.length] = 0;
    return wa;
  };
  const putW = (s) => {
    const g = e.guest_alloc(2 * s.length + 2), wa = e.guest_to_wasm(g);
    const dv = new DataView(h.memory.buffer);
    for (let i = 0; i <= s.length; i++) dv.setUint16(wa + 2 * i, i < s.length ? s.charCodeAt(i) : 0, true);
    return wa;
  };
  const HKCU = 0x80000001 | 0;
  const intl = putA('Control Panel\\International');
  const intlW = putW('Control Panel\\International');
  const other = putA('Software\\RpcCensusTest\\Missing');
  const scratch = e.guest_alloc(16);

  const broker = RPC.createMainBroker(h.memory, h.host, sigs, { countCalls: true });
  const serve = (msg) => broker.serveRpc(msg.slot);
  const w3 = RPC.createWorkerImports(h.memory, sigs, serve, { slot: 3 }).imports.host;
  const w4 = RPC.createWorkerImports(h.memory, sigs, serve, { slot: 4 }).imports.host;
  const asked = (slot) => (broker.stats().calls.find(c => c.slot === slot && c.name === 'reg_open_key') || {}).count || 0;
  const pub = new Int32Array(h.memory.buffer, RPC.RPC_BASE, RPC.CTRL_INTS);

  // A single shared table attaches when the broker is built.
  assert.notEqual(Atomics.load(pub, RPC.SLOT.REG_GEN), 0, 'broker attached the store generation');
  assert.equal(w3.reg_open_key(HKCU, intl, 0), 0);
  assert.equal(w3.reg_open_key(HKCU, intl, 0), 0);
  assert.equal(w3.reg_open_key(HKCU, intl, 0), 0);
  assert.equal(asked(3), 1, 'one page ask, then local');
  assert.equal(w3.reg_open_key(HKCU, intlW, 1), 0);
  assert.equal(w3.reg_open_key(HKCU, intlW, 1), 0);
  assert.equal(asked(3), 2, 'the wide spelling is its own entry');

  // Another Worker creates the key: the next open on slot 3 must find it.
  const gen0 = Atomics.load(pub, RPC.SLOT.REG_GEN);
  assert.equal(w4.reg_create_key(HKCU, intl, e.guest_to_wasm(scratch), 0, 0), 0);
  assert.notEqual(Atomics.load(pub, RPC.SLOT.REG_GEN), gen0, 'create moved the generation');
  const hk = w3.reg_open_key(HKCU, intl, 0);
  assert.notEqual(hk, 0, 'key created by another thread is seen');
  assert.notEqual(w3.reg_open_key(HKCU, intl, 0), 0);
  const askedFound = asked(3);
  assert.equal(askedFound, 4, 'found keys always ask (fresh handle each time)');
  w3.reg_close_key(hk);

  // An in-process delete (not through the broker) is seen too.
  assert.equal(h.host.reg_delete_key(HKCU, intl, 0), 0);
  assert.equal(w3.reg_open_key(HKCU, intl, 0), 0);
  assert.equal(w3.reg_open_key(HKCU, intl, 0), 0);
  assert.equal(asked(3), askedFound + 1, 'one ask after the delete, then local');

  // A page-side write anywhere in the store invalidates as well.
  assert.equal(w3.reg_open_key(HKCU, other, 0), 0);
  const before = asked(3);
  Storage.setRegValue('HKCU\\Software\\RpcCensusTest\\Missing', 'x', 1, 'y');
  assert.notEqual(w3.reg_open_key(HKCU, other, 0), 0, 'page-side setRegValue is seen');
  assert.equal(asked(3), before + 1);

  // Non-root handles are never cached.
  const n0 = asked(3);
  assert.equal(w3.reg_open_key(0x1234, intl, 0), 0);
  assert.equal(w3.reg_open_key(0x1234, intl, 0), 0);
  assert.equal(asked(3), n0 + 2, 'non-root handle asks every time');

  // A snapshot restore rewriting the word is undone by the next publish.
  Atomics.store(pub, RPC.SLOT.REG_GEN, 0);
  broker.publish({});
  assert.notEqual(Atomics.load(pub, RPC.SLOT.REG_GEN), 0, 'publish re-asserts the generation');

  // Registry tracing declines: the word reads 0 and every open asks.
  h.hostCtx.trace = new Set(['reg']);
  const log = console.log; console.log = () => {};
  try {
    h.host.registryAttachShared(pub, RPC.SLOT.REG_GEN);
    assert.equal(Atomics.load(pub, RPC.SLOT.REG_GEN), 0, 'traced registry declines');
    const t0 = asked(4);
    assert.equal(w4.reg_open_key(HKCU, intl, 0), 0);
    assert.equal(w4.reg_open_key(HKCU, intl, 0), 0);
    assert.equal(asked(4), t0 + 2, 'traced: every open reaches the [reg] log');
  } finally { console.log = log; }

  console.log('PASS worker reg_open_key cache: misses local until any store write, found keys and non-roots always ask');
})().catch((err) => { console.error(err); process.exit(1); });

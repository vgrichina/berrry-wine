#!/usr/bin/env node
'use strict';

// tl;dr: two guest thread instances over one memory register two different
// clipboard format names; Win32 hands out one id per name per process, so the
// ids must differ. $clipboard_fmt_counter is a per-instance wasm global, so a
// thread instance counts from its own copy and mints an id the main instance
// already gave away (docs/design/host-snapshot.md S12, sharing policy `rmw`).
// This is the repro for that live --threads bug; the S12 move of the counter
// into a shared STATE field with an atomic add is what makes it pass.

const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { ThreadManager } = require('../lib/thread-manager');

const extraWat = String.raw`
  (func (export "test_clipfmt_intern") (param $name_g i32) (result i32)
    (call $clipfmt_intern (local.get $name_g)))
`;

(async () => {
  const h = await bootRenderHarness({ extraWat, fonts: 'none' });
  const e = h.exports;
  const manager = new ThreadManager(h.module, h.memory, h.instance,
    () => ({ host: h.host, gdi: h.gdi }), { log: () => {} });
  const tidOut = 0x3100;
  assert.ok(manager.createThread(0x401000, 0, 0, 0, e.guest_to_wasm(tidOut), 1), 'CreateThread');
  const worker = new WebAssembly.Instance(h.module, { host: h.host, gdi: h.gdi }).exports;
  worker.init_thread(1, e.get_image_base(), 0, 0, 0, 0, 0, 1);

  const mem = new Uint8Array(h.memory.buffer);
  const put = (guest, s) => { const w = e.guest_to_wasm(guest); mem.set(Buffer.from(s + '\0', 'latin1'), w); return guest; };
  const a = e.test_clipfmt_intern(put(0x3200, 'Snapshot Format A'));
  const b = worker.test_clipfmt_intern(put(0x3240, 'Snapshot Format B'));
  const a2 = worker.test_clipfmt_intern(put(0x3280, 'snapshot format a'));
  assert.ok(a >= 0xC000 && b >= 0xC000, `ids in the registered range (0x${a.toString(16)}, 0x${b.toString(16)})`);
  assert.equal(a2, a, 'the same name from another thread finds the same id');
  assert.notEqual(b, a, `two names registered from two threads got one id 0x${a.toString(16)}`);
  console.log('PASS RegisterClipboardFormat ids are unique across thread instances');
})().catch(error => { console.error(error.message || error); process.exitCode = 1; });

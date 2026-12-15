#!/usr/bin/env node
'use strict';
// A guest Worker answers get_thread_locale from its own per-tid cache: the
// first ask goes to the page, later asks for that tid stay local until the
// same Worker calls set_thread_locale for it. A zero answer (no such thread)
// is never cached.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const RPC = require('../lib/guest-rpc');
const { sigs } = require('../lib/host-import-sigs.generated.json');

(async () => {
  const h = await bootRenderHarness({ fonts: 'none' });
  const locales = new Map([[7, 0x0409], [9, 0x0411]]);
  const asked = { get: 0, set: 0 };
  const page = {
    ...h.host,
    get_thread_locale: (tid) => { asked.get++; return locales.get(tid) || 0; },
    set_thread_locale: (locale, tid) => {
      asked.set++;
      if (!locales.has(tid) || !locale) return 0;
      locales.set(tid, locale);
      return 1;
    },
  };
  const broker = RPC.createMainBroker(h.memory, page, sigs, {});
  const remote = RPC.createWorkerImports(h.memory, sigs, (msg) => broker.serveRpc(msg.slot), { slot: 3 });
  const w = remote.imports.host;

  assert.equal(w.get_thread_locale(7), 0x0409);
  assert.equal(w.get_thread_locale(7), 0x0409);
  assert.equal(w.get_thread_locale(9), 0x0411);
  assert.equal(asked.get, 2, 'one page ask per tid');

  assert.equal(w.set_thread_locale(0x0407, 7), 1);
  assert.equal(w.get_thread_locale(7), 0x0407, 'own SetThreadLocale is seen');
  assert.equal(w.get_thread_locale(7), 0x0407);
  assert.equal(w.get_thread_locale(9), 0x0411);
  assert.equal(asked.get, 3, 'only the set tid asks again');

  assert.equal(w.get_thread_locale(12), 0);
  assert.equal(w.get_thread_locale(12), 0);
  assert.equal(asked.get, 5, 'an unknown thread is asked every time');

  console.log('PASS worker get_thread_locale cache: one page ask per tid, invalidated by set_thread_locale');
})().catch((e) => { console.error(e); process.exit(1); });

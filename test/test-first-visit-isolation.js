'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = html.match(/<script id="first-visit-isolation">([\s\S]*?)<\/script>/)?.[1];
assert(source, 'first-visit isolation bootstrap');
assert.match(html, /await window\.__wineIsolation\?\.ready/);
assert.match(fs.readFileSync(path.join(root, 'lib/browser-shell.js'), 'utf8'), /__wineIsolation\?\.cancel\(\)/);

async function run(options = {}) {
  const window = new EventTarget(), workers = new EventTarget();
  const location = new URL('https://example.test/app/?app=game&perf#keep');
  const original = location.href;
  let reloads = 0, fetches = 0, registrations = 0;
  location.reload = () => { assert.equal(location.href, original); reloads++; };
  const values = options.values || new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem(key, value) {
      if (options.storageBlocked) throw Error('storage blocked');
      values.set(key, value);
    },
  };
  const expected = { scriptURL: new URL('sw-coi.js', location).href };
  workers.controller = options.controlled ? expected : null;
  workers.register = async () => {
    registrations++;
    await Promise.resolve();
    if (options.registerBlocked) throw Error('registration blocked');
    workers.controller = expected;
    workers.dispatchEvent(new Event('controllerchange'));
  };
  Object.assign(window, { top: window, isSecureContext: true, crossOriginIsolated: !!options.isolated });
  vm.runInNewContext(source, { window, location, URL, URLSearchParams, sessionStorage: storage,
    localStorage: { getItem: () => null }, navigator: options.noWorker ? {} : { serviceWorker: workers },
    setTimeout, clearTimeout,
    async fetch(href) {
      fetches++;
      assert.equal(href, original);
      if (options.interaction) window.dispatchEvent(new Event(options.interaction));
      if (options.launch) window.__wineIsolation.cancel();
      const h = options.noHeaders ? {} : {'cross-origin-opener-policy':'same-origin','cross-origin-embedder-policy':'require-corp'};
      return { ok:true, headers:{get: name => h[name] || null} };
    },
  });
  await window.__wineIsolation?.ready;
  return { reloads, fetches, registrations };
}
(async () => {
  const values = new Map();
  assert.deepEqual(await run({ values }), { reloads:1, fetches:1, registrations:1 });
  assert.equal((await run({ values, controlled:true })).reloads, 0);
  assert.equal((await run({ controlled:true })).reloads, 1, 'existing controller needs no update handshake');
  for (const options of [
    { isolated:true }, { noWorker:true }, { storageBlocked:true }, { registerBlocked:true },
    { noHeaders:true }, { interaction:'click' }, { interaction:'keydown' }, { launch:true },
  ]) assert.equal((await run(options)).reloads, 0, JSON.stringify(options));
})().catch(error => { console.error(error); process.exitCode = 1; });

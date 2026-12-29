'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const rpc = require('../lib/guest-rpc');
const events = [];
const observe = type => (epoch, fn, receiver, args) => {
  events.push([epoch, type, args.length]);
  return fn.apply(receiver, args);
};
const context = { console, RenderWorker: {
  observeCall: observe('call'), observeHostWrite: observe('write'),
} };
const Host = vm.runInNewContext(fs.readFileSync(require.resolve('../host'), 'utf8') +
  '\nWineAssembly', context);
const host = Object.create(Host.prototype);
const h = {
  math_sin: Math.sin, math_pow: Math.pow, get_ticks: () => 12,
  gpu_gl_call: p => p, gdi_surface_create: x => x,
  constant: Object.assign(() => 4, { constantResult: 4 }),
  fail() { throw Error('test'); },
};
host._wrapHostImports(h);

async function check() {
  assert.equal(h.constant.constantResult, 4);
  assert.equal(h.math_pow(2, 3), 8);
  assert.equal(h.get_ticks(), 12);
  assert.deepEqual(events, []);
  const pending = h.gpu_gl_call(Promise.resolve(42));
  assert.equal(host._d3dimHostWritesInFlight, 1);
  host._d3dimWriterObservation = 5;
  assert.equal(await pending, 42);
  assert.equal(host._d3dimHostWritesInFlight, 0);
  h.get_ticks();
  h.math_sin(0);
  h.math_pow(2, 4);
  h.gdi_surface_create(0x610000);
  h.gdi_surface_create(0x610001);
  h.gdi_surface_create(0x610100);
  h.gdi_surface_create(0x610101);
  assert.deepEqual(events, [[5,'call',0], [5,'call',1], [5,'call',2],
    [5,'call',1], [5,'write',1], [5,'write',1], [5,'call',1]]);
  await assert.rejects(h.gpu_gl_call(Promise.reject(Error('test'))), /test/);
  assert.throws(() => h.fail(), /test/);
  assert.equal(host._d3dimHostWritesInFlight, 0);

  const imports = { host: h };
  const probe = rpc.instrumentGuest(imports, { imports: true, uops: true });
  let ops = 12n;
  const ex = { set_uop_hist_enabled: v => assert.equal(v, 1), uop_hist_stat: () => ops };
  probe.attach(ex);
  h.get_ticks();
  assert.equal(imports.host.get_ticks(), 12);
  assert.deepEqual(probe.take(ex), { calls: { get_ticks: 1 }, uops: 12 });
  ops += 7n;
  assert.deepEqual(probe.take(ex), { calls: {}, uops: 7 });
  console.log('Host import accounting OK');
}
check().catch(e => { console.error(e); process.exitCode = 1; });

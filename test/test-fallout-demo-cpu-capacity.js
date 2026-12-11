'use strict';

// Original Fallout's first map exceeded its 180000ms inactivity callback:
// a 4,768,250-block interval cost 953650ms at the old 5000 blocks/s capacity.
// Exercise that finite paid workload and an unchanged USER timer through the
// real interpreter. This fixture contains no game bytes or retained run input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { fixturePe } = require('./fold-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');
const { createServiceClock } = require('../lib/batch-clock');
const { defaultCpuBlocksPerSecond, defaultCliClockMode } = require('../lib/startup-clock');
const { APPS } = require('../lib/apps');
const { BASE } = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const moduleBytes = fs.readFileSync(process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm');

async function probe(rate) {
  const clock = createServiceClock(rate);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, guestNowMs: () => clock.getTicks() };
  const imports = createHostImports(ctx);
  Object.assign(imports.host, { memory, log() {}, log_i32() {}, check_input: () => 0 });
  clock.wrapImports(imports.host);
  const raw = await WebAssembly.instantiate(moduleBytes, imports);
  const e = ctx.exports = clock.wrapInstance(raw.instance).exports;
  const image = fixturePe();
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored PE loads');
  const thunk = 0x7500000, stack = 0x510000, msg = 0x520000;
  const work = 0x402000, callback = 0x403000, output = 0x540000;
  const names = ['SetTimer', 'PeekMessageA', 'DispatchMessageA', 'KillTimer'];
  e.init_thread(0, 0x400000, 0x400000, 0x600000, thunk, thunk + names.length * 8, names.length, 0);
  e.set_current_thread_id(1); e.set_api_log(0);
  assert.equal(e.get_current_thread_id(), 1, 'real TID, distinct from arena slot 0');
  const view = new DataView(memory.buffer), wa = p => e.guest_to_wasm(p) >>> 0;
  const put = (p, n) => view.setUint32(wa(p), n >>> 0, true);
  const read = p => view.getUint32(wa(p), true);
  names.forEach((name, i) => view.setUint32(BASE.THUNK_BASE + i * 8 + 4, apis.find(a => a.name === name).id, true));
  new Uint8Array(memory.buffer).set([0x8b, 0x4c, 0x24, 4, 0x49, 0x75, 0xfd, 0xc2, 4, 0], wa(work));
  new Uint8Array(memory.buffer).set([0xff, 0x05, ...u32(output), 0xc2, 16, 0], wa(callback));
  function run(address, args = []) {
    [0, ...args].forEach((n, i) => put(stack + i * 4, n));
    e.clear_yield(); e.set_esp(stack); e.set_eip(address); e.run(10000000);
    assert.equal(e.get_eip(), 0, 'finite guest return');
    assert.equal(e.get_esp(), stack + (args.length + 1) * 4, 'stdcall stack preserved');
    assert.equal(clock.getTicks(), Number(clock.retiredBlocks() * 1000n / BigInt(rate)), 'every block remains charged');
    return e.get_eax() >>> 0;
  }
  const api = (name, args) => run(thunk + names.indexOf(name) * 8, args);
  const peek = () => api('PeekMessageA', [msg, 0, 0, 0, 1]);
  const id = api('SetTimer', [0, 0, 180000, callback]);
  assert(id);
  const paidBefore = clock.retiredBlocks();
  run(work, [4768250]);
  assert(clock.retiredBlocks() - paidBefore >= 4768250n, 'whole measured frame/setup interval executes');
  const elapsed = clock.getTicks(), due = !!peek();
  assert.equal(due, elapsed >= 180000, 'original inactivity-sized deadline');
  assert.equal(read(output), 0, 'queueing never invokes callback early');
  // Capacity must not suppress the eventual deadline or its callback.
  for (let n = 0; !due && clock.getTicks() < 180000; n++) {
    assert(n < 2000, 'finite paid wait'); run(work, [rate]);
  }
  if (!due) assert(peek(), 'unchanged deadline becomes due after sufficient work');
  assert.equal(read(msg + 4), 0x113); assert.equal(read(msg + 8), id);
  assert.equal(read(msg + 12), callback);
  api('DispatchMessageA', [msg]);
  assert.equal(read(output), 1, 'actual x86 TIMERPROC runs once and returns');
  assert(api('KillTimer', [0, id])); assert.equal(peek(), 0, 'ordinary cancellation');
  const now = clock.getTicks();
  for (let n = 0; n < 100; n++) assert.equal(clock.getTicks(), now, 'reads cannot manufacture time');
  assert.equal(clock.state.pausedMs, 0, 'no injected idle or deadline extension');
  console.log(JSON.stringify({ rate, elapsed, due, blocks: clock.retiredBlocks().toString(), callbacks: read(output) }));
  return due;
}

(async () => {
  assert.equal(await probe(5000), true, 'old CPU consumes inactivity budget before work completes');
  assert.equal(await probe(25000), true, 'an insufficient positive rate still fails');
  const app = APPS.fallout_demo;
  assert.equal(defaultCliClockMode({ appTickMsPerBatch: app.cliTickMsPerBatch, startupClock: app.startupClock }), 'service');
  assert.equal(await probe(defaultCpuBlocksPerSecond({ appCpuBlocksPerSecond: app.cliCpuBlocksPerSecond })), false,
    'registered CPU finishes the full interval before inactivity expiry');
  console.log('PASS Fallout paid setup work, unchanged deadline and actual timer callback');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });

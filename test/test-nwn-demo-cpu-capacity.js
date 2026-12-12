'use strict';

// API-only original NWN observation: eight 1424-byte refills of a 44100-Hz,
// stereo 16-bit stream consume 26305 ms at 5000 blocks/s (at least 131520
// paid blocks, allowing integer-ms rounding), for only 64.58 ms of audio.
// Execute that whole workload against the real service clock, audio cursor
// and unchanged 50-ms timer; no original bytes or run artifacts are inputs.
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
  const ctx = { getMemory: () => memory.buffer, guestNowMs: () => clock.getTicks(), audioClockMs: () => clock.getTicks() };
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
  e.set_api_log(0);
  const view = new DataView(memory.buffer), wa = p => e.guest_to_wasm(p) >>> 0;
  const put = (p, n) => view.setUint32(wa(p), n >>> 0, true);
  const read = p => view.getUint32(wa(p), true);
  names.forEach((name, i) => view.setUint32(BASE.THUNK_BASE + i * 8 + 4, apis.find(a => a.name === name).id, true));
  new Uint8Array(memory.buffer).set([0x8b, 0x4c, 0x24, 4, 0x49, 0x75, 0xfd, 0xc2, 4, 0], wa(work));
  new Uint8Array(memory.buffer).set([0xff, 0x05, ...u32(output), 0xc2, 16, 0], wa(callback));
  function run(address, args = []) {
    [0, ...args].forEach((n, i) => put(stack + i * 4, n));
    e.clear_yield(); e.set_esp(stack); e.set_eip(address); e.run(20000000);
    assert.equal(e.get_eip(), 0, 'finite guest return');
    assert.equal(e.get_esp(), stack + (args.length + 1) * 4, 'stdcall stack preserved');
    assert.equal(clock.getTicks(), Number(clock.retiredBlocks() * 1000n / BigInt(rate)), 'every block remains charged');
    return e.get_eax() >>> 0;
  }
  const api = (name, args) => run(thunk + names.indexOf(name) * 8, args);
  const peek = () => api('PeekMessageA', [msg, 0, 0, 0, 1]);
  const observations = [];
  for (let tid = 1; tid <= 16; tid++) {
    e.set_current_thread_id(tid);
    assert.equal(e.get_current_thread_id(), tid, 'real TID, distinct from arena slot');
    put(output, 0);
    const voice = imports.host.voice_open(44100, 2, 16);
    const audioStarted = clock.getTicks();
    imports.host.voice_play_ring(voice, wa(0x550000), 136704, 0, 1);
    const id = api('SetTimer', [0, 0, 50, callback]);
    assert(id);
    const started = clock.getTicks(), paidBefore = clock.retiredBlocks();
    run(work, [131520]);
    assert(clock.retiredBlocks() - paidBefore >= 131520n, 'whole observed audio workload executes');
    const elapsed = clock.getTicks() - started, due = !!peek();
    assert.equal(due, elapsed >= 50, 'unchanged 50-ms timer deadline');
    assert.equal(read(output), 0, 'queueing cannot invoke the callback early');
    const cursor = imports.host.voice_get_pos(voice);
    const bytesPerSecond = 44100 * 2 * 2;
    assert.equal(cursor, (Math.floor((clock.getTicks() - audioStarted) * bytesPerSecond / 1000) % 136704) & ~3,
      'real audio cursor keeps the unchanged format and elapsed service time');
    const refillLate = elapsed >= 8 * 1424 / bytesPerSecond * 1000;
    for (let n = 0; !due && clock.getTicks() - started < 50; n++) {
      assert(n < 1000, 'finite paid wait'); run(work, [Math.ceil(rate / 100)]);
    }
    if (!due) assert(peek(), 'same deadline eventually becomes due');
    assert.equal(read(msg + 4), 0x113); assert.equal(read(msg + 8), id);
    assert.equal(read(msg + 12), callback);
    api('DispatchMessageA', [msg]);
    assert.equal(read(output), 1, 'actual x86 TIMERPROC runs once');
    assert(api('KillTimer', [0, id])); assert.equal(peek(), 0, 'ordinary cancellation');
    const now = clock.getTicks();
    for (let n = 0; n < 100; n++) assert.equal(clock.getTicks(), now, 'reads cannot manufacture time');
    assert.equal(clock.state.pausedMs, 0, 'no injected idle or deadline extension');
    assert.equal(imports.host.voice_is_playing(voice), 1, 'audio remains enabled and looping');
    imports.host.voice_stop(voice); imports.host.voice_close(voice);
    observations.push({ tid, elapsed, due, refillLate, cursor, callbacks: read(output) });
  }
  console.log(JSON.stringify({ rate, blocks: clock.retiredBlocks().toString(), observations }));
  return observations.some(o => o.due || o.refillLate);
}

(async () => {
  assert.equal(await probe(5000), true, 'old CPU cannot finish the audio refill before playback');
  assert.equal(await probe(1000000), true, 'insufficient positive capacity still misses the deadline');
  // Causal negative: the old registration omitted its CPU capacity.
  const app = process.env.NWN_CPU_BASELINE === '1'
    ? { ...APPS.nwn_demo, cliCpuBlocksPerSecond: undefined } : APPS.nwn_demo;
  assert.equal(defaultCliClockMode({ appTickMsPerBatch: app.cliTickMsPerBatch, startupClock: app.startupClock }), 'service');
  assert.equal(await probe(defaultCpuBlocksPerSecond({ appCpuBlocksPerSecond: app.cliCpuBlocksPerSecond })), false,
    'registered CPU finishes the same audio refill before playback and the unchanged timer');
  console.log('PASS NWN paid audio work, unchanged playback, timer and real-TID callbacks');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });

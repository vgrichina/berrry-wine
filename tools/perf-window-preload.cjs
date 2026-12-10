'use strict';
// tl;dr: `node --require tools/perf-window-preload.cjs test/run.js ... --cpu-window=A:B`
// makes perf's counters (tools/perf-window.cjs) cover exactly batches A..B.
// With PERF_PIN set, the window is pinned to the GAME's own step counter
// instead of to batch numbers (docs/perf-comparable-design.md).
//
// Batch mode (PERF_PIN unset). test/run.js's --cpu-window samples
// process.cpuUsage() with no argument at the top of batch A and
// process.cpuUsage(start) at the top of batch B; nothing else in run.js or lib/
// calls cpuUsage. Hooking those two calls gives a counting window aligned to
// the same batches without editing run.js, and it works unchanged on every
// build back to the 2026-11 releases, which is what lets the perf suite
// measure an OLD release with today's harness. Only the first window is
// metered; later ones still print their own [cpu-window] line.
//
// Pinned mode (PERF_PIN=addr=0xVA,start=F0,frames=K[,out=FILE][,data=1]).
// A batch number is emulator time: a build that parks a spinning guest, or
// boots faster, reaches a different game state at batch A. The game step
// (lib/apps.js perf.logicalFrame) is guest time. Every release since
// 2026-10-05 exports set_logical_frame / get_logical_frame_count (09a8
// $th_logical_frame: a marker op at the step's block entry, one counter bump
// per step, no other cost), so this preload arms the marker itself on the main
// instance and wraps that instance's `run` export -- the shape
// lib/batch-clock.js wrapInstance already gives run.js. After each outermost
// run() it reads the step count: the window opens on the first exit with
// count >= F0 and closes on the first exit with count >= F0+K. Edges are
// run()-granular, so the exact steps counted are reported and the per-step
// metric divides by them. `data=1` also hashes the EXE's writable sections in
// guest memory at both edges (guest-visible state, no emulator layout). The
// result is one `[perf-pin] {...}` JSON line on stdout and, with out=FILE, the
// same object in FILE; exit=1 ends the process when the window closes;
// trace=FILE appends `runs steps blocks` whenever the
// step count moves (to choose F0). --cpu-window is ignored in this mode.
const { isMainThread } = require('worker_threads');

function parsePin(spec) {
  const o = {};
  for (const kv of String(spec).split(',')) {
    const i = kv.indexOf('=');
    if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
  }
  const addr = Number(o.addr) >>> 0;
  const start = Number(o.start);
  const frames = Number(o.frames);
  if (!addr || !(start >= 0) || !(frames > 0)) throw new Error(`PERF_PIN needs addr=0xVA,start=F0,frames=K (got ${spec})`);
  return { addr, start, frames, out: o.out || '', data: o.data === '1', trace: o.trace || '', dump: o.dump || '', exit: o.exit === '1' };
}

// Writable, initialised-or-not sections of the main image (IMAGE_SCN_MEM_WRITE),
// read through the pinned direct window: wasm = guest - image_base + GUEST_BASE.
function dataDigest(exports, memory, dumpPath) {
  const crypto = require('crypto');
  const imageBase = exports.get_image_base() >>> 0;
  const guestBase = exports.get_guest_base ? exports.get_guest_base() >>> 0 : 0x12000;
  const u8 = new Uint8Array(memory.buffer);
  const w = g => (g - imageBase + guestBase) >>> 0;
  const dv = new DataView(memory.buffer);
  const peOff = dv.getUint32(w(imageBase) + 0x3c, true);
  const pe = w(imageBase) + peOff;
  if (dv.getUint32(pe, true) !== 0x4550) return null;
  const nsec = dv.getUint16(pe + 6, true);
  const optSize = dv.getUint16(pe + 20, true);
  const h = crypto.createHash('sha256');
  let bytes = 0;
  const parts = [];
  for (let i = 0; i < nsec; i++) {
    const s = pe + 24 + optSize + i * 40;
    const vsize = dv.getUint32(s + 8, true), rva = dv.getUint32(s + 12, true), ch = dv.getUint32(s + 36, true);
    if (!(ch & 0x80000000)) continue;
    const at = w(imageBase + rva);
    const sec = u8.slice(at, at + vsize);
    h.update(sec);
    bytes += vsize;
    if (dumpPath) parts.push({ va: imageBase + rva, sec });
  }
  // dump=PREFIX: PREFIX.<edge>.bin holds, per section, u32 VA + u32 length + bytes.
  if (dumpPath) {
    const hdr = sec => { const b = Buffer.alloc(8); b.writeUInt32LE(sec.va, 0); b.writeUInt32LE(sec.sec.length, 4); return b; };
    require('fs').writeFileSync(dumpPath, Buffer.concat(parts.flatMap(x => [hdr(x), Buffer.from(x.sec)])));
  }
  return { sha: h.digest('hex').slice(0, 16), bytes };
}

function installPin(pin, perfWindow) {
  const fs = require('fs');
  let memory = null;
  let main = null;
  const result = { mode: 'pin', addr: `0x${pin.addr.toString(16)}`, start: pin.start, frames: pin.frames,
    armed: 0, opened: false, closed: false };
  const now = () => process.cpuUsage();
  let open = null;

  const finish = () => {
    if (result.reported) return;
    result.reported = true;
    if (main) { result.runs = main.runs; result.stepsAtExit = steps(); }
    const line = JSON.stringify(result);
    process.stdout.write(`[perf-pin] ${line}\n`);
    if (pin.out) fs.writeFileSync(pin.out, `${line}\n`);
  };
  process.on('exit', finish);

  const edge = (ex, which) => {
    const e = { runs: main.runs, frames: steps() };
    if (ex.get_blocks_now) e.blocks = ex.get_blocks_now() >>> 0;
    if (ex.get_api_calls) e.apiCalls = instances.reduce((n, x) => n + (x.get_api_calls ? x.get_api_calls() >>> 0 : 0), 0);
    if (pin.data && memory) e.data = dataDigest(ex, memory, pin.dump ? `${pin.dump}.${which}.bin` : '');
    result[which] = e;
    return e;
  };

  let lastTraced = -1;
  const check = ex => {
    const n = steps();
    if (pin.trace && n !== lastTraced) {
      lastTraced = n;
      fs.appendFileSync(pin.trace, `${main.runs} ${n} ${ex.get_blocks_now ? ex.get_blocks_now() >>> 0 : ''}\n`);
    }
    if (!result.opened && n >= pin.start) {
      edge(ex, 'open');
      result.opened = true;
      open = { cpu: now(), wall: performance.now() };
      perfWindow.enable();
    } else if (result.opened && !result.closed && n >= pin.start + pin.frames) {
      perfWindow.disable();
      const cpu = process.cpuUsage(open.cpu);
      const e = edge(ex, 'close');
      result.closed = true;
      result.userMs = cpu.user / 1000;
      result.sysMs = cpu.system / 1000;
      result.wallMs = performance.now() - open.wall;
      result.framesCounted = e.frames - result.open.frames;
      if (e.blocks !== undefined) result.blocks = (e.blocks - result.open.blocks) >>> 0;
      if (e.apiCalls !== undefined) result.apiCalls = (e.apiCalls - result.open.apiCalls) >>> 0;
      finish();
      // exit=1: nothing after the window is measured, so do not run on to
      // --max-batches (a pinned job would otherwise pay the tail every rep).
      if (pin.exit) process.exit(0);
    }
  };

  // Every instance that can run guest code counts its own steps (each guest
  // thread has one); the window reads their sum.
  const instances = [];
  const steps = () => instances.reduce((n, ex) => n + (ex.get_logical_frame_count() >>> 0), 0);
  const arm = native => {
    if (!native || typeof native.run !== 'function' || !native.set_logical_frame) return false;
    native.set_logical_frame(pin.addr, 0);
    instances.push(native);
    result.armed = instances.length;
    return true;
  };
  const wrap = instance => {
    const native = instance.exports;
    if (main || !arm(native)) return instance;
    main = { runs: 0, depth: 0 };
    const exports = {};
    for (const [name, value] of Object.entries(native)) exports[name] = value;
    exports.run = (...args) => {
      main.depth++;
      try { return native.run(...args); } finally {
        if (--main.depth === 0) { main.runs++; check(native); }
      }
    };
    return { exports };
  };
  const OrigInstance = WebAssembly.Instance;
  WebAssembly.Instance = function Instance(module, imports) {
    const inst = new OrigInstance(module, imports);
    if (main) arm(inst.exports);
    return inst;
  };
  WebAssembly.Instance.prototype = OrigInstance.prototype;

  const origInstantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = async function instantiate(source, imports) {
    const r = await origInstantiate.call(WebAssembly, source, imports);
    if (!main && imports && imports.host && imports.host.memory) memory = imports.host.memory;
    if (r && r.instance) return { module: r.module, instance: wrap(r.instance) };
    return wrap(r);
  };
}

if (isMainThread && process.env.PERF_PIN) {
  installPin(parsePin(process.env.PERF_PIN), require('./perf-window.cjs'));
} else if (isMainThread && process.env.PERF_SUITE_CTL) {
  const perfWindow = require('./perf-window.cjs');
  const cpuUsage = process.cpuUsage.bind(process);
  let state = 'idle';
  process.cpuUsage = function cpuUsageWithPerfWindow(previous) {
    if (previous === undefined && state === 'idle') {
      state = 'open';
      perfWindow.enable();
      return cpuUsage();
    }
    if (previous !== undefined && state === 'open') {
      const delta = cpuUsage(previous);
      perfWindow.disable();
      state = 'closed';
      return delta;
    }
    return cpuUsage(previous);
  };
}

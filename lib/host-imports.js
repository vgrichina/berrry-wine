// Shared host imports for wine-assembly WASM instantiation.
// All runners (host.js, test/run.js, tools/render-png.js) use this.
// Real GDI with a canvas backend — the browser's canvas, or the pure-JS
// surface in lib/raster-canvas.js when headless.
//
// Usage:
//   const base = createHostImports({ getMemory, renderer, resourceJson, onExit });
//   base.host.log = (ptr, len) => { ... };  // override as needed
//   const { instance } = await WebAssembly.instantiate(wasm, { host: base.host });

// The browser supplies a real Path2D. Node does not need one: the region model
// below stores geometry as rectangle bands, and the only consumer -- the
// compositor masking a shaped window -- reads `rgn.rects`, never a path. So
// rather than pull in a native canvas for a type we do not draw with, record
// the rectangles and keep them inspectable. (Do NOT downgrade this to a no-op
// stub; an earlier one made clips collapse silently, which is how mspaint came
// to render a blank back-canvas while every GDI call reported success.)
if (typeof globalThis.Path2D === 'undefined') {
  globalThis.Path2D = class Path2D {
    constructor() { this.rects = []; }
    rect(x, y, w, h) { this.rects.push({ x, y, w, h }); }
    addPath(p) { if (p && p.rects) this.rects.push(...p.rects); }
    moveTo() {} lineTo() {} ellipse() {} closePath() {}
  };
}
// The fixed memory map, generated from the `region.declare-fixed` forms in
// src/00-regions.wat (docs/watx-region-safety-design.md §6). The eleven g2w
// translations below each held their own copy of $GUEST_BASE; they read it now.
// In the browser it arrives as the global lib/region-map.generated.js installs,
// which index.html must load before this file.
var _regionMap = typeof require !== 'undefined' ? require('./region-map.generated')
  : (typeof self !== 'undefined' ? self.RegionMap : globalThis.RegionMap);
var _mu1 = typeof require !== 'undefined' ? require('./mem-utils') : (typeof window !== 'undefined' && window.memUtils || {});
var _dib = typeof require !== 'undefined' ? require('./dib') : new Proxy({}, { get: (_, k) => (typeof window !== 'undefined' && window.dibLib && window.dibLib[k]) });
var _gdiSurface = typeof require !== 'undefined' ? require('./gdi-surface') : (typeof window !== 'undefined' && window.gdiSurfaceLib || {});
var _renderObservation = typeof require !== 'undefined' ? require('./render-worker') : globalThis.RenderWorker;
var _traceFmt = typeof require !== 'undefined' ? require('./api-format') : (typeof window !== 'undefined' && window.apiFormat || null);
// The audio half. In the browser it is a plain classic script, so its factory
// arrives as a global rather than through an export object.
var _hostAudio = typeof require !== 'undefined' ? require('./host-audio') : { createAudioHost: createAudioHost };
var _hostWindow = typeof require !== 'undefined' ? require('./host-window') : { createWindowHost: createWindowHost };
// Glide carries no JS state: src/09a8h-glide.wat lowers every call to GPU
// stream v2 records, drained by the API-neutral bridge with api 'glide'.
var _gpuStreamHost = typeof require !== 'undefined' ? require('./gpu-stream-host')
  : (typeof globalThis !== 'undefined' ? globalThis.GpuStreamHost : null);
var _d3dimHost = typeof require !== 'undefined' ? require('./d3dim-host')
  : (typeof globalThis !== 'undefined' ? globalThis.D3DIMHost : null);
// GpsRing.api word index and API tags, for routing gpu_stream_kick. Resolved
// lazily: a guest-thread Worker loads this file but serves the kick itself.
var _gpsApiWord = function() {
  var G = typeof require !== 'undefined' ? require('./gpu-stream.generated')
    : (typeof globalThis !== 'undefined' ? globalThis.GpuStreamGenerated : null);
  if (!G) throw new Error('gpu-stream.generated.js is not loaded');
  var f = G.LAYOUTS.GpsRing.fields.find(function(x) { return x.name === 'api'; });
  _gpsApiWord = function() {
    return { word: f.offset >> 2, glide: G.CONST.API_GLIDE, d3dim: G.CONST.API_D3DIM };
  };
  return _gpsApiWord();
};
var _glCommandStream = typeof require !== 'undefined' ? require('./gl-command-stream')
  : (typeof globalThis !== 'undefined' ? globalThis.GLCommandStream : null);
var _resourcesIcon = typeof require !== 'undefined' ? require('./resources-icon')
  : (typeof globalThis !== 'undefined'
    ? { createIconResourceExtractor: globalThis.createIconResourceExtractor } : null);
var _sharedHeapAuthority = typeof require !== 'undefined' ? require('./shared-heap') : globalThis.SharedHeapAuthority;

// A TextDecoder is stateless for our use and safe to share; constructing one
// per decoded string is pure per-call garbage on a path that runs once per
// drawn string.
var _textDecoder = new TextDecoder();

// CURSOR_TABLE's uploaded flag belongs to the guest process's shared memory.
// Cooperative thread import scopes must find the same encoded image when WAT
// subsequently sends only its handle. Weak keys keep this cache from owning
// retired guest memory; values contain only CSS strings, never guest views.
const _builtCursorCssByMemory = new WeakMap();

// Definition-owned membership only: callers cannot register replacement imports.
// This empty default has no reads, writes or callbacks, including guest state.
const _emptyApiExitCallbacks = new WeakSet();
function isMaintainedEmptyApiExit(fn, name) {
  return name === 'log_api_exit' && _emptyApiExitCallbacks.has(fn);
}
const _emptyLogCallbacks = new WeakSet();
function isMaintainedEmptyLog(fn, name) {
  return name === 'log' && _emptyLogCallbacks.has(fn);
}

// --fault-null's per-EIP census: eip -> {count, low, high} over the addresses
// that EIP reached for. Module-level on purpose, so worker-thread instances --
// which build their own import table -- accumulate into the same picture the
// main thread does. Print it with reportUnmappedFaults() at exit.
var UNMAPPED_FAULTS_PER_EIP = 64;
var unmappedFaults = new Map();

// Print the census at exit, registered on the first fault rather than at load,
// so a host that never arms --fault-null never installs a hook and a test that
// merely requires this module prints nothing. Registered once; reporting clears
// the census, so an explicit call and the hook cannot both print it.
var unmappedFaultsHooked = false;
function hookUnmappedFaultReport() {
  if (unmappedFaultsHooked) return;
  unmappedFaultsHooked = true;
  if (typeof process !== 'undefined' && typeof process.on === 'function')
    process.on('exit', reportUnmappedFaults);
}

function reportUnmappedFaults() {
  if (!unmappedFaults.size) return;
  var rows = Array.from(unmappedFaults, function (entry) {
    return { eip: entry[0], ...entry[1] };
  }).sort(function (a, b) { return b.count - a.count; });
  var total = rows.reduce(function (sum, row) { return sum + row.count; }, 0);
  console.log(`[fault] census: ${total} unmapped access(es) from ${rows.length} eip(s)`);
  for (var i = 0; i < rows.length && i < 32; i++) {
    var row = rows[i];
    console.log(`[fault]   eip=0x${row.eip.toString(16)} x${row.count}`
      + ` addresses 0x${row.low.toString(16)}-0x${row.high.toString(16)}`);
  }
  if (rows.length > 32) console.log(`[fault]   ... ${rows.length - 32} more eip(s)`);
  unmappedFaults.clear();
}

// Polled AT CMOS RTC. The calendar source is the same late-bound policy as
// GetLocalTime, never a read counter. Device state belongs to the process;
// worker import contexts receive this object through processSharedCtx.
// Register definitions: DS12885/DS12887 datasheet, registers A-D.
function createPolledCMOS(now) {
  // Device state is one plain object (snapshot part `clock` saves it).
  const st = { ram: new Uint8Array(128), index: 0, previous: null, frozen: null, flags: 0 };
  const ram = st.ram;
  // AT firmware configuration, in binary KiB (IBM AT Technical Reference,
  // System Board: CMOS 15h-18h). Match the legacy GlobalMemoryStatus 64 MiB
  // machine: 640 KiB below the adapter hole, 63 MiB above the first MiB.
  // These are installed sizes, not free memory or the private wasm buffer.
  ram[0x15] = 0x80; ram[0x16] = 0x02;
  ram[0x17] = 0x00; ram[0x18] = 0xfc;
  ram[0x0a] = 0x26; // oscillator running, 1024 Hz periodic flag
  ram[0x0b] = 0x02; // BCD, 24-hour, interrupts disabled
  st.previous = now();
  const encode = v => (ram[0x0b] & 4) ? v : ((Math.floor(v / 10) << 4) | (v % 10));
  function fields(ms) {
    const d = new Date(ms), h = d.getHours();
    return { 0: encode(d.getSeconds()), 2: encode(d.getMinutes()),
      4: (ram[0x0b] & 2) ? encode(h) : (encode(h % 12 || 12) | (h >= 12 ? 128 : 0)),
      6: encode(d.getDay() + 1), 7: encode(d.getDate()),
      8: encode(d.getMonth() + 1), 9: encode(d.getFullYear() % 100),
      0x32: encode(Math.floor(d.getFullYear() / 100)) };
  }
  function sample(ms) {
    if (st.previous !== null && ms > st.previous) {
      const rate = ram[0x0a] & 15;
      const hz = rate === 0 ? 0 : rate === 1 ? 256 : rate === 2 ? 128 : 32768 / 2 ** (rate - 1);
      if (hz && Math.floor(ms * hz / 1000) > Math.floor(st.previous * hz / 1000)) st.flags |= 0x40;
      if (!(ram[0x0b] & 0x80) && Math.floor(ms / 1000) > Math.floor(st.previous / 1000)) {
        st.flags |= 0x10;
        // Alarm flags latch even with IRQ disabled. Scan the latest 25 hours
        // to cover an ordinary fall-back day. This is intentionally bounded:
        // an older match across unusual long calendar jumps is not replayed.
        // No polling iteration advances the clock.
        const end = Math.floor(ms / 1000);
        const start = Math.max(Math.floor(st.previous / 1000) + 1, end - 90000);
        for (let second = start; second <= end; second++) {
          const f = fields(second * 1000);
          if ([1, 3, 5].every(a => (ram[a] & 0xc0) === 0xc0 || ram[a] === f[a - 1])) {
            st.flags |= 0x20; break;
          }
        }
      }
    }
    st.previous = ms;
  }
  return { state: st, io(port, value, write) {
    if (port === 0x70) {
      if (write) st.index = value & 255; // bit7 is the NMI mask, not an address bit
      return st.index;
    }
    if (port !== 0x71) throw new Error('CMOS: invalid port');
    const address = st.index & 127, ms = now();
    sample(ms);
    if (!write) {
      if (address === 0x0a) {
        // The host policy resolves milliseconds. Conservatively expose the
        // final millisecond as UIP; no calendar transfer occurs during it.
        return ram[address] | (!(ram[0x0b] & 0x80) && ((ms % 1000 + 1000) % 1000) >= 999 ? 128 : 0);
      }
      if (address === 0x0c) { const result = st.flags; st.flags = 0; return result; }
      if (address === 0x0d) return 0x80;
      const f = fields(st.frozen === null ? ms : st.frozen);
      return Object.hasOwn(f, address) ? f[address] : ram[address];
    }
    value &= 255;
    if (address === 0x0c || address === 0x0d) return 0; // read-only
    if (address === 0x0a) {
      if ((value & 0x70) !== 0x20) throw new Error('CMOS: oscillator stop/reset modes are not implemented');
      ram[address] = value & 0x7f; // UIP is read-only
      return 0;
    }
    if (address === 0x0b) {
      // IRQ/SQW/DSE need hardware delivery or historical DST semantics, not
      // successful writes to an inert register. Keep these modes fail-fast.
      if (value & 0x79) throw new Error('CMOS: IRQ, square wave, and automatic DST modes are not implemented');
      if (!(ram[address] & 0x80) && (value & 0x80)) st.frozen = ms;
      if (!(value & 0x80)) st.frozen = null;
      ram[address] = value;
      return 0;
    }
    if ([0, 2, 4, 6, 7, 8, 9, 0x32].includes(address)) {
      throw new Error('CMOS: calendar setting is not implemented');
    }
    ram[address] = value;
    return 0;
  } };
}

// Polled binary 8254 modes 2 and 4. Intel 231164-005, counter/read-back,
// mode-2 (rate generator) and mode-4 (software-triggered strobe) timing. IRQ
// delivery and audio synthesis are outside this device.
//
// Mode 4 (control 0xb8 on channel 2: Interstate '76 and Battlezone time a
// calibration loop with it): OUT is high after the control word; a count N is
// transferred on the next clock and counts down once; OUT is low for the one
// clock the counting element holds 0, N+1 clocks after the write; the element
// then wraps and keeps decrementing with OUT high, and nothing reloads until
// the count is written again. A rewrite while counting is transferred on the
// next clock and restarts the strobe (the gate is not a trigger in this mode).
// Clock input is elapsed monotonic milliseconds, never the calendar or the
// guest's batch clock. Reading a port does not advance time.
function createPolledPIT(now) {
  // Device state is one plain object (snapshot part `clock` saves it).
  const st = { origin: now(), tick: 0, systemControl: 0, counters: null };
  if (!Number.isFinite(st.origin)) throw new Error('PIT: non-finite monotonic clock');
  st.counters = Array.from({ length: 3 }, (_, i) => ({
    control: 0x34, access: 3, readPhase: 0, writePhase: 0, low: 0,
    latch: null, status: null, ce: 65536, reload: 65536,
    active: i === 0, gate: i !== 2, nullCount: i !== 0,
    loadAt: null, last: 0, armed: false,
  }));
  // Firmware's channel 0 rate-generator default preserves the legacy BIOS
  // tick/seed source. Other channels require programming before counting.
  // Mode 6 is the 8254's alias of mode 2 (M2 is don't-care when M1 is set).
  const modeOf = c => (c.control >> 1 & 7) === 6 ? 2 : c.control >> 1 & 7;
  function advance(c, t) {
    if (c.loadAt !== null && t >= c.loadAt) {
      c.ce = c.reload; c.active = true; c.nullCount = false;
      c.armed = modeOf(c) === 4;
      c.last = c.loadAt; c.loadAt = null;
    }
    let elapsed = t - c.last;
    c.last = t;
    if (!c.active || !c.gate || elapsed === 0) return;
    if (modeOf(c) === 4) {
      // One pass: CE sits at 0 for exactly one clock (the strobe), then wraps.
      if (c.armed && elapsed > c.ce) c.armed = false;
      c.ce = ((c.ce - elapsed) % 65536 + 65536) % 65536;
      return;
    }
    if (elapsed < c.ce) c.ce -= elapsed;
    else {
      elapsed -= c.ce;
      c.ce = c.reload - elapsed % c.reload;
      c.nullCount = false; // deferred CR -> CE at the end of the period
    }
  }
  const output = c => modeOf(c) === 4 ? (c.active && c.armed && c.ce === 0 ? 0 : 1)
    : !c.gate || !c.active || c.ce !== 1 ? 1 : 0;
  const latch = c => { if (c.latch === null) c.latch = c.ce & 65535; };
  function load(c, count) {
    count = count || 65536;
    if (count === 1 && modeOf(c) === 2) throw new Error('PIT: count 1 is illegal in mode 2');
    c.reload = count; c.nullCount = true;
    // Mode 2 takes a new count at the end of the current period; mode 4
    // takes it on the next clock even while counting.
    if (!c.active || modeOf(c) === 4) c.loadAt = st.tick + 1;
  }
  return { state: st, io(port, value, write, width = 1) {
    if (width !== 1) throw new Error('PIT: only byte I/O is implemented');
    const ms = now();
    if (!Number.isFinite(ms)) throw new Error('PIT: non-finite monotonic clock');
    // Reject backward movement by retaining the latest observed input edge.
    st.tick = Math.max(st.tick, Math.floor((ms - st.origin) * 1193182 / 1000));
    for (const c of st.counters) advance(c, st.tick);
    value &= 255;
    if (port === 0x61) {
      const c = st.counters[2];
      if (!write) return st.systemControl | (output(c) << 5);
      const gate = !!(value & 1);
      if (gate && !c.gate && modeOf(c) !== 4 && (c.active || c.loadAt !== null)) c.loadAt = st.tick + 1;
      c.gate = gate;
      st.systemControl = value & 15; // high bits are read-only status
      return 0;
    }
    if (port === 0x43) {
      if (!write) return 255; // write-only control register, floating bus
      const selected = value >>> 6;
      if (selected === 3) {
        if (value & 1) throw new Error('PIT: reserved read-back bit');
        for (let i = 0; i < 3; i++) if (value & (2 << i)) {
          const c = st.counters[i];
          if (!(value & 32)) latch(c);
          if (!(value & 16) && c.status === null)
            c.status = output(c) << 7 | (c.nullCount ? 64 : 0) | c.control;
        }
        return 0;
      }
      const c = st.counters[selected], access = value >> 4 & 3;
      if (!access) { latch(c); return 0; }
      const mode = value >> 1 & 7;
      if ((mode !== 2 && mode !== 6 && mode !== 4) || (value & 1))
        throw new Error('PIT: only binary modes 2 and 4 are implemented (control 0x' + value.toString(16) + ')');
      c.control = value & 63; c.access = access;
      c.readPhase = c.writePhase = 0; c.latch = c.status = null;
      c.active = false; c.nullCount = true; c.loadAt = null; c.armed = false;
      return 0;
    }
    if (port < 0x40 || port > 0x42) throw new Error('PIT: invalid port');
    const c = st.counters[port - 0x40];
    if (write) {
      if (c.access === 1) load(c, value);
      else if (c.access === 2) load(c, value << 8);
      else if (!c.writePhase) { c.low = value; c.writePhase = 1; }
      else { load(c, c.low | value << 8); c.writePhase = 0; }
      return 0;
    }
    if (c.status !== null) { const status = c.status; c.status = null; return status; }
    const count = c.latch === null ? c.ce & 65535 : c.latch;
    const high = c.access === 2 || (c.access === 3 && c.readPhase === 1);
    const result = high ? count >>> 8 : count & 255;
    if (c.access === 3) c.readPhase ^= 1;
    if (c.access !== 3 || !c.readPhase) c.latch = null;
    return result;
  } };
}

// Default single-process hosts share typed references across local instances of
// the same memory. Weak keys retain no memory after its host is discarded.
const _defaultProcessReferences = new WeakMap();
function createHostImports(ctx) {
  const defaultProcessTable = () => {
    const memory = ctx.getMemory();
    let table = _defaultProcessReferences.get(memory);
    if (!table) { table = { aliases: new Map(), next: 1 }; _defaultProcessReferences.set(memory, table); }
    return table;
  };
  const defaultProcessCtl = (op, pid, arg) => {
    // Snapshot sessions supply their saved guest clock; ordinary hosts use
    // monotonic real milliseconds so CPU/batch speed cannot expire the wait.
    if (op === 19) return (ctx.snapshot && ctx.guestNowMs ? ctx.guestNowMs() : performance.now()) | 0;
    const table = defaultProcessTable();
    const currentPid = (ctx.exports?.get_process_id?.() || ctx.processId || 1000) >>> 0;
    if (op === 15 || op === 16) {
      if ((pid >>> 0) !== currentPid || !currentPid) return -87;
      if ((arg >>> 0) & ~0x100641) return -50;
      if (table.next > 0xFFFF) return -4;
      const handle = 0x00E60000 | table.next++;
      table.aliases.set(handle, { access: arg >>> 0, inherit: op === 16 });
      return handle;
    }
    const entry = table.aliases.get(pid >>> 0);
    if (op === 20 || op === 21) {
      if (!entry) return -6;
      if (op === 21) {
        const mask = arg >>> 2 & 3, flags = arg & 3;
        if (mask & 1) entry.inherit = !!(flags & 1);
        if (mask & 2) entry.protectFromClose = !!(flags & 2);
      }
      return +!!entry.inherit | (+!!entry.protectFromClose << 1);
    }
    if (op === 18) {
      if ((pid >>> 0) !== 0xFFFFFFFF && !entry) return -6;
      if (entry && !(entry.access & 0x100000)) return -5;
      const state = Atomics.load(new Int32Array(ctx.getMemory(), _regionMap.BASE.INPUT_IDLE_STATE, 1), 0);
      return state & 6 || !(state & 1) ? 0 : 0x102;
    }
    if (op === 17) return entry ? 1 : -6;
    if (op >= 4 && op <= 8) {
      if (!entry) return op === 8 ? -1 : -6;
      if (op === 7) { table.aliases.delete(pid >>> 0); return 1; }
      if (op === 6) return (entry.access & arg) === arg ? 1 : -5;
      if (op === 4) return 259;
      if (op === 8) return entry.access & 0x100000 ? 0x102 : -1;
      return -50; // no default process-termination authority
    }
    return op === 3 ? -50 : -1;
  };
  // Explicit Node diagnostic only. Capture on the owning synchronous import,
  // before the CPU advances or frees a source buffer. Never enable implicitly.
  const quake2LoadObservation = ctx.quake2LoadObservation === true && typeof require === 'function'
    ? require('../tools/quake2-owning-load-witness.cjs').attach({
      getExports: () => ctx.exports || (ctx.instance && ctx.instance.exports),
      getMemory: ctx.getMemory,
      nativeWrites: ctx.quake2NativeWriteObservation === true,
    }) : null;
  if (quake2LoadObservation) ctx.quake2LoadObservationSnapshot = quake2LoadObservation.snapshot;
  // One monotonic polled PIT per virtual machine/process, never per thread.
  if (!ctx.pitTimer) ctx.pitTimer = createPolledPIT(
    () => ctx.pitNowMs ? ctx.pitNowMs() : performance.now());
  // One virtual calendar per process. Keep the original policy late-bound;
  // setting the guest clock must never alter host time or monotonic timers.
  if (!ctx.calendarClock) ctx.calendarClock = {
    offsetMs: 0,
    baseNow: () => ctx.wallNowMs ? ctx.wallNowMs() : Date.now(),
    now() { return this.baseNow() + this.offsetMs; },
  };
  if (!ctx.cmosRtc) ctx.cmosRtc = createPolledCMOS(() => ctx.calendarClock.now());
  var _readStrA = _mu1.readStrA;
  // ctx.getMemory()    -> ArrayBuffer (late-bound)
  // ctx.renderer       -> Win98Renderer instance (optional; can be getter for late binding)
  // ctx.resourceJson   -> parsed PE resources { menus, dialogs, strings, bitmaps }
  // ctx.onExit(code)   -> called on ExitProcess
  // ctx.trace          -> Set of trace categories: 'gdi', 'msg', etc. (optional)

  const readStr = (ptr, maxLen = 512) => _readStrA(ctx.getMemory(), ptr, maxLen);

  // --trace-net: one line per vln/1 frame on this process's wire. The header
  // is fixed-width, so decoding it here costs nothing and turns an opaque
  // byte blob into a readable conversation.
  const VLN_TYPES = { 1: 'SYN', 2: 'SYNACK', 3: 'DATA', 4: 'FIN', 5: 'RST' };
  const _ip4 = (v) => `${(v >>> 24) & 255}.${(v >>> 16) & 255}.${(v >>> 8) & 255}.${v & 255}`;
  const traceNet = (ctx.trace && ctx.trace.has('net')) ? (dir, bytes) => {
    if (bytes.length < 28) { console.log(`[net] ${dir} malformed ${bytes.length}B`); return; }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // DirectPlay frames share the wire (src/09d4-dplay-net.wat); lib/vlan-wire.js
    // owns their decoder, which is Node/browser-neutral.
    if (dv.getUint32(0, true) === 0x314C5044) {
      const vw = (typeof require === 'function') ? require('./vlan-wire')
        : (typeof window !== 'undefined' ? window.VlanWire : null);
      console.log(`[net] ${dir === 'send' ? '->' : '<-'} `
        + (vw ? vw.describeFrame(bytes) : `dpl ${bytes.length}B`));
      return;
    }
    const type = dv.getUint32(4, true);
    const name = VLN_TYPES[type] || `type${type}`;
    const len = dv.getUint32(24, true);
    console.log(`[net] ${dir === 'send' ? '->' : '<-'} ${name} `
      + `${_ip4(dv.getUint32(8, true))}:${dv.getUint32(12, true)} `
      + `-> ${_ip4(dv.getUint32(16, true))}:${dv.getUint32(20, true)}`
      + (len ? ` len=${len}` : ''));
  } : null;
  const readStrW = (ptr, maxLen = 512) => {
    if (!ptr) return '';
    const dv = new DataView(ctx.getMemory());
    let s = '';
    for (let i = 0; i < maxLen && ptr + i * 2 + 1 < dv.byteLength; i++) {
      const c = dv.getUint16(ptr + i * 2, true);
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const readBytesString = (ptr, len) => {
    if (!ptr || !len) return '';
    const bytes = new Uint8Array(ctx.getMemory());
    let s = '';
    const end = Math.min(bytes.length, ptr + len);
    for (let p = ptr; p < end; p++) s += String.fromCharCode(bytes[p]);
    return s;
  };
  const _trace = ctx.trace || new Set();
  const _hex = v => '0x' + (v >>> 0).toString(16);
  const DIB_BACKING_BASE = _mu1.DIB_BACKING_BASE;
  const _traceFmtCtx = () => ({
    dv: new DataView(ctx.getMemory()),
    memory: ctx.getMemory(),
    ptrSpace: 'wasm',
    hex: _hex,
  });
  const _profileNow = () => {
    if (typeof performance !== 'undefined' && performance && performance.now) return performance.now();
    return Date.now();
  };
  const _profileEvent = (name, startedAt, data) => {
    const cb = (typeof globalThis !== 'undefined' && typeof globalThis.__waProfileHostEvent === 'function')
      ? globalThis.__waProfileHostEvent
      : null;
    if (!cb || !startedAt) return;
    try {
      cb({
        name,
        elapsedMs: Math.max(0, _profileNow() - startedAt),
        threadId: ((ctx.sharedAudio || ctx).profileThreadId || ctx.threadId || 0) | 0,
        data: data || {},
      });
    } catch (_) {}
  };
  const _noteGuestFrame = (frame) => {
    // This counts what the emulated application presented, independent of
    // whether its frontend was GDI/DirectDraw or GPU-backed GL/D3D.
    if (typeof globalThis !== 'undefined' && globalThis.WinePerf) {
      globalThis.WinePerf.guestFrame();
    }
    if (ctx.onGuestFrame) ctx.onGuestFrame(frame);
    // The first frame of a kind can end an app's startup clock
    // (lib/startup-clock.js `endOn: 'firstPresent:directdraw'`).
    if (ctx.startupClockEvent) ctx.startupClockEvent('firstPresent:' + frame.kind);
  };
  // A canonical-surface flush is only a useful frame proxy for GDI programs.
  // DirectDraw/D3D can flush render targets, back buffers, textures, and the
  // primary independently inside one application frame. Once the guest has
  // issued a real DirectDraw present, count that explicit boundary instead.
  let _dxPresentationActive = false;
  // Every host, including headless tools and worker instances, must satisfy
  // the WASM import. DOM-less hosts safely return failure; the browser gets a
  // real WGL/GL frontend over the shared generic GPU backend.
  const clearGLWindowOwnership = hwnd => {
    const clear=()=> (ctx.exports || ctx.instance?.exports)?.gl_window_set_gpu_owned?.(hwnd,0);
    if(ctx.renderPublicationGuard)ctx.renderPublicationGuard(clear);else clear();
  };
  // Software GL contexts go on GPU stream v2 in a browser; a host that passes
  // ctx.glGps decides itself. Node hosts without ctx.glGps leave the instance
  // as they set it (null). There is no page switch back to the DIB path.
  const _glGpsWanted = () => ctx.glGps !== undefined ? ctx.glGps
    : typeof location !== 'undefined' ? true : null;
  // --- gl-retire: WAT owns WGL (src/09a8cw-gl-wgl.wat) ---
  // An instance's first GL record is the lone 0x10008 query; no other GL
  // record ever reaches a host. Answer: the tag 0x5747 ('WG') in the high
  // half, bit0 WAT owns contexts, bit1 glGps decided, bit2 gps on.
  const _glWatModeRecord = (memory, offset, bytes) => {
    const buffer = memory && memory.buffer ? memory.buffer : memory;
    if ((bytes >>> 0) < 8 || !buffer) return false;
    const view = new DataView(buffer, offset >>> 0, 8);
    return view.getUint32(0, true) === (bytes >>> 0) && view.getUint32(4, true) === 0x10008;
  };
  const _glWatMode = () => {
    const gps = _glGpsWanted();
    return (0x57470000 | 1 | (gps === null || gps === undefined ? 0 : 2 | (gps ? 4 : 0))) | 0;
  };
  const _glWatAnswer = (memory, offset, bytes) => {
    if (_glWatModeRecord(memory, offset, bytes)) return _glWatMode();
    throw new RangeError('OpenGL command batch reached the host; WAT owns WGL (src/09a8cw-gl-wgl.wat)');
  };
  // The shared render owner's 'd3dim'-labelled endpoint (was in
  // gl-render-host.js); lib/d3dim-render-worker.js executes software-GL
  // records for it. The label is historical: D3DIM never calls it.
  class _D3DIMRenderBridge {
    constructor(options){this.options=options;this.endpoint=null;this.closed=false;}
    call(opcode,wa,length=0){
      if(this.closed)throw new Error('D3DIM render bridge closed');
      this.endpoint ||= Promise.resolve(this.options.createRenderEndpoint({api:'d3dim',backend:this.options.backend||'software'}));
      return this.endpoint.then(async port=>{await port.ready;const result=await port.request({t:'d3dim-call',opcode,wa,length});
        if(result&&typeof result==='object'){this.stats=result.stats;this.glRenderer=result.glRenderer;return result.value|0;}return result|0;});
    }
    async close(){this.closed=true;if(this.endpoint)await (await this.endpoint).terminate();}
  }
  // --- end gl-retire ---
  // The shared render owner's software endpoint. It carries software-GL
  // draws (0x20005), texture copies (0x20006) and their fence (0x20001)
  // only: D3DIM itself is the GPU stream bridge below, on every host.
  const _sharedD3DIM = ctx.createRenderEndpoint ? new _D3DIMRenderBridge({
    createRenderEndpoint: ctx.createRenderEndpoint,
    backend: 'software',
  }) : null;
  ctx.closeD3DIMRender = () => _sharedD3DIM?.close();
  ctx.sharedD3DIM = _sharedD3DIM;
  const _guestToWasm = pointer => {
    const e = ctx.exports || (ctx.instance && ctx.instance.exports);
    return _mu1.guestToWasm(pointer, e, ctx.getMemory(), 0x400000);
  };
  // One executor hook for every GPU stream bridge, read when an executor
  // opens: the snapshot session's journal (lib/snapshot/gps-part.js).
  const _gpsWrapExecutor = (executor, bridge) =>
    typeof ctx.gpsWrapExecutor === 'function' ? ctx.gpsWrapExecutor(executor, bridge) : executor;
  // A page's per-API executor query, for a page that did not resolve it into
  // ctx itself (index.html does, through host.js getImports): the API's own
  // parameter (first of `names` given), else ?null-gpu -> 'null', else null.
  // The CLI twin is test/run.js --null-gpu. A Worker's location is its script
  // URL, which carries neither, so this is the page's choice or nothing.
  const _pageGps = (names, allowed) => {
    const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    if (!query) return null;
    for (const name of names) {
      const value = query.get(name);
      if (value === null) continue;
      if (allowed.includes(value)) return value;
      throw new Error(`?${name}=${value}: the executor is ${allowed.join(', ')}`);
    }
    return query.has('null-gpu') ? 'null' : null;
  };
  const _glideBridge = ctx.glideBridge || (_gpuStreamHost ? new _gpuStreamHost.Bridge({
    api: 'glide',
    wrapExecutor: _gpsWrapExecutor,
      // Software executor quality (exact/fast/fastest), lib/d3d9-software-backend.js.
      softwareQuality: ctx.softwareQuality,
    journalRenderEndpoint: () => typeof ctx.gpsWrapExecutor === 'function',
    getMemory: ctx.getMemory,
    getExports: () => ctx.exports || (ctx.instance && ctx.instance.exports),
    renderer: () => ctx.renderer,
    // A host may give Glide a drawable without opting GL/D3D9 into one: the
    // bridge falls back to its software rasterizer when WebGL is missing, and
    // grSstWinOpen must not fail just because no WebGL canvas exists.
    createCanvas: ctx.glideCreateCanvas || ctx.createCanvas || null,
    createRenderEndpoint: ctx.createRenderEndpoint,
    shouldUseRenderWorker: () => ctx.sharedRenderWorkerEnabled === true,
    // ?glide-gps= (its older spelling ?glide-renderer=) or ?null-gpu.
    backend: ctx.glideBackend || _pageGps(['glide-gps', 'glide-renderer'], ['webgl', 'software', 'null']) || 'webgl',
    onPresent: layer => _noteGuestFrame({ kind: 'glide', layer }),
    dumpPath: ctx.gpuStreamDump || null,
    onError: error => console.error('[Glide] ' + error.message),
  }) : null);
  ctx.glideBridge = _glideBridge;
  ctx.closeGlide = () => _glideBridge ? _glideBridge.close() : undefined;
  // A ring has ONE consumer per process (docs/gpu-stream-v2.md, Threading):
  // its executor owns every id the producer CREATEd, whichever guest thread
  // kicks. The D3DIM, GL and D3D9 bridges are lazy, so a guest thread's
  // import table cannot take a copy at spawn the way it takes glideBridge;
  // it asks the main context's factory instead (process-shared, see
  // lib/worker-imports.js). A per-thread bridge was a second executor that
  // had never seen the CREATEs: Re-Volt's loader thread failed its first
  // TARGETS with "color target 11 was never created or was released".
  // gpsProcessBridge(api, create): api 'd3dim' | 'gl' | 'd3d9'; with create
  // false it returns the existing bridge or null.
  const _processGpsBridge = typeof ctx.gpsProcessBridge === 'function' ? ctx.gpsProcessBridge : null;
  // D3DIM (DirectDraw + Direct3D 2-7) on GPU stream v2: src/09abg-d3dim-gps.wat
  // produces, this bridge consumes. Created lazily on the first D3DIM ring
  // kick, so a non-D3DIM app never builds an executor.
  let _d3dimBridge = ctx.d3dimBridge || null;
  const _d3dimBridgeNow = () => _d3dimBridge || (_processGpsBridge ? _processGpsBridge('d3dim', false) : null);
  // The executor: ctx.d3dimBackend (the CLI's, a Worker's inherited
  // choice), else the page's ?d3dim-gps= (webgl, software, null) or
  // ?null-gpu, else the page's GPU select -- Software is CPU drawing -- else
  // WebGL in a browser and software in Node. The bridge itself falls back
  // to software when WebGL cannot be created.
  const _d3dimBackend = () => {
    if (ctx.d3dimBackend) return ctx.d3dimBackend;
    const q = _pageGps(['d3dim-gps'], ['webgl', 'software', 'null']);
    if (q) return q;
    const select = typeof globalThis !== 'undefined' && globalThis.WineD3D && globalThis.WineD3D.renderer;
    if (select === 'software') return 'software';
    return typeof location !== 'undefined' ? 'webgl' : 'software';
  };
  const _d3dimGpsBridge = () => {
    if (!_d3dimBridge && _processGpsBridge) {
      _d3dimBridge = _processGpsBridge('d3dim', true);
      ctx.d3dimBridge = _d3dimBridge;
    }
    if (_d3dimBridge || !_d3dimHost) return _d3dimBridge;
    _d3dimBridge = new _d3dimHost.Bridge({
      wrapExecutor: _gpsWrapExecutor,
      // Software executor quality (exact/fast/fastest), lib/d3d9-software-backend.js.
      softwareQuality: ctx.softwareQuality,
      createNodeRenderOwner: ctx.createD3dimNodeOwner,
      journalNodeOwner: () => typeof ctx.gpsWrapExecutor === 'function',
      getMemory: ctx.getMemory,
      getExports: () => ctx.exports || (ctx.instance && ctx.instance.exports),
      renderer: () => ctx.renderer,
      createCanvas: ctx.d3dimCreateCanvas || ctx.glideCreateCanvas || ctx.createCanvas || null,
      createRenderEndpoint: ctx.createRenderEndpoint,
      shouldUseRenderWorker: () => ctx.sharedRenderWorkerEnabled === true,
      backend: _d3dimBackend(),
      acceptFrame: frame => {
        const e = ctx.exports || ctx.instance?.exports;
        if (!e?.d3dim_gps_window_present) return true;
        const win = ctx.renderer?.windows?.[frame.hwnd >>> 0];
        if (!win || (win.wasm && win.wasm.exports !== e) ||
            (ctx.processId && win.processId !== ctx.processId)) return false;
        const seq = e.d3dim_gps_window_present(frame.hwnd >>> 0, frame.rt >>> 0) >>> 0;
        return !!seq && seq === (frame.presentSeq >>> 0) &&
          (e.get_d3dim_cpu_present_seq() >>> 0) === (frame.stamp >>> 0);
      },
      // The stamp is the CPU present sequence at PRESENT: a later CPU
      // (DIB) present of the window retires this GPU layer.
      onPresent: (layer, frame) => {
        if (frame && frame.stamp !== undefined) {
          const stamp = frame.stamp >>> 0;
          layer.stale = () => {
            const e = ctx.exports || (ctx.instance && ctx.instance.exports);
            return !!_d3dimBridge?.workerAsyncError || !!_d3dimBridge?.workerClosing ||
              !!_d3dimBridge?.endpoint?.closed ||
              (!!e?.d3dim_gps_window_present && !e.d3dim_gps_window_present(frame.hwnd >>> 0, 0)) ||
              (!!(e && typeof e.get_d3dim_cpu_present_seq === 'function')
                && (e.get_d3dim_cpu_present_seq() >>> 0) !== stamp);
          };
        }
        const win = ctx.renderer?.windows?.[frame.hwnd >>> 0];
        if (win) {
          layer.d3dimWindow = win;
          layer.d3dimInstance = win.wasm;
          layer.d3dimRT = frame.rt >>> 0;
          ctx.renderer.composeD3dimPendingGdi?.(win, layer, frame.presentSeq >>> 0);
        }
        _noteGuestFrame({ kind: 'directdraw', gpu: true, layer });
      },
      dumpPath: ctx.gpuStreamDump || null,
      onError: error => console.error('[D3DIM-GPS] ' + error.message),
    });
    ctx.d3dimBridge = _d3dimBridge;
    return _d3dimBridge;
  };
  ctx.getD3dimBridge = () => _d3dimBridgeNow();
  // CPU DirectDraw scan-out shares the D3DIM consumer, but does not pass
  // through its GPU Presenter. Publish ownership only after the real copy,
  // including the consumer lifetime and selected layer/canvas identities.
  let _d3dimInputPresentation = null;
  ctx.getD3dimInputPresentation = () => _d3dimInputPresentation;
  ctx.closeD3DIMGps = () => {
    _d3dimInputPresentation = null;
    return _d3dimBridge ? _d3dimBridge.close() : undefined;
  };
  // Software GL on GPU stream v2 (src/09a8gt-gl-gps.wat): the same generic
  // bridge under the endpoint name 'gl-gps'. Lazy, like D3DIM's. The
  // executor is ctx.glGpsBackend, else the page's ?gl-gps= (software, webgl,
  // null) or ?null-gpu, else WebGL in a browser and software in Node.
  const _glGpsBackend = () => {
    if (ctx.glGpsBackend) return ctx.glGpsBackend;
    const q = _pageGps(['gl-gps'], ['software', 'webgl', 'null']);
    if (q) return q;
    // The page's GPU select (index.html, window.WineD3D.renderer) picks the
    // executor for GL as it does for Glide and D3D: Software is CPU drawing.
    const select = typeof globalThis !== 'undefined' && globalThis.WineD3D && globalThis.WineD3D.renderer;
    if (select === 'software') return 'software';
    return typeof location !== 'undefined' ? 'webgl' : 'software';
  };
  let _glGpsBridgeObj = null;
  const _glGpsBridge = () => {
    if (!_glGpsBridgeObj && _processGpsBridge) return (_glGpsBridgeObj = _processGpsBridge('gl', true));
    if (_glGpsBridgeObj) return _glGpsBridgeObj;
    const Host = typeof require !== 'undefined' ? require('./gpu-stream-host')
      : (typeof globalThis !== 'undefined' ? globalThis.GpuStreamHost : null);
    if (!Host) return null;
    _glGpsBridgeObj = new Host.Bridge({
      api: 'gl-gps',
      wrapExecutor: _gpsWrapExecutor,
      // Software executor quality (exact/fast/fastest), lib/d3d9-software-backend.js.
      softwareQuality: ctx.softwareQuality,
      journalRenderEndpoint: () => typeof ctx.gpsWrapExecutor === 'function',
      getMemory: ctx.getMemory,
      getExports: () => ctx.exports || (ctx.instance && ctx.instance.exports),
      renderer: () => ctx.renderer,
      createCanvas: ctx.glideCreateCanvas || ctx.createCanvas || null,
      createRenderEndpoint: ctx.createRenderEndpoint,
      shouldUseRenderWorker: () => ctx.sharedRenderWorkerEnabled === true,
      backend: _glGpsBackend(),
      // A run that turned the arm off presents the DIB again. Only this
      // instance's arm can say so: with the guest's main thread in a Worker
      // (browser Threads) the page instance never enabled software GL, and
      // its idle arm must not hide the producer's frames.
      onPresent: layer => {
        layer.stale = () => {
          const e = ctx.exports || (ctx.instance && ctx.instance.exports);
          return !!(e && typeof e.gl_gps_active === 'function') && !e.gl_gps_active()
            && !!(typeof e.gl_sw_enabled === 'function' && e.gl_sw_enabled());
        };
        _noteGuestFrame({ kind: 'gpu', layer });
      },
      dumpPath: ctx.gpuStreamDump || null,
      onError: error => console.error('[GL-GPS] ' + error.message),
    });
    return _glGpsBridgeObj;
  };
  ctx.getGlGpsBridge = () => _glGpsBridgeObj || (_processGpsBridge ? _processGpsBridge('gl', false) : null);
  // D3D9 / D3D8 run only on GPU stream v2 (src/09akg-d3d9-gps.wat), ring
  // api 4. The host names the executor in ctx.d3d9GpsBackend ('webgl',
  // 'software', 'null' or 'none'); otherwise a page reads ?d3d9-gps= (or
  // its ?d3d9-renderer= alias, or ?null-gpu) and defaults to WebGL, and Node defaults to
  // software. Backend 'none', a host without lib/gpu-stream-host.js, or one
  // with no canvas to present into, is a host without an executor: kick
  // answers 0 and WAT fails CreateDevice with D3DERR_NOTAVAILABLE.
  const _d3d9GpsBackend = () => {
    if (ctx.d3d9GpsBackend) return ctx.d3d9GpsBackend;
    if (typeof location === 'undefined') return 'software';
    const query = new URLSearchParams(location.search);
    return query.get('d3d9-gps') || query.get('d3d9-renderer') || (query.has('null-gpu') ? 'null' : 'webgl');
  };
  let _d3d9GpsBridgeObj = null;
  // Snapshot restore (lib/snapshot/gps-part.js) reopens a saved consumer.
  ctx.getD3d9GpsBridge = () => _d3d9GpsBridgeObj || (_processGpsBridge ? _processGpsBridge('d3d9', false) : null);
  ctx.ensureD3d9GpsBridge = () => _d3d9GpsBridge();
  ctx.ensureGlGpsBridge = () => _glGpsBridge();
  ctx.ensureD3dimGpsBridge = () => _d3dimGpsBridge();
  const _d3d9GpsBridge = () => {
    if (!_d3d9GpsBridgeObj && _processGpsBridge) return (_d3d9GpsBridgeObj = _processGpsBridge('d3d9', true));
    if (_d3d9GpsBridgeObj) return _d3d9GpsBridgeObj;
    const Host = typeof require !== 'undefined' ? require('./gpu-stream-host')
      : (typeof globalThis !== 'undefined' ? globalThis.GpuStreamHost : null);
    if (!Host) return null;
    // Nowhere to present (a bare Node harness): no executor.
    if (!ctx.glideCreateCanvas && !ctx.createCanvas && typeof document === 'undefined') return null;
    _d3d9GpsBridgeObj = new Host.Bridge({
      api: 'd3d9-gps',
      wrapExecutor: _gpsWrapExecutor,
      // Software executor quality (exact/fast/fastest), lib/d3d9-software-backend.js.
      softwareQuality: ctx.softwareQuality,
      journalRenderEndpoint: () => typeof ctx.gpsWrapExecutor === 'function',
      getMemory: ctx.getMemory,
      getExports: () => ctx.exports || (ctx.instance && ctx.instance.exports),
      renderer: () => ctx.renderer,
      createCanvas: ctx.glideCreateCanvas || ctx.createCanvas || null,
      createRenderEndpoint: ctx.createRenderEndpoint,
      shouldUseRenderWorker: () => ctx.sharedRenderWorkerEnabled === true,
      backend: _d3d9GpsBackend(),
      onPresent: layer => {
        const bridge = _d3d9GpsBridgeObj, epoch = bridge.workerEpoch;
        const endpoint = bridge.endpoint, worker = !!bridge.device?.worker;
        layer.stale = () => {
          // The page instance is idle when a CPU Worker owns the D3D9 ring.
          // Its instance-local d3d9_gps_active() is then zero even for a live
          // frame. Use the accepting render endpoint's lifetime instead.
          if (worker) return bridge.workerEpoch !== epoch || bridge.endpoint !== endpoint ||
            !endpoint || endpoint.closed || !!bridge.workerClosing ||
            !!bridge.workerAsyncError || bridge.layer !== layer;
          const e = ctx.exports || (ctx.instance && ctx.instance.exports);
          return !!(e && typeof e.d3d9_gps_active === 'function') && !e.d3d9_gps_active();
        };
        _noteGuestFrame({ kind: 'gpu', layer });
      },
      dumpPath: ctx.gpuStreamDump || null,
      onError: error => console.error('[D3D9-GPS] ' + error.message),
    });
    return _d3d9GpsBridgeObj;
  };
  ctx.getD3d9GpsBridge = () => _d3d9GpsBridgeObj || (_processGpsBridge ? _processGpsBridge('d3d9', false) : null);
  // The main context is the process's: its factory builds each consumer
  // once, with the main instance's callbacks, for every guest thread.
  if (!_processGpsBridge) {
    ctx.gpsProcessBridge = (api, create) => {
      if (api === 'd3dim') return create ? _d3dimGpsBridge() : _d3dimBridge;
      if (api === 'gl') return create ? _glGpsBridge() : _glGpsBridgeObj;
      if (api === 'd3d9') return create ? _d3d9GpsBridge() : _d3d9GpsBridgeObj;
      throw new Error(`gpsProcessBridge: unknown api ${api}`);
    };
    // Process teardown (host.js _releaseGuestMemory, before the render
    // manager stops): close every process GPU-stream bridge this context
    // built -- D3DIM, GL and D3D9 -- so each retires its executor or render
    // endpoint through its own close() instead of only being failed by the
    // render Worker's shutdown. Only the main context owns them; a guest
    // thread's table borrows them through gpsProcessBridge. Never creates one.
    ctx.closeGpsBridges = () => {
      const bridges = [_d3dimBridge, _glGpsBridgeObj, _d3d9GpsBridgeObj].filter(Boolean);
      _d3dimInputPresentation = null;
      return Promise.allSettled(bridges.map(bridge => Promise.resolve().then(() => bridge.close())))
        .then(results => {
          const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
          if (errors.length === 1) throw errors[0];
          if (errors.length) throw new AggregateError(errors, 'GPU stream bridge close failures');
          return bridges.length;
        });
    };
    // The page's GPU selects while the guest runs (index.html
    // setD3DRenderer / setSoftwareQuality, through host.js
    // setGpuRenderer): every GPU-stream bridge of this process switches its
    // executor at its next PRESENT (lib/gpu-stream-switch.js), and a bridge
    // not opened yet opens with the new choice. Resolves to one
    // { api, status, reason? } per bridge; status 'refused' means the
    // choice applies on the next launch. Final verdicts go to onSwitched.
    ctx.gpsSwitchRenderer = ({ renderer, softwareQuality } = {}) => {
      const backend = renderer === 'software' ? 'software' : renderer === 'webgl' ? 'webgl' : null;
      const request = backend ? { backend, softwareQuality } : { softwareQuality };
      // A launch that chose no executor ('null', ?null-gpu; D3D9 'none')
      // keeps it: the select names a drawing executor, not a measurement.
      const fixed = value => ['null', 'none'].includes(value);
      // Each API's effective choice, query included: a lazy bridge not built
      // yet opens with whatever ctx holds after this. (A malformed query
      // throws at that bridge's open, not here.)
      const effective = choose => { try { return choose(); } catch (_) { return null; } };
      if (backend) {
        if (!fixed(effective(_d3dimBackend))) ctx.d3dimBackend = backend;
        if (!fixed(effective(_glGpsBackend))) ctx.glGpsBackend = backend;
        if (!fixed(effective(_d3d9GpsBackend))) ctx.d3d9GpsBackend = backend;
        if (!fixed(_glideBridge ? _glideBridge.options.backend : ctx.glideBackend)) ctx.glideBackend = backend;
      }
      if (softwareQuality !== undefined) ctx.softwareQuality = softwareQuality;
      const rows = [['glide', _glideBridge], ['d3dim', _d3dimBridge], ['gl', _glGpsBridgeObj], ['d3d9', _d3d9GpsBridgeObj]];
      return Promise.all(rows.filter(([, bridge]) => bridge && typeof bridge.switchBackend === 'function').map(([api, bridge]) => {
        const opened = !!(bridge.executor || bridge.endpointReady || bridge.nodeOwner);
        // The programmable D3D9 profile told the guest what the software
        // executor's WAT shader VM accepts (src/09akg-d3d9-gps.wat
        // d3d9_profile_set): neither executor can take over the other's.
        if (api === 'd3d9' && opened && backend && _d3d9ProfileSet && (ctx.d3d9Programmable === true ||
            (typeof location !== 'undefined' && new URLSearchParams(location.search).has('d3d9-programmable'))))
          return { api, status: 'refused', reason: 'the programmable D3D9 profile was chosen for the launch executor' };
        if (backend && fixed(bridge.options.backend))
          return { api, status: 'kept', reason: `the ${bridge.options.backend} executor was chosen for this launch` };
        if (!opened) {
          if (backend) bridge.options.backend = backend;
          if (softwareQuality !== undefined) bridge.options.softwareQuality = softwareQuality;
          return { api, status: 'applied', reason: 'not opened: the first open uses it' };
        }
        if (!['webgl', 'software'].includes(bridge.options.backend || 'webgl'))
          return { api, status: 'refused', reason: `the ${bridge.options.backend} executor is not switchable` };
        bridge.options.onSwitched = verdict => {
          const row = Object.assign({ api }, verdict);
          if (typeof ctx.onGpsSwitched === 'function') ctx.onGpsSwitched(row);
        };
        return bridge.switchBackend(request).then(r => Object.assign({ api }, r),
          error => ({ api, status: 'refused', reason: String(error && error.message || error) }));
      }));
    };
  }
  // --- d3d9-retire S2: the launch profile WAT decides D3D9 caps from
  // (src/09akg-d3d9-gps.wat d3d9_profile_set), stated once before the ring's
  // first kick: bit 0 programmable opted in, bit 1 software executor.
  let _d3d9ProfileSet = false;
  const _d3d9StateProfile = () => {
    if (_d3d9ProfileSet) return;
    const e = ctx.exports || (ctx.instance && ctx.instance.exports);
    if (!e || typeof e.d3d9_profile_set !== 'function') return;
    _d3d9ProfileSet = true;
    const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    const programmable = ctx.d3d9Programmable === true || !!(query && query.has('d3d9-programmable'));
    e.d3d9_profile_set((programmable ? 1 : 0) | (_d3d9GpsBackend() === 'software' ? 2 : 0));
  };
  // --- end d3d9-retire S2
  // "<ord>" is all the dispatcher knows about an ordinal import nothing
  // resolved. Walk back from the return address to the IAT slot the guest
  // called through (`call [iat]`, or `call` to a `jmp [iat]` stub), read the
  // ordinal out of that slot's thunk, and name the DLL resolve_ordinal saw.
  const describeOrdinalCall = esp => {
    try {
      const e = ctx.exports;
      const g2w = ctx.g2w || _guestToWasm;
      const dv = new DataView(e.memory.buffer);
      const u8 = va => dv.getUint8(g2w(va));
      const u32 = va => dv.getUint32(g2w(va), true);
      const ret = u32(esp);
      let iat = 0;
      if (u8(ret - 6) === 0xFF && u8(ret - 5) === 0x15) {
        iat = u32(ret - 4);
      } else if (u8(ret - 5) === 0xE8) {
        const stub = (ret + u32(ret - 4)) >>> 0;
        if (u8(stub) === 0xFF && u8(stub + 1) === 0x25) iat = u32(stub + 2);
      }
      const byOrd = ctx._unresolvedOrdinals;
      const list = () => byOrd && byOrd.size
        ? [...byOrd].map(([o, dlls]) => [...dlls].map(d => `${d}#${o}`).join('/')).join(', ')
        : '';
      if (iat) {
        const thunk0 = u32(u32(iat));
        if (thunk0 & 0x80000000) {
          const ord = thunk0 & 0xFFFF;
          const dlls = byOrd && byOrd.get(ord);
          const who = dlls ? [...dlls].join('/') : '(unknown DLL)';
          return `${who}#${ord} via IAT 0x${(iat >>> 0).toString(16)} — ` +
            `no handler, and the DLL was not loaded as a real PE (is it mounted?)`;
        }
      }
      const all = list();
      return all ? `call site not decoded; unresolved ordinals this run: ${all}` : '';
    } catch (_) {
      return '';
    }
  };
  const _flushGLCommands = exports => {
    let result = 0;
    const e = exports || ctx.exports || (ctx.instance && ctx.instance.exports);
    if (e && e.gl_wat_stream_flush) result = e.gl_wat_stream_flush() | 0;
    return result | 0;
  };
  // Lifecycle drivers can drain before yielding or destroying an instance.
  // The WAT export itself owns reset, so successful return permits immediate
  // reuse of its linear-memory range.
  ctx.flushGLCommands = _flushGLCommands;
  const _formatHostTrace = (name, args, ret) => {
    if (!_traceFmt || !_traceFmt.formatHostCall) return null;
    try { return _traceFmt.formatHostCall(name, args, ret, _traceFmtCtx()); }
    catch (_) { return null; }
  };

  // --- Derived GDI presentations ---
  // Thread workers share derived surface presentations. Fonts are not among
  // them: every face the guest can name now resolves to a bitmap strike owned
  // by WAT, so there is no host-side font table to keep in sync.
  const _sharedGdi = ctx.sharedGdi || null;
  const _regionPresentations = _sharedGdi
    ? (_sharedGdi.regionPresentations || (_sharedGdi.regionPresentations = {}))
    : {};
  const _gdiSurfacePresentations = _sharedGdi
    ? (_sharedGdi.surfacePresentations || (_sharedGdi.surfacePresentations = new Map()))
    : new Map();
  // Direct execution is sequential in this host. Worker RPC sends an explicit
  // request (including null) captured at the caller instead of consulting this
  // local context at asynchronous receipt. Neither is a pixel-version witness.
  let _owedPresentRequest = null;

  // Indexed palettes live in canonical WAT memory. GdiSurface keeps only the
  // decoded RGB tuples needed to format a browser upload, so refresh that
  // derived view immediately before it is read.
  const _refreshGdiSurfacePalette = presentation => {
    if (!presentation || !presentation.surface || presentation.surface.bpp > 8) return;
    const { surface } = presentation;
    // A null attachment must discard the decoded view of the previous
    // palette, just as creating this indexed surface without a palette does.
    if (!presentation.paletteWa || presentation.paletteCount <= 0) {
      surface.palette = null;
      surface._paletteCache.clear();
      return;
    }
    const mem = new Uint8Array(ctx.getMemory());
    const count = Math.min(presentation.paletteCount, 1 << surface.bpp);
    const directDraw = presentation.id >= 0x200000 && presentation.id < 0x300000;
    surface.palette = [];
    for (let i = 0; i < count; i++) {
      const p = presentation.paletteWa + i * 4;
      surface.palette.push(directDraw
        ? [mem[p], mem[p + 1], mem[p + 2]]
        : [mem[p + 2], mem[p + 1], mem[p]]);
    }
    surface._paletteCache.clear();
  };

  const _scheduleGdiPresentation = presentation => {
    if (!presentation || !ctx.renderer || !ctx.renderer.scheduleRepaint) return;
    if (presentation.targetHwnd) {
      const win = ctx.renderer.windows && ctx.renderer.windows[presentation.targetHwnd];
      if (win) win.clientPainted = true;
    }
    if (presentation.targetHwnd || presentation.targetDesktop || presentation.targetOverlay) {
      ctx.renderer.scheduleRepaint();
    }
  };

  // A DirectDraw surface's pixels are whichever DIB its object owns *now*.
  // gdi_surface_create rebinds storage to the DIB a present named, but the
  // pixels are read here, lazily, at composite time -- and a guest in a
  // Worker has usually flipped again by then, its next present still queued.
  // The DIB named last is then the back buffer, which right after a Flip
  // still holds the frame before last: the screen stepped N, N-1, N+1, and
  // everything that moves (Ricochet Xtreme's cursor, its balls) blinked back
  // to where it had been. Read the owner's current DIB from the DX object
  // table, which Flip updates in shared memory as it swaps.
  const _rebindDxPresentationToFront = presentation => {
    if (!presentation.directDraw) return;
    const surface = presentation.surface;
    const info = _surfaceInfo((presentation.id >>> 0) - 0x200000);
    if (!info || !info.dibWa || info.dibWa === surface.storageOffset) return;
    if (info.w !== presentation.width || info.h !== presentation.height ||
        info.pitch !== surface.stride) return;
    const mem = ctx.getMemory();
    if (info.dibWa + presentation.byteLength > mem.byteLength) return;
    if (surface.storage.buffer !== mem) surface.storage = new Uint8Array(mem);
    surface.storageOffset = info.dibWa;
    presentation.bitsWa = info.dibWa;
    surface.markDirty(0, 0, presentation.width, presentation.height);
  };

  const _flushGdiSurfacePresentation = (presentation, syncForComposite = false) => {
    if (!presentation || !presentation.surface || !presentation.canvasContext) return 0;
    const join = ctx.d3dimPublicationJoin;
    const readStamp = join?.beginRead();
    _rebindDxPresentationToFront(presentation);
    const dirty = presentation.surface.takeDirtyRect();
    if (!dirty) {
      if (syncForComposite && presentation.needsCompositeSync &&
          ctx.renderer && ctx.renderer._isNode && presentation.rawGetImageData) {
        presentation.rawGetImageData(presentation.syncX || 0, presentation.syncY || 0, 1, 1);
        presentation.needsCompositeSync = false;
      }
      return 1;
    }
    const previousVersion = presentation.canvas._waD3dimVersion;
    delete presentation.canvas._waD3dimVersion;
    try {
      _refreshGdiSurfacePalette(presentation);
      const sourceVersion = join?.find(presentation);
      // Reuse the ImageData across flushes and decode straight into it. A
      // full-surface dirty rect is ~2MB, and this path runs on every presented
      // frame: allocating an ImageData plus a staging array and copying between
      // them made a fullscreen game generate megabytes of garbage per frame,
      // which shows up as periodic GC stalls rather than a steady slowdown.
      // The size only changes when the dirty rect does, so a game redrawing the
      // same region every frame allocates nothing here after the first.
      let image = presentation.flushImage;
      if (!image || image.width !== dirty.w || image.height !== dirty.h) {
        image = presentation.canvasContext.createImageData(dirty.w, dirty.h);
        presentation.flushImage = image;
      }
      presentation.surface.rgbaRect(dirty.x, dirty.y, dirty.w, dirty.h, image.data);
      presentation.canvasContext.putImageData(image, dirty.x, dirty.y);
      if (ctx.trace && ctx.trace.has('dx')) {
        let lit = 0;
        for (let i = 0; i < image.data.length; i += 4) {
          if (image.data[i] || image.data[i + 1] || image.data[i + 2]) lit++;
        }
        console.log(`[dx] Flush   id=0x${(presentation.id >>> 0).toString(16)} ` +
          `dirty=${dirty.x},${dirty.y} ${dirty.w}x${dirty.h} litPixels=${lit} ` +
          `hwnd=0x${(presentation.targetHwnd || 0).toString(16)}`);
      }
      // A lazy cache flush is not a guest upload. gdi_surface_upload already
      // records the window's write order. In particular, restore dirties all
      // derived caches: reading an older shared GDI backing must not replace
      // that window-wide order with its own older (or absent) writeSeq.
      presentation.needsCompositeSync = !!(ctx.renderer && ctx.renderer._isNode);
      presentation.syncX = dirty.x;
      presentation.syncY = dirty.y;
      // A canvas backend may defer putImageData past an immediate
      // cross-canvas drawImage. Force any queued work visible before the Node
      // compositor consumes this presentation; browser Canvas is synchronous.
      // (The raster surface writes straight through, so this is a no-op there.)
      if (syncForComposite && ctx.renderer && ctx.renderer._isNode && presentation.rawGetImageData) {
        presentation.rawGetImageData(dirty.x, dirty.y, 1, 1);
        presentation.needsCompositeSync = false;
      }
      presentation.flushCount++;
      presentation.flushedPixels += dirty.w * dirty.h;
      // Only guest GDI uploads make this a GDI frame. GL also writes its
      // readback into canonical bits (window merge or bitmap drawable); that
      // cache flush belongs to the already counted GPU present. Keep the
      // marker per surface and consume it only after a successful flush so
      // interleaved GDI, other windows and failed uploads retain their frames.
      // DirectDraw still owns its explicit dx_trace kind-5 boundary.
      const guestUpload = presentation.pendingGuestUpload;
      presentation.pendingGuestUpload = false;
      if (guestUpload && !presentation.directDraw && !_dxPresentationActive) {
        _noteGuestFrame({ kind: 'gdi', dirty });
      }
      _invalidatePixelCache(presentation.canvas);
      join?.cache(presentation, readStamp, sourceVersion, dirty, previousVersion);
      return 1;
    } catch (_) {
      presentation.surface.markDirty(dirty.x, dirty.y, dirty.w, dirty.h);
      return 0;
    }
  };

  const _pixelCache = _sharedGdi && _sharedGdi.pixelCache ? _sharedGdi.pixelCache : new WeakMap();
  const _invalidatePixelCache = (canvas) => {
    if (canvas) _pixelCache.delete(canvas);
  };

  // A streamed (lazy) entry's `data` getter throws VfsPendingError until it
  // is materialized. Here that only means "not resident": the caller's async
  // twin (_readVfsFileAsync) materializes it.
  const _residentData = entry => {
    try { return entry && entry.data; } catch (_) { return null; }
  };
  const _readVfsFile = (path) => {
    if (!path) return null;
    if (ctx.readFile) {
      try {
        const data = ctx.readFile(path);
        if (data && data.length) return data instanceof Uint8Array ? data : new Uint8Array(data);
      } catch (_) {}
    }
    const vfs = ctx.vfs;
    if (!vfs || !vfs.files) return null;
    const candidates = [];
    try { candidates.push(vfs._resolvePath(path)); } catch (_) {}
    candidates.push(path.toLowerCase().replace(/\//g, '\\'));
    const base = path.replace(/\//g, '\\').split('\\').pop().toLowerCase();
    for (const p of candidates) {
      const data = _residentData(vfs.files.get(p));
      if (data) return data;
    }
    for (const [p, entry] of vfs.files) {
      const name = String(p).split('\\').pop();
      if (name !== base) continue;
      const data = _residentData(entry);
      if (data) return data;
    }
    return null;
  };

  // The same read for a caller that can wait. The CLI reads its VFS off a
  // real directory, so this always settles with what `_readVfsFile` already
  // returned; in the page a miss becomes an off-thread fetch (see host.js
  // `readFileAsync`) instead of a synchronous one that freezes the tab.
  const _readVfsFileAsync = (path) => {
    const now = _readVfsFile(path);
    if (now) return Promise.resolve(now);
    if (path && ctx.readFileAsync) {
      try {
        return Promise.resolve(ctx.readFileAsync(path))
          .then(d => (d && d.length ? (d instanceof Uint8Array ? d : new Uint8Array(d)) : null))
          .catch(() => null);
      } catch (_) {}
    }
    return Promise.resolve(null);
  };

  // Hang a BMP on the desktop. Split out of `set_wallpaper` so the same
  // bytes-to-desktop path serves a file that was mounted and one that had to
  // be fetched; returns the BOOL SystemParametersInfo hands back.
  const _applyWallpaper = (path, bytes, tiled) => {
    if (!bytes || bytes.length < 18 || bytes[0] !== 0x42 || bytes[1] !== 0x4D) return 0;
    let dib = null;
    try { dib = _dib.parseDIB(bytes.subarray(14)); } catch (_) { return 0; }
    if (!dib || dib.w <= 0 || dib.h <= 0 || !dib.pixels ||
        dib.pixels.length < dib.w * dib.h * 4) return 0;
    ctx.desktopWallpaper = { path, tiled: !!tiled, dib };
    const r = ctx.renderer;
    if (r && typeof r.setDesktopWallpaper === 'function') {
      return r.setDesktopWallpaper(dib, !!tiled) ? 1 : 0;
    }
    return 1;
  };

  // The mixer/voice/waveIn/MIDI/MCI half lives in lib/host-audio.js. It gets
  // the few helpers it shares with this half here; `getHost` is deferred
  // because the import map it returns into does not exist yet.
  const _audioHost = _hostAudio.createAudioHost(ctx, {
    readStr,
    readStrW,
    readVfsFile: _readVfsFile,
    readVfsFileAsync: _readVfsFileAsync,
    profileNow: _profileNow,
    profileEvent: _profileEvent,
    getHost: () => host,
  });

  const _setNearestCanvasContext = (ctx2d) => {
    if (ctx2d && 'imageSmoothingEnabled' in ctx2d) ctx2d.imageSmoothingEnabled = false;
    return ctx2d;
  };
  const _prepareNearestCanvas = (canvas) => {
    if (!canvas || !canvas.getContext || canvas._nearestCanvasWrapped) return canvas;
    const origGetContext = canvas.getContext.bind(canvas);
    canvas.getContext = (type, ...rest) => {
      const ctx2d = origGetContext(type, ...rest);
      return type === '2d' ? _setNearestCanvasContext(ctx2d) : ctx2d;
    };
    canvas._nearestCanvasWrapped = true;
    return canvas;
  };

  // Create an offscreen canvas. Must use the same implementation as
  // renderer.js's own factory: the compositor blits these onto the screen
  // canvas, and a surface from a different canvas library is not a valid
  // drawImage source for it.
  // A null here fails every gdi_surface_create, so the guest sees
  // CreateBitmap/CreateDIBSection return NULL with nothing pointing at the
  // host: UE1 Window.dll then asserts "Bitmap" and reads like a GDI bug. Say
  // why, once.
  let _offscreenFailureLogged = false;
  const _createOffscreen = (w, h) => {
    if (typeof OffscreenCanvas !== 'undefined') return _prepareNearestCanvas(new OffscreenCanvas(w, h));
    try { const { Canvas } = require('./canvas-compat'); return _prepareNearestCanvas(new Canvas(w, h)); }
    catch (e) {
      if (!_offscreenFailureLogged) {
        _offscreenFailureLogged = true;
        console.error(`[gdi] no offscreen canvas (${w}x${h}); every GDI surface create will fail: ${e && e.message}`);
      }
      return null;
    }
  };

  // DirectDraw presentation helpers inspect the canonical DX_OBJECTS table.
  // GDI never draws through a separate JS surface cache: DirectDraw HDCs are
  // bound to the native DIB by WAT and Canvas is presentation/text only.
  // Read from the generated map: $DX_OBJECTS is an ALLOCATED region since
  // wave 3, so its base is whatever the allocator chose for this build and a
  // literal here is wrong the moment any earlier region changes size.
  const DX_OBJECTS_WA = _regionMap.BASE.DX_OBJECTS;
  const DX_ENTRY_SIZE = 32;
  // Must match $DX_MAX in src/09a8-handlers-directx.wat. Apps that recycle
  // surfaces (screensavers cycling images) hand out slot numbers far above the
  // first few: scanning only the low slots loses the live primary and the
  // screen stops updating entirely.
  const DX_SLOT_COUNT = 16384;
  const _dxPresentedSignatures = new Map();
  // Pending native presents precede any later GDI paint, even if the host
  // defers uploading their pixels until capture or the next animation frame.
  const _dxPendingPresentSeq = new Map();
  // The fallback presenter used to rediscover live surfaces by walking all
  // 4,096 DX_OBJECTS entries on every dirty frame. Surface traffic already
  // crosses dx_trace for Lock/Unlock/Blt/Flip/Present, so keep those touched
  // slots as the candidate set instead. One initial census preserves surfaces
  // created before the host imports were attached; later walks are O(live).
  const _dxLiveSurfaceSlots = new Set();
  let _dxSurfaceSlotsBootstrapped = false;
  let _dxMemoryBuffer = null;
  let _dxMemoryView = null;
  let _dxExplicitPrimarySlot = -1;
  // Host allocation events give reused slots distinct lifetimes even when
  // their DIB address and geometry repeat. A startup census has no allocation
  // receipt and deliberately retains generation 0 (unknown provenance).
  const _dxAllocationGenerations = new Map();
  let _dxAllocationSequence = 0;
  let _dxFallbackCopySequence = 0;
  const _dxFallbackObservation = {
    copy: null,
    current(slot) {
      const info = _surfaceInfo(slot);
      return info && { ...info, flags: _dxView().getUint32(DX_OBJECTS_WA + (slot >>> 0) * DX_ENTRY_SIZE + 28, true), memory: ctx.getMemory(),
        allocationGeneration: _dxAllocationGenerations.get(slot) || 0 };
    },
  };
  const _cursorCssCache = new Map();
  const _readRsrcBytes = (typeId, nameId) => {
    const we = ctx.exports || (ctx.renderer && ctx.renderer.wasm && ctx.renderer.wasm.exports);
    if (!we || !we.rsrc_find_data_wa || !we.rsrc_last_size) return null;
    const ptr = we.rsrc_find_data_wa(typeId >>> 0, nameId >>> 0);
    if (!ptr) return null;
    const size = we.rsrc_last_size() >>> 0;
    if (!size) return null;
    return new Uint8Array(ctx.getMemory(), ptr, size).slice();
  };
  const _bytesToBase64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    if (typeof btoa === 'function') return btoa(s);
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    return null;
  };
  const _decodeCursorResource = (resourceId) => {
    const group = _readRsrcBytes(12, resourceId);
    if (!group || group.length < 6) return null;
    const r16 = (buf, o) => buf[o] | (buf[o + 1] << 8);
    const r32 = (buf, o) => (buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16) | (buf[o + 3] << 24)) >>> 0;
    const count = r16(group, 4);
    let best = -1;
    let bestScore = -1;
    for (let i = 0; i < count; i++) {
      const o = 6 + i * 14;
      if (o + 14 > group.length) break;
      const w = group[o] || 256;
      const h = group[o + 1] || 256;
      const bytes = r32(group, o + 8);
      const score = (w <= 32 ? 1000 + w : 512 - w) * 1000 + (h <= 32 ? h : 0) * 10 + Math.min(bytes, 999);
      if (score > bestScore) { bestScore = score; best = o; }
    }
    if (best < 0) return null;
    let hotX = r16(group, best + 4);
    let hotY = r16(group, best + 6);
    let width = group[best] || 256;
    let height = group[best + 1] || 256;
    const colorCount = group[best + 2];
    const imageId = r16(group, best + 12);
    const image = _readRsrcBytes(1, imageId);
    if (!image || !image.length) return null;
    const cursorImage = (() => {
      if (image.length < 16) return image;
      const idv = new DataView(image.buffer, image.byteOffset, image.byteLength);
      const at0 = idv.getUint32(0, true);
      const at4 = idv.getUint32(4, true);
      const isDibHeader = v => v === 12 || v === 40 || v === 52 || v === 56 || v === 108 || v === 124;
      if (isDibHeader(at4) && !isDibHeader(at0)) {
        hotX = idv.getUint16(0, true);
        hotY = idv.getUint16(2, true);
        return image.slice(4);
      }
      return image;
    })();
    if (cursorImage.length >= 16) {
      const cdv = new DataView(cursorImage.buffer, cursorImage.byteOffset, cursorImage.byteLength);
      const biSize = cdv.getUint32(0, true);
      if (biSize === 12) {
        width = cdv.getUint16(4, true);
        height = cdv.getUint16(6, true) >>> 1;
      } else if (biSize >= 40) {
        width = cdv.getInt32(4, true);
        height = Math.abs(cdv.getInt32(8, true)) >>> 1;
      }
    }
    const cur = new Uint8Array(22 + cursorImage.length);
    const dv = new DataView(cur.buffer);
    dv.setUint16(0, 0, true);              // ICONDIR.idReserved
    dv.setUint16(2, 2, true);              // ICONDIR.idType = cursor
    dv.setUint16(4, 1, true);              // ICONDIR.idCount
    cur[6] = width === 256 ? 0 : width;    // ICONDIRENTRY.bWidth
    cur[7] = height === 256 ? 0 : height;  // ICONDIRENTRY.bHeight
    cur[8] = colorCount;
    cur[9] = 0;
    dv.setUint16(10, hotX, true);          // cursor hotspot x
    dv.setUint16(12, hotY, true);          // cursor hotspot y
    dv.setUint32(14, cursorImage.length, true);  // bytes in RT_CURSOR image
    dv.setUint32(18, 22, true);            // image offset
    cur.set(cursorImage, 22);
    const b64 = _bytesToBase64(cur);
    if (!b64) return null;
    const dataUrl = `data:image/x-icon;base64,${b64}`;
    return { dataUrl, hotX, hotY };
  };
  // A cursor the guest BUILT rather than loaded. WAT composites the ICONINFO
  // planes (see $cursor_rasterize) and hands over premultiplied BGRA rows,
  // top-down; the only thing left to do here is package them as the one image
  // format a CSS cursor accepts everywhere, which is the same .cur wrapper the
  // resource path above already uses — 32-bpp with an alpha channel, so the
  // AND mask that follows is all zeros.
  const _builtCursorCss = () => {
    const memory = ctx.getMemory();
    let cache = _builtCursorCssByMemory.get(memory);
    if (!cache) { cache = new Map(); _builtCursorCssByMemory.set(memory, cache); }
    return cache;
  };
  // WebKit will not decode a `data:image/x-icon` into an <img> -- measured on
  // Safari 26.4 with tools/ios-lab/cursor-decode.html, where the same 8x8
  // image as a PNG decodes fine and both are accepted by the cursor property.
  // That matters beyond CSS: lib/touch-cursor.js paints the guest's art onto
  // the phone sprite through an <img>, so on an iPhone a .cur cursor came out
  // as nothing at all. Emit a PNG wherever a canvas exists to make one, and
  // keep the .cur wrapper for Node, which has no canvas and no sprite either.
  const _pngFromBgra = (width, height, bgra) => {
    try {
      const canvas = typeof document !== 'undefined' && document.createElement
        ? document.createElement('canvas')
        : (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : null);
      if (!canvas) return null;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx || !ctx.createImageData || !canvas.toDataURL) return null;
      const image = ctx.createImageData(width, height);
      // BGRA, top-down, alpha 0 or 255 -- so premultiplied and straight agree.
      for (let i = 0; i < width * height; i++) {
        image.data[i * 4] = bgra[i * 4 + 2];
        image.data[i * 4 + 1] = bgra[i * 4 + 1];
        image.data[i * 4 + 2] = bgra[i * 4];
        image.data[i * 4 + 3] = bgra[i * 4 + 3];
      }
      ctx.putImageData(image, 0, 0);
      return canvas.toDataURL('image/png');
    } catch (_) { return null; }
  };
  const _cursorCssFromPixels = (hcur, width, height, hotX, hotY, bgra) => {
    const key = hcur >>> 0;
    if (!width || !height || width > 256 || height > 256) return null;
    if (!bgra || bgra.length < width * height * 4) return null;
    const png = _pngFromBgra(width, height, bgra);
    if (png) {
      const pngCss = `url(${png}) ${hotX} ${hotY}, default`;
      _builtCursorCss().set(key, pngCss);
      return pngCss;
    }
    const maskStride = ((width + 31) >> 5) * 4;
    const xorSize = width * height * 4;
    const andSize = maskStride * height;
    const out = new Uint8Array(22 + 40 + xorSize + andSize);
    const dv = new DataView(out.buffer);
    dv.setUint16(2, 2, true);                    // ICONDIR.idType = cursor
    dv.setUint16(4, 1, true);                    // ICONDIR.idCount
    out[6] = width === 256 ? 0 : width;
    out[7] = height === 256 ? 0 : height;
    dv.setUint16(10, hotX, true);
    dv.setUint16(12, hotY, true);
    dv.setUint32(14, 40 + xorSize + andSize, true);
    dv.setUint32(18, 22, true);
    dv.setUint32(22, 40, true);                  // biSize
    dv.setInt32(26, width, true);                // biWidth
    dv.setInt32(30, height * 2, true);           // biHeight: colour + mask
    dv.setUint16(34, 1, true);                   // biPlanes
    dv.setUint16(36, 32, true);                  // biBitCount
    dv.setUint32(42, xorSize + andSize, true);   // biSizeImage
    // DIB rows run bottom-up; WAT composited top-down.
    for (let y = 0; y < height; y++) {
      const src = y * width * 4;
      const dst = 62 + (height - 1 - y) * width * 4;
      out.set(bgra.subarray(src, src + width * 4), dst);
    }
    const b64 = _bytesToBase64(out);
    if (!b64) return null;
    const css = `url(data:image/x-icon;base64,${b64}) ${hotX} ${hotY}, default`;
    _builtCursorCss().set(key, css);
    return css;
  };
  const _builtCursorCssFor = (hcur) => _builtCursorCss().get(hcur >>> 0) || null;
  const _cursorCssForHandle = (hcur) => {
    const built = _builtCursorCssFor(hcur);
    if (built) return built;
    const id = hcur & 0xFFFF;
    if (_cursorCssCache.has(id)) return _cursorCssCache.get(id);
    const cur = _decodeCursorResource(id);
    const css = cur ? `url(${cur.dataUrl}) ${cur.hotX} ${cur.hotY}, default` : null;
    _cursorCssCache.set(id, css);
    return css;
  };
  const _dxView = () => {
    const mem = ctx.getMemory && ctx.getMemory();
    if (!mem) return null;
    if (mem !== _dxMemoryBuffer) {
      _dxMemoryBuffer = mem;
      _dxMemoryView = new DataView(mem);
    }
    return _dxMemoryView;
  };

  // Read surface fields from DX_OBJECTS entry. Returns null if slot is not a surface.
  const _surfaceInfo = (slot, dv = _dxView()) => {
    slot >>>= 0;
    if (!dv || slot >= DX_SLOT_COUNT) return null;
    const entry = DX_OBJECTS_WA + slot * DX_ENTRY_SIZE;
    const type = dv.getUint32(entry, true);
    if (type !== 2) return null; // 2 = DDSurface
    return {
      slot,
      w: dv.getUint16(entry + 12, true),
      h: dv.getUint16(entry + 14, true),
      bpp: dv.getUint16(entry + 16, true),
      pitch: dv.getUint16(entry + 18, true),
      dibWa: dv.getUint32(entry + 20, true),
    };
  };

  const _noteDxSurfaceSlot = (slot) => {
    slot >>>= 0;
    if (slot < DX_SLOT_COUNT) _dxLiveSurfaceSlots.add(slot);
  };

  const _noteDxSurfaceTraffic = (kind, slot, relatedSlot) => {
    // Kinds 1/2 are Lock/Unlock, 3/11/12/14 are Blt variants, 5 is Present,
    // 6 is Flip and 13 is ColorFill. Other trace records carry primitive,
    // palette or execute-buffer ids rather than DDSurface slots.
    if (kind === 21) {
      if ((relatedSlot | 0) === 2) {
        _noteDxSurfaceSlot(slot);
        _dxAllocationGenerations.set(slot >>> 0, ++_dxAllocationSequence);
      } // DDSurface allocation
      return;
    }
    if (kind === 30) {
      // A frame end the present cap governed ($present_pace): slot = the
      // wait it asked for (ms), relatedSlot = the guest ms it decided at.
      if (typeof globalThis !== 'undefined' && globalThis.WinePerf
          && typeof globalThis.WinePerf.pacedFrame === 'function') {
        globalThis.WinePerf.pacedFrame(slot >>> 0, relatedSlot >>> 0);
      }
      return;
    }
    if (kind === 22) {
      slot >>>= 0;
      // ReleaseDC does not destroy the surface. Retire its retained derived
      // canvas only when the actual DDSurface goes away.
      if (slot < DX_SLOT_COUNT) host.gdi_surface_delete(0x200000 + slot);
      _dxLiveSurfaceSlots.delete(slot);
      _dxAllocationGenerations.delete(slot);
      _dxPresentedSignatures.delete(slot);
      _dxPendingPresentSeq.delete(slot);
      if (_dxExplicitPrimarySlot === slot) _dxExplicitPrimarySlot = -1;
      return;
    }
    if (kind === 1 || kind === 2 || kind === 3 || kind === 5 || kind === 6 ||
        kind === 11 || kind === 12 || kind === 13 || kind === 14) {
      _noteDxSurfaceSlot(slot);
    }
    if (kind === 3 || kind === 6 || kind === 11 || kind === 12 || kind === 14) {
      _noteDxSurfaceSlot(relatedSlot);
    }
  };

  const _getPrimaryPalWa = () => {
    const e = ctx.exports;
    if (e && e.get_dx_display_palette_wa) return e.get_dx_display_palette_wa() >>> 0;
    if (e && e.get_dx_primary_pal_wa) return e.get_dx_primary_pal_wa() >>> 0;
    return 0;
  };

  const _dxSurfaceContentScore = (surface) => {
    if (!surface || !surface.dibWa || !surface.w || !surface.h || !surface.pitch) {
      return { colors: 0, nonZero: 0, total: 0 };
    }
    const colors = new Set();
    let nonZero = 0;
    let total = 0;
    try {
      const mem = new Uint8Array(ctx.getMemory());
      const palWa = surface.bpp === 8 ? _getPrimaryPalWa() : 0;
      const step = Math.max(1, Math.ceil(Math.sqrt((surface.w * surface.h) / 2048)));
      for (let y = 0; y < surface.h; y += step) {
        const srcRow = surface.dibWa + y * surface.pitch;
        for (let x = 0; x < surface.w; x += step) {
          let key = 0;
          if (surface.bpp === 8) {
            const idx = mem[srcRow + x] || 0;
            if (palWa) {
              const pi = palWa + idx * 4;
              key = ((mem[pi] || 0) << 16) | ((mem[pi + 1] || 0) << 8) | (mem[pi + 2] || 0);
            } else {
              key = idx;
            }
          } else if (surface.bpp === 16) {
            key = (mem[srcRow + x * 2] || 0) | ((mem[srcRow + x * 2 + 1] || 0) << 8);
          } else if (surface.bpp === 24) {
            const pi = srcRow + x * 3;
            key = ((mem[pi + 2] || 0) << 16) | ((mem[pi + 1] || 0) << 8) | (mem[pi] || 0);
          } else if (surface.bpp === 32) {
            const pi = srcRow + x * 4;
            key = ((mem[pi + 2] || 0) << 16) | ((mem[pi + 1] || 0) << 8) | (mem[pi] || 0);
          }
          colors.add(key >>> 0);
          if (key !== 0) nonZero++;
          total++;
        }
      }
    } catch (_) {}
    return { colors: colors.size, nonZero, total };
  };

  const _chooseDxPresentationSurface = (primary, offscreen) => {
    const scored = (surface) => ({ surface, score: _dxSurfaceContentScore(surface) });
    const useful = (item) => item && item.score.nonZero > 0;
    const bestByDiversity = (items) => items
      .filter(useful)
      .sort((a, b) =>
        (b.score.colors - a.score.colors) ||
        (b.score.nonZero - a.score.nonZero))[0] || null;

    const primaryCandidates = primary.map(scored);
    const offscreenCandidates = offscreen
      .filter(s => s.w >= 320 && s.h >= 200)
      .map(scored);
    const bestPrimary = bestByDiversity(primaryCandidates);
    const bestOffscreen = bestByDiversity(offscreenCandidates);

    if (!bestPrimary) {
      for (const p of primary) {
        const matching = bestByDiversity(offscreenCandidates.filter(item =>
          item.surface.w === p.w &&
          item.surface.h === p.h &&
          item.surface.bpp === p.bpp));
        if (matching) return matching.surface;
      }
      return bestOffscreen ? bestOffscreen.surface : null;
    }

    if (bestOffscreen &&
        bestOffscreen.score.colors >= 16 &&
        bestOffscreen.score.colors >= Math.max(bestPrimary.score.colors + 8, bestPrimary.score.colors * 4)) {
      return bestOffscreen.surface;
    }

    return bestPrimary.surface;
  };

  const _noteDxPresent = (slot) => {
    _noteDxSurfaceSlot(slot);
    const info = _surfaceInfo(slot);
    if (!info || !info.dibWa || !info.w || !info.h) return;
    try {
      const flags = new DataView(ctx.getMemory()).getUint32(DX_OBJECTS_WA + (slot >>> 0) * DX_ENTRY_SIZE + 28, true);
      if (flags & 1) {
        _dxExplicitPrimarySlot = slot >>> 0;
        if (ctx.renderer?.nextSurfaceWriteSeq) {
          _dxPendingPresentSeq.set(slot >>> 0, ctx.renderer.nextSurfaceWriteSeq());
        }
      }
    } catch (_) {}
  };

  const _surfacePresentSignature = (surface) => {
    if (!surface || !surface.dibWa || !surface.bytes) return '';
    let h = 2166136261 >>> 0;
    const mix = (v) => {
      h ^= v & 0xFF;
      h = Math.imul(h, 16777619) >>> 0;
    };
    try {
      const mem = new Uint8Array(ctx.getMemory());
      const step = Math.max(1, surface.pitch >>> 2);
      for (let i = 0; i < surface.bytes; i += step) mix(mem[surface.dibWa + i]);
      mix(mem[surface.dibWa + surface.bytes - 1]);
      const palWa = surface.bpp === 8 ? _getPrimaryPalWa() : 0;
      if (palWa) {
        for (let i = 0; i < 1024; i += 16) {
          mix(mem[palWa + i]);
          mix(mem[palWa + i + 1]);
          mix(mem[palWa + i + 2]);
        }
      }
    } catch (_) {}
    const generation = ctx.exports?.d3dim_gps_dib_cpu_generation?.(surface.slot, surface.dibWa) ?? -1;
    return `${surface.slot}:${_dxAllocationGenerations.get(surface.slot) || 0}:${surface.dibWa}:${surface.w}x${surface.h}:${surface.bpp}:${generation}:${h}`;
  };

  // Presenting a DX frame is the one place we touch every pixel of the screen
  // on every flip, so both halves of it used to be wasteful: a fresh
  // ImageData per present (2.7MB for a 940x732 primary, thrown away
  // immediately) and a byte-at-a-time fill that re-tested the surface's bpp
  // inside the inner loop. dx_boids spent 16% of its main thread in here.
  // One buffer per surface size, reused across frames, and one 32-bit store
  // per pixel instead of four 8-bit ones.
  let _dxPresentImg = null;
  let _dxPresentU32 = null;
  const _dxPresentImage = (targetCtx, w, h) => {
    if (!_dxPresentImg || _dxPresentImg.width !== w || _dxPresentImg.height !== h) {
      _dxPresentImg = targetCtx.createImageData(w, h);
      _dxPresentU32 = new Uint32Array(_dxPresentImg.data.buffer);
    }
    return _dxPresentImg;
  };
  // Exactly the expressions the per-pixel branches used, tabulated: 5- and
  // 6-bit channels widened to 8 with the same truncation, so a 16bpp frame
  // still produces byte-identical pixels.
  const _rgb5to8 = new Uint8Array(32);
  const _rgb6to8 = new Uint8Array(64);
  for (let i = 0; i < 32; i++) _rgb5to8[i] = i * 255 / 31 | 0;
  for (let i = 0; i < 64; i++) _rgb6to8[i] = i * 255 / 63 | 0;
  // The same widening for a whole RGB565 word, so a 16bpp pixel is one load
  // from guest memory and one from this table -- the upload is the page's
  // largest per-frame cost on a 16bpp DirectDraw game (Moorhuhn 2: ~2ms a
  // frame in Safari). Built on first use: 256KB nobody else needs.
  let _rgb565to32 = null;
  const _rgb565Table = () => {
    if (!_rgb565to32) {
      _rgb565to32 = new Uint32Array(65536);
      for (let px = 0; px < 65536; px++) {
        _rgb565to32[px] = (0xFF000000
          | (_rgb5to8[px & 0x1F] << 16)
          | (_rgb6to8[(px >> 5) & 0x3F] << 8)
          | _rgb5to8[(px >> 11) & 0x1F]) >>> 0;
      }
    }
    return _rgb565to32;
  };
  // An 8bpp frame's palette as canvas words, rebuilt per upload (256 entries
  // against 300K pixels) so the pixel loop does one table load, not three.
  const _dxPal32 = new Uint32Array(256);

  const _presentDxSurfaceToMainWindow = (surface, policy = null) => {
    const e = ctx.exports;
    if (!e || !e.get_main_hwnd || !surface || !surface.dibWa) return 0;
    // get_dx_present_hwnd falls back to the shared window table when this
    // instance's own $main_hwnd is 0 -- an app whose window was created on a
    // worker thread (Liquid War's Allegro window is made on T1) otherwise has
    // no presentation target at all here, and every frame is dropped.
    const hwnd = (typeof e.get_dx_present_hwnd === 'function'
      ? e.get_dx_present_hwnd() : e.get_main_hwnd()) >>> 0;
    if (!hwnd) return 0;

    if (ctx.renderer && ctx.renderer.getWindowCanvas) {
      const win = ctx.renderer.windows && ctx.renderer.windows[hwnd];
      const exclusiveHwnd = (typeof e.get_dx_exclusive_hwnd === 'function')
        ? e.get_dx_exclusive_hwnd() >>> 0 : 0;
      // A complete exclusive DX layer does not use the GDI backing canvas.
      // Preparing that canvas queries native client screen coordinates and
      // writes host rectangle scratch before the source pixels are decoded.
      // Defer that unrelated preparation to the actual GDI fallback. Keep
      // all coordinate exports conservatively observed when they do run.
      const directLayer = !!win && exclusiveHwnd === hwnd;
      let wc = directLayer ? null : ctx.renderer.getWindowCanvas(hwnd);
      if (directLayer || (wc && wc.ctx)) {
        const mem = new Uint8Array(ctx.getMemory());
        //
        // Two kinds of surface arrive here and they use different coordinates.
        // A DirectDraw primary *is* the screen, so surface pixel (0,0) is
        // screen (0,0). A windowed Direct3D9 render target holds its device
        // window's client area, so surface (0,0) is that window's client
        // origin -- get_d3d9_windowed_hwnd names the window when that is the
        // case. Place the surface on screen at (sox,soy), intersect it with
        // the main window's client rect, and translate the survivor into
        // window-local layer coordinates.
        //
        // A windowed (non-exclusive) app owns only its client area: the
        // caption, border and menu bar beside it belong to us, and presenting
        // the whole surface over the window erased all of it -- dx_tunnel and
        // dx_twist lost their chrome to a 640x480 frame layer.
        let sox = 0;
        let soy = 0;
        const devHwnd = (typeof e.get_d3d9_windowed_hwnd === 'function')
          ? e.get_d3d9_windowed_hwnd() >>> 0 : 0;
        if (devHwnd && typeof e.wnd_client_screen_x === 'function' &&
            typeof e.wnd_client_screen_y === 'function') {
          sox = e.wnd_client_screen_x(devHwnd) | 0;
          soy = e.wnd_client_screen_y(devHwnd) | 0;
        }
        let clientClip = null;
        let clipped = false;
        if (win && exclusiveHwnd !== hwnd &&
            typeof ctx.renderer._computeClientRect === 'function') {
          ctx.renderer._computeClientRect(win);
          const cr = win.clientRect;
          if (cr && cr.w > 0 && cr.h > 0) {
            // clientRect is already in screen coordinates -- every branch of
            // renderer._computeClientRect adds the window origin -- so it
            // intersects the surface's screen rect directly. Adding win.x/win.y
            // to it again counted the origin twice; that was invisible to the
            // fullscreen-at-0,0 apps this clip was written for, but Pawn sits
            // at 350,100 and the doubled offset pushed its clip off the right
            // edge of a 640x480 primary (width clamped to 0, so the whole
            // surface was blitted at the window origin and erased the chrome)
            // and to 704,242 on a 1024x768 one (a black rect beside the board).
            const x0 = Math.max(cr.x | 0, sox);
            const y0 = Math.max(cr.y | 0, soy);
            const x1 = Math.min((cr.x | 0) + (cr.w | 0), sox + surface.w);
            const y1 = Math.min((cr.y | 0) + (cr.h | 0), soy + surface.h);
            const coversWindow = x0 === sox && y0 === soy &&
              x1 - x0 === surface.w && y1 - y0 === surface.h &&
              sox === (win.x | 0) && soy === (win.y | 0);
            if (!coversWindow) {
              clipped = true;
              if (x1 > x0 && y1 > y0) {
                clientClip = {
                  sx: x0 - sox, sy: y0 - soy,
                  cw: x1 - x0, ch: y1 - y0,
                  dx: x0 - (win.x | 0), dy: y0 - (win.y | 0),
                };
              }
            }
          }
        }
        // The layer is composited at the window origin, so when the frame is
        // placed inside the window it has to be window-sized. A client-sized
        // render target would otherwise land outside a surface-sized layer.
        const layerW = clipped ? Math.max(win.w | 0, 1) : surface.w;
        const layerH = clipped ? Math.max(win.h | 0, 1) : surface.h;
        let dxLayer = win && win._dxFrameLayer;
        // A D3DIM GPU layer is client-placed; a DIB frame needs its own.
        if (!dxLayer || dxLayer.w !== layerW || dxLayer.h !== layerH || dxLayer.api === 'd3dim' || dxLayer.api === 'd3dim-gps') {
          const canvas = _createOffscreen(layerW, layerH);
          dxLayer = canvas ? {
            canvas,
            ctx: canvas.getContext('2d'),
            w: layerW,
            h: layerH,
          } : null;
          if (win) win._dxFrameLayer = dxLayer;
        }
        if (!dxLayer) {
          clientClip = null; clipped = false;
          wc ||= ctx.renderer.getWindowCanvas(hwnd);
          if (!wc?.ctx) return 0;
        }
        const targetCtx = dxLayer ? dxLayer.ctx : wc.ctx;
        // Finish all native getter calls before opening the immutable pixel
        // read. Their observed entry/exit changes the writer epoch even when
        // they do not mutate memory. Never carry a stamp across those calls.
        const palWa = _getPrimaryPalWa();
        const gamma = _dib.gammaLut && _dib.gammaLut(e, mem.buffer);
        const clippedToWindow = !!dxLayer && !!ctx.renderer.nextSurfaceWriteSeq &&
          typeof e.dx_surface_window_clipped === 'function' &&
          e.dx_surface_window_clipped(surface.slot >>> 0) === 1;
        const join = ctx.d3dimPublicationJoin;
        const readStamp = join?.beginRead();
        // The native fallback reads its own source bytes. The owed request
        // still comes from the exact upload, never from a newest-record guess.
        const owed = _gdiSurfacePresentations.get(0x200000 + surface.slot)?.owedPresentRequest;
        const dxPresentation = join && {
          id: 0x200000 + surface.slot, width: surface.w, height: surface.h,
          canvas: dxLayer?.canvas, owedPresentRequest: owed,
          paletteWa: palWa, paletteCount: 256,
          surface: { bpp: surface.bpp, stride: surface.pitch,
            storageOffset: surface.dibWa, topDown: true,
            maskInfo: [0xf800, 0x7e0, 0x1f].map(mask => ({ mask })) },
        };
        if (dxLayer) delete dxLayer.canvas._waD3dimVersion;
        // This decoder supports RGB565 (not arbitrary 16-bit masks). Refuse
        // clipping, palette/gamma transforms and non-identical layer extents
        // until their complete dependency and composition proofs are covered.
        const sourceVersion = dxLayer && !clipped && !devHwnd &&
          layerW === surface.w && layerH === surface.h &&
          surface.bpp === 16 &&
          !gamma ? join?.find(dxPresentation, true) : null;
        // A retained source is a reader-owned complete pixel copy selected by
        // the owed descriptor/serial. Never substitute the current front DIB
        // when a newer flip has reused that slot or a clear has mutated it.
        const retainedPixels = sourceVersion && join.sourcePixels(sourceVersion);
        const pixelMem = retainedPixels || mem;
        const pixelDib = retainedPixels ? 0 : surface.dibWa;
        const img = _dxPresentImage(targetCtx, surface.w, surface.h);
        const data = img.data;
        const u32 = _dxPresentU32;
        // Canvas pixels are little-endian ABGR words, so one store per pixel.
        const sw = surface.w;
        const sh = surface.h;
        const bpp = surface.bpp;
        if (bpp === 8 && palWa) {
          for (let i = 0; i < 256; i++) {
            const pi = palWa + i * 4;
            _dxPal32[i] = (0xFF000000 | (mem[pi + 2] << 16) | (mem[pi + 1] << 8) | mem[pi]) >>> 0;
          }
        }
        // The display gamma ramp (SetGammaRamp / SetDeviceGammaRamp) is part
        // of the scan-out, not of the surface: apply it on the way to the
        // canvas. An indexed frame folds it into its 256 palette words; every
        // other depth gets one table pass over the converted frame.
        const gammaInPal = !!gamma && bpp === 8 && !!palWa;
        if (gammaInPal) _dib.applyGamma(gamma, _dxPal32, 0, 256);
        // Word loads need an even row start; every DIB we allocate has one,
        // and anything else keeps the byte path.
        const m16 = bpp === 16 && !((pixelDib | surface.pitch) & 1)
          ? new Uint16Array(pixelMem.buffer) : null;
        const lut16 = m16 ? _rgb565Table() : null;
        for (let y = 0; y < sh; y++) {
          const srcRow = pixelDib + y * surface.pitch;
          let di = y * sw;
          if (bpp === 8) {
            if (palWa) {
              const pal = _dxPal32;
              for (let x = 0; x < sw; x++) u32[di + x] = pal[mem[srcRow + x]];
            } else {
              for (let x = 0; x < sw; x++) {
                const v = mem[srcRow + x];
                u32[di + x] = 0xFF000000 | (v << 16) | (v << 8) | v;
              }
            }
          } else if (m16) {
            const si = srcRow >>> 1;
            for (let x = 0; x < sw; x++) u32[di + x] = lut16[m16[si + x]];
          } else if (bpp === 16) {
            for (let x = 0; x < sw; x++) {
              const px = pixelMem[srcRow + x * 2] | (pixelMem[srcRow + x * 2 + 1] << 8);
              u32[di + x] = 0xFF000000
                | (_rgb5to8[px & 0x1F] << 16)
                | (_rgb6to8[(px >> 5) & 0x3F] << 8)
                | _rgb5to8[(px >> 11) & 0x1F];
            }
          } else if (bpp === 24) {
            for (let x = 0; x < sw; x++) {
              const si = srcRow + x * 3;
              u32[di + x] = 0xFF000000 | (mem[si] << 16) | (mem[si + 1] << 8) | mem[si + 2];
            }
          } else if (bpp === 32) {
            for (let x = 0; x < sw; x++) {
              const si = srcRow + x * 4;
              u32[di + x] = 0xFF000000 | (mem[si] << 16) | (mem[si + 1] << 8) | mem[si + 2];
            }
          } else {
            u32.fill(0xFF000000, di, di + sw);
          }
        }
        if (gamma && !gammaInPal) _dib.applyGamma(gamma, u32, 0, sw * sh);
        if (clientClip) {
          dxLayer.ctx.clearRect(0, 0, dxLayer.w, dxLayer.h);
          targetCtx.putImageData(img,
            clientClip.dx - clientClip.sx, clientClip.dy - clientClip.sy,
            clientClip.sx, clientClip.sy, clientClip.cw, clientClip.ch);
        } else if (clipped) {
          // The surface lies entirely outside the client area: the window is
          // off screen or has no client. Show nothing rather than dumping the
          // whole surface at the layer origin.
          dxLayer.ctx.clearRect(0, 0, dxLayer.w, dxLayer.h);
        } else {
          targetCtx.putImageData(img, 0, 0);
        }
        if (dxLayer && ctx.renderer.nextSurfaceWriteSeq) {
          dxLayer.writeSeq = _dxPendingPresentSeq.get(surface.slot)
            ?? ctx.renderer.nextSurfaceWriteSeq();
          _dxPendingPresentSeq.delete(surface.slot);
          // coverSeq: the newest present that paints over the window's child
          // controls. A Blt through a clipper bound to the window (SetHWnd) is
          // clipped to its visible region and leaves the children alone, so it
          // does not advance it -- Age of Empires presents its name screen
          // continuously that way and its subclassed EDIT stays on top. An
          // unclipped present covers them (the renderer's shared-child rule).
          if (!clippedToWindow) dxLayer.coverSeq = dxLayer.writeSeq;
          else if (dxLayer.coverSeq === undefined) dxLayer.coverSeq = 0;
        }
        if (!dxLayer) wc.ctx.putImageData(img, 0, 0);
        if (sourceVersion) join.cacheDxLayer(dxPresentation, readStamp, sourceVersion, win, dxLayer);
        if (win && dxLayer && (!clipped || clientClip) && _d3dimBridgeNow()?.endpoint &&
            win.wasm?.exports === e && win.processId === ctx.processId) {
          _d3dimInputPresentation = { window: win, layer: dxLayer, source: dxLayer.canvas,
            memory: mem.buffer, instance: win.wasm, bridge: _d3dimBridgeNow(),
            endpoint: _d3dimBridgeNow().endpoint, epoch: _d3dimBridgeNow().workerEpoch };
        } else {
          _d3dimInputPresentation = null;
        }
        if (ctx.trace && ctx.trace.has('dx')) {
          // The [dx] Present line above says what the guest DIB holds; this
          // says what the window surface received after palette mapping, and
          // which surface it landed on. A present with content that still
          // shows black is one of these two lines disagreeing.
          let lit = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] || data[i + 1] || data[i + 2]) lit++;
          }
          console.log(`[dx] Upload  slot=${surface.slot} ${surface.w}x${surface.h} ` +
            `target=${dxLayer ? 'dxLayer' : 'backCanvas'} hwnd=0x${hwnd.toString(16)} litPixels=${lit}` +
            ` src=${sox},${soy}` +
            ` clip=${clientClip
              ? `${clientClip.sx},${clientClip.sy} ${clientClip.cw}x${clientClip.ch}` +
                ` -> ${clientClip.dx},${clientClip.dy}`
              : (clipped ? 'empty' : 'none')}`);
        }
        // Emit only after the actual selected memory copy. This is not an
        // upload RPC result or a canonical-canvas version. An empty client
        // intersection is recorded explicitly and cannot certify membership.
        const copyGeneration = ++_dxFallbackCopySequence;
        // The compositor may reuse this layer without another selected copy.
        // Keep its receipt with the layer so the renderer snapshot preserves
        // the association, rather than only an observer's process-local map.
        // An empty clip cleared the canvas above and no longer owns pixels
        // from the preceding copy. Legacy snapshots have no such receipt;
        // counters or a matching image cannot supply the missing association.
        if (dxLayer) {
          if (!clipped || clientClip) dxLayer.directDrawCopy = {
            source: 'selected-fallback', hwnd, slot: surface.slot,
            allocationGeneration: _dxAllocationGenerations.get(surface.slot) || 0,
            copyGeneration,
          };
          else delete dxLayer.directDrawCopy;
        }
        if (typeof _dxFallbackObservation.copy === 'function') {
          try {
            _dxFallbackObservation.copy({
              source: 'selected-fallback', copyGeneration,
              allocationGeneration: _dxAllocationGenerations.get(surface.slot) || 0,
              surface: { ...surface }, memory: mem.buffer,
              explicitPrimarySlot: _dxExplicitPrimarySlot,
              hwnd, window: win || null, destination: targetCtx.canvas,
              layer: dxLayer, clipped, clip: clientClip && { ...clientClip },
              copied: !clipped || !!clientClip,
              policy: policy && { ...policy },
            });
          } catch (_) { /* Observation cannot alter ordinary presentation. */ }
        }
        if (win) win.clientPainted = true;
        ctx.renderer.scheduleRepaint && ctx.renderer.scheduleRepaint();
        return 1;
      }
    }

    if (typeof host.gdi_set_dib_to_device !== 'function') return 0;

    const mem = ctx.getMemory();
    const dv = new DataView(mem);
    // Keep this separate from PAINT_SCRATCH (0xAD40), which WAT window
    // paint/update helpers reuse while DirectDraw frames are being presented.
    const bmiWa = 0x00011140;
    const palWa = _getPrimaryPalWa();
    const bmiLen = 40 + (surface.bpp <= 8 ? 1024 : 12);
    new Uint8Array(mem, bmiWa, bmiLen).fill(0);
    dv.setUint32(bmiWa, 40, true);
    dv.setInt32(bmiWa + 4, surface.w | 0, true);
    dv.setInt32(bmiWa + 8, -surface.h, true);
    dv.setUint16(bmiWa + 12, 1, true);
    dv.setUint16(bmiWa + 14, surface.bpp, true);
    if (surface.bpp <= 8 && palWa) {
      const pal = new Uint8Array(mem, palWa, 1024);
      const bmi = new Uint8Array(mem, bmiWa + 40, 1024);
      for (let i = 0; i < 256; i++) {
        const pi = i * 4;
        bmi[pi] = pal[pi + 2];     // RGBQUAD blue
        bmi[pi + 1] = pal[pi + 1]; // green
        bmi[pi + 2] = pal[pi];     // red
      }
    } else if (surface.bpp === 16) {
      dv.setUint32(bmiWa + 16, 3, true); // BI_BITFIELDS
      dv.setUint32(bmiWa + 40, 0xF800, true);
      dv.setUint32(bmiWa + 44, 0x07E0, true);
      dv.setUint32(bmiWa + 48, 0x001F, true);
    }

    host.gdi_set_dib_to_device(
      hwnd + 0x40000,
      0, 0,
      surface.w, surface.h,
      0, 0,
      0, surface.h,
      surface.dibWa,
      bmiWa,
      0);
    return 1;
  };

  const _presentBestDxOffscreen = (force = false, policy = null) => {
    const primary = [];
    const offscreen = [];
    const dv = _dxView();
    if (!dv) return 0;
    if (!_dxSurfaceSlotsBootstrapped) {
      for (let slot = 0; slot < DX_SLOT_COUNT; slot++) {
        if (_surfaceInfo(slot, dv)) _dxLiveSurfaceSlots.add(slot);
      }
      _dxSurfaceSlotsBootstrapped = true;
    }
    for (const slot of _dxLiveSurfaceSlots) {
      const info = _surfaceInfo(slot, dv);
      if (!info) {
        _dxLiveSurfaceSlots.delete(slot);
        _dxPresentedSignatures.delete(slot);
        _dxPendingPresentSeq.delete(slot);
        if (_dxExplicitPrimarySlot === slot) _dxExplicitPrimarySlot = -1;
        continue;
      }
      // Allocation is published just after the table slot is claimed. In a
      // real Worker the main thread can observe that RPC before CreateSurface
      // finishes filling geometry/DIB fields. Keep the live slot and simply
      // skip this frame; kind 22 is the authoritative removal event.
      if (!info.dibWa || !info.w || !info.h) continue;
      const flags = dv.getUint32(DX_OBJECTS_WA + slot * DX_ENTRY_SIZE + 28, true);
      const surface = { ...info, flags, bytes: info.pitch * info.h };
      if (flags & 1) primary.push(surface);
      else if (flags & 4) offscreen.push(surface);
    }

    const presentIfChanged = (surface) => {
      if (!surface) return 0;
      // Ask native ownership for this exact allocation, including GPU Flip
      // targets. Readback alone does not author a new CPU frame; later writes
      // through a retained Lock do. Other surfaces keep their usual polling.
      if (ctx.exports?.d3dim_gps_dib_is_derived?.(surface.slot, surface.dibWa)) return 0;
      const parkedSlot = ctx.exports?.get_d3dim_gpu_parked_slot?.() ?? -1;
      if (surface.slot === parkedSlot) return 0;
      // WAT retains the previous complete Heroes II frame while the guest
      // composes a temporary map-only scroll image in its primary surface.
      // The fallback presenter must observe that hold as well: it polls the
      // primary independently of dx_present and would otherwise bypass it.
      const heldSlot = ctx.exports?.get_dx_scroll_hold_slot?.() ?? -1;
      if (surface.slot === heldSlot) return 0;
      const sig = _surfacePresentSignature(surface);
      if (!force && _dxPresentedSignatures.get(surface.slot) === sig) return 0;
      const r = _presentDxSurfaceToMainWindow(surface, policy);
      if (r) _dxPresentedSignatures.set(surface.slot, sig);
      return r;
    };

    // A primary DirectDraw surface is video memory: CPU writes through a
    // retained Lock pointer become visible without another Unlock/Blt/Flip.
    // Once an app has explicitly presented a primary, keep signature-checking
    // that exact surface instead of disabling the fallback presenter. Heroes
    // II's Smacker player copies decoded scanlines straight into that retained
    // pointer and then invalidates its window, as it would for real VRAM.
    //
    // An explicit present owns scan-out even when every byte is zero: black
    // is a valid frame, not evidence that the app wants an unrelated offscreen
    // surface displayed. Actual surface retirement clears the pin (kind 22),
    // so a newly allocated replacement remains eligible for fallback until
    // it is explicitly presented itself.
    // GPU Flip publishes through its native stream, without dx_trace(5).
    // Its exact HWND/allocation/creator record owns scan-out just as an
    // explicit CPU present does. Select that primary before the offscreen
    // content heuristic: its DIB can still contain pre-GPU bytes while an
    // unrelated CPU offscreen contains a perfectly opaque white image.
    // The native query revokes retirement/reuse/foreign-HWND records; the
    // existing derived-byte check still admits actual retained CPU writes.
    const e = ctx.exports;
    const hwnd = (e?.get_dx_present_hwnd?.() ?? e?.get_main_hwnd?.() ?? 0) >>> 0;
    const gpuPrimary = hwnd && primary.find(surface =>
      surface.slot === (e?.d3dim_gps_window_primary_slot?.(hwnd, surface.dibWa) ?? -1));
    if (gpuPrimary) return presentIfChanged(gpuPrimary);

    if (_dxExplicitPrimarySlot >= 0) {
      const explicit = primary.find(surface => surface.slot === _dxExplicitPrimarySlot);
      if (explicit) return presentIfChanged(explicit);
    }


    return presentIfChanged(_chooseDxPresentationSurface(primary, offscreen));
  };

  // ---- HRGN model: chain-of-Path2D (Approach A) -------------------------
  // HRGN = { branches, bbox, simpleRect?, rects? }
  //   branches: ClipChain[]; ClipChain = [{ path: Path2D, rule, polarity }]
  //   region = ⋃ branches, branches disjoint by construction
  //   simpleRect: only set for as-constructed rect rgns; cleared on first
  //               combine/exclude/intersect that mutates the rgn
  //   rects: legacy rect-list (for renderer.setWindowRgn / gdi_fill_rgn).
  //          Always at least the bbox; populated by builders + offset_rgn.
  const RGN_BRANCH_CAP = 16;


  // Log Approach-B branch-explosion traps with full runtime context, then
  // throw a one-line summary so the WASM trap surfaces something useful too.
  function _crashApproachB(opName, info) {
    const hex = v => '0x' + ((v >>> 0)).toString(16);
    let eip = 0;
    try { eip = ctx.renderer?.wasm?.exports?.get_eip?.() >>> 0; } catch (_) {}
    const br = r => r ? `${r.branches.length}:[${r.bbox.l},${r.bbox.t},${r.bbox.r},${r.bbox.b}]` : '-';
    console.error('====================================');
    console.error('[rgn] Approach B required (not implemented)');
    console.error(`  op: CombineRgn(${opName})`);
    console.error(`  hdc: ${info.hdc != null ? hex(info.hdc) : '-'}`);
    console.error(`  src1: ${br(info.src1)}`);
    console.error(`  src2: ${br(info.src2)}`);
    console.error(`  result branches projected: ${info.projected} (cap=${RGN_BRANCH_CAP})`);
    console.error(`  EIP: ${hex(eip)}`);
    console.error(`  Hint: scratch canvas with 'destination-over' compositing,`);
    console.error(`        per-branch fill of bbox, then drawFn under each chain.`);
    console.error(`        Region rasterization must remain in WAT.`);
    console.error('====================================');
    throw new Error('Approach B required: ' + opName);
  }

  function _rectPath(l, t, r, b) {
    const p = new Path2D();
    p.rect(l, t, r - l, b - t);
    return p;
  }
  function _makeRectRgn(l, t, r, b) {
    if (r < l) { const x = l; l = r; r = x; }
    if (b < t) { const x = t; t = b; b = x; }
    const branch = [{ path: _rectPath(l, t, r, b), rule: 'nonzero', polarity: +1 }];
    return {
      type: 'region',
      branches: [branch],
      bbox: { l, t, r, b },
      simpleRect: { l, t, r, b },
      rects: [{ x: l, y: t, w: r - l, h: b - t }],
    };
  }
  // WAT owns canonical region geometry. This adapter only rebuilds the
  // browser-facing Path2D/rectangle cache used by the Canvas presenter.
  function _makeBandRgn(rects) {
    const valid = rects.filter(rect => rect.r > rect.l && rect.b > rect.t);
    if (!valid.length) {
      return { type: 'region', branches: [], bbox: { l: 0, t: 0, r: 0, b: 0 }, simpleRect: null, rects: [] };
    }
    let l = valid[0].l, t = valid[0].t, r = valid[0].r, b = valid[0].b;
    const branches = [];
    const legacyRects = [];
    for (const rect of valid) {
      l = Math.min(l, rect.l); t = Math.min(t, rect.t);
      r = Math.max(r, rect.r); b = Math.max(b, rect.b);
      branches.push([{ path: _rectPath(rect.l, rect.t, rect.r, rect.b), rule: 'nonzero', polarity: +1 }]);
      legacyRects.push({ x: rect.l, y: rect.t, w: rect.r - rect.l, h: rect.b - rect.t });
    }
    return {
      type: 'region', branches, bbox: { l, t, r, b },
      simpleRect: valid.length === 1 ? { ...valid[0] } : null,
      rects: legacyRects,
    };
  }
  function _cloneRgn(rgn) {
    return {
      type: 'region',
      branches: rgn.branches.map(ch => ch.map(e => ({ path: e.path, rule: e.rule, polarity: e.polarity }))),
      bbox: { ...rgn.bbox },
      simpleRect: rgn.simpleRect ? { ...rgn.simpleRect } : null,
      rects: rgn.rects ? rgn.rects.map(r => ({ ...r })) : [{ x: rgn.bbox.l, y: rgn.bbox.t, w: rgn.bbox.r - rgn.bbox.l, h: rgn.bbox.b - rgn.bbox.t }],
    };
  }
  function _bboxUnion(a, b) {
    return { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) };
  }
  function _bboxIntersect(a, b) {
    const l = Math.max(a.l, b.l), t = Math.max(a.t, b.t);
    const r = Math.min(a.r, b.r), bo = Math.min(a.b, b.b);
    if (r < l || bo < t) return { l: 0, t: 0, r: 0, b: 0 };
    return { l, t, r, b: bo };
  }
  // Subtract a single chain P from a single branch A: returns list of branches.
  // A \ P  =  A ∩ ¬P  =  A ∩ (⋃_i ¬p_i)  =  ⋃_i (A ∩ ¬p_i)
  // (each entry of P flipped to polarity=-1, intersected with A separately)
  function _subtractChainFromBranch(A, P) {
    const out = [];
    for (const e of P) {
      out.push([...A, { path: e.path, rule: e.rule, polarity: -e.polarity }]);
    }
    return out;
  }
  // Subtract list-of-chains B from a single branch A: returns list of branches.
  // A \ ⋃ B = A \ B[0] \ B[1] \ ... — apply iteratively.
  function _subtractBranchesFromBranch(A, Bs) {
    let acc = [A];
    for (const P of Bs) {
      const next = [];
      for (const a of acc) for (const r of _subtractChainFromBranch(a, P)) next.push(r);
      acc = next;
      if (acc.length > RGN_BRANCH_CAP * 4) {
        _crashApproachB('subtract', { projected: acc.length });
      }
    }
    return acc;
  }
  function _combineRgn(mode, A, B) {
    // mode: 1=AND, 2=OR, 3=XOR, 4=DIFF, 5=COPY
    if (mode === 5) return _cloneRgn(A);
    if (mode === 1) {
      // cross product
      const branches = [];
      for (const a of A.branches) for (const b of B.branches) branches.push([...a, ...b]);
      if (branches.length > RGN_BRANCH_CAP) {
        _crashApproachB('AND', { src1: A, src2: B, projected: branches.length });
      }
      const bbox = _bboxIntersect(A.bbox, B.bbox);
      return {
        type: 'region', branches, bbox, simpleRect: null,
        rects: [{ x: bbox.l, y: bbox.t, w: bbox.r - bbox.l, h: bbox.b - bbox.t }],
      };
    }
    if (mode === 4) {
      // A \ B = ⋃_a (a \ B.branches)
      const branches = [];
      for (const a of A.branches) for (const r of _subtractBranchesFromBranch(a, B.branches)) branches.push(r);
      if (branches.length > RGN_BRANCH_CAP) {
        _crashApproachB('DIFF', { src1: A, src2: B, projected: branches.length });
      }
      return {
        type: 'region', branches, bbox: { ...A.bbox }, simpleRect: null,
        rects: [{ x: A.bbox.l, y: A.bbox.t, w: A.bbox.r - A.bbox.l, h: A.bbox.b - A.bbox.t }],
      };
    }
    if (mode === 2) {
      // OR: A ⋃ (B \ A) — disjoint by subtracting prior
      const branches = A.branches.map(ch => ch.slice());
      for (const b of B.branches) {
        const subs = _subtractBranchesFromBranch(b, branches);
        for (const s of subs) branches.push(s);
        if (branches.length > RGN_BRANCH_CAP) {
          _crashApproachB('OR', { src1: A, src2: B, projected: branches.length });
        }
      }
      const bbox = _bboxUnion(A.bbox, B.bbox);
      return {
        type: 'region', branches, bbox, simpleRect: null,
        rects: [{ x: bbox.l, y: bbox.t, w: bbox.r - bbox.l, h: bbox.b - bbox.t }],
      };
    }
    if (mode === 3) {
      // XOR = OR(DIFF(A,B), DIFF(B,A))
      const aMinusB = _combineRgn(4, A, B);
      const bMinusA = _combineRgn(4, B, A);
      return _combineRgn(2, aMinusB, bMinusA);
    }
    return _cloneRgn(A);
  }

  // putImageData that respects canvas clip (uses temp canvas + drawImage)

  // Clip canvas to exclude windows above the given hwnd, run fn, restore

  // Returns the client origin for screen-space drawing (used by erase_background
  // and other functions that need screen coords for the display canvas).

  const _getClientOriginScreen = (hwnd) => {
    const r = ctx.renderer;
    if (!r) return { x: 0, y: 0 };
    const we = r.wasm && r.wasm.exports;
    if (we && we.wnd_client_screen_x && we.wnd_client_screen_y) {
      try { return { x: we.wnd_client_screen_x(hwnd) | 0, y: we.wnd_client_screen_y(hwnd) | 0 }; } catch (_) {}
    }
    const win = r.windows[hwnd];
    if (!win) return { x: 0, y: 0 };
    if (win.isChild && win.parentHwnd) {
      const parentOrigin = _getClientOriginScreen(win.parentHwnd);
      return { x: parentOrigin.x + win.x, y: parentOrigin.y + win.y };
    }
    let cy = win.y + 3;
    if ((win.style & 0x00C00000) === 0x00C00000) cy += 19;
    if (r._hasMenuBar(win)) cy += 18;
    return { x: win.x + 3, y: cy + 1 };
  };

  // For GDI drawing: top-level windows draw at (0,0) on their offscreen canvas.
  // Child windows offset by their position within the parent's client area.
  const _getClientOrigin = (hwnd) => {
    const r = ctx.renderer;
    if (!r) return { x: 0, y: 0 };
    const we = r.wasm && r.wasm.exports;
    if (we && we.wnd_client_screen_x && we.wnd_client_screen_y && we.wnd_window_screen_x && we.wnd_window_screen_y) {
      try {
        return {
          x: (we.wnd_client_screen_x(hwnd) | 0) - (we.wnd_window_screen_x(hwnd) | 0),
          y: (we.wnd_client_screen_y(hwnd) | 0) - (we.wnd_window_screen_y(hwnd) | 0),
        };
      } catch (_) {}
    }
    const win = r.windows[hwnd];
    if (!win) return { x: 0, y: 0 };
    if (win.isChild && win.parentHwnd) {
      return { x: win.x, y: win.y };
    }
    // Top-level: return chrome offset within the full-window back canvas
    if (win.clientRect) {
      return { x: win.clientRect.x - win.x, y: win.clientRect.y - win.y };
    }
    return { x: 0, y: 0 };
  };

  // DirectAnimation's evaluator is synchronous, while browser image decode is
  // not. App manifests therefore mark the stock Plus! 98 JPEGs for decode
  // while loadFiles is already awaiting network I/O. These imports only look
  // up those prepared entries and copy a timeline frame into DirectDraw's
  // canonical DIB; no fetch or decode occurs inside a WASM call.
  const _daImages = [null];
  const _daImageIds = new WeakMap();
  let _daLastBlit = '';
  const _daTimeBytes = new ArrayBuffer(8);
  const _daTimeView = new DataView(_daTimeBytes);

  const _daFindEntry = path => {
    const vfs = ctx.vfs;
    if (!vfs || !vfs.files || !path) return null;
    const normalized = String(path).toLowerCase().replace(/\//g, '\\');
    const candidates = [normalized];
    try { candidates.unshift(vfs._resolvePath(path)); } catch (_) {}
    for (const candidate of candidates) {
      const entry = vfs.files.get(candidate);
      if (entry && entry.decodedImage) return { path: candidate, entry };
    }
    const base = normalized.split('\\').pop();
    for (const [candidate, entry] of vfs.files) {
      if (String(candidate).split('\\').pop() === base && entry && entry.decodedImage) {
        return { path: candidate, entry };
      }
    }
    return null;
  };

  const _daMaterialize = image => {
    if (!image) return null;
    if (image.rgba && image.rgba.length >= image.width * image.height * 4) return image.rgba;
    if (!image.source) return null;
    const canvas = _createOffscreen(image.width, image.height);
    if (!canvas) return null;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image.source, 0, 0);
    image.rgba = new Uint8Array(context.getImageData(
      0, 0, image.width, image.height).data);
    if (image.source && typeof image.source.close === 'function') image.source.close();
    image.source = null;
    return image.rgba;
  };

  const _daResolveImage = pathWa => {
    const found = _daFindEntry(readStrW(pathWa));
    if (!found) return 0;
    const image = found.entry.decodedImage;
    let id = _daImageIds.get(image);
    if (!id) {
      id = _daImages.length;
      image.path = found.path;
      _daImages.push(image);
      _daImageIds.set(image, id);
    }
    return id;
  };

  const _daBlitImage = (fallbackId, timeLow, timeHigh, bitsWa,
    width, height, pitch, bpp) => {
    fallbackId >>>= 0; timeLow >>>= 0; timeHigh >>>= 0; bitsWa >>>= 0;
    width |= 0; height |= 0; pitch |= 0; bpp |= 0;
    const frames = _daImages.slice(1).filter(Boolean)
      .sort((a, b) => String(a.path).localeCompare(String(b.path)));
    if (!frames.length || !bitsWa || width <= 0 || height <= 0 || pitch <= 0 ||
        ![8, 16, 24, 32].includes(bpp)) return 0;
    _daTimeView.setUint32(0, timeLow, true);
    _daTimeView.setUint32(4, timeHigh, true);
    const seconds = _daTimeView.getFloat64(0, true);
    const frameIndex = Number.isFinite(seconds)
      ? Math.floor(Math.max(0, seconds) / 5) % frames.length
      : 0;
    let image = frames[frameIndex];
    if (!image && fallbackId < _daImages.length) image = _daImages[fallbackId];
    const rgba = _daMaterialize(image);
    if (!rgba) return 0;
    const memory = new Uint8Array(ctx.getMemory());
    const byteLength = pitch * height;
    if (!Number.isSafeInteger(byteLength) || bitsWa + byteLength > memory.length) return 0;
    const imageId = _daImageIds.get(image) || fallbackId;
    const signature = `${imageId}:${bitsWa}:${width}:${height}:${pitch}:${bpp}`;
    if (_daLastBlit === signature) return 1;
    const srcW = image.width | 0;
    const srcH = image.height | 0;
    for (let y = 0; y < height; y++) {
      const sy = Math.min(srcH - 1, Math.floor(y * srcH / height));
      let dst = bitsWa + y * pitch;
      for (let x = 0; x < width; x++) {
        const sx = Math.min(srcW - 1, Math.floor(x * srcW / width));
        const src = (sy * srcW + sx) * 4;
        const r = rgba[src], g = rgba[src + 1], b = rgba[src + 2];
        if (bpp === 32) {
          memory[dst++] = b; memory[dst++] = g; memory[dst++] = r; memory[dst++] = 0xFF;
        } else if (bpp === 24) {
          memory[dst++] = b; memory[dst++] = g; memory[dst++] = r;
        } else if (bpp === 16) {
          const rgb565 = ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >>> 3);
          memory[dst++] = rgb565 & 0xFF; memory[dst++] = rgb565 >>> 8;
        } else {
          memory[dst++] = Math.round((r * 77 + g * 150 + b * 29) / 256);
        }
      }
    }
    _daLastBlit = signature;
    return 1;
  };

  // The window/scrollbar/cursor/input half lives in lib/host-window.js.
  const _windowHost = _hostWindow.createWindowHost(ctx, {
    readStr,
    readStrW,
    cursorCssForHandle: _cursorCssForHandle,
    cursorCssFromPixels: _cursorCssFromPixels,
    builtCursorCssFor: _builtCursorCssFor,
  });

  // --- Process-local kernel synchronization objects -------------------------
  // Events, mutexes and semaphores for a host with no ThreadManager installed.
  // test/run.js and host.js replace every one of these imports with the
  // ThreadManager's SharedArrayBuffer-backed table as soon as guest threads can
  // exist; this table is what a single-threaded embedder (a hand-built import
  // table in test/, tools/headless-run.js, a renderer harness) gets instead.
  //
  // The host ABI these implement is set by src/09a-handlers.wat:
  //   create_event(manualReset, initialState, nameWa, wide) — `wide` bit 0
  //     selects UTF-16 name decoding, bit 1 selects *mutex* semantics; the
  //     result's bit 31 reports "a named object already existed" and the caller
  //     masks it off (ERROR_ALREADY_EXISTS). Handle 0 is failure.
  //   set_event(handle) — bit 31 set means ReleaseMutex, whose result is
  //     1=released, 0=ERROR_NOT_OWNER, -1=not a mutex handle.
  //   wait_single/wait_multiple return Win32 WAIT_* codes. 0xFFFF is reserved
  //     for "block and resume me later", which needs a scheduler, so this table
  //     never returns it.
  const SYNC_TYPE_EVENT = 1;
  const SYNC_TYPE_SEMAPHORE = 2;
  const SYNC_TYPE_MUTEX = 3;
  const WAIT_OBJECT_0 = 0;
  const WAIT_TIMEOUT = 0x102;
  // The only thread that can reach these imports is the one the emulator runs
  // on; ThreadManager numbers that thread 1 and mutex ownership must agree.
  const SYNC_OWNER_TID = 1;
  const _syncObjects = new Map();      // handle -> object
  const _syncReferenceFlags = new Map(); // typed local sync HANDLE -> flags
  const _syncAlias = obj => {
    const handle = _allocSyncHandle();
    obj.refs++;
    _syncObjects.set(handle, obj);
    return handle;
  };
  const _syncNamedObjects = new Map(); // name -> { handle, type }
  // Reserve the low two bits for OVERLAPPED flags in this backend too.
  // Exact published handles remain the keys; flags are decoded only by I/O.
  let _nextSyncHandle = 0x000E0000;
  const _allocSyncHandle = () => {
    let handle;
    do {
      handle = Math.ceil(_nextSyncHandle / 4) * 4;
      if (handle >= 0xE1000 && handle < 0x0E000000) handle = 0x0E000000;
      if (handle >= 0x0F000000) throw new Error('Synchronization handle namespace exhausted');
      _nextSyncHandle = handle + 4;
    } while (!handle || _syncObjects.has(handle));
    return handle;
  };
  const _syncName = (nameWa, wide) => {
    if (!nameWa) return '';
    return (wide & 1) ? readStrW(nameWa >>> 0, 512) : readStr(nameWa >>> 0, 512);
  };
  const _syncGet = (handle, type) => {
    const obj = _syncObjects.get(handle >>> 0);
    return (obj && (type === undefined || obj.type === type)) ? obj : null;
  };
  const _syncFindNamed = (name) => {
    const entry = _syncNamedObjects.get(name);
    if (!entry) return null;
    const obj = _syncObjects.get(entry.handle);
    if (!obj || obj.type !== entry.type) {
      _syncNamedObjects.delete(name);
      return null;
    }
    return { entry, obj };
  };
  // Non-destructive "would a wait succeed right now?" — wait_multiple with
  // bWaitAll must not consume half a set it cannot complete.
  const _syncReady = (obj) => {
    if (!obj) return false;
    if (obj.type === SYNC_TYPE_EVENT) return obj.signaled;
    if (obj.type === SYNC_TYPE_SEMAPHORE) return obj.count > 0;
    if (obj.type === SYNC_TYPE_MUTEX) return obj.owner === 0 || obj.owner === SYNC_OWNER_TID;
    return false;
  };
  const _syncAcquire = (obj) => {
    if (obj.type === SYNC_TYPE_EVENT) {
      if (!obj.manualReset) obj.signaled = false;
    } else if (obj.type === SYNC_TYPE_SEMAPHORE) {
      obj.count--;
    } else if (obj.type === SYNC_TYPE_MUTEX) {
      obj.owner = SYNC_OWNER_TID;
      obj.recursion++;
    }
  };
  const _syncWaitSingle = (handle) => {
    const obj = _syncGet(handle);
    // A handle this table never issued keeps the historical tolerant answer:
    // pseudo-handles and objects owned by other host layers (files, console)
    // reach WaitForSingleObject too, and reporting a timeout for them would
    // stall callers that only ever poll.
    if (!obj) return WAIT_OBJECT_0;
    if (!_syncReady(obj)) return WAIT_TIMEOUT;
    _syncAcquire(obj);
    return WAIT_OBJECT_0;
  };
  const _syncClose = (handle) => {
    handle = handle >>> 0;
    const obj = _syncObjects.get(handle);
    if (!obj) return false;
    _syncReferenceFlags.delete(handle);
    _syncObjects.delete(handle);
    if (obj.refs > 1) {
      obj.refs--;
      const named = obj.name && _syncNamedObjects.get(obj.name);
      if (named?.handle === handle) named.handle = [..._syncObjects].find(([, o]) => o === obj)[0];
      return true;
    }
    if (obj.name) {
      const named = _syncNamedObjects.get(obj.name);
      if (named && named.handle === handle) _syncNamedObjects.delete(obj.name);
    }
    _syncObjects.delete(handle);
    return true;
  };
  // CloseHandle lands in lib/filesystem.js, which asks ctx for the kernel-object
  // owner first. host.js supplies its own (its ThreadManager); test/run.js
  // installs one later. Only fill the gap when nobody else claims it.
  if (typeof ctx.closeSyncHandle !== 'function') ctx.closeSyncHandle = _syncClose;
  if (typeof ctx.kernelHandleInformation !== 'function') ctx.kernelHandleInformation = (op, handle) => {
    if (op !== 22) return -6;
    handle >>>= 0;
    return +(!(handle & 3) && ((handle >= 0xE0000 && handle < Math.min(_nextSyncHandle, 0xE1000)) ||
      (handle >= 0x0E000000 && handle < _nextSyncHandle)));
  };
  if (typeof ctx.duplicateSyncHandle !== 'function') ctx.duplicateSyncHandle = (handle, inherit, options, sameProcess) => {
    const obj = _syncGet(handle);
    if (!obj) return 0;
    let result = !sameProcess ? -50 : options & ~3 ? -87 : !(options & 2) ? -50 : _syncAlias(obj);
    if (result > 0) _syncReferenceFlags.set(result, +!!inherit);
    if (options & 1) _syncClose(handle);
    return result;
  };
  if (typeof ctx.isEventHandle !== 'function') {
    ctx.isEventHandle = handle => !!_syncGet(handle, SYNC_TYPE_EVENT);
  }
  if (typeof ctx.signalSyncHandle !== 'function') {
    ctx.signalSyncHandle = handle => {
      const obj = _syncGet(handle, SYNC_TYPE_EVENT);
      if (!obj) return 0;
      obj.signaled = true;
      return 1;
    };
  }
  if (typeof ctx.resetSyncHandle !== 'function') {
    ctx.resetSyncHandle = handle => {
      const obj = _syncGet(handle, SYNC_TYPE_EVENT);
      if (!obj) return 0;
      obj.signaled = false;
      return 1;
    };
  }
  const socketEventRecords = ctx.socketEventRecords || (ctx.socketEventRecords = new Map());

  const _env = (typeof process !== 'undefined' && process.env) ? process.env : {};
  // ---- the wire as guest Workers see it (lib/guest-rpc.js SLOT.NET_*) ----
  // A guest thread in a Worker reaches the three net_frame_* imports through
  // the RPC broker. To spare it a round trip per empty poll and per consumed
  // frame, the broker hands this table four shared words: the inbox depth,
  // kept current here on every arrival and consumption; a count of frames the
  // Workers consumed without asking (their peek already copied the bytes);
  // how many of those this side has shifted off the inbox; and VALID, 1 while
  // this side holds an arrival subscription to the current wire. Every read
  // of the inbox on this side applies the deferred consumptions first, so no
  // reader -- a Worker's next peek, this page's own instance, a sibling
  // thread -- is shown a frame that was already consumed.
  let netShared = null, netSubWire = null, netUnsub = null;
  const netSend = bytes => {
    const wire = ctx.vlanWire;
    if (!wire) return 1;
    if (traceNet) traceNet('send', bytes);
    return wire.send(bytes) ? 1 : 0;
  };
  const netCommitHead = () => {
    const wire = ctx.vlanWire;
    if (!wire) return;
    if (traceNet) { const f = wire.peek(); if (f) traceNet('recv', f); }
    wire.commit();
  };
  const netApplyDeferred = () => {
    const s = netShared;
    const owed = (Atomics.load(s.i32, s.COMMITS) - Atomics.load(s.i32, s.APPLIED)) | 0;
    if (owed <= 0) return;
    // Consumptions counted against a wire that has since been replaced named
    // that wire's frames; they are not applied to the new one.
    const wire = ctx.vlanWire;
    if (wire && wire === netSubWire) {
      for (let n = owed; n > 0 && wire.pending > 0; n--) netCommitHead();
    }
    Atomics.add(s.i32, s.APPLIED, owed);
  };
  // APPLIED (above) is stored before DEPTH, and a Worker reads DEPTH first.
  const netPublish = () => {
    const s = netShared;
    if (!s) return;
    netApplyDeferred();
    const wire = ctx.vlanWire;
    Atomics.store(s.i32, s.DEPTH, wire ? (wire.pending | 0) : 0);
  };
  const netRefresh = () => {
    const s = netShared;
    const wire = ctx.vlanWire || null;
    if (wire !== netSubWire) {
      Atomics.store(s.i32, s.VALID, 0);
      if (netUnsub) netUnsub();
      netUnsub = null;
      netApplyDeferred();   // against the old wire: counted, not applied
      netSubWire = wire;
      if (wire && typeof wire.addArrivalListener === 'function') netUnsub = wire.addArrivalListener(netPublish);
      netPublish();
      // No wire is an inbox that stays empty; a wire that cannot say when a
      // frame lands leaves every Worker asking, as before.
      Atomics.store(s.i32, s.VALID, (!wire || netUnsub) ? 1 : 0);
      return;
    }
    netPublish();
  };

  const log_api_exit = () => {};
  _emptyApiExitCallbacks.add(log_api_exit);
  const log = () => {};
  _emptyLogCallbacks.add(log);
  const host = {
    // --- Logging (override for tracing/UI) ---
    log,
    log_i32: (v) => { if (_env.DBG_INV) console.log('[LOG_I32]', '0x' + (v >>> 0).toString(16), v); },
    log_api_exit,
    log_block: quake2LoadObservation ? quake2LoadObservation.block : () => {},
    log_eip: () => {},

    // --- DirectX internal tracing hook (--trace-dx) ---
    // WAT calls this from Lock/Unlock/Blt/SetEntries/dx_present/Flip.
    dx_trace: (kind, slot, a, b, c) => {
      _noteDxSurfaceTraffic(kind, slot, a);
      if (kind === 5) {
        _noteDxPresent(slot);
        _dxPresentationActive = true;
        _noteGuestFrame({ kind: 'directdraw', slot: slot >>> 0 });
      }
    },
    // GPU stream v2: drain the WAT-written ring (docs/gpu-stream-v2.md).
    // GpsRing.api names the frontend, and so the consumer bridge (all of
    // them lib/gpu-stream-host.js underneath). Glide is the only one so far.
    gpu_stream_kick: (ring, mode) => {
      const gps = _gpsApiWord(), memory = ctx.getMemory();
      const api = Atomics.load(new Int32Array(memory.buffer || memory), ((ring >>> 0) >> 2) + gps.word) >>> 0;
      const bridge = api === gps.glide ? _glideBridge : api === gps.d3dim ? _d3dimGpsBridge()
        : api === 3 ? _glGpsBridge()
        : api === 4 ? (_d3d9StateProfile(), _d3d9GpsBackend() === 'none' ? { kick: () => 0 } : _d3d9GpsBridge() || { kick: () => 0 }) : null;
      if (!bridge) throw new Error(`GPU stream consumer is unavailable for ring api ${api}`);
      const result = bridge.kick(ring, mode);
      if (api === gps.d3dim && mode === 0 && ctx.createD3dimNodeOwner) {
        const e = ctx.exports || ctx.instance?.exports;
        // This API finishes normally, including its stdcall epilogue. Stop
        // before the next guest block, retaining any existing blocking reason.
        e.set_yield_state(e.get_yield_reason(), 1);
        ctx.onD3dimRenderYield?.(bridge.nodeOwner);
      }
      return result;
    },
    gpu_gl_call: (opcode, stackWa, aux) => {
      // Only a guest Worker may block on the native state guard. Page-side
      // execution must keep the event loop available to service the owner.
      if ((opcode | 0) === 0x30018) return 0;
      // Synchronous pre-GDI window access barrier. The GL frame is already
      // published; materialize it before WAT reads or modifies window bits.
      if ((opcode | 0) === 0x10002) {
        const resolve = () => {
          const renderer = ctx.renderer;
          if (renderer?.resolveGpuWindowReadback && !renderer.resolveGpuWindowReadback(stackWa,false))
            throw new Error('Unable to synchronize OpenGL window pixels for GDI');
          clearGLWindowOwnership(stackWa);
          return 1;
        };
        return resolve();
      }
      // Completed-source observation currently requires an owning guest
      // Worker command; cooperative execution keeps the original present.
      if (opcode === 0x20008 || opcode === 0x20009) return 0;
      // 0x20005/0x20006 queue a software-OpenGL draw or texture upload to
      // a host that attached a consumer -- the CLI's --d3d-worker encoder or
      // the shared render owner -- and 0x20001 fences them; everything else
      // returns 0 so the WAT caller takes its exact synchronous path. D3DIM
      // never leaves WAT (src/09abg-d3dim-gps.wat): its old software
      // protocol (0x20000 draw, 0x20002 ready, 0x20003 flip, 0x20004 clear)
      // is gone, and reaching here is a bug.
      if ((opcode | 0) === 0x20000 || ((opcode | 0) >= 0x20002 && (opcode | 0) <= 0x20004))
        throw new RangeError(`retired D3DIM host opcode 0x${(opcode >>> 0).toString(16)}; D3DIM is the GPU stream producer`);
      if ((opcode | 0) === 0x20001 || (opcode | 0) === 0x20005 || (opcode | 0) === 0x20006) {
        if (ctx.sharedRenderWorkerEnabled && _sharedD3DIM) return _sharedD3DIM.call(opcode, stackWa, aux);
        const d3dResult = ctx.d3dCommands ? ctx.d3dCommands.call(opcode, stackWa, aux) : 0;
        return d3dResult > 0 ? d3dResult | 0 : 0;
      }
      // A stream flush: the WAT encoder's 0x10008 WGL-mode query.
      if ((opcode | 0) === (_glCommandStream
        ? _glCommandStream.WAT_STREAM_FLUSH_OPCODE : 0x10001)) return _glWatAnswer(ctx.getMemory(), stackWa, aux);
      throw new RangeError(`unexpected direct OpenGL host call opcode ${opcode | 0}; WAT encoder required`);
    },
    // Internal batch endpoint used by the Worker broker. It is intentionally
    // not a WASM import: normal host-side execution exists only at batch
    // granularity now.
    gpu_gl_batch: batch => {
      if (!batch || batch.memoryOffset === undefined) throw new TypeError('OpenGL worker batch requires a shared-memory offset');
      return _glWatAnswer(batch.commandBuffer || ctx.getMemory(), batch.memoryOffset, batch.bytes);
    },
    da_image_resolve: _daResolveImage,
    da_image_blit: _daBlitImage,

    // --- WAT-native control paint tracing (--trace-ctrl) ---
    // Overridden below when the category is on; a no-op otherwise so the
    // call costs nothing on the normal path.
    ctrl_paint_trace: () => {},
    erase_trace: () => {},

    // A guest access no mapping covers. Only ever called when --fault-null
    // armed the WAT-side flag, so the address plus the EIP that reached for it
    // is the whole point of asking -- but only for the first few per EIP. A
    // guest that faults in a loop faults millions of times, and printing all of
    // them does not say anything the first few did not: the run is already over
    // when one EIP owns 600,000 faults, and what you need then is the EIP and
    // the range it walked, not every step of it.
    //
    // Past the budget the reporting is not merely noisy, it is fatal. Node's
    // process.stdout is ASYNCHRONOUS when it is a pipe, so a console.log the
    // reader cannot keep up with queues in the writer's heap instead of
    // blocking -- and a guest scanning a NULL array outruns any reader. Black &
    // White 2 killed a 1090-second run that way: the host V8 heap reached 4GB
    // and aborted inside console.log itself, with the guest's own bug never
    // reported because the diagnostic for it was what ran out of memory.
    unmapped_trace: (ga, eip) => {
      const key = eip >>> 0, address = ga >>> 0;
      let seen = unmappedFaults.get(key);
      if (!seen) {
        hookUnmappedFaultReport();
        unmappedFaults.set(key, seen = { count: 0, low: address, high: address });
      }
      seen.count++;
      if (address < seen.low) seen.low = address;
      if (address > seen.high) seen.high = address;
      if (seen.count <= UNMAPPED_FAULTS_PER_EIP) {
        console.log(`[fault] unmapped guest access 0x${address.toString(16)}`
          + ` from eip=0x${key.toString(16)}`);
      } else if (seen.count === UNMAPPED_FAULTS_PER_EIP + 1) {
        console.log(`[fault] eip=0x${key.toString(16)} has faulted`
          + ` ${UNMAPPED_FAULTS_PER_EIP} times; further faults from it are counted,`
          + ' not printed (see the [fault] census at exit)');
      }
    },

    // Synchronous system-heap authority. Allocation handles authorize heap
    // APIs; scalar byte accesses and CAS never translate to private memory.
    shared_heap: (op, a, b, c, d) => {
        // A linear pointer into another process's authority cannot be supplied.
        // Keep unsupported raw-pointer/atomic paths explicit, never a mirror.
        if (op === 12) throw new Error('ESHAREDHEAP_LINEAR_ACCESS: use authority memory operations');
        const service = ctx.sharedHeapOperation || (typeof process !== 'undefined' && process.versions?.node
          ? require('./thread-manager').ThreadManager.sharedHeapOperation : _sharedHeapAuthority?.systemOperation);
        if (!service) {
          if (op >= 10) throw new Error('ESHAREDHEAP_ACCESS: no system authority');
          return op === 7 ? 0 : 0xf0000032 | 0;
        }
        const result = service(op, a, b, c, d, ctx.getMemory().buffer || ctx.getMemory());
        if (op >= 10 && result.error) throw new Error('ESHAREDHEAP_ACCESS: unattached authority');
        // Return API errors with the value in the same RPC. A separate error
        // query races with other browser CPUs using this host import. The
        // marker cannot be a heap handle, shared pointer, size or BOOL; raw
        // memory reads are never decoded as API results. HeapValidate leaves
        // LastError alone and reports an invalid handle as FALSE.
        if (result.error) return op === 7 ? 0 : (0xf0000000 | result.error);
        return result.value | 0;
    },
    // A guest allocation we could not serve. Always logged: the first refused
    // allocation is the useful diagnosis before a caller dereferences NULL.
    heap_oom_trace: (size, reason, guest = 0, branch = 0) => {
      // VM attempts can fail internally and recover. Keep them distinct from
      // guest API failures, and silent unless the existing host trace is selected.
      if (reason === 6) {
        if (!ctx.traceHost?.has('heap_oom_trace')) return;
        const why = {1: 'split minimum exhausted', 2: 'lease mutation busy',
          3: 'larger than maximum backing extent', 4: 'guest end overflow',
          5: 'map record table full', 6: 'coalesced page publication refused',
          7: 'appended page publication refused'}[branch] || 'unknown';
        console.log(`[vm-rejection] guest=0x${(guest >>> 0).toString(16)} size=${size >>> 0} branch=${branch} (${why})`);
        return;
      }
      // $heap_alloc's first-fit walk met a block twice: the free list is a
      // cycle (a double free or a use-after-free link). The walk cut it there
      // and served the request from the bump path; blocks past the cut leak.
      // Always logged: this is guest heap corruption, not a length limit.
      if (reason === 7) {
        console.log(`[heap] free-list cycle at block 0x${(guest >>> 0).toString(16)} after ${branch >>> 0} steps`
          + ` (request ${size >>> 0} bytes): list cut there, later blocks leaked`);
        return;
      }
      const why = {
        1: 'bump arena full, low reserve and sparse arena both refused',
        2: 'sparse arena: no guest address space left to reserve',
        3: 'sparse arena: reserved range could not be committed',
        // $heap_arena_register refused: all 1024 HEAP_ARENAS slots are taken
        // (it used to read "map record table full (MAX_VIRTUAL_MAPS)", which is
        // a different table, and sent a B&W2 investigation the wrong way).
        4: 'sparse arena: heap arena table full (1024 slots)',
        5: 'request refused as too large or overflowing',
      }[reason] || `reason=${reason}`;
      console.log(`[heap] OOM: ${size >>> 0} bytes (0x${(size >>> 0).toString(16)}) — ${why}`);
      // The size is the diagnosis, and the size was computed by the caller --
      // so name the caller. A refused allocation this large is almost never a
      // program that genuinely wanted the memory; it is a count or a pointer
      // difference that went wrong several frames up, and by the time the CRT
      // allocator sees it every register that could say where is gone. The
      // walk is the same one --trace-stack uses, and it only runs on a
      // refusal, so a healthy run never pays for it.
      try {
        const e = ctx.exports;
        if (!e || !_traceFmt || typeof _traceFmt.walkFrames !== 'function') return;
        const dv = new DataView(ctx.getMemory());
        const chain = _traceFmt.walkFrames(() => e.get_ebp(), dv, _guestToWasm, 16);
        const hex = v => '0x' + (v >>> 0).toString(16).padStart(8, '0');
        const eip = typeof e.get_eip === 'function' ? e.get_eip() : 0;
        console.log(`  requested from eip=${hex(eip)}`
          + (chain.length ? ` frames=[${chain.map(hex).join(' <- ')}]`
                          : ' (no EBP chain: frame-pointer-omitted caller)'));
        // The EBP chain is not enough here and cannot be. A statically linked
        // MSVC CRT omits the frame pointer through operator new and malloc, so
        // the chain's first entry is already several frames above the code that
        // computed the size -- which is the one fact worth having. Scan the
        // stack for return addresses as well; between the two, the real call
        // site is in the list.
        if (typeof _traceFmt.scanStackReturns === 'function'
            && typeof e.get_esp === 'function') {
          const base = typeof e.get_image_base === 'function' ? e.get_image_base() >>> 0 : 0;
          // Bounded by the image the loader actually mapped, so a stack slot
          // holding a heap pointer or a small integer is rejected without a
          // memory probe. 64MB is far past any PE we load and still excludes
          // the guest heap and stack.
          const isCode = v => base && v > base && v < base + 0x4000000;
          const hits = _traceFmt.scanStackReturns(e.get_esp() >>> 0, dv, _guestToWasm, isCode);
          if (hits.length) {
            console.log('  stack call sites (candidates, stack order): '
              + hits.map(h => hex(h.ret)).join(' '));
          }
        }
      } catch (_) { /* a diagnostic must never be the thing that kills the run */ }
    },

    ctrl_sb_trace: () => {},

    // Reported by UnhandledExceptionFilter: a fault that every registered SEH
    // handler declined. The code and the faulting address are the whole
    // diagnosis -- the API that reports it is never the API at fault -- so
    // name the exception rather than the messenger.
    unhandled_exception: (code, flags, addr, filter) => {
      const hex = v => '0x' + (v >>> 0).toString(16).padStart(8, '0');
      const NAMES = {
        0x80000003: 'BREAKPOINT',
        0xC0000005: 'ACCESS_VIOLATION',
        0xC0000006: 'IN_PAGE_ERROR',
        0xC000001D: 'ILLEGAL_INSTRUCTION',
        0xC0000025: 'NONCONTINUABLE_EXCEPTION',
        0xC0000026: 'INVALID_DISPOSITION',
        0xC000008C: 'ARRAY_BOUNDS_EXCEEDED',
        0xC000008D: 'FLT_DENORMAL_OPERAND',
        0xC000008E: 'FLT_DIVIDE_BY_ZERO',
        0xC000008F: 'FLT_INEXACT_RESULT',
        0xC0000090: 'FLT_INVALID_OPERATION',
        0xC0000091: 'FLT_OVERFLOW',
        0xC0000092: 'FLT_STACK_CHECK',
        0xC0000093: 'FLT_UNDERFLOW',
        0xC0000094: 'INT_DIVIDE_BY_ZERO',
        0xC0000095: 'INT_OVERFLOW',
        0xC0000096: 'PRIV_INSTRUCTION',
        0xC00000FD: 'STACK_OVERFLOW',
        0xE06D7363: 'CXX_EXCEPTION',
      };
      const named = NAMES[code >>> 0];
      console.error(`\n=== UNHANDLED EXCEPTION: ${named || 'code'} ${hex(code)} ===`);
      console.error(`  at ${hex(addr)}  flags ${hex(flags)}` +
        (filter ? `  top-level filter ${hex(filter)} (not re-entered)` : '  no top-level filter'));
      if (ctx.exports && ctx.exports.get_eip) {
        const e = ctx.exports;
        console.error(`  reported from EIP ${hex(e.get_eip())} ESP ${hex(e.get_esp())}`);
      }
    },

    // A C++ throw (RaiseException 0xE06D7363). MSVC packs the payload as
    // lpArguments = { magic, object*, ThrowInfo* }, and ThrowInfo+12 points at
    // a CatchableTypeArray whose entries name the thrown type and each of its
    // bases. The type name is the entire diagnosis for an MFC failure --
    // CResourceException, CFileException and CMemoryException all die at the
    // same place in the CRT, and the exit code says only "some C++ exception".
    //
    // This prints in both hosts, unconditionally: an MFC throw that reaches
    // here is rare, and when it is caught the line costs one log entry, while
    // when it is not it is the only thing that names what went wrong.
    cxx_throw: (argsPtr) => {
      const hex = v => '0x' + (v >>> 0).toString(16).padStart(8, '0');
      const e = ctx.exports;
      if (!e || !argsPtr) return;
      try {
        const g2w = ctx.g2w || _guestToWasm;
        const dv = new DataView(e.memory.buffer);
        const objPtr = dv.getUint32(g2w(argsPtr + 4), true);
        const throwInfo = dv.getUint32(g2w(argsPtr + 8), true);
        // A rethrow (`throw;`) carries a null ThrowInfo -- there is no type to
        // name, and following the null would read guest address 12.
        if (!throwInfo) {
          console.error(`[C++ throw] rethrow (obj ${hex(objPtr)})`);
          return;
        }
        const pCTA = dv.getUint32(g2w(throwInfo + 12), true);
        const nCT = pCTA ? dv.getUint32(g2w(pCTA), true) : 0;
        const names = [];
        for (let i = 0; i < nCT && i < 6; i++) {
          const pCT = dv.getUint32(g2w(pCTA + 4 + i * 4), true);
          const pType = pCT ? dv.getUint32(g2w(pCT + 4), true) : 0;
          if (pType) names.push(readStr(g2w(pType + 8), 80));
        }
        console.error(`[C++ throw] ${names.length ? names.join(' <- ') : '(unnamed type)'}` +
          `  obj ${hex(objPtr)} at EIP ${hex(e.get_eip())}`);
      } catch (err) {
        console.error(`[C++ throw] args ${hex(argsPtr)} (decode failed: ${err && err.message})`);
      }
    },

    // docs/uop-tier-design.md §53: the runtime µop JIT benchmark's call
    // (slot, pc, budget) -> pc. Only tools/uop-jit-rt-preload.cjs arms 07j's
    // runtime JIT, and it supplies the real import; nothing else reaches this.
    uop_jit_call: () => { throw new Error('uop_jit_call: the runtime µop JIT is not armed (tools/uop-jit-rt-preload.cjs)'); },

    // --- Crash/debug ---
    crash_unimplemented: (namePtr, esp, eip, ebp, workerApiId) => {
      const name = readStr(namePtr, 128);
      const hex = v => '0x' + (v >>> 0).toString(16).padStart(8, '0');
      console.error(`\n=== UNIMPLEMENTED API: ${name || '(null/ordinal)'} ===`);
      if (name === '<ord>' && ctx.exports) {
        // COM methods and resolved ordinals dispatch with the "<ord>"
        // placeholder; the dispatcher records which api_id it was.
        const id = workerApiId !== undefined ? workerApiId | 0
          : ctx.exports.get_ord_api_id ? ctx.exports.get_ord_api_id() | 0 : -1;
        const entry = id >= 0 && ctx.apiTable ? ctx.apiTable[id] : null;
        if (entry && entry.id === id) console.error(`  dispatched as: ${entry.name} (api #${id})`);
        else {
          const ord = describeOrdinalCall(esp);
          if (ord) console.error(`  ordinal import: ${ord}`);
        }
      }
      console.error(`  EIP: ${hex(eip)}  ESP: ${hex(esp)}  EBP: ${hex(ebp)}`);
      if (ctx.exports) {
        const e = ctx.exports;
        console.error(`  EAX: ${hex(e.get_eax())}  ECX: ${hex(e.get_ecx())}  EDX: ${hex(e.get_edx())}  EBX: ${hex(e.get_ebx())}`);
        console.error(`  ESI: ${hex(e.get_esi())}  EDI: ${hex(e.get_edi())}`);
        const g2w = ctx.g2w || _guestToWasm;
        const dv = new DataView(e.memory.buffer);
        console.error('  Stack:');
        for (let i = 0; i < 16; i++) {
          const addr = esp + i * 4;
          const val = dv.getUint32(g2w(addr), true);
          console.error(`    [${hex(addr)}] = ${hex(val)}${i === 0 ? '  <- ret addr' : ''}`);
        }
      }
      console.error('  FATAL: implement this API');
      ctx.lastUnimplemented = name || `(ordinal@${hex(namePtr)})`;
    },

    // --- System ---
    get_screen_size: () => {
      const r = ctx.renderer;
      const w = r ? r.canvas.width : 640;
      const h = r ? r.canvas.height : 480;
      return (w & 0xFFFF) | ((h & 0xFFFF) << 16);
    },
    set_wallpaper: (pathWa, tiled) => {
      const path = readStr(pathWa);
      const bytes = _readVfsFile(path);
      if (bytes) return _applyWallpaper(path, bytes, tiled);
      // Not mounted. Where a miss can still be fetched (the page), pull it off
      // the main thread and hang it on the desktop when it lands — a wallpaper
      // is the one thing in Win32 that can appear a beat late without any
      // caller noticing, and the app is told the same TRUE it used to get back
      // when that read blocked the tab. Where a miss is final (the CLI reads a
      // real directory), the file is simply not there.
      if (!ctx.readFileAsync) return 0;
      _readVfsFileAsync(path).then(late => {
        if (late) _applyWallpaper(path, late, tiled);
      });
      return 1;
    },
    // Window property store for GetPropA/SetPropA
    show_find_dialog: (dlgHwnd, ownerHwnd, frGuestAddr) => {
      // Bare log only — the WAT side ($create_findreplace_dialog) drives
      // all renderer state via host_register_dialog_frame. The
      // [FindTextA] log line is the existing test gate's anchor.
      console.log(`[FindTextA] hwnd=0x${dlgHwnd.toString(16)} owner=0x${ownerHwnd.toString(16)} fr=0x${frGuestAddr.toString(16)}`);
      return dlgHwnd;
    },
    shell_about: (dlgHwnd, ownerHwnd, appPtr) => {
      console.log(`[ShellAbout] dlg=0x${dlgHwnd.toString(16)} owner=0x${ownerHwnd.toString(16)} "${readStr(appPtr)}"`);
      return 1;
    },
    shell_execute: (hwnd, opWa, fileWa, paramsWa, dirWa, nShow) => {
      const op = opWa ? readStr(opWa) : 'open';
      const file = fileWa ? readStr(fileWa) : '';
      const params = paramsWa ? readStr(paramsWa) : '';
      console.log(`[ShellExecute] hwnd=0x${hwnd.toString(16)} op="${op}" file="${file}" params="${params}"`);
      // Browser: try to open links in new tab
      if (typeof window !== 'undefined' && file.startsWith('http')) {
        window.open(file, '_blank');
        return 33;
      }
      return 33; // Success
    },
    notify_icon: (action, hwnd, id, flags, callbackMessage, hIcon, tipWa, tipCap) => {
      const renderer = ctx.renderer;
      if (!renderer || typeof renderer.updateNotifyIcon !== 'function') return 0;
      const cap = Math.max(0, Math.min(64, tipCap | 0));
      return renderer.updateNotifyIcon(ctx.instance || ctx, action | 0, {
        hwnd: hwnd >>> 0,
        id: id >>> 0,
        flags: flags >>> 0,
        callbackMessage: callbackMessage >>> 0,
        hIcon: hIcon >>> 0,
        tip: (tipWa && cap) ? readStr(tipWa >>> 0, cap) : '',
      }) ? 1 : 0;
    },
    // exit_windows(mode): the guest asked for the machine to go down (Shut
    // Down Windows dialog, ExitWindowsEx). mode 0 stand by, 1 shut down,
    // 2 restart, 3 log off. Headless has no box to power off, so the request
    // is only logged -- the process still quits through its own quit flag.
    // The browser host (host.js) runs the real shutdown sequence in
    // lib/shutdown.js.
    exit_windows: (mode) => {
      const names = ['standby', 'shutdown', 'restart', 'logoff'];
      console.log(`[ExitWindows] mode=${mode} (${names[mode] || 'unknown'})`);
      return 1;
    },
    // Open / Save dialog web hooks. Default impls are headless no-ops:
    // - has_dom() returns 0, so $create_open_dialog skips the upload/
    //   download buttons in test/render-png contexts.
    // - pick_file_upload / file_download are unreachable from headless
    //   tests but defined as no-ops for safety in case has_dom is overridden.
    // The browser host (host.js) overrides all three with real DOM impls.
    has_dom: () => 0,
    pick_file_upload: (dlgHwnd, destDirWa) => { /* headless no-op */ },
    file_download: (pathWa) => { /* headless no-op */ },

    // WAT-driven dialog frame registration. Called from $create_about_dialog
    // (and any future $create_xxx_dialog) — JS adds a renderer.windows[]
    // entry but does no Win32 logic. The dialog children come from
    // $ctrl_create_child and are walked via _drawWatChildren during paint.
    //
    //   kind bit 0 = isAboutDialog (modal block flag)
    //   kind bit 1 = isFindDialog
    //   kind bit 2 = isPopup (WS_POPUP — no caption/border chrome, drawn at win.x/win.y)
    register_dialog_frame: (dlgHwnd, ownerHwnd, titleWa, w, h, kind) => {
      const r = typeof ctx.renderer === 'function' ? ctx.renderer() : ctx.renderer;
      if (!r) return;
      const title = readStr(titleWa);
      const parentWin = r.windows[ownerHwnd];
      let px = parentWin ? parentWin.x : 0;
      let py = parentWin ? parentWin.y : 0;
      const isPopup = !!(kind & 4);
      // The owner can sit far enough right/down that owner+40 hangs off the
      // screen — VB's hidden top-level form is one such owner. A dialog the
      // user cannot reach is worse than one that is not exactly cascaded.
      if (!isPopup && r.canvas) {
        px = Math.max(0, Math.min(px, r.canvas.width - w - 40));
        py = Math.max(0, Math.min(py, r.canvas.height - h - 40));
      }
      r.windows[dlgHwnd] = {
        hwnd: dlgHwnd, style: isPopup ? 0x80000000 : 0x80C80000, title,
        x: px + 40, y: py + 40, w, h,
        visible: !isPopup, isChild: false, menu: null, controls: [],
        isDialog: !isPopup,
        isAboutDialog: !!(kind & 1),
        isFindDialog:  !!(kind & 2),
        isPopup,
        hasCaption: !isPopup,
        ownerHwnd, zOrder: r._nextZ + (isPopup ? 1000000 : 0),
        processId: (ctx.processId >>> 0) || 1000,
        _lookupProcess: ctx.windowLookupLifetime,
        wasm: r.wasm, wasmMemory: r.wasmMemory,
      };
      r._nextZ++;
      // Populate clientRect so WAT can call host_erase_background right after
      // registration to fill the back-canvas with COLOR_BTNFACE.
      r._computeClientRect(r.windows[dlgHwnd]);
      r.invalidate(dlgHwnd);
    },
    message_box: (hWnd, textPtr, captionPtr, uType) => {
      console.log(`[MessageBox] "${readStr(captionPtr)}": "${readStr(textPtr)}"`);
      return 1;
    },
    exit: (code) => {
      ctx.vfs?.closeAllDiskHandles?.();
      _audioHost.imports.beep_shutdown();
      console.log('[Exit] code=' + code);
      if (ctx.onExit) ctx.onExit(code);
    },
    // Mixer, MCI, MIDI, voices, waveOut and waveIn — see lib/host-audio.js.
    // They are spread in rather than nested so the guest still imports one
    // flat namespace.
    ..._audioHost.imports,
    // The guest's clock. Every timing API the guest can see comes from here,
    // so this is the one place that decides whether "wait 20ms" means 20ms of
    // the user's life or 20ms of emulated time.
    get_ticks: () => (ctx.guestNowMs ? ctx.guestNowMs() : Date.now()) & 0x7FFFFFFF,
    // Wall clock, deliberately NOT the guest clock. get_ticks above is the
    // guest's own notion of time and a harness is free to synthesise it —
    // test/run.js derives it from the batch counter, so "3000 ms" of it can be
    // fifteen batches. Anything timing out a wait on real-world progress (a
    // peer in another process answering, for instance) has to ask this one.
    // A test that has to wait such a bound out passes its own clock.
    real_time_ms: () => (ctx.realNowMs ? ctx.realNowMs() : Date.now()) & 0x7FFFFFFF,
    // Process pointer-key initialization requires host CSPRNG bits. Workers
    // publish the winning value atomically in shared native process memory.
    entropy_u32: () => {
      if (ctx.entropySeed != null) {
        // xorshift32 over the seed (--entropy-seed): deterministic boots.
        let x = (ctx._entropyState || ctx.entropySeed || 0x9e3779b9) >>> 0;
        x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
        ctx._entropyState = x;
        return x | 0;
      }
      const crypto = globalThis.crypto || require('node:crypto').webcrypto;
      return crypto.getRandomValues(new Uint32Array(1))[0] | 0;
    },
    // GetLocalTime/GetSystemTime/GetSystemTimeAsFileTime are calendar APIs,
    // not elapsed-time APIs. Keep them on the real wall clock even when a CLI
    // harness accelerates guest timers through guestNowMs. `kind` selects UTC
    // SYSTEMTIME (0), local SYSTEMTIME (1), UTC FILETIME (2), or the Win32
    // Bias in effect right now (3): one int32, minutes, UTC = local + Bias.
    // Kind 3 is read off the same Date the local SYSTEMTIME of kind 1 comes
    // from, so GetTimeZoneInformation / FileTimeToLocalFileTime agree with
    // GetLocalTime whatever zone the host runs in. Kind 4 reads a local
    // SYSTEMTIME and sets only the virtual process calendar (BOOL result).
    // outWA must be LINEAR for the whole record (up to 16 bytes): WAT passes
    // an emulator heap scratch or a $guest_span_in span, never a raw $g2w of
    // the guest's pointer, which is good for one guest page only.
    pit_io: (port, value, write, width) => ctx.pitTimer.io(port, value, write, width),
    cmos_io: (port, value, write) => ctx.cmosRtc.io(port, value, write),
    wall_clock: (outWA, kind) => {
      try {
        outWA >>>= 0;
        kind >>>= 0;
        if (!outWA || kind > 4) return 0;
        const now = ctx.calendarClock.now();
        const dv = new DataView(ctx.getMemory());
        if (kind === 4) {
          // SetLocalTime: ignore wDayOfWeek, reject normalized/invalid dates.
          // Windows uses the bias at the OLD instant, including DST. A second
          // call may be needed after crossing a DST boundary (Microsoft API).
          const f = Array.from({ length: 8 }, (_, i) => dv.getUint16(outWA + i * 2, true));
          const [year, month, , day, hour, minute, second, ms] = f;
          if (year < 1601 || year > 30827 || month < 1 || month > 12 ||
              day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59 || ms > 999) return 0;
          const local = Date.UTC(year, month - 1, day, hour, minute, second, ms);
          const date = new Date(local);
          if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return 0;
          const target = local + new Date(now).getTimezoneOffset() * 60000;
          if (!Number.isFinite(target)) return 0;
          ctx.calendarClock.offsetMs += target - now;
          return 1;
        }
        if (kind === 3) {
          dv.setInt32(outWA, new Date(now).getTimezoneOffset(), true);
          ctx.exports?.page_watch_write?.(outWA, 4);
          return 1;
        }
        if (kind === 2) {
          const ticks = 116444736000000000n + BigInt(Math.trunc(now)) * 10000n;
          dv.setUint32(outWA, Number(ticks & 0xFFFFFFFFn), true);
          dv.setUint32(outWA + 4, Number((ticks >> 32n) & 0xFFFFFFFFn), true);
          ctx.exports?.page_watch_write?.(outWA, 8);
          return 1;
        }
        const date = new Date(now);
        const local = kind === 1;
        const get = name => date[`${local ? 'get' : 'getUTC'}${name}`]();
        dv.setUint16(outWA, get('FullYear'), true);
        dv.setUint16(outWA + 2, get('Month') + 1, true);
        dv.setUint16(outWA + 4, get('Day'), true);
        dv.setUint16(outWA + 6, get('Date'), true);
        dv.setUint16(outWA + 8, get('Hours'), true);
        dv.setUint16(outWA + 10, get('Minutes'), true);
        dv.setUint16(outWA + 12, get('Seconds'), true);
        dv.setUint16(outWA + 14, get('Milliseconds'), true);
        ctx.exports?.page_watch_write?.(outWA, 16);
        return 1;
      } catch (_) {
        return 0;
      }
    },
    yield: (reason) => { /* no-op in CLI — browser host can use this to pause */ },
    // Overridden by whichever host owns a ThreadManager. With no threads
    // there is nobody to give a turn to, and 0 tells WAT to stop asking.
    cs_pump: () => 0,
    cs_released: () => 0,
    // No synchronous lazy-read fill without a host that can await one (host.js
    // overrides it for the browser): the nested run keeps its old give-up path.
    io_fill_sync: () => 0,

    // ---- Virtual LAN wire (docs/virtual-lan-party.md) ----
    // ctx.vlanWire is a lib/vlan-wire.js endpoint, or absent when this
    // process is not in a room. With no wire the room is this process
    // alone: sends succeed into nothing and nothing ever arrives, which is
    // exactly how a machine with no cable behaves. WAT still routes every
    // in-process connection through its own table, so a solo run is
    // unaffected.
    net_frame_send: (framePtr, len) => {
      if (!ctx.vlanWire) return 1;
      if (len <= 0) return 1;
      return netSend(new Uint8Array(ctx.getMemory(), framePtr, len).slice());
    },
    net_frame_peek: (bufPtr, cap) => {
      if (netShared) netRefresh();
      const wire = ctx.vlanWire;
      if (!wire) return 0;
      const frame = wire.peek();
      if (!frame) return 0;
      if (frame.length > cap) return -1;
      new Uint8Array(ctx.getMemory(), bufPtr, frame.length).set(frame);
      ctx.exports?.page_watch_write?.(bufPtr, frame.length);
      return frame.length;
    },
    net_frame_commit: () => {
      if (netShared) netApplyDeferred();
      netCommitHead();
      if (netShared) netPublish();
    },
    // The guest is about to use the room for the first time. A host that has
    // to ask a person which room — the browser's lobby — sets ctx.openLanLink
    // and answers 0 until that returns; everything else is already as
    // connected as it will ever be and says so. Never async: the guest parks
    // on 0 and asks again, so this must answer from state, not wait for it.
    // `why`: 1 socket, 2 DirectPlay host, 3 DirectPlay join, 4 DirectPlay
    // search (src/01-header.wat).
    net_link_open: why => {
      if (ctx.vlanWire) return 1;
      if (typeof ctx.openLanLink !== 'function') return 1;
      return ctx.openLanLink(why | 0) ? 1 : 0;
    },


    resolve_ordinal: (dllNameWA, ordinal) => {
      const dllName = readStr(dllNameWA).toUpperCase();
      const key = dllName + '#' + ordinal;
      // Ordinal 99 is unnamed in the authentic Win98 SE KERNEL32 export
      // table (RVA 0x1e260). Its native body classifies standard/daylight
      // time after an optional cache refresh.
      const ORDINAL_MAP = {
        'KERNEL32.DLL#35': 'LoadLibrary16',
        'KERNEL32.DLL#36': 'FreeLibrary16',
        'KERNEL32.DLL#37': 'GetProcAddress16',
        'KERNEL32.DLL#99': 'KERNEL32_Ordinal99',
        // Shell32 ordinal exports (undocumented Win9x APIs)
        'SHELL32.DLL#2': 'SHChangeNotifyRegister',
        'SHELL32.DLL#4': 'SHChangeNotifyDeregister',
        'SHELL32.DLL#60': 'ExitWindowsDialog',
        'SHELL32.DLL#61': 'RunFileDlg',
        'SHELL32.DLL#62': 'PickIconDlg',
        'SHELL32.DLL#63': 'GetFileNameFromBrowse',
        'SHELL32.DLL#71': 'IsLFNDriveA',
        'SHELL32.DLL#152': 'SHGetSpecialFolderLocation',
        'SHELL32.DLL#165': 'SHGetPathFromIDListA',
        'SHELL32.DLL#167': 'SHBrowseForFolderA',
        'SHELL32.DLL#181': 'RegisterShellHook',
        'SHELL32.DLL#184': 'ArrangeWindows',
        'SHELL32.DLL#232': 'SHFileOperationA',
        'SHELL32.DLL#640': 'NTSHChangeNotifyRegister',
        // COMCTL32 ordinal exports (named ones have low ordinals)
        'COMCTL32.DLL#2': 'MenuHelp',
        'COMCTL32.DLL#3': 'ShowHideMenuCtl',
        'COMCTL32.DLL#4': 'GetEffectiveClientRect',
        'COMCTL32.DLL#5': 'DrawStatusTextA',
        'COMCTL32.DLL#6': 'CreateStatusWindowA',
        'COMCTL32.DLL#7': 'CreateToolbar',
        'COMCTL32.DLL#8': 'CreateMappedBitmap',
        'COMCTL32.DLL#17': 'InitCommonControls',
        // COMCTL32 internal heap (ordinal-only)
        'COMCTL32.DLL#71': 'Comctl32_Alloc',
        'COMCTL32.DLL#72': 'Comctl32_ReAlloc',
        'COMCTL32.DLL#73': 'Comctl32_Free',
        'COMCTL32.DLL#74': 'Comctl32_GetSize',
        // COMCTL32 DSA/DPA utility (ordinal-only)
        'COMCTL32.DLL#320': 'DSA_Create',
        'COMCTL32.DLL#321': 'DSA_Destroy',
        'COMCTL32.DLL#322': 'DSA_GetItem',
        'COMCTL32.DLL#323': 'DSA_GetItemPtr',
        'COMCTL32.DLL#324': 'DSA_InsertItem',
        'COMCTL32.DLL#326': 'DSA_DeleteItem',
        'COMCTL32.DLL#328': 'DPA_Create',
        'COMCTL32.DLL#329': 'DPA_Destroy',
        'COMCTL32.DLL#332': 'DPA_GetPtr',
        'COMCTL32.DLL#334': 'DPA_InsertPtr',
        'COMCTL32.DLL#336': 'DPA_DeletePtr',
        'COMCTL32.DLL#337': 'DPA_DeleteAllPtrs',
        // COMCTL32 string utilities (ordinal-only, later in shlwapi)
        'COMCTL32.DLL#350': 'StrChrA',
        'COMCTL32.DLL#357': 'StrToIntA',
        // Named exports at higher ordinals
        'COMCTL32.DLL#84': 'InitCommonControlsEx',
        // WSOCK32 ordinal exports
        'WSOCK32.DLL#1': 'accept',
        'WSOCK32.DLL#2': 'bind',
        'WSOCK32.DLL#3': 'closesocket',
        'WSOCK32.DLL#4': 'connect',
        'WSOCK32.DLL#5': 'getpeername',
        'WSOCK32.DLL#6': 'getsockname',
        'WSOCK32.DLL#7': 'getsockopt',
        'WSOCK32.DLL#8': 'htonl',
        'WSOCK32.DLL#9': 'htons',
        'WSOCK32.DLL#10': 'inet_addr',
        'WSOCK32.DLL#11': 'inet_ntoa',
        'WSOCK32.DLL#12': 'ioctlsocket',
        'WSOCK32.DLL#13': 'listen',
        'WSOCK32.DLL#14': 'ntohl',
        'WSOCK32.DLL#15': 'ntohs',
        'WSOCK32.DLL#16': 'recv',
        'WSOCK32.DLL#17': 'recvfrom',
        'WSOCK32.DLL#18': 'select',
        'WSOCK32.DLL#19': 'send',
        'WSOCK32.DLL#20': 'sendto',
        'WSOCK32.DLL#21': 'setsockopt',
        'WSOCK32.DLL#22': 'shutdown',
        'WSOCK32.DLL#23': 'socket',
        'WSOCK32.DLL#109': 'WSASetBlockingHook',
        'WSOCK32.DLL#110': 'WSAUnhookBlockingHook',
        'WSOCK32.DLL#115': 'WSAStartup',
        'WSOCK32.DLL#116': 'WSACleanup',
        // OLEAUT32 — BSTR and variant management. InstallShield 11 imports
        // the byte-length BSTR pair by ordinal; mapping ordinal 150 to
        // LoadTypeLib fabricated TYPE_E_CANTLOADLIBRARY when installation
        // began. LoadTypeLib itself is ordinal 161.
        'OLEAUT32.DLL#2': 'SysAllocString',
        'OLEAUT32.DLL#4': 'SysAllocStringLen',
        'OLEAUT32.DLL#5': 'SysReAllocStringLen',
        'OLEAUT32.DLL#6': 'SysFreeString',
        'OLEAUT32.DLL#7': 'SysStringLen',
        // Wine's oleaut32.spec: 8 stdcall VariantInit(ptr), matching the
        // static system-ordinal resolver in src/08b-dll-loader.wat.
        'OLEAUT32.DLL#8': 'VariantInit',
        'OLEAUT32.DLL#9': 'VariantClear',
        'OLEAUT32.DLL#10': 'VariantCopy',
        'OLEAUT32.DLL#11': 'VariantCopyInd',
        'OLEAUT32.DLL#12': 'VariantChangeType',
        'OLEAUT32.DLL#25': 'SafeArrayGetElement',
        'OLEAUT32.DLL#26': 'SafeArrayPutElement',
        'OLEAUT32.DLL#17': 'SafeArrayGetDim',
        'OLEAUT32.DLL#27': 'SafeArrayCopy',
        'OLEAUT32.DLL#19': 'SafeArrayGetUBound',
        'OLEAUT32.DLL#20': 'SafeArrayGetLBound',
        'OLEAUT32.DLL#148': 'SafeArrayPtrOfIndex',
        'OLEAUT32.DLL#149': 'SysStringByteLen',
        'OLEAUT32.DLL#150': 'SysAllocStringByteLen',
        // Pinned genuine OLEAUT32 export 162, also used by Sims' iKernel.
        'OLEAUT32.DLL#162': 'LoadRegTypeLib',
        // DirectSound ordinal exports
        'DSOUND.DLL#1': 'DirectSoundCreate',
        'DSOUND.DLL#2': 'DirectSoundEnumerateA',
        // DirectPlay (DPLAYX) — stubs that report "not available" so apps
        // fall back to single-player. Out of scope per directx.md.
        // Ordinals read off the retail DX6 dplayx.dll with tools/pe-exports.js:
        // 2 is DirectPlayEnumerateA (not the legacy DirectPlayEnumerate, which
        // is 9), and 3 is the W form. The WAT table in 08b-dll-loader.wat is
        // consulted first and says the same thing.
        'DPLAYX.DLL#1': 'DirectPlayCreate',
        'DPLAYX.DLL#2': 'DirectPlayEnumerateA',
        'DPLAYX.DLL#4': 'DirectPlayLobbyCreateA',
        'DPLAYX.DLL#9': 'DirectPlayEnumerate',
      };
      const name = ORDINAL_MAP[key];
      // Remember every ordinal left without a handler, so crash_unimplemented
      // can name "MFC42.DLL#1234" instead of the bare "<ord>" placeholder.
      // Most of these are harmless: the main PE's imports are resolved here
      // before its DLLs load, and a loaded DLL then re-points the IAT.
      const noteUnresolved = () => {
        const byOrd = ctx._unresolvedOrdinals || (ctx._unresolvedOrdinals = new Map());
        if (!byOrd.has(ordinal)) byOrd.set(ordinal, new Set());
        byOrd.get(ordinal).add(dllName);
      };
      if (!name) {
        noteUnresolved();
        if (ctx.verbose) console.log(`  [ordinal] ${dllName}#${ordinal} -> unknown`);
        return -1;
      }
      // Look up API ID by name hash (FNV-1a)
      const apiTable = ctx.apiTable;
      if (apiTable) {
        const entry = apiTable.find(e => e.name === name);
        if (entry) {
          if (ctx.verbose) console.log(`  [ordinal] ${dllName}#${ordinal} -> ${name} (API #${entry.id})`);
          return entry.id;
        }
      }
      noteUnresolved();
      if (ctx.verbose) console.log(`  [ordinal] ${dllName}#${ordinal} -> ${name} (no handler)`);
      return -1;
    },

    read_file: (pathWA, bufWA, maxLen) => {
      const path = readStr(pathWA);
      if (ctx.readFile) {
        const data = ctx.readFile(path);
        if (data && data.length > 0) {
          const len = Math.min(data.length, maxLen);
          new Uint8Array(ctx.getMemory(), bufWA, len).set(data.subarray ? data.subarray(0, len) : data.slice(0, len));
          ctx.exports?.page_watch_write?.(bufWA, len);
          return len;
        }
      }
      return 0;
    },

    // Return the packed RT_ICON/ICO image selected for one logical icon group.
    // The host only walks the file container; WAT decodes the DIB and owns the
    // resulting HICON. A null destination is the ExtractIconEx count query.
    // Negative results are Win32 error codes for the WAT wrapper to publish.
    shell_extract_icon_resource: (pathWA, wide, iconIndex, wantedSize, dstWA, capacity) => {
      const path = wide ? readStrW(pathWA) : readStr(pathWA);
      const data = _readVfsFile(path);
      if (!data) return -2; // ERROR_FILE_NOT_FOUND
      let extractor = null;
      try {
        extractor = _resourcesIcon && _resourcesIcon.createIconResourceExtractor
          ? _resourcesIcon.createIconResourceExtractor(data) : null;
      } catch (_) {}
      if (!extractor) return -193; // ERROR_BAD_EXE_FORMAT
      if (!dstWA) return extractor.count | 0;
      const resource = extractor.resource(iconIndex | 0, wantedSize | 0);
      if (!resource) return 0;
      if (resource.length > (capacity >>> 0)) return -122; // ERROR_INSUFFICIENT_BUFFER
      try {
        new Uint8Array(ctx.getMemory(), dstWA >>> 0, resource.length).set(resource);
        ctx.exports?.page_watch_write?.(dstWA >>> 0, resource.length);
      } catch (_) {
        return -87; // ERROR_INVALID_PARAMETER
      }
      return resource.length | 0;
    },

    // --- Drawing ---
    draw_rect: (x, y, w, h, color) => {
      if (!ctx.renderer) return;
      const c = ctx.renderer.ctx;
      c.fillStyle = '#' + (color >>> 0).toString(16).padStart(6, '0');
      c.fillRect(x, y, w, h);
    },
    draw_text: (x, y, textPtr, textLen, color) => {
      if (!ctx.renderer) return;
      const bytes = new Uint8Array(ctx.getMemory(), textPtr, textLen);
      // One decoder for the process. Constructing a TextDecoder per call is
      // not free, and this runs once per drawn string.
      const text = _textDecoder.decode(bytes);
      const c = ctx.renderer.ctx;
      c.fillStyle = '#' + (color >>> 0).toString(16).padStart(6, '0');
      c.font = ctx.renderer.font;
      c.textAlign = 'left';
      c.textBaseline = 'top';
      c.fillText(text, x, y);
    },

    // Window management, scrollbars, capture, cursor and the input pollers —
    // see lib/host-window.js. Spread in rather than nested so the guest still
    // imports one flat namespace.
    ..._windowHost.imports,

    // A brokered Worker may reach its slice budget between the erase and text
    // halves of one WM_PAINT. Tell the browser compositor that BeginPaint /
    // EndPaint is a publication transaction; cooperative execution ignores
    // these because its whole guest slice is already atomic to the browser.
    paint_begin: (hwnd) => {
      const r = ctx.renderer;
      if (r && r.beginWorkerGdiPaint) r.beginWorkerGdiPaint(hwnd);
    },
    paint_end: (hwnd) => {
      const r = ctx.renderer;
      if (r && r.endWorkerGdiPaint) r.endWorkerGdiPaint(hwnd);
    },

    // A 16-bit LoadLibrary for a module nothing imported: WAT has given the
    // name a module id and needs its bytes in that id's staging slot before it
    // can load it. Pre-staging every DLL beside the exe is not an option —
    // there are more of them than there are slots — so the file is fetched at
    // the moment the task asks for it. Answers 0 when there is no such file,
    // which is a LoadLibrary failure and not an error here.
    win16_stage_module: (pstr, id) => {
      if (!ctx.win16StageModule) return 0;
      const mem = new Uint8Array(ctx.getMemory());
      const n = mem[pstr];
      let name = '';
      for (let i = 0; i < n; i++) name += String.fromCharCode(mem[pstr + 1 + i]);
      return Number(ctx.win16StageModule(name, id)) || 0;
    },

    // --- Real GDI presentation boundaries ---
    gdi_set_region_bands: (hrgn, rectsWA, count) => {
      if (count === -1) {
        delete _regionPresentations[hrgn];
        return 1;
      }
      if (count < 0 || count > 208) return 0;
      let rgn = _regionPresentations[hrgn];
      if (!rgn) rgn = _regionPresentations[hrgn] = _makeRectRgn(0, 0, 0, 0);
      if (rgn.type !== 'region') return 0;
      const dv = new DataView(ctx.getMemory());
      const rects = [];
      for (let i = 0; i < count; i++) {
        const p = rectsWA + i * 16;
        rects.push({
          l: dv.getInt32(p, true), t: dv.getInt32(p + 4, true),
          r: dv.getInt32(p + 8, true), b: dv.getInt32(p + 12, true),
        });
      }
      const fresh = _makeBandRgn(rects);
      rgn.branches = fresh.branches;
      rgn.bbox = fresh.bbox;
      rgn.simpleRect = fresh.simpleRect;
      rgn.rects = fresh.rects;
      return 1;
    },
    gdi_set_window_rgn: (hwnd, hrgn, redraw) => {
      if (!hrgn) {
        if (ctx.renderer) {
          ctx.renderer.setWindowRgn(hwnd, null);
          if (redraw) ctx.renderer.scheduleRepaint();
        }
        return 1;
      }
      const rgn = _regionPresentations[hrgn];
      if (!rgn || rgn.type !== 'region') return 0;
      if (ctx.renderer) {
        ctx.renderer.setWindowRgn(hwnd, rgn);
        if (redraw) ctx.renderer.scheduleRepaint();
      }
      return 1;
    },
    invalidate_rect: (hwnd, l, t, r, b, erase) => {
      if (!hwnd) return;
      if (ctx.renderer) ctx.renderer.invalidate(hwnd);
    },
    invalidate_rgn: (hwnd, hrgn, erase) => {
      if (!hwnd) return;
      if (ctx.renderer) ctx.renderer.invalidate(hwnd);
    },
    validate_rect: (hwnd, l, t, r, b) => {
      return 1;
    },
    validate_rgn: (hwnd, hrgn) => {
      return 1;
    },
    get_update_rect: (hwnd, rectWA) => {
      if (rectWA) {
        const dv = new DataView(ctx.getMemory());
        dv.setInt32(rectWA, 0, true); dv.setInt32(rectWA + 4, 0, true);
        dv.setInt32(rectWA + 8, 0, true); dv.setInt32(rectWA + 12, 0, true);
      }
      return 0;
    },
    get_update_rgn: (hwnd, dstHrgn) => {
      const dst = _regionPresentations[dstHrgn];
      if (!dst || dst.type !== 'region') return 0;
      const fresh = _makeRectRgn(0, 0, 0, 0);
      dst.branches = fresh.branches; dst.bbox = fresh.bbox;
      dst.simpleRect = null; dst.rects = fresh.rects;
      return 1;
    },
    next_dirty_hwnd: () => {
      return 0;
    },
    seed_child_paints: () => 0,
    begin_paint_clip: (hdc, hwnd, rectWA) => {
      if (rectWA) {
        const dv = new DataView(ctx.getMemory());
        dv.setInt32(rectWA, 0, true); dv.setInt32(rectWA + 4, 0, true);
        dv.setInt32(rectWA + 8, 0, true); dv.setInt32(rectWA + 12, 0, true);
      }
      return 0;
    },
    // Compatibility for stale prebuilt wasm artifacts. Current WAT computes
    // window visibility clips itself via dc_apply_* helpers.
    apply_window_clip: () => 1,
    gdi_surface_create: (id, width, height, bpp, bitsWa, stride, topDown,
      paletteWa, paletteCount, redMask, greenMask, blueMask) => {
      id >>>= 0; width |= 0; height |= 0; bpp |= 0; bitsWa >>>= 0; stride |= 0;
      paletteWa >>>= 0; paletteCount |= 0;
      redMask >>>= 0; greenMask >>>= 0; blueMask >>>= 0;
      if (!id || width <= 0 || height <= 0 || !bitsWa || stride <= 0 ||
          ![1, 4, 8, 16, 24, 32].includes(bpp)) return 0;
      const byteLength = stride * height;
      if (!Number.isSafeInteger(byteLength) || byteLength <= 0 ||
          bitsWa + byteLength > ctx.getMemory().byteLength) return 0;
      // DirectDraw may present the same locked primary surface many times per
      // frame (DX-Ball's intro fade does this once per scanline). Preserve the
      // derived canvas and coalesce dirty uploads. Flip exchanges native DIB
      // pointers, but unchanged DirectDraw geometry can reuse its RGBA cache.
      const existing = _gdiSurfacePresentations.get(id);
      // GdiSurface derives its channel conversion from the masks once, at
      // construction, so a 16bpp rebind with a different layout (a reused
      // DirectDraw slot now holding a 1555 texture) needs a new surface.
      const sameMasks = bpp !== 16 || !existing || !existing.masks ||
        (existing.masks[0] === redMask && existing.masks[1] === greenMask &&
         existing.masks[2] === blueMask);
      if (existing && sameMasks && existing.width === width && existing.height === height &&
          existing.surface && existing.surface.bpp === bpp &&
          (existing.bitsWa === bitsWa || existing.directDraw) && existing.surface.stride === stride &&
          existing.surface.topDown === !!topDown) {
        existing.paletteWa = paletteWa;
        existing.paletteCount = paletteCount;
        existing.masks = bpp === 16 && (redMask || greenMask || blueMask)
          ? [redMask, greenMask, blueMask]
          : undefined;
        existing.surface.masks = existing.masks;
        existing.surface.storage = new Uint8Array(ctx.getMemory());
        existing.surface.storageOffset = bitsWa;
        existing.bitsWa = bitsWa;
        existing.byteLength = byteLength;
        // Native Lock writes may have changed pixels since the last GetDC.
        // Rebinding must refresh canonical pixels without allocating a canvas.
        if (existing.directDraw) existing.surface.markDirty(0, 0, width, height);
        existing.version = ((existing.version | 0) + 1) | 0;
        return 1;
      }
      // Canonical top-level window surfaces occupy the WAT-assigned
      // 0x610001..0x610100 id range. Seed their otherwise undefined pixels
      // with COLOR_BTNFACE before sparse primitives start uploading bounding
      // rectangles. This prevents untouched pixels inside DrawEdge/FrameRect
      // bounds from appearing as an opaque black slab around Paint's options
      // well and other incrementally painted Win98 controls.
      if (bpp === 32 && id >= 0x00610001 && id <= 0x00610100) {
        ctx.exports?.page_watch_write?.(bitsWa, byteLength);
        const storage = new Uint8Array(ctx.getMemory());
        if ((bitsWa & 3) === 0 && (byteLength & 3) === 0) {
          new Uint32Array(storage.buffer, bitsWa, byteLength >>> 2).fill(0xFFC0C0C0);
        } else {
          for (let p = bitsWa; p < bitsWa + byteLength; p += 4) {
            storage[p] = 0xC0;
            storage[p + 1] = 0xC0;
            storage[p + 2] = 0xC0;
            storage[p + 3] = 0xFF;
          }
        }
      }
      const palette = [];
      if (bpp <= 8 && paletteWa && paletteCount > 0) {
        const mem = new Uint8Array(ctx.getMemory());
        const count = Math.min(paletteCount, 1 << bpp);
        if (paletteWa + count * 4 > mem.length) return 0;
        const directDraw = id >= 0x200000 && id < 0x300000;
        for (let i = 0; i < count; i++) {
          const p = paletteWa + i * 4;
          palette.push(directDraw
            ? [mem[p], mem[p + 1], mem[p + 2]]
            : [mem[p + 2], mem[p + 1], mem[p]]);
        }
      }
      const masks = bpp === 16 && (redMask || greenMask || blueMask)
        ? [redMask, greenMask, blueMask]
        : undefined;
      const canvas = _createOffscreen(width, height);
      if (!canvas || !_gdiSurface.GdiSurface) return 0;
      try {
        const surface = new _gdiSurface.GdiSurface({
          width, height, bpp, stride, topDown: !!topDown,
          storage: new Uint8Array(ctx.getMemory()), storageOffset: bitsWa,
          onWrite: (address, length) => ctx.exports?.page_watch_write?.(address, length),
          palette, masks, format: bpp === 32 ? 'bgra32' : `dib${bpp}`,
        });
        for (const name of ['writePixel', 'fillRect', 'writeRgbaRect']) {
          const write = surface[name];
          surface[name] = function(...args) {
            const epoch = ctx.writerObservation;
            if (!epoch) return write.apply(this, args);
            const api = _renderObservation || globalThis.RenderWorker;
            if (!api) { epoch.invalidate(); return write.apply(this, args); }
            return api.observeCall(epoch, write, this, args);
          };
        }
        // Canvas is only a derived presentation cache. Seed it from the full
        // canonical surface before attaching it anywhere; otherwise pixels
        // that have not appeared in a later dirty upload stay transparent.
        // On window surfaces those holes showed through as white client-edge
        // gaps even though WAT memory already contained COLOR_BTNFACE.
        const canvasContext = canvas.getContext('2d');
        const initialImage = canvasContext.createImageData(width, height);
        initialImage.data.set(surface.rgbaRect(0, 0, width, height));
        canvasContext.putImageData(initialImage, 0, 0);
        const presentation = {
          id, width, height, canvas, surface, bitsWa, byteLength,
          paletteWa, paletteCount, masks, canvasContext,
          flushCount: 0, flushedPixels: 0, version: 1, uploaded: false,
          directDraw: id >= 0x200000 && id < 0x300000,
        };
        presentation.rawGetImageData = canvasContext.getImageData.bind(canvasContext);
        presentation.flush = syncForComposite =>
          _flushGdiSurfacePresentation(presentation, !!syncForComposite);
        presentation.refreshPalette = () => _refreshGdiSurfacePalette(presentation);
        surface.onDirty = () => _scheduleGdiPresentation(presentation);
        canvas._waFlushCanonicalSurface = presentation.flush;
        canvas._waCanonicalPresentation = presentation;
        canvasContext.getImageData = (...args) => {
          presentation.flush();
          return presentation.rawGetImageData(...args);
        };
        if (typeof canvas.toBuffer === 'function') {
          const rawToBuffer = canvas.toBuffer.bind(canvas);
          canvas.toBuffer = (...args) => {
            presentation.flush();
            return rawToBuffer(...args);
          };
        }
        if (typeof canvas.toDataURL === 'function') {
          const rawToDataURL = canvas.toDataURL.bind(canvas);
          canvas.toDataURL = (...args) => {
            presentation.flush();
            return rawToDataURL(...args);
          };
        }
        _gdiSurfacePresentations.set(id, presentation);
        return 1;
      } catch (_) {
        return 0;
      }
    },
    gdi_surface_upload: (id, left, top, right, bottom, request = _owedPresentRequest) => {
      const presentation = _gdiSurfacePresentations.get(id >>> 0);
      if (!presentation) return 0;
      const { width, height, surface } = presentation;
      left = Math.max(0, left | 0); top = Math.max(0, top | 0);
      right = Math.min(width, right | 0); bottom = Math.min(height, bottom | 0);
      if (right <= left || bottom <= top) return 1;
      if (presentation.directDraw) {
        presentation.owedPresentRequest = request?.slot === ((id >>> 0) - 0x200000)
          ? { ...request, front: DX_OBJECTS_WA + request.slot * DX_ENTRY_SIZE } : null;
        // Do not attach this request to the derived canvas as provenance:
        // canonical composition may rebind it to a later front DIB.
      }
      // Merely acquiring a window DC does not attach its persistent GDI
      // surface: a fullscreen DirectDraw owner may currently be attached to
      // that HWND, and publishing an untouched COLOR_BTNFACE surface for a
      // GetDC-only probe causes a one-frame grey flash. An actual pixel upload
      // is the point at which the GDI surface becomes the current window
      // presentation again.
      if (presentation.targetHwnd && ctx.renderer && ctx.renderer.attachWindowSurface) {
        if (!ctx.renderer.attachWindowSurface(
              presentation.targetHwnd, presentation.canvas, presentation.directDraw)) return 0;
      }
      presentation.version = ((presentation.version | 0) + 1) | 0;
      presentation.uploaded = true;
      // Record the guest upload, rather than its later lazy canvas flush.
      // Shared GDI child pixels may already have been covered by a newer
      // DirectDraw present when the compositor first reads their canvas.
      if (ctx.renderer && ctx.renderer.nextSurfaceWriteSeq) {
        presentation.writeSeq = ctx.renderer.nextSurfaceWriteSeq();
        const win = ctx.renderer.windows?.[presentation.targetHwnd];
        if (win) win._gdiWriteSeq = presentation.writeSeq;
        if (!presentation.directDraw && win?._exclusiveGdiChildCanvas === presentation.canvas) {
          const regions = [];
          for (const r of presentation.writeRegions || []) {
            const x0 = Math.max(left, r.x), y0 = Math.max(top, r.y);
            const x1 = Math.min(right, r.x + r.w), y1 = Math.min(bottom, r.y + r.h);
            if (x0 >= x1 || y0 >= y1) { regions.push(r); continue; }
            // Retain the previous order only outside this actual upload.
            if (r.y < y0) regions.push({ ...r, h: y0 - r.y });
            if (y1 < r.y + r.h) regions.push({ ...r, y: y1, h: r.y + r.h - y1 });
            if (r.x < x0) regions.push({ ...r, y: y0, w: x0 - r.x, h: y1 - y0 });
            if (x1 < r.x + r.w) regions.push({ ...r, x: x1, y: y0, w: r.x + r.w - x1, h: y1 - y0 });
          }
          regions.push({ x: left, y: top, w: right - left, h: bottom - top,
            writeSeq: presentation.writeSeq });
          presentation.writeRegions = regions;
        } else {
          delete presentation.writeRegions;
        }
      }
      presentation.pendingGuestUpload = true;
      surface.markDirty(left, top, right - left, bottom - top);
      if (!presentation.directDraw && presentation.targetHwnd) {
        ctx.renderer?.composeD3dimWindowGdiUpload?.(
          presentation.targetHwnd, presentation, left, top, right, bottom, ctx.exports);
      }
      return 1;
    },
    gdi_screen_readback: (bitsWa, width, height, stride) => {
      bitsWa >>>= 0; width |= 0; height |= 0; stride |= 0;
      const renderer = ctx.renderer;
      const memory = new Uint8Array(ctx.getMemory());
      if (!bitsWa || width <= 0 || height <= 0 || stride < width * 4 ||
          bitsWa + stride * height > memory.length) return 0;
      // A renderer-less harness has no cross-process scene to materialize;
      // retain the caller's existing canonical screen bytes.
      if (!renderer || typeof renderer.composeCanonicalScreenToMemory !== 'function') return 1;
      return renderer.composeCanonicalScreenToMemory(
        memory, bitsWa, width, height, stride) ? 1 : 0;
    },
    gdi_surface_attach: (id, hwnd) => {
      const presentation = _gdiSurfacePresentations.get(id >>> 0);
      hwnd |= 0;
      if (!presentation || !ctx.renderer) return 0;
      if (hwnd === -1) {
        if (!ctx.renderer.attachDesktopSurface) return 0;
        if (!ctx.renderer.attachDesktopSurface(presentation.canvas)) return 0;
        presentation.targetDesktop = true;
        _scheduleGdiPresentation(presentation);
        return 1;
      }
      if (!hwnd) {
        if (!ctx.renderer.attachMenuOverlaySurface) return 0;
        if (!ctx.renderer.attachMenuOverlaySurface(presentation.canvas)) return 0;
        presentation.targetOverlay = true;
        _scheduleGdiPresentation(presentation);
        return 1;
      }
      if (!ctx.renderer.attachWindowSurface) return 0;
      if (!ctx.renderer.attachWindowSurface(hwnd, presentation.canvas, presentation.directDraw)) return 0;
      presentation.targetHwnd = hwnd;
      _scheduleGdiPresentation(presentation);
      return 1;
    },
    gdi_surface_delete: (id) => {
      id >>>= 0;
      const presentation = _gdiSurfacePresentations.get(id);
      if (presentation?.canvas) delete presentation.canvas._waD3dimVersion;
      if (presentation && presentation.targetHwnd && ctx.renderer && ctx.renderer.detachWindowSurface) {
        ctx.renderer.detachWindowSurface(presentation.targetHwnd, presentation.canvas);
      }
      if (presentation && presentation.targetOverlay && ctx.renderer && ctx.renderer.detachMenuOverlaySurface) {
        ctx.renderer.detachMenuOverlaySurface(presentation.canvas);
      }
      if (presentation && presentation.targetDesktop && ctx.renderer && ctx.renderer.detachDesktopSurface) {
        ctx.renderer.detachDesktopSurface(presentation.canvas);
      }
      if (presentation && presentation.surface) presentation.surface.onDirty = null;
      if (presentation) presentation.refreshPalette = null;
      if (presentation && presentation.canvas) {
        delete presentation.canvas._waFlushCanonicalSurface;
        delete presentation.canvas._waCanonicalPresentation;
      }
      return _gdiSurfacePresentations.delete(id) ? 1 : 0;
    },
    note_richedit_charformat_size: (yHeightTwips, selectionLo, selectionHi) => {
      const twips = yHeightTwips | 0;
      if (twips > 0 && twips < 32767) {
        const px = Math.round(twips * 96 / 1440);
        if (px >= 8 && px <= 128) {
          ctx._richeditLastYHeightTwips = twips;
          ctx._richeditLastSelectionLo = Math.max(0, selectionLo | 0);
          ctx._richeditLastSelectionHi = Math.max(ctx._richeditLastSelectionLo, selectionHi | 0);
        }
      }
    },
    // --- Math (FPU transcendentals) ---
    math_sin: Math.sin,
    math_cos: Math.cos,
    math_tan: Math.tan,
    math_atan2: Math.atan2,
    math_log2: Math.log2,
    math_pow: Math.pow,
    math_pow2: (x) => 2 ** x,

    // --- Thread/event stubs (overridden by ThreadManager when active) ---
    create_thread: (startAddr, param, stackSize, creationFlags, threadIdWa, creatorTid) => 0,
    duplicate_primary_thread: (stackWa) => 0,
    duplicate_current_thread: (threadId) => 0,
    suspend_thread: (handle) => 0xFFFFFFFF,
    resume_thread: (handle) => 0xFFFFFFFF,
    // No ThreadManager means no thread handle can name a live thread.
    thread_apc_target: (handle, callerTid) => 0,
    thread_alert: (tid) => {},
    // CreateProcess with redirected std handles (src/09d7-pipes.wat). 0 says
    // "no child process here", and the guest's CreateProcessA falls back to
    // its shell_execute handoff exactly as before; test/run.js overrides it.
    process_spawn: (cmdWa, dirWa, childIp, specWa, count, forceSpawn, showCmd, creationFlags) => 0,
    // State of a child process_spawn started: op 0 exit code (259 running),
    // op 1 terminate. -1 = no such child, which is all a host without
    // process_spawn can say.
    // Internal typed dispatch. No unknown value becomes a valid handle.
    handle_information: (op, handle, packed) => {
      handle >>>= 0;
      const thread = ctx.kernelHandleInformation?.(op, handle, packed);
      if (thread !== undefined && thread !== -6) return thread;
      const file = ctx.vfs?.getOpenFile(handle);
      const sync = _syncObjects.get(handle);
      if (sync) {
        let flags = _syncReferenceFlags.get(handle) || 0;
        if (op === 21) {
          const mask = packed >>> 2 & 3;
          flags = (flags & ~mask) | (packed & mask);
          _syncReferenceFlags.set(handle, flags);
        }
        return flags;
      }
      const reference = file;
      if (reference) {
        if (op === 21) {
          const mask = packed >>> 2 & 3, flags = packed & 3;
          if (mask & 1) reference.inherit = !!(flags & 1);
          if (mask & 2) reference.protectFromClose = !!(flags & 2);
        }
        return +!!reference.inherit | (+!!reference.protectFromClose << 1);
      }
      return defaultProcessCtl(op, handle, packed);
    },
    process_ctl: (op, pid, arg) => {
      if (op === 20 || op === 21) return host.handle_information(op, pid, arg);
      // Without a registry only the executing caller's pseudo thread is
      // known. Real handles require a host's ThreadManager query authority.
      if (op === 13) return (pid >>> 0) === 0xfffffffe && arg >= 1 && arg <= 16 ? 1 : -6;
      if (op === 14) return 259;
      return defaultProcessCtl(op, pid, arg);
    },
    get_thread_priority: (handle, threadId) => 0x7FFFFFFF,
    snapshot_threads: (out, capacity, processId, priorityClass) => -120,
    set_thread_priority: (handle, priority, threadId) => 0,
    get_thread_locale: (threadId) => 0x0409,
    set_thread_locale: (locale, threadId) => locale ? 1 : 0,
    com_initialize_thread: (reserved, flags, threadId) => 0x8000FFFF,
    com_is_initialized: (threadId) => 0,
    com_uninitialize_thread: (threadId) => 0,
    exit_thread: (exitCode) => {},
    terminate_thread: (handle, exitCode) => 0,
    get_exit_code_thread: (handle) => 0x103, // STILL_ACTIVE
    create_event: (manualReset, initialState, nameWa, wide) => {
      const isMutex = !!(wide & 2);
      const type = isMutex ? SYNC_TYPE_MUTEX : SYNC_TYPE_EVENT;
      const name = _syncName(nameWa, wide);
      if (name) {
        const existing = _syncFindNamed(name);
        if (existing) {
          if (existing.entry.type !== type) return 0x80000000;
          // Bit 31 is private result metadata, not part of the issued handle.
          return ((_syncAlias(existing.obj) | 0x80000000) >>> 0);
        }
      }
      const handle = _allocSyncHandle();
      _syncObjects.set(handle, isMutex
        ? {
          type: SYNC_TYPE_MUTEX, name, refs: 1,
          owner: initialState ? SYNC_OWNER_TID : 0,
          recursion: initialState ? 1 : 0,
        }
        : {
          type: SYNC_TYPE_EVENT, name, refs: 1,
          signaled: !!initialState, manualReset: !!manualReset,
        });
      if (name) _syncNamedObjects.set(name, { handle, type });
      return handle;
    },
    // Process network-event records. Calls from real Workers are synchronous
    // host RPCs; cooperative instances share this Map through processSharedCtx.
    // No await or guest callback occurs here, so copy/clear/reset is one host
    // transaction relative to the next notification. WAT must never hold a
    // spinlock while requesting it: the main thread may be serving that RPC.
    // op: 0 select, 1 post, 2 enumerate, 3 cancel, 4 inherit, 5 selected mask, 6 rearm.
    // Enumeration receives a checked contiguous WASM span, not a guest pointer.
    socket_event: (op, socket, a, b, outputWA) => {
      socket >>>= 0; a >>>= 0; b >>>= 0; outputWA >>>= 0;
      const record = socketEventRecords.get(socket);
      switch (op) {
        case 0:
          // The virtual provider supports READ/WRITE/ACCEPT/CONNECT/CLOSE.
          if (b & ~0x3b) return 10022;
          if (b && !ctx.isEventHandle(a)) return 10022;
          if (b) socketEventRecords.set(socket, { event: a, mask: b, armed: b, pending: 0, errors: new Int32Array(10) });
          else socketEventRecords.delete(socket);
          return 0;
        case 1:
          if (!record || !(record.mask & a) || !(record.armed & a)) return 0;
          // A notification represents one FD bit and retains its first error
          // until enumeration, rather than letting a duplicate overwrite it.
          if (!a || (a & (a - 1))) return 10022;
          if (!(record.pending & a)) record.errors[31 - Math.clz32(a)] = b | 0;
          record.pending |= a;
          if (a !== 1) record.armed &= ~a;
          ctx.signalSyncHandle(record.event);
          return 0;
        case 2: {
          const buffer = ctx.getMemory();
          if (outputWA > buffer.byteLength - 44) return 10014;
          const output = new DataView(buffer, outputWA, 44);
          if (a && !ctx.isEventHandle(a)) return 10022;
          // On any reset failure neither the record nor output is changed.
          if (a && !ctx.resetSyncHandle(a)) return 10022;
          const pending = record ? record.pending : 0;
          output.setUint32(0, pending, true);
          for (let bit=0;bit<10;bit++) {
            if (pending & (1 << bit)) output.setInt32(4 + bit * 4, record.errors[bit], true);
          }
          if (record) { record.pending = 0; record.errors.fill(0); }
          return 0;
        }
        case 3:
          socketEventRecords.delete(socket);
          return 0;
        case 4: {
          const parent = socketEventRecords.get(a);
          if (parent) socketEventRecords.set(socket, { event: parent.event, mask: parent.mask, armed: parent.mask, pending: 0, errors: new Int32Array(10) });
          else socketEventRecords.delete(socket);
          return 0;
        }
        case 5:
          return record ? record.mask : 0;
        case 6:
          if (record) record.armed |= a & record.mask;
          return 0;
        default:
          return 10022;
      }
    },
    // Event-specific close must not inherit CloseHandle's tolerant VFS fallback.
    close_event: handle => _syncGet(handle, SYNC_TYPE_EVENT) && _syncClose(handle) ? 1 : 0,
    open_event: (nameWa, wide) => {
      const name = _syncName(nameWa, wide);
      if (!name) return 0;
      const type = (wide & 2) ? SYNC_TYPE_MUTEX : SYNC_TYPE_EVENT;
      const existing = _syncFindNamed(name);
      if (!existing) return 0;
      if (existing.entry.type !== type) return 0x80000000;
      return _syncAlias(existing.obj);
    },
    set_event: (handle) => {
      if ((handle >>> 0) & 0x80000000) {
        // ReleaseMutex rides the one-argument SetEvent ABI, tagged in bit 31.
        const obj = _syncGet((handle >>> 0) & 0x7fffffff, SYNC_TYPE_MUTEX);
        if (!obj) return -1;                       // not a mutex handle
        if (obj.owner !== SYNC_OWNER_TID) return 0; // ERROR_NOT_OWNER
        if (--obj.recursion <= 0) { obj.recursion = 0; obj.owner = 0; }
        return 1;
      }
      const obj = _syncGet(handle, SYNC_TYPE_EVENT);
      if (!obj) return 0;
      obj.signaled = true;
      return 1;
    },
    reset_event: (handle) => {
      const obj = _syncGet(handle, SYNC_TYPE_EVENT);
      if (!obj) return 0;
      obj.signaled = false;
      return 1;
    },
    // No other thread can run while this returns, so an unsignaled object can
    // never become signaled during the wait: report WAIT_TIMEOUT rather than
    // pretending the wait succeeded on a handle that was never set.
    wait_single: (handle, timeout) => ((handle >>> 0) & 0xFFFF0000) === 0x00E60000
      ? defaultProcessCtl(8, handle, 0) : _syncWaitSingle(handle),
    wait_multiple: (nCount, handlesWA, bWaitAll, timeout) => {
      const count = nCount | 0;
      if (count <= 0) return WAIT_TIMEOUT;
      const dv = new DataView(ctx.getMemory());
      const handles = [];
      for (let i = 0; i < count; i++) handles.push(dv.getUint32((handlesWA >>> 0) + i * 4, true));
      if (bWaitAll) {
        const objs = handles.map(h => _syncGet(h));
        // Unknown handles keep wait_single's tolerant reading: they are not
        // objects this table can block on, so they never hold the set back.
        if (!objs.every(o => !o || _syncReady(o))) return WAIT_TIMEOUT;
        for (const o of objs) if (o) _syncAcquire(o);
        return WAIT_OBJECT_0;
      }
      for (let i = 0; i < count; i++) {
        const obj = _syncGet(handles[i]);
        if (!obj) return (WAIT_OBJECT_0 + i) | 0;
        if (_syncReady(obj)) { _syncAcquire(obj); return (WAIT_OBJECT_0 + i) | 0; }
      }
      return WAIT_TIMEOUT;
    },
    di_set_event_notification: (deviceType, handle) => {
      const r = ctx.renderer;
      if (r) {
        if (!r._directInputEventHandles) r._directInputEventHandles = Object.create(null);
        const type = deviceType >>> 0;
        if (handle) r._directInputEventHandles[type] = handle >>> 0;
        else delete r._directInputEventHandles[type];
        r._directInputSignalEvent = (h) => host.set_event ? host.set_event(h >>> 0) : 1;
      }
      // Selecting a notification event is not a device state change. Signaling
      // here wakes input readers before Acquire, when no data can be read.
      // The renderer signals the selected event when input actually changes.
      return 1;
    },
    // A named existing object wins before count validation: Win32 ignores the
    // replacement counts in that case. Bit 31 tags ERROR_ALREADY_EXISTS, while
    // the bare bit with no handle bits tags a cross-type namespace collision.
    create_semaphore: (initialCount, maxCount, nameWa, wide) => {
      const name = _syncName(nameWa, wide);
      if (name) {
        const existing = _syncFindNamed(name);
        if (existing) {
          if (existing.entry.type !== SYNC_TYPE_SEMAPHORE) return 0x80000000;
          return ((_syncAlias(existing.obj) | 0x80000000) >>> 0);
        }
      }
      const max = maxCount | 0;
      const initial = initialCount | 0;
      if (max <= 0 || initial < 0 || initial > max) return 0;
      const handle = _allocSyncHandle();
      _syncObjects.set(handle, {
        type: SYNC_TYPE_SEMAPHORE, name, refs: 1, count: initial, max,
      });
      if (name) _syncNamedObjects.set(name, { handle, type: SYNC_TYPE_SEMAPHORE });
      return handle;
    },
    open_semaphore: (nameWa, wide) => {
      const name = _syncName(nameWa, wide);
      if (!name) return 0;
      const existing = _syncFindNamed(name);
      if (!existing) return 0;
      if (existing.entry.type !== SYNC_TYPE_SEMAPHORE) return 0x80000000;
      return _syncAlias(existing.obj);
    },
    // ReleaseSemaphore fails — leaving the count untouched — on a release count
    // that is not positive or that would push the count past the maximum. A
    // non-positive count is the dangerous one: treating it as an increment
    // *lowers* the count, so a signaled semaphore silently starts timing out.
    release_semaphore: (handle, releaseCount, lpPrevCountWA) => {
      const obj = _syncGet(handle, SYNC_TYPE_SEMAPHORE);
      if (!obj) return 0;
      const release = releaseCount | 0;
      if (release <= 0) return 0;
      const next = obj.count + release;
      if (next > obj.max) return 0; // Win32 fails rather than clamping
      const previous = obj.count;
      obj.count = next;
      if (lpPrevCountWA) new DataView(ctx.getMemory()).setInt32(lpPrevCountWA >>> 0, previous, true);
      return 1;
    },
  };

  const _profileWrapHost = (name, profileName, dataFn) => {
    const orig = host[name];
    if (typeof orig !== 'function') return;
    host[name] = (...args) => {
      const startedAt = _profileNow();
      try {
        return orig(...args);
      } finally {
        let data = null;
        try { data = dataFn ? dataFn(args) : null; } catch (_) {}
        _profileEvent(profileName || name, startedAt, data);
      }
    };
  };
  _profileWrapHost('wave_out_write', 'host.waveOutWrite', ([handle, ptr, len]) => ({
    handle: handle >>> 0,
    bytes: len | 0,
  }));
  _profileWrapHost('wave_out_schedule_done', 'host.waveOutScheduleDone', ([handle, waveHdrWA, waveHdrGA, len]) => ({
    handle: handle >>> 0,
    bytes: (len === undefined ? waveHdrGA : len) | 0,
  }));
  _profileWrapHost('gdi_bitblt', 'gdi.bitblt', ([dstDC, dx, dy, w, h, srcDC, sx, sy, rop]) => ({
    dstDC: dstDC >>> 0,
    srcDC: srcDC >>> 0,
    w: w | 0,
    h: h | 0,
    pixels: Math.max(0, (w | 0) * (h | 0)),
    rop: rop >>> 0,
  }));
  _profileWrapHost('gdi_stretch_blt', 'gdi.stretchBlt', ([dstDC, dx, dy, dw, dh, srcDC, sx, sy, sw, sh, rop]) => ({
    dstDC: dstDC >>> 0,
    srcDC: srcDC >>> 0,
    w: dw | 0,
    h: dh | 0,
    pixels: Math.max(0, (dw | 0) * (dh | 0)),
    srcW: sw | 0,
    srcH: sh | 0,
    rop: rop >>> 0,
  }));

  // --- Tracing wrapper ---
  // Wraps host functions to log calls when a trace category is enabled.
  // Categories: 'gdi' (CreateBitmap, BitBlt, SelectObject, etc.)
  const trace = ctx.trace || new Set();

  if (trace.has('wave') || trace.has('audio-stats')) {
    const hex = v => '0x' + (v >>> 0).toString(16);
    const traceWave = trace.has('wave');
    const stride = ctx.audioStatsStride || 50;
    // Share stats across threads: T4 is where waveOutWrite actually fires for Winamp.
    // Without this, the main-thread stats stay at 0 and the final summary lies.
    const stats = ctx._waveStats = ctx._waveStats || { open: 0, write: 0, writeBytes: 0, reset: 0, close: 0, lastFmt: null, lastWriteAt: 0 };
    const waveWrap = (name, fn, fmt) => {
      if (!host[name]) return;
      const orig = host[name];
      host[name] = (...args) => {
        const r = orig(...args);
        // fmt also accumulates stats — must run unconditionally,
        // not just when traceWave is on.
        const line = fmt(args, r);
        if (traceWave) console.log(`[wave] ${line}`);
        return r;
      };
    };
    waveWrap('wave_out_open', host.wave_out_open,
      ([rate, ch, bits, cb], r) => {
        stats.open++;
        stats.lastFmt = { rate, ch, bits };
        return `open(${rate}Hz ${ch}ch ${bits}bit cb=${hex(cb)}) → voice#${r}`;
      });
    waveWrap('wave_out_write', host.wave_out_write,
      ([h, p, len], r) => {
        stats.write++;
        stats.writeBytes += len;
        stats.lastWriteAt = Date.now();
        if (trace.has('audio-stats') && stats.write % stride === 0) {
          const f = stats.lastFmt;
          const secs = f ? (stats.writeBytes / (f.rate * f.ch * (f.bits / 8))).toFixed(2) : '?';
          const fmtStr = f ? `${f.rate}Hz s${f.bits}x${f.ch}` : '?';
          console.log(`[audio] ${stats.write} buffers, ${stats.writeBytes} B, ~${secs}s @ ${fmtStr}`);
        }
        return `write #${stats.write} h=${hex(h)} buf=${hex(p)} ${len} B`;
      });
    waveWrap('wave_out_close', host.wave_out_close,
      ([h], r) => { stats.close++; return `close(h=${hex(h)})`; });
    waveWrap('wave_out_reset', host.wave_out_reset,
      ([h], r) => { stats.reset = (stats.reset || 0) + 1; return `reset(h=${hex(h)})`; });
    waveWrap('wave_out_get_pos', host.wave_out_get_pos,
      ([h], r) => `getPos(h=${hex(h)}) → ${r}`);
    waveWrap('wave_out_set_volume', host.wave_out_set_volume,
      ([h, v], r) => `setVolume(h=${hex(h)} v=${hex(v)})`);
    ctx._finalizeWaveTrace = () => {
      if (trace.has('wave')) {
        console.log(`[wave] totals: open=${stats.open} write=${stats.write} (${stats.writeBytes} B) reset=${stats.reset} close=${stats.close}`);
      }
      if (trace.has('audio-stats')) {
        const idle = stats.lastWriteAt ? ((Date.now() - stats.lastWriteAt) / 1000).toFixed(1) : '?';
        console.log(`[audio] final: ${stats.write} buffers / ${stats.writeBytes} B; idle since last write: ${idle}s`);
      }
    };
  }

  // GDI trace wrapping is intentionally limited to the permanent JS policy
  // surface. Non-text raster/state calls no longer cross this module.
  if (trace.has('gdi')) {
    const wrap = (name, fn) => {
      host[name] = (...args) => {
        const result = fn(...args);
        console.log(`[gdi] ${_formatHostTrace(name, args, result) || name}`);
        return result;
      };
    };
    for (const name of [
      'gdi_set_region_bands', 'gdi_set_window_rgn',
      'gdi_surface_create', 'gdi_surface_upload', 'gdi_surface_delete', 'gdi_surface_attach',
    ]) wrap(name, host[name]);
  }

  // Which NE modules a 16-bit task asks for by name at runtime, and whether
  // there were bytes to give it. Nothing else names them: they are absent from
  // the module-reference table by definition, so an app that quietly stops
  // because its LoadLibrary came back zero looks like an app that decided to
  // exit. The browser has to be told these names in advance (see
  // `win16Modules` in lib/apps.js), and this is how the list is found.
  if (trace.has('win16')) {
    const staged = host.win16_stage_module;
    host.win16_stage_module = (pstr, id) => {
      const result = staged(pstr, id);
      const mem = new Uint8Array(ctx.getMemory());
      let name = '';
      for (let i = 0; i < mem[pstr]; i++) name += String.fromCharCode(mem[pstr + 1 + i]);
      console.log(`[win16] stage ${name} as module ${id}: ${result ? 'staged' : 'no file'}`);
      return result;
    };
  }

  // Which WAT-native control painted, where, and in what order. The class
  // numbers are the ones $control_wndproc_dispatch switches on.
  // Who filled a window's background, and with what. Reach for this on a flat
  // slab of colour sitting where the application's own drawing should be.
  if (trace.has('erase')) {
    host.erase_trace = (hwnd, brush, w, h) => {
      console.log(`[erase] hwnd=0x${(hwnd >>> 0).toString(16)}`
        + ` brush=0x${(brush >>> 0).toString(16)}`
        + ` client=${w}x${h}`
        + (brush ? '' : ' (null brush: no fill)'));
    };
  }

  if (trace.has('ctrl')) {
    const CTRL_CLASS = {
      1: 'Button', 2: 'Edit', 3: 'Static', 4: 'ListBox', 5: 'ComboBox',
      6: 'ColorGrid', 7: 'ScrollBar', 8: 'TreeView', 9: 'ComboPopup',
      10: 'FindReplace', 11: 'ShellAbout', 12: 'OpenSave', 13: 'StubDlg',
      14: 'FontDlg', 15: 'ColorDlg', 16: 'MessageBox', 17: 'Progress',
      18: 'ListView', 19: 'TrackBar', 20: 'Tooltip', 21: 'Toolbar',
      22: 'StatusBar', 23: 'ColorSpectrum', 24: 'RichEdit1', 25: 'RichEdit2',
      26: 'ColorPreview', 27: 'HelpTab', 28: 'SysLink', 29: 'ShellDlg',
    };
    // hvis packs the height with the effective-visibility bit: a control that
    // paints with vis=0 is one some path let through while it or an ancestor
    // was still hidden, and its pixels are a ghost nothing will erase.
    // Why a flagged control did not paint. A control missing from this trace
    // entirely was never asked -- nothing invalidated it.
    const SKIP = { 1: 'ancestor-pending', 2: 'hidden', 3: 'empty-update', 4: 'no-class' };
    host.ctrl_paint_trace = (hwnd, clsAndReason, sx, sy, w, hvis, parent) => {
      const cls = clsAndReason & 0xff;
      const reason = clsAndReason >>> 8;
      console.log(`[ctrl] ${reason ? 'skip:' + SKIP[reason] : 'paint'}`
        + ` hwnd=0x${(hwnd >>> 0).toString(16)}`
        + ` ${CTRL_CLASS[cls] || 'class' + cls}`
        + ` at ${sx},${sy} ${w}x${hvis >>> 1}`
        + ` vis=${hvis & 1}`
        + ` parent=0x${(parent & 0xffffff).toString(16)}`
        + ` state=${(parent >>> 25) & 1}`
        + ` kind=${(parent >>> 26) & 0xf}`);
    };
    host.ctrl_sb_trace = (hdc, x, y, w, h, vert, pos, smin, smax, page) => {
      console.log(`[ctrl] sb ${vert ? 'vert' : 'horz'} hdc=0x${(hdc >>> 0).toString(16)}`
        + ` at ${x},${y} ${w}x${h}`
        + ` pos=${pos} range=${smin}..${smax} page=${page}`);
    };
  }

  if (trace.has('dx')) {
    const hex = v => '0x' + (v >>> 0).toString(16);
    const surfCap = (flags) => {
      const parts = [];
      if (flags & 1) parts.push('PRI');
      if (flags & 2) parts.push('BACK');
      if (flags & 4) parts.push('OFFSCR');
      if (flags & 0x100) parts.push('CK');
      return parts.join('|') || '?';
    };
    // Sample the first non-zero byte in a DIB region (up to 'max' bytes).
    // Returns -1 if all-zero, else the offset. Used to tell "empty DIB" apart
    // from "drawn but wrong colors".
    const firstNonZero = (wa, max) => {
      if (!wa) return -2;
      try {
        const mem = new Uint8Array(ctx.getMemory(), wa, max);
        for (let i = 0; i < max; i++) if (mem[i]) return i;
      } catch (_) { return -3; }
      return -1;
    };
    const sampleDwords = (wa, n) => {
      if (!wa) return [];
      try {
        const dv = new DataView(ctx.getMemory(), wa, n * 4);
        const out = [];
        for (let i = 0; i < n; i++) out.push('0x' + dv.getUint32(i * 4, true).toString(16).padStart(8, '0'));
        return out;
      } catch (_) { return ['?']; }
    };
    host.dx_trace = (kind, slot, a, b, c) => {
      _noteDxSurfaceTraffic(kind, slot, a);
      if (kind === 5) _noteDxPresent(slot);
      switch (kind) {
        case 1: // Lock
          console.log(`[dx] Lock    slot=${slot} caps=${surfCap(a)} dib=${hex(b)} firstNonZero=${firstNonZero(b, 65536)}`);
          break;
        case 2: { // Unlock
          const where = firstNonZero(b, 65536);
          console.log(`[dx] Unlock  slot=${slot} caps=${surfCap(a)} dib=${hex(b)} firstNonZero=${where}${where >= 0 ? ' first4=' + sampleDwords(b + where, 1).join(',') : ''}`);
          break;
        }
        case 3: { // Blt: slot=dst_slot, a=src_slot(-1=fill), b=dst_dib, c=flags
          const fill = (c & 0x400) ? ' COLORFILL' : '';
          const src = a === 0xFFFFFFFF ? 'null' : a;
          console.log(`[dx] Blt     dst=${slot} ← src=${src}${fill} dstDib=${hex(b)} flags=${hex(c)}`);
          break;
        }
        case 4: // SetEntries: slot=palette_slot, a=startIdx, b=count, c=pal_wa
          let nb = 0;
          try {
            const pe = new Uint8Array(ctx.getMemory(), c, 1024);
            for (let i = 0; i < 256; i++) if (pe[i * 4] || pe[i * 4 + 1] || pe[i * 4 + 2]) nb++;
          } catch (_) {}
          console.log(`[dx] SetPal  palSlot=${slot} start=${a} count=${b} palWA=${hex(c)} nonBlack=${nb} first4=${sampleDwords(c + a * 4, 4).join(' ')}`);
          break;
        case 5: { // dx_present: slot=surface, a=bpp, b=dib_wa, c=primary_pal_wa
          const where = firstNonZero(b, 65536);
          const palFirst = c ? sampleDwords(c, 4).join(' ') : '(none)';
          // hash= is the whole scan's FNV-1a, so a run of equal hashes is the
          // app presenting a frame it has not redrawn -- a present rate above
          // its content rate.
          let nz = 0;
          let fh = 2166136261;
          try {
            const scan = new Uint8Array(ctx.getMemory(), b, 640 * 480 * (a >> 3 || 4));
            for (let i = 0; i < scan.length; i++) {
              if (scan[i]) nz++;
              fh = Math.imul(fh ^ scan[i], 16777619);
            }
          } catch (_) {}
          // Which palette indices the frame is actually made of, and what
          // those entries hold. A frame with plenty of non-zero index bytes
          // that still composites black is a palette whose used entries are
          // all zero -- an unapplied fade-in, not a missing draw.
          let idxTop = '';
          if (a === 8) {
            try {
              const px = new Uint8Array(ctx.getMemory(), b, 640 * 480);
              const hist = new Uint32Array(256);
              for (let i = 0; i < px.length; i++) hist[px[i]]++;
              const order = Array.from(hist.keys()).sort((x, y) => hist[y] - hist[x]).slice(0, 4);
              const pal = c ? new Uint8Array(ctx.getMemory(), c, 1024) : null;
              idxTop = ' top=' + order.filter((i) => hist[i]).map((i) => {
                const col = pal ? `#${pal[i * 4].toString(16).padStart(2, '0')}${pal[i * 4 + 1].toString(16).padStart(2, '0')}${pal[i * 4 + 2].toString(16).padStart(2, '0')}` : '?';
                return `${i}x${hist[i]}=${col}`;
              }).join(' ');
            } catch (_) {}
          }
          console.log(`[dx] Present slot=${slot} bpp=${a} dib=${hex(b)} firstNonZero=${where} nzBytes=${nz} hash=${hex(fh >>> 0)} pal=${hex(c)} first4=${palFirst}${idxTop}`);
          break;
        }
        case 6: // Flip: slot=front, a=back_slot, b=new_front_dib, c=old_front_dib
          console.log(`[dx] Flip    front=${slot} back=${a} newFrontDib=${hex(b)} oldFrontDib=${hex(c)}`);
          break;
        case 7: { // D3DIM Execute instruction: slot=opcode, a=bSize, b=wCount, c=off
          const opNames = {
            1: 'POINT', 2: 'LINE', 3: 'TRIANGLE', 4: 'MATRIXLOAD', 5: 'MATRIXMULT',
            6: 'STATETRANSFORM', 7: 'STATELIGHT', 8: 'STATERENDER', 9: 'PROCESSVERTICES',
            10: 'TEXTURELOAD', 11: 'EXIT', 12: 'BRANCHFORWARD', 13: 'SPAN',
            14: 'SETSTATUS',
          };
          console.log(`[dx] Exec    op=${slot}(${opNames[slot] || '?'}) size=${a} count=${b} off=${hex(c)}`);
          break;
        }
        case 8: { // Execute entry: slot=bufPtr(guest), a=instr_off, b=instr_len
          const e = ctx.exports;
          let retAddr = 0;
          try {
            const esp = e.get_esp();
            const retWa = _guestToWasm(esp);
            retAddr = new DataView(ctx.getMemory(), retWa, 4).getUint32(0, true);
          } catch (_) {}
          let caller2 = 0;
          try {
            const ebp = e.get_ebp();
            if (ebp) {
              const callerRetWa = _guestToWasm((ebp + 4) >>> 0);
              caller2 = new DataView(ctx.getMemory(), callerRetWa, 4).getUint32(0, true);
            }
          } catch (_) {}
          console.log(`[dx] ExecIn bufGuest=${hex(slot)} instrOff=${a} instrLen=${b} caller=${hex(retAddr)} caller2=${hex(caller2)}`);
          if (trace.has('dx-raw') && b > 0 && b < 65536) {
            try {
              const wa = _guestToWasm((slot + a) >>> 0);
              const bytes = new Uint8Array(ctx.getMemory(), wa, b);
              const opNames = {
                1: 'POINT', 2: 'LINE', 3: 'TRIANGLE', 4: 'MATRIXLOAD', 5: 'MATRIXMULT',
                6: 'STATETRANSFORM', 7: 'STATELIGHT', 8: 'STATERENDER', 9: 'PROCESSVERTICES',
                10: 'TEXTURELOAD', 11: 'EXIT', 12: 'BRANCHFORWARD', 13: 'SPAN', 14: 'SETSTATUS',
              };
              // Walk D3DINSTRUCTIONs: 4-byte header (op, bSize, wCount), then bSize*wCount payload
              let off = 0;
              while (off + 4 <= bytes.length) {
                const op = bytes[off], bSize = bytes[off + 1];
                const wCount = bytes[off + 2] | (bytes[off + 3] << 8);
                const payload = bSize * wCount;
                const head = `  @+${off.toString().padStart(4)} op=${op}(${opNames[op] || '?'}) bSize=${bSize} wCount=${wCount} payload=${payload}`;
                let hexRow = '';
                const payEnd = Math.min(off + 4 + payload, bytes.length, off + 4 + 64);
                for (let i = off + 4; i < payEnd; i++) hexRow += bytes[i].toString(16).padStart(2, '0') + ' ';
                console.log(`[dx-raw]${head}${payload ? ' | ' + hexRow.trim() : ''}${payload > 64 ? ' ...' : ''}`);
                // PROCESSVERTICES {dwFlags, wStart, wDest, dwCount}: the depth
                // range of the TL vertices it hands the rasterizer, read
                // before the op runs. A COPY of pre-transformed vertices is the
                // app's own projection, so an sz outside [0,1] or rhw <= 0 here
                // is what the app sent, not something we computed.
                if (op === 9) {
                  for (let k = 0; k < wCount && off + 4 + k * 16 + 16 <= bytes.length; k++) {
                    const pv = new DataView(bytes.buffer, bytes.byteOffset + off + 4 + k * 16, 16);
                    const start = pv.getUint16(4, true), count = pv.getUint32(8, true);
                    const vw = _guestToWasm((slot + start * 32) >>> 0);
                    const vv = new DataView(ctx.getMemory(), vw, count * 32);
                    let zmin = Infinity, zmax = -Infinity, wmin = Infinity, wmax = -Infinity, out = 0;
                    for (let v = 0; v < count; v++) {
                      const sz = vv.getFloat32(v * 32 + 8, true), rhw = vv.getFloat32(v * 32 + 12, true);
                      zmin = Math.min(zmin, sz); zmax = Math.max(zmax, sz);
                      wmin = Math.min(wmin, rhw); wmax = Math.max(wmax, rhw);
                      if (!(sz >= 0 && sz <= 1)) out++;                    }
                    console.log(`[dx-raw]   verts flags=${hex(pv.getUint32(0, true))} start=${start} n=${count}`
                      + (count ? ` sz=[${zmin.toPrecision(4)},${zmax.toPrecision(4)}]`
                        + ` rhw=[${wmin.toPrecision(4)},${wmax.toPrecision(4)}] szOutside01=${out}` : ''));
                  }
                }
                if (op === 11 || bSize === 0) break;
                off += 4 + payload;
              }
            } catch (err) {
              console.log(`[dx-raw] error: ${err.message}`);
            }
          }
          break;
        }
        case 16: { // TexBind: slot=tex slot, a=resolved entry wa, b=w|h<<16, c=bpp|pitch<<16
          console.log(`[dx] TexBind slot=${slot} entry=${hex(a)}${a ? ` ${b & 0xffff}x${b >>> 16} bpp=${c & 0xffff} pitch=${c >>> 16}` : ' UNRESOLVED'}`);
          break;
        }
        case 23: { // TexLoad: slot=dst slot, a=src slot, b=reason|dbpp<<8|sbpp<<16, c=w|h<<16
          const why = {
            1: 'null this', 2: 'no DX object', 3: 'not a surface', 4: 'no DIB',
            5: 'dst bpp < 8', 6: 'declined: 8bpp dst, format mismatch',
            7: 'converted', 8: 'copied', 9: 'no bytes/pixel',
            10: 'zero extent', 11: 'zero row',
          };
          const reason = b & 0xff;
          const copied = reason === 7 || reason === 8;
          console.log(`[dx] TexLoad dst=${slot} src=${a} ${why[reason] || `?${reason}`}` +
            ` dbpp=${(b >>> 8) & 0xff} sbpp=${(b >>> 16) & 0xff}` +
            (copied ? ` ${c & 0xffff}x${c >>> 16}` : ''));
          break;
        }
        case 17: // DPBlend: slot=primType, a=v0 diffuse, b=ALPHABLENDENABLE, c=SRCBLEND|DESTBLEND<<16
          console.log(`[dx] DPBlend prim=${slot} v0col=${hex(a)} alpha=${a >>> 24} blendEnable=${b} src=${c & 0xffff} dst=${c >>> 16}`);
          break;
        case 18: { // DPVtx: slot=index, a=sx bits, b=sy bits, c=diffuse
          const f = new Float32Array(new Int32Array([a, b]).buffer);
          console.log(`[dx] DPVtx  #${slot} x=${f[0].toFixed(1)} y=${f[1].toFixed(1)} col=${hex(c)}`);
          break;
        }
        case 19: { // Lights: slot=count, a=light0_wa, b=material_wa, c=ambient D3DCOLOR
          const f32 = (wa, off) => {
            try { return new DataView(ctx.getMemory(), wa + off, 4).getFloat32(0, true); } catch (_) { return NaN; }
          };
          const vec3 = (wa, off) => `${f32(wa, off).toFixed(2)},${f32(wa, off + 4).toFixed(2)},${f32(wa, off + 8).toFixed(2)}`;
          const types = { 1: 'POINT', 2: 'SPOT', 3: 'DIRECTIONAL', 4: 'PARALLELPOINT' };
          let l = '(none)';
          if (a) {
            let ty = 0;
            try { ty = new DataView(ctx.getMemory(), a + 4, 4).getUint32(0, true); } catch (_) {}
            l = `${types[ty] || ty} col=${vec3(a, 8)} pos=${vec3(a, 24)} dir=${vec3(a, 36)}`;
            // range/attenuation decide whether a point light reaches an object
            // at all; a black object beside a lit one is usually one of these,
            // and the colour above looks perfectly healthy either way.
            if (ty !== 3) l += ` range=${f32(a, 48).toFixed(2)} atten=${f32(a, 56).toFixed(3)},${f32(a, 60).toFixed(3)},${f32(a, 64).toFixed(3)}`;
          }
          const m = b ? `diffuse=${vec3(b, 4)} diffuseA=${f32(b, 16).toFixed(2)} ambient=${vec3(b, 20)} emissive=${vec3(b, 52)}` : '(none)';
          console.log(`[dx] Lights  n=${slot} ambient=${hex(c)} light0=${l} material=${m}`);
          break;
        }
        case 20: { // SetMatrix: slot=handle, a=matrix_wa (16 floats, row-major)
          const row = (i) => {
            try {
              const dv = new DataView(ctx.getMemory(), a + i * 16, 16);
              return [0, 4, 8, 12].map(o => dv.getFloat32(o, true).toFixed(3)).join(' ');
            } catch (_) { return '?'; }
          };
          console.log(`[dx] SetMtx  handle=${slot} [${row(0)} | ${row(1)} | ${row(2)} | ${row(3)}]`);
          break;
        }
        case 27: { // Xform: slot=xtype (|0x100 == MultiplyTransform), a=matrix_wa
          const row = (i) => {
            try {
              const dv = new DataView(ctx.getMemory(), a + i * 16, 16);
              return [0, 4, 8, 12].map(o => dv.getFloat32(o, true).toFixed(3)).join(' ');
            } catch (_) { return '?'; }
          };
          const states = { 1: 'WORLD', 2: 'VIEW', 3: 'PROJECTION' };
          const ty = slot & 0xff;
          const op = (slot & 0x100) ? 'Mul' : 'Set';
          console.log(`[dx] Xform   ${op} ${states[ty] || ty}`
            + ` [${row(0)} | ${row(1)} | ${row(2)} | ${row(3)}]`);
          break;
        }
        // The vertex-buffer path (ProcessVertices + DrawIndexedPrimitiveVB) is
        // how GoldSrc and other DX7 engines batch a frame, and it emits none
        // of the DPBlend/DPVtx records above -- those belong to
        // $d3dim_draw_primitive alone. Both records below are change-gated in
        // WAT, so they print on every transition and stay silent per draw.
        case 24: { // PVtx: slot=count, a=srcFVF, b=dstFVF, c=srcStride|dstStride<<16
          console.log(`[dx] PVtx    n=${slot} srcFVF=${hex(a)} stride=${c & 0xffff}`
            + ` -> dstFVF=${hex(b)} stride=${c >>> 16}`);
          break;
        }
        case 25: { // DrawVB: slot=primType|indexCount<<8, a=FVF, b=stride|vtxType<<16, c=vertices
          const prims = { 1: 'POINTLIST', 2: 'LINELIST', 3: 'LINESTRIP', 4: 'TRIANGLELIST', 5: 'TRIANGLESTRIP', 6: 'TRIANGLEFAN' };
          // vtxType 3 is already-transformed TLVERTEX. 1 and 2 mean this draw
          // transforms again, over vertices ProcessVertices already projected.
          const kinds = { 0: 'NONE(draw is dropped)', 1: 'VERTEX(untransformed)', 2: 'LVERTEX(untransformed)', 3: 'TLVERTEX(transformed)' };
          const vt = b >>> 16;
          console.log(`[dx] DrawVB  prim=${prims[slot & 0xff] || (slot & 0xff)} indices=${slot >>> 8}`
            + ` verts=${c} FVF=${hex(a)} stride=${b & 0xffff} vtxType=${kinds[vt] || vt}`);
          break;
        }
        case 26: { // PVout: slot=count, a=sx bits, b=sy bits, c=rhw bits
          // The first vertex ProcessVertices produced, in screen space. rhw is
          // 1/w, so rhw<=0 is a vertex at or behind the eye: those project
          // mirrored through the viewport origin and draw as long streaks.
          const f = new Float32Array(new Int32Array([a, b, c]).buffer);
          console.log(`[dx] PVout   n=${slot} v0 screen=${f[0].toFixed(1)},${f[1].toFixed(1)}`
            + ` rhw=${f[2].toExponential(3)}${f[2] <= 0 ? ' BEHIND-EYE' : ''}`);
          break;
        }
        case 28: { // ExecTri: slot=fillmode|pos<<4|count<<8, a=v0 diffuse, b=v0 sx bits, c=v0 sy bits
          const fills = { 1: 'POINT', 2: 'WIRE', 3: 'SOLID' };
          const f = new Float32Array(new Int32Array([b, c]).buffer);
          const pos = (slot >>> 4) & 0xf;
          console.log(`[dx] ExecTri fill=${fills[slot & 0xf] || slot & 0xf} tris=${slot >>> 8}`
            + ` v0=${f[0].toFixed(1)},${f[1].toFixed(1)} col=${hex(a)}`
            + ` frontVerts=${pos}/3${pos === 0 ? ' ALL-BEHIND-EYE' : ''}`);
          break;
        }
        case 29: { // RState: slot=D3DRENDERSTATETYPE, a=new value (only on change)
          const names = { 1: 'TEXTUREHANDLE', 5: 'WRAPU', 6: 'WRAPV', 7: 'ZENABLE',
            8: 'FILLMODE', 9: 'SHADEMODE', 14: 'ZWRITEENABLE', 19: 'SRCBLEND',
            20: 'DESTBLEND', 21: 'TEXTUREMAPBLEND', 22: 'CULLMODE', 27: 'ALPHABLENDENABLE',
            28: 'FOGENABLE', 34: 'FOGCOLOR', 35: 'FOGTABLEMODE', 36: 'FOGSTART',
            37: 'FOGEND', 38: 'FOGDENSITY', 41: 'COLORKEYENABLE', 128: 'WRAP0',
            129: 'WRAP1', 130: 'WRAP2', 131: 'WRAP3' };
          console.log(`[dx] RState  ${names[slot] || 'rs' + slot}(${slot}) = ${hex(a)}`);
          break;
        }
        case 21:
          console.log(`[dx] Alloc   slot=${slot} type=${a}`);
          break;
        case 22:
          console.log(`[dx] Free    slot=${slot}`);
          break;
        case 14: // BltFastPos: slot=dst, a=src, b=dwX, c=dwY
          console.log(`[dx] BFPos   dst=${slot} ← src=${a} at=${b},${c}`);
          break;
        case 13: // ColorFill: slot=dst, a=fillColor, b=dx, c=dy
          console.log(`[dx] CFill   dst=${slot} color=${hex(a)} at=${b},${c}`);
          break;
        case 12: { // BltRect: slot=dst, a=src, b=lpDestRectGuest, c=lpSrcRectGuest
          const readRect = (g) => {
            if (!g) return 'NULL';
            try {
              const wa = _guestToWasm(g);
              const dv = new DataView(ctx.getMemory(), wa, 16);
              return `${dv.getInt32(0, true)},${dv.getInt32(4, true)}-${dv.getInt32(8, true)},${dv.getInt32(12, true)}`;
            } catch (_) { return '?'; }
          };
          console.log(`[dx] BltRect dst=${slot} ← src=${a === 0xFFFFFFFF ? 'null' : a} dstR=${readRect(b)} srcR=${readRect(c)}`);
          break;
        }
        case 11: { // BltFast: slot=dst, a=src, b=src_ckey, c=trans
          console.log(`[dx] BltFast dst=${slot} ← src=${a} srcCkey=${hex(b)} trans=${hex(c)}`);
          break;
        }
        case 10: { // Device2 DrawPrimitive: slot=primType, a=vtxType, b=count, c=lpvVerts(guest)
          const e = ctx.exports;
          let retAddr = 0;
          try {
            const esp = e.get_esp();
            const retWa = _guestToWasm(esp);
            retAddr = new DataView(ctx.getMemory(), retWa, 4).getUint32(0, true);
          } catch (_) {}
          const vWa = _guestToWasm(c);
          let vs = ` <read OOB vWa=${hex(vWa)} memSize=${ctx.getMemory().byteLength}>`;
          try {
            const n = Math.min(b, 4);
            const dv = new DataView(ctx.getMemory(), vWa, n * 32);
            const out = [];
            for (let i = 0; i < n; i++) {
              const o = i * 32;
              const fx = dv.getFloat32(o, true).toFixed(2);
              const fy = dv.getFloat32(o + 4, true).toFixed(2);
              const fz = dv.getFloat32(o + 8, true).toFixed(2);
              const rhw = dv.getFloat32(o + 12, true).toFixed(2);
              const col = hex(dv.getUint32(o + 16, true));
              out.push(`v${i}(${fx},${fy},${fz},rhw=${rhw}) col=${col}`);
            }
            vs = '\n    ' + out.join('\n    ');
          } catch (e) { vs = ` <err: ${e.message}>`; }
          console.log(`[dx] DP2     primType=${slot} vtxType=${a} count=${b} lpv=${hex(c)} caller=${hex(retAddr)}${vs}`);
          break;
        }
        case 15: { // Device3 DrawPrimitive: slot=primType, a=FVF, b=count, c=lpvVerts(guest)
          const e = ctx.exports;
          const fvf = a >>> 0;
          const position = fvf & 0x000e;
          let stride = position === 0x0004 ? 16 : position === 0x0002 ? 12 : 0;
          if (fvf & 0x0010) stride += 12;
          const diffuseOffset = fvf & 0x0040 ? stride : -1;
          if (diffuseOffset >= 0) stride += 4;
          const specularOffset = fvf & 0x0080 ? stride : -1;
          if (specularOffset >= 0) stride += 4;
          const texCount = (fvf >>> 8) & 0xf;
          const texOffsets = [];
          for (let set = 0; set < texCount; set++) {
            const sizeCode = (fvf >>> (16 + set * 2)) & 3;
            const components = sizeCode === 3 ? 1 : sizeCode === 0 ? 2 : sizeCode === 1 ? 3 : 4;
            texOffsets.push({ offset: stride, components });
            stride += components * 4;
          }
          if (!stride) stride = 32;
          let retAddr = 0;
          try {
            const esp = e.get_esp();
            const retWa = _guestToWasm(esp);
            retAddr = new DataView(ctx.getMemory(), retWa, 4).getUint32(0, true);
          } catch (_) {}
          const vWa = _guestToWasm(c);
          let vs = ` <read OOB vWa=${hex(vWa)} memSize=${ctx.getMemory().byteLength}>`;
          try {
            const n = Math.min(b, 4);
            const dv = new DataView(ctx.getMemory(), vWa, n * stride);
            const out = [];
            for (let i = 0; i < n; i++) {
              const o = i * stride;
              const fx = dv.getFloat32(o, true).toFixed(2);
              const fy = dv.getFloat32(o + 4, true).toFixed(2);
              const fz = dv.getFloat32(o + 8, true).toFixed(2);
              const rhw = position === 0x0004 ? dv.getFloat32(o + 12, true).toFixed(5) : '-';
              const col = diffuseOffset >= 0 ? hex(dv.getUint32(o + diffuseOffset, true)) : '-';
              const spec = specularOffset >= 0 ? hex(dv.getUint32(o + specularOffset, true)) : '-';
              const uv = texOffsets.map(({ offset, components }, set) => {
                const values = [];
                for (let component = 0; component < components; component++) {
                  values.push(dv.getFloat32(o + offset + component * 4, true).toFixed(4));
                }
                return `uv${set}=(${values.join(',')})`;
              }).join(' ');
              out.push(`v${i}(${fx},${fy},${fz},rhw=${rhw}) col=${col} spec=${spec}${uv ? ` ${uv}` : ''}`);
            }
            vs = '\n    ' + out.join('\n    ');
          } catch (e) { vs = ` <err: ${e.message}>`; }
          console.log(`[dx] DP3     primType=${slot} fvf=${hex(a)} stride=${stride} count=${b} lpv=${hex(c)} caller=${hex(retAddr)}${vs}`);
          break;
        }
        default:
          console.log(`[dx] kind=${kind} slot=${slot} a=${hex(a)} b=${hex(b)} c=${hex(c)}`);
      }
    };
  }

  // Merge storage imports (registry + INI files backed by localStorage)
  const _createStorageImports = (typeof StorageImports !== 'undefined' && StorageImports.createStorageImports)
    || (typeof require !== 'undefined' && (() => { try { return require('./storage').createStorageImports; } catch (_) { return null; } })());
  // Not an import, so the spread above skipped it (lib/host-audio.js).
  Object.defineProperty(host, 'midiStreamsOpen', { enumerable: false, value: _audioHost.imports.midiStreamsOpen });
  // Broker-facing wire helpers (lib/guest-rpc.js), not imports.
  Object.defineProperty(host, 'vlanAttachShared', { enumerable: false, value: (i32, words) => {
    netShared = { i32, ...words };
    netSubWire = undefined;   // force a fresh subscription
    netRefresh();
  } });
  Object.defineProperty(host, 'vlanRefresh', { enumerable: false, value: () => { if (netShared) netRefresh(); } });
  Object.defineProperty(host, 'vlanSendBytes', { enumerable: false, value: bytes => netSend(bytes) });

  if (_createStorageImports) {
    const storageHost = _createStorageImports(ctx);
    Object.assign(host, storageHost);
    // Not an import, so Object.assign skips it: the broker's per-thread COM
    // pending-name scope (lib/storage.js).
    if (storageHost.comPendingScope) {
      Object.defineProperty(host, 'comPendingScope', { enumerable: false, value: storageHost.comPendingScope });
    }
    // Likewise the store write generation a Worker's reg_open_key cache reads.
    if (storageHost.registryAttachShared) {
      Object.defineProperty(host, 'registryAttachShared', { enumerable: false, value: storageHost.registryAttachShared });
    }
  }

  // Merge filesystem imports (virtual FS backed by in-memory Map)
  const _createFsImports = (typeof FilesystemImports !== 'undefined' && FilesystemImports.createFilesystemImports)
    || (typeof require !== 'undefined' && (() => { try { return require('./filesystem').createFilesystemImports; } catch (_) { return null; } })());
  if (_createFsImports) {
    const fsHost = _createFsImports(ctx);
    Object.assign(host, fsHost);
  }

  // --- Drive identity for mounted media ---
  // A container mount (lib/iso9660.js putting an ISO on D:\) records the
  // drive's type and volume label on the VFS. GetDriveType and
  // GetVolumeInformation ask here first; a letter no mount owns gets a 0 and
  // the WAT keeps its built-in answer.
  const _mountDriveLetter = (rootWA, wide) => {
    let s = rootWA ? (wide ? readStrW(rootWA, 16) : readStr(rootWA, 16)) : '';
    // A NULL root path means "the current drive" — the same rule the CRT uses.
    if (!s && ctx.vfs && ctx.vfs.cwd) s = ctx.vfs.cwd;
    if (s && !/^[A-Za-z]:/.test(s) && ctx.vfs) s = ctx.vfs._resolvePath(s);
    const m = /^([A-Za-z]):/.exec(s);
    return m ? m[1].toLowerCase() : '';
  };

  // Disk-space queries must validate the directory before using any geometry.
  // A legacy query names a root; Ex also accepts existing nested directories.
  // Return a Win32 error (not a drive-letter fallback) without writing outputs.
  host.fs_disk_path_error = (rootGA, wide, directory) => {
    const vfs = ctx.vfs;
    if (!vfs) return 3; // ERROR_PATH_NOT_FOUND
    // This disk-only import takes a GUEST root, unlike the bounded identity
    // providers. Its existing 32768-TCHAR input may exceed the span arena;
    // read each byte through guest authority without introducing a shorter
    // path limit, temporary guest allocation, or new allocation-failure case.
    const e = ctx.exports || (ctx.instance && ctx.instance.exports);
    let raw = '';
    if (rootGA) {
      for (let i = 0; i < 32768; i++) {
        const at = (rootGA + i * (wide ? 2 : 1)) >>> 0;
        const c = e.guest_read8(at) | (wide ? e.guest_read8((at + 1) >>> 0) << 8 : 0);
        if (!c) break;
        raw += String.fromCharCode(c);
      }
    } else raw = (vfs.cwd || '').slice(0, 2) + '\\';
    if (!raw || /[<>"|?*]/.test(raw)) return 3;
    const path = raw.replace(/\//g, '\\');
    if (path.startsWith('\\\\') || path.slice(2).includes(':') ||
        (path.includes(':') && !/^[a-z]:/i.test(path))) return 3;
    if (!directory && !/^(?:[a-z]:)?\\$/i.test(path)) return 3;
    const resolved = vfs._resolvePath(path);
    const drive = /^([a-z]):(?:\\|$)/.exec(resolved);
    if (!drive) return 3;
    const letter = drive[1], root = letter + ':\\';
    const mounted = (vfs.driveTypes?.get(letter) || 0) > 1 ||
      vfs.dirs.has(root) || vfs.dirs.has(letter + ':');
    if (!mounted) return letter === 'd' ? 21 : 3; // empty CD / missing drive
    // A media mount can declare its root via driveTypes without a directory
    // entry. Nested paths still require an actual VFS directory, never a file.
    if (resolved !== root && resolved !== letter + ':' &&
        !vfs.dirs.has(resolved) && !vfs.dirs.has(resolved + '\\')) return 3;
    return 0;
  };

  // C: is the browser machine's fixed system disk and D: is its empty CD-ROM
  // drive. Media may be mounted on any additional letter, and Win32 drive
  // enumeration must expose those assignments to applications immediately.
  host.fs_logical_drive_mask = () => {
    let mask = 0x0C;
    const types = ctx.vfs && ctx.vfs.driveTypes;
    if (!types) return mask;
    for (const letter of types.keys()) {
      if (typeof letter !== 'string' || !/^[a-z]$/i.test(letter)) continue;
      mask |= (1 << (letter.toLowerCase().charCodeAt(0) - 0x61));
    }
    return mask >>> 0;
  };

  host.fs_drive_type = (rootWA, wide) => {
    const types = ctx.vfs && ctx.vfs.driveTypes;
    if (!types) return 0;
    return types.get(_mountDriveLetter(rootWA, wide)) || 0;
  };

  // An ISO carries no serial-number field, so lib/iso9660.js derives a stable
  // one from the volume creation timestamp — what a CD check that stored the
  // serial it saw at install time compares against. 0 means no mounted media,
  // and the caller keeps its own answer.
  host.fs_volume_serial = (rootWA, wide) => {
    const serials = ctx.vfs && ctx.vfs.volumeSerials;
    if (!serials) return 0;
    return (serials.get(_mountDriveLetter(rootWA, wide)) || 0) >>> 0;
  };

  // Total 2048-byte logical blocks of the mounted volume (the ISO's own
  // volumeSpaceSize), so GetDiskFreeSpace reports the disc's real size.
  // 0 means no mounted media claims the letter.
  host.fs_volume_size = (rootWA, wide) => {
    const sizes = ctx.vfs && ctx.vfs.volumeSizes;
    if (!sizes) return 0;
    return (sizes.get(_mountDriveLetter(rootWA, wide)) || 0) >>> 0;
  };

  host.fs_fixed_disk_free_clusters = (rootWA, wide) => {
    if (!ctx.vfs) throw new Error('fixed disk query requires a VFS');
    return ctx.vfs.fixedDiskFreeClusters(_mountDriveLetter(rootWA, wide));
  };

  host.fs_volume_label = (rootWA, wide, outGA, maxChars) => {
    const labels = ctx.vfs && ctx.vfs.volumeLabels;
    const text = labels && labels.get(_mountDriveLetter(rootWA, wide)) || '';
    // Native Win98 rejects an insufficient label buffer without truncation.
    // Include NUL even for an empty label; never write on capacity failure.
    if ((maxChars >>> 0) <= text.length) return -1;
    if (!outGA) return 0;
    const mem = new Uint8Array(ctx.getMemory());
    const e = ctx.exports || (ctx.instance && ctx.instance.exports);
    const write = (p, value) => {
      if (e && typeof e.guest_write8 === 'function') e.guest_write8(p >>> 0, value);
      else mem[_guestToWasm(p >>> 0)] = value;
    };
    if (wide) {
      for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        write(outGA + i * 2, c & 0xff);
        write(outGA + i * 2 + 1, (c >> 8) & 0xff);
      }
      write(outGA + text.length * 2, 0);
      write(outGA + text.length * 2 + 1, 0);
    } else {
      for (let i = 0; i < text.length; i++) write(outGA + i, text.charCodeAt(i) & 0xff);
      write(outGA + text.length, 0);
    }
    return text.length;
  };

  // SetVolumeLabelA has already validated its bounded ANSI input in WAT. The
  // bridge resolves the selected VFS volume, enforces immutable-media state,
  // and performs the mutation that GetVolumeInformationA reads above. Return
  // an error code rather than BOOL so the WAT entry point owns LastError.
  host.fs_set_volume_label = (driveIndex, labelGA, labelLength) => {
    const vfs = ctx.vfs;
    if (!vfs) return 15; // ERROR_INVALID_DRIVE
    let letter = '';
    const drive = driveIndex >>> 0;
    if (drive === 0) {
      const current = /^([A-Za-z]):/.exec(vfs.cwd || '');
      if (current) letter = current[1].toLowerCase();
    } else if (drive <= 26) {
      letter = String.fromCharCode(0x60 + drive);
    }
    if (!letter) return 15; // ERROR_INVALID_DRIVE
    const types = vfs.driveTypes;
    const mounted = !!(types && types.has(letter));
    if (letter !== 'c' && letter !== 'd' && !mounted) return 15;
    // D: exists as the Win98 CD-ROM drive, but without mounted media it is not
    // ready. Mounted ISO/CD providers are immutable rather than labelable.
    if (letter === 'd' && !mounted) return 21; // ERROR_NOT_READY
    if ((vfs.readOnlyDrives && vfs.readOnlyDrives.has(letter)) ||
        (types && types.get(letter) === 5)) return 19; // ERROR_WRITE_PROTECT
    const length = labelLength >>> 0;
    if (length > 11) return 154; // ERROR_LABEL_TOO_LONG (FAT)
    let label = '';
    if (length) {
      if (!labelGA) return 87; // ERROR_INVALID_PARAMETER
      // Read through the module's own gl8, the reader WAT validated the label
      // with: a HEAP_SHARED label has no linear translation. A read that
      // throws propagates before anything is published.
      const e = ctx.exports || (ctx.instance && ctx.instance.exports);
      if (e && typeof e.guest_read8 === 'function') {
        for (let i = 0; i < length; i++)
          label += String.fromCharCode(e.guest_read8((labelGA + i) >>> 0) & 0xFF);
      } else {
        // Bootstrap, before exports are wired: linear translation only.
        const bytes = new Uint8Array(ctx.getMemory());
        for (let i = 0; i < length; i++) {
          const wa = _guestToWasm((labelGA + i) >>> 0);
          if (wa === 0xF0 || wa >= bytes.length) return 87;
          label += String.fromCharCode(bytes[wa]);
        }
      }
    }
    if (!vfs.volumeLabels) vfs.volumeLabels = new Map();
    if (label) vfs.volumeLabels.set(letter, label);
    else vfs.volumeLabels.delete(letter);
    return 0;
  };

  // Z-order clipping no longer needed — each window draws to its own offscreen canvas.
  // The compositor in repaint() handles overlap by blitting back-to-front.

  // A LoadLibraryA yield raised inside a nested synchronous send, finished in
  // place. The host that owns the instance sets ctx.serviceLoadLibrary (it
  // knows how to find DLL bytes and run DllMain); elsewhere the yield stays.
  host.service_load_library = () =>
    (typeof ctx.serviceLoadLibrary === 'function' && ctx.serviceLoadLibrary()) ? 1 : 0;

  // DLL file check for dynamic LoadLibraryA — check VFS and browser-known DLLs.
  host.has_dll_file = (nameWA) => {
    const name = readStr(nameWA);
    const fileName = name.split('\\').pop().toLowerCase();
    if (ctx.vfs) {
      // LoadLibrary("plugin.ext") follows the process current directory just
      // like CreateFile. Keeping only C:\ aliases made an installed module
      // discover its sibling with FindFirstFile and then fail to load that
      // exact bare name. Storm's standard.snp is one concrete instance.
      let resolved = '';
      try {
        if (typeof ctx.vfs._resolvePath === 'function') {
          resolved = ctx.vfs._resolvePath(name);
        }
      } catch (_) {}
      const tryPaths = [resolved, name.toLowerCase(), 'c:\\' + fileName,
        'c:\\plugins\\' + fileName];
      for (const p of tryPaths) {
        const entry = p && ctx.vfs.files.get(p);
        // A DirectX system-file stub stands for a module we dispatch
        // statically (lib/process-boot.js); it is not a PE to map.
        if (entry && !entry.staticModule) return 1;
      }
    }
    const available = ctx.availableDllFiles;
    if (available) {
      const lowerName = name.toLowerCase().replace(/\//g, '\\');
      if (typeof available.has === 'function') {
        if (available.has(fileName) || available.has(lowerName)) return 1;
      } else if (available[fileName] || available[lowerName]) {
        return 1;
      }
    }
    return 0;
  };

  // --- Generic host-function tracer ---
  // Enable with --trace-host=name1,name2 (CLI) or ctx.traceHost = Set of names.
  // Wraps any host import by name and logs args/return without a bespoke
  // formatter. Useful for one-off investigations so we stop editing source
  // to add console.log. Numbers render hex when >= 0x100.
  // Runs AFTER storage/fs/other merges so wrappable names include fs_* etc.
  if (ctx.traceHost && ctx.traceHost.size > 0) {
    const fmt = v => (typeof v === 'number')
      ? (Math.abs(v) >= 0x100 ? '0x' + (v >>> 0).toString(16) : String(v))
      : String(v);
    for (const name of ctx.traceHost) {
      if (typeof host[name] !== 'function') {
        console.warn(`[trace-host] no such host import: ${name}`);
        continue;
      }
      const orig = host[name];
      host[name] = (...args) => {
        const r = orig(...args);
        if (name === 'has_dll_file') {
          console.log(`[host] has_dll_file("${readStr(args[0])}") => ${fmt(r)}`);
          return r;
        }
        console.log(`[host] ${_formatHostTrace(name, args, r) || `${name}(${args.map(fmt).join(', ')}) => ${fmt(r)}`}`);
        return r;
      };
    }
  }

  const forwardDxTrace = host.dx_trace;
  host.dx_trace = (kind, slot, a, b, c, request = _owedPresentRequest) => {
    if ((kind | 0) === 31) {
      _owedPresentRequest = c === 1 && (a >>> 0) && (b >>> 0)
        ? { slot: slot >>> 0, descriptor: a >>> 0, serial: b >>> 0 } : null;
      return;
    }
    return forwardDxTrace(kind, slot, a, b, c, request);
  };

  ctx.pumpAudioCompletions = _audioHost.pumpWaveOutCompletions;
  ctx.pumpWaveCallbacks = _audioHost.pumpWaveOutCallbacks;
  ctx.waveCallbacksIdle = _audioHost.waveCallbacksIdle;
  ctx.retireWaveCallbacks = _audioHost.retireWaveCallbacks;

  // _dxView caches the guest buffer and refreshes it only when called, so once
  // the app has stopped the cache is never touched again -- and every closure
  // in this scope (readStr, dx_trace, getClientOrigin, the audio unlock
  // listener on window, ...) reaches the 512MB memory through it. The host
  // calls this when it releases its guest memory.
  const releaseMemoryCaches = () => {
    _dxMemoryBuffer = null;
    _dxMemoryView = null;
    // The worker broker installs a guest-memory view even without a LAN.
    // Retire it before unsubscribing so a late arrival cannot publish.
    const unsubscribe = netUnsub;
    netShared = netSubWire = netUnsub = null;
    if (unsubscribe) unsubscribe();
  };
  return { host, readStr, flushGLCommands: _flushGLCommands, releaseMemoryCaches, gdi: {
    processReferences: {
      save: () => { const t = defaultProcessTable(); return { next: t.next, aliases: [...t.aliases], syncObjects: [..._syncObjects], syncNames: [..._syncNamedObjects], syncFlags: [..._syncReferenceFlags], nextSyncHandle: _nextSyncHandle }; },
      restore: state => {
        const t = defaultProcessTable(); t.next = state.next; t.aliases.clear();
        for (const [handle, entry] of state.aliases) t.aliases.set(handle, { ...entry });
        _syncObjects.clear(); _syncNamedObjects.clear(); _syncReferenceFlags.clear();
        for (const [h, o] of state.syncObjects || []) _syncObjects.set(h, o);
        for (const [n, r] of state.syncNames || []) _syncNamedObjects.set(n, r);
        for (const [h, f] of state.syncFlags || []) _syncReferenceFlags.set(h, f);
        _nextSyncHandle = state.nextSyncHandle ?? 0x000E0000;
      },
    },
    regionPresentations: _regionPresentations,
    surfacePresentations: _gdiSurfacePresentations,
    pixelCache: _pixelCache,
    getClientOrigin: _getClientOrigin,
    presentBestDxOffscreen: _presentBestDxOffscreen,
    fallbackObservation: _dxFallbackObservation,
    // The DirectDraw fallback presenter's bookkeeping, as plain data for the
    // snapshot part `dx-present` (lib/snapshot/host-parts.js). Every value is
    // a slot number, a sequence or a signature hashed from guest memory.
    dxPresentState: {
      save: () => ({
        signatures: [..._dxPresentedSignatures], pendingSeq: [..._dxPendingPresentSeq],
        liveSlots: [..._dxLiveSurfaceSlots], bootstrapped: _dxSurfaceSlotsBootstrapped,
        explicitPrimarySlot: _dxExplicitPrimarySlot, generations: [..._dxAllocationGenerations],
        allocationSequence: _dxAllocationSequence, fallbackCopySequence: _dxFallbackCopySequence,
      }),
      restore: s => {
        _dxPresentedSignatures.clear(); for (const [k, v] of s.signatures) _dxPresentedSignatures.set(k, v);
        _dxPendingPresentSeq.clear(); for (const [k, v] of s.pendingSeq) _dxPendingPresentSeq.set(k, v);
        _dxLiveSurfaceSlots.clear(); for (const k of s.liveSlots) _dxLiveSurfaceSlots.add(k);
        _dxAllocationGenerations.clear(); for (const [k, v] of s.generations) _dxAllocationGenerations.set(k, v);
        _dxSurfaceSlotsBootstrapped = s.bootstrapped;
        _dxExplicitPrimarySlot = s.explicitPrimarySlot;
        _dxAllocationSequence = s.allocationSequence;
        _dxFallbackCopySequence = s.fallbackCopySequence;
      },
    },
    flushSurfacePresentation: id =>
      _flushGdiSurfacePresentation(_gdiSurfacePresentations.get(id >>> 0)),
  } };
}

if (typeof module !== 'undefined')
  module.exports = { createHostImports, reportUnmappedFaults, unmappedFaults, isMaintainedEmptyApiExit, isMaintainedEmptyLog };

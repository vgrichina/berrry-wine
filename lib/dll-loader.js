// Shared DLL loading logic for test harness and web host
// Works with both Node.js (Buffer) and browser (Uint8Array)

// DLL inspection runs in the browser host, CLI, and guest Worker. All three
// consume the same direct/DIB/packed-page policy through mem-utils; keeping a
// local affine formula here made sparse DLL pointers host-dependent.
var _memUtilsDll = typeof require !== 'undefined' ? require('./mem-utils')
  : (typeof self !== 'undefined' ? self.memUtils : globalThis.memUtils);

function readU32(buf, off) {
  if (buf.readUInt32LE) return buf.readUInt32LE(off);
  return buf[off] | (buf[off+1] << 8) | (buf[off+2] << 16) | (buf[off+3] << 24);
}

// Only a valid PE32 header classifies as an EXE. Malformed images still reach
// the native preflight and its ordinary rejection; inspection never admits them.
function isExecutableImage(bytes) {
  if (!bytes || bytes.length < 64 || bytes[0] !== 0x4d || bytes[1] !== 0x5a) return false;
  const pe = readU32(bytes, 0x3c) >>> 0;
  return pe <= bytes.length - 26 && readU32(bytes, pe) === 0x4550 &&
    bytes[pe + 24] === 0x0b && bytes[pe + 25] === 1 && !(bytes[pe + 23] & 0x20);
}

function readStr(mem, wasmAddr, max) {
  let s = '';
  for (let i = 0; i < (max || 256); i++) {
    const ch = mem[wasmAddr + i];
    if (!ch) break;
    s += String.fromCharCode(ch);
  }
  return s;
}

// The import directory of a PE whose header is at peOff, with the bounds every
// JS descriptor walk shares with the WAT loader's $pe_import_preflight (issue
// #22): descriptors lie inside SizeOfImage, and when the directory Size is
// plausible (one descriptor or more, inside the image) every live descriptor
// lies within it -- the terminator may sit just past, as in DirectX 5's
// RFMDD.DLL. A zero or out-of-image Size falls back to SizeOfImage, because
// the NT loader ignores the field. maxDescriptors counts the terminator.
// Returns null when there is no directory or it cannot hold one descriptor.
function importDirectory(bytes, peOff) {
  if (peOff + 136 > bytes.length) return null;
  const imageSize = readU32(bytes, peOff + 80) >>> 0;
  const rva = readU32(bytes, peOff + 128) >>> 0;
  const size = readU32(bytes, peOff + 132) >>> 0;
  if (!rva || imageSize < 20 || rva > imageSize - 20) return null;
  const end = size >= 20 && size <= imageSize - rva ? rva + size : imageSize;
  const live = Math.floor((end - rva) / 20);
  const fit = Math.floor((imageSize - rva) / 20);
  return { rva, imageSize, maxDescriptors: Math.min(live + 1, fit) };
}

// The file-side walks (dependency discovery) read only the file, never guest
// memory, and keep their historical terminator (a descriptor whose lookup and
// name RVAs are both zero). A header whose SizeOfImage cannot hold the
// directory still gets a walk, bounded by the file length instead.
function fileImportDirectory(bytes, peOff) {
  const dir = importDirectory(bytes, peOff);
  if (dir) return dir;
  const rva = peOff + 132 <= bytes.length ? readU32(bytes, peOff + 128) >>> 0 : 0;
  if (!rva) return null;
  return { rva, imageSize: 0xFFFFFFFF, maxDescriptors: Math.floor(bytes.length / 20) };
}

// Offsets within the parallel lifecycle row, never physical memory addresses.
// DLL_TABLE and DLL_FLAGS_TABLE retain their existing export/TLS ABI.
const DLL_LIFE = Object.freeze({ STATE: 0, GENERATION: 4, ROOTS: 8, PINS: 12,
  DEPS_LO: 16, DEPS_HI: 20, ENTRY: 24, SEQUENCE: 28, SPARSE: 32,
  RESERVATION: 36, CAPACITY: 40, TOKEN: 44, ATTACHED: 48, EXE_ROOT: 52, OWNER: 56,
  FREE: 0, INITIALIZING: 1, LIVE: 2, DETACHING: 3, FAILED: 4 });

function dllLifecycle(exports, memory) {
  if (!exports.get_dll_lifecycle_table) return null;
  const base = exports.get_dll_lifecycle_table() >>> 0;
  const stride = exports.get_dll_lifecycle_stride() >>> 0;
  const view = new DataView(memory);
  return {
    get: (index, field) => view.getUint32(base + index * stride + field, true),
    set: (index, field, value) => view.setUint32(base + index * stride + field, value, true),
    current: token => token && token.index >= 0 &&
      view.getUint32(base + token.index * stride + DLL_LIFE.GENERATION, true) === token.generation,
  };
}

// Worker mapped/retired messages can be delivered across different ports out
// of order. Never take DLL_LOAD_LOCK on the host event loop here: a Worker
// holding that short lock may itself be waiting for a synchronous host RPC.
// Publication generation never wraps; repeated atomic reads reject retirement
// or row reuse without waiting for the guest or reading image-owned bytes.
function isCurrentDllMapping(exports, memory, token) {
  if (!exports.get_dll_lifecycle_table) return true; // older module ABI
  if (!token || !Number.isInteger(token.index) || token.index < 0 ||
      token.index >= (exports.get_dll_count() >>> 0)) return false;
  const words = new Int32Array(memory);
  const row = ((exports.get_dll_lifecycle_table() >>> 0) + token.index * exports.get_dll_lifecycle_stride()) >>> 2;
  const table = ((exports.get_dll_table() >>> 0) + token.index * 32) >>> 2;
  const matches = () => (Atomics.load(words, row + 1) >>> 0) === (token.generation >>> 0) &&
    Atomics.load(words, row) !== DLL_LIFE.FREE &&
    (Atomics.load(words, table) >>> 0) === (token.loadAddr >>> 0);
  return matches() && matches();
}

function withDllLock(exports, fn) {
  if (!exports.dll_load_lock_begin) return fn();
  exports.dll_load_lock_begin();
  try { return fn(); } finally {
    (exports.dll_load_lock_release_once || exports.dll_load_lock_end)();
  }
}

// Async DLL continuations belong to the instance's endpoint, including nested
// LoadLibrary calls that do not carry the notification's options. Retirement
// cancels admission first; the endpoint must then join its command before it
// can obtain a receipt. A cancelled promise alone is never an unwind receipt.
const dllCallbackOwners = new WeakMap();
function bindDllCallbackOwner(exports, endpointIdentity, services = {}) {
  if (dllCallbackOwners.has(exports)) throw new Error('DLL callback owner already bound');
  const owner = {
    endpointIdentity, cancelled: false, gates: new Set(), generators: new Set(),
    entered: 0, unwound: 0, fault: null, notificationPins: [],
    onBlockingYield: services.onBlockingYield,
    check() { if (this.cancelled) throw this.cancellation; },
    cancel() {
      if (!this.cancelled) {
        this.cancelled = true;
        this.cancellation = new Error('DLL callback endpoint retired');
      }
    },
    receipt() {
      if (this.fault) throw this.fault;
      if (!this.cancelled || this.gates.size || this.generators.size)
        throw new Error('DLL callback owner has not unwound');
      for (const snapshot of this.notificationPins)
        endDllLoad(exports, exports.memory.buffer, snapshot);
      return { dllCallbacksRetired: true, callbackGenerators: this.entered,
        callbackUnwinds: this.unwound };
    },
  };
  dllCallbackOwners.set(exports, owner);
  return owner;
}

// Capture names and pin their exact generations before the owning instance
// awaits file lookup. A different Worker may release its last explicit handle
// during that await; import binding still sees the pinned provider image.
function beginDllLoad(exports, memory) {
  const life = dllLifecycle(exports, memory);
  return withDllLock(exports, () => {
    const pins = [];
    const count = exports.get_dll_count() >>> 0;
    for (let index = 0; life && index < count; index++) {
      const state = life.get(index, DLL_LIFE.STATE);
      if (state !== DLL_LIFE.LIVE) continue;
      const value = life.get(index, DLL_LIFE.PINS);
      if (value === 0xffffffff) throw new RangeError('DLL operation pin count exhausted');
      pins.push({ index, generation: life.get(index, DLL_LIFE.GENERATION) });
    }
    for (const token of pins) life.set(token.index, DLL_LIFE.PINS, life.get(token.index, DLL_LIFE.PINS) + 1);
    try { return { names: loadedModuleNamesLocked(exports, memory), pins, released: false }; }
    catch (error) {
      for (const token of pins) life.set(token.index, DLL_LIFE.PINS, life.get(token.index, DLL_LIFE.PINS) - 1);
      throw error;
    }
  });
}

function endDllLoad(exports, memory, operation) {
  if (!operation || operation.released) return;
  const life = dllLifecycle(exports, memory);
  try {
    withDllLock(exports, () => {
      for (const token of operation.pins) {
        if (!life.current(token) || !life.get(token.index, DLL_LIFE.PINS)) {
          throw new Error('DLL lookup operation lost its generation pin');
        }
      }
      for (const token of operation.pins) life.set(token.index, DLL_LIFE.PINS, life.get(token.index, DLL_LIFE.PINS) - 1);
      operation.released = true;
    });
  } catch (error) {
    const owner = dllCallbackOwners.get(exports);
    if (owner?.generators.size) owner.fault = error;
    throw error;
  }
}

// Unlike metadata locking, this process-wide gate spans callbacks and host
// awaits. Never spin or Atomics.wait on the event loop that services workers.
// A synchronous scheduler probes and parks; async owners await notification.
function tryDllCallbackGate(exports) {
  if (!exports.get_dll_callback_lock) return { release() {} };
  const words = new Int32Array(exports.memory.buffer, exports.get_dll_callback_lock(), 2);
  const owner = exports.get_dll_callback_owner() | 0;
  if (!owner) throw new Error('DLL callback gate requires a thread identity');
  const prior = Atomics.compareExchange(words, 0, 0, owner);
  if (prior !== 0 && prior !== owner) return null;
  const depth = Atomics.load(words, 1) >>> 0;
  if (depth === 0xffffffff) throw new RangeError('DLL callback recursion exhausted');
  Atomics.store(words, 1, depth + 1);
  let released = false;
  return { release() {
    if (released || Atomics.load(words, 0) !== owner) throw new Error('DLL callback gate ownership changed');
    released = true;
    const remaining = (Atomics.load(words, 1) >>> 0) - 1;
    Atomics.store(words, 1, remaining);
    if (!remaining) { Atomics.store(words, 0, 0); Atomics.notify(words, 0); }
  } };
}
async function acquireDllCallbackGate(exports, onWait) {
  const owner = dllCallbackOwners.get(exports);
  for (;;) {
    owner?.check();
    const gate = tryDllCallbackGate(exports);
    if (gate) {
      if (!owner) return gate;
      owner.gates.add(gate);
      return { release() {
        try { gate.release(); owner.gates.delete(gate); }
        catch (error) { owner.fault = error; throw error; }
      } };
    }
    const word = new Int32Array(exports.memory.buffer, exports.get_dll_callback_lock(), 1);
    const heldBy = Atomics.load(word, 0);
    if (!heldBy) continue;
    // A cooperative host must schedule the existing owner while this caller
    // remains parked. Admission and release still belong to the real gate.
    if (onWait && await onWait(heldBy)) continue;
    if (typeof Atomics.waitAsync === 'function') {
      const wait = Atomics.waitAsync(word, 0, heldBy, 50);
      if (wait.async) await wait.value;
    } else await new Promise(resolve => setTimeout(resolve, 1));
  }
}
function requireDllCallbackGate(exports) {
  const gate = tryDllCallbackGate(exports);
  if (!gate) throw new Error('DLL callback gate is busy; synchronous caller must park before entering');
  return gate;
}

function startupDllTlsCallbacks(exports, index, generation) {
  if (!exports.get_startup_dll_tls_callbacks) return [];
  const tail = exports.get_startup_dll_tls_callbacks(index, generation) >>> 0;
  if (!tail) {
    const table = exports.get_dll_static_tls_table?.();
    if (table && new DataView(exports.memory.buffer).getUint32(table + index * 16 + 12, true))
      throw new Error('Startup DLL TLS callback recipe ownership changed');
    return [];
  }
  const count = exports.guest_read32(tail) >>> 0;
  if (count > 1024) throw new Error('Startup DLL TLS callback count invalid');
  return Array.from({ length: count }, (_, i) => exports.guest_read32(tail + 4 + i * 4) >>> 0);
}

function pinDllThreadNotifications(exports, memory, reason, fallback = []) {
  // The checked main-EXE loader retains callback VAs independently of mutable
  // primary TLS bytes. These rows need no DLL generation pin: the EXE lasts
  // for this process. They use the same guest frame/cursor as DLL callbacks.
  const recipe = exports.get_exe_tls_recipe?.() >>> 0;
  const exeRows = [];
  if (recipe) {
    const count = exports.guest_read32(recipe + 12) >>> 0;
    for (let i = 0; i < count; i++) exeRows.push({ exeTls: true,
      loadAddr: exports.get_image_base(), dllMain: exports.guest_read32(recipe + 16 + i * 4) });
  }
  const includeExe = snapshot => {
    snapshot.rows = reason === 3 ? [...exeRows, ...snapshot.rows] : [...snapshot.rows, ...exeRows];
    return snapshot;
  };
  const life = dllLifecycle(exports, memory);
  if (!life) return includeExe({ rows: reason === 3 ? [...fallback].reverse() : [...fallback], pins: [], released: false });
  return includeExe(withDllLock(exports, () => {
    const rows = [], pins = [], view = new DataView(memory);
    for (let index = 0; index < exports.get_dll_count(); index++) {
      if (life.get(index, DLL_LIFE.STATE) !== DLL_LIFE.LIVE) continue;
      // Entryless startup DLLs have no successful DllMain transaction. Their
      // sealed TLS callbacks still receive normal thread notifications.
      if (!life.get(index, DLL_LIFE.ATTACHED) && life.get(index, DLL_LIFE.ENTRY)) continue;
      const loadAddr = view.getUint32(exports.get_dll_table() + index * 32, true);
      if (exports.dll_thread_notifications_enabled && !exports.dll_thread_notifications_enabled(loadAddr)) continue;
      const dllMain = life.get(index, DLL_LIFE.ENTRY);
      const generation = life.get(index, DLL_LIFE.GENERATION);
      const callbacks = startupDllTlsCallbacks(exports, index, generation);
      if (!dllMain && !callbacks.length) continue;
      if (life.get(index, DLL_LIFE.PINS) > 0xffffffff - callbacks.length - (dllMain ? 1 : 0))
        throw new RangeError('DLL notification pin count exhausted');
      const row = { index, generation: life.get(index, DLL_LIFE.GENERATION), loadAddr, dllMain,
        sequence: life.get(index, DLL_LIFE.SEQUENCE) };
      for (const [tlsOrdinal, target] of callbacks.entries()) {
        const tlsRow = { ...row, dllMain: target, dllTls: true, tlsOrdinal };
        rows.push(tlsRow); pins.push(tlsRow);
      }
      if (dllMain) { rows.push(row); pins.push(row); }
    }
    for (const row of rows) life.set(row.index, DLL_LIFE.PINS, life.get(row.index, DLL_LIFE.PINS) + 1);
    rows.sort((a, b) => (reason === 3 ? -1 : 1) * (a.sequence - b.sequence || a.index - b.index));
    return { rows, pins, released: false };
  }));
}
// A cooperative notification owns the gate and snapshot across scheduler turns.
// Cancellation deliberately abandons the guest frame: only a dead thread may
// cancel; the unfinished image retains its quarantine pin.
function beginDllThreadNotification(opts, reason, fallback = []) {
  const e = opts.exports;
  const gate = tryDllCallbackGate(e);
  if (!gate) return null;
  let snapshot;
  try { snapshot = pinDllThreadNotifications(e, opts.memoryBuffer, reason, fallback); }
  catch (error) { gate.release(); throw error; }
  return bindDllThreadNotification(opts, { version: 1, reason, snapshot, cursor: 0,
    row: null, frame: null, drain: null, phase: 'ready', terminal: null, cancelled: false,
    owner: e.get_dll_callback_owner ? e.get_dll_callback_owner() : null,
    gateDepth: e.get_dll_callback_lock ? Atomics.load(new Int32Array(e.memory.buffer,
      e.get_dll_callback_lock(), 2), 1) >>> 0 : 0 }, gate);
}

// Rebind only the runtime driver. The saved gate is adopted without acquiring
// another depth, creating an endpoint or re-entering any guest callback.
function restoreDllThreadNotification(opts, s) {
  const e = opts.exports;
  const savedPairs = (pairs, names) => Array.isArray(pairs) &&
    pairs.length === names.length && pairs.every((pair, i) => Array.isArray(pair) &&
      pair.length === 2 && pair[0] === names[i] && Number.isInteger(pair[1]));
  dllCallbackOwners.get(e)?.check();
  if (!s || s.version !== 1 || !['ready', 'callback', 'drain', 'done'].includes(s.phase) ||
      ![2, 3].includes(s.reason) || !Number.isInteger(s.cursor) || !s.snapshot ||
      s.cursor < 0 || s.cursor > s.snapshot.rows.length ||
      (s.phase === 'callback') !== !!s.frame ||
      (s.phase === 'callback' && (!s.frame || s.frame.phase !== 'parked')) ||
      (s.phase === 'done') !== !!s.terminal ||
      s.owner !== (e.get_dll_callback_owner ? e.get_dll_callback_owner() : null))
    throw new Error('DLL notification snapshot continuation invalid');
  if (s.frame && (s.frame.loadAddr !== s.row?.loadAddr || s.frame.dllMain !== s.row?.dllMain ||
      s.frame.reason !== (s.drain ? 0 : s.reason) || !Number.isInteger(s.frame.savedEip) ||
      !Number.isInteger(s.frame.savedEsp) ||
      !['fsBase', 'savedSeh', 'savedYield', 'savedYieldFlag'].every(k => Number.isInteger(s.frame[k])) ||
      !savedPairs(s.frame.savedRegs, ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi']
        .filter(n => e[`get_${n}`] && e[`set_${n}`])) ||
      !savedPairs(s.frame.savedControl, ['handler_set_eip', 'steps']
        .filter(n => e[`get_${n}`] && e[`set_${n}`])) ||
      typeof s.frame.coverageToken !== 'bigint' || typeof s.frame.ftBoundary !== 'bigint'))
    throw new Error('DLL notification snapshot frame invalid');
  if (!s.drain && s.frame && s.row !== s.snapshot.rows[s.cursor])
    throw new Error('DLL notification snapshot cursor invalid');
  if (s.frame) {
    const identity = s.row?.dllTls ? { index: s.row.index, generation: s.row.generation,
      ordinal: s.row.tlsOrdinal } : null;
    if (s.frame.callbackKind !== (identity ? 'dll-tls' : 'dll-main') ||
        JSON.stringify(s.frame.tlsIdentity) !== JSON.stringify(identity) || s.frame.lpReserved !== 0)
      throw new Error('DLL notification snapshot callback kind/ordinal invalid');
    if ((s.frame.coverageToken || e.pending_context_profile?.() === 2) &&
        (!s.frame.coverageToken || !Number.isInteger(s.frame.nativeEpoch) || !e.pending_context_loader_validate ||
        e.pending_context_loader_validate(s.frame.nativeEpoch, s.frame.coverageToken,
          s.frame.loadAddr, s.frame.dllMain, identity ? identity.generation : 0,
          identity ? identity.ordinal : -1, s.frame.savedEip, s.frame.savedEsp, s.frame.reason, s.frame.lpReserved) !== 1))
      throw new Error('DLL notification snapshot native context invalid');
  }
  if (s.terminal) return bindDllThreadNotification(opts, s, null);
  const life = dllLifecycle(e, opts.memoryBuffer);
  for (const pin of s.snapshot.released ? [] : s.snapshot.pins) {
    if (life && (!life.current(pin) || !life.get(pin.index, DLL_LIFE.PINS)))
      throw new Error('DLL notification snapshot generation pin lost');
    if (pin.dllTls && (!Number.isInteger(pin.tlsOrdinal) || pin.tlsOrdinal < 0 ||
        startupDllTlsCallbacks(e, pin.index, pin.generation)[pin.tlsOrdinal] !== (pin.dllMain >>> 0)))
      throw new Error('DLL TLS notification snapshot target lost');
    if (life && !pin.dllTls && !pin.exeTls && life.get(pin.index, DLL_LIFE.ENTRY) !== (pin.dllMain >>> 0))
      throw new Error('DLL notification snapshot callback kind/target invalid');
  }
  if (s.drain && (!s.drain.reservation || !Number.isInteger(s.drain.cursor) ||
      s.drain.cursor < 0 || s.drain.cursor >= s.drain.reservation.group.length))
    throw new Error('DLL notification snapshot unload cursor invalid');
  for (const row of s.drain?.reservation.group || []) {
    if (life && (!life.current(row) || life.get(row.index, DLL_LIFE.STATE) !== DLL_LIFE.DETACHING ||
        life.get(row.index, DLL_LIFE.TOKEN) !== row.token))
      throw new Error('DLL notification snapshot unload generation lost');
  }
  let gate = { release() {} };
  if (e.get_dll_callback_lock) {
    const words = new Int32Array(e.memory.buffer, e.get_dll_callback_lock(), 2);
    const check = () => {
      if (!s.gateDepth || Atomics.load(words, 0) !== s.owner ||
          (Atomics.load(words, 1) >>> 0) !== s.gateDepth)
        throw new Error('DLL notification snapshot gate ownership changed');
    };
    check();
    let released = false;
    gate = { release() {
      check();
      if (released) throw new Error('DLL notification snapshot gate already released');
      released = true;
      Atomics.store(words, 1, s.gateDepth - 1);
      if (s.gateDepth === 1) { Atomics.store(words, 0, 0); Atomics.notify(words, 0); }
    } };
  }
  return bindDllThreadNotification(opts, s, gate);
}

function bindDllThreadNotification(opts, s, gate) {
  const e = opts.exports;
  let active = null, drain = null, advancing = false, terminalError = null;
  const callbackOptions = { reason: s.reason, lpReserved: 0, cooperative: true, maxBlocks: 0, cancelled: () => s.cancelled,
    didRun() { blocks += e.get_last_run_blocks ? e.get_last_run_blocks() >>> 0 : 0; } };
  let blocks = 0;
  function close(status, error) {
    if (s.terminal) return terminalResult();
    if (s.frame && s.row) s.snapshot.pins = s.snapshot.pins.filter(pin => pin !== s.row);
    // Generator.return does not restore the frame. This is intentional for
    // fault/exit/cancellation; never resurrect the thread procedure.
    try {
      if (active) active.return();
      else if (s.frame && e.win16_ft_unwind) {
        const bridge = typeof require === 'function' ? require('./ne-guest-bridge') : globalThis.NeGuestBridge;
        bridge.retireNativeFtConnections({ exports: e, memoryBuffer: opts.memoryBuffer }, s.row.loadAddr, s.frame.ftBoundary);
      }
    }
    finally {
      active = null;
      try { endDllLoad(e, opts.memoryBuffer, s.snapshot); }
      finally {
        gate.release(); s.phase = 'done';
        s.frame = null;
        terminalError = error;
        s.terminal = { status, error: error ? { name: error.name, message: error.message, stack: error.stack } : null };
      }
    }
    return terminalResult();
  }
  const terminalResult = () => ({ status: s.terminal.status, error: terminalError || (s.terminal.error &&
    Object.assign(new Error(s.terminal.error.message), s.terminal.error)) });
  // These two methods are wiring. All continuation state remains enumerable
  // and is encoded normally by the threads graph (no function skip rule).
  Object.defineProperties(s, {
    cancel: { configurable: true, value() { s.cancelled = true; return advancing ? { status: 'cancelling' } : close('cancelled'); } },
    advance: { configurable: true, value(quantum) {
      if (s.terminal) return { ...terminalResult(), blocks: 0 };
      if (advancing || (s.owner !== null && s.owner !== e.get_dll_callback_owner()))
        throw new Error('DLL notification continuation owner/reentry mismatch');
      advancing = true; blocks = 0;
      try {
        dllCallbackOwners.get(e)?.check();
        if (s.drain && !drain) {
          drain = dllUnloadSteps(opts, null, false, s.drain);
          const next = drain.next();
          if (next.done) return { ...close('completed'), blocks };
          s.row = next.value;
        }
        if (!active) {
          if (!s.frame) {
            while (!drain && s.cursor < s.snapshot.rows.length) {
              s.row = s.snapshot.rows[s.cursor];
              if (s.row.exeTls || !e.dll_thread_notifications_enabled || e.dll_thread_notifications_enabled(s.row.loadAddr)) break;
              s.cursor++;
            }
            if (!drain && s.cursor === s.snapshot.rows.length) {
              endDllLoad(e, opts.memoryBuffer, s.snapshot);
              if (!e.get_dll_lifecycle_table) return close('completed');
              s.drain = {}; s.phase = 'drain';
              drain = dllUnloadSteps(opts, null, false, s.drain);
              const next = drain.next();
              if (next.done) return close('completed');
              s.row = next.value;
            } else if (!drain) s.row = s.snapshot.rows[s.cursor];
          }
          callbackOptions.reason = drain ? 0 : s.reason;
          callbackOptions.tlsIdentity = s.row.dllTls ? {
            index: s.row.index, generation: s.row.generation, ordinal: s.row.tlsOrdinal } : null;
          callbackOptions.continuation = s.frame || (s.frame = { phase: 'new' });
          active = dllMainSteps(e, s.row.loadAddr, s.row.dllMain, opts.log, callbackOptions);
          s.phase = 'callback';
        }
        callbackOptions.maxBlocks = quantum;
        const next = active.next();
        if (s.cancelled) return { ...close('cancelled'), blocks };
        if (!next.done) return { status: 'parked', blocks };
        const outcome = next.value;
        s.lastOutcome = { ...outcome, fault: outcome.fault &&
          { name: outcome.fault.name, message: outcome.fault.message, stack: outcome.fault.stack } };
        if (outcome.exited) return { ...close('exited'), blocks };
        if (!outcome.completed) {
          const error = new Error('Cooperative DLL callback did not complete');
          error.outcome = outcome;
          if (outcome.fault) { error.cause = outcome.fault; error.message += ': ' + outcome.fault.message; }
          return { ...close('fault', error), blocks };
        }
        active = null; s.frame = null;
        if (drain) {
          s.phase = 'drain';
          const nextRow = drain.next(outcome);
          if (nextRow.done) return { ...close('completed'), blocks };
          s.row = nextRow.value;
        } else { s.cursor++; s.phase = 'ready'; }
        return { status: 'quantum', blocks };
      } catch (error) { return { ...close('fault', error), blocks }; }
      finally { advancing = false; }
    } },
  });
  return s;
}

function notifyDllThreadOwned(opts, reason, fallback = []) {
  const snapshot = pinDllThreadNotifications(opts.exports, opts.memoryBuffer, reason, fallback);
  try {
    for (const row of snapshot.rows) {
      if (!row.exeTls && opts.exports.dll_thread_notifications_enabled && !opts.exports.dll_thread_notifications_enabled(row.loadAddr)) continue;
      let outcome;
      try { outcome = (opts.callDllMain || callDllMain)(opts.exports, row.loadAddr, row.dllMain, opts.log,
        { reason, lpReserved: 0, requireCompletion: true,
          tlsIdentity: row.dllTls ? { index: row.index, generation: row.generation, ordinal: row.tlsOrdinal } : null,
          advanceGuestTime: opts.advanceGuestTime,
          onLoadLibraryYield: opts.onLoadLibraryYield }); }
      catch (error) { snapshot.pins = snapshot.pins.filter(pin => pin !== row); throw error; }
      if (outcome && outcome.exited) { snapshot.pins = snapshot.pins.filter(pin => pin !== row); break; }
    }
  } finally {
    endDllLoad(opts.exports, opts.memoryBuffer, snapshot);
  }
  if (opts.exports.get_dll_lifecycle_table) drainDllUnload(opts);
}
async function notifyDllThreadAsyncOwned(opts, reason, fallback = []) {
  const snapshot = pinDllThreadNotifications(opts.exports, opts.memoryBuffer, reason, fallback);
  const owner = dllCallbackOwners.get(opts.exports);
  const retainNotificationPin = row => {
    snapshot.pins = snapshot.pins.filter(pin => pin !== row);
    // Retain the exact failed/exited callback generation until its endpoint
    // has joined the command and can acknowledge retirement.
    if (owner && row.index !== undefined)
      owner.notificationPins.push({ pins: [row], released: false });
  };
  try {
    for (const row of snapshot.rows) {
      if (!row.exeTls && opts.exports.dll_thread_notifications_enabled && !opts.exports.dll_thread_notifications_enabled(row.loadAddr)) continue;
      let outcome;
      try { outcome = await callDllMainAsync(opts.exports, row.loadAddr, row.dllMain, opts.log,
        { reason, lpReserved: 0, requireCompletion: true,
          tlsIdentity: row.dllTls ? { index: row.index, generation: row.generation, ordinal: row.tlsOrdinal } : null,
          advanceGuestTime: opts.advanceGuestTime,
          onLoadLibraryYield: opts.onLoadLibraryYield, onBlockingYield: opts.onBlockingYield }); }
      catch (error) {
        // Cancellation joins the real driver before releasing this snapshot.
        // An unfinished PROCESS_ATTACH mapping has its own quarantine pin;
        // notification pins must not become abandoned pins on live images.
        if (!owner?.cancelled) retainNotificationPin(row);
        throw error;
      }
      if (outcome.exited) { retainNotificationPin(row); break; }
    }
  } finally {
    try { endDllLoad(opts.exports, opts.memoryBuffer, snapshot); }
    catch (error) {
      const owner = dllCallbackOwners.get(opts.exports);
      if (owner) owner.fault = error;
      throw error;
    }
  }
  if (opts.exports.get_dll_lifecycle_table) await drainDllUnloadAsync(opts);
}

// Resolve only references owned by this load transaction. An unfinished
// callback keeps its mapping pin as quarantine; restoring host control does
// not make its partially executed image safe to reclaim.
function finishDllInitialization(exports, memory, result, outcome) {
  const life = dllLifecycle(exports, memory);
  if (!life || result.existing) return;
  if (outcome && (!outcome.completed || outcome.exited)) {
    result.quarantined = true;
    const error = new Error(`DLL initializer did not return: module=0x${result.loadAddr.toString(16)}`);
    error.outcome = outcome;
    if (outcome.fault) error.cause = outcome.fault;
    throw error;
  }
  if (!result.dllMain && !exports.complete_dll_initialize(result.index, result.generation, 3))
    throw new Error('Lost entryless DLL initialization generation');
  withDllLock(exports, () => {
    if (!life.current(result) || !life.get(result.index, DLL_LIFE.PINS)) throw new Error('Lost DLL mapping pin');
    life.set(result.index, DLL_LIFE.PINS, life.get(result.index, DLL_LIFE.PINS) - 1);
    result.initializationFinished = true;
  });
  if (outcome && !outcome.returnValue) {
    const error = new Error(`DLL_PROCESS_ATTACH returned FALSE: module=0x${result.loadAddr.toString(16)}`);
    error.dllInitializationFailed = true;
    throw error;
  }
}

function releaseTemporaryDllReference(exports, memory, result) {
  const life = dllLifecycle(exports, memory);
  if (!life || !result.existing || !result.temporary || result.referenceReleased) return;
  withDllLock(exports, () => {
    if (!life.current(result) || !life.get(result.index, DLL_LIFE.PINS)) throw new Error('Lost DLL dependency pin');
    life.set(result.index, DLL_LIFE.PINS, life.get(result.index, DLL_LIFE.PINS) - 1);
    result.referenceReleased = true;
  });
}

function rollbackDllLoads(exports, memory, results) {
  const life = dllLifecycle(exports, memory);
  if (!life) return;
  withDllLock(exports, () => {
    for (const result of results) {
      if (!life.current(result)) throw new Error('DLL rollback generation changed');
      const index = result.index;
      if (result.existing && result.temporary) {
        if (!result.referenceReleased) {
          life.set(index, DLL_LIFE.PINS, life.get(index, DLL_LIFE.PINS) - 1);
          result.referenceReleased = true;
        }
        continue;
      }
      if (!result.temporary && !result.referenceReleased) {
        const roots = life.get(index, DLL_LIFE.ROOTS);
        if (!roots) throw new Error('DLL rollback lost its explicit reference');
        life.set(index, DLL_LIFE.ROOTS, roots - 1);
        result.referenceReleased = true;
      }
      if (!result.existing && !result.initializationFinished && !result.quarantined) {
        exports.complete_dll_initialize(index, result.generation, 0);
        const pins = life.get(index, DLL_LIFE.PINS);
        if (!pins) throw new Error('DLL rollback lost its mapping pin');
        life.set(index, DLL_LIFE.PINS, pins - 1);
        result.initializationFinished = true;
      }
    }
  });
}

// Reserve the whole unreachable graph while lookup/retain/publication are
// excluded by the same loader lock. A callback runs only after this returns.
// Other detach groups are roots until all their callbacks have returned.
function reserveDllUnload(exports, memory, releaseModule = null, releaseCom = false) {
  const life = dllLifecycle(exports, memory);
  if (!life) throw new Error('DLL lifecycle metadata is unavailable');
  return withDllLock(exports, () => {
    const autoBase = exports.get_com_dll_auto_roots?.() >>> 0;
    const auto = autoBase ? new Uint32Array(memory, autoBase, exports.get_dll_capacity()) : null;
    if (releaseCom && !auto) throw new Error('COM automatic-reference metadata is unavailable');
    if (releaseCom) {
      // Consume the entire list before invoking any detach callback. Nested
      // cleanup sees no old intents, but can release newly acquired roots.
      for (let index = 0; index < (exports.get_dll_count() >>> 0); index++) {
        const roots = life.get(index, DLL_LIFE.ROOTS), count = auto[index];
        if (count > roots) throw new Error('COM automatic references exceed loader roots');
        life.set(index, DLL_LIFE.ROOTS, roots - count);
        auto[index] = 0;
      }
      exports.release_com_synthetic_roots_locked();
    }
    if (releaseModule !== null) {
      const index = exports.get_dll_index(releaseModule);
      if (index < 0 || ![DLL_LIFE.INITIALIZING, DLL_LIFE.LIVE].includes(life.get(index, DLL_LIFE.STATE))) {
        return { valid: false, group: [] };
      }
      const roots = life.get(index, DLL_LIFE.ROOTS);
      if (!roots) return { valid: false, group: [] };
      life.set(index, DLL_LIFE.ROOTS, roots - 1);
      // FreeLibrary has no provenance token. Prefer nonautomatic roots; if
      // only automatic roots remain, consume one rather than leaving a stale
      // entry capable of releasing a later generation or another caller.
      if (auto && auto[index] > roots - 1) auto[index] = roots - 1;
    }
    const count = exports.get_dll_count() >>> 0;
    const reachable = new Set(), pending = [], rows = [];
    const view = new DataView(memory);
    const table = exports.get_dll_table() >>> 0;
    for (let index = 0; index < count; index++) {
      const state = life.get(index, DLL_LIFE.STATE);
      if (state === DLL_LIFE.FREE) continue;
      const row = { index, generation: life.get(index, DLL_LIFE.GENERATION), state,
        loadAddr: view.getUint32(table + index * 32, true),
        dllMain: life.get(index, DLL_LIFE.ENTRY), attached: life.get(index, DLL_LIFE.ATTACHED),
        sequence: life.get(index, DLL_LIFE.SEQUENCE),
        dependencies: BigInt(life.get(index, DLL_LIFE.DEPS_LO)) |
          (BigInt(life.get(index, DLL_LIFE.DEPS_HI)) << 32n) };
      rows[index] = row;
      if (state === DLL_LIFE.DETACHING || life.get(index, DLL_LIFE.ROOTS) ||
          life.get(index, DLL_LIFE.PINS) || life.get(index, DLL_LIFE.EXE_ROOT)) {
        reachable.add(index); pending.push(index);
      }
    }
    while (pending.length) {
      const row = rows[pending.pop()];
      if (!row) continue;
      for (let i = 0; i < count; i++) {
        if ((row.dependencies & (1n << BigInt(i))) && !reachable.has(i)) {
          reachable.add(i); pending.push(i);
        }
      }
    }
    const group = rows.filter(row => row && !reachable.has(row.index));
    if (!group.length) return { valid: true, group };
    const token = exports.next_dll_unload_token_locked() >>> 0;
    const owner = exports.get_current_thread_id() >>> 0;
    for (const row of group) {
      life.set(row.index, DLL_LIFE.STATE, DLL_LIFE.DETACHING);
      life.set(row.index, DLL_LIFE.TOKEN, token);
      life.set(row.index, DLL_LIFE.OWNER, owner);
      row.token = token;
    }
    // Initializers run dependency before importer. Reverse completed attach
    // order also gives deterministic ordering within an import cycle.
    group.sort((a, b) => b.sequence - a.sequence || b.index - a.index);
    return { valid: true, group };
  });
}

function retireDllGroup(opts, group) {
  const { exports, memoryBuffer } = opts;
  const life = dllLifecycle(exports, memoryBuffer);
  withDllLock(exports, () => {
    for (const row of group) {
      if (!life.current(row) || life.get(row.index, DLL_LIFE.STATE) !== DLL_LIFE.DETACHING ||
          life.get(row.index, DLL_LIFE.TOKEN) !== row.token) {
        throw new Error('DLL unload operation no longer owns its reserved group');
      }
    }
    // Reachability forbids incoming edges from surviving rows. Check before
    // freeing any slot so a stale row bit cannot retain its later replacement.
    const retiring = new Set(group.map(row => row.index));
    let retiringBits = 0n;
    for (const row of group) retiringBits |= 1n << BigInt(row.index);
    for (let index = 0; index < (exports.get_dll_count() >>> 0); index++) {
      if (retiring.has(index) || life.get(index, DLL_LIFE.STATE) === DLL_LIFE.FREE) continue;
      const edges = BigInt(life.get(index, DLL_LIFE.DEPS_LO)) |
        (BigInt(life.get(index, DLL_LIFE.DEPS_HI)) << 32n);
      if (edges & retiringBits) throw new Error('Surviving DLL references reserved retirement group');
    }
    if (exports.finish_dll_group_locked) {
      if (!exports.finish_dll_group_locked(retiringBits, group[0].token)) {
        throw new Error('DLL retirement refused before changing the reserved group');
      }
    } else for (const row of group) {
      const autoBase = exports.get_com_dll_auto_roots?.() >>> 0;
      if (autoBase) new Uint32Array(memoryBuffer, autoBase, exports.get_dll_capacity())[row.index] = 0;
      if (!exports.finish_dll_unload_locked(row.index, row.generation, row.token)) {
        throw new Error('DLL retirement failed after completed detach callbacks');
      }
    }
  });
  for (const row of group) {
    const resources = opts.resourceHost && opts.resourceHost.dllResources;
    if (resources && resources[row.loadAddr] && resources[row.loadAddr].generation === row.generation) {
      delete resources[row.loadAddr];
    }
    if (opts.resourceHost && opts.resourceHost.unregisterDllModule) opts.resourceHost.unregisterDllModule(row);
    if (opts.onUnloaded) opts.onUnloaded(row);
  }
}

function takeDllUnload(exports) {
  const kind = exports.take_dll_unload_kind ? exports.take_dll_unload_kind() : 0;
  return kind ? { kind, module: exports.get_dll_unload_module() >>> 0,
    exitCode: exports.get_dll_unload_exit_code() >>> 0 } : null;
}
function finishDllUnload(opts, operation, valid) {
  const ex = opts.exports;
  // An ExitThread inside a detach callback is terminal too. Never restore the
  // interrupted caller or manufacture a successful FreeLibrary reply.
  if ((ex.get_yield_reason() >>> 0) === 2) return { terminal: true, valid: false };
  if (operation.kind === 2) {
    ex.exit_thread_after_dll_unload(operation.exitCode);
    return { terminal: true, valid };
  }
  if (![3, 4, 5].includes(operation.kind)) ex.set_eax(valid ? 1 : 0);
  if (!valid && operation.kind !== 4 && operation.kind !== 5 && ex.set_last_error) ex.set_last_error(6);
  ex.clear_yield();
  resumeAfterLoadLibraryYield(ex, opts.memoryBuffer, opts.trace);
  return { terminal: false, valid };
}
function serviceDllUnload(opts) {
  const operation = takeDllUnload(opts.exports);
  if (!operation) return null;
  const valid = drainDllUnload(opts, [3, 4].includes(operation.kind) ? null : operation.module, operation.kind === 4);
  return finishDllUnload(opts, operation, valid);
}
async function serviceDllUnloadAsync(opts) {
  const operation = takeDllUnload(opts.exports);
  if (!operation) return null;
  const valid = await drainDllUnloadAsync(opts, [3, 4].includes(operation.kind) ? null : operation.module, operation.kind === 4);
  return finishDllUnload(opts, operation, valid);
}

function* dllUnloadSteps(opts, releaseModule, releaseCom = false, continuation = {}) {
  let reservation = continuation.reservation ||
    (continuation.reservation = reserveDllUnload(opts.exports, opts.memoryBuffer, releaseModule, releaseCom));
  if (continuation.cursor === undefined) continuation.cursor = 0;
  if (!reservation.valid) {
    const released = !!(releaseModule !== null && opts.exports.release_synthetic_dll_reference &&
      opts.exports.release_synthetic_dll_reference(releaseModule));
    if (released) opts.exports.clamp_com_synthetic_auto_root?.(releaseModule);
    return released;
  }
  while (reservation.group.length) {
    // Keep every image mapped until the last callback returns. A cyclic DLL
    // can call a peer's code even after that peer's detach callback returned.
    for (; continuation.cursor < reservation.group.length; continuation.cursor++) {
      const row = reservation.group[continuation.cursor];
      if (!row.dllMain || !row.attached) continue;
      const outcome = yield row;
      if (!outcome || !outcome.completed || outcome.exited) {
        throw new Error(`DLL detach did not return for 0x${row.loadAddr.toString(16)}; group remains reserved`);
      }
    }
    for (const row of reservation.group) {
      if (opts.exports.release_dll_static_tls) opts.exports.release_dll_static_tls(row.index, row.generation, row.token);
    }
    retireDllGroup(opts, reservation.group);
    // Nested callbacks may release outside roots while this group's edges
    // retained their dependencies. Recompute after removing all group edges.
    reservation = continuation.reservation = reserveDllUnload(opts.exports, opts.memoryBuffer);
    continuation.cursor = 0;
  }
  return true;
}

function drainDllUnloadOwned(opts, releaseModule = null, releaseCom = false) {
  const steps = dllUnloadSteps(opts, releaseModule, releaseCom);
  let step = steps.next();
  while (!step.done) {
    const row = step.value;
    const outcome = callDllMain(opts.exports, row.loadAddr, row.dllMain, opts.log, {
      reason: 0, lpReserved: 0, requireCompletion: true,
      advanceGuestTime: opts.advanceGuestTime, onLoadLibraryYield: opts.onLoadLibraryYield,
    });
    step = steps.next(outcome);
  }
  return step.value;
}

async function drainDllUnloadAsyncOwned(opts, releaseModule = null, releaseCom = false) {
  const steps = dllUnloadSteps(opts, releaseModule, releaseCom);
  try {
    let step = steps.next();
    while (!step.done) {
      const row = step.value;
      const outcome = await callDllMainAsync(opts.exports, row.loadAddr, row.dllMain, opts.log, {
        reason: 0, lpReserved: 0, requireCompletion: true,
        advanceGuestTime: opts.advanceGuestTime, onLoadLibraryYield: opts.onLoadLibraryYield,
      });
      step = steps.next(outcome);
    }
    return step.value;
  } finally { steps.return(); }
}

/**
 * Load a DLL into the WASM emulator's guest memory.
 * @param {object} exports - WASM instance exports
 * @param {ArrayBuffer} memory - WASM memory buffer
 * @param {Uint8Array} dllBytes - raw DLL file bytes
 * @returns {{loadAddr: number, dllMain: number}}
 */
function loadDll(exports, memory, dllBytes, modulePath, options = {}) {
  const registry = typeof require !== 'undefined' ? require('./dll-registry') : globalThis.dllRegistry;
  if (modulePath && registry.isBuiltinOnlyDll(modulePath)) {
    throw new Error(`Builtin-only module cannot be mapped as native code: ${modulePath}`);
  }
  const dllCount = exports.get_dll_count ? exports.get_dll_count() >>> 0 : 0;
  const dllCapacity = exports.get_dll_capacity ? exports.get_dll_capacity() >>> 0 : 16;
  const life = dllLifecycle(exports, memory);
  const temporary = options.reference === 'temporary';
  const staging = exports.get_staging();
  const stagingSize = exports.get_staging_size ? exports.get_staging_size() >>> 0 : 0x00200000;
  if (dllBytes.length > stagingSize) {
    throw new RangeError(`DLL is ${dllBytes.length} bytes; PE staging capacity is ${stagingSize} bytes`);
  }
  // The module path as a guest string: recorded in the row, and how a second
  // loader of the same file finds it.
  let pathGuest = 0;
  if (modulePath && exports.guest_alloc && (exports.set_dll_path || exports.set_next_dll_path)) {
    const path = String(modulePath).replace(/\//g, '\\');
    pathGuest = exports.guest_alloc(path.length + 1) >>> 0;
    if (!pathGuest) throw new Error('Cannot allocate DLL module path');
    const imageBase = exports.get_image_base() >>> 0;
    const pathWasm = _memUtilsDll.guestToWasm(pathGuest, exports, memory, imageBase);
    const mem = new Uint8Array(memory);
    for (let i = 0; i < path.length; i++) mem[pathWasm + i] = path.charCodeAt(i) & 0xFF;
    mem[pathWasm + path.length] = 0;
  }
  let pathTransferred = false;
  try {
  // PE_STAGING and the next DLL address are process-wide: another guest
  // thread loading at the same time would overwrite the staged bytes or pick
  // the same address. The loader lock covers staging through publishing the
  // row; load_dll releases it before the imports and DllMain run.
  const locked = typeof exports.dll_load_lock_begin === 'function';
  if (locked) exports.dll_load_lock_begin();
  let loadAddr, dllMain;
  try {
    // Another thread already mapped this very file (two threads loading the
    // same DLL at once). Windows maps a module once: hand back that HMODULE,
    // and do not run its DllMain a second time.
    if (pathGuest && typeof exports.find_loaded_dll_path === 'function') {
      const existing = exports.find_loaded_dll_path(pathGuest) | 0;
      if (existing >= 0) {
        const token = life ? { index: existing, generation: life.get(existing, DLL_LIFE.GENERATION) } : null;
        if (life) {
          const state = life.get(existing, DLL_LIFE.STATE);
          if (state === DLL_LIFE.DETACHING) {
            if (life.get(existing, DLL_LIFE.OWNER) === (exports.get_current_thread_id() >>> 0)) {
              throw new Error(`Reentrant load of detaching DLL ${modulePath}`);
            }
            exports.dll_load_lock_end();
            const cell = new Int32Array(memory, exports.get_dll_lifecycle_table() +
              existing * exports.get_dll_lifecycle_stride(), 1);
            const deadline = Date.now() + 5000;
            while (life.current(token) && Atomics.load(cell, 0) === DLL_LIFE.DETACHING) {
              if (Date.now() >= deadline) throw new Error(`DLL ${modulePath} detach timed out`);
              Atomics.wait(cell, 0, DLL_LIFE.DETACHING, 50);
            }
            return loadDll(exports, memory, dllBytes, modulePath, options);
          }
          if (state === DLL_LIFE.FAILED) {
            throw new Error(`DLL ${modulePath} initialization failed`);
          }
          const field = temporary ? DLL_LIFE.PINS : DLL_LIFE.ROOTS;
          const count = life.get(existing, field);
          if (count === 0xffffffff) throw new RangeError('DLL reference count exhausted');
          life.set(existing, field, count + 1);
        }
        const addr = new DataView(memory).getUint32(exports.get_dll_table() + existing * 32, true) >>> 0;
        exports.dll_load_lock_end();
        try { _waitForDllInitialized(exports, memory, existing, 5000, token); }
        catch (error) {
          if (life) withDllLock(exports, () => {
            if (!life.current(token)) return;
            const field = temporary ? DLL_LIFE.PINS : DLL_LIFE.ROOTS;
            life.set(existing, field, life.get(existing, field) - 1);
          });
          throw error;
        }
        return { loadAddr: addr, dllMain: 0, existing: true, ...token, temporary };
      }
    }
    if (exports.get_available_dll_slot ? exports.get_available_dll_slot() < 0 : dllCount >= dllCapacity) {
      throw new RangeError(`DLL table capacity ${dllCapacity} exhausted`);
    }
    new Uint8Array(memory, staging, dllBytes.length).set(dllBytes);
    loadAddr = exports.get_next_dll_addr();
    if (pathGuest && exports.set_next_dll_path) exports.set_next_dll_path(pathGuest);
    if (exports.set_next_dll_explicit_root) exports.set_next_dll_explicit_root(temporary ? 0 : 1);
  } catch (error) {
    if (locked) exports.dll_load_lock_end();
    throw error;
  }
  // Once WAT can publish the row it owns the path. A trap is quarantined,
  // never guessed to mean that publication did not happen.
  pathTransferred = true;
  dllMain = exports.load_dll(dllBytes.length, loadAddr);
  // The row this load published. The shared count minus one may already name
  // another thread's row, so ask the instance which row was its own.
  const ownIndex = typeof exports.get_last_loaded_dll_index === 'function';
  const loadedCount = exports.get_dll_count ? exports.get_dll_count() >>> 0 : 0;
  const loadedIndex = ownIndex ? exports.get_last_loaded_dll_index() | 0 : loadedCount - 1;
  if ((ownIndex && loadedIndex < 0) || (!ownIndex && exports.get_dll_count && loadedCount <= dllCount)) {
    pathTransferred = false;
    if (exports.set_next_dll_path) exports.set_next_dll_path(0);
    throw new Error(`WASM DLL loader rejected image${modulePath ? ` ${modulePath}` : ''}`);
  }
  // load_dll places the image itself (past a concurrent heap arena, or rebased
  // into a sparse reservation when it does not fit the low spans); its
  // DLL_TABLE row holds where it really went.
  if (loadedIndex >= 0 && exports.get_dll_table) {
    loadAddr = new DataView(memory).getUint32(exports.get_dll_table() + loadedIndex * 32, true);
  }
  // load_dll already recorded the path when the instance can (set_next_dll_path);
  // older modules get it the old way, after the fact.
  if (pathGuest && !exports.set_next_dll_path && exports.set_dll_path) {
    exports.set_dll_path(loadedIndex, pathGuest);
  }
  return { loadAddr, dllMain, index: loadedIndex,
    generation: life ? life.get(loadedIndex, DLL_LIFE.GENERATION) : 0, temporary };
  } finally {
    if (pathGuest && !pathTransferred && exports.guest_free) exports.guest_free(pathGuest);
  }
}

// Wait until the module in row `index` has finished DLL_PROCESS_ATTACH, as a
// second LoadLibrary of a module still initializing blocks on Windows' loader
// lock -- unless this thread is the one running that DllMain (a DLL loading
// itself from its own initializer), which must not wait for itself. Bounded:
// a host path that runs DllMain without marking the row must not hang a load.
const DLL_FLAG_INITIALIZED = 4;
function _waitForDllInitialized(exports, memory, index, timeoutMs = 5000, token = null) {
  if (typeof exports.get_dll_flags_table !== 'function') return;
  const life = dllLifecycle(exports, memory);
  const cell = new Int32Array(memory, exports.get_dll_flags_table() + index * 4, 1);
  const me = exports.get_current_thread_id ? (exports.get_current_thread_id() & 0xFFFF) : -1;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (life && (!life.current(token) ||
        life.get(index, DLL_LIFE.STATE) >= DLL_LIFE.DETACHING ||
        life.get(index, DLL_LIFE.STATE) === DLL_LIFE.FREE)) {
      throw new Error(`DLL row ${index} initialization failed or generation changed`);
    }
    const flags = Atomics.load(cell, 0);
    if (flags & DLL_FLAG_INITIALIZED) return;
    if (((flags >>> 16) & 0xFFFF) === me) return;
    const left = deadline - Date.now();
    if (left <= 0) {
      throw new Error(`DLL row ${index} initialization timed out after ${timeoutMs} ms`);
    }
    // Atomics.wait is legal on every thread that runs guest code here: Workers
    // and the CLI's Node main thread. The browser page's own thread never
    // loads a DLL while another thread is initializing one.
    Atomics.wait(cell, 0, flags, Math.min(left, 50));
  }
}

/**
 * After loading DLLs, patch the EXE's IAT entries to point to loaded DLL code.
 * Reads import descriptors from the original EXE bytes (PE headers aren't in guest memory).
 * @param {object} exports - WASM instance exports
 * @param {ArrayBuffer} memory - WASM memory buffer
 * @param {Uint8Array} exeBytes - original EXE file bytes
 * @param {function} [log] - optional logging function
 */
function nameMatches(importName, expName, fileName) {
  const a = importName.toLowerCase();
  const b = expName.toLowerCase();
  if (a === b) return true;
  if (a.replace('.dll', 'u.dll') === b) return true;
  if (a === b.replace('u.dll', '.dll')) return true;
  // Mingw-style: file name is "SDL.dll" but internal export name is "libSDL.dll".
  // Match by the loaded filename too (case-insensitive).
  if (fileName && a === fileName.toLowerCase()) return true;
  return false;
}

// Physical row indices are reusable and are not indices into the caller's
// dependency/configuration list. Read the filename owned by the actual row.
// All callers hold DLL_LOAD_LOCK, including the path's heap allocation.
function dllRowFileName(exports, memory, index) {
  if (!exports.get_dll_path_table) return '';
  const ptr = new DataView(memory).getUint32(exports.get_dll_path_table() + index * 4, true);
  if (!ptr) return '';
  const wa = _memUtilsDll.guestToWasm(ptr, exports, memory, exports.get_image_base() >>> 0);
  return readStr(new Uint8Array(memory), wa).replace(/\\/g, '/').split('/').pop().toLowerCase();
}

function patchExeImports(exports, memory, exeBytes, dlls, log) {
  return withDllLock(exports, () => patchExeImportsLocked(exports, memory, exeBytes, dlls, log));
}
function patchExeImportsLocked(exports, memory, exeBytes, dlls, log) {
  const imageBase = exports.get_image_base();
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  const dv = new DataView(memory);

  // Read import RVA from original EXE PE header. A 16-bit NE task has no such
  // header, and the word this reads as an import RVA is segment data — walking
  // it runs off the end of memory. Its imports are NE fixups, resolved by the
  // WAT loader.
  const peOff = readU32(exeBytes, 0x3C);
  if (peOff + 4 > exeBytes.length || readU32(exeBytes, peOff) !== 0x00004550) return;
  const dir = importDirectory(exeBytes, peOff);
  if (!dir) return;
  const importRva = dir.rva;

  // Walk import descriptors from guest memory (sections ARE mapped), within
  // the directory's extent and ending where the WAT walk ends, at a zero
  // FirstThunk.
  for (let n = 0; n < dir.maxDescriptors; n++) {
    const descWa = g2w(imageBase + importRva + n * 20);
    const iltRva = dv.getUint32(descWa, true);
    const nameRva = dv.getUint32(descWa + 12, true);
    if (iltRva === 0 && nameRva === 0) break;
    if (dv.getUint32(descWa + 16, true) === 0) break;
    if (nameRva >= dir.imageSize) continue;

    const dllName = readStr(new Uint8Array(memory), g2w(imageBase + nameRva));

    // Check each loaded DLL for a match
    const dllCount = exports.get_dll_count();
    for (let di = 0; di < dllCount; di++) {
      const tblPtr = exports.get_dll_table() + di * 32;
      const dllLoadAddr = dv.getUint32(tblPtr, true);
      const expRva = dv.getUint32(tblPtr + 8, true);
      if (expRva === 0) continue;

      const expDirWa = g2w(dllLoadAddr + expRva);
      const expNameRva = dv.getUint32(expDirWa + 12, true);
      const expName = readStr(new Uint8Array(memory), g2w(dllLoadAddr + expNameRva));
      const fileName = dllRowFileName(exports, memory, di) || (dlls && dlls[di] && dlls[di].name);

      if (nameMatches(dllName, expName, fileName)) {
        if (log) log(`Patching EXE imports: ${dllName} -> DLL #${di} (${expName})`);
        // Pass import descriptor's own name so WASM name matching works
        if (exports.bind_dll_dependency && !exports.bind_dll_dependency(imageBase, di)) continue;
        exports.patch_caller_iat(imageBase, importRva, imageBase + nameRva, di);
        break;
      }
    }
  }
}

/**
 * Patch DLL-to-DLL imports (e.g. MFC42→MSVCRT).
 * For each loaded DLL, walk its import descriptors and resolve imports from
 * other loaded DLLs using the same patch_caller_iat WASM function.
 */
function patchDllImports(exports, memory, dlls, results, log) {
  return withDllLock(exports, () => patchDllImportsLocked(exports, memory, dlls, results, log));
}
function patchDllImportsLocked(exports, memory, dlls, results, log) {
  const imageBase = exports.get_image_base();
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  const dv = new DataView(memory);

  // An EXE can export, and a DLL shipped with it can import from it by name or
  // ordinal — Warcraft III's Game.dll takes 460 ordinals out of War3Demo.exe.
  // The EXE is not in DLL_TABLE, so those descriptors match no loaded DLL and
  // would be left pointing at API thunks for names that are not APIs.
  let exeExportRva = 0;
  let exeExportName = '';
  if (exports.patch_caller_iat_image && exports.get_exe_export_rva) {
    exeExportRva = exports.get_exe_export_rva() >>> 0;
    if (exeExportRva) {
      const expDirWa = g2w(imageBase + exeExportRva);
      const expNameRva = dv.getUint32(expDirWa + 12, true);
      exeExportName = expNameRva
        ? readStr(new Uint8Array(memory), g2w(imageBase + expNameRva))
        : '';
    }
  }

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const dllBytes = dlls[i].bytes;
    if (isExecutableImage(dllBytes)) continue;

    // Read import directory RVA from DLL's PE header
    const dir = importDirectory(dllBytes, readU32(dllBytes, 0x3C));
    if (!dir) continue;
    const importRva = dir.rva;

    // Walk this DLL's import descriptors (in guest memory, already loaded),
    // bounded as in patchExeImportsLocked.
    for (let n = 0; n < dir.maxDescriptors; n++) {
      const descWa = g2w(r.loadAddr + importRva + n * 20);
      const iltRva = dv.getUint32(descWa, true);
      const nameRva = dv.getUint32(descWa + 12, true);
      if (iltRva === 0 && nameRva === 0) break;
      if (dv.getUint32(descWa + 16, true) === 0) break;
      if (nameRva >= dir.imageSize) continue;

      const importedDllName = readStr(new Uint8Array(memory), g2w(r.loadAddr + nameRva));

      if (exeExportRva && nameMatches(importedDllName, exeExportName, exeExportName)) {
        const patched = exports.patch_caller_iat_image(
          r.loadAddr, importRva, r.loadAddr + nameRva, imageBase, exeExportRva) | 0;
        if (log) {
          log(`Patching DLL imports: ${dlls[i].name}→${importedDllName} -> EXE ` +
            `(${exeExportName || 'unnamed'}), ${patched} entries`);
        }
        continue;
      }

      // Find matching loaded DLL
      const dllCount = exports.get_dll_count();
      for (let di = 0; di < dllCount; di++) {
        const tblPtr = exports.get_dll_table() + di * 32;
        const dllLoadAddr = dv.getUint32(tblPtr, true);
        if (dllLoadAddr === r.loadAddr) continue; // skip self
        const expRva = dv.getUint32(tblPtr + 8, true);
        if (expRva === 0) continue;

        const expDirWa = g2w(dllLoadAddr + expRva);
        const expNameRva = dv.getUint32(expDirWa + 12, true);
        const expName = readStr(new Uint8Array(memory), g2w(dllLoadAddr + expNameRva));

        const targetFileName = dllRowFileName(exports, memory, di) || (dlls && dlls[di] && dlls[di].name);
        if (nameMatches(importedDllName, expName, targetFileName)) {
          if (log) log(`Patching DLL imports: ${dlls[i].name}→${importedDllName} -> DLL #${di} (${expName})`);
          if (exports.bind_dll_dependency && !exports.bind_dll_dependency(r.loadAddr, di)) continue;
          exports.patch_caller_iat(r.loadAddr, importRva, r.loadAddr + nameRva, di);
          break;
        }
      }
    }
  }
}

/**
 * Lowercase names of every mapped DLL, as its export directory spells them
 * (the same name patchDllImports matches an import descriptor against). A
 * module without an export directory cannot satisfy an import, so it has no
 * name here.
 */
function loadedModuleNames(exports, memory) {
  return withDllLock(exports, () => loadedModuleNamesLocked(exports, memory));
}
function loadedModuleNamesLocked(exports, memory) {
  const names = new Set();
  const life = dllLifecycle(exports, memory);
  if (!exports.get_dll_count || !exports.get_dll_table) return names;
  const imageBase = exports.get_image_base();
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  const dv = new DataView(memory);
  const count = exports.get_dll_count();
  for (let di = 0; di < count; di++) {
    if (life && life.get(di, DLL_LIFE.STATE) !== DLL_LIFE.LIVE) continue;
    const tblPtr = exports.get_dll_table() + di * 32;
    const loadAddr = dv.getUint32(tblPtr, true);
    const expRva = dv.getUint32(tblPtr + 8, true);
    if (!loadAddr) continue;
    const fileName = dllRowFileName(exports, memory, di);
    if (fileName) names.add(fileName);
    if (!expRva) continue;
    const expNameRva = dv.getUint32(g2w(loadAddr + expRva) + 12, true);
    if (expNameRva) names.add(readStr(new Uint8Array(memory), g2w(loadAddr + expNameRva)).toLowerCase());
  }
  // The EXE is a loaded module too, and patchDllImports already resolves a
  // DLL's imports from it by this same export name. Without it here the
  // LoadLibrary dependency walk mapped a SECOND copy of the EXE as a DLL and
  // ran its entry point as DllMain: Soldier of Fortune's defsnd.dll imports
  // 20 functions from SoF.exe, and the game crashed at boot.
  if (exports.get_exe_export_rva) {
    const exeExportRva = exports.get_exe_export_rva() >>> 0;
    if (exeExportRva) {
      const expNameRva = dv.getUint32(g2w(imageBase + exeExportRva) + 12, true);
      if (expNameRva) names.add(readStr(new Uint8Array(memory), g2w(imageBase + expNameRva)).toLowerCase());
    }
  }
  return names;
}

/**
 * Load all required DLLs for an EXE and patch imports.
 * @param {object} exports - WASM instance exports
 * @param {ArrayBuffer} memory - WASM memory buffer
 * @param {Uint8Array} exeBytes - original EXE bytes
 * @param {Array<{name: string, bytes: Uint8Array}>} dlls - DLL files to load (in order)
 * @param {function} [log] - optional logging function
 * @returns {Array<{name: string, loadAddr: number, dllMain: number, origBase: number}>}
 */
function* loadDllsSteps(exports, memory, exeBytes, dlls, log, options = {}) {
  const results = [];
  const life = dllLifecycle(exports, memory);
  try {
  for (const dll of dlls) {
    const modulePath = dll.path || `C:\\${dll.name}`;
    const mapped = loadDll(exports, memory, dll.bytes, modulePath, { reference: 'temporary' });
    const { loadAddr, dllMain } = mapped;
    if (life) withDllLock(exports, () => {
      mapped.priorExeRoot = life.get(mapped.index, DLL_LIFE.EXE_ROOT);
      life.set(mapped.index, DLL_LIFE.EXE_ROOT, 1);
    });
    const thunks = exports.get_num_thunks();
    const peOff = readU32(dll.bytes, 0x3C);
    const origBase = readU32(dll.bytes, peOff + 52);
    if (log) log(`DLL: ${dll.name} at 0x${loadAddr.toString(16)}, DllMain=0x${(dllMain>>>0).toString(16)}, thunks=${thunks}, origBase=0x${origBase.toString(16)}`);
    results.push({ ...mapped, name: dll.name, loadAddr, dllMain, origBase });
  }
  patchExeImports(exports, memory, exeBytes, dlls, log);

  // Patch DLL-to-DLL imports (e.g. MFC42→MSVCRT)
  patchDllImports(exports, memory, dlls, results, log);

  if (log) log(`After patching: ${exports.get_num_thunks()} thunks`);

  // Register per-module resources before DllMain / exported initializers run.
  // Win32 LoadBitmap(hInstance, id) can resolve resources from an already
  // mapped module; CARDS!cdtInit depends on this to discover 71x96 cards.
  if (options && typeof options.registerDllResources === 'function') {
    yield { kind: 'resources', callback: options.registerDllResources, args: [dlls, results] };
  }

  // These DLLs came from the EXE's import graph, so Windows treats them as
  // static startup loads.  For DLL_PROCESS_ATTACH that distinction is carried
  // in lpReserved: non-NULL here, NULL for a later LoadLibrary call.  Some old
  // DLLs (notably StarCraft's Storm.dll) select different initialization paths
  // from this value.
  // Must happen after import patching so DLLs can call system APIs.
  // PROCESS_ATTACH follows the loader dependency graph, not the manifest's
  // fetch/mapping order. Running a dependent first is observable: Diablo II's
  // D2CMP calls Storm during its entry point, and an uninitialized Storm heap
  // raises the game's SMemReAlloc critical-error dialog. Mapping every image
  // first is fine; initialize each dependency before the DLL that imports it.
  // Capture data before any initializer can mutate its primary-thread copy.
  // Only this startup-import transaction qualifies a recipe for fresh threads.
  for (const r of results) {
    if (exports.seal_startup_dll_tls && !exports.seal_startup_dll_tls(r.index, r.generation))
      throw new Error(`Unsupported startup DLL static TLS: ${r.name}`);
  }
  const tlsCallbacks = results.map(r => startupDllTlsCallbacks(exports, r.index, r.generation));
  // This bounded path deliberately establishes no cross-module TLS order.
  if (tlsCallbacks.some(list => list.length) &&
      (results.length !== 1 || exports.get_exe_tls_recipe?.()))
    throw new Error('Startup DLL TLS callbacks require one DLL and no main EXE TLS');
  for (const r of orderDllInitializers(dlls, results)) {
    for (const [ordinal, target] of tlsCallbacks[results.indexOf(r)].entries()) {
      const outcome = yield { kind: 'initialize', args: [exports, r.loadAddr, target, log, {
        tlsCallback: true, reason: 1, lpReserved: 0, requireCompletion: true,
        tlsIdentity: { index: r.index, generation: r.generation, ordinal },
        advanceGuestTime: options.advanceGuestTime,
        onLoadLibraryYield: options.onLoadLibraryYield,
        onBlockingYield: options.onBlockingYield,
      }] };
      if (!outcome.completed || outcome.exited) finishDllInitialization(exports, memory, r, outcome);
    }
    if (r.dllMain) {
      const outcome = yield { kind: 'initialize', args: [exports, r.loadAddr, r.dllMain, log, {
        lpReserved: 1,
        advanceGuestTime: options.advanceGuestTime,
        onLoadLibraryYield: options.onLoadLibraryYield,
        onBlockingYield: options.onBlockingYield,
      }] };
      finishDllInitialization(exports, memory, r, outcome);
    } else finishDllInitialization(exports, memory, r, null);
    releaseTemporaryDllReference(exports, memory, r);
  }

  // Win9x card games normally call CARDS!cdtInit before the first draw.
  // Some Entertainment Pack binaries start painting through cdtDrawExt before
  // that import is reached under our cooperative startup path, leaving the
  // DLL's internal card width/height globals at zero. Prime CARDS.dll once so
  // its own exported draw functions have valid geometry.
  const cards = results.find(r => r.name.toLowerCase() === 'cards.dll');
  if (cards && exports.guest_alloc) {
    yield* initCardsDllSteps(exports, memory, cards.loadAddr, log, options);
  }

  // Seal thunks AFTER DllMain (DllMain may create new thunks via LoadLibrary)
  if (exports.seal_thunks) exports.seal_thunks();

  // Patch msvcrt globals that DllMain may not set (e.g. _wcmdln for GUI apps)
  const msvcrt = results.find(r => r.name.toLowerCase() === 'msvcrt.dll');
  if (msvcrt && exports.guest_alloc) {
    yield* initMsvcrtGlobalsSteps(exports, memory, msvcrt.loadAddr, log, options);
  }

  return results;
  } catch (error) {
    try {
      if (life) {
        withDllLock(exports, () => {
          for (const result of results) {
            if (life.current(result)) life.set(result.index, DLL_LIFE.EXE_ROOT, result.priorExeRoot || 0);
          }
        });
        rollbackDllLoads(exports, memory, results);
        if ((exports.get_yield_reason() >>> 0) !== 2) yield { kind: 'rollback', args: [{
          exports, memoryBuffer: memory, log,
          advanceGuestTime: options.advanceGuestTime, onLoadLibraryYield: options.onLoadLibraryYield,
          onBlockingYield: options.onBlockingYield,
        }] };
      }
    } catch (rollbackError) {
      // A failed initializer can also fail during PROCESS_DETACH. Keep the
      // initiating error visible: reporting only rollback loses the reason
      // startup failed (and makes a secondary detach look like the cause).
      throw new AggregateError([error, rollbackError],
        `${error.message}; DLL startup rollback also failed: ${rollbackError.message}`,
        { cause: error });
    }
    throw error;
  }
}

/**
 * Call a DLL's DllMain via the x86 emulator.
 * Pushes stdcall args and runs until RET pops the sentinel return address (0).
 * A numeric options argument retains the old maxBlocks calling convention.
 */
function dllMainToken(exports, loadAddr) {
  const life = dllLifecycle(exports, exports.memory.buffer);
  return life ? withDllLock(exports, () => {
    const index = exports.get_dll_index(loadAddr);
    return { index, generation: index < 0 ? 0 : life.get(index, DLL_LIFE.GENERATION) };
  }) : null;
}

function finishDllMain(exports, token, loadAddr, options, outcome) {
  const reason = typeof options === 'number'
    ? 1 : (options.reason == null ? 1 : options.reason);
  // A stopped interpreter is not proof that the callback returned. In
  // particular a thread exit uses EIP=0 too, and must not publish attach.
  if (!options?.tlsCallback && reason === 1 && token && !outcome.exited) {
    exports.complete_dll_initialize(token.index, token.generation,
      outcome.completed ? (outcome.returnValue !== 0 ? 1 : 2) : 0);
  } else if (!options?.tlsCallback && reason === 1 && outcome.completed && outcome.returnValue !== 0 &&
      typeof exports.mark_dll_initialized === 'function') {
    exports.mark_dll_initialized(loadAddr >>> 0);
  }
  if (options && options.requireCompletion && !outcome.completed && !outcome.exited) {
    const error = new Error(`DllMain did not complete: module=0x${(loadAddr >>> 0).toString(16)} reason=${reason}`);
    error.outcome = outcome;
    if (outcome.fault) error.cause = outcome.fault;
    throw error;
  }
  return outcome;
}

// Cooperative callbacks share the ordinary native generation-completion path.
// The enclosing transaction owns the callback gate; this object owns only the
// guest continuation. Cancelling abandons it without restoring a dead caller.
function beginScopedDllMain(exports, row, options = {}) {
  const token = dllMainToken(exports, row.loadAddr);
  let cancelled = false, outcome = null;
  const config = { ...options, cooperative: true, strictReturn: true,
    maxBlocks: 1000000, cancelled: () => cancelled };
  const steps = dllMainSteps(exports, row.loadAddr, row.dllMain, options.log, config);
  return {
    advance(quantum = 1000000) {
      if (cancelled) throw new Error('Scoped DLL callback was cancelled');
      if (outcome) return { done: true, value: outcome };
      config.maxBlocks = quantum;
      const step = steps.next();
      if (!step.done) {
        if (exports.get_last_run_halt?.() === 3 && exports.get_sleep_yielded?.()) {
          const milliseconds = exports.get_sleep_timeout?.() >>> 0;
          if (milliseconds) options.advanceGuestTime?.(milliseconds);
        }
        return step;
      }
      outcome = finishDllMain(exports, token, row.loadAddr, config, step.value);
      return { done: true, value: outcome };
    },
    cancel() { if (!cancelled && !outcome) { cancelled = true; steps.return(); } },
  };
}

// Capture the destructive native intent once, before any name lookup. The
// caller keeps this iterator across detach callbacks and scheduler turns.
function beginScopedDllUnload(opts) {
  const operation = takeDllUnload(opts.exports);
  if (!operation) return null;
  return (function* () {
    const valid = yield* dllUnloadSteps(opts, [3, 4].includes(operation.kind) ? null : operation.module, operation.kind === 4);
    return finishDllUnload(opts, operation, valid);
  })();
}

function beginScopedDllDrain(opts) { return dllUnloadSteps(opts, null); }

function callDllMainOwned(exports, loadAddr, dllMain, log, options = {}) {
  const token = dllMainToken(exports, loadAddr);
  const steps = dllMainSteps(exports, loadAddr, dllMain, log, options);
  let step = steps.next();
  while (!step.done) {
    try {
      const serviced = step.value.kind !== 'blockingWait' && options.onLoadLibraryYield ? options.onLoadLibraryYield(exports) : false;
      if (serviced && typeof serviced.then === 'function') {
        throw new Error('Asynchronous DLL lookup requires callDllMainAsync');
      }
      step = steps.next(!!serviced);
    } catch (error) { step = steps.throw(error); }
  }
  return finishDllMain(exports, token, loadAddr, options, step.value);
}

// An owning Worker can await a nested host lookup without abandoning its
// callback stack. Each invocation owns its generator and saved continuation;
// a nested FreeLibrary/LoadLibrary cannot overwrite an outer operation.
async function callDllMainAsyncOwned(exports, loadAddr, dllMain, log, options = {}) {
  const token = dllMainToken(exports, loadAddr);
  const owner = dllCallbackOwners.get(exports);
  if (owner?.onBlockingYield && !options.onBlockingYield)
    options = { ...(typeof options === 'number' ? { maxBlocks: options } : options),
      onBlockingYield: owner.onBlockingYield };
  const steps = dllMainSteps(exports, loadAddr, dllMain, log, options);
  if (owner) { owner.generators.add(steps); owner.entered++; }
  const cancelledOutcome = () => ({ completed: false, exited: false, returnValue: 0,
    fault: owner.cancellation, cancelled: true,
    eip: exports.get_eip() >>> 0, esp: exports.get_esp() >>> 0 });
  try {
    if (owner?.cancelled)
      return finishDllMain(exports, token, loadAddr, options, cancelledOutcome());
    let step = steps.next();
    while (!step.done) {
      try {
        owner?.check();
        const service = step.value.kind === 'blockingWait'
          ? options.onBlockingYield || owner?.onBlockingYield : options.onLoadLibraryYield;
        const serviced = service ? await service(exports) : false;
        owner?.check();
        step = steps.next(!!serviced);
      } catch (error) {
        // Join nested service calls before closing this generator. Returning a
        // failed outcome lets their mapping iterator quarantine the active image
        // and roll back unstarted dependencies. Never restore/run a dead frame.
        if (owner?.cancelled)
          return finishDllMain(exports, token, loadAddr, options, cancelledOutcome());
        step = steps.throw(error);
      }
    }
    return finishDllMain(exports, token, loadAddr, options, step.value);
  } finally {
    try {
      steps.return();
      if (owner) { owner.generators.delete(steps); owner.unwound++; }
    } catch (error) { if (owner) owner.fault = error; throw error; }
  }
}

function* dllMainSteps(exports, loadAddr, dllMain, log, options = {}) {
  const maxBlocks = typeof options === 'number'
    ? options : (options.maxBlocks == null ? 2000000 : options.maxBlocks);
  const lpReserved = typeof options === 'number'
    ? 0 : (options.lpReserved == null ? 0 : options.lpReserved);
  const reason = typeof options === 'number'
    ? 1 : (options.reason == null ? 1 : options.reason);
  const advanceGuestTime = typeof options === 'number'
    ? null : (typeof options.advanceGuestTime === 'function' ? options.advanceGuestTime : null);
  const memory = exports.memory;
  const dv = new DataView(memory.buffer);
  const imageBase = exports.get_image_base();
  // Worker stacks can live in sparse VirtualAlloc regions far above the PE
  // image. The historical image-base formula only covers the contiguous main
  // mapping and turns such an ESP into a DataView offset beyond linear memory.
  // The shared helper uses the interpreter's mapper when available and its
  // packed-page JS twin for small loader mocks and older external embedders.
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);

  // A cooperative driver can be rebuilt at a parked yield. The live CPU is
  // restored by the instance snapshot; this record is its untouched parent.
  const frame = options.continuation || { phase: 'new' };
  const resuming = frame.phase === 'parked';
  if (!resuming && frame.phase !== 'new') throw new Error('DLL callback frame phase invalid');
  const tls = options.tlsIdentity;
  if (tls && (!Number.isInteger(tls.index) || tls.index < 0 ||
      !Number.isInteger(tls.generation) || tls.generation <= 0 ||
      !Number.isInteger(tls.ordinal) || tls.ordinal < 0 || tls.ordinal >= 1024 ||
      startupDllTlsCallbacks(exports, tls.index, tls.generation)[tls.ordinal] !== (dllMain >>> 0)))
    throw new Error('DLL TLS diagnostic callback identity invalid');
  if (resuming && (frame.callbackKind !== (tls ? 'dll-tls' : 'dll-main') ||
      JSON.stringify(frame.tlsIdentity) !== JSON.stringify(tls || null)))
    throw new Error('DLL notification snapshot callback kind/ordinal invalid');
  if (!resuming) {
    Object.assign(frame, { loadAddr, dllMain, reason, lpReserved,
      callbackKind: tls ? 'dll-tls' : 'dll-main', tlsIdentity: tls ? { ...tls } : null });
    frame.savedEip = exports.get_eip();
    frame.savedEsp = exports.get_esp();
    frame.fsBase = exports.get_fs_base();
    frame.savedSeh = frame.fsBase ? dv.getUint32(g2w(frame.fsBase), true) : 0;
    frame.savedRegs = ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi']
      .filter(name => exports[`get_${name}`] && exports[`set_${name}`])
      .map(name => [name, exports[`get_${name}`]()]);
    frame.savedYield = exports.get_yield_reason ? exports.get_yield_reason() : 0;
    frame.savedYieldFlag = exports.get_yield_flag ? exports.get_yield_flag() : 0;
    frame.savedControl = ['handler_set_eip', 'steps']
      .filter(name => exports[`get_${name}`] && exports[`set_${name}`])
      .map(name => [name, exports[`get_${name}`]()]);

    // Profile-2 continuous observation uses a native-owned continuation. Its
    // token binds the parent CPU state and DLL generation; only an actual
    // native RET to the sentinel can complete it. Other profiles/embedders keep
    // their existing execution path and its conservative coverage behavior.
    frame.coverageToken = exports.pending_context_profile?.() === 2 &&
      exports.pending_context_callback_version?.() === 1 &&
      exports.pending_context_loader_begin
        ? tls
          ? (exports.pending_context_loader_tls_begin?.(exports.pending_context_epoch(), loadAddr, dllMain,
              reason, lpReserved, tls.generation, tls.ordinal) ??
            exports.pending_context_loader_begin(exports.pending_context_epoch(), loadAddr, dllMain, reason, lpReserved))
          : exports.pending_context_loader_begin(exports.pending_context_epoch(), loadAddr, dllMain, reason, lpReserved)
        : 0n;
    frame.nativeEpoch = frame.coverageToken ? exports.pending_context_epoch() >>> 0 : 0;

    frame.ftBoundary = exports.win16_ft_checkpoint?.() ?? 0n;
  }
  const { savedEip, savedEsp, fsBase, savedSeh, savedRegs, savedYield,
    savedYieldFlag, savedControl, coverageToken, ftBoundary } = frame;
  if (resuming && exports.pending_context_profile?.() === 2 &&
      (!coverageToken || !Number.isInteger(frame.nativeEpoch) || !exports.pending_context_loader_validate ||
        exports.pending_context_loader_validate(frame.nativeEpoch, coverageToken, loadAddr, dllMain,
          tls ? tls.generation : 0, tls ? tls.ordinal : -1, savedEip, savedEsp, reason, lpReserved) !== 1))
    throw new Error('DLL notification snapshot native context invalid');
  let fault = null;
  let ftCleaned=false;
  const cleanFt=retire=>{
    if(!exports.win16_ft_unwind)return;
    if(retire) {
      const bridge=typeof require==='function'?require('./ne-guest-bridge'):globalThis.NeGuestBridge;
      bridge.retireNativeFtConnections({exports,memoryBuffer:memory.buffer},loadAddr,ftBoundary);
    } else if(!exports.win16_ft_unwind(ftBoundary))throw new Error('DllMain native FT unwind rejected');
  };
  try {
  if (!resuming) {
    let esp = savedEsp;
    // Push args in reverse order: lpReserved, fdwReason, hModule, ret=0.
    if (!coverageToken) {
      esp -= 4; dv.setUint32(g2w(esp), lpReserved, true);  // static != 0, dynamic = 0
      esp -= 4; dv.setUint32(g2w(esp), reason, true);
      esp -= 4; dv.setUint32(g2w(esp), loadAddr, true);    // hModule
      esp -= 4; dv.setUint32(g2w(esp), 0, true);           // return address = 0 (sentinel)
      exports.set_esp(esp);
      exports.set_eip(dllMain);
    }
    if (options.strictReturn && exports.set_eax) exports.set_eax(0);
    if (exports.clear_yield) exports.clear_yield();

    if (log) log(`Calling DllMain at 0x${dllMain.toString(16)}...`);
  }
  // Run up to 2M blocks per slice — DllMain should complete well within this.
  // A DLL initializer is allowed to call Sleep. The normal process scheduler
  // resumes that cooperative yield later, but callDllMain is deliberately
  // synchronous: restoring the caller's EIP/ESP while the initializer is only
  // half-finished abandons its stack frame and leaves the DLL corrupted. Treat
  // Sleep as a scheduling point here and immediately continue the initializer.
  // The host advances its guest clock by the requested interval first: old
  // DirectX DLLs calibrate RDTSC against GetTickCount around Sleep, and seeing
  // zero elapsed milliseconds sends their arithmetic through corrupt state.
  // The bounded count still catches a DLL that tries to sleep forever.
  try {
    let sleepYields = 0;
    let resumes = 0;
    let slice = 0;
    for (;;) {
      frame.phase = 'running';
      let start = null;
      if (options.traceSlice) {
        start = {};
        for (const name of ['eip', 'esp', 'eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi'])
          start[name] = exports['get_' + name]?.() >>> 0;
      }
      exports.run(options.cooperative ? options.maxBlocks : maxBlocks);
      if (options.traceSlice) {
        const record = { kind: 'slice', module: loadAddr >>> 0, entry: dllMain >>> 0,
          slice: ++slice, start, halt: exports.get_last_run_halt?.() ?? null,
          yieldReason: exports.get_yield_reason?.() ?? null,
          blocksNow: exports.get_blocks_now?.() ?? null,
          guestServiceRunEndMs: exports.get_service_run_end_ms?.() ?? null };
        for (const name of ['eip', 'esp', 'eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi'])
          record[name] = exports['get_' + name]?.() >>> 0;
        options.traceSlice(record);
      }
      if (options.cooperative) {
        if (options.didRun) options.didRun();
        if (options.cancelled()) return { completed: false };
        if ((exports.get_eip() >>> 0) <= 2 ||
            (exports.get_yield_reason && exports.get_yield_reason() === 2)) break;
        const halt = exports.get_last_run_halt ? exports.get_last_run_halt() : 3;
        if (![1, 3, 4, 5].includes(halt)) break;
        frame.phase = 'parked';
        yield { kind: 'schedule' };
        continue;
      }
      if (exports.get_yield_reason && [3, 5, 18].includes(exports.get_yield_reason() >>> 0)) {
        if (yield { kind: (exports.get_yield_reason() >>> 0) === 3 ? 'comDll' : 'loadLibrary' }) {
          if ((exports.get_yield_reason() >>> 0) === 2) break;
          continue;
        }
        break;
      }
      if ((exports.get_eip() >>> 0) <= 2 &&
          (!exports.get_yield_reason || (exports.get_yield_reason() >>> 0) !== 5)) break;
      const halt = exports.get_last_run_halt
        ? (exports.get_last_run_halt() | 0) : 3;
      const slept = halt === 3 && exports.get_sleep_yielded &&
        !!exports.get_sleep_yielded();
      if (slept) {
        sleepYields++;
        if (sleepYields > 64) {
          if (log) log('WARNING: DllMain exceeded 64 cooperative Sleep yields');
          break;
        }
        const sleepMs = exports.get_sleep_timeout ? exports.get_sleep_timeout() >>> 0 : 0;
        if (advanceGuestTime && sleepMs) advanceGuestTime(sleepMs);
        if (log) log(`DllMain resumed after cooperative Sleep (${sleepYields})`);
        continue;
      }
      // Not a Sleep. Halt 1 (block budget spent) and halt 3 (the host asked for
      // control -- a yield flag, or slot 0 consuming an input wake) are both
      // SCHEDULING signals, and neither means the initializer is finished. This
      // used to break out of the loop for them, which does precisely what the
      // comment above forbids: it restores the caller's EIP and ESP while
      // DllMain is mid-frame, so the DLL keeps whatever globals it had managed
      // to write and none of the ones it had not.
      //
      // That is how d3dxof.dll came to fail: its initializer was abandoned at
      // the SetEvent in its one-time-init, so the heap handle it stores next
      // stayed zero, DirectXFileCreate's HeapAlloc(hHeap=0) returned NULL, and
      // every D3DRM app reported D3DRMERR_BADFILE -- "Failed to load
      // sphere3.x", which reads as a missing or corrupt asset and is neither.
      // A half-initialized DLL fails far from here and never mentions DllMain.
      //
      // Halt 2 is EIP zero, already handled above. Halt 4 is a genuine blocking
      // wait and halt 5 a debug facility. A blind retry would spin; an
      // asynchronous owner resolver may instead retain the blocking frame.
      // An owning Worker can await a contended section without restoring this
      // callback's live stack. The synchronous runner still rejects the wait.
      if (halt === 4 && options.onBlockingYield) {
        if (yield { kind: 'blockingWait' }) continue;
      }
      if (halt !== 1 && halt !== 3) break;
      // A LoadLibraryA inside the initializer parks the guest at its thunk and
      // yields for the host to map the DLL. Resuming without servicing it
      // returns a garbage HMODULE to the DllMain that asked.
      resumes++;
      // A DLL initializer that cannot finish in 64 full slices of maxBlocks is
      // not merely unlucky with the scheduler, so the bound still catches a
      // runaway rather than hanging the loader.
      if (resumes > 64) {
        if (log) log(`WARNING: DllMain exceeded 64 resumes (last halt=${halt})`);
        break;
      }
    }
  } catch (e) {
    const crashEip = exports.get_eip();
    const crashEsp = exports.get_esp();
    const crashEax = exports.get_eax() >>> 0;
    // Check if DllMain actually succeeded — return to sentinel addr 0 causes
    // a trap when the decoder tries to execute at address 0/1. EAX=1 means
    // DLL_PROCESS_ATTACH returned TRUE.
    // The sentinel counts as a return only if RET consumed the complete
    // stdcall frame. A NULL jump, or ExitThread, can also leave EIP zero.
    if (options.strictReturn || !(crashEip === 0 && crashEsp === savedEsp)) {
      fault = e;
      if (log) log(`DllMain trapped: ${e.message}`);
      if (log) log(`  crash EIP=0x${crashEip.toString(16)} ESP=0x${crashEsp.toString(16)} EAX=0x${crashEax.toString(16)}`);
    }
  }

  const finalEip = exports.get_eip();
  const finalEsp = exports.get_esp();
  const halt = exports.get_last_run_halt ? exports.get_last_run_halt() | 0 : null;
  const yieldReason = exports.get_yield_reason ? exports.get_yield_reason() >>> 0 : null;
  const returnValue = exports.get_eax() >>> 0;
  const exited = !!(exports.get_yield_reason && exports.get_yield_reason() === 2);
  const completed = !fault && !exited && finalEip === 0 && finalEsp === savedEsp &&
    (!options.strictReturn || (exports.get_last_run_halt?.() === 2 && !exports.get_yield_reason?.()));
  if (finalEip !== 0) {
    const yieldReason = exports.get_yield_reason ? (exports.get_yield_reason() >>> 0) : 0;
    // The halt code is the fact that says whether this is recoverable, so it
    // is printed with the rest: 1 budget exhausted, 2 EIP zero, 3 $yield_flag,
    // 4 blocking wait, 5 a debug facility (src/01-header.wat:1864). Without it
    // "did not return cleanly" names a symptom and no cause, and the two that
    // matter here look identical from outside -- a DLL that wanted one more
    // slice, and one that is genuinely stuck.
    const halt = exports.get_last_run_halt ? (exports.get_last_run_halt() | 0) : -1;
    if (log) log(`WARNING: DllMain did not return cleanly, EIP=0x${finalEip.toString(16)}`
      + ` yield=${yieldReason} halt=${halt}`);
  } else {
    if (log) log(`DllMain returned, EAX=0x${(exports.get_eax()>>>0).toString(16)}`);
  }

  cleanFt(reason===0||!completed||returnValue===0);
  ftCleaned=true;
  frame.phase = 'returned';
  frame.outcome = { completed, exited, returnValue, eip: finalEip >>> 0, esp: finalEsp >>> 0, halt, yieldReason };
  // Restore ESP (DllMain is stdcall, it cleaned up the 12 bytes of args,
  // and RET popped the return address, so ESP should be back to savedEsp)
  // But just in case, restore it
  if (!exited && (!options.cooperative || completed)) {
    if (coverageToken) {
      if (exports.pending_context_loader_finish(coverageToken, completed ? 1 : 0) !== 1)
        throw new Error('DLL native coverage continuation lost');
    } else {
      exports.set_esp(savedEsp);
      exports.set_eip(savedEip);
    }
    for (const [name, value] of savedRegs) exports[`set_${name}`](value);
    for (const [name, value] of savedControl) exports[`set_${name}`](value);
    if (exports.set_yield_state) exports.set_yield_state(savedYield, savedYieldFlag);
    if (fsBase) dv.setUint32(g2w(fsBase), savedSeh, true);
  }
  return { completed, exited, returnValue, fault,
    eip: finalEip >>> 0, esp: finalEsp >>> 0, halt, yieldReason };  } finally {
    // Generator cancellation/Worker retirement must release native FT owners
    // before a surrounding loader abandons or restores its PE continuation.
    if(!ftCleaned)cleanFt(true);
  }

}

function orderDllInitializers(dlls, results) {
  const key = name => String(name || '').replace(/^.*[\\/]/, '').toLowerCase();
  const byName = new Map();
  for (let i = 0; i < results.length; i++) {
    byName.set(key((dlls[i] && dlls[i].name) || results[i].name), i);
  }
  const ordered = [];
  const active = new Set();
  const done = new Set();
  const visit = i => {
    if (done.has(i)) return;
    // A malformed/cyclic import graph is still mapped successfully. Preserve
    // manifest order at the cycle edge instead of recursing forever.
    if (active.has(i)) return;
    active.add(i);
    const bytes = dlls[i] && dlls[i].bytes;
    for (const imported of bytes ? detectRequiredDlls(bytes) : []) {
      const dependency = byName.get(key(imported));
      if (dependency !== undefined && dependency !== i) visit(dependency);
    }
    active.delete(i);
    done.add(i);
    ordered.push(results[i]);
  };
  for (let i = 0; i < results.length; i++) visit(i);
  return ordered;
}

function findDllExport(exports, memory, dllBase, exportName) {
  const imageBase = exports.get_image_base();
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  const dv = new DataView(memory);
  const mem = new Uint8Array(memory);

  const dllCount = exports.get_dll_count();
  let expRva = 0;
  for (let di = 0; di < dllCount; di++) {
    const tblPtr = exports.get_dll_table() + di * 32;
    if (dv.getUint32(tblPtr, true) === dllBase) {
      expRva = dv.getUint32(tblPtr + 8, true);
      break;
    }
  }
  if (!expRva) return 0;

  const expDirWa = g2w(dllBase + expRva);
  const numNames = dv.getUint32(expDirWa + 24, true);
  const namesRva = dv.getUint32(expDirWa + 32, true);
  const ordinalsRva = dv.getUint32(expDirWa + 36, true);
  const funcsRva = dv.getUint32(expDirWa + 28, true);

  for (let i = 0; i < numNames; i++) {
    const nameRva = dv.getUint32(g2w(dllBase + namesRva + i * 4), true);
    const name = readStr(mem, g2w(dllBase + nameRva), 64);
    if (name !== exportName) continue;
    const ord = dv.getUint16(g2w(dllBase + ordinalsRva + i * 2), true);
    const funcRva = dv.getUint32(g2w(dllBase + funcsRva + ord * 4), true);
    return dllBase + funcRva;
  }
  return 0;
}

function* dllExportSteps(exports, memory, addr, args, log, name, maxBlocks = 2000000, calleePops = true) {
  const dv = new DataView(exports.memory.buffer);
  const imageBase = exports.get_image_base();
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  const savedEip = exports.get_eip();
  const savedEsp = exports.get_esp();
  const savedYield = exports.get_yield_reason ? exports.get_yield_reason() : 0;
  const savedYieldFlag = exports.get_yield_flag ? exports.get_yield_flag() : 0;
  const savedRegs = ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi']
    .filter(key => exports[`get_${key}`] && exports[`set_${key}`])
    .map(key => [key, exports[`get_${key}`]()]);
  const savedControl = ['handler_set_eip', 'steps']
    .filter(key => exports[`get_${key}`] && exports[`set_${key}`])
    .map(key => [key, exports[`get_${key}`]()]);
  const expectedEsp = (savedEsp - (calleePops ? 0 : args.length * 4)) >>> 0;
  const fsBase = exports.get_fs_base();
  const savedSeh = fsBase ? dv.getUint32(g2w(fsBase), true) : 0;

  let esp = savedEsp;
  for (let i = args.length - 1; i >= 0; i--) {
    esp -= 4;
    dv.setUint32(g2w(esp), args[i] >>> 0, true);
  }
  esp -= 4;
  dv.setUint32(g2w(esp), 0, true);
  exports.set_esp(esp);
  exports.set_eip(addr);
  // Isolate this initializer from the caller's parked loader operation.
  if (exports.clear_yield) exports.clear_yield();
  if (exports.set_yield_state) exports.set_yield_state(0, 0);
  if (log) log(`Calling ${name} at 0x${addr.toString(16)}...`);

  try {
    for (let resumes = 0; ; resumes++) {
      exports.run(maxBlocks);
      if ((exports.get_eip() >>> 0) === 0) {
        if ((exports.get_esp() >>> 0) !== expectedEsp || exports.get_yield_reason?.() === 2)
          throw new Error(`${name} did not return through its complete call frame`);
        return exports.get_eax() >>> 0;
      }
      const halt = exports.get_last_run_halt ? exports.get_last_run_halt() : 0;
      const reason = exports.get_yield_reason ? exports.get_yield_reason() : 0;
      // Resource readers release their DLL pin at the API boundary. That can
      // request a loader retirement pass even during an exported initializer.
      if (resumes < 64 && [3, 5, 18].includes(reason) &&
          (yield { kind: 'loadLibrary', reason })) continue;
      if (resumes < 64 && halt === 4 && (yield { kind: 'blockingWait', reason })) continue;
      if (resumes < 64 && (halt === 1 || halt === 3) && reason === 0) continue;
      throw new Error(`${name} did not return: halt=${halt} yield=${reason}`);
    }
  } catch (e) {
    const crashEip = exports.get_eip();
    if (crashEip > 2 && log) {
      log(`${name} trapped: ${e.message}`);
      log(`  crash EIP=0x${crashEip.toString(16)} ESP=0x${exports.get_esp().toString(16)} EAX=0x${(exports.get_eax()>>>0).toString(16)}`);
    }
    throw e;
  } finally {
    // An exiting guest is terminal; restoring the caller would resurrect it.
    if (exports.get_yield_reason?.() !== 2) {
      exports.set_esp(savedEsp);
      exports.set_eip(savedEip);
      for (const [key, value] of savedRegs) exports[`set_${key}`](value);
      for (const [key, value] of savedControl) exports[`set_${key}`](value);
      if (exports.set_yield_state) exports.set_yield_state(savedYield, savedYieldFlag);
      if (fsBase) dv.setUint32(g2w(fsBase), savedSeh, true);
    }
  }
}

function serviceDllExportStep(step, exports, memory, log, options, asyncMode) {
  if (step.kind === 'blockingWait')
    return options.onBlockingYield ? options.onBlockingYield(exports) : false;
  if (options.onLoadLibraryYield) return options.onLoadLibraryYield(exports);
  return step.reason === 5
    ? (asyncMode ? serviceDllUnloadAsync : serviceDllUnload)({ exports, memoryBuffer: memory, log }) : false;
}

function callDllExport(exports, memory, addr, args, log, name, maxBlocks = 2000000, calleePops = true, options = {}) {
  const gate = requireDllCallbackGate(exports);
  const steps = dllExportSteps(exports, memory, addr, args, log, name, maxBlocks, calleePops);
  try {
    let step = steps.next();
    while (!step.done) {
      let serviced;
      try {
        serviced = serviceDllExportStep(step.value, exports, memory, log, options, false);
        if (serviced && typeof serviced.then === 'function') {
          Promise.resolve(serviced).catch(() => {});
          throw new Error('async exported initializer service requires awaited startup');
        }
      } catch (error) { step = steps.throw(error); continue; }
      step = steps.next(!!serviced);
    }
    return step.value;
  } finally { try { steps.return(); } finally { gate.release(); } }
}

async function callDllExportAsync(exports, memory, addr, args, log, name, maxBlocks = 2000000, calleePops = true, options = {}) {
  const owner = dllCallbackOwners.get(exports);
  if (owner?.onBlockingYield && !options.onBlockingYield)
    options = { ...options, onBlockingYield: owner.onBlockingYield };
  const gate = await acquireDllCallbackGate(exports, options.onGateWait);
  const steps = dllExportSteps(exports, memory, addr, args, log, name, maxBlocks, calleePops);
  if (owner) { owner.generators.add(steps); owner.entered++; }
  try {
    owner?.check();
    let step = steps.next();
    while (!step.done) {
      let serviced;
      try {
        owner?.check();
        serviced = await serviceDllExportStep(step.value, exports, memory, log, options, true);
        owner?.check();
      } catch (error) { step = steps.throw(error); continue; }
      step = steps.next(!!serviced);
    }
    return step.value;
  } finally {
    try { steps.return(); }
    catch (error) { if (owner) owner.fault = error; throw error; }
    finally {
      if (owner) { owner.generators.delete(steps); owner.unwound++; }
      gate.release();
    }
  }
}

function isLikelyCodeAddress(exports, memory, addr) {
  addr >>>= 0;
  if (!addr) return false;

  try {
    const codeStart = exports.get_code_start ? (exports.get_code_start() >>> 0) : 0;
    const codeEnd = exports.get_code_end ? (exports.get_code_end() >>> 0) : 0;
    if (codeStart && codeEnd && addr >= codeStart && addr < codeEnd) return true;
  } catch (_) {}

  try {
    const thunkBase = exports.get_thunk_base ? (exports.get_thunk_base() >>> 0) : 0;
    const thunkEnd = exports.get_thunk_end ? (exports.get_thunk_end() >>> 0) : 0;
    if (thunkBase && thunkEnd && addr >= thunkBase && addr < thunkEnd) return true;
  } catch (_) {}

  try {
    const dv = new DataView(memory);
    const dllTable = exports.get_dll_table ? (exports.get_dll_table() >>> 0) : 0;
    const dllCount = exports.get_dll_count ? (exports.get_dll_count() | 0) : 0;
    for (let i = 0; dllTable && i < dllCount; i++) {
      const entry = dllTable + i * 32;
      const base = dv.getUint32(entry, true) >>> 0;
      const size = dv.getUint32(entry + 4, true) >>> 0;
      if (base && size && addr >= base && addr < ((base + size) >>> 0)) return true;
    }
  } catch (_) {}

  return false;
}

function resumeAfterLoadLibraryYield(exports, memory, log) {
  if (!exports || !exports.get_eip || !exports.get_esp || !exports.set_eip || !exports.set_esp) {
    return false;
  }
  if ((exports.get_eip() >>> 0) !== 0) return false;

  const imageBase = exports.get_image_base ? (exports.get_image_base() >>> 0) : 0;
  if (!imageBase) return false;
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  try {
    const dv = new DataView(memory);
    const esp = exports.get_esp() >>> 0;
    const candidate = dv.getUint32(g2w(esp), true) >>> 0;
    if (!isLikelyCodeAddress(exports, memory, candidate)) return false;
    exports.set_eip(candidate);
    exports.set_esp((esp + 4) >>> 0);
    if (log) log(`[LoadLibrary] resumed sentinel return at 0x${candidate.toString(16)}`);
    return true;
  } catch (_) {
    return false;
  }
}

// A COM yield (reason 3) whose server DLL cannot be found or loaded: fail the
// parked CoCreateInstance with `hr`. Shared by the CLI (process-boot) and the
// guest Worker, which each used to carry a copy; the Worker's had neither half
// of the Pirates! fix below, so Slave Zero's absent a3d.dll re-ran the thunk
// in the browser and the guest trapped in garbage.
//
// CoCreateInstance is a 5-argument stdcall that yielded before its own
// epilogue. *ppv (the fifth argument, above the parked return address) is
// cleared, because CoCreateInstance clears it on every failure and Miles' A3D
// provider (Pirates! 2004) releases whatever its uninitialized interface
// pointer held -- stack garbage that called into the thunk zone. And EIP moves
// to the return address: it is still parked on the CoCreateInstance thunk,
// right for success, where clearing the yield re-enters the handler, so
// popping the frame without moving EIP re-ran the thunk on the caller's stack.
function failComDllYield(exports, hr) {
  if (exports.clear_yield) exports.clear_yield();
  const esp = exports.get_esp() >>> 0;
  if (exports.guest_read32 && exports.guest_write32) {
    const ppv = exports.guest_read32(esp + 20) >>> 0;
    if (ppv) exports.guest_write32(ppv, 0);
    if (exports.set_eip) exports.set_eip(exports.guest_read32(esp) >>> 0);
  }
  exports.set_eax(hr | 0);
  exports.set_esp((esp + 24) >>> 0);
}

function* initCardsDllSteps(exports, memory, cardsBase, log, options) {
  const cdtInit = findDllExport(exports, memory, cardsBase, 'cdtInit');
  if (!cdtInit) return;
  const widthPtr = exports.guest_alloc(8);
  const heightPtr = widthPtr + 4;
  exports.guest_write32(widthPtr, 0);
  exports.guest_write32(heightPtr, 0);
  const ok = yield { kind: 'export', args: [exports, memory, cdtInit, [widthPtr, heightPtr], log,
    'CARDS!cdtInit', 2000000, true, options] };
  const w = exports.guest_read32 ? (exports.guest_read32(widthPtr) >>> 0) : 0;
  const h = exports.guest_read32 ? (exports.guest_read32(heightPtr) >>> 0) : 0;
  if (log) log(`Initialized CARDS.dll cdtInit=${ok} card=${w}x${h}`);
}

/**
 * Initialize msvcrt's CRT globals that are normally set by DllMain.
 * Since we don't call DllMain, _wcmdln, _acmdln, _wenviron etc. remain NULL.
 * The CRT startup checks these and skips WinMain if they're unset.
 */
function* initMsvcrtGlobalsSteps(exports, memory, msvcrtBase, log, options = {}) {
  const imageBase = exports.get_image_base();
  const g2w = addr => _memUtilsDll.guestToWasm(addr, exports, memory, imageBase);
  const dv = new DataView(memory);
  const mem = new Uint8Array(memory);

  // Find export directory in msvcrt
  const dllCount = exports.get_dll_count();
  let expRva = 0;
  for (let di = 0; di < dllCount; di++) {
    const tblPtr = exports.get_dll_table() + di * 32;
    const dllAddr = dv.getUint32(tblPtr, true);
    if (dllAddr === msvcrtBase) {
      expRva = dv.getUint32(tblPtr + 8, true);
      break;
    }
  }
  if (!expRva) return;

  const expDirWa = g2w(msvcrtBase + expRva);
  const numNames = dv.getUint32(expDirWa + 24, true);
  const namesRva = dv.getUint32(expDirWa + 32, true);
  const ordinalsRva = dv.getUint32(expDirWa + 36, true);
  const funcsRva = dv.getUint32(expDirWa + 28, true);

  // Find __p__* accessor exports — each is "mov eax, IMM32; ret" returning the address
  // Cmdline globals (__p__wcmdln, __p__acmdln) are NOT patched here — the WAT-side
  // $store_fake_cmdline + set_extra_cmdline handles GetCommandLineA for all apps.
  const targets = {
    '__p__wenviron': 0, '__p__environ': 0,
    '__p___winitenv': 0, '__p___initenv': 0,
  };
  for (let i = 0; i < numNames; i++) {
    const nameRva = dv.getUint32(g2w(msvcrtBase + namesRva + i * 4), true);
    const name = readStr(mem, g2w(msvcrtBase + nameRva), 32);
    if (name in targets) {
      const ord = dv.getUint16(g2w(msvcrtBase + ordinalsRva + i * 2), true);
      const funcRva = dv.getUint32(g2w(msvcrtBase + funcsRva + ord * 4), true);
      const wa = g2w(msvcrtBase + funcRva);
      if (mem[wa] === 0xB8 && mem[wa + 5] === 0xC3) {
        targets[name] = dv.getUint32(wa + 1, true);
      }
    }
  }

  // Wide environment: L"A=B\0\0"
  const wEnvBlock = exports.guest_alloc(16);
  exports.guest_write16(wEnvBlock, 0x41);     // A
  exports.guest_write16(wEnvBlock + 2, 0x3D); // =
  exports.guest_write16(wEnvBlock + 4, 0x42); // B
  exports.guest_write16(wEnvBlock + 6, 0);
  exports.guest_write16(wEnvBlock + 8, 0);

  // Env array: [ptr, NULL]
  const wEnvArray = exports.guest_alloc(8);
  exports.guest_write32(wEnvArray, wEnvBlock);
  exports.guest_write32(wEnvArray + 4, 0);

  // Narrow environment: "A=B\0\0"
  const aEnvBlock = exports.guest_alloc(8);
  const aEnvWa = g2w(aEnvBlock);
  mem[aEnvWa] = 0x41; mem[aEnvWa+1] = 0x3D; mem[aEnvWa+2] = 0x42;
  mem[aEnvWa+3] = 0; mem[aEnvWa+4] = 0;

  const aEnvArray = exports.guest_alloc(8);
  exports.guest_write32(aEnvArray, aEnvBlock);
  exports.guest_write32(aEnvArray + 4, 0);

  // Patch CRT environment globals
  const patches = [
    ['__p__wenviron', wEnvArray],
    ['__p__environ', aEnvArray],
    ['__p___winitenv', wEnvArray],
    ['__p___initenv', aEnvArray],
  ];
  for (const [name, val] of patches) {
    if (targets[name]) {
      exports.guest_write32(targets[name], val);
      if (log) log(`Patched ${name} [0x${targets[name].toString(16)}] = 0x${val.toString(16)}`);
    }
  }

  // Disable the CRT small-block heap through its public entry point.  Older
  // code tried to recognize one private _set_sbh_threshold implementation and
  // patch a supposed __active_heap global out of its first instruction.  The
  // Win98 MSVCRT shipped with MW3 has a different, perfectly ordinary body
  // (`mov eax,[esp+4] ... mov [threshold],eax`), so that byte-pattern silently
  // matched nothing and left the expensive x86 allocator enabled.
  //
  // A zero threshold is the CRT-supported way to route future allocations to
  // HeapAlloc.  Calling the authentic export also preserves any SBH pages that
  // DllMain already created, so free() can continue to recognize their owners;
  // writing a guessed private global cannot make that guarantee.
  const setSbhThreshold = findDllExport(exports, memory, msvcrtBase, '_set_sbh_threshold');
  if (setSbhThreshold) {
    const ok = yield { kind: 'export', args: [exports, memory, setSbhThreshold, [0], log,
      'MSVCRT!_set_sbh_threshold(0)', 2000000, false, options] };
    if (log) {
      log(ok
        ? 'MSVCRT small-block heap disabled through _set_sbh_threshold(0)'
        : 'WARNING: MSVCRT rejected _set_sbh_threshold(0)');
    }
  }
}

function initMsvcrtGlobals(...args) {
  const steps = initMsvcrtGlobalsSteps(...args);
  try {
    let step = steps.next();
    while (!step.done) step = steps.next(runDllStartupStep(step.value, false));
    return step.value;
  } finally { steps.return(); }
}

// Known DLL dependencies per EXE (by import table DLL names)
const DLL_CONFIGS = {
  mspaint: [
    { name: 'msvcrt.dll', path: 'dlls/msvcrt.dll' },
    { name: 'mfc42u.dll', path: 'dlls/mfc42u.dll' },
  ],
};

/**
 * Detect which DLLs an EXE needs by scanning its import table.
 * @param {Uint8Array} exeBytes
 * @returns {string[]} lowercase DLL names
 */
function detectRequiredDlls(exeBytes) {
  const names = [];
  const peOff = readU32(exeBytes, 0x3C);
  // A 16-bit NE image has an 'NE' header where this expects 'PE\0\0', and
  // every field read past it is then a different field entirely — the import
  // RVA lands on segment data and the offset arithmetic throws. There are no
  // 32-bit DLL imports to find in one, so say so.
  if (peOff + 4 > exeBytes.length || readU32(exeBytes, peOff) !== 0x00004550) return names;
  const dir = fileImportDirectory(exeBytes, peOff);
  if (!dir) return names;
  const importRva = dir.rva;

  // Parse sections to find file offset for import RVA
  const numSec = exeBytes[peOff + 6] | (exeBytes[peOff + 7] << 8);
  const optSize = exeBytes[peOff + 20] | (exeBytes[peOff + 21] << 8);
  const secOff = peOff + 24 + optSize;
  const sections = [];
  for (let i = 0; i < numSec; i++) {
    const s = secOff + i * 40;
    const va = readU32(exeBytes, s + 12);
    const rawSize = readU32(exeBytes, s + 16);
    const rawPtr = readU32(exeBytes, s + 20);
    sections.push({ va, rawSize, rawPtr });
  }
  const rvaToFile = rva => {
    for (const s of sections) {
      if (rva >= s.va && rva < s.va + s.rawSize) return s.rawPtr + (rva - s.va);
    }
    return null;
  };

  let descOff = rvaToFile(importRva);
  if (descOff === null) return names;
  for (let n = 0; n < dir.maxDescriptors && descOff + 20 <= exeBytes.length; n++, descOff += 20) {
    const nameRva = readU32(exeBytes, descOff + 12);
    if (nameRva === 0 && readU32(exeBytes, descOff) === 0) break;
    const nameOff = nameRva < dir.imageSize ? rvaToFile(nameRva) : null;
    if (nameOff !== null) {
      let name = '';
      for (let i = nameOff; i < exeBytes.length && exeBytes[i]; i++) name += String.fromCharCode(exeBytes[i]);
      names.push(name.toLowerCase());
    }
  }
  return names;
}

/**
 * The DLLs a PE imports, each with the function names it takes by name and
 * whether any import is by ordinal only.
 * @param {Uint8Array} bytes
 * @returns {{dll: string, names: string[], ordinals: number}[]}
 */
function importsByDll(bytes) {
  const out = [];
  const peOff = readU32(bytes, 0x3C);
  if (peOff + 4 > bytes.length || readU32(bytes, peOff) !== 0x00004550) return out;
  const dir = fileImportDirectory(bytes, peOff);
  if (!dir) return out;
  const importRva = dir.rva;
  const numSec = bytes[peOff + 6] | (bytes[peOff + 7] << 8);
  const optSize = bytes[peOff + 20] | (bytes[peOff + 21] << 8);
  const secOff = peOff + 24 + optSize;
  const sections = [];
  for (let i = 0; i < numSec; i++) {
    const s = secOff + i * 40;
    sections.push({ va: readU32(bytes, s + 12), size: Math.max(readU32(bytes, s + 8), readU32(bytes, s + 16)),
      rawSize: readU32(bytes, s + 16), rawPtr: readU32(bytes, s + 20) });
  }
  const rvaToFile = rva => {
    for (const s of sections) {
      if (rva >= s.va && rva < s.va + s.size && rva - s.va < s.rawSize) return s.rawPtr + (rva - s.va);
    }
    return null;
  };
  const cstr = off => {
    let s = '';
    for (let i = off; i < bytes.length && bytes[i]; i++) s += String.fromCharCode(bytes[i]);
    return s;
  };
  let descOff = rvaToFile(importRva);
  if (descOff === null) return out;
  for (let n = 0; n < dir.maxDescriptors && descOff + 20 <= bytes.length; n++, descOff += 20) {
    const iltRva = readU32(bytes, descOff) || readU32(bytes, descOff + 16);
    const nameRva = readU32(bytes, descOff + 12);
    if (!nameRva && !iltRva) break;
    const nameOff = nameRva < dir.imageSize ? rvaToFile(nameRva) : null;
    if (nameOff === null) continue;
    const entry = { dll: cstr(nameOff).toLowerCase(), names: [], ordinals: 0 };
    let thunkOff = iltRva && iltRva < dir.imageSize ? rvaToFile(iltRva) : null;
    // A lookup list ends inside SizeOfImage, as the WAT preflight requires.
    const maxThunks = thunkOff === null ? 0 : Math.floor((dir.imageSize - iltRva) / 4);
    for (let k = 0; k < maxThunks && thunkOff + 4 <= bytes.length; k++, thunkOff += 4) {
      const t = readU32(bytes, thunkOff);
      if (!t) break;
      if (t & 0x80000000) { entry.ordinals++; continue; }
      const hintOff = rvaToFile(t);
      if (hintOff !== null) entry.names.push(cstr(hintOff + 2));
    }
    out.push(entry);
  }
  return out;
}

// DLLs every Windows 98 installation has in WINDOWS\SYSTEM. Importing from one
// never fails a LoadLibrary on Windows, whether or not the emulator answers a
// single name from it: its imports bind (here, to the fail-fast stubs). Only a
// DLL outside this set can be a missing vendor DLL. Daikatana's world.dll
// imports StackWalk and the Sym* functions from imagehlp.dll for its crash
// handler; treating imagehlp as a missing vendor DLL failed physics.dll's
// GetGameAPI, so every new game dropped with "Unable to load dll".
function isWindowsSystemDll(name) {
  const registry = typeof require !== 'undefined' ? require('./dll-registry') : globalThis.dllRegistry;
  return registry.isWindowsSystemDll(name);
}

/**
 * The imported DLLs that Windows could not resolve, so LoadLibrary of this
 * image fails with ERROR_MOD_NOT_FOUND. A dependency is satisfied when its
 * file exists, or when it is a DLL the emulator answers for -- recognised by
 * at least one of the names imported from it being a known API. An
 * ordinal-only dependency cannot be checked by name and is assumed present.
 * Monster Truck Madness 2 probes Trirend.dll, whose redline.dll (the Rendition
 * Verite runtime) is not installed; Windows refuses that load and the game
 * drops the renderer, where binding fail-fast stubs crashed on VL_OpenVerite.
 * @param {Uint8Array} bytes
 * @param {(name: string) => boolean} apiKnown
 * @param {(dll: string) => boolean|Promise<boolean>} dllExists
 * @returns {Promise<string[]>} lowercase DLL names
 */
async function missingImportDependencies(bytes, apiKnown, dllExists) {
  const missing = [];
  for (const dep of importsByDll(bytes)) {
    if (!dep.names.length) continue;
    if (isWindowsSystemDll(dep.dll)) continue;
    if (dep.names.some(n => apiKnown(n))) continue;
    if (await dllExists(dep.dll)) continue;
    missing.push(dep.dll);
  }
  return missing;
}

// Module ids as assigned by $win16_module_id in src/08c-ne-loader.wat. The
// first eight are system modules the emulator implements itself; anything past
// them is a real DLL that has to be found and loaded.
const WIN16_MODULE_IDS = {
  KERNEL: 1, USER: 2, GDI: 3, KEYBOARD: 4,
  SOUND: 5, SHELL: 6, MMSYSTEM: 7, COMMDLG: 8, CARDS: 9,
};
const WIN16_SYSTEM_MODULES = 8;
// Written out in WAT like the system libraries, but numbered past them because
// the low ids were already taken. There is no file to stage for these.
// WIN87EM is the 80x87 emulator; this machine has an FPU and answers for the
// module itself, so its file must not be staged or loaded even when it is
// sitting next to the exe — see $win16_win87em. TOOLHELP, AVIFILE and MSVIDEO
// are answered in WAT under their dynamic ids ($win16_toolhelp, $win16_avifile,
// $win16_msvideo), so there is no DLL to go looking for.
// DISPLAY is the display *driver*, and on a real machine it is part of the
// installation rather than a file beside the app, so there is never anything
// to stage for it. WING.DLL imports DISPLAY.#1 (the driver's own BitBlt) for
// its fast path, and with the name unresolved the whole task dies at load
// before deciding whether it wants that path at all. Named here, the import
// resolves to a thunk and the Win16 dispatcher's fail-fast tail reports
// DISPLAY.<ordinal> if the driver entry is genuinely called.
const WIN16_EMULATED_MODULES = new Set(['DDEML', 'WIN87EM', 'VER', 'TOOLHELP', 'AVIFILE', 'MSVIDEO', 'DISPLAY', 'LZEXPAND']);
// The first module id an app's own DLLs can take. Must match $WIN16_DYNAMIC_BASE.
const WIN16_DYNAMIC_BASE = 13;
// Must match $WIN16_DYNAMIC_MODULES. Names no longer consume permanent
// staging slots: app-local NEs share one six-megabyte load image.
const WIN16_DYNAMIC_MODULES = 24;

// The modules that have to come from a file. The browser has no directory to
// look in, so it fetches these by name up front and answers loadWin16Dlls out
// of what it got; the CLI reads the exe's own directory instead.
// `exeBytes` is optional: with it, the task's own module-reference table joins
// the list, which is the only way an app-local module gets named at all — an
// Entertainment Pack game imports its own about-box DLL and the pack's shared
// helper (ABOUTWEP, IWLIB, WEPUTIL, WEP4UTIL, VBRUN100), and no compiled-in
// table can know those names. The CLI needs none of this: it lists the exe's
// own directory.
// Only explicitly mounted system DLLs participate in registry NE resolution.
// This is an app-owned source declaration, never a global host-directory search.
function win16LibraryMappings(files = []) {
  const out = new Map();
  for (const file of files) {
    if (!file || typeof file !== 'object') continue;
    // Optional app assets (for example Civ II's dynamically loaded Indeo
    // codec) keep their ordinary VFS mount semantics. They do not declare a
    // source capable of satisfying a required initial NE import.
    if (file.optional) continue;
    const paths = file.vfsPaths && file.vfsPaths.length ? file.vfsPaths : [file.vfsPath];
    for (const path of paths) {
      const match = String(path || '').replace(/\//g, '\\').match(/^c:\\windows\\system\\([a-z0-9_]+)\.dll$/i);
      if (!match) continue;
      const name = match[1].toUpperCase();
      if (typeof file.url !== 'string' || !file.url || file.httpRange ||
          (file.loadMode && file.loadMode !== 'required'))
        throw new Error(`Invalid NE library mapping: ${name}`);
      if (out.has(name) && (out.get(name).url !== file.url || out.get(name).size !== file.size))
        throw new Error(`Ambiguous NE library mapping: ${name}`);
      out.set(name, file);
    }
  }
  return out;
}

function validateWin16Library(name, bytes, file) {
  const bad = () => { throw new Error(`Invalid NE library mapping: ${name}`); };
  if (!bytes || bytes.length < 0x40 || bytes[0] !== 0x4d || bytes[1] !== 0x5a) bad();
  const ne = readU32(bytes, 0x3c);
  if (ne + 0x40 > bytes.length || bytes[ne] !== 0x4e || bytes[ne + 1] !== 0x45) bad();
  if (!(bytes[ne + 0xd] & 0x80)) bad();
  const at = ne + (bytes[ne + 0x26] | bytes[ne + 0x27] << 8), n = bytes[at];
  if (!n || at + 1 + n + 2 > bytes.length) bad();
  let resident = '';
  for (let i = 0; i < n; i++) resident += String.fromCharCode(bytes[at + 1 + i]);
  if (resident.toUpperCase() !== name.toUpperCase() || bytes[at + n + 1] || bytes[at + n + 2]) bad();
  if (file && file.size !== undefined && file.size !== bytes.length) bad();
  return bytes;
}

function win16StageableModules(exeBytes) {
  const compiledIn = Object.keys(WIN16_MODULE_IDS)
    .filter(name => WIN16_MODULE_IDS[name] > WIN16_SYSTEM_MODULES);
  const imported = exeBytes ? win16ModuleNames(exeBytes) : [];
  // A module name in an NE table is whatever case the linker was given —
  // TETRIS imports "Abouttet" and "win87em" — so both the system-module and
  // the emulated-module tests compare uppercased.
  const id = name => WIN16_MODULE_IDS[name.toUpperCase()];
  return [...new Set([...compiledIn, ...imported])]
    .filter(name => !id(name) || id(name) > WIN16_SYSTEM_MODULES)
    .filter(name => !WIN16_EMULATED_MODULES.has(name.toUpperCase()));
}

// The modules an NE image imports from, read out of its module-reference
// table: each entry is an offset into the imported-name table, where the name
// sits as a Pascal string.
function win16ModuleNames(exeBytes) {
  if (exeBytes.length < 0x40 || exeBytes[0] !== 0x4D || exeBytes[1] !== 0x5A) return [];
  const ne = readU32(exeBytes, 0x3c);
  if (ne + 0x40 > exeBytes.length) return [];
  if (exeBytes[ne] !== 0x4E || exeBytes[ne + 1] !== 0x45) return [];
  const count = exeBytes[ne + 0x1e] | (exeBytes[ne + 0x1f] << 8);
  const modTab = ne + (exeBytes[ne + 0x28] | (exeBytes[ne + 0x29] << 8));
  const nameTab = ne + (exeBytes[ne + 0x2a] | (exeBytes[ne + 0x2b] << 8));
  const out = [];
  for (let i = 0; i < count; i++) {
    const off = exeBytes[modTab + i * 2] | (exeBytes[modTab + i * 2 + 1] << 8);
    const p = nameTab + off;
    const n = exeBytes[p];
    let name = '';
    for (let j = 0; j < n; j++) name += String.fromCharCode(exeBytes[p + 1 + j]);
    out.push(name);
  }
  return out;
}

// Stage and load every NE DLL a 16-bit task imports from. Must run after
// load_pe, because placing a DLL's segments continues the same arena the task
// image started, and before the task's first call into one.
//
// A Win16 module name is not its filename in general -- SOUND ships as
// mmsound.drv -- but for the ones that matter here (CARDS) it is, so the
// lookup is by name with the usual extension.
// A task's static imports are loaded here; every other DLL we have a file for
// is only staged, so a LoadLibrary at runtime can find its bytes. Hearts does
// not import CARDS at all -- it calls LoadLibrary("cards.dll") and gives up
// with "Cannot find cards.dll" if that returns an error -- so staging cannot be
// driven by the module-reference table alone.
// `extraNames` are module names the task does not import but may still ask for
// by name at runtime — the Entertainment Pack's shared helper DLLs, which each
// game reaches through LoadLibrary. The CLI reads them off the exe's own
// directory; the browser passes the ones it managed to fetch.
function loadWin16Dlls(exports, memory, exeBytes, dir, readFile, log = () => {}, extraNames = []) {
  if (!exports.load_ne_dll || !exports.is_win16 || !exports.is_win16()) return [];
  const mem = new Uint8Array(memory.buffer);
  const loaded = [];
  // Two areas, two sizes: the system modules have a slot each, an app's own
  // modules have a much larger one (see $win16_dll_staging).
  const stride = exports.win16_dll_staging(1) - exports.win16_dll_staging(0);
  const appStride = exports.win16_app_dll_staging_size
    ? exports.win16_app_dll_staging_size()
    : exports.win16_dll_staging(WIN16_DYNAMIC_BASE + 1)
      - exports.win16_dll_staging(WIN16_DYNAMIC_BASE);
  const imported = new Set(win16ModuleNames(exeBytes));
  // The slots are NOT cleared here: load_pe clears them and then fills them in
  // as it resolves the task's fixups, so by now they hold the ids the thunks
  // were built with. Clearing them would renumber every app-local module out
  // from under code that already refers to it by id.
  const staged = new Map();   // module id -> file bytes
  const imports = [];         // the imported modules that loaded, as {name, id}
  const stage = (name, id) => {
    const bytes = readFile(dir, name);
    if (!bytes) return false;
    const room = id >= WIN16_DYNAMIC_BASE ? appStride : stride;
    if (bytes.length > room) { log(`[win16] ${name}: ${bytes.length} bytes exceeds the staging slot`); return false; }
    const base = exports.win16_dll_staging(id);
    mem.fill(0, base, base + room);
    mem.set(bytes, base);
    staged.set(id, bytes);
    return true;
  };
  for (const [name, id] of Object.entries(WIN16_MODULE_IDS)) {
    if (id <= WIN16_SYSTEM_MODULES || WIN16_EMULATED_MODULES.has(name)) continue;
    const isImport = imported.has(name);
    if (!stage(name, id)) {
      if (isImport) log(`[win16] ${name}: no DLL found, imports from it will stop the task`);
      continue;
    }
    if (!isImport) { log(`[win16] staged ${name} for LoadLibrary`); continue; }
    if (exports.load_ne_dll(id)) { loaded.push(name); imports.push({ name, id }); log(`[win16] loaded ${name}`); }
    else log(`[win16] ${name}: not a loadable NE`);
  }

  // Whatever else the app is made of. An Entertainment Pack game imports its
  // own about-box DLL and the pack's shared helpers, and those names cannot be
  // in any compiled-in table: they are per-app. Give each one a module id of
  // its own, tell WAT the name, and load it like the rest.
  if (exports.win16_dynamic_module_slot) {
    // Whichever slots load_pe already claimed name the modules the task's own
    // fixups referred to, and their ids are fixed. Load those under the ids
    // they were given; anything left over is a module nothing imports directly,
    // which still gets staged so a LoadLibrary can find it.
    const slotName = (i) => {
      const at = exports.win16_dynamic_module_slot(i);
      const n = mem[at];
      if (!n) return null;
      let s = '';
      for (let j = 0; j < n; j++) s += String.fromCharCode(mem[at + 1 + j]);
      return s;
    };
    const claimed = new Set();
    let next = WIN16_DYNAMIC_BASE;
    for (let i = 0; i < WIN16_DYNAMIC_MODULES; i++) {
      const name = slotName(i);
      if (!name) break;
      claimed.add(name);
      next = WIN16_DYNAMIC_BASE + i + 1;
      // Keep the dynamic id/name that load_pe assigned, since WAT uses it to
      // dispatch these APIs, but an emulated module has no file to stage.
      if (WIN16_EMULATED_MODULES.has(name.toUpperCase())) continue;
      if (!stage(name, WIN16_DYNAMIC_BASE + i)) {
        log(`[win16] ${name}: no DLL found, imports from it will stop the task`);
        continue;
      }
      if (exports.load_ne_dll(WIN16_DYNAMIC_BASE + i)) {
        loaded.push(name);
        imports.push({ name, id: WIN16_DYNAMIC_BASE + i });
        log(`[win16] loaded ${name} as module ${WIN16_DYNAMIC_BASE + i}`);
      } else {
        log(`[win16] ${name}: not a loadable NE`);
      }
    }
    // Then the rest: the task's other imports, and whatever else sits beside
    // it that it might reach for at runtime. FreeCell's WEPUTIL arrives only
    // through LoadLibrary, so a name has to be claimed and staged before the
    // call to have anywhere to load from — the same reasoning as the system
    // modules staged above, applied to the app's own files.
    for (const name of [...imported, ...extraNames]) {
      // Uppercased, because a module-reference table holds the linker's
      // spelling: Tut's Tomb and Chess import "win87em", and matching that
      // byte for byte gave the 80x87 emulator a second, app-local module id
      // beside the one WAT answers for — harmless where the file is sitting
      // next to the exe, fatal on the page, where it is not there to stage
      // and the task stopped on an import it never actually needed.
      if (WIN16_MODULE_IDS[name.toUpperCase()] ||
          WIN16_EMULATED_MODULES.has(name.toUpperCase())) continue;
      if (claimed.has(name)) continue;
      claimed.add(name);
      if (next >= WIN16_DYNAMIC_BASE + WIN16_DYNAMIC_MODULES) {
        log(`[win16] ${name}: no module slot left`); continue;
      }
      const isImport = imported.has(name);
      if (!isImport) {
        const bytes = readFile(dir, name);
        if (!bytes) continue;
        if (bytes.length > appStride) {
          log(`[win16] ${name}: ${bytes.length} bytes exceeds the staging image`);
          continue;
        }
      } else if (!stage(name, next)) {
        log(`[win16] ${name}: no DLL found, imports from it will stop the task`);
        continue;
      }
      const slot = exports.win16_dynamic_module_slot(next - WIN16_DYNAMIC_BASE);
      mem[slot] = name.length;
      for (let i = 0; i < name.length; i++) mem[slot + 1 + i] = name.charCodeAt(i);
      if (!isImport) {
        log(`[win16] registered ${name} as module ${next} for LoadLibrary`);
        next++;
        continue;
      }
      if (exports.load_ne_dll(next)) {
        loaded.push(name);
        imports.push({ name, id: next });
        log(`[win16] loaded ${name} as module ${next}`);
        next++;
      } else {
        mem[slot] = 0;
        log(`[win16] ${name}: not a loadable NE`);
      }
    }
  }
  queueWin16DllInits(exports, imports, staged);
  return loaded;
}

// Windows runs the LibEntry of every DLL a task imports before the task's own
// entry point, and a DLL's own imports before it. Queue the loaded ones in that
// order; WAT runs them on the task's stack and then starts the task (see
// $win16_begin_dll_inits).
function queueWin16DllInits(exports, imports, staged) {
  if (!exports.win16_queue_dll_init || !exports.win16_begin_dll_inits || !imports.length) return;
  const byName = new Map(imports.map(m => [m.name.toUpperCase(), m]));
  const seen = new Set();
  const visit = (m) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    for (const dep of win16ModuleNames(staged.get(m.id) || new Uint8Array(0))) {
      const d = byName.get(dep.toUpperCase());
      if (d) visit(d);
    }
    exports.win16_queue_dll_init(m.id);
  };
  imports.forEach(visit);
  exports.win16_begin_dll_inits();
}

function shouldReportNtForDlls(dllNames) {
  if (!Array.isArray(dllNames)) return false;
  return dllNames.some(name => String(name).toLowerCase() === 'mfc42u.dll');
}

// Export for Node.js and browser
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { isExecutableImage, bindDllCallbackOwner, beginScopedDllMain, beginScopedDllUnload, beginScopedDllDrain, beginDllThreadNotification, restoreDllThreadNotification, tryDllCallbackGate, acquireDllCallbackGate, isCurrentDllMapping, loadDll, loadDlls, patchExeImports, patchDllImports, loadedModuleNames, beginDllLoad, endDllLoad, finishDllInitialization, releaseTemporaryDllReference, rollbackDllLoads, notifyDllThread, notifyDllThreadAsync, callDllMain, callDllMainAsync, drainDllUnload, drainDllUnloadAsync, serviceDllUnload, serviceDllUnloadAsync, resumeAfterLoadLibraryYield, failComDllYield, detectRequiredDlls, importsByDll, missingImportDependencies, isWindowsSystemDll, orderDllInitializers, shouldReportNtForDlls, loadWin16Dlls, win16ModuleNames, win16StageableModules, win16LibraryMappings, validateWin16Library, DLL_CONFIGS,
    loadDllsAsync, _test: { initMsvcrtGlobals, findDllExport, callDllExport, callDllExportAsync } };
} else if (typeof self !== 'undefined') {
  // `self`, not `window`: DLL loading drives guest execution (it sets EIP/ESP
  // and calls run() for DllMain), so in worker mode it has to run in the worker
  // where the instance lives — and there is no `window` there.
  self.DllLoader = { isExecutableImage, bindDllCallbackOwner, beginScopedDllMain, beginScopedDllUnload, beginScopedDllDrain, beginDllThreadNotification, restoreDllThreadNotification, tryDllCallbackGate, acquireDllCallbackGate, isCurrentDllMapping, loadDll, loadDlls, patchExeImports, patchDllImports, loadedModuleNames, beginDllLoad, endDllLoad, finishDllInitialization, releaseTemporaryDllReference, rollbackDllLoads, notifyDllThread, notifyDllThreadAsync, callDllMain, callDllMainAsync, drainDllUnload, drainDllUnloadAsync, serviceDllUnload, serviceDllUnloadAsync, resumeAfterLoadLibraryYield, failComDllYield, detectRequiredDlls, importsByDll, missingImportDependencies, isWindowsSystemDll, orderDllInitializers, shouldReportNtForDlls, loadWin16Dlls, win16ModuleNames, win16StageableModules, win16LibraryMappings, validateWin16Library, DLL_CONFIGS };
}

// Browser startup has the same awaited transaction API as Node.
if (typeof self !== 'undefined' && self.DllLoader) self.DllLoader.loadDllsAsync = loadDllsAsync;

function notifyDllThread(opts, reason, fallback = []) {
  const gate = requireDllCallbackGate(opts.exports);
  try { return notifyDllThreadOwned(opts, reason, fallback); } finally { gate.release(); }
}

async function notifyDllThreadAsync(opts, reason, fallback = []) {
  const gate = await acquireDllCallbackGate(opts.exports);
  try { return await notifyDllThreadAsyncOwned(opts, reason, fallback); } finally { gate.release(); }
}

function drainDllUnload(opts, releaseModule = null, releaseCom = false) {
  const gate = requireDllCallbackGate(opts.exports);
  try { return drainDllUnloadOwned(opts, releaseModule, releaseCom); } finally { gate.release(); }
}

async function drainDllUnloadAsync(opts, releaseModule = null, releaseCom = false) {
  const gate = await acquireDllCallbackGate(opts.exports);
  try { return await drainDllUnloadAsyncOwned(opts, releaseModule, releaseCom); } finally { gate.release(); }
}

function callDllMain(exports, loadAddr, dllMain, log, options = {}) {
  const gate = requireDllCallbackGate(exports);
  try { return callDllMainOwned(exports, loadAddr, dllMain, log, options); } finally { gate.release(); }
}

async function callDllMainAsync(exports, loadAddr, dllMain, log, options = {}) {
  const owner = dllCallbackOwners.get(exports);
  if (owner?.cancelled) {
    // A mapping iterator may already have yielded this row when cancellation
    // wins admission. Give it a failed outcome so it can perform its rollback;
    // this never executes or reports completion of the unstarted callback.
    return finishDllMain(exports, dllMainToken(exports, loadAddr), loadAddr, options,
      { completed: false, exited: false, returnValue: 0, cancelled: true,
        fault: owner.cancellation, eip: exports.get_eip() >>> 0, esp: exports.get_esp() >>> 0 });
  }
  const gate = await acquireDllCallbackGate(exports);
  try { return await callDllMainAsyncOwned(exports, loadAddr, dllMain, log, options); } finally { gate.release(); }
}

function loadDlls(exports, memory, exeBytes, dlls, log, options = {}) {
  const gate = requireDllCallbackGate(exports);
  const steps = loadDllsSteps(exports, memory, exeBytes, dlls, log, options);
  try {
    let step = steps.next();
    while (!step.done) {
      let value;
      try {
        value = runDllStartupStep(step.value, false);
        if (value && typeof value.then === 'function') {
          // Do not silently initialize while host registration is still pending.
          Promise.resolve(value).catch(() => {});
          throw new Error('async DLL resource registration requires loadDllsAsync');
        }
      } catch (error) { step = steps.throw(error); continue; }
      step = steps.next(value);
    }
    return step.value;
  } finally { try { steps.return(); } finally { gate.release(); } }
}

function runDllStartupStep(step, asyncMode) {
  if (step.kind === 'export') return (asyncMode ? callDllExportAsync : callDllExport)(...step.args);
  if (step.kind === 'resources') return step.callback(...step.args);
  if (step.kind === 'initialize') return (asyncMode ? callDllMainAsync : callDllMain)(...step.args);
  if (step.kind === 'rollback') return (asyncMode ? drainDllUnloadAsync : drainDllUnload)(...step.args);
  throw new Error('unknown DLL startup step: ' + step.kind);
}

async function loadDllsAsync(exports, memory, exeBytes, dlls, log, options = {}) {
  const gate = await acquireDllCallbackGate(exports, options.onGateWait);
  const steps = loadDllsSteps(exports, memory, exeBytes, dlls, log, options);
  try {
    let step = steps.next();
    while (!step.done) {
      let value;
      try { value = await runDllStartupStep(step.value, true); }
      catch (error) { step = steps.throw(error); continue; }
      step = steps.next(value);
    }
    return step.value;
  } finally { try { steps.return(); } finally { gate.release(); } }
}

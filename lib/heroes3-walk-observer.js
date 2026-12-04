// Opt-in diagnostics on the CPU-owning Worker. API logging must remain on for
// the diagnostic Worker's lifetime, including matched calibration/control arms.
// This observes a handler boundary, not execution of the x86 return instruction.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Heroes3WalkObserver = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const RETURN_TARGET = 0x474850;
  function create({host, memory, getExports, endpoint, slot,
    now = () => performance.now(), schedule = setTimeout, cancel = clearTimeout}) {
    if (!Number.isSafeInteger(endpoint) || endpoint < 1 || slot !== 0)
      throw new TypeError('owning Worker endpoint and slot required');
    const originalLog = host.log, originalExit = host.log_api_exit;
    if (typeof originalLog !== 'function' || typeof originalExit !== 'function')
      throw new TypeError('paired Worker API hooks required');
    let active = false, disposed = false, reason = 'idle', generation = 0;
    let records = [], pending = null, unfinished = null, timer = null, deadline = 0, limit = 0;
    let presentation = null, presentationExports = null;
    // This is the per-instance guest frame-end census, not a page/HUD
    // counter. Only the owning Worker's exports may supply either endpoint.
    function samplePresentation() {
      if (presentation.status === 'invalid') return;
      try {
        const ex = getExports();
        if (ex !== presentationExports) throw new Error('instance-replaced');
        const raw = ex.get_present_frame_ends();
        if (!Number.isInteger(raw) || raw < -0x80000000 || raw > 0xffffffff)
          throw new Error('invalid-counter');
        const total = raw >>> 0, at = now();
        if (!Number.isFinite(at) || at < presentation.endMs) throw new Error('clock-reset');
        if (total < presentation.endTotal) throw new Error('counter-decreased');
        presentation.endTotal = total; presentation.endMs = at;
        presentation.delta = total - presentation.startTotal;
      } catch (error) {
        presentation.status = 'invalid'; presentation.delta = null;
        presentation.reason = error.message;
      }
    }
    function stop(why = 'stopped') {
      if (active) {
        samplePresentation();
        if (presentation.status === 'invalid') why = 'presentation-invalid';
        active = false; reason = why; unfinished = pending; pending = null;
        if (timer !== null) cancel(timer);
        timer = null;
      }
    }
    function expired() {
      if (active && now() >= deadline) stop('deadline');
      return !active;
    }
    function arm({maxRecords = 64, timeoutMs = 5000} = {}) {
      if (disposed || active) throw new Error('walk observation unavailable or already armed');
      if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 256 ||
          !Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000)
        throw new RangeError('walk observation needs 1..256 records and 1..30000 ms');
      const start = now();
      if (!Number.isFinite(start)) throw new Error('finite monotonic clock required');
      // Logging has no getter in older modules. This opt-in owns its enabled
      // baseline; stopping capture deliberately does not pretend to restore it.
      const ex = getExports();
      for (const name of ['set_api_log', 'guest_to_wasm', 'get_esp', 'get_eip',
        'get_esi', 'get_edi', 'get_eax', 'get_yield_reason', 'get_present_frame_ends'])
        if (typeof ex[name] !== 'function') throw new Error('walk observation missing export ' + name);
      const raw = ex.get_present_frame_ends();
      if (!Number.isInteger(raw) || raw < -0x80000000 || raw > 0xffffffff)
        throw new Error('walk observation invalid presentation counter');
      presentationExports = ex;
      presentation = {source: 'get_present_frame_ends', scope: 'owning-main-worker-guest-frame-ends',
        endpointIdentity: endpoint, slot, generation: generation + 1, status: 'valid', reason: null,
        startTotal: raw >>> 0, endTotal: raw >>> 0, delta: 0, startMs: start, endMs: start};
      ex.set_api_log(1);
      generation++; records = []; pending = unfinished = null; limit = maxRecords;
      deadline = start + timeoutMs; active = true; reason = null;
      function expire() {
        timer = null;
        if (!expired()) timer = schedule(expire, Math.max(1, deadline - now()));
      }
      try { timer = schedule(expire, timeoutMs); }
      catch (error) { stop('timer-error'); throw error; }
      return report();
    }
    function word(ex, address) {
      if (!Number.isSafeInteger(address) || address < 0 || address > 0xfffffffc)
        throw new Error('invalid guest word');
      let value = 0;
      for (let i = 0; i < 4; i++) {
        const p = ex.guest_to_wasm(address + i) >>> 0;
        if (!p || p === 0xf0 || p >= memory.buffer.byteLength) throw new Error('unmapped byte');
        value |= new Uint8Array(memory.buffer, p, 1)[0] << (8 * i);
      }
      return value >>> 0;
    }
    function enter(ptr, len) {
      if (expired()) return;
      try {
        if (pending) { stop('intervening-log'); return; }
        ptr >>>= 0; len >>>= 0;
        if (len !== 11 || !ptr || ptr + len > memory.buffer.byteLength) return;
        if (String.fromCharCode(...new Uint8Array(memory.buffer, ptr, len)) !== 'timeGetTime') return;
        const ex = getExports(), esp = ex.get_esp() >>> 0;
        if (word(ex, esp) !== RETURN_TARGET) return;
        pending = {entryEsp: esp, entryEip: ex.get_eip() >>> 0,
          hero: ex.get_esi() >>> 0, ordinal: ex.get_edi() >>> 0,
          duration: word(ex, esp + 4 + 0x18), count: word(ex, esp + 4 + 0x14)};
      } catch (_) { stop('entry-read-failed'); }
    }
    function leave() {
      if (expired() || !pending) return;
      const p = pending;
      try {
        const ex = getExports(), yieldReason = ex.get_yield_reason() >>> 0;
        const exitEsp = ex.get_esp() >>> 0, exitEip = ex.get_eip() >>> 0;
        const completed = !yieldReason && exitEsp === p.entryEsp + 4 && exitEip === p.entryEip;
        samplePresentation();
        if (presentation.status === 'invalid') { stop('presentation-invalid'); return; }
        records.push({...p, sequence: records.length, yieldReason, exitEsp, exitEip,
          presentationTotal: presentation.endTotal,
          status: completed ? 'handler-completed' : 'incomplete-or-redirected',
          tick: completed ? ex.get_eax() >>> 0 : null, hostMs: now()});
        pending = null;
        if (records.length === limit) stop('capacity');
      } catch (_) { stop('exit-read-failed'); }
    }
    function wrappedLog(...args) {
      enter(...args);
      try { return originalLog.apply(this, args); }
      catch (error) { stop('host-log-error'); throw error; }
    }
    function wrappedExit(...args) {
      try { const result = originalExit.apply(this, args); leave(); return result; }
      catch (error) { stop('host-exit-error'); throw error; }
    }
    function report() {
      expired();
      if (active) {
        samplePresentation();
        if (presentation.status === 'invalid') stop('presentation-invalid');
      }
      return {endpointIdentity: endpoint, slot, generation, active, reason, limit,
        presentation: presentation ? {...presentation} : null,
        returnTarget: RETURN_TARGET, deadlineMs: deadline,
        records: records.map(record => ({...record})),
        unfinished: unfinished ? {...unfinished} : null,
        boundary: 'post-handler import; not an executed-return observation',
        imageIdentity: 'caller must verify original Heroes III demo image',
        logging: 'enabled diagnostic baseline; calibrate overhead in every arm'};
    }
    host.log = wrappedLog; host.log_api_exit = wrappedExit;
    return {arm, stop, report, dispose() {
      stop('worker-retired'); disposed = true;
      // A later wrapper may own the import now. Never remove somebody else's.
      if (host.log === wrappedLog) host.log = originalLog;
      if (host.log_api_exit === wrappedExit) host.log_api_exit = originalExit;
    }};
  }
  return {create};
});

'use strict';

const hex = value => '0x' + (value >>> 0).toString(16);

// Only diagnostic primitives survive an inspection: never retain an instance,
// export function, thread or memory view. Registers must still be read even
// when no line is due: service-clock export facades observe those calls.
function createScheduleDiagnostic() {
  const rows = [];
  let length = 0;
  let initialized = false;
  let count, changed, waitHandle;
  function record(state, handle, tid, pc, signatureTid) {
    let row = rows[count];
    if (!row) row = rows[count] = {};
    if (count >= length || row.state !== state || row.handle !== handle || row.signatureTid !== signatureTid) changed = true;
    row.state = state; row.handle = handle; row.tid = tid;
    row.pc = pc; row.signatureTid = signatureTid;
    count++;
  }
  function stateOf(e, thread) {
    if (thread && thread.state !== 'active') return thread.state;
    if (thread && thread.suspendCount > 0) return 'susp';
    const yr = e.get_yield_reason ? (e.get_yield_reason() | 0) : 0;
    if (yr === 1) {
      waitHandle = (e.get_wait_handle ? e.get_wait_handle() : 0) >>> 0;
      return 'wait';
    }
    if (yr === 2) return 'exited';
    if (yr === 7) return 'msgwait';
    if (yr === 8) return 'netwait';
    // Evaluate once in the original read order, never again while formatting.
    if (thread && thread.sleepUntil && Date.now() < thread.sleepUntil) return 'sleep';
    return 'run';
  }
  return function describeSchedule(instance, threadManager, periodic) {
    count = 0; changed = !initialized; waitHandle = null;
    const mainState = stateOf(instance.exports, null);
    record(mainState, waitHandle, null, instance.exports.get_eip() >>> 0, null);
    if (threadManager && threadManager.threads) {
      for (const [, t] of threadManager.threads) {
        const e = t.instance ? t.instance.exports : null;
        if (!e) {
          if (!t.link) continue;
          const yr = t.lastYield | 0;
          const st = t.state !== 'active' ? t.state
            : t.suspendCount > 0 ? 'susp'
            : yr === 1 ? 'wait'
            : yr === 2 ? 'exited'
            : yr === 7 ? 'msgwait'
            : yr === 8 ? 'netwait'
            : (t.sleepUntil && Date.now() < t.sleepUntil) ? 'sleep'
            : t.inFlight ? 'run' : 'idle';
          record(st, null, t.tid, (t.lastEip || 0) >>> 0, t.tid);
          continue;
        }
        waitHandle = null;
        const st = stateOf(e, t);
        record(st, waitHandle, t.tid, e.get_eip() >>> 0, t.tid);
      }
    }
    if (count !== length) changed = true;
    length = count;
    rows.length = count;
    initialized = true;
    if (!changed && !periodic) return null;
    const parts = [], sig = [];
    for (let i = 0; i < count; i++) {
      const row = rows[i];
      const state = row.handle === null ? row.state : `wait(${hex(row.handle)})`;
      const label = i === 0 ? 'M' : `T${row.tid}`;
      parts.push(`${label}:${state}@${hex(row.pc)}`);
      sig.push(`${i === 0 ? 'M' : `T${row.signatureTid}`}:${state}`);
    }
    return {text: parts.join('  '), sig: sig.join('|'), changed};
  };
}
module.exports = { createScheduleDiagnostic };

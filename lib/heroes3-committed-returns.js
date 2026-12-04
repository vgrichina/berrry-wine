// Owning-Worker idle readout of selected committed transfers, never execution
// of the target instruction. No clocks, API wrappers, drains or tier changes.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Heroes3CommittedReturns = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const targets = Object.freeze([0x474850, 0x4748f7]);
  // WorkerLink endpoint identities are unique within a host lifetime. Partition
  // the u32 token by endpoint and arm serial; refuse exhaustion, never wrap.
  // Keep serials across consumer disposal and instance replacement.
  const serials = new Map();
  const word = n => {
    if (!Number.isInteger(n) || n < -0x80000000 || n > 0xffffffff)
      throw Error('invalid-word');
    return n >>> 0;
  };
  const status = ex => Array.from({length:7}, (_, k) => word(ex.committed_return_status(k)));
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function create({getExports, endpoint, slot}) {
    if (!Number.isInteger(endpoint) || endpoint < 1 || endpoint > 65535 || slot !== 0)
      throw Error('bounded owning main-Worker endpoint required');
    let owned = null, epoch = 0, token = 0, active = false, disposed = false;
    let validity = 'unarmed', reason = 'default-off', records = [], before = null, after = null;
    function invalidate(why) {
      active = false; validity = 'invalid'; reason = why; records = [];
    }
    function report() {
      return {endpointIdentity:endpoint, slot, incarnation:token, epoch, active, validity, reason,
        statusScope:active ? 'current-idle-read' : 'frozen-last-read',
        statusBefore:before && before.slice(), statusAfter:after && after.slice(),
        records:records.map(r => r.slice()), targets:targets.slice(),
        scope:'retained selected committed transfers; no executed-target, EDI increment, visual-step or pacing inference',
        readSemantics:'synchronous idle window snapshot; not a consuming drain; invalidity revokes the whole epoch'};
    }
    function read() {
      if (!active) return report();
      before = after = null;
      try {
        if (getExports() !== owned) throw Error('instance-replaced');
        before = status(owned);
        // Even failed reads carry current status. No field access on a failed
        // precondition, but still obtain the mandatory closing status below.
        let rows = [], failure = null;
        if (before[4] !== epoch || before[5] !== token || before[6] !== 1)
          failure = 'epoch-or-owner-mismatch';
        else if (before[2] || before[3]) failure = 'loss-or-invalid';
        else if (before[0] > 8 || before[1] !== before[0]) failure = 'invalid-status';
        try {
          if (!failure) rows = Array.from({length:before[0]}, (_, i) =>
            Array.from({length:20}, (_, k) => word(owned.committed_return_field(i, k))));
        } finally { after = status(owned); }
        if (getExports() !== owned) throw Error('instance-replaced');
        if (!same(before, after)) throw Error('status-changed-during-read');
        if (failure) throw Error(failure);
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          if (r[0] !== i + 1 || r[1] !== epoch || r[2] !== token ||
              r[4] < 1 || r[4] > 5 || !targets.includes(r[6]) || r[18] || r[19])
            throw Error('invalid-record');
        }
        if (rows.length < records.length || records.some((r, i) => !same(r, rows[i])))
          throw Error('retained-record-changed');
        records = rows; // Replace retained snapshot; repeated reads never append.
      } catch (error) { invalidate(error.message); }
      return report();
    }
    function arm() {
      if (disposed || active) throw Error('return observation unavailable or already armed');
      const ex = getExports();
      for (const n of ['configure_committed_returns','committed_return_status','committed_return_field'])
        if (typeof ex?.[n] !== 'function') throw Error('unsupported committed-return exports');
      const current = status(ex);
      if (current[6] !== 0) throw Error('committed-return epoch already owned');
      const serial = (serials.get(endpoint) || 0) + 1;
      if (serial > 65535 || current[4] === 0xffffffff) throw Error('incarnation-or-epoch-exhausted');
      if (getExports() !== ex) throw Error('instance-replaced');
      serials.set(endpoint, serial);
      token = endpoint * 65536 + serial;
      epoch = current[4] + 1; owned = ex;
      before = after = null; records = []; validity = 'valid'; reason = null;
      try { ex.configure_committed_returns(token, ...targets, 1); }
      catch (error) { invalidate(error.message); throw error; }
      active = true;
      return read();
    }
    function stop(why = 'explicit-stop') {
      if (active) read();
      // Check the actual instance AND current epoch before mutating anything.
      // An invalid epoch may still be ours; replacement/foreign epochs are not.
      try {
        if (owned && getExports() === owned) {
          const s = status(owned);
          if (s[4] === epoch && s[5] === token && s[6] === 1)
            owned.configure_committed_returns(token, ...targets, 0);
        }
      } catch (error) { invalidate(error.message); }
      active = false;
      if (validity !== 'invalid') reason = why;
      return report();
    }
    return {arm, read, report, stop, invalidate,
      dispose() { stop('worker-retired'); disposed = true; }};
  }
  return {create};
});

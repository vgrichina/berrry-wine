(function() {
'use strict';
// The only reasons a snapshot save may refuse: state that is not hermetic --
// it lives outside the saved process tree or runs on wall time. Everything
// else a run holds is data (saved), settled before the save point (a part's
// settle, which waits for a hermetic operation to finish however long it
// takes), or an invariant break (thrown, never a refusal).
//
// A part, quiesce hook or Worker snapshotSaved reason builds its refusal with
// nonHermetic(key, detail); registry.quiesce and the session throw on any
// other reason. test/test-snapshot-refusal-allowlist.js checks statically
// that no other refusal string is returned anywhere.
const ALLOWLIST = Object.freeze({
  'vlan-room': 'a virtual LAN wire attached to a room: the room peers are outside the snapshot',
  'real-ticks': '--real-ticks: the clock is wall time',
  'control-lease': 'an external control client\'s guarded input ticket: its lease and wall deadline are outside the snapshot',
  'named-event-peer': 'a named event shared with a process outside the saved tree',
  'network-wait': 'a network wait (yield 8): the peer is outside the snapshot',
  'wall-clock-observer': 'a diagnostic observer armed on a wall-clock deadline',
});

const TAG = 'not hermetic';
const nonHermetic = (key, detail) => {
  if (!Object.prototype.hasOwnProperty.call(ALLOWLIST, key)) throw new Error(`snapshot: '${key}' is not an allowlisted refusal`);
  return `${TAG} (${key}): ${detail}`;
};
// The allowlist key a reason carries (a child's or a Worker's reason may be
// prefixed by where it came from), or null.
const keyOf = reason => {
  const m = typeof reason === 'string' && /not hermetic \(([a-z-]+)\): /.exec(reason);
  return m && Object.prototype.hasOwnProperty.call(ALLOWLIST, m[1]) ? m[1] : null;
};
// A refusal that is not allowlisted is a bug in the part that returned it.
const assertAllowed = (where, reason) => {
  if (reason && !keyOf(reason))
    throw new Error(`snapshot invariant: ${where} refused for a reason that is not an allowlisted non-hermetic state: ${reason}`);
  return reason || null;
};
// An invariant break at a save point: fail fast.
const invariant = what => { throw new Error(`snapshot invariant: ${what}`); };

// A settle waits for a hermetic operation however long it takes; a real hang
// is made visible by one log line per 10 s: watch(detail) each poll.
const settleWatch = (what, log = m => console.error(m), everyMs = 10000) => {
  const t0 = Date.now();
  let next = t0 + everyMs;
  return detail => {
    const now = Date.now();
    if (now < next) return;
    next = now + everyMs;
    log(`[snapshot] settle still waiting on ${detail || what} after ${Math.round((now - t0) / 1000)}s`);
  };
};

if (typeof module !== 'undefined' && module.exports) module.exports = { ALLOWLIST, nonHermetic, keyOf, assertAllowed, invariant, settleWatch };
else globalThis.SnapshotRefusals = { ALLOWLIST, nonHermetic, keyOf, assertAllowed, invariant, settleWatch };

})();

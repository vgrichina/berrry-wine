'use strict';
// lib/com-ids.js -- where cross-process COM draws its opaque identities.
//
//   tl;dr
//   const ids = require('./com-ids');
//   ids.hex(16)            // 32 hex chars: an IPID, ticket, lease token, ...
//   ids.state()            // snapshot: seeds the stream on first use, then
//   ids.restore(state)     //   saves/restores its position (plain JSON)
//   ids.seedFromEntropy(role)  // --entropy-seed: this thread's stream is
//                          //   seeded from WINE_ENTROPY_SEED and its role
//
// Ordinarily every identity is randomBytes. The first snapshot that saves a
// COM holder (an authority's namespace, a runtime's exports) switches this
// thread to a counter stream (sha256 of seed:counter), so every identity
// drawn after the save point -- OXIDs, OIDs, IPIDs, tickets, lease tokens,
// object keys -- is the same in the run that continues and in a restored
// tree. Identities drawn before it were random and are saved as data.
// One instance per thread: the desktop authority Worker and each guest
// process's main thread each have their own stream and save their own.
//
// Under --entropy-seed (WINE_ENTROPY_SEED, test/run.js) every boot draws the
// same identities from the first one on: each thread that draws them calls
// seedFromEntropy(role) before its first draw (the desktop authority, each
// process's main thread, each guest-thread Worker's COM runtime), so its
// stream is the counter stream over seed+role. Distinct roles keep the
// threads' identities distinct. A random draw before the seed is a fault.
const { randomBytes, createHash } = require('node:crypto');
const SEED = 'wine-assembly snapshot com-ids v1';
let stream = null, randomDraws = 0;
function bytes(n) {
  if (!stream) { randomDraws++; return randomBytes(n); }
  const out = Buffer.alloc(n);
  for (let at = 0; at < n; at += 32)
    createHash('sha256').update(`${stream.seed}:${stream.counter++}`).digest().copy(out, at, 0, Math.min(32, n - at));
  return out;
}
const hex = n => bytes(n).toString('hex');
function state() {
  if (!stream) stream = { seed: SEED, counter: 0 };
  return { seed: stream.seed, counter: stream.counter };
}
function restore(saved) {
  if (!saved || typeof saved.seed !== 'string' || !Number.isSafeInteger(saved.counter)) throw new Error('com-ids: bad state');
  stream = { seed: saved.seed, counter: saved.counter };
}
function seedFromEntropy(role) {
  const value = typeof process !== 'undefined' && process.env ? process.env.WINE_ENTROPY_SEED : undefined;
  if (value === undefined || value === '' || stream) return false;
  if (randomDraws) throw new Error(`com-ids: ${randomDraws} random identities drawn before the entropy seed (${role})`);
  stream = { seed: `${SEED}:entropy ${value}:${role}`, counter: 0 };
  return true;
}
module.exports = { bytes, hex, state, restore, seedFromEntropy };

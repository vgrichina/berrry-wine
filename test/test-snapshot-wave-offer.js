'use strict';
// test-snapshot-wave-offer.js -- a wave callback offer to a guest-thread
// Worker is settled, then saved as data, never refused.
//
//   tl;dr
//   - settle waits while an offer's reply is in flight (link._pending), with
//     no bound, and quiesce meanwhile is an invariant break (thrown);
//   - an offer left open after its reply (ambiguous: the reply timed out, or
//     faulted) is saved by registration handle and token, and restored onto
//     the adopted link against the registration the Worker re-announced, so
//     the restored pump re-offers the SAME token.
const assert = require('node:assert/strict');
const { GuestThreadHost } = require('../lib/guest-thread-host');

const registration = Object.freeze({ handle: 0x51, generation: 3, callback: 0x401000, instance: 7, kind: 'wave' });
const link = extra => Object.assign({ _pending: new Map(), waveRegistrations: new Map([[0x51, registration]]),
  midiRegistrations: new Map(), worker: {}, _stopping: false, _stopped: false, _writerAmbiguous: false }, extra);
const host = extra => Object.assign(Object.create(GuestThreadHost.prototype), {
  _stopped: false, _startingLinks: new Set(), _retirementLinks: null, _nestedWaitActive: 0,
  _localSendFrames: [], _localSendWaits: { rootSend: null }, _localLink: null, threadLinks: new Map(), slotTid: new Map(),
}, extra);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  // A reply in flight: settle waits for it.
  const offer = { token: 9, signature: 'wave:81:3:4198400:7:4096:0', worker: {}, registration, pending: true };
  const L = link({ _waveOffer: offer });
  L._pending.set(5, {});
  const h = host({ threadLinks: new Map([[1, L]]) });
  let settled = false;
  h.snapshotSettle().then(() => { settled = true; });
  await sleep(30);
  assert.equal(settled, false, 'settle waits for the offer reply');
  assert.throws(() => h.snapshotQuiesce(), /snapshot invariant: Worker slot 1 has a command in flight after settle/);
  // The reply comes back ambiguous: the offer stays open, its reply is in.
  L._pending.delete(5); offer.pending = false;
  await sleep(10);
  assert.equal(settled, true);
  assert.equal(h.snapshotQuiesce(), null, 'an answered open offer is data');

  // Saved by handle and token; restored onto the adopted link.
  const saved = h._waveOfferOut(L);
  assert.deepEqual(saved, { token: 9, signature: offer.signature, handle: 0x51, kind: 'wave' });
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), saved, 'plain data');
  const R = link({ worker: { restored: true } });
  const hr = host({ threadLinks: new Map([[1, R]]) });
  hr._waveOfferIn(R, saved);
  assert.equal(R._waveOffer.token, 9);
  assert.equal(R._waveOffer.signature, offer.signature);
  assert.equal(R._waveOffer.registration, registration, 'the re-announced registration object');
  assert.equal(R._waveOffer.worker, R.worker);
  assert.throws(() => hr._waveOfferIn(link({ waveRegistrations: new Map() }), saved), /unknown wave registration 81/);
  hr._waveOfferIn(R, null);
  console.log('PASS a wave callback offer settles, then saves and restores as data');
})().catch(error => { console.error(error); process.exit(1); });

#!/usr/bin/env node
'use strict';
// A guest Worker sends DirectSound volume and pan (voice_set_volume_db,
// voice_set_volume_linear, voice_set_pan) in its fire-and-forget batch instead
// of a blocking round trip. The page still applies each one, in order, before
// the next blocking call from the same thread is served, so everything the
// guest can observe sees the same sequence. voice_set_freq stays blocking: it
// re-bases the guest-clock play cursor at the moment it runs.
const assert = require('node:assert/strict');
const RPC = require('../lib/guest-rpc');
const { sigs } = require('../lib/host-import-sigs.generated.json');

const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const log = [];
const host = {
  voice_set_volume_db: (id, cB) => { log.push(['db', id, cB]); },
  voice_set_volume_linear: (id, v) => { log.push(['lin', id, v]); },
  voice_set_pan: (id, cB) => { log.push(['pan', id, cB]); },
  voice_set_freq: (id, hz) => { log.push(['freq', id, hz]); },
  voice_is_playing: (id) => { log.push(['playing', id]); return 1; },
};
const broker = RPC.createMainBroker(memory, host, sigs, { countCalls: true });
const posted = [];
const serve = (msg) => {
  posted.push(msg.t);
  if (msg.t === 'rpc') broker.serveRpc(msg.slot);
  else if (msg.t === 'calls') broker.serveCalls(msg);
  else if (msg.t === 'call') broker.serveCall(msg);
};
const w = RPC.createWorkerImports(memory, sigs, serve, { slot: 3 });
const wh = w.imports.host;
const served = (name) => (broker.stats().calls.find(c => c.slot === 3 && c.name === name) || {}).count || 0;

wh.voice_set_volume_db(7, -3000);
wh.voice_set_pan(7, 2500);
wh.voice_set_volume_linear(8, 40000);
assert.deepEqual(posted.filter(t => t === 'rpc'), [], 'no blocking round trip for volume/pan');
assert.equal(w.stats.async, 3);
assert.equal(w.stats.sync, 0);

// The next blocking call flushes them ahead of itself, in order.
assert.equal(wh.voice_is_playing(7), 1);
assert.deepEqual(log, [['db', 7, -3000], ['pan', 7, 2500], ['lin', 8, 40000], ['playing', 7]]);
assert.deepEqual(posted, ['calls', 'rpc']);
assert.equal(served('voice_is_playing'), 1);
assert.equal(served('voice_set_volume_db'), 0, 'not a blocking call');

// voice_set_freq is still answered before the guest continues.
log.length = 0;
wh.voice_set_freq(7, 22050);
assert.deepEqual(log, [['freq', 7, 22050]], 'frequency applied synchronously');
assert.equal(posted[posted.length - 1], 'rpc');

console.log('PASS test-worker-voice-level-async');

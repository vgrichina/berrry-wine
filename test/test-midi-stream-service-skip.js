#!/usr/bin/env node
'use strict';

// timeGetTime calls midi_stream_service on every call. In Worker mode that was
// a blocking page round trip even with no MIDI stream open: ~39% of Heroes
// III's main Worker while walking a hero (scratch/runs/20261207-h3-walk-profile).
// The page now publishes each slot's open-stream count (MIDI_STREAMS) after
// every midi_* import, and a Worker skips the call only on a published zero.
// Checks: unpublished asks; zero skips; an open on ANOTHER slot sharing the
// table re-arms this slot before the opener is released; close disarms;
// a table without the counter never skips; the real audio host's counter.

const assert = require('assert/strict');
const RPC = require('../lib/guest-rpc');

const memory = { buffer: new SharedArrayBuffer(8192 * 65536) };
const sigs = {
  midi_stream_open: { params: ['i32', 'i32', 'i32', 'i32'], results: ['i32'] },
  midi_stream_control: { params: ['i32', 'i32', 'i32'], results: ['i32'] },
  midi_stream_service: { params: ['i32'], results: [] },
  fs_get_file_size: { params: ['i32'], results: ['i32'] },
};

function harness(withCounter, slots) {
  const open = new Set();
  let next = 1, served = 0;
  const table = {
    midi_stream_open: () => { const h = next++; open.add(h); return h; },
    midi_stream_control: (h, op) => { if (op === 0) open.delete(h); return 0; },
    midi_stream_service: () => { served++; },
    fs_get_file_size: h => h + 1,
  };
  if (withCounter) Object.defineProperty(table, 'midiStreamsOpen', { enumerable: false, value: () => open.size });
  const broker = RPC.createMainBroker(memory, table, sigs);
  const workers = slots.map(slot => RPC.createWorkerImports(memory, sigs, msg => {
    assert.equal(msg.t, 'rpc');
    broker.serveRpc(msg.slot);
  }, { slot }));
  return { workers, served: () => served };
}

{
  const { workers: [a, b], served } = harness(true, [5, 6]);
  a.imports.host.midi_stream_service(10);
  assert.equal(served(), 1, 'a slot the page has never published asks the page');
  a.imports.host.midi_stream_service(11);
  assert.equal(served(), 1, 'after a published zero the call stays in the Worker');
  assert.equal(a.stats.local, 1);

  b.imports.host.fs_get_file_size(1);            // slot 6 now published (zero)
  const h = a.imports.host.midi_stream_open(0, 0, 0, 0);
  b.imports.host.midi_stream_service(12);
  assert.equal(served(), 2, 'an open on a sibling slot re-arms every slot sharing the table');
  a.imports.host.midi_stream_service(13);
  assert.equal(served(), 3, 'the opener services its open stream');

  a.imports.host.midi_stream_control(h, 0, 14);  // close
  a.imports.host.midi_stream_service(15);
  b.imports.host.midi_stream_service(16);
  assert.equal(served(), 3, 'closing the last stream lets every slot skip again');
  console.log('PASS  Worker skips midi_stream_service only on a published zero, re-armed by any open');
}

{
  const { workers: [c], served } = harness(false, [7]);
  for (let i = 0; i < 3; i++) c.imports.host.midi_stream_service(i);
  assert.equal(served(), 3, 'a host table without the counter is always asked');
  console.log('PASS  host tables without midiStreamsOpen keep the round trip');
}

{
  const { createAudioHost } = require('../lib/host-audio');
  const audio = createAudioHost({}, { readStr: () => '', readStrW: () => '', getHost: () => ({}) });
  const im = audio.imports;
  assert.equal(typeof im.midiStreamsOpen, 'function');
  assert.ok(!Object.keys(im).includes('midiStreamsOpen'), 'the counter is not enumerable, so never an import');
  assert.equal(im.midiStreamsOpen(), 0);
  const out = im.midi_out_open(0, 0, 0, 0);
  assert.ok(out > 0);
  assert.equal(im.midiStreamsOpen(), 0, 'a plain MIDI out handle is not a stream');
  const s = im.midi_stream_open(0, 0, 0, 0);
  assert.ok(s > 0);
  assert.equal(im.midiStreamsOpen(), 1);
  assert.equal(im.midi_stream_control(s, 0, 0), 0);
  assert.equal(im.midiStreamsOpen(), 0, 'midiStreamClose retires the stream');
  console.log('PASS  audio host counts open MIDI streams');
}

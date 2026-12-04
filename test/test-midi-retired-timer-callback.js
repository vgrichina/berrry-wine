#!/usr/bin/env node
'use strict';
// Host-import integration only: no compiled guest, browser or audio output.
const assert = require('node:assert/strict');
const { createAudioHost } = require('../lib/host-audio');

function run() {
  let now = 0, next = 1;
  const pending = new Map(), cancelled = new Map();
  const add = (fn, ms, repeat) => {
    const id = next++;
    pending.set(id, { fn, due: now + ms, repeat });
    return id;
  };
  const clear = id => {
    if (pending.has(id)) cancelled.set(id, pending.get(id));
    pending.delete(id);
  };
  const timers = {
    setTimeout: (fn, ms) => add(fn, ms, 0), clearTimeout: clear,
    setInterval: (fn, ms) => add(fn, ms, ms), clearInterval: clear,
  };
  const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const oscillators = [];
  const node = () => ({ disconnects: 0, connect(n) { return n; }, disconnect() { this.disconnects++; } });
  const ac = {
    get currentTime() { return 10 + now / 1000; }, state: 'running', sampleRate: 44100,
    destination: node(),
    createGain() { return Object.assign(node(), { gain: param() }); },
    createOscillator() {
      const n = Object.assign(node(), { frequency: param(), starts: [], stops: [],
        start(t) { this.starts.push(t); }, stop(t) { this.stops.push(t); } });
      oscillators.push(n); return n;
    },
  };
  function advance(ms) {
    const end = now + ms;
    let ticks = 0;
    for (;;) {
      const entry = [...pending].filter(([, t]) => t.due <= end)
        .sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
      if (!entry) break;
      assert(++ticks < 100, 'bounded deterministic timer pump');
      const [id, timer] = entry;
      now = timer.due;
      if (timer.repeat) timer.due += timer.repeat; else pending.delete(id);
      timer.fn();
    }
    now = end;
  }
  // Format 0, 96 ticks/quarter: exactly 12 track bytes, one 500ms note.
  const score = Buffer.from([
    0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,0,96,
    0x4d,0x54,0x72,0x6b,0,0,0,12,
    0,0x90,60,100,96,0x80,60,0,0,0xff,0x2f,0,
  ]);
  const originalScore = Buffer.from(score);
  const memory = new ArrayBuffer(4096), bytes = new Uint8Array(memory), dv = new DataView(memory);
  const write = (p, s) => { bytes.set(Buffer.from(s + '\0'), p); return p; };
  const read = p => { let s = ''; while (bytes[p]) s += String.fromCharCode(bytes[p++]); return s; };
  const posted = [];
  const ctx = { getMemory: () => memory, midiBackend: 'oscillator' };
  let host;
  const audio = createAudioHost(ctx, {
    readStr: read, readStrW: read,
    readVfsFile: name => name === 'retired.mid' ? score : null,
    readVfsFileAsync: () => Promise.resolve(null),
    profileNow: () => 0, profileEvent() {}, timers, getHost: () => host,
  });
  host = { ...audio.imports, post_window_message: (...args) => { posted.push(args); return 1; } };
  // Same context injection used by test-snapshot-audio-graph.js. Scheduling
  // and cancellation themselves are driven exclusively by production imports.
  ctx._voices._ac = ac; ctx._audioCtx = ac;
  const HWND = 0x1234, PARMS = 512, STATUS = 768;
  let id = 0;
  const command = (op, flags = 0, p = 0) => assert.equal(host.mci_command(id, op, flags, p), 0);
  function status(item, expected) {
    bytes.fill(0xa5, STATUS, STATUS + 32);
    dv.setUint32(STATUS + 8, item, true);
    const wanted = Buffer.from(bytes.slice(STATUS, STATUS + 32));
    wanted.writeUInt32LE(expected, 4);
    command(0x814, 0x100, STATUS);
    assert.deepEqual(Buffer.from(bytes.slice(STATUS, STATUS + 32)), wanted, 'status and complete output guards');
  }
  const completion = () => {
    const found = [...pending].filter(([, t]) => !t.repeat);
    assert.equal(found.length, 1, 'one completion timeout, separate from scheduler');
    assert.equal(found[0][1].due - now, 600, '500ms score plus existing 100ms grace');
    return found[0];
  };
  try {
    id = host.mci_open(write(256, 'sequencer'), write(288, 'retired.mid'), 0x2000);
    assert(id > 0);
    bytes.fill(0x6d, PARMS, PARMS + 32); dv.setUint32(PARMS, HWND, true);
    const parameters = Buffer.from(bytes.slice(PARMS, PARMS + 32));
    command(0x806, 1, PARMS);
    const [oldId, oldTimer] = completion();
    assert.equal(oscillators.length, 1, 'production oscillator scheduling ran');
    advance(250); status(2, 250); status(4, 526);
    command(0x808);
    assert.equal(cancelled.get(oldId), oldTimer, 'STOP cancelled the retained completion');
    assert.deepEqual(posted, [[HWND, 0x3b9, 4, id]], 'old play aborted once');
    command(0x806, 1, PARMS);
    const [newId, newTimer] = completion();
    assert.notEqual(newId, oldId);
    assert.equal(oscillators.length, 2, 'replacement really scheduled a note');
    advance(350); // Old completion horizon; replacement has 250ms remaining.
    status(2, 350); status(4, 526);
    const before = oscillators.map(n => [n.stops.slice(), n.disconnects]);
    oldTimer.fn(); // Deliberately invoke an already cancelled callback.
    assert.deepEqual(posted, [[HWND, 0x3b9, 4, id]], 'retired callback cannot notify replacement');
    status(2, 350); status(4, 526);
    assert.equal(pending.get(newId), newTimer, 'replacement completion remains armed');
    assert.deepEqual(oscillators.map(n => [n.stops.slice(), n.disconnects]), before, 'replacement audio nodes untouched');
    advance(249); status(4, 526);
    assert.equal(posted.length, 1, 'no early replacement notification');
    advance(1); status(2, 500); status(4, 525);
    const expected = [[HWND, 0x3b9, 4, id], [HWND, 0x3b9, 1, id]];
    assert.deepEqual(posted, expected, 'replacement completes successfully exactly once');
    oldTimer.fn(); newTimer.fn(); advance(2000);
    status(2, 500); status(4, 525);
    assert.deepEqual(posted, expected, 'repeated retired callbacks cannot duplicate completion');
    assert.deepEqual(Buffer.from(bytes.slice(PARMS, PARMS + 32)), parameters, 'complete play input unchanged');
    assert.deepEqual(score, originalScore, 'authored score unchanged');
    assert.equal(pending.size, 0, 'all sequencer timers retired');
    console.log('PASS host MIDI cancelled completion is inert after replay; replacement SUCCESSFUL exactly once');
  } finally {
    if (id) command(0x804);
    ctx.stopAudio();
    assert.equal(ctx._mci.devices.size, 0);
    assert.equal(ctx._mci.aliases.size, 0);
    assert.equal(pending.size, 0, 'cleanup leaves no fake timers');
  }
}
run();

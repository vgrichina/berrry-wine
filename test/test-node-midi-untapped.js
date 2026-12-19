#!/usr/bin/env node
'use strict';
// A run nobody records must not synthesise MIDI PCM: Heroes II headless spent
// 12 of its 20 CPU seconds there. pump(t, {pcm:false}) keeps the clock and note
// lifetimes of a rendering pump, and a recording that starts mid-note sounds
// like one that was running all along.
const assert = require('node:assert/strict');
const { createNodeMidiReceiver } = require('../lib/tinysynth-offline');

const play = r => {
  r.send([0xc0, 0], 0);
  r.send([0x90, 60, 100], 0.1);
  r.send([0x90, 64, 100], 0.1);
  r.send([0x99, 38, 110], 0.1);
};
const lives = r => r.state.notes.map(n => [n.ch, n.note, n.release]);
const silent = createNodeMidiReceiver(), heard = createNodeMidiReceiver();
play(silent); play(heard);
for (let t = 0.05; t < 6; t += 0.05) {
  if (Math.abs(t - 1) < 0.001) for (const r of [silent, heard]) r.send([0x80, 64, 0], 1);
  assert.deepEqual(silent.pump(t, { pcm: false }), [], 'an unheard pump makes no packets');
  heard.pump(t);
  assert.deepEqual(lives(silent), lives(heard), `same live notes at ${t.toFixed(2)}`);
  assert.equal(silent.state.frame, heard.state.frame);
}
assert.deepEqual(lives(silent), [[0, 60, null]], 'the held note is still live');
assert(silent.state.notes.every(n => !n.render) && !silent.state.ambience, 'no DSP state kept');

// Recording starts now, in the middle of the held note.
const level = packets => {
  const b = Buffer.concat(packets.map(p => p.bytes));
  let sum = 0;
  for (let i = 0; i < b.length; i += 2) sum += b.readInt16LE(i) ** 2;
  return Math.sqrt(sum / (b.length / 2));
};
const late = level(silent.pump(6.5)), always = level(heard.pump(6.5));
assert(always > 0, 'the reference is audible');
assert(Math.abs(late / always - 1) < 0.1, `late start level ${late} vs ${always}`);

// The host asks for PCM only while something is recording.
const source = require('node:fs').readFileSync(require.resolve('../lib/host-audio.js'), 'utf8');
assert.match(source, /receiver\.pump\([^;]*\{ pcm: !!tap \}\)/);
console.log('PASS untapped Node MIDI: no synthesis, same note lifetimes, late recording matches');

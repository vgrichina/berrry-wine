#!/usr/bin/env node
'use strict';

// Games that save only from their own Quit (`saveOnQuit`) make the browser ask
// before the page closes; a player who stays is told how to save. Every other
// app closes without a question.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { confirmPageClose } = require('../lib/browser-shell.js');
const { APPS } = require('../lib/apps.js');

const ROOT = path.join(__dirname, '..');
const event = () => ({ prevented: false, preventDefault() { this.prevented = true; } });
const ask = (apps, notes) => {
  const e = event();
  return [confirmPageClose(e, apps, text => notes.push(text)), e.prevented];
};
const settle = () => new Promise(resolve => setTimeout(resolve, 350));

(async () => {
  const notes = [];
  const game = { saveOnQuit: 'quit first', wine: {} };
  assert.deepStrictEqual(ask([], notes), [false, false], 'nothing runs: no question');
  assert.deepStrictEqual(ask([{ saveOnQuit: null, wine: {} }], notes), [false, false], 'other apps: no question');
  assert.deepStrictEqual(ask([{ ...game, wine: { _stopped: true } }], notes), [false, false], 'a game that ended: no question');

  const running = [{ saveOnQuit: null, wine: {} }, game];
  assert.deepStrictEqual(ask(running, notes), [true, true], 'the game runs beside another app: ask');
  assert.deepStrictEqual(notes, [], 'the tip waits until the question is answered');
  await settle();
  assert.deepStrictEqual(notes, ['quit first'], 'staying shows how to save');

  ask(running, notes);
  running.pop();
  await settle();
  assert.strictEqual(notes.length, 1, 'no tip for a game that has ended meanwhile');

  for (const id of ['maldita_castilla', 'curse_of_issyos', 'gaurodan']) {
    assert(/Quit/.test(APPS[id].saveOnQuit), `${id} asks before closing`);
  }
  assert(!APPS.hydorah.saveOnQuit, 'Hydorah saves as it goes');
  assert(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    .includes("addEventListener('beforeunload', event => shell.confirmPageClose(event))"));
  console.log('PASS  page close asks only for games that save from their own Quit');
})();

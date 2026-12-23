'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {observeGameplay} = require('../tools/mdk2-gameplay-observation.cjs');
const ready = {source: 'original-mdk2-menu-state', file: 'l1', scheme: 'game',
  loadFlag: 0, pending: null, freeze: null, playdemo: null, showmenu: 0};
// Execute the actual serialized caller, including the observed load1/pending
// pair. A payload that would read an unmapped player must never be reached.
const serialized = vm.runInNewContext('(' + observeGameplay.toString() + ')');
for (const read of [observeGameplay, serialized]) {
  for (const kind of ['player', 'stage']) {
    let payloads = 0;
    for (const patch of [{loadFlag: 1, pending: 'game'}, {file: 'startscreen'},
      {scheme: 'title'}, {loadFlag: undefined}, {pending: undefined},
      {freeze: 1}, {playdemo: 1}, {showmenu: 1}, {showmenu: undefined}]) {
      const menu = {...ready, ...patch};
      const result = read(() => menu, () => {payloads++; throw Error('unmapped player');}, kind);
      assert.equal(result.gameplayPending, true);
      assert.equal(result.menu, menu);
    }
    assert.equal(payloads, 0);
    const order = [];
    const value = {position: [0, 124, 0.029], hp: 100};
    assert.equal(read(() => {order.push('menu'); return ready;}, () => {
      order.push('payload'); payloads++; return value;
    }, kind), value);
    assert.deepEqual(order, ['menu', 'payload']);
    assert.equal(payloads, 1);
    assert.throws(() => read(() => ready, () => {throw Error('stale player');}, kind), /stale player/);
    assert.throws(() => read(() => {throw Error('menu layout');}, () => value, kind), /menu layout/);
    assert.throws(() => read(() => ({...ready, source: 'foreign'}), () => value, kind), /unverified/);
  }
}
assert.throws(() => observeGameplay(() => ready, () => null, 'menu'), /invalid/);
console.log('PASS MDK2 gameplay readiness, loading refusal, same-turn serialization and failure propagation');

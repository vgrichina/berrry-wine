'use strict';

// Run the broad suite's actual named-object fixture against isolated, authored
// manager variants. No require-cache replacement or production file mutation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');

const managerPath = path.resolve(__dirname, '../lib/thread-manager.js');
const testPath = path.join(__dirname, 'test-thread-manager.js');
const start = 'const namedEventTm = makeThreadManager();';
const end = 'const sharedNamespaceTm = makeThreadManager();';

function fixture(source = fs.readFileSync(testPath, 'utf8')) {
  const a = source.indexOf(start), b = source.indexOf(end);
  assert(a >= 0 && b > a, 'bounded named-object fixture found');
  return source.slice(a, b);
}

function manager(source, mutation = '') {
  const isolated = new Module(managerPath, module);
  isolated.filename = managerPath;
  isolated.paths = Module._nodeModulePaths(path.dirname(managerPath));
  isolated._compile(source + '\n' + mutation, managerPath);
  return isolated.exports.ThreadManager;
}

function runFixture(ThreadManager, source = fixture()) {
  const makeThreadManager = () => {
    const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    const tm = new ThreadManager({}, memory, { exports: { get_sync_table: () => 0,
      get_heap_ptr: () => 0, set_heap_ptr: () => {} } }, () => ({ host: {} }), {});
    tm._log = () => {};
    return tm;
  };
  new vm.Script(source, { filename: testPath }).runInNewContext(
    { assert, makeThreadManager }, { timeout: 1000 });
}

const controls = [
  ['event-alias-separate-object', `
    const open = ThreadManager.prototype.openEvent;
    ThreadManager.prototype.openEvent = function(name) {
      const h = open.call(this, name);
      return h && h !== 0x80000000 ? this.createEvent(false, false) : h;
    };`, /distinct aliases share the signaled event/],
  ['closed-alias-still-valid', `
    ThreadManager.prototype.closeSyncHandle = function() { return true; };`, /double event alias close fails/],
  ['early-name-deletion', `
    const close = ThreadManager.prototype.closeSyncHandle;
    ThreadManager.prototype.closeSyncHandle = function(h) {
      const result = close.call(this, h);
      if (result) this._namedSyncObjects.delete('StarcraftSetupEvent');
      return result;
    };`, /named object survives while other references remain/],
  ['retained-reference-leak', `
    const create = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const h = create.call(this, manual, initial, name);
      if (name && h && !(h >>> 31)) this._aliasSyncReference(h);
      return h;
    };`, /final event reference removes the name/],
  ['event-state-reset', `
    const create = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const h = create.call(this, manual, initial, name);
      if ((h >>> 31) && h !== 0x80000000)
        Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff) * 4 + 2, +!!initial);
      return h;
    };`, /preserves the original nonsignaled state/],
  ['event-auto-mode-reset', `
    const create = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const h = create.call(this, manual, initial, name);
      if ((h >>> 31) && h !== 0x80000000)
        Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff) * 4 + 3, +!!manual);
      return h;
    };`, /preserves the original auto-reset mode/],
  ['event-manual-mode-reset', `
    const create = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const h = create.call(this, manual, initial, name);
      if (name === 'ManualAliasEvent' && (h >>> 31))
        Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff) * 4 + 3, +!!manual);
      return h;
    };`, /preserves manual-reset state across all aliases/],
  ['semaphore-alias-separate-object', `
    const open = ThreadManager.prototype.openSemaphore;
    ThreadManager.prototype.openSemaphore = function(name) {
      const h = open.call(this, name);
      return h && h !== 0x80000000 ? this.createSemaphore(1, 2) : h;
    };`, /all named handles observe the same count/],
  ['semaphore-count-reset', `
    const create = ThreadManager.prototype.createSemaphore;
    ThreadManager.prototype.createSemaphore = function(initial, max, name) {
      const h = create.call(this, initial, max, name);
      if ((h >>> 31) && h !== 0x80000000 && initial >= 0)
        Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff) * 4 + 2, initial);
      return h;
    };`, /all named handles observe the same count/],
  ['semaphore-closed-alias-still-valid', `
    const close = ThreadManager.prototype.closeSyncHandle;
    ThreadManager.prototype.closeSyncHandle = function(h) {
      if (this._namedSyncObjects.has('DXBallInstanceSemaphore')) return true;
      return close.call(this, h);
    };`, /double semaphore alias close fails/],
  ['semaphore-early-name-deletion', `
    const close = ThreadManager.prototype.closeSyncHandle;
    ThreadManager.prototype.closeSyncHandle = function(h) {
      const result = close.call(this, h);
      if (result) this._namedSyncObjects.delete('DXBallInstanceSemaphore');
      return result;
    };`, /semaphore name survives creator close/],
  ['semaphore-retained-reference-leak', `
    const create = ThreadManager.prototype.createSemaphore;
    ThreadManager.prototype.createSemaphore = function(initial, max, name) {
      const h = create.call(this, initial, max, name);
      if (name && h && !(h >>> 31)) this._aliasSyncReference(h);
      return h;
    };`, /name disappears with the final reference/],
  ['semaphore-maximum-reset', `
    const create = ThreadManager.prototype.createSemaphore;
    ThreadManager.prototype.createSemaphore = function(initial, max, name) {
      const h = create.call(this, initial, max, name);
      if ((h >>> 31) && h !== 0x80000000 && max > 0)
        Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff) * 4 + 3, max);
      return h;
    };`, /retained maximum rejects an overflowing release/],
];

function run() {
  const source = fs.readFileSync(managerPath, 'utf8');
  const rows = [];
  runFixture(manager(source));
  console.log('PASS isolated original manager / repaired broad named-alias fixture');
  for (const [name, mutation, expected] of controls) {
    let failure;
    try { runFixture(manager(source, mutation)); } catch (error) { failure = error; }
    assert(failure && failure.code === 'ERR_ASSERTION', name + ' must cause a semantic assertion failure');
    assert.match(failure.message, expected, name + ' must fail its intended contract');
    rows.push({ name, code: failure.code, message: failure.message });
    console.log('PASS causal control ' + name + ': ' + failure.message.split('\n')[0]);
  }
  runFixture(manager(source));
  console.log('PASS fresh unmodified manager after all isolated controls');
  return rows;
}

module.exports = { fixture, manager, runFixture, run };
if (require.main === module) run();

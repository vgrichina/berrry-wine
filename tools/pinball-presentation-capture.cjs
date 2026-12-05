'use strict';
// Original CLI GDI observation and recorder shutdown. Publications are actual
// completed composites; screenshots and guest loop counts are not denominators.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const display = require('../lib/gdi-display-audit');
const {T_END} = require('./wasm-replay/log-format');

// Install through the maintained import adapter, without adding execution
// flags to an old snapshot's immutable run configuration. The caller supplies
// its authenticated original observer and present-frame module.
function observeOriginal(Renderer, displayApi, presentApi, emit) {
  let read = null, selected = null;
  const snapshot = presentApi.snapshot;
  presentApi.snapshot = function(instances, guestMs, logical, gdi) {
    return snapshot.call(this, instances, guestMs, logical, read ? read() : gdi);
  };
  return class extends Renderer {
    constructor(...args) {
      super(...args);
      if (selected) throw Error('ONE_DISPLAY_REQUIRED');
      selected = this;
    }
    static activate() {
      // Old host-part digests must validate before adding any observer state.
      // Boot publications are outside the restored capture scope.
      assert(selected && !read, 'activate once after normal restore');
      const restored = Object.getOwnPropertyDescriptor(selected, '_gdiDisplayAudit');
      if (restored) {
        assert.equal(restored.value.source, displayApi.SOURCE, 'restored observer source');
        assert(restored.configurable, 'restored observer must be configurable');
        delete selected._gdiDisplayAudit;
      }
      try { read = displayApi.install(selected, {
        instances: () => [selected.wasm?.exports].filter(Boolean), emit,
      }); } finally {
        // install() binds hooks to the live property. Preserve the normally
        // restored baseline, cursor, chain and pixels; only the hooks are new.
        if (restored) Object.defineProperty(selected, '_gdiDisplayAudit', restored);
      }
    }
    static publishCompletedBatch() {
      assert(read, 'normal restore must precede publication');
      selected.flushRepaint();
    }
  };
}

function publishRecorderBoundaries(recorder, publish) {
  const mark = recorder.mark;
  let previous = null;
  recorder.mark = function(kind, batch, ...args) {
    // The immutable original CLI does not composite in its default headless
    // mode. Drain its scheduled GDI repaint at the next completed batch top,
    // before observing that top's state. Never synthesize a publication on the
    // first restored top, idle polls, PNG requests, or individual GDI uploads.
    if (kind === 1) {
      if (previous !== null && batch > previous) publish();
      previous = batch;
    }
    return mark.call(this, kind, batch, ...args);
  };
  return recorder;
}

function presentationLedger(lines, from, to) {
  const parse = prefix => lines.filter(l => l.startsWith(prefix)).map(l => JSON.parse(l.slice(prefix.length)));
  const boundaries = parse('[replay-boundary] ');
  const endpoints = [from, to].map(batch => {
    const rows = boundaries.filter(r => r.batch === batch);
    assert.equal(rows.length, 1, 'one original observation at each WARP endpoint');
    return rows[0];
  });
  const a = endpoints[0], b = endpoints[1];
  const ledger = display.audit(parse('[gdi-display] '), a.presentation.gdiDisplay, b.presentation.gdiDisplay);
  assert.equal(ledger.mixed, 0, 'mixed graphics cannot qualify as GDI');
  assert(ledger.gdiDisplayChanges > 0, 'changed GDI publications required');
  const guestMilliseconds = b.guestMilliseconds - a.guestMilliseconds;
  assert(guestMilliseconds >= 8000 && guestMilliseconds <= 12000, '8–12 guest seconds required');
  return {endpoints, ...ledger, guestMilliseconds, presentedFrames: ledger.gdiDisplayChanges,
    denominator: display.SOURCE, logicalFrames: null};
}

function closedWriter(file, pid, from, to, {instances = 1, globals = null, memoryBytes = null} = {}) {
  const bytes = fs.readFileSync(file);
  assert(bytes.length >= 4 && bytes.readUInt32LE(bytes.length - 4) === T_END, 'END required before quit');
  const rows = fs.readFileSync(file+'.globals.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r => r.batch), [from, to], 'both exact endpoint states required');
  for (const r of rows) {
    assert.equal(r.rows.length, instances);
    assert(r.memoryBytes > 0 && r.memoryHash.length === 2);
    if (memoryBytes !== null) assert.equal(r.memoryBytes, memoryBytes);
    for (const i of r.rows) {
      assert(i.globals.length > 0);
      if (globals !== null) assert.equal(i.globals.length, globals);
    }
  }
  // Fail closed on a dead process, unreadable fd directory, or still-open
  // writer. END alone says nothing about whether the descriptor was closed.
  const links = fs.readdirSync('/proc/'+pid+'/fd').map(fd => {
    try { return fs.readlinkSync('/proc/'+pid+'/fd/'+fd); }
    catch(e) { if(e.code === 'ENOENT') return null; throw e; }
  });
  assert(!links.includes(file) && !links.includes(file+' (deleted)'), 'WARP writer still open');
  return {END:true, writerFdClosed:true, beforeQuit:true, pid, observedAt:new Date().toISOString(),
    endpoints:rows.map(r => ({batch:r.batch,memoryBytes:r.memoryBytes,memoryHash:r.memoryHash,
      instances:r.rows.length,globalsPerInstance:r.rows.map(i=>i.globals.length)}))};
}

async function drainBeforeQuit({file, pid, from, to, dimensions, send, record}) {
  const receipt = closedWriter(file, pid, from, to, dimensions);
  await record(receipt); // durable receipt precedes even sending ordinary quit
  const reply = await send('quit');
  assert.equal(reply.quitting, true, 'ordinary quit acknowledgement required');
  return {...receipt, ordinaryQuitACK:true};
}

function runtimeDeadline(stop, milliseconds = 600000) {
  assert(Number.isSafeInteger(milliseconds) && milliseconds > 0 && milliseconds <= 600000);
  const started = Date.now();
  const timer = setTimeout(() => stop({reason:'runtime-deadline',started,deadline:started+milliseconds}), milliseconds);
  return () => clearTimeout(timer);
}
module.exports = {observeOriginal, publishRecorderBoundaries, presentationLedger, closedWriter, drainBeforeQuit, runtimeDeadline};

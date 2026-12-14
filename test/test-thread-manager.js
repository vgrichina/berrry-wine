#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ThreadManager } = require('../lib/thread-manager');
const { readWatSourceClosure } = require('./wat-source-closure');

const handlersWat = readWatSourceClosure();
const headerWat = fs.readFileSync(path.join(__dirname, '..', 'src', '01-header.wat'), 'utf8');
assert(!handlersWat.includes('(call $host_log_i32 (i32.load offset=0 (global.get $reg_base)))'),
  'synchronization handlers must not cross to the host solely to print return values');
assert(headerWat.includes('(global $MAX_SYNC_OBJECTS i32 (i32.const 4096))'),
  'the WAT synchronization table must match the host manager capacity');

function makeThreadManager(opts) {
  return makeThreadManagerWithMemory(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }), opts);
}

function makeThreadManagerWithMemory(memory, opts) {
  const mainInstance = {
    exports: {
      get_sync_table: () => 0,
      get_heap_ptr: () => 0,
      set_heap_ptr: () => {},
    },
  };
  const tm = new ThreadManager({}, memory, mainInstance, () => ({ host: {} }), opts || {});
  tm._log = () => {};
  return tm;
}

const idTm = makeThreadManager();
const threadIdWa = 0x100;
const idView = new DataView(idTm.memory.buffer);
idView.setUint32(threadIdWa, 0xdeadbeef, true);
const idHandle = idTm.createThread(0x5000, 0, 0, 0, threadIdWa);
assert.strictEqual(idHandle, 0xE1000,
  'CreateThread still returns the independently allocated kernel handle');
assert.strictEqual(idView.getUint32(threadIdWa, true), 2,
  'lpThreadId receives the worker current_thread_id, not the kernel handle');
assert.notStrictEqual(idHandle, idView.getUint32(threadIdWa, true),
  'thread HANDLE and thread id remain distinct Win32 namespaces');

// Event APIs must reject stale and non-event handles without changing state.
{
  const events = makeThreadManager();
  const event = events.createEvent(true, false);
  const semaphore = events.createSemaphore(0, 2);
  for (const invalid of [0, 0x12345678, semaphore]) {
    assert.strictEqual(events.setEvent(invalid), 0, 'SetEvent rejects invalid object');
    assert.strictEqual(events.resetEvent(invalid), 0, 'ResetEvent rejects invalid object');
  }
  assert.strictEqual(events.setEvent(event), 1);
  assert.strictEqual(events.waitSingle(event, 0), 0);
  assert.strictEqual(events.waitSingle(event, 0), 0, 'manual reset stays signaled');
  assert.strictEqual(events.resetEvent(event), 1);
  assert.strictEqual(events.waitSingle(event, 0), 258);
  assert.strictEqual(events.closeEvent(semaphore), 0, 'typed close preserves other object types');
  assert.strictEqual(events.closeEvent(0x12345678), 0);
  assert.strictEqual(events.closeEvent(event), 1);
  assert.strictEqual(events.closeEvent(event), 0, 'double event close fails');
  assert.strictEqual(events.setEvent(event), 0, 'closed handle cannot be signaled');
  assert.strictEqual(events.resetEvent(event), 0, 'closed handle cannot be reset');
}

// Wait-any validates the whole set before its lowest-index acquisition.
{
  const waits = makeThreadManager();
  const a = waits.createEvent(false, true), b = waits.createEvent(false, true);
  const manual = waits.createEvent(true, true), closed = waits.createEvent(false, true);
  waits.closeSyncHandle(closed);
  const replacement = waits.createEvent(false, false);
  assert.notStrictEqual(replacement, closed, 'a recycled slot has a fresh identity');
  const ptr = 0x10000 - 8;
  const view = new Uint32Array(waits.memory.buffer);
  const many = (first, second, timeout = 0xFFFFFFFF) => {
    view[ptr >>> 2] = first; view[(ptr >>> 2) + 1] = second;
    return waits.waitMultiple(2, ptr, false, timeout);
  };
  for (const invalid of [0, 0x12345678, closed, a | 0x80000000]) {
    assert.strictEqual(many(a, invalid), 0xFFFFFFFF);
    assert.strictEqual(waits.waitSingle(a, 0), 0, 'invalid later handle leaves ready event unconsumed');
    waits.setEvent(a);
    assert.strictEqual(many(invalid, a), 0xFFFFFFFF);
    assert.strictEqual(waits.waitSingle(a, 0), 0);
    waits.setEvent(a);
  }
  assert.strictEqual(many(a, b), 0, 'both ready chooses lowest index');
  assert.strictEqual(waits.waitSingle(a, 0), 258, 'chosen auto event consumed once');
  assert.strictEqual(waits.waitSingle(b, 0), 0, 'higher ready event remains available');
  waits.setEvent(b);
  assert.strictEqual(many(a, b, 30), 1, 'finite ready wait chooses second');
  assert.strictEqual(many(a, b, 0), 258);
  assert.strictEqual(many(a, b), 65535, 'local no-ready wait retains scheduler sentinel');
  assert.strictEqual(many(a, manual), 1);
  assert.strictEqual(waits.waitSingle(manual, 0), 0, 'manual event remains signaled');
  const thread = waits.createThread(0x6000, 0, 0);
  const alias = waits.duplicateCurrentThread(2);
  assert(alias, 'thread alias exists');
  assert.strictEqual(many(a, alias, 0), 258, 'pending thread alias is valid but not ready');
  waits.terminateThread(thread, 0);
  assert.strictEqual(many(a, alias), 1, 'exited thread alias is ready');
  waits.closeSyncHandle(alias);
  waits.setEvent(a);
  assert.strictEqual(many(a, alias), 0xFFFFFFFF, 'closed alias cannot hide behind ready event');
  for (const [count, address] of [[0, ptr], [65, ptr], [2, ptr + 4], [2, ptr + 1], [2, -4]]) {
    assert.strictEqual(waits.waitMultiple(count, address, false, 0), 0xFFFFFFFF);
  }
  assert.strictEqual(waits.waitSingle(a, 0), 0, 'bad wait array never consumes event');
  const unaligned = new DataView(waits.memory.buffer);
  unaligned.setUint32(ptr - 1, a, true); unaligned.setUint32(ptr + 3, manual, true);
  assert.strictEqual(waits.waitMultiple(2, ptr - 1, false, -1), 1,
    'x86 handle arrays may be unaligned; read the actual bytes');
}
{
  const waits = makeThreadManager();
  waits.mainInstance.exports.get_process_id = () => 77;
  const event = waits.createEvent(false, true), ptr = 0x10000 - 8;
  const view = new Uint32Array(waits.memory.buffer, ptr, 2);
  view.set([event, 0xE2000 | 78]);
  assert.strictEqual(waits.waitMultiple(2, ptr, false, -1), 0xFFFFFFFF, 'foreign process id is invalid');
  assert.strictEqual(waits.waitSingle(event, 0), 0);
  view.set([event, 0xE2000 | 77]);
  assert.strictEqual(waits.waitMultiple(2, ptr, false, 0), 258, 'own live process is valid but unsignaled');
  view.set([event, 0xE40001]);
  waits.setEvent(event);
  waits.processCtl = () => -1;
  assert.strictEqual(waits.waitMultiple(2, ptr, false, -1), 0xFFFFFFFF, 'invalid child process prevalidated');
  assert.strictEqual(waits.waitSingle(event, 0), 0);
  const semaphore = waits.createSemaphore(1, 2);
  view.set([event, semaphore]);
  assert.strictEqual(waits.waitMultiple(2, ptr, false, -1), 1);
  assert.strictEqual(waits.waitSingle(semaphore, 0), 258, 'only one semaphore unit consumed');
}

const tm = makeThreadManager();
const handles = [];

for (let i = 0; i < tm._maxWorkerThreads; i++) {
  const handle = tm.createThread(0x1000 + i, 0, 0);
  assert(handle, `worker slot ${i + 1} should allocate`);
  handles.push(handle);
}

assert.strictEqual(tm.createThread(0x2000, 0, 0), 0, 'all pending slots should block another worker');
assert.deepStrictEqual(tm._pendingThreads.map(p => p.tid),
  Array.from({ length: tm._maxWorkerThreads }, (_, index) => index + 1));

for (const pending of tm._pendingThreads) {
  tm.threads.set(pending.handle, { tid: pending.tid, state: 'active' });
}
tm._pendingThreads = [];

assert.strictEqual(tm.createThread(0x3000, 0, 0), 0, 'all active slots should block another worker');

tm.threads.get(handles[0]).state = 'exited';
const reused = tm.createThread(0x4000, 0, 0);
assert(reused, 'an exited worker slot should be reusable');
assert.strictEqual(tm._pendingThreads[0].tid, 1, 'the first exited slot should be reused');
assert(!tm.threads.has(handles[0]), 'reused exited slot should drop old handle bookkeeping');

assert.strictEqual(tm.createThread(0x5000, 0, 0), 0, 'a pending reused slot still counts as occupied');

const suspendTm = makeThreadManager({ recordThreadEvents: true });
const suspendedHandle = suspendTm.createThread(0x6000, 0, 0, 0x4);
assert.strictEqual(suspendTm._pendingThreads[0].suspendCount, 1, 'CREATE_SUSPENDED is atomic with thread creation');
assert.strictEqual(suspendTm.suspendThread(suspendedHandle), 1, 'nested suspend returns the previous count');
assert.strictEqual(suspendTm._pendingThreads[0].suspendCount, 2, 'pending CREATE_SUSPENDED state survives until instantiation');
assert.strictEqual(suspendTm.resumeThread(suspendedHandle), 2, 'first resume returns two and leaves the thread suspended');
assert.strictEqual(suspendTm.resumeThread(suspendedHandle), 1, 'final resume returns one and makes the thread runnable');
assert.strictEqual(suspendTm.resumeThread(suspendedHandle), 0, 'resuming a running thread returns zero without underflow');
assert.strictEqual(suspendTm.suspendThread(0xdeadbeef), 0xFFFFFFFF, 'invalid suspend handle fails');
assert.strictEqual(suspendTm.resumeThread(0xdeadbeef), 0xFFFFFFFF, 'invalid resume handle fails');

const selfSuspendTm = makeThreadManager();
const selfSuspendHandle = selfSuspendTm.createThread(0x6080, 0, 0, 0);
selfSuspendTm._runningThreadHandle = selfSuspendHandle;
assert.strictEqual(selfSuspendTm.suspendThread(selfSuspendHandle), 0x80000000,
  'a worker self-suspend privately tags the zero previous count for the WAT dispatcher');
assert.strictEqual(selfSuspendTm._pendingThreads[0].suspendCount, 1,
  'self-suspend increments exactly once before the guest slice yields');
selfSuspendTm._runningThreadHandle = 0;
assert.strictEqual(selfSuspendTm.resumeThread(selfSuspendHandle), 1,
  'another thread observes and releases the ordinary Win32 suspend count');
assert(handlersWat.includes('(global.set $yield_reason (i32.const 11))'),
  'SuspendThread self-calls park the current guest slice before it can suspend again');

const duplicateTm = makeThreadManager();
assert.strictEqual(duplicateTm.getThreadPriority(0xfffffffe, 1), 0,
  'the main thread starts at THREAD_PRIORITY_NORMAL');
assert.strictEqual(duplicateTm.setThreadPriority(0xfffffffe, 2, 1), 1,
  'the current-thread pseudo handle sets main-thread priority');
const duplicatedMainA = duplicateTm.duplicateCurrentThread(1);
const duplicatedMainB = duplicateTm.duplicateCurrentThread(1);
assert(duplicatedMainA && duplicatedMainB && duplicatedMainA !== duplicatedMainB,
  'each DuplicateHandle call returns a distinct real current-thread handle');
assert.notStrictEqual(duplicatedMainA >>> 0, 0xfffffffe,
  'a duplicated current-thread handle must not preserve the contextual pseudo handle');
assert.strictEqual(duplicateTm.getThreadPriority(duplicatedMainA, 77), 2,
  'a durable duplicate observes the underlying main-thread priority');
assert.strictEqual(duplicateTm.setThreadPriority(duplicatedMainB, -1, 77), 1);
assert.strictEqual(duplicateTm.getThreadPriority(0xfffffffe, 1), -1,
  'pseudo and duplicated handles mutate one main-thread object');
assert.strictEqual(duplicateTm.suspendThread(duplicatedMainA), 0,
  'the first duplicated-handle suspend returns the previous main-thread count');
assert.strictEqual(duplicateTm.isMainThreadSuspended(), true,
  'a duplicated main-thread handle controls main scheduling state');
assert.strictEqual(duplicateTm.suspendThread(duplicatedMainB), 1,
  'duplicates share the underlying thread suspend count');
assert.strictEqual(duplicateTm.resumeThread(duplicatedMainA), 2);
assert.strictEqual(duplicateTm.resumeThread(duplicatedMainB), 1);
assert.strictEqual(duplicateTm.isMainThreadSuspended(), false);
assert.strictEqual(duplicateTm.getExitCodeThread(duplicatedMainA), 0x103,
  'GetExitCodeThread accepts duplicated main-thread handles');
assert.strictEqual(duplicateTm.closeSyncHandle(duplicatedMainA), true,
  'CloseHandle releases a duplicated thread-handle identity');
assert.strictEqual(duplicateTm.suspendThread(duplicatedMainA), 0xFFFFFFFF,
  'a closed duplicated thread handle is invalid');
assert.strictEqual(duplicateTm.suspendThread(duplicatedMainB), 0,
  'closing one duplicate leaves another handle to the same thread usable');
assert.strictEqual(duplicateTm.resumeThread(duplicatedMainB), 1);

duplicateTm.createThread(0x6200, 0, 0, 0);
const duplicatedWorker = duplicateTm.duplicateCurrentThread(2);
assert(duplicatedWorker, 'a worker can duplicate its own current-thread pseudo handle');
const priorityWorkerHandle = duplicateTm._pendingThreads[0].handle;
assert.strictEqual(duplicateTm.getThreadPriority(priorityWorkerHandle, 1), 0,
  'a newly created pending thread starts at THREAD_PRIORITY_NORMAL');
assert.strictEqual(duplicateTm.setThreadPriority(priorityWorkerHandle, 15, 1), 1,
  'a CreateThread handle can set priority before worker instantiation');
assert.strictEqual(duplicateTm.getThreadPriority(0xfffffffe, 2), 15,
  'the worker contextual pseudo handle resolves the same pending object');
assert.strictEqual(duplicateTm.getThreadPriority(duplicatedWorker, 1), 15,
  'a pending worker duplicate shares the retained priority');
assert.strictEqual(duplicateTm.getThreadPriority(0xdeadbeef, 1), 0x7fffffff,
  'an invalid handle returns THREAD_PRIORITY_ERROR_RETURN');
assert.strictEqual(duplicateTm.setThreadPriority(0xdeadbeef, 0, 1), 0,
  'an invalid handle cannot mutate thread-priority state');
assert.strictEqual(duplicateTm.suspendThread(duplicatedWorker), 0,
  'the duplicated worker handle shares its pending thread suspend state');
assert.strictEqual(duplicateTm._pendingThreads[0].suspendCount, 1);
assert.strictEqual(duplicateTm.resumeThread(duplicatedWorker), 1);

const pendingWaitTm = makeThreadManager();
const pendingWaitHandle = pendingWaitTm.createThread(0x6100, 0, 0, 0x4);
const pendingWaitEvent = pendingWaitTm.createEvent(false, false);
const pendingWaitHandlesWA = 0x100;
const pendingWaitMemory = new Int32Array(pendingWaitTm.memory.buffer);
pendingWaitMemory[pendingWaitHandlesWA >>> 2] = pendingWaitEvent;
pendingWaitMemory[(pendingWaitHandlesWA >>> 2) + 1] = pendingWaitHandle;
assert.strictEqual(
  pendingWaitTm.waitSingle(pendingWaitHandle, 0),
  0x102,
  'a zero-timeout poll reports WAIT_TIMEOUT while its worker instance is pending'
);
assert.strictEqual(
  pendingWaitTm.waitMultiple(2, pendingWaitHandlesWA, false, 0),
  0x102,
  'WaitForMultipleObjects must not report a pending thread as exited'
);
assert.strictEqual(
  pendingWaitTm.getExitCodeThread(pendingWaitHandle),
  0x103,
  'GetExitCodeThread reports a pending worker as STILL_ACTIVE'
);
assert.strictEqual(
  pendingWaitTm.terminateThread(pendingWaitHandle, 0x2a),
  1,
  'TerminateThread reports success for a known worker handle'
);
assert.strictEqual(
  pendingWaitTm.getExitCodeThread(pendingWaitHandle),
  0x2a,
  'TerminateThread stores the requested exit code'
);
assert.strictEqual(
  pendingWaitTm.terminateThread(0xdeadbeef, 7),
  1,
  'TerminateThread treats stale installer helper handles as successful no-ops'
);

const currentProcessTm = makeThreadManager();
assert.strictEqual(currentProcessTm.waitSingle(0x000E23E8, 0), 0x102,
  'a zero-time wait reports the current process handle as still active');
assert.strictEqual(currentProcessTm.waitSingle(0x000E23E8, 0xFFFFFFFF), 0xFFFF,
  'an infinite current-process wait parks for cooperative scheduling');

const syncLifecycleTm = makeThreadManager();
const syncHandles = [];
for (let i = 0; i < 4096; i++) {
  syncHandles.push(syncLifecycleTm.createEvent(false, false));
}
assert(syncHandles.every(Boolean),
  'all 4096 synchronization slots should allocate, leaving room beyond Warcraft III\'s startup event pool');
assert.strictEqual(syncLifecycleTm.createEvent(false, false), 0, 'the full synchronization table rejects another event');
assert.strictEqual(syncLifecycleTm.closeSyncHandle(syncHandles[17]), true, 'CloseHandle should release an event slot');
const staleEvent = syncHandles[17];
const replacementEvent = syncLifecycleTm.createEvent(true, true);
assert.strictEqual(
  syncLifecycleTm._getSyncIdx(replacementEvent),
  17,
  'the next event should reuse the released table slot with a new identity'
);
assert.strictEqual(
  Atomics.load(syncLifecycleTm.syncView, 17 * 4) >>> 0,
  replacementEvent >>> 0,
  'the shared synchronization slot mirrors the exact current event handle'
);
assert.notStrictEqual(replacementEvent, staleEvent,
  'a recycled synchronization slot must advance its handle generation');
assert.strictEqual(syncLifecycleTm.closeSyncHandle(staleEvent), false,
  'a stale CloseHandle must not close the replacement event');
syncLifecycleTm.resetEvent(replacementEvent);
syncLifecycleTm.setEvent(staleEvent);
assert.strictEqual(syncLifecycleTm.waitSingle(replacementEvent, 0), 0x102,
  'a delayed SetEvent for the old generation must not signal the replacement');
const issuedEventHandles = new Set([staleEvent, replacementEvent]);
let churnedEvent = replacementEvent;
for (let i = 0; i < 128; i++) {
  assert.strictEqual(syncLifecycleTm.closeSyncHandle(churnedEvent), true);
  churnedEvent = syncLifecycleTm.createEvent(false, false);
  assert.strictEqual(syncLifecycleTm._getSyncIdx(churnedEvent), 17);
  assert(!issuedEventHandles.has(churnedEvent),
    'rapid synchronization churn must not wrap back to an earlier handle identity');
  issuedEventHandles.add(churnedEvent);
}
assert.strictEqual(syncLifecycleTm.closeSyncHandle(0xdeadbeef), false, 'an unrelated handle is not a synchronization object');
assert.strictEqual(syncLifecycleTm.closeSyncHandle(syncHandles[18]), true, 'semaphore test should begin with a free slot');
const reusedSemaphore = syncLifecycleTm.createSemaphore(2, 4);
assert.strictEqual(syncLifecycleTm._getSyncIdx(reusedSemaphore), 18,
  'semaphores should share and reuse synchronization slots with a new identity');
assert.strictEqual(Atomics.load(syncLifecycleTm.syncView, 18 * 4) >>> 0, reusedSemaphore >>> 0,
  'the shared synchronization slot mirrors the exact current semaphore handle');
assert.notStrictEqual(reusedSemaphore, syncHandles[18],
  'a recycled semaphore slot must also advance its handle generation');
assert.strictEqual(syncLifecycleTm.closeSyncHandle(reusedSemaphore), true, 'CloseHandle should release a semaphore slot');

const namedEventTm = makeThreadManager();
assert.strictEqual(namedEventTm.openEvent('StarcraftSetupEvent'), 0,
  'OpenEvent reports a missing process-local name');
const namedEvent = namedEventTm.createEvent(false, false, 'StarcraftSetupEvent');
assert(namedEvent, 'CreateEvent allocates a named event');
assert.strictEqual(namedEventTm.openEvent('starcraftsetupevent'), 0,
  'named kernel objects use case-sensitive names');
const openedEvent = namedEventTm.openEvent('StarcraftSetupEvent');
const duplicateEventResult = namedEventTm.createEvent(true, true, 'StarcraftSetupEvent') >>> 0;
assert.strictEqual(duplicateEventResult >>> 31, 1,
  'CreateEvent tags the existing object so the WAT API can report ERROR_ALREADY_EXISTS');
// Match sync_created_handle: only Create's private result marker is stripped.
const duplicateEvent = duplicateEventResult & 0x7fffffff;
const eventAliases = [namedEvent, openedEvent, duplicateEvent];
assert(eventAliases.every(h => h > 0 && h < 0x80000000));
for (const h of eventAliases) assert.strictEqual(namedEventTm.handleInformation(20, h, 0), 0);
assert.strictEqual(new Set(eventAliases).size, eventAliases.length,
  'create/open/duplicate-create each own a distinct event handle');
for (const h of eventAliases) assert.strictEqual(namedEventTm.waitSingle(h, 0), 0x102,
  'duplicate CreateEvent preserves the original nonsignaled state');
assert.strictEqual(namedEventTm.setEvent(openedEvent), 1);
assert.strictEqual(namedEventTm.waitSingle(duplicateEvent, 0), 0,
  'distinct aliases share the signaled event');
assert.strictEqual(namedEventTm.waitSingle(namedEvent, 0), 0x102,
  'duplicate CreateEvent preserves the original auto-reset mode');
assert.strictEqual(namedEventTm.setEvent(duplicateEvent), 1);
assert.strictEqual(namedEventTm.resetEvent(openedEvent), 1);
assert.strictEqual(namedEventTm.waitSingle(namedEvent, 0), 0x102,
  'ResetEvent through an alias clears the shared state');
assert.strictEqual(namedEventTm.closeSyncHandle(namedEvent), true,
  'closing one named-event reference succeeds');
const retainedEvent = namedEventTm.openEvent('StarcraftSetupEvent');
assert(retainedEvent && !eventAliases.includes(retainedEvent),
  'the named object survives while other references remain');
eventAliases.push(retainedEvent);
for (const h of eventAliases) {
  if (h !== namedEvent) assert.strictEqual(namedEventTm.closeSyncHandle(h), true);
  assert.strictEqual(namedEventTm.closeSyncHandle(h), false, 'double event alias close fails');
  assert.strictEqual(namedEventTm.setEvent(h), 0, 'closed event alias cannot signal');
  assert.strictEqual(namedEventTm.resetEvent(h), 0, 'closed event alias cannot reset');
  assert.strictEqual(namedEventTm.handleInformation(20, h, 0), -6, 'closed event alias is invalid');
  if (h !== retainedEvent) {
    assert.strictEqual(namedEventTm.setEvent(retainedEvent), 1,
      'closing one alias leaves the retained event usable');
    assert.strictEqual(namedEventTm.waitSingle(retainedEvent, 0), 0);
  }
}
assert.strictEqual(namedEventTm.openEvent('StarcraftSetupEvent'), 0,
  'the final event reference removes the name');
const nextNamedEvent = namedEventTm.createEvent(false, false, 'StarcraftSetupEvent');
assert(nextNamedEvent && !eventAliases.includes(nextNamedEvent), 'recreated name has a fresh handle generation');
for (const h of eventAliases) assert.strictEqual(namedEventTm.setEvent(h), 0);
assert.strictEqual(namedEventTm.waitSingle(nextNamedEvent, 0), 0x102,
  'stale aliases cannot signal a recreated named event');
assert.strictEqual(namedEventTm.closeSyncHandle(nextNamedEvent), true);

// The same public operations also distinguish retained manual-reset semantics.
{
  const manual = namedEventTm.createEvent(true, false, 'ManualAliasEvent');
  const opened = namedEventTm.openEvent('ManualAliasEvent');
  const raw = namedEventTm.createEvent(false, true, 'ManualAliasEvent') >>> 0;
  assert.strictEqual(raw >>> 31, 1);
  const duplicate = raw & 0x7fffffff;
  const aliases = [manual, opened, duplicate];
  assert(aliases.every(h => h > 0 && h < 0x80000000));
  assert.strictEqual(new Set(aliases).size, 3);
  for (const h of aliases) assert.strictEqual(namedEventTm.waitSingle(h, 0), 0x102);
  assert.strictEqual(namedEventTm.setEvent(duplicate), 1);
  for (const h of [...aliases, opened]) assert.strictEqual(namedEventTm.waitSingle(h, 0), 0,
    'duplicate CreateEvent preserves manual-reset state across all aliases');
  assert.strictEqual(namedEventTm.resetEvent(opened), 1);
  for (const h of aliases) assert.strictEqual(namedEventTm.waitSingle(h, 0), 0x102);
  for (const h of aliases) {
    assert.strictEqual(namedEventTm.closeSyncHandle(h), true);
    assert.strictEqual(namedEventTm.closeSyncHandle(h), false);
  }
  assert.strictEqual(namedEventTm.openEvent('ManualAliasEvent'), 0);
}

const namedSemaphoreTm = makeThreadManager();
assert.strictEqual(namedSemaphoreTm.openSemaphore('DXBallInstanceSemaphore'), 0,
  'OpenSemaphore reports a missing process-local name');
const namedSemaphore = namedSemaphoreTm.createSemaphore(1, 2, 'DXBallInstanceSemaphore');
assert(namedSemaphore, 'CreateSemaphore allocates a named semaphore');
const duplicateSemaphoreResult = namedSemaphoreTm.createSemaphore(-1, 0, 'DXBallInstanceSemaphore') >>> 0;
assert.strictEqual(duplicateSemaphoreResult >>> 31, 1,
  'an existing same-name semaphore is opened before replacement counts are validated');
const duplicateSemaphore = duplicateSemaphoreResult & 0x7fffffff;
const replacementSemaphoreResult = namedSemaphoreTm.createSemaphore(2, 7, 'DXBallInstanceSemaphore') >>> 0;
assert.strictEqual(replacementSemaphoreResult >>> 31, 1);
const replacementSemaphore = replacementSemaphoreResult & 0x7fffffff;
assert.strictEqual(namedSemaphoreTm.openSemaphore('dxballinstancesemaphore'), 0,
  'named semaphore lookup is case-sensitive');
const openedSemaphore = namedSemaphoreTm.openSemaphore('DXBallInstanceSemaphore');
const semaphoreAliases = [namedSemaphore, duplicateSemaphore, replacementSemaphore, openedSemaphore];
assert(semaphoreAliases.every(h => h > 0 && h < 0x80000000));
for (const h of semaphoreAliases) assert.strictEqual(namedSemaphoreTm.handleInformation(20, h, 0), 0);
assert.strictEqual(new Set(semaphoreAliases).size, semaphoreAliases.length,
  'create/open/duplicate-create each own a distinct semaphore handle');
assert.strictEqual(namedSemaphoreTm.closeEvent(openedSemaphore), 0, 'typed event close rejects a semaphore alias');
assert.strictEqual(namedSemaphoreTm.setEvent(openedSemaphore), 0);
assert.strictEqual(namedSemaphoreTm.resetEvent(duplicateSemaphore), 0);
assert.strictEqual(namedSemaphoreTm.waitSingle(openedSemaphore, 0), 0);
assert.strictEqual(namedSemaphoreTm.waitSingle(namedSemaphore, 0), 0x102,
  'all named handles observe the same count');
assert.strictEqual(namedSemaphoreTm.waitSingle(duplicateSemaphore, 0), 0x102, 'empty semaphore cannot underflow');
for (const count of [0, -1]) assert.strictEqual(namedSemaphoreTm.releaseSemaphore(openedSemaphore, count, 0), 0);
assert.strictEqual(namedSemaphoreTm.releaseSemaphore(duplicateSemaphore, 2, 0), 1,
  'the original maximum count survives a duplicate CreateSemaphore');
assert.strictEqual(namedSemaphoreTm.releaseSemaphore(replacementSemaphore, 1, 0), 0,
  'the retained maximum rejects an overflowing release');
assert.strictEqual(namedSemaphoreTm.waitSingle(namedSemaphore, 0), 0);
assert.strictEqual(namedSemaphoreTm.waitSingle(replacementSemaphore, 0), 0);
assert.strictEqual(namedSemaphoreTm.waitSingle(openedSemaphore, 0), 0x102,
  'failed releases leave the shared count unchanged');
assert.strictEqual(namedSemaphoreTm.closeSyncHandle(namedSemaphore), true);
const retainedSemaphore = namedSemaphoreTm.openSemaphore('DXBallInstanceSemaphore');
assert(retainedSemaphore && !semaphoreAliases.includes(retainedSemaphore), 'semaphore name survives creator close');
semaphoreAliases.push(retainedSemaphore);
for (const h of semaphoreAliases) {
  if (h !== namedSemaphore) assert.strictEqual(namedSemaphoreTm.closeSyncHandle(h), true);
  assert.strictEqual(namedSemaphoreTm.closeSyncHandle(h), false, 'double semaphore alias close fails');
  assert.strictEqual(namedSemaphoreTm.handleInformation(20, h, 0), -6, 'closed semaphore alias is invalid');
  assert.strictEqual(namedSemaphoreTm.releaseSemaphore(h, 1, 0), 0, 'closed semaphore alias cannot release');
  if (h !== retainedSemaphore) {
    assert.strictEqual(namedSemaphoreTm.releaseSemaphore(retainedSemaphore, 1, 0), 1,
      'closing one alias leaves the retained semaphore usable');
    assert.strictEqual(namedSemaphoreTm.waitSingle(retainedSemaphore, 0), 0);
    assert.strictEqual(namedSemaphoreTm.waitSingle(retainedSemaphore, 0), 0x102);
  }
}
assert.strictEqual(namedSemaphoreTm.openSemaphore('DXBallInstanceSemaphore'), 0,
  'the name disappears with the final reference');
const nextNamedSemaphore = namedSemaphoreTm.createSemaphore(0, 2, 'DXBallInstanceSemaphore');
assert(nextNamedSemaphore && !semaphoreAliases.includes(nextNamedSemaphore),
  'recreated semaphore name has a fresh handle generation');
for (const h of semaphoreAliases) assert.strictEqual(namedSemaphoreTm.releaseSemaphore(h, 1, 0), 0);
assert.strictEqual(namedSemaphoreTm.waitSingle(nextNamedSemaphore, 0), 0x102,
  'stale aliases cannot release a recreated named semaphore');
assert.strictEqual(namedSemaphoreTm.closeSyncHandle(nextNamedSemaphore), true);

const sharedNamespaceTm = makeThreadManager();
const sharedEvent = sharedNamespaceTm.createEvent(false, false, 'SharedKernelName');
assert(sharedEvent);
assert.strictEqual(
  sharedNamespaceTm.createSemaphore(0, 1, 'SharedKernelName') >>> 0,
  0x80000000,
  'a bare private tag reports an event/semaphore name collision'
);
assert.strictEqual(sharedNamespaceTm.openSemaphore('SharedKernelName') >>> 0, 0x80000000,
  'opening a name owned by another synchronization type is distinguished from not-found');
assert.strictEqual(sharedNamespaceTm.closeSyncHandle(sharedEvent), true);
const sharedSemaphore = sharedNamespaceTm.createSemaphore(0, 1, 'SharedKernelName');
assert(sharedSemaphore);
assert.strictEqual(sharedNamespaceTm.createMutex(false, 'SharedKernelName') >>> 0, 0x80000000,
  'mutexes and semaphores use the same named-object namespace');
assert.strictEqual(namedEventTm.openEvent('StarcraftSetupEvent'), 0,
  'the name disappears after the final reference closes');

const waitAllTm = makeThreadManager();
const waitAllA = waitAllTm.createEvent(false, false);
const waitAllB = waitAllTm.createEvent(false, false);
const waitAllHandlesWA = 0x180;
const waitAllMemory = new Int32Array(waitAllTm.memory.buffer);
waitAllMemory[waitAllHandlesWA >>> 2] = waitAllA;
waitAllMemory[(waitAllHandlesWA >>> 2) + 1] = waitAllB;
waitAllTm.setEvent(waitAllA);
assert.strictEqual(
  waitAllTm.waitMultiple(2, waitAllHandlesWA, true, 0),
  0x102,
  'wait-all remains blocked while only one object is signaled'
);
assert.strictEqual(
  Atomics.load(waitAllTm.syncView, waitAllTm._getSyncIdx(waitAllA) * 4 + 2),
  1,
  'an incomplete wait-all must not consume an already-signaled auto-reset event'
);
waitAllTm.setEvent(waitAllB);
assert.strictEqual(
  waitAllTm.waitMultiple(2, waitAllHandlesWA, true, 0),
  0,
  'wait-all completes once every object is signaled'
);
assert.strictEqual(Atomics.load(waitAllTm.syncView, waitAllTm._getSyncIdx(waitAllA) * 4 + 2), 0);
assert.strictEqual(Atomics.load(waitAllTm.syncView, waitAllTm._getSyncIdx(waitAllB) * 4 + 2), 0);

const inputDuringWaitAllTm = makeThreadManager({ hasMessage: () => true });
const inputDuringWaitAllEvent = inputDuringWaitAllTm.createEvent(false, false);
const inputDuringWaitAllHandlesWA = 0x1c0;
new Int32Array(inputDuringWaitAllTm.memory.buffer)[inputDuringWaitAllHandlesWA >>> 2] = inputDuringWaitAllEvent;
let inputDuringWaitAllCompleted = false;
inputDuringWaitAllTm.mainInstance.exports = {
  get_yield_reason: () => 1,
  get_wait_handle: () => 1,
  get_wait_handles_ptr: () => inputDuringWaitAllHandlesWA,
  get_wait_all: () => 1,
  get_wait_timeout: () => 0xFFFFFFFF,
  get_wait_stack_bytes: () => 20,
  get_esp: () => 0x200,
  guest_read32: () => 0x401234,
  clear_yield: () => { inputDuringWaitAllCompleted = true; },
  set_eax: () => {},
  set_esp: () => {},
  set_eip: () => {},
};
assert.strictEqual(
  inputDuringWaitAllTm.checkMainYield(),
  true,
  'queued browser input must not satisfy an ordinary WaitForMultipleObjects'
);
assert.strictEqual(inputDuringWaitAllCompleted, false,
  'ordinary multi-object waits remain parked until their synchronization objects are ready');

function completeMainEventWait(traceThread) {
  const waitTm = makeThreadManager({ traceThread });
  const waitEvent = waitTm.createEvent(false, true);
  const emitted = [];
  let esp = 0x100;
  waitTm._log = line => emitted.push(line);
  waitTm.mainInstance.exports = {
    get_yield_reason: () => 1,
    get_wait_handle: () => waitEvent,
    get_wait_handles_ptr: () => 0,
    get_wait_all: () => 0,
    get_wait_timeout: () => 0xFFFFFFFF,
    get_wait_stack_bytes: () => 12,
    get_esp: () => esp,
    guest_read32: addr => addr === esp ? 0x401234 : 0,
    clear_yield: () => {},
    set_eax: () => {},
    set_esp: value => { esp = value >>> 0; },
    set_eip: () => {},
  };
  assert.strictEqual(waitTm.checkMainYield(), false, 'a signaled main-thread wait completes');
  return emitted;
}

assert.deepStrictEqual(
  completeMainEventWait(false),
  [],
  'ordinary main-thread wait completions must not emit console diagnostics'
);
assert.strictEqual(
  completeMainEventWait(true).length,
  1,
  'thread tracing retains the main-thread wait completion diagnostic'
);

let mainSleepNow = 100;
let mainSleepPending = 1;
const mainSleepTm = makeThreadManager({ now: () => mainSleepNow });
mainSleepTm.mainInstance.exports = {
  get_sleep_yielded: () => {
    const pending = mainSleepPending;
    mainSleepPending = 0;
    return pending;
  },
  get_sleep_timeout: () => 10,
  get_yield_reason: () => 0,
};
assert.strictEqual(mainSleepTm.checkMainYield(), true,
  'main-thread Sleep parks the main instance until its wall-clock deadline');
assert.strictEqual(mainSleepTm._mainSleepUntil, 110);
mainSleepNow = 109;
assert.strictEqual(mainSleepTm.checkMainYield(), true,
  'main-thread Sleep remains parked before the full timeout elapses');
mainSleepNow = 110;
assert.strictEqual(mainSleepTm.checkMainYield(), false,
  'main-thread Sleep resumes when the full timeout has elapsed');
assert.strictEqual(mainSleepTm._mainSleepUntil, 0);

// The CLI re-runs main between cooperative thread slices and asks
// isMainSleeping() first. A Sleep main made earlier in the same batch has not
// been through checkMainYield yet, so noteMainSleep() must record it on its
// own; otherwise Red Alert's Sleep(1000) after starting its timer thread
// returned on the next slice and the game reported a timer error.
let midBatchNow = 500, midBatchPending = 1;
const midBatchTm = makeThreadManager({ now: () => midBatchNow });
midBatchTm.mainInstance.exports = {
  get_sleep_yielded: () => { const v = midBatchPending; midBatchPending = 0; return v; },
  get_sleep_timeout: () => 1000,
  get_yield_reason: () => 0,
};
assert.strictEqual(midBatchTm.isMainSleeping(), false, 'no deadline before the flag is read');
midBatchTm.noteMainSleep();
assert.strictEqual(midBatchTm.isMainSleeping(), true,
  'a mid-batch Sleep parks main before the end-of-batch checkMainYield');
assert.strictEqual(midBatchTm._mainSleepUntil, 1500);
midBatchTm.noteMainSleep();
assert.strictEqual(midBatchTm._mainSleepUntil, 1500, 'a consumed flag leaves the deadline alone');
midBatchNow = 1500;
assert.strictEqual(midBatchTm.checkMainYield(), false, 'the same deadline still expires normally');

let waitClock = 100, wallClock = 9000, splitSleepPending = 1;
const splitClockTm = makeThreadManager({ now: () => wallClock, waitNow: () => waitClock });
splitClockTm.mainInstance.exports = {
  get_sleep_yielded: () => { const v = splitSleepPending; splitSleepPending = 0; return v; },
  get_sleep_timeout: () => 16,
  get_yield_reason: () => 0,
};
assert.strictEqual(splitClockTm.checkMainYield(), true);
assert.strictEqual(splitClockTm._mainSleepUntil, 116, 'Sleep deadline uses guest wait time');
wallClock += 60000;
assert.strictEqual(splitClockTm.checkMainYield(), true, 'wall time cannot expire a frozen Sleep');
waitClock = 116;
assert.strictEqual(splitClockTm.checkMainYield(), false, 'guest steps expire Sleep without wall delay');

function createSyncObjects(traceThread) {
  const syncTm = makeThreadManager({ traceThread });
  const emitted = [];
  syncTm._log = line => emitted.push(line);
  const event = syncTm.createEvent(false, false);
  syncTm.setEvent(event);
  syncTm.createSemaphore(0, 1);
  return emitted;
}

assert.deepStrictEqual(
  createSyncObjects(false),
  [],
  'ordinary synchronization-object creation must not emit console diagnostics'
);
assert.strictEqual(
  createSyncObjects(true).length,
  3,
  'thread tracing retains synchronization-object and signal diagnostics'
);

const lifecycleEvents = suspendTm.getThreadEvents();
assert.deepStrictEqual(
  lifecycleEvents.map(event => event.type),
  ['create', 'suspend', 'resume', 'resume', 'resume'],
  'thread lifecycle events preserve creation and suspend/resume order'
);
assert.strictEqual(lifecycleEvents[0].creationFlags, 0x4, 'create event preserves dwCreationFlags');
assert.strictEqual(lifecycleEvents[0].suspendCount, 1, 'create event records the initial suspend count');
assert.strictEqual(lifecycleEvents[2].previousSuspendCount, 2, 'resume event records the previous count');
assert.strictEqual(lifecycleEvents[3].suspendCount, 0, 'final resume event records runnable state');

// The host-side block-cache-index clear is GONE, deliberately. It zeroed
// `0x07152000 + tid * 0x8000` — a hand-copied literal of the retired
// CACHE_INDEX region, an address the region allocator now hands to
// $PE_STAGING, so the clear had turned into a 32KB scribble on the PE staging
// arena at every worker spawn. `init_thread` does the real per-slot
// invalidation in WAT. This asserts nobody puts it back.
const cacheTm = makeThreadManagerWithMemory(
  new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }));
assert.strictEqual(typeof cacheTm._clearWorkerCacheSlot, 'undefined',
  'host must not clear worker cache slots by address; init_thread does it in WAT');

function makeRunnableThread(tid, onRun) {
  let heapPtr = 0;
  let freeList = 0;
  return {
    tid,
    state: 'active',
    // These scheduling fixtures represent an already-started thread. A fresh
    // thread spends its first quantum completing DLL_THREAD_ATTACH, even with
    // no loaded DLLs; cold-start notification is covered by
    // docs/reviews/thread-resume-regression-20261020.js.
    _dllAttachNotified: true,
    sleepCount: 0,
    sleepUntil: 0,
    waitPolls: 0,
    waitStartedAt: 0,
    instance: {
      exports: {
        get_yield_reason: () => 0,
        get_eip: () => 0x401000,
        set_heap_ptr: v => { heapPtr = v >>> 0; },
        get_heap_ptr: () => heapPtr,
        set_free_list: v => { freeList = v >>> 0; },
        get_free_list: () => freeList,
        run: onRun,
        get_bp_addr: () => 0,
        get_sleep_yielded: () => 0,
      },
    },
  };
}

// The free-list head is no longer marshalled between instances around a slice.
// That only ever worked because exactly one instance ran at a time and JS got a
// turn in between — neither holds with real threads. Each instance now carves a
// private arena from a shared-memory cursor ($heap_low_reserve), so there is no
// per-slice hand-off left to assert. Cross-instance disjointness is covered by
// test-virtual-map-cross-instance.js.

const suspendedRunTm = makeThreadManager();
let suspendedRuns = 0;
const suspendedRunnable = makeRunnableThread(1, () => { suspendedRuns++; });
suspendedRunnable.suspendCount = 1;
suspendedRunTm.threads.set(0xe1010, suspendedRunnable);
assert.strictEqual(suspendedRunTm.hasActiveThreads(), false, 'a suspended worker is not runnable');
suspendedRunTm.runSlice(100);
assert.strictEqual(suspendedRuns, 0, 'scheduler does not execute a suspended worker');
assert.strictEqual(suspendedRunTm.resumeThread(0xe1010), 1, 'resuming an instantiated worker returns its previous count');
assert.strictEqual(suspendedRunTm.hasActiveThreads(), true, 'the final resume makes the worker runnable');
suspendedRunTm.runSlice(100);
assert.strictEqual(suspendedRuns, 1, 'scheduler executes the worker after its final resume');

// Self-suspend additionally parks the guest at yield 11. Releasing only one of
// two suspend counts must not clear that yield or re-enter the guest.
{
  const selfTm = makeThreadManager();
  let reason = 11;
  let clears = 0;
  let runs = 0;
  const worker = makeRunnableThread(1, () => {
    assert.strictEqual(reason, 0, 'self-suspend yield is cleared before guest re-entry');
    runs++;
  });
  worker.suspendCount = 2;
  worker.instance.exports.get_yield_reason = () => reason;
  worker.instance.exports.clear_yield = () => { reason = 0; clears++; };
  selfTm.threads.set(0xe1010, worker);
  assert.strictEqual(selfTm.resumeThread(0xe1010), 2);
  selfTm.runSlice(100);
  assert.strictEqual(runs, 0, 'partial resume leaves self-suspended guest parked');
  assert.strictEqual(clears, 0, 'partial resume preserves private self-suspend yield');
  assert.strictEqual(selfTm.resumeThread(0xe1010), 1);
  selfTm.runSlice(100);
  assert.strictEqual(runs, 1, 'final resume re-enters self-suspended guest');
  assert.strictEqual(clears, 1, 'final resume consumes self-suspend yield once');
  assert.strictEqual(worker.state, 'active', 'resumed guest did not crash');
}

const vblankTm = makeThreadManager();
let vblankYield = 13;
let vblankClears = 0;
let vblankRuns = 0;
const vblankThread = makeRunnableThread(1, () => { vblankRuns++; });
vblankThread.instance.exports.get_yield_reason = () => vblankYield;
vblankThread.instance.exports.clear_yield = () => {
  vblankYield = 0;
  vblankClears++;
};
vblankTm.threads.set(0xe1000, vblankThread);
vblankTm.runSlice(100);
assert.strictEqual(vblankClears, 1,
  'a cooperative guest thread clears a parked vblank on its next turn');
assert.strictEqual(vblankRuns, 0,
  'clearing a vblank park yields the current turn so the display can advance');
vblankTm.runSlice(100);
assert.strictEqual(vblankRuns, 1,
  'the following cooperative slice re-enters and resumes the parked thread');

let workerGuestNow = 200, workerWallNow = 1000, workerSleepPending = 0, splitWorkerRuns = 0;
const splitWorkerTm = makeThreadManager({ now: () => workerWallNow, waitNow: () => workerGuestNow });
const splitWorker = makeRunnableThread(1, () => { splitWorkerRuns++; workerSleepPending = 1; });
splitWorker.instance.exports.get_sleep_yielded = () => {
  const v = workerSleepPending; workerSleepPending = 0; return v;
};
splitWorker.instance.exports.get_sleep_timeout = () => 16;
splitWorkerTm.threads.set(0xe1000, splitWorker);
splitWorkerTm.runSlice(100);
assert.strictEqual(splitWorker.sleepUntil, 216, 'worker Sleep uses guest time');
workerWallNow += 60000;
splitWorkerTm.runSlice(100);
assert.strictEqual(splitWorkerRuns, 1, 'worker stays asleep while frozen guest time is unchanged');
workerGuestNow = 216;
splitWorkerTm.runSlice(100);
assert.strictEqual(splitWorkerRuns, 2, 'worker wakes when stepped guest time reaches its deadline');

let now = 0;
const budgetTm = makeThreadManager({ waitNow: () => 123 });
budgetTm._now = () => now;
let budgetRuns = 0;
budgetTm.threads.set(0xe1000, makeRunnableThread(1, steps => {
  assert.strictEqual(steps, 100, 'budgeted scheduler should run the configured quantum');
  budgetRuns++;
  now += 3;
}));
const budgetStats = budgetTm.runBudgeted({ quantumSteps: 100, maxTotalSteps: 1000, maxWallMs: 5 });
assert.strictEqual(budgetRuns, 2, 'budgeted scheduler should stop after crossing the wall-clock budget');
assert.strictEqual(budgetStats.hitDeadline, true, 'budgeted scheduler should report deadline stops');
assert.strictEqual(budgetStats.steps, 200, 'budgeted scheduler should report approximate executed steps');

const messageTm = makeThreadManager();
messageTm._hasMessage = () => true;
let messageRuns = 0;
messageTm.threads.set(0xe1000, makeRunnableThread(1, () => { messageRuns++; }));
const messageStats = messageTm.runBudgeted({ quantumSteps: 100, maxTotalSteps: 1000, maxWallMs: 5, stopIfMessagePending: true });
assert.strictEqual(messageRuns, 0, 'budgeted scheduler should not run workers when main messages are pending');
assert.strictEqual(messageStats.stoppedForMessage, true, 'budgeted scheduler should report message stops');

const win32PriorityTm = makeThreadManager();
win32PriorityTm._now = () => now;
now = 0;
const win32PriorityRuns = [];
const lowPriorityThread = makeRunnableThread(1, () => {
  win32PriorityRuns.push('low');
  now += 10;
});
lowPriorityThread.priority = -2;
const highPriorityThread = makeRunnableThread(2, () => {
  win32PriorityRuns.push('high');
  now += 10;
});
highPriorityThread.priority = 2;
win32PriorityTm.threads.set(0xe1000, lowPriorityThread);
win32PriorityTm.threads.set(0xe1001, highPriorityThread);
win32PriorityTm.runBudgeted({
  quantumSteps: 100,
  maxTotalSteps: 1000,
  maxWallMs: 5,
});
assert.deepStrictEqual(win32PriorityRuns, ['high'],
  'a bounded cooperative browser slice runs the higher-priority thread first');

const priorityTm = makeThreadManager();
priorityTm._now = () => now;
now = 0;
const priorityRuns = [];
priorityTm.threads.set(0xe1000, makeRunnableThread(1, () => {
  priorityRuns.push('visualizer');
  now += 10;
}));
priorityTm.threads.set(0xe1001, makeRunnableThread(4, () => {
  priorityRuns.push('audio');
}));
priorityTm.markAudioThread(4, 1000);
priorityTm.runBudgeted({
  quantumSteps: 100,
  maxTotalSteps: 1000,
  maxWallMs: 5,
  prioritizeAudioThreads: true,
});
assert.strictEqual(priorityRuns[0], 'audio', 'budgeted scheduler should run hot audio threads before visual workers');
priorityRuns.length = 0;
priorityTm.runBudgeted({
  quantumSteps: 100,
  maxTotalSteps: 1000,
  maxWallMs: 5,
  prioritizeAudioThreads: true,
});
assert.strictEqual(priorityRuns[0], 'visualizer', 'budgeted scheduler should alternate priority so hot audio cannot starve visual workers');

const exitNotifications = [];
const exitedWindowThreads = [];
const exitedQueueThreads = [];
const exitTm = makeThreadManager({
  onThreadExit: info => exitNotifications.push(info),
});
exitTm.mainInstance.exports.reset_thread_message_queue = tid => exitedQueueThreads.push(tid);
exitTm.markAudioThread(3, 1000);
const exitThread = {
  tid: 3,
  state: 'active',
  startAddr: 0x440330,
  param: 0x458060,
  instance: {
    exports: {
      wnd_destroy_thread_windows: tid => exitedWindowThreads.push(tid),
    },
  },
};
exitTm.threads.set(0xe1007, exitThread);
exitTm._markThreadExited(0xe1007, exitThread, 7, 'test');
exitTm._markThreadExited(0xe1007, exitThread, 8, 'duplicate');
assert.strictEqual(exitNotifications.length, 1, 'thread exit callback should fire once');
assert.deepStrictEqual(exitedWindowThreads, [4],
  'thread exit should destroy its Win32 thread id windows exactly once');
assert.deepStrictEqual(exitedQueueThreads, [4],
  'thread exit should reclaim its shared USER queue exactly once');
assert.deepStrictEqual(exitNotifications[0], {
  handle: 0xe1007,
  tid: 3,
  startAddr: 0x440330,
  param: 0x458060,
  exitCode: 7,
  reason: 'test',
});
assert.strictEqual(exitTm._audioThreadHotUntil.has(3), false, 'exited audio-marked threads should be removed from hot priority');

const cooperativeTm = makeThreadManager();
const cooperativeHandle = 0xe1010;
let cooperativeRuns = 0;
const cooperativeThread = makeRunnableThread(1, () => {
  cooperativeRuns++;
  cooperativeTm._markThreadExited(cooperativeHandle, cooperativeThread, 0, 'cooperative wait test');
});
cooperativeThread.sleepUntil = Date.now() + 10000;
cooperativeThread.sleepCount = 4;
cooperativeTm.threads.set(cooperativeHandle, cooperativeThread);
assert.strictEqual(
  cooperativeTm.waitSingleCooperative(cooperativeHandle, 0xFFFFFFFF),
  0,
  'nested infinite wait should synchronously observe worker exit'
);
assert.strictEqual(cooperativeRuns, 1, 'nested infinite wait should wake and run its sleeping target worker');
assert.strictEqual(cooperativeThread.sleepUntil, 0, 'nested infinite wait should clear the target sleep gate');

const duplicateWaitTm = makeThreadManager();
const duplicateWaitHandle = 0xe1014;
let duplicateWaitRuns = 0;
const duplicateWaitThread = makeRunnableThread(1, () => {
  duplicateWaitRuns++;
  duplicateWaitTm._markThreadExited(
    duplicateWaitHandle, duplicateWaitThread, 0, 'duplicated cooperative wait test');
});
duplicateWaitTm.threads.set(duplicateWaitHandle, duplicateWaitThread);
const duplicateAlias = duplicateWaitTm.duplicateCurrentThread(2);
assert.strictEqual(
  duplicateWaitTm.waitSingleCooperative(duplicateAlias, 0xFFFFFFFF),
  0,
  'a nested wait through a duplicated handle runs the underlying worker'
);
assert.strictEqual(duplicateWaitRuns, 1,
  'duplicated handle selection resolves to the canonical scheduler handle');

const finiteWaitTm = makeThreadManager();
let finiteRuns = 0;
finiteWaitTm.threads.set(0xe1011, makeRunnableThread(1, () => { finiteRuns++; }));
assert.strictEqual(
  finiteWaitTm.waitSingleCooperative(0xe1011, 10),
  0xFFFF,
  'finite waits should retain normal cooperative scheduler semantics'
);
assert.strictEqual(finiteRuns, 0, 'finite waits should not synchronously pump workers');

// Worker backend: the other threads already run on their own host threads,
// so a nested INFINITE wait has nothing to pump inline and must answer as the
// ordinary wait does. run.js --threads used to reach the cooperative-only
// runSlice() here and throw (Diablo's Storm loader waits inside WM_INITDIALOG).
const workerBackendNestedTm = makeThreadManager({ workerBackend: {} });
let workerBackendNestedRuns = 0;
workerBackendNestedTm.threads.set(0xe1015, makeRunnableThread(1, () => { workerBackendNestedRuns++; }));
assert.strictEqual(workerBackendNestedTm.waitSingleCooperative(0xe1015, 0xFFFFFFFF), 0xFFFF,
  'worker backend: a nested single wait keeps the ordinary pending answer');
new DataView(workerBackendNestedTm.memory.buffer).setUint32(0x200, 0xe1015, true);
assert.strictEqual(workerBackendNestedTm.waitMultipleCooperative(1, 0x200, 0, 0xFFFFFFFF), 0xFFFF,
  'worker backend: a nested multiple wait keeps the ordinary pending answer');
assert.strictEqual(workerBackendNestedRuns, 0, 'worker backend: nothing is run inline');

// The browser's isolated-Worker main thread uses resolveMainWorkerWait rather
// than checkMainYield. Keep a short guest-clock timeout from winning after only
// one worker slice while another runnable guest thread can still signal it.
// Storm uses this exact 255ms shape for MPQ decompression completion; returning
// WAIT_TIMEOUT here lets it consume a partial buffer and D2CMP fails later.
let workerWaitNow = 1000;
const workerWaitTm = makeThreadManager({ now: () => workerWaitNow });
const workerWaitEvent = workerWaitTm.createEvent(0, 0);
workerWaitTm.threads.set(0xe1013, makeRunnableThread(1, () => {}));
const workerWait = {
  waitHandle: workerWaitEvent,
  waitHandlesPtr: 0,
  waitAll: false,
  waitTimeout: 255,
  waitStackBytes: 12,
};
assert.strictEqual(workerWaitTm.resolveMainWorkerWait(workerWait), null,
  'isolated main wait parks while its worker is still runnable');
workerWaitNow += 1000;
assert.strictEqual(workerWaitTm.resolveMainWorkerWait(workerWait), null,
  'guest-clock expiry alone must not truncate runnable Worker work');
workerWaitTm.setEvent(workerWaitEvent);
assert.deepStrictEqual(workerWaitTm.resolveMainWorkerWait(workerWait), {
  result: 0,
  waitStackBytes: 12,
}, 'isolated main wait completes as soon as its worker signals');

let cappedWaitNow = 1000;
const cappedWaitTm = makeThreadManager({ now: () => 9000, waitNow: () => cappedWaitNow });
const cappedWaitEvent = cappedWaitTm.createEvent(0, 0);
cappedWaitTm.threads.set(0xe1014, makeRunnableThread(1, () => {}));
const cappedWait = { ...workerWait, waitHandle: cappedWaitEvent };
assert.strictEqual(cappedWaitTm.resolveMainWorkerWait(cappedWait), null);
cappedWaitNow += 1000;
for (let poll = 1; poll < 255; poll++) {
  assert.strictEqual(cappedWaitTm.resolveMainWorkerWait(cappedWait), null,
    `isolated bounded wait must remain parked through poll ${poll}`);
}
assert.deepStrictEqual(cappedWaitTm.resolveMainWorkerWait(cappedWait), {
  result: 0x102,
  waitStackBytes: 12,
}, 'an unsignalled isolated bounded wait still times out at its poll ceiling');

const reentrantWaitTm = makeThreadManager();
let reentrantRuns = 0;
reentrantWaitTm.threads.set(0xe1012, makeRunnableThread(1, () => { reentrantRuns++; }));
reentrantWaitTm._runningThreadHandle = 0xe1012;
assert.strictEqual(
  reentrantWaitTm.waitSingleCooperative(0xe1012, 0xFFFFFFFF),
  0xFFFFFFFF,
  'nested wait should fail instead of recursively entering an active worker instance'
);
assert.strictEqual(reentrantRuns, 0, 'reentrant nested wait should not run the worker again');

// A worker's hwnds have to come out of its own app's slice. They used to be
// derived from the thread id alone (0x10001 + tid * 0x10000), which put every
// worker window outside the range the shell prunes when that app stops -- so a
// window a worker had put up survived its guest forever, and the repaint after
// the stop handed the display back to a dead app. Whether it happened at all
// depended on whether the app ever created a window off a worker thread, which
// is exactly the "sometimes works, sometimes doesn't" shape. The second app's
// range also collided with the first app's T1 outright.
for (const appBase of [0x10001, 0x20001, 0x70001]) {
  const scoped = makeThreadManager({ hwndBase: () => appBase });
  const seen = new Set();
  for (let tid = 1; tid <= scoped._maxWorkerThreads; tid++) {
    const base = scoped.workerHwndBase(tid);
    assert(base > appBase && base < appBase + 0x10000,
      `worker ${tid} of the app at ${appBase.toString(16)} must stay inside its own slice, got ${base.toString(16)}`);
    assert(!seen.has(base), `worker ${tid} must not share a base with another worker`);
    seen.add(base);
  }
  // Main gets the whole bottom half, so a lifetime of dialogs and controls
  // cannot walk into T1's numbers.
  assert.strictEqual(scoped.workerHwndBase(1) - appBase, 0x8000,
    'the main thread keeps the bottom half of the slice');
}
// Defaulting matters too: the CLI host constructs the manager with no base.
assert.strictEqual(makeThreadManager().workerHwndBase(1), 0x10001 + 0x8000,
  'with no app base the manager still lands inside the first app slice');

// Mutex ownership belongs to the thread whose code called the host. Both hosts
// hand every thread the main thread's sync imports, so the id has to come from
// the manager's running thread, not from a closure over the main host ctx --
// that closure said 1 for everyone, and a worker's WaitForSingleObject(mutex, 0)
// then "re-entered" a mutex main held (Bink's IO ring under Morrowind).
{
  const mtm = makeThreadManager();
  const worker = 0xe1040;
  mtm.threads.set(worker, { tid: 3, state: 'active' });
  assert.strictEqual(mtm.currentWin32ThreadId(), 1, 'outside any slice the caller is the main thread');
  const mutex = mtm.createMutex(false, '', mtm.currentWin32ThreadId());
  assert.strictEqual(mtm.waitSingle(mutex, 0xFFFFFFFF, mtm.currentWin32ThreadId()), 0, 'main takes the mutex');
  mtm._runningThreadHandle = worker;
  assert.strictEqual(mtm.currentWin32ThreadId(), 4, 'inside a worker slice the caller is that worker (tid + 1)');
  assert.strictEqual(mtm.waitSingle(mutex, 0, mtm.currentWin32ThreadId()), 0x102,
    'a worker try-lock of a mutex main holds times out instead of re-entering it');
  assert.strictEqual(mtm.releaseMutex(mutex, mtm.currentWin32ThreadId()), 0,
    'a worker cannot release a mutex main owns');
  mtm._runningThreadHandle = 0;
  assert.strictEqual(mtm.releaseMutex(mutex, mtm.currentWin32ThreadId()), 1, 'main releases it');
  mtm._runningThreadHandle = worker;
  assert.strictEqual(mtm.waitSingle(mutex, 0, mtm.currentWin32ThreadId()), 0, 'now the worker gets it');
  mtm._runningThreadHandle = 0;
  assert.strictEqual(mtm.waitSingle(mutex, 0, mtm.currentWin32ThreadId()), 0x102,
    'and main is refused while the worker holds it');
  for (const file of ['test/run.js', 'host.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert(/const win32ThreadId = \(\) => (self\.)?threadManager\.currentWin32ThreadId\(\);/.test(src),
      `${file} must charge sync-object ownership to the running guest thread`);
  }
}

console.log('PASS  ThreadManager charges mutex ownership to the running guest thread');
console.log('PASS  ThreadManager reuses exited worker cache slots');
console.log('PASS  ThreadManager schedules, suspends and resumes worker slices');
console.log('PASS  ThreadManager supports wall-budgeted worker slices');
console.log('PASS  ThreadManager prioritizes hot audio threads');
console.log('PASS  ThreadManager notifies thread exits once');
console.log('PASS  ThreadManager completes nested infinite waits without losing callback state');
console.log('PASS  ThreadManager keeps pending worker handles unsignaled');
console.log('PASS  ThreadManager recycles closed event and semaphore handles');
console.log('PASS  ThreadManager preserves and atomically consumes wait-all state');
console.log('PASS  ThreadManager keeps main wait completion logs trace-only');
// Enigma's audio worker releases and immediately reacquires its mutex within
// one cooperative slice. Main must get its real parked wait completed between
// iterations, rather than missing every moment at which the mutex is available.
{
  const mtm = makeThreadManager();
  const mutex = mtm.createMutex(false, '', 2);
  assert.strictEqual(mtm.waitSingle(mutex, 0xFFFFFFFF, 2), 0);
  assert.strictEqual(mtm.waitSingle(mutex, 0xFFFFFFFF, 1), 0xFFFF);
  let reason = 1, handle = mutex, handles = 0, stackBytes = 12, depth = 0;
  let esp = 0x100, eax = null, pc = null;
  mtm.mainInstance.exports = {
    get_yield_reason: () => reason, get_wait_handle: () => handle,
    get_wait_handles_ptr: () => handles, get_wait_stack_bytes: () => stackBytes,
    get_sync_msg_depth: () => depth, get_wait_timeout: () => 0xFFFFFFFF,
    get_esp: () => esp, guest_read32: () => 0x401234,
    clear_yield: () => { reason = 0; }, set_eax: n => { eax = n; },
    set_esp: n => { esp = n; }, set_eip: n => { pc = n; },
  };
  assert.strictEqual(mtm.releaseMutex(mutex, 2), 1);
  assert.strictEqual(mtm.waitSingle(mutex, 0xFFFFFFFF, 2), 0xFFFF,
    'the releasing worker cannot steal the parked main wait');
  assert.strictEqual(mtm.syncView[mtm._getSyncIdx(mutex) * 4 + 2], 0,
    'deferring acquisition does not invent ownership');
  assert.strictEqual(reason, 1, 'a competing acquisition cannot complete main');
  assert.strictEqual(mtm.checkMainYield(), false);
  assert.deepStrictEqual([reason, eax, esp, pc], [0, 0, 0x10c, 0x401234],
    'the ordinary scheduler completes the original guest wait');
  assert.strictEqual(mtm.waitSingle(mutex, 0, 2), 0x102);
  assert.strictEqual(mtm.waitSingle(mutex, 0, 1), 0, 'owner recursion is preserved');
  assert.strictEqual(mtm.releaseMutex(mutex, 1), 1);
  assert.strictEqual(mtm.releaseMutex(mutex, 1), 1);
  for (const invalidate of [() => { reason = 0; }, () => { handle++; },
    () => { handles = 0x200; }, () => { stackBytes = 24; }, () => { depth = 1; },
    () => { mtm._mainThreadState.suspendCount = 1; }]) {
    reason = 1; handle = mutex; handles = 0; stackBytes = 12; depth = 0;
    mtm._mainThreadState.suspendCount = 0; invalidate();
    assert.strictEqual(mtm.waitSingle(mutex, 0, 2), 0,
      'a stale, different, nested, or suspended wait cannot reserve the mutex');
    assert.strictEqual(mtm.releaseMutex(mutex, 2), 1);
  }
  reason = 0; mtm._mainThreadState.suspendCount = 0;
  const workerExports = { get_yield_reason: () => 1, get_wait_handle: () => mutex,
    get_wait_handles_ptr: () => 0, get_wait_stack_bytes: () => 12 };
  mtm.threads.set(0xe1000, { tid: 2, state: 'active', instance: { exports: workerExports } });
  assert.strictEqual(mtm.waitSingle(mutex, 0, 1), 0x102, 'parked workers also get precedence');
  assert.strictEqual(mtm.waitSingle(mutex, 0, 3), 0, 'the selected worker acquires normally');
  assert.strictEqual(mtm.releaseMutex(mutex, 3), 1);
  mtm.threads.get(0xe1000).state = 'exited';
  assert.strictEqual(mtm.waitSingle(mutex, 0, 1), 0, 'exited workers do not reserve a mutex');
  assert.strictEqual(mtm.releaseMutex(mutex, 1), 1);
  mtm.threads.get(0xe1000).state = 'active'; mtm.workerBackend = {};
  assert.strictEqual(mtm.waitSingle(mutex, 0, 1), 0, 'worker-backed ownership is unchanged');
}
console.log('PASS  ThreadManager gives live parked cooperative mutex waiters an acquisition turn');
console.log('PASS  ThreadManager keeps synchronization-object creation logs trace-only');
console.log('PASS  ThreadManager keeps every worker hwnd inside its own app slice');

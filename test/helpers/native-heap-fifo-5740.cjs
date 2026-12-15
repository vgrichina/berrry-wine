'use strict';
// Independent authored Win98 PE: only public guest heap/thread/CS APIs.
function fixture() {
  const { MiniPe } = require('./mini-pe');
  const p = new MiniPe({ imports: { 'KERNEL32.dll': [
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree',
    'InitializeCriticalSection', 'MakeCriticalSectionGlobal', 'EnterCriticalSection',
    'LeaveCriticalSection', 'DeleteCriticalSection', 'GetCurrentThreadId',
    'CreateThread', 'WaitForSingleObject', 'GetExitCodeThread', 'CloseHandle',
    'Sleep', 'OutputDebugStringA', 'ExitThread', 'ExitProcess',
  ] } });
  const base = p.data('state', 64), f = Object.fromEntries([
    'heap', 'block', 'hole', 'thread2', 'tid2', 'thread3', 'tid3', 'order',
    'count', 'done2', 'done3', 'exit2', 'exit3', 'reused', 'mainTid', 'stage',
  ].map((n,i) => [n, base+4*i]));
  const mem = at => ({ at });
  const call = (name, args=[]) => {
    for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.at) : p.push(a);
    p.callImport(name);
  };
  const eq = n => { p.cmpEax(n); p.jnz('failure'); };
  const word = (at,n) => { p.loadEax(at); eq(n); };
  const note = text => call('OutputDebugStringA',[p.data('note-'+text,'5740:'+text)]);
  const read = offset => { p.loadEax(f.block); p._b(0x8b,0x40,offset); };
  const write = (offset,n) => { p.loadEax(f.block); p._b(0xc7,0x40,offset); p._d(n); };
  const alloc = (n,at) => { call('HeapAlloc',[mem(f.heap),8,n]); p.testEax(); p.jz('failure'); p.storeEax(at); };
  const queue = (tid, count) => {
    p.push(f['tid'+tid]); p.push(0); p.push(0); p.pushLabel('waiter'+tid); p.push(0); p.push(0);
    p.callImport('CreateThread'); p.testEax(); p.jz('failure'); p.storeEax(f['thread'+tid]); word(f['tid'+tid],tid);
    // CS LockCount is public heap memory, updated by the actual authority.
    // No ready INC, timing assumption or host mutation opens this barrier.
    p.label('queue'+tid); call('Sleep',[1]); read(4); p.cmpEax(count); p.jnz('queue'+tid);
    note('queued'+tid);
  };
  p.label('entry'); call('GetCurrentThreadId'); eq(1); p.storeEax(f.mainTid);
  call('HeapCreate',[0x04000000,4096,0]); p.testEax(); p.jz('failure'); p.storeEax(f.heap);
  alloc(64,f.block); alloc(24,f.hole); call('HeapFree',[mem(f.heap),0,mem(f.hole)]); eq(1);
  call('InitializeCriticalSection',[mem(f.block)]); call('MakeCriticalSectionGlobal',[mem(f.block)]);
  write(32,0x57401234); write(36,0x89abcdef);
  call('EnterCriticalSection',[mem(f.block)]); call('EnterCriticalSection',[mem(f.block)]);
  read(8); eq(2); read(12); eq(1); queue(2,2); queue(3,3);
  for (let i=0;i<48;i++) call('Sleep',[1]);
  call('HeapSize',[mem(f.heap),0,mem(f.block)]); eq(64);
  call('HeapValidate',[mem(f.heap),0,mem(f.block)]); eq(1);
  read(32); eq(0x57401234); read(36); eq(0x89abcdef);
  read(4); eq(3); read(8); eq(2); read(12); eq(1); word(f.count,0);
  call('LeaveCriticalSection',[mem(f.block)]);
  // Give both real waiters scheduling opportunities after the first leave.
  for (let i=0;i<4;i++) call('Sleep',[1]);
  read(8); eq(1); read(12); eq(1); word(f.count,0); word(f.order,0);
  note('recursive-no-grant'); call('LeaveCriticalSection',[mem(f.block)]);
  for (const tid of [2,3]) {
    call('WaitForSingleObject',[mem(f['thread'+tid]),10000]); eq(0);
    call('GetExitCodeThread',[mem(f['thread'+tid]),f['exit'+tid]]); eq(1); word(f['exit'+tid],0x57400000+tid);
    word(f['done'+tid],tid); call('CloseHandle',[mem(f['thread'+tid])]); eq(1);
  }
  word(f.order,23); word(f.count,2); read(40); eq(2); read(44); eq(3);
  read(4); eq(0xffffffff); read(8); eq(0); read(12); eq(0);
  call('DeleteCriticalSection',[mem(f.block)]);
  alloc(24,f.reused); p._b(0x3b,0x05); p._d(f.hole); p.jnz('failure');
  call('HeapFree',[mem(f.heap),0,mem(f.reused)]); eq(1);
  call('HeapFree',[mem(f.heap),0,mem(f.block)]); eq(1);
  p.incMem(f.stage); note('PASS'); call('ExitProcess',[37]);
  for (const tid of [2,3]) {
    p.label('waiter'+tid); call('GetCurrentThreadId'); eq(tid);
    call('EnterCriticalSection',[mem(f.block)]);
    call('GetCurrentThreadId'); eq(tid); read(12); eq(tid); read(8); eq(1);
    word(f.count,tid-2); word(f.order,tid===2?0:2);
    p._b(0xc7,0x05); p._d(f.order); p._d(tid===2?2:23);
    p.incMem(f.count); write(tid===2?40:44,tid);
    call('EnterCriticalSection',[mem(f.block)]); read(8); eq(2); note('completed'+tid);
    call('LeaveCriticalSection',[mem(f.block)]); call('LeaveCriticalSection',[mem(f.block)]);
    p._b(0xc7,0x05); p._d(f['done'+tid]); p._d(tid);
    call('ExitThread',[0x57400000+tid]);
  }
  p.label('failure'); note('FAIL'); call('ExitProcess',[254]);
  return { bytes:p.build('entry'), fields:f, state:base };
}
module.exports = fixture;
if (process.env.HEAP5740_EVIDENCE) installProbe();
function installProbe() {
// Test-only observation of the real session transaction. No guest results or
// transport credentials are supplied by this probe.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const codec = require('../../lib/snapshot/codec'), wasm = require('../../lib/snapshot/wasm-state');
const auth = require('../../lib/named-event-authority'), owners = [];
const Authority = auth.NamedEventAuthority;
const registrations = [], call = auth.NamedEventClient.prototype._call;
auth.NamedEventClient.prototype._call = function(request) {
  const value = call.call(this, request);
  if (['heapRegister', 'heapUnregister'].includes(request.op)) registrations.push({ op: request.op, value });
  return value;
};
auth.NamedEventAuthority = class extends Authority {
  constructor(...args) { super(...args); owners.push(this); }
};
const api = require('../../lib/snapshot/session'), create = api.createSnapshotSession;
api.createSnapshotSession = options => {
  const snap = create(options), load = options.getArg('snapshot-load', null);
  const probe = process.env.HEAP5740_PROBE || 'normal', dir = process.env.HEAP5740_EVIDENCE;
  const state = { value: load ? 0 : 37 }, commits = [];
  let memory, globals, backend;
  const adoption = [], created = [];
  snap.registry.register({ id: 'late-5740', version: 1, after: ['shared-heap'],
    save: () => codec.encode(state), restore: ({ json, blobs }) => Object.assign(state, codec.decode(json, blobs)),
    prepareRestore: async () => ({
      commit: async () => {
        // A genuine later participant commits before the failing participant.
        commits.push('late');
        if (probe === 'commit-failure') {
          const part = snap.registry.get('shared-heap'); await part.settle();
          assert(codec.decode(part.save().json, part.save().blobs).state, 'heap was already committed');
        }
      },
      rollback: () => { if (commits.includes('late')) commits.push('late-undo'); }, finish: () => {},
    }),
  });
  snap.registry.register({ id: 'fail-5740', version: 1, after: ['late-5740'],
    save: () => codec.encode(null), restore: () => {},
    prepareRestore: async () => ({
      commit: () => { if (probe === 'commit-failure') throw Error('5740:later-participant-commit-failure'); },
      rollback: () => {}, finish: () => {},
    }),
  });
  const bind = snap.bindMemory, prepare = snap.prepareBytes, setWorkers = snap.setWorkers, restore = snap.restoreAtStart;
  snap.bindMemory = m => { memory = m; return bind(m); };
  snap.prepareBytes = bytes => {
    globals = wasm.mutableGlobals(bytes);
    const compiled=prepare(bytes), sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
    // Pin the bytes actually returned for compilation before any instance or
    // PE execution, separately from the checked base-module fingerprint.
    fs.writeFileSync(path.join(dir,'prepared-module.json'),JSON.stringify({
      inputSHA256:sha(bytes),compiledSHA256:sha(compiled),inputBytes:bytes.length,
      compiledBytes:compiled.length,checkedPeLoader:'stageAndLoadPeOwned/checkLoadPeEntry',
    },null,2));
    return compiled;
  };
  snap.setWorkers = (b, ...args) => {
    backend = b;
    if (load) {
      const create = b.snapshotCreate;
      b.snapshotCreate = async function(...values) {
        const result = await create.apply(this, values);
        created.push(...this.threadLinks.values());
        for (const l of created) l._fifo5740Observed = l.worker.observed;
        for (const [i, link] of created.entries()) {
          const adopt = link.snapshotAdopt;
          link.snapshotAdopt = async function(saved, ...rest) {
            // Use the supported SNAP protocol. The second control writes the
            // genuine globals, then rejects an extra unknown global inside
            // the actual Worker, before it can announce its restored row.
            const snap = probe === 'during-second' && i === 1
              ? { ...saved, globals: { ...saved.globals, __5740_unknown_global: 1 } } : saved;
            try {
              const result = await adopt.call(this, snap, ...rest);
              adoption.push({ index:i, slot:link.slot, endpoint:link.endpointIdentity,
                worker:link.worker.threadId, values:await link.readExports([
                  'get_current_thread_id','writer_cpu_id','writer_cpu_row']) });
              if (probe === 'after-first' && i === 0) throw Error('5740:after-first-native-adoption');
              return result;
            } catch (error) {
              adoption.push({ index:i, failed:true, error:error.message }); throw error;
            }
          };
        }
        return result;
      };
    }
    return setWorkers(b, ...args);
  };
  snap.restoreAtStart = async (...args) => {
    if (!load) return restore(...args);
    // The VFS boot hook canonicalizes boot Buffers before host digests exist.
    snap.registry.boot();
    const before = wasm.saveMemory(memory).data, instances = snap.natives.slice();
    const values = wasm.saveGlobals(instances.map(n => n.exports), globals), loaded = snap.loadedMeta();
    const digests = snap.registry.digests(), keys = snap.registry.ids();
    const threadsBefore = structuredClone(snap.registry.get('threads').save().json);
    const wiring = backend && { next: backend._nextSlot, free: backend._freeSlots.slice(),
      slots: [...backend.slotTid], links: [...backend.threadLinks] };
    try {
      const batch = await restore(...args);
      if (probe !== 'normal') throw Error('5740:expected-rejection-missing');
      const part = snap.registry.get('shared-heap'); await part.settle();
      const heap = part.save();
      fs.writeFileSync(path.join(dir, 'restored-heap.host'), require('../../lib/snapshot/format').encodeHost(heap.json, heap.blobs));
      fs.writeFileSync(path.join(dir, 'restored-memory.bin'), wasm.saveMemory(memory).data);
      fs.writeFileSync(path.join(dir,'restored-globals.json'),JSON.stringify(wasm.saveGlobals(snap.natives.map(n=>n.exports),globals)));
      const registrations = [], workerGlobals=[];
      for (const [slot, link] of backend.threadLinks) registrations.push({ slot, endpoint: link.endpointIdentity,
        worker: link.worker.threadId, values: await link.readExports(['get_current_thread_id', 'get_process_id',
          'writer_cpu_id', 'writer_cpu_row', 'writer_session_base']) });
      assert.equal(new Set(created.map(l => l._heapImportContext)).size, 2, 'distinct actual import mailboxes');
      for (const [slot,link] of backend.threadLinks) workerGlobals.push({slot,snap:(await link.snapshotSave()).snap});
      fs.writeFileSync(path.join(dir,'restored-worker-snaps.json'),JSON.stringify(workerGlobals));
      const RPC = require('../../lib/guest-rpc'), view = RPC.writerSessionView(memory);
      for (const r of registrations) {
        const at = (r.values.writer_cpu_row-r.values.writer_session_base)/4;
        r.row = Array.from(view.slice(at, at+RPC.WRITER.ROW_WORDS));
        assert.equal(r.row[0],r.values.writer_cpu_id); assert.equal(r.row[1],r.endpoint);
        assert.equal(r.row[3],2); assert.equal(r.row[4],r.slot);
      }
      fs.writeFileSync(path.join(dir, 'adoption.json'), JSON.stringify({ registrations, adoption,
        sharedMemoryBytes:memory.buffer.byteLength, rss:process.memoryUsage().rss,
        distinctActualMailboxes:true }, null, 2));
      return batch;
    } catch (error) {
      if (probe === 'normal') throw error;
      if (['after-first','during-second','commit-failure'].includes(probe)) {
        assert.equal(created.length,2,'both actual new links were created');
        for (const link of created) {
          assert(link._retirementComplete,'new physical link fully retired before rollback checks');
          assert.notEqual(link._fifo5740Observed.exit,null,'actual Worker exit observed');
          assert(link._fifo5740Observed.joins.length,'actual terminate Promise joined');
        }
        assert.equal(adoption.filter(r=>!r.failed).length,probe==='commit-failure'?2:1);
        if (probe==='during-second') assert.match(error.message,/no global __5740_unknown_global here/);
      }
      assert.equal(Buffer.compare(wasm.saveMemory(memory).data, before), 0, 'all memory rolled back after Worker retirement');
      assert.deepEqual(wasm.saveGlobals(instances.map(n => n.exports), globals), values, 'original globals');
      assert.deepEqual(snap.natives, instances); assert.equal(snap.loadedMeta(), loaded, 'session loaded state');
      fs.writeFileSync(path.join(dir, 'rollback-thread-diff.json'), JSON.stringify({
        first: api.firstDiff(threadsBefore, snap.registry.get('threads').save().json, '$'),
      }, null, 2));
      assert.deepEqual(snap.registry.ids(), keys); assert.deepEqual(snap.registry.digests(), digests, 'all registered host state');
      assert.equal(state.value, 0); assert(owners.length <= 1);
      if (owners.length) assert.equal(await owners[0].control({ op: 'export', sessions: [] }), null, 'heap and registration both undone');
      else assert.equal(registrations.length, 0, 'preflight never opened a heap authority');
      assert.deepEqual({ next: backend._nextSlot, free: backend._freeSlots, slots: [...backend.slotTid],
        links: [...backend.threadLinks] }, wiring, 'new physical links and scheduler wiring undone');
      assert.equal(backend._startingLinks.size, 0);
      if (probe === 'commit-failure') assert.deepEqual(commits, ['late', 'late-undo']);
      if (registrations.some(r => r.op === 'heapRegister')) assert.equal(registrations.at(-1).op, 'heapUnregister');
      fs.writeFileSync(path.join(dir, 'rollback.json'), JSON.stringify({ passed: true, commits, registrations,
        adoption, retired:created.map(l=>({slot:l.slot,retirementComplete:l._retirementComplete,
          observed:l._fifo5740Observed})), error: error.message }, null, 2));
      console.log('5740:rollback-memory-globals-registry-session-heap-workers:PASS');
      throw error;
    }
  };
  return snap;
};

}

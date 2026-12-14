'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const {MiniPe} = require('./helpers/mini-pe');
const {create, stopCondition} = require('./helpers/populous-idle-transition-6036.cjs');
function fixture({hold = false} = {}) {
  const p = new MiniPe({imports: {'KERNEL32.dll': ['CreateThread', 'Sleep', 'ExitProcess'], 'WINMM.dll': ['timeGetTime']}});
  const word = n => {const b = Buffer.alloc(4); b.writeUInt32LE(n); return b;};
  const saved = p.data('saved', 4), mode = p.data('mode', word(7)), screen = p.data('screen', 4), flags = p.data('flags', 4);
  const selectionSlot = p.data('index', 4), tid = p.data('tid', 4), done = p.data('done', 4), count = p.data('count', 4);
  const selectedAt = p.data('selectedAt', 4);
  const tab = Buffer.alloc(24); tab.writeUInt32LE(5000, 16); const table = p.data('table', tab); p.dataLabel('table', 20, 'callback');
  const sleep = n => {p.push(n); p.callImport('Sleep');};
  const burn = (name, n) => {p.movEcx(n); p.label(name); p.decEcx(); p.jnz(name);};
  p.label('entry'); p.push(tid); p.push(0); p.push(0); p.pushLabel('worker'); p.push(0); p.push(0); p.callImport('CreateThread'); sleep(1);
  p.call('init'); p.label('initAfter'); p.call('refresh'); p.label('refreshAfter');
  p.call('decide'); // This first eligible comparison MUST skip and MUST NOT stop the driver.
  burn('elapsed', 950000); // Real retired blocks advance the ordinary 5000 service clock.
  p.call('decide');
  p.call('dispatch'); // The table delay has not yet elapsed: no callback.
  burn('tableDelay', 30000); // >5000ms of ordinary service, no fabricated API result.
  p.call('dispatch'); p.label('callbackReturn'); p.movEax(1); p.storeEax(done);
  if (hold) {p.label('hold'); sleep(100); p.jmp('hold');} else {p.push(37); p.callImport('ExitProcess');}
  p.label('worker'); p.call('decoy'); p.call('decide'); sleep(10000000); p.ret(4);
  p.label('decoy'); p.callImport('timeGetTime'); p.ret();
  p.label('init'); p._b(0x56); p.callImport('timeGetTime'); p.label('initialReturn'); p._b(0x5e); p.storeEax(saved); p.ret();
  p.label('refresh'); p.callImport('timeGetTime'); p.label('refreshReturn'); p.storeEax(saved); p.jmp('refreshStored'); p.label('refreshStored'); p.ret();
  p.label('decide'); p.callImport('timeGetTime'); p.label('compareReturn'); p._b(0x8b, 0x0d); p._d(saved); p._b(0x81, 0xc1); p._d(180000); p._b(0x3b, 0xc8, 0x0f, 0x83); p._rel('skip');
  p.label('taken'); p.push(0); p.call('destination'); p.label('branchReturn'); p._b(0x83, 0xc4, 4); p.ret(); p.label('skip'); p.ret();
  p.label('destination'); p.push(10); p.call('select'); p.label('selectReturn'); p._b(0x83, 0xc4, 4); p.ret();
  p.label('select'); p._b(0x8b, 0x44, 0x24, 4); p.storeEax(selectionSlot); p.callImport('timeGetTime'); p.storeEax(selectedAt); p.ret();
  p.label('dispatch'); p.callImport('timeGetTime'); p._b(0x8b, 0x0d); p._d(selectedAt); p._b(0x03, 0x0d); p._d(table + 16);
  p._b(0x3b, 0xc1, 0x0f, 0x86); p._rel('notDue');
  p.loadEax(table + 20); p._b(0xff, 0xe0); // Table-selected tail call preserves the source frame.
  p.label('notDue'); p.ret();
  p.label('callback'); p.incMem(count); p.ret();
  const bytes = p.build('entry'), rva = bytes.readUInt32LE(0x68), entry = 0x400000 + rva;
  const pc = n => entry + p.labels.get(n), at = rva - 0x1000 + 0x200;
  const code = (n, len) => ({pc: pc(n), bytes: [...bytes.subarray(at + p.labels.get(n), at + p.labels.get(n) + len)]});
  const config = {imageBase: 0x400000, saved, mode, screen, flags, selectionSlot, table,
    returns: ['initialReturn', 'refreshReturn', 'compareReturn'].map(pc), refreshAfter: pc('refreshStored'),
    taken: pc('taken'), skipped: pc('skip'), destination: pc('destination'), select: pc('select'),
    branchReturn: pc('branchReturn'), selectReturn: pc('selectReturn'), callback: pc('callback'), callbackReturn: pc('callbackReturn'),
    code: [code('initialReturn', 7), code('compareReturn', 20), code('dispatch', 7), code('callback', 6)]};
  return {bytes, config, done, count};
}
async function actual(wasm) {
  const {ThreadManager} = require('../lib/thread-manager'), {createHostImports} = require('../lib/host-imports');
  const {checkLoadPeEntry} = require('../lib/process-boot'), {createServiceClock} = require('../lib/batch-clock');
  const module = new WebAssembly.Module(fs.readFileSync(wasm)), runs = [];
  for (const kind of ['off', 'on', 'default', 'stale', 'wrong-return', 'wrong-source']) {
    const spec = fixture(), clock = createServiceClock(), memory = new WebAssembly.Memory({initial: 8192, maximum: 8192, shared: true});
    let tm, exit = null, e, stale = false, reads = 0;
    function imports() {
      const ctx = {getMemory: () => memory.buffer, guestNowMs: () => {reads++; return clock.getTicks();}, onExit: c => {exit = c;}};
      const imp = createHostImports(ctx); imp.host.memory = memory;
      Object.assign(imp.host, {create_thread: (...a) => tm.createThread(...a), wait_single: (...a) => tm.waitSingle(...a), exit_thread: c => tm.exitThread(c)});
      clock.wrapImports(imp.host); imp.__setInstance = i => {ctx.exports = i.exports;}; return imp;
    }
    const imp = imports(), host = {};
    for (const k of ['log', 'log_i32', 'log_api_exit', 'log_eip']) {host[k] = imp.host[k]; imp.host[k] = function(...a) {return Reflect.apply(host[k], this, a);};}
    const native = new WebAssembly.Instance(module, imp); e = native.exports; imp.__setInstance(native);
    new Uint8Array(memory.buffer).set(spec.bytes, e.get_staging()); checkLoadPeEntry(e.load_pe(spec.bytes.length));
    const main = clock.wrapInstance(native);
    tm = new ThreadManager(module, memory, main, imports, {instantiateCooperative: (m, i) => clock.wrapInstance(new WebAssembly.Instance(m, i))}); tm._log = () => {};
    const config = {...spec.config};
    if (kind === 'wrong-return') config.returns = config.returns.map(x => x + 1);
    if (kind === 'wrong-source') config.callbackReturn++;
    const diag = create({...(kind === 'default' ? {} : {enabled: !['off'].includes(kind)}), host, getExports: () => e,
      getBuffer: () => memory.buffer, isMain: x => !stale && x.get_blocks_now === tm.mainInstance.exports.get_blocks_now, config});
    diag.bind(); if (kind === 'stale') stale = true;
    try {
      let firstSkipObserved = false;
      for (let n = 0; n < 3000 && exit === null; n++) {
        if (e.get_yield_reason() === 1) tm.checkMainYield();
        if (!e.get_yield_reason()) main.exports.run(1000);
        await tm.spawnPending(); tm.runSlice(10);
        const s = diag.snapshot();
        if (kind === 'on' && s.rows.some(r => r.branch && !r.branch.taken) && !s.rows.some(r => r.callback)) {
          firstSkipObserved = true; assert.equal(stopCondition(s, {mode: 7, screen: 0}), null);
        }
      }
      const state = diag.close(), snapshot = JSON.stringify(state); host.log_eip(-263); host.log_api_exit(); assert.equal(JSON.stringify(diag.snapshot()), snapshot);
      assert.equal(exit, 37); assert(state.rows.length <= 16); assert(Buffer.byteLength(snapshot) <= 32768);
      if (kind === 'on') {
        assert(firstSkipObserved); assert.deepEqual(state.errors, []); assert.equal(state.rows.length, 4);
        assert.deepEqual(state.rows.slice(2).map(r => r.branch.taken), [false, true]);
        assert(state.rows.slice(0, 2).every(r => r.postStore.equalReturnedEAX));
        assert(state.rows.every(r => r.stdcallDelta === 4 && r.completedESP === r.entryESP + 4 && r.callerReturn.eax === r.eax));
        const r = state.rows[3]; assert(r.eax > r.predicate.threshold); assert(r.branch.sameEAX && r.branch.sameThreshold);
        assert.equal(r.selection.index, 10); assert.equal(r.selection.tableDelay, 5000);
        assert.equal(r.callback.pc, spec.config.callback); assert.equal(r.callback.returnPC, spec.config.callbackReturn);
        assert.equal(r.callback.sourceFrame[0].value, spec.config.callbackReturn); assert.equal(stopCondition(state), 'callback-entry');
      } else if (kind === 'wrong-source') assert.deepEqual(state.errors, ['wrong callback source']);
      else {assert.equal(state.rows.length, 0); assert.deepEqual(state.errors, []);}
      const t2 = [...tm.threads.values()].find(t => t.instance.exports.get_current_thread_id() === 2).instance.exports;
      const rejected = create({enabled: true, host: {}, getExports: () => t2, getBuffer: () => memory.buffer, isMain: () => false, config});
      assert.throws(() => rejected.bind(), /main PE binding/); rejected.close();
      const regs = x => Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi','eflags'].map(k => [k, x['get_' + k]() >>> 0]));
      if (state.api) assert(Object.values(state.api.restored).every(Boolean));
      runs.push({kind, state, architecture: {main: regs(e), tid2: regs(t2), done: e.guest_read32(spec.done), count: e.guest_read32(spec.count), api: e.get_api_calls(), reads, clock: clock.getTicks()}});
    } finally {diag.close(); tm.closeNamedEventAuthority();}
  }
  assert.deepEqual(runs[0].architecture, runs[1].architecture); assert.deepEqual(runs[0].architecture, runs[2].architecture);
  const skip = {predicate: {eligible: true}, branch: {taken: false}};
  assert.equal(stopCondition({rows: [skip]}, {mode: 7, screen: 0}), null, 'first skip is not completion');
  assert.equal(stopCondition({rows: Array(16).fill(skip)}), 'completed-return-cap');
  assert.equal(stopCondition({rows: [skip]}, {mode: 2, screen: 20}), 'alternative-frontend-state');
  assert.equal(stopCondition({rows: [skip]}, null, true), 'deadline');
  console.log(JSON.stringify({pass: true, realServiceClock: true, runs}));
}
module.exports = {fixture};
if (require.main === module) actual(process.argv.find(a => a.startsWith('--wasm='))?.slice(7) || 'build/wine-assembly.wasm').catch(e => {console.error(e); process.exitCode = 1;});

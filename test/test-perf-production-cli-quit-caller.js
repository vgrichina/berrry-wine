'use strict';

// Execute the actual CLI parser, scheduled-input dispatch, stop fence and
// completion call without a guest VM. Native full512/record controls remain in
// test-perf-production-cli-quit.cjs. No game media or retained run is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function checkCaller(source) {
  const slice = (from, to) => {
    const start = source.indexOf(from), end = source.indexOf(to, start);
    assert.ok(start >= 0 && end > start, `CLI source boundaries: ${from}`);
    return source.slice(start, end);
  };
  const parser = slice('  const scheduledInput = [];', '  // skipIntro presses:');
  const top = slice('    if (perfProduction) perfProduction.top(batch);',
    '    // All-instance counters');
  const dispatch = slice('    // Inject scheduled input events at the right batch',
    '    const eipBefore = instance.exports.get_eip();');
  const complete = slice('  if (perfProduction) await perfProduction.complete({',
    '  // A --vlan-wire run');
  assert.ok(source.indexOf(top) < source.indexOf(dispatch), 'observe top before scheduled Quit');
  let count = 0;
  const failures = [];
  async function test(name, fn) {
    try { await fn(); count++; console.log('PASS CLI caller ' + name); }
    catch (error) { failures.push(name + ': ' + error.message); }
  }
  function fixture(inputSpec = '3:stop', overrides = {}) {
    const calls = [], ack = [], completions = [];
    const context = vm.createContext({
      INPUT_SPEC: inputSpec, terminationSignal: null, stopped: false,
      hostExitRequested: false, memoryGuestExitCode: null,
      logs: [], flushLogs() { calls.push('flush'); },
      LATENCY_STATS: false, diagnosticActionSequence: 0, control: null,
      inputConsumptionTrace: { schedule() {}, enqueue: value => value },
      instance: { exports: {} }, PNG: null, inputQueue: [], inputEvent: null,
      renderer: { inputQueue: [], windows: { 1: { hwnd: 1, title: 'Ready', visible: true } },
        peekKeyDownState: () => 0 },
      perfProduction: {
        top(batch) { calls.push('top:' + batch); },
        acknowledgeQuit(value) { calls.push('ack:' + value.batch); ack.push(value); },
        async complete(value) { calls.push('complete'); completions.push(value); },
      },
      ...overrides,
    });
    vm.runInContext(parser, context);
    return { context, calls, ack, completions,
      async batches(batches) {
        context.testBatches = batches;
        // The break belongs to the production stop fence. A step sentinel
        // proves this path exits before any guest batch at the stop boundary.
        await vm.runInContext('(async () => { for (const batch of testBatches) {' +
          top + '\nlet injectedInputThisBatch = false;\n' + dispatch +
          '\nthrow new Error("unexpected guest STEP at " + batch); } })()', context);
      },
      async complete() { await vm.runInContext('(async () => {' + complete + '})()', context); },
    };
  }
  await test('scheduled Quit acknowledges the actual input at its top before completion', async () => {
    const f = fixture('3:stop');
    await f.batches([3, 4]); await f.complete();
    assert.equal(f.context.stopped, true);
    assert.equal(f.ack.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(f.ack[0])), { kind: 'scheduled-stop', batch: 3, inputSpec: '3:stop' });
    assert.deepEqual(f.calls, ['top:3', 'ack:3', 'flush', 'complete']);
    assert.equal(f.completions[0].normalExit, false);
    assert.equal(f.completions[0].exitCode, null, 'do not invent guest ExitProcess');
  });
  await test('completion supplies explicit null signal', async () => {
    const f = fixture(); await f.complete();
    assert.equal(f.completions[0].terminationSignal, null);
    assert.equal(f.completions[0].inputsReleased, true);
  });
  await test('normal guest ExitProcess stays distinct', async () => {
    const f = fixture('', { hostExitRequested: true, memoryGuestExitCode: 0 });
    await f.complete();
    assert.equal(f.completions[0].normalExit, true);
    assert.equal(f.completions[0].exitCode, 0);
    assert.equal(f.ack.length, 0);
  });
  for (const signal of ['SIGTERM', 'SIGINT', 'IPC_EOF']) {
    await test(signal + ' is forwarded and never acknowledged', async () => {
      const f = fixture('3:stop', { terminationSignal: signal, hostExitRequested: true });
      await f.batches([3]); await f.complete();
      assert.equal(f.ack.length, 0);
      assert.equal(f.completions[0].normalExit, false);
      assert.equal(f.completions[0].terminationSignal, signal);
    });
  }
  await test('late stop cannot acknowledge a different top batch', async () => {
    const f = fixture(); await f.batches([4]); assert.equal(f.ack.length, 0);
  });
  await test('snapshot serialization retains explicit stop provenance', async () => {
    const f = fixture();
    vm.runInContext('const saved = JSON.stringify(scheduledInput); scheduledInput.length = 0;' +
      'scheduledInput.push(...JSON.parse(saved));', f.context);
    await f.batches([3]); assert.equal(f.ack.length, 1);
  });
  await test('a preceding stop cannot acknowledge a later planned stop in the same batch', async () => {
    const f = fixture();
    vm.runInContext("scheduledInput.unshift({batch:3, action:'stop'});", f.context);
    await f.batches([3]); assert.equal(f.ack.length, 0);
  });
  await test('unplanned stop is not acknowledged', async () => {
    const f = fixture('');
    vm.runInContext("scheduledInput.push({batch:3, action:'stop'});", f.context);
    await f.batches([3]); assert.equal(f.ack.length, 0);
  });
  for (const action of ['wait-title-snapshot', 'wait-title-windows-snapshot']) {
    await test(action + ' cannot become acknowledged Quit', async () => {
      const f = fixture('3:' + action + ':Ready:10');
      await f.batches([3]); assert.equal(f.context.stopped, true); assert.equal(f.ack.length, 0);
    });
  }
  await test('wait-title generated stop cannot acknowledge planned Quit', async () => {
    const f = fixture('3:wait-title-dump-stop:Ready:10,3:stop');
    // Execute the real title-match branch to produce its diagnostic stop,
    // then the real dispatch for that generated stop and the planned stop.
    f.context.batch = 3;
    vm.runInContext('const ev = scheduledInput.shift(); if (false) {' +
      slice("      } else if (ev.action === 'wait-title') {", "      } else if (ev.action === 'wait-title-windows-snapshot') {") +
      '} scheduledInput.splice(0, 2);', f.context);
    await f.batches([3]); assert.equal(f.ack.length, 0);
  });
  for (const held of ['queue', 'mouse', 'key']) {
    await test('held ' + held + ' remains visible to closure gate', async () => {
      const f = fixture();
      if (held === 'queue') f.context.inputQueue.push({ msg: 0x100 });
      if (held === 'mouse') f.context.renderer._mouseButtonsMask = 1;
      if (held === 'key') f.context.renderer.peekKeyDownState = vk => vk === 65 ? 0x8000 : 0;
      await f.complete(); assert.equal(f.completions[0].inputsReleased, false);
    });
  }
  await test('ordinary scheduled Stop works with no perf hook', async () => {
    const f = fixture('3:stop', { perfProduction: null });
    await f.batches([3]); assert.equal(f.context.stopped, true); assert.equal(f.ack.length, 0);
  });
  assert.deepEqual(failures, [], `${count} passed; caller regressions:\n${failures.join('\n')}`);
  console.log(`PASS actual CLI caller: ${count} cases`);
}

if (require.main === module) {
  const source = fs.readFileSync(process.argv.includes('--stdin-source') ? 0 : path.join(__dirname, 'run.js'), 'utf8');
  checkCaller(source).catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = { checkCaller };

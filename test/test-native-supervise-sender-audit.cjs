'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const cp = require('node:child_process'), assert = require('node:assert/strict');
const native = require('../tools/native-supervise.cjs');
const proc = require('../tools/native-proc.cjs');

// Small authored processes only; every fixture has an independent finite life.
if (process.argv[2] === 'inner') {
  const dir = process.argv[3], now = Date.now() / 1000;
  native.supervise(path.join(dir, 'inner'), [process.execPath, __filename, 'leaf', dir], {
    level: 'pgid', deadline: now + 8, cleanup_deadline: now + 10, grace: 0.2,
    stdio: 'ignore', pollMs: 20,
    ...(process.argv[4] === 'disable' ? {signalAudit: null} : {}),
  }).then(r => { process.exitCode = native.exitStatus(r); });
} else if (process.argv[2] === 'leaf') {
  process.on('SIGTERM', () => setTimeout(() => process.exit(0), 100));
  fs.writeFileSync(path.join(process.argv[3], 'ready'), String(process.pid));
  setTimeout(() => process.exit(7), 6000);
} else {
  const {test} = require('node:test');
  const originalAudit = process.env.NATIVE_SUPERVISE_SIGNAL_AUDIT;
  delete process.env.NATIVE_SUPERVISE_SIGNAL_AUDIT;
  process.on('exit', () => {
    if (originalAudit !== undefined) process.env.NATIVE_SUPERVISE_SIGNAL_AUDIT = originalAudit;
  });
  const rows = file => fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
  function temporary(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-sender-audit-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    return dir;
  }
  function noSurvivors(receipt) {
    assert.equal(receipt.leaked, false);
    for (const pid of receipt.tracked) assert.equal(proc.alive(pid), false, 'owned process closed: ' + pid);
  }

  for (const customEnv of [false, true]) test('disk cleanup audits the actual nested receiver, distinct generations and API returns' + (customEnv ? ' with custom env' : ''), {timeout: 15000}, async t => {
    const dir = temporary(t), file = path.join(dir, 'sends.jsonl'), now = Date.now() / 1000;
    const env = customEnv ? {...process.env, NATIVE_SUPERVISE_SIGNAL_AUDIT: path.join(dir, 'wrong.jsonl')} : undefined;
    const r = await native.supervise(path.join(dir, 'outer'), [process.execPath, __filename, 'inner', dir], {
      level: 'pgid', deadline: now + 8, cleanup_deadline: now + 11, grace: 0.5, pollMs: 20,
      // The explicit API option alone must follow the controlled nested scope.
      stdio: 'ignore', signalAudit: path.relative(process.cwd(), file), env,
      disk: {path: dir, minFreeBytes: 1, pollMs: 20,
        readFree: () => fs.existsSync(path.join(dir, 'ready')) ? 0 : 100},
    });
    const inner = JSON.parse(fs.readFileSync(path.join(dir, 'inner', 'receipt.json')));
    t.diagnostic(JSON.stringify({fixture: 'nested-option-propagation', outer: r, inner, journal: rows(file), historicalSender: 'UNKNOWN'}));
    assert.equal(r.terminationCause.source, 'disk-guard');
    assert.equal(inner.terminationCause.source, 'incoming-signal');
    assert.equal(inner.events.find(e => e.kind === 'incoming-signal').siginfo, null);
    assert.notEqual(r.lifecycleGeneration, inner.lifecycleGeneration);
    const journal = rows(file);
    const send = journal.find(e => e.phase === 'attempt' && e.lifecycleGeneration === r.lifecycleGeneration && e.target.pid === inner.receiver.pid);
    assert(send, 'outer production send site names the inner receiver');
    assert.equal(send.caller.pid, process.pid);
    assert.equal(send.caller.startToken, r.receiver.startToken);
    assert.equal(send.caller.bootId, inner.receiver.bootId);
    assert.equal(send.target.expectedStartToken, inner.receiver.startToken);
    assert.equal(send.target.observed.startToken, inner.receiver.startToken);
    assert.equal(send.target.observed.pgid, inner.receiver.pgid);
    assert.equal(send.target.observed.sid, inner.receiver.sid);
    assert.equal(send.target.kind, 'process');
    assert.equal(send.reason, 'disk low space');
    assert.equal(send.cause.source, 'disk-guard');
    assert.equal(send.signal, 'SIGTERM');
    assert.notEqual(inner.targetScope.pgid, inner.receiver.pgid);
    assert(journal.some(e => e.lifecycleGeneration === inner.lifecycleGeneration && e.phase === 'attempt'));
    for (const attempt of journal.filter(e => e.phase === 'attempt')) {
      const result = journal.find(e => e.phase === 'result' && e.lifecycleGeneration === attempt.lifecycleGeneration && e.attempt === attempt.attempt);
      assert(result, 'each send attempt has its own result');
      assert(journal.indexOf(attempt) < journal.indexOf(result));
      assert.equal(result.outcome, 'returned');
      assert.equal(result.returned, true);
      assert.equal(result.delivery, 'unverified');
    }
    assert.equal(r.senderAudit.failures, 0);
    assert.equal(inner.senderAudit.failures, 0);
    assert.equal(inner.senderAudit.path, file, 'forward the resolved selected path');
    if (customEnv) assert.equal(env.NATIVE_SUPERVISE_SIGNAL_AUDIT, path.join(dir, 'wrong.jsonl'), 'caller env is unchanged');
    assert(!fs.existsSync(path.join(dir, 'wrong.jsonl')));
    for (const row of journal) {
      assert(!('command' in row)); assert(!('env' in row));
    }
    assert(fs.statSync(file).size < 64000, 'small run-owned fixture output');
    noSurvivors(r); noSurvivors(inner);
    console.log(JSON.stringify({fixture: 'nested-disk-sender-audit', receiver: inner.receiver,
      outerGeneration: r.lifecycleGeneration, innerGeneration: inner.lifecycleGeneration,
      send, journal, journalRecords: journal.length, noTrackedSurvivors: true, historicalSender: 'UNKNOWN'}));
  });

  for (const innerDisabled of [false, true]) test('null opt-out stops inherited auditing at ' + (innerDisabled ? 'inner' : 'outer') + ' scope', {timeout: 15000}, async t => {
    const dir = temporary(t), file = path.join(dir, 'sends.jsonl'), now = Date.now() / 1000;
    const r = await native.supervise(path.join(dir, 'outer'), [process.execPath, __filename, 'inner', dir, ...(innerDisabled ? ['disable'] : [])], {
      level: 'pgid', deadline: now + 8, cleanup_deadline: now + 11, grace: 0.5, pollMs: 20,
      stdio: 'ignore', signalAudit: innerDisabled ? file : null,
      env: {...process.env, NATIVE_SUPERVISE_SIGNAL_AUDIT: file},
      disk: {path: dir, minFreeBytes: 1, pollMs: 20,
        readFree: () => fs.existsSync(path.join(dir, 'ready')) ? 0 : 100},
    });
    const inner = JSON.parse(fs.readFileSync(path.join(dir, 'inner', 'receipt.json')));
    assert.equal(inner.senderAudit, null);
    assert.equal(r.terminationCause.source, 'disk-guard');
    assert.equal(inner.terminationCause.source, 'incoming-signal');
    if (innerDisabled) assert(rows(file).every(e => e.lifecycleGeneration === r.lifecycleGeneration));
    else { assert.equal(r.senderAudit, null); assert(!fs.existsSync(file)); }
    noSurvivors(r); noSurvivors(inner);
  });

  test('CLI opt-in preserves deadline and KILL escalation for an owned TERM-resistant child', {timeout: 10000}, t => {
    const dir = temporary(t), file = path.join(dir, 'sends.jsonl'), now = Date.now() / 1000;
    const p = cp.spawnSync(process.execPath, [path.resolve('tools/native-supervise.cjs'), path.join(dir, 'cli'),
      String(now + 1.5), String(now + 4), '--level=pgid', '--grace=0.1', '--signal-audit=' + file,
      '--', process.execPath, '-e', "process.on('SIGTERM',()=>{});setTimeout(()=>process.exit(9),6000)"],
    {encoding: 'utf8', timeout: 7000});
    assert.ifError(p.error);
    assert.equal(p.status, 137, p.stderr);
    const r = JSON.parse(fs.readFileSync(path.join(dir, 'cli', 'receipt.json')));
    assert.equal(r.terminationCause.source, 'runtime-deadline');
    assert.equal(r.signal, 'SIGKILL');
    assert(!r.events.some(e => e.kind === 'incoming-signal'));
    assert.deepEqual(rows(file).filter(e => e.phase === 'attempt').map(e => e.signal), ['SIGTERM', 'SIGKILL']);
    assert.equal(r.senderAudit.records, 4);
    noSurvivors(r);
  });

  for (const inherited of [false, true]) test((inherited ? 'environment' : 'CLI option') + ' audit opt-in reaches a nested supervisor', {timeout: 10000}, t => {
    const dir = temporary(t), file = path.join(dir, 'sends.jsonl'), now = Date.now() / 1000;
    const p = cp.spawnSync(process.execPath, [path.resolve('tools/native-supervise.cjs'), path.join(dir, 'cli'),
      String(now + 1.5), String(now + 4), '--level=pgid', '--grace=0.5',
      ...(inherited ? [] : ['--signal-audit=' + file]),
      '--', process.execPath, __filename, 'inner', dir], {
      encoding: 'utf8', timeout: 7000,
      env: inherited ? {...process.env, NATIVE_SUPERVISE_SIGNAL_AUDIT: file} : {...process.env},
    });
    assert.ifError(p.error); assert.equal(p.status, 0, p.stderr);
    const r = JSON.parse(fs.readFileSync(path.join(dir, 'cli', 'receipt.json')));
    const inner = JSON.parse(fs.readFileSync(path.join(dir, 'inner', 'receipt.json')));
    assert.equal(r.terminationCause.source, 'runtime-deadline');
    assert.equal(inner.terminationCause.source, 'incoming-signal');
    assert.equal(inner.events.find(e => e.kind === 'incoming-signal').siginfo, null);
    const journal = rows(file);
    assert(journal.some(e => e.lifecycleGeneration === inner.lifecycleGeneration && e.phase === 'attempt'));
    const send = journal.find(e => e.phase === 'attempt' && e.lifecycleGeneration === r.lifecycleGeneration && e.target.pid === inner.receiver.pid);
    assert(send); assert.equal(send.target.expectedStartToken, inner.receiver.startToken);
    assert.equal(send.caller.startToken, r.receiver.startToken);
    assert.equal(send.cause.source, 'runtime-deadline');
    noSurvivors(r); noSurvivors(inner);
  });

  for (const enabled of [false, true]) test(enabled ? 'audit write failure cannot prevent disk cancellation' : 'omitted opt-in creates no sender journal', {timeout: 10000}, async t => {
    const dir = temporary(t), now = Date.now() / 1000;
    const r = await native.supervise(path.join(dir, 'scope'), [process.execPath, __filename, 'leaf', dir], {
      level: 'pgid', deadline: now + 5, cleanup_deadline: now + 7, grace: 0.2, stdio: 'ignore',
      ...(enabled ? {signalAudit: dir} : {}), // EISDIR, without changing termination.
      disk: {path: dir, minFreeBytes: 1, pollMs: 20,
        readFree: () => fs.existsSync(path.join(dir, 'ready')) ? 0 : 100},
    });
    assert.equal(r.terminationCause.source, 'disk-guard');
    assert.equal(r.exit, 0);
    if (enabled) {
      assert(r.senderAudit.failures >= 2);
      assert.equal(r.senderAudit.records, 0);
      assert.equal(r.senderAudit.firstError.code, 'EISDIR');
    } else assert.equal(r.senderAudit, null);
    noSurvivors(r);
  });
}

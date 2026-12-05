'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {create, sha} = require('./heroes3-runtime-entry.cjs');

async function run(guard) {
  if (typeof guard !== 'function') throw Error('TEST_STORAGE_GUARD_REQUIRED');
  guard(4096);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'heroes3-entry-'));
  const results = [];
  const entry = path.join(base, 'host.cjs'), dependency = path.join(base, 'dependency.cjs');
  const dep = Buffer.from('module.exports = "AUTHENTICATED_PRIVATE_HOST";\n');
  const sourcesFor = code => new Map([[entry, {source: Buffer.from(code), sha256: sha(code)}],
    [dependency, {source: dep, sha256: sha(dep)}]]);
  const absence = pid => {
    assert(!fs.existsSync('/proc/' + pid), 'independent /proc absence');
    assert.throws(() => process.kill(pid, 0), e => e.code === 'ESRCH', 'independent kill0 ESRCH');
    return {procAbsent: true, kill0: 'ESRCH'};
  };
  try {
    for (const mode of ['success', 'code7', 'setup-failure', 'timeout', 'cancellation']) {
      const controller = new AbortController();
      const code = mode === 'success' || mode === 'code7'
        ? `console.log(require('./dependency'));console.error('stderr');process.exitCode=${mode === 'code7' ? 7 : 0};\n`
        : "process.on('SIGTERM',()=>{});console.log(require('./dependency'));setInterval(()=>{},100);\n";
      const api = create({root: path.join(base, mode), guard, sources: sourcesFor(code)});
      let pid, timer;
      const result = await api.run({entry, signal: controller.signal,
        timeoutMs: mode === 'timeout' ? 150 : 3000, graceMs: 100, closeMs: 2000,
        onChild: child => { pid = child.pid; },
        setup(child, logs) {
          if (mode === 'setup-failure') throw Error('EXPECTED_SETUP_FAILURE');
          if (mode === 'cancellation') {
            // Cancel only after authenticated source consumption, independently
            // of host startup speed. This exercises an active real child.
            child.stdout.once('data', () => controller.abort());
          }
          return () => clearTimeout(timer);
        }});
      const r = result.receipt;
      assert(r.exit, 'real close'); assert(r.stdoutEOF); assert(r.stderrEOF);
      assert(r.identityAbsent); assert(!r.cleanupFailure);
      assert(r.writerReceipt, 'launcher awaited writer.done');
      assert(r.writerReceipt.stdoutEOF); assert(r.writerReceipt.stderrEOF);
      assert.equal(r.writerReceipt.terminalError, undefined);
      if (mode === 'success') { assert.equal(result.status, 'success'); assert.equal(r.exit.code, 0); }
      else assert.equal(result.status, 'failed');
      if (mode === 'code7') assert.equal(r.exit.code, 7);
      if (mode === 'setup-failure') assert.match(r.failure, /EXPECTED_SETUP_FAILURE/);
      if (mode === 'timeout') assert.match(r.failure, /LAUNCH_DEADLINE/);
      if (mode === 'cancellation') assert.match(r.failure, /LAUNCH_CANCELLED/);
      assert.equal(api.state(), 'closed');
      await assert.rejects(api.run({entry}), /ENTRY_ALREADY_CLOSED/);
      results.push({mode, ...result, independent: absence(pid)});
    }
    // Missing dependencies stay fatal even when original host code catches them.
    for (const [mode, code, error] of [
      ['caught-package', "try { require('UNPREPARED_PACKAGE_FIXTURE'); } catch {}", /UNPREPARED_PACKAGE/],
      ['late-caught-import', "setImmediate(()=>{try { require('./missing'); } catch {}});", /UNPREPARED_HOST_IMPORT/],
      ['caught-host-read', "try { require('fs').readFileSync(__dirname+'/unprepared.json'); } catch {}", /UNPREPARED_HOST_READ/],
      ['probe-guest', "try { new WebAssembly.Memory({initial:1}); } catch {}", /DEPENDENCY_PROBE_GUEST_REFUSED/],
    ]) {
      let pid;
      const result = await create({root: path.join(base, mode), guard, sources: sourcesFor(code)})
        .run({entry, dependencyProbe: mode === 'probe-guest', reportImports: true,
          onChild: child => { pid = child.pid; }});
      const r = result.receipt;
      assert.equal(result.status, 'failed');
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      assert(r.writerReceipt && r.writerReceipt.stdoutEOF && r.writerReceipt.stderrEOF);
      assert.match(fs.readFileSync(path.join(base, mode, 'startup-logs', 'stdout.log'), 'utf8'), error);
      results.push({mode, ...result, independent: absence(pid)});
    }
    const before = new AbortController(); before.abort();
    const cancelled = create({root: path.join(base, 'pre-aborted'), guard, sources: sourcesFor('')});
    await assert.rejects(cancelled.run({entry, signal: before.signal}), /ENTRY_CANCELLED/);
    assert(!fs.existsSync(path.join(base, 'pre-aborted')));
    // Missing/corrupt host inputs fail before child creation. Never weaken a
    // real storage guard to test its first-refusal behavior.
    const corrupt = sourcesFor('console.log(1)'); corrupt.get(entry).sha256 = '0'.repeat(64);
    let spawned = false;
    await assert.rejects(create({root: path.join(base, 'corrupt'), guard, sources: corrupt})
      .run({entry, onChild: () => { spawned = true; }}), /HOST_IDENTITY/);
    assert.equal(spawned, false);
    return {pass: true, fixtureOnly: true, results, preparationChecks: ['pre-aborted', 'corrupt-host', 'reuse-refused']};
  } finally { fs.rmSync(base, {recursive: true, force: true}); }
}
module.exports = {run};

'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {create, sha, registeredGame, resolveGame} = require('./heroes3-runtime-entry.cjs');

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
    guard(16384);
    const mediaFile = path.join(base, 'original.bin'), inputFile = path.join(base, 'input.bin');
    guard(4096); fs.writeFileSync(mediaFile, 'original');
    guard(4096); fs.writeFileSync(inputFile, '1:keydown:13');
    const pin = file => ({path: file, bytes: fs.statSync(file).size, sha256: sha(fs.readFileSync(file))});
    const app = {exe: mediaFile, dlls: [], files: [], requiredFiles: true};
    const registry = Buffer.from('module.exports={APPS:{heroes3_demo:' + JSON.stringify(app) + '}};');
    const registrySources = new Map([[path.resolve(__dirname, '../lib/apps.js'),
      {source: registry, sha256: sha(registry)}]]);
    const game = {manifestSha256: sha(JSON.stringify(registeredGame(registrySources))),
      media: [pin(mediaFile)], dependencies: [{...pin(inputFile), kind: 'input'}]};
    const gameArgs = ['--app=heroes3_demo', '--wasm=' + path.resolve(require('./heroes3-runtime-entry.cjs').identities.module.path),
      '--no-build', '--input-file=' + inputFile];
    assert.equal(resolveGame(registrySources, game, gameArgs).snapshot, 'inactive');
    assert.throws(() => resolveGame(registrySources, {...game, dependencies: []}, gameArgs), /GAME_DEPENDENCY_SET/);
    assert.throws(() => resolveGame(registrySources, game, [...gameArgs, '--exe=' + mediaFile]), /ORIGINAL_GAME_SELECTION/);
    assert.throws(() => resolveGame(registrySources, game, [...gameArgs, '--app=other']), /GAME_ARGUMENT/);
    assert.throws(() => resolveGame(registrySources, {...game, manifestSha256: '0'.repeat(64)}, gameArgs), /GAME_MANIFEST_IDENTITY/);
    assert.throws(() => resolveGame(registrySources, {...game, media: [{...pin(mediaFile), path: mediaFile + '-missing'}]}, gameArgs), /GAME_MEDIA_PATH/);
    assert.throws(() => resolveGame(registrySources, {...game, media: [pin(mediaFile), pin(mediaFile)]}, gameArgs), /DUPLICATE_MEDIA_PIN/);
    const snapshotArgs = [...gameArgs, '--snapshot-load=' + inputFile];
    assert.throws(() => resolveGame(registrySources, game, snapshotArgs), /GAME_DEPENDENCY_SET/);
    assert.equal(resolveGame(registrySources, {...game, dependencies: [...game.dependencies,
      {...pin(inputFile), kind: 'snapshot'}]}, snapshotArgs).snapshot, 'identity-checked-not-restored');
    assert.throws(() => resolveGame(registrySources, {...game, dependencies: [...game.dependencies,
      {...pin(inputFile), kind: 'snapshot', sha256: '0'.repeat(64)}]}, snapshotArgs), /FILE_IDENTITY/);
    assert.throws(() => resolveGame(registrySources, game,
      [...gameArgs, '--input=1:keydown:13']), /GAME_INPUT_CONFLICT/);
    assert.throws(() => resolveGame(registrySources, game,
      [...gameArgs, '--snapshot-save=1:unexpected']), /ORIGINAL_GAME_SELECTION_REQUIRED/);
    assert.throws(() => resolveGame(registrySources, game,
      [...gameArgs, '--vfs-mount=missing-equals']), /GAME_MOUNT_ARGUMENT/);
    const originalPin = pin(mediaFile);
    guard(4096); fs.writeFileSync(mediaFile, 'modified');
    assert.throws(() => resolveGame(registrySources, {...game, media: [originalPin]}, gameArgs), /FILE_IDENTITY/);
    fs.unlinkSync(mediaFile);
    assert.throws(() => resolveGame(registrySources, {...game, media: [originalPin]}, gameArgs), /ENOENT/);
    const inputPin = pin(inputFile);
    for (const mode of ['fd-authentic', 'fd-unpinned', 'fd-drift']) {
      const code = `const fs=require('fs');const file=${JSON.stringify(inputFile)};
        const read=()=>{try{const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NONBLOCK);
        const b=Buffer.alloc(fs.fstatSync(fd).size);fs.readSync(fd,b,0,b.length,null);fs.closeSync(fd);
        console.log('INPUT='+b.toString());}catch(e){console.error(e.message);}};
        ${mode === 'fd-drift' ? "console.log('READY');process.stdin.once('data',()=>{read();process.stdin.pause();});" : 'read();'}`;
      let pid;
      const result = await create({root: path.join(base, mode), guard, sources: sourcesFor(code),
        inputs: mode === 'fd-unpinned' ? [] : [inputPin]})
        .run({entry, dependencyProbe: true, reportImports: true, onChild: c => {pid = c.pid;},
          setup(c) {
            if (mode === 'fd-drift') c.stdout.once('data', () => {
              guard(4096); fs.writeFileSync(inputFile, '2:keydown:13'); c.stdin.end('read');
            });
          }});
      const r = result.receipt;
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      assert(r.writerReceipt?.stdoutEOF && r.writerReceipt?.stderrEOF);
      const out = fs.readFileSync(path.join(base, mode, 'startup-logs/stdout.log'), 'utf8');
      if (mode === 'fd-authentic') {assert.equal(result.status, 'success'); assert.match(out, /INPUT=1:keydown:13/);}
      else {assert.equal(result.status, 'failed'); assert.match(out, mode === 'fd-drift' ? /CHILD_INPUT_DRIFT/ : /UNPREPARED_FILE/);}
      results.push({mode, ...result, output: out, independent: absence(pid)});
    }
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
      ['caught-worker', "try { new (require('node:worker_threads').Worker)(''); } catch {}", /NESTED_HOST_NOT_PREPARED Worker/],
      ['probe-worker', "try { new (require('node:worker_threads').Worker)(__filename,{workerData:{role:'desktop-authority'}}); } catch {}", /NESTED_HOST_NOT_PREPARED Worker/],
    ]) {
      let pid;
      const result = await create({root: path.join(base, mode), guard, sources: sourcesFor(code)})
        .run({entry, dependencyProbe: mode.startsWith('probe-'), reportImports: true,
          onChild: child => { pid = child.pid; }});
      const r = result.receipt;
      assert.equal(result.status, 'failed');
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      assert(r.writerReceipt && r.writerReceipt.stdoutEOF && r.writerReceipt.stderrEOF);
      const log = name => {
        const file = path.join(base, mode, 'startup-logs', name + '.log');
        return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      };
      assert.match(log('stdout'), error, JSON.stringify({mode, receipt: r, stderr: log('stderr')}));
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

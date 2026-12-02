'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const P = require('../tools/wasm-replay-profile.cjs');

test('postprocessor retains exact success, nonzero, signal, spawn error, timeout and output overflow', async () => {
  assert.equal(typeof P.runBounded, 'function', 'maintained bounded postprocessor required');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-postprocess-'));
  try {
    const run = (source, options = {}) => P.runBounded(process.execPath, ['-e', source], { output: dir, prefix: 'fixture', timeoutMs: 3000, maxBytes: 4096, ...options });
    let r = await run('process.stdout.write("exact stdout");process.stderr.write("exact stderr")');
    assert.equal(r.ok, true); assert.equal(r.status, 0); assert.equal(r.signal, null); assert.equal(r.error, null);
    assert.equal(fs.readFileSync(path.join(dir, r.stdout.file), 'utf8'), 'exact stdout');
    assert.equal(fs.readFileSync(path.join(dir, r.stderr.file), 'utf8'), 'exact stderr');
    r = await run('process.exitCode=23'); assert.equal(r.status, 23); assert.equal(r.ok, false); assert.equal(r.timedOut, false);
    r = await run('process.kill(process.pid,"SIGTERM")'); assert.equal(r.status, null); assert.equal(r.signal, 'SIGTERM'); assert.equal(r.timedOut, false);
    r = await P.runBounded(path.join(dir, 'absent-executable'), [], { output: dir, prefix: 'missing' });
    assert.equal(r.error.code, 'ENOENT'); assert.equal(r.ok, false); assert.equal(r.timedOut, false);
    r = await run('setInterval(()=>{},1000)', { timeoutMs: 100 });
    assert.equal(r.timedOut, true); assert.equal(r.signal, 'SIGKILL'); assert.equal(r.status, null); assert.equal(r.ok, false);
    r = await run('process.stdout.write("x".repeat(65536));setInterval(()=>{},1000)');
    assert.equal(r.outputLimit, true); assert.equal(r.stdout.bytes, 4096); assert.equal(r.ok, false);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'fixture.json'))), r);
    await assert.rejects(run('', { timeoutMs: 0 }), /deadline/);
    await assert.rejects(run('', { maxBytes: Infinity }), /output bound/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('maintained inject/script pipeline stops on failure and preserves raw attribution input', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-perf-fixture-')), oldPath = process.env.PATH;
  try {
    process.env.PATH = dir;
    fs.writeFileSync(path.join(dir, 'perf'), `#!${process.execPath}\nconst fs=require('fs');const a=process.argv.slice(2);if(a[0]==='inject')fs.writeFileSync(a[a.indexOf('-o')+1],'injected fixture');else process.stdout.write('js 17/17 10.001: 100 cpu-clock:u: aabb [unknown] ([unknown])\\n');\n`, { mode: 0o700 });
    const r = await P.postProcess({ output: dir, enginePid: 17, map: { functions: [] } });
    assert.equal(r.samples, 1); assert.equal(r.rows[0].category, 'unattributed');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'script.json'))).stdout.file, 'samples.txt');
    assert.equal(fs.readFileSync(path.join(dir, 'samples.txt'), 'utf8').includes('[unknown]'), true);
    fs.unlinkSync(path.join(dir, 'samples.txt')); fs.unlinkSync(path.join(dir, 'script.json'));
    fs.writeFileSync(path.join(dir, 'perf'), `#!${process.execPath}\nprocess.stderr.write('fixture inject failure');process.exitCode=41;\n`, { mode: 0o700 });
    await assert.rejects(P.postProcess({ output: dir, enginePid: 17, map: { functions: [] } }), /inject failed/);
    const failure = JSON.parse(fs.readFileSync(path.join(dir, 'inject.json')));
    assert.equal(failure.status, 41); assert.equal(failure.signal, null); assert.equal(failure.timedOut, false);
    assert.equal(fs.readFileSync(path.join(dir, failure.stderr.file), 'utf8'), 'fixture inject failure');
    assert.equal(fs.existsSync(path.join(dir, 'script.json')), false);
  } finally { process.env.PATH = oldPath; fs.rmSync(dir, { recursive: true, force: true }); }
});

'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), crypto = require('node:crypto');
const {runtime} = require('../tools/bg2-runtime-startup.cjs');
const file = name => path.resolve('/tmp/bg2-startup-fixture', name);
const row = (name, source) => ({file: file(name), base64: Buffer.from(source).toString('base64'),
  sha256: crypto.createHash('sha256').update(source).digest('hex')});
test('private imports use pinned bytes, preserve cache, refuse live fallback and corruption', () => {
  const rows = [row('main.js', "module.exports=[require('./value'),require('./value')];"),
    row('value.json', '{"n":42}')];
  const r = runtime(rows), values = r.load(file('main.js'));
  assert.equal(values[0].n, 42); assert.equal(values[0], values[1]);
  assert.equal(r.audit.length, 2);
  assert.throws(() => runtime([{...rows[0], sha256: '0'.repeat(64)}]), /SOURCE_IDENTITY/);
  assert.throws(() => runtime([...rows, rows[0]]), /SOURCE_IDENTITY/);
  assert.throws(() => r.load(__filename), /UNPREPARED_ENTRY/);
  assert.throws(() => runtime([row('bad.js', "require('./absent')")]).load(file('bad.js')), /UNPREPARED_IMPORT/);
});
test('native Worker retains shared backing and ignores inherited execArgv and NODE_OPTIONS', async () => {
  const rows = [row('main.js', `const {Worker}=require('node:worker_threads');
    module.exports=b=>new Worker(__dirname+'/worker.js',{workerData:{b}});`),
    row('worker.js', `const {workerData}=require('worker_threads');
    if(process.env.NODE_OPTIONS || process.execArgv.length)throw Error('preload inherited');
    const s=new Int32Array(workerData.b);Atomics.store(s,0,42);Atomics.notify(s,0);`)];
  const old = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = '--require=/absent-preload-must-not-run.cjs';
  let worker;
  try { worker = runtime(rows).load(file('main.js'))(new SharedArrayBuffer(4)); }
  finally { if (old === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = old; }
  try {
    const exit = await new Promise((resolve, reject) => {
      worker.on('error', reject); worker.on('exit', resolve);
    });
    assert.equal(exit, 0);
    // A second launch exercises the exact blocking constructor pattern.
    const b = new SharedArrayBuffer(4), state = new Int32Array(b);
    const second = runtime(rows).load(file('main.js'))(b);
    try {
      assert.ok(['ok', 'not-equal'].includes(Atomics.wait(state, 0, 0, 3000)));
      assert.equal(Atomics.load(state, 0), 42);
    } finally { await second.terminate(); }
  } finally { await worker.terminate(); }
});
test('unprepared Worker files and altered options fail before launch', () => {
  const r = runtime([row('main.js', "module.exports=require('worker_threads').Worker")]);
  const W = r.load(file('main.js'));
  assert.throws(() => new W(__filename), /UNPREPARED_WORKER/);
  assert.throws(() => new W(file('main.js'), {eval:true}), /UNPREPARED_WORKER/);
});
test('installed original parent startup bypasses inherited recovery preload in Worker', () => {
  const fs = require('node:fs'), os = require('node:os'), cp = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bg2-startup-test-'));
  try {
    const main = path.join(dir, 'main.js'), worker = path.join(dir, 'worker.js');
    const preload = path.join(dir, 'preload.cjs');
    fs.writeFileSync(main, "throw Error('live main source');");
    fs.writeFileSync(worker, "throw Error('live worker source');");
    fs.writeFileSync(preload, "if(!require('worker_threads').isMainThread)throw Error('recovery repeated');");
    const records = [
      {...row('main.js', `module.exports=b=>new(require('worker_threads').Worker)(__dirname+'/worker.js',{workerData:b});`), file: main},
      {...row('worker.js', `const s=new Int32Array(require('worker_threads').workerData);Atomics.store(s,0,9);Atomics.notify(s,0);`), file: worker},
    ];
    const code = `const assert=require('node:assert/strict');
      const {install}=require(${JSON.stringify(require.resolve('../tools/bg2-runtime-startup.cjs'))});
      const held=install(${JSON.stringify(records)}),b=new SharedArrayBuffer(4),s=new Int32Array(b);
      const w=require(${JSON.stringify(main)})(b);
      try {assert.ok(['ok','not-equal'].includes(Atomics.wait(s,0,0,3000)));assert.equal(s[0],9);}
      finally {held.restore();w.terminate();}`;
    cp.execFileSync(process.execPath, ['--require', preload, '-e', code], {timeout: 10000, maxBuffer: 4096});
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});

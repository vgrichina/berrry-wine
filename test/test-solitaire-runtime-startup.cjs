'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto'), cp = require('node:child_process');
const {runtime} = require('../tools/solitaire-runtime-startup.cjs');
const fixture = name => path.resolve(os.tmpdir(), 'solitaire-startup-fixture', name);
const row = (file, bytes) => ({file, base64: Buffer.from(bytes).toString('base64'),
  sha256: crypto.createHash('sha256').update(bytes).digest('hex')});
const source = (name, bytes) => row(fixture(name), bytes);

test('self-listed helper must bootstrap from admitted bytes before any prepared require', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solitaire-self-pin-'));
  const helper = require.resolve('../tools/solitaire-runtime-startup.cjs');
  try {
    const entry = path.join(dir, 'entry.cjs');
    const worker = path.join(dir, 'worker.cjs');
    fs.writeFileSync(entry, `throw Error('unprepared entry bytes')`);
    fs.writeFileSync(worker, `throw Error('unprepared worker bytes')`);
    const records = [row(helper, fs.readFileSync(helper)), row(entry,
      `const {Worker}=require('node:worker_threads');
       module.exports=new Worker(require.resolve('./worker.cjs'));`),
    row(worker, `require('node:worker_threads').parentPort.postMessage(42)`)].map(r =>
      ({...r, bytes: Buffer.from(r.base64, 'base64').length}));
    for (const corrected of [false, true]) {
      const code = `const A=require('node:assert/strict'),M=require('node:module');
        const records=${JSON.stringify(records)},helper=${JSON.stringify(helper)};
        const W=require('node:worker_threads').Worker,ext={...M._extensions};
        ${corrected ? `
        // Verify all records before executing even the installer itself. Do not
        // populate M._cache: install must still reject any late guest import.
        const C=require('node:crypto');
        for(const r of records){const b=Buffer.from(r.base64,'base64');
          A.equal(b.length,r.bytes);A.equal(C.createHash('sha256').update(b).digest('hex'),r.sha256);}
        const bootstrap=new M(helper);bootstrap.filename=helper;
        bootstrap._compile(Buffer.from(records.find(r=>r.file===helper).base64,'base64').toString(),helper);
        A.equal(M._cache[helper],undefined);
        const held=bootstrap.exports.install(records);
        const installed=require(helper);A.equal(typeof installed.install,'function');
        const w=require(${JSON.stringify(entry)});let value;
        w.on('message',n=>value=n);w.on('error',e=>{throw e});
        w.on('exit',code=>{A.equal(code,0);A.equal(value,42);
          A(held.audit.some(r=>r.file===helper));held.restore();
          A.equal(require('node:worker_threads').Worker,W);A.deepEqual({...M._extensions},ext);});`
        : `A.throws(()=>require(helper).install(records),/SOLITAIRE_ALREADY_LOADED/);
           A.equal(require('node:worker_threads').Worker,W);A.deepEqual({...M._extensions},ext);`}`;
      cp.execFileSync(process.execPath, ['-e', code], {timeout: 5000, maxBuffer: 4096});
    }
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('verified bytes retain JSON BOM, CommonJS cycles/cache and refuse missing or corrupt sources', () => {
  const rows = [source('main.cjs', `exports.value=require('./value');exports.again=require('./value');
    exports.cycle=require('./cycle');`), source('value.json', '\uFEFF{"n":42}'),
  source('cycle.js', `module.exports=require('./main.cjs');`)];
  const r = runtime(rows), value = r.load(fixture('main.cjs'));
  assert.equal(value.value.n, 42); assert.equal(value.value, value.again);
  assert.equal(value.cycle, value); assert.equal(r.audit.length, 3);
  assert.throws(() => runtime([{...rows[0], sha256: '0'.repeat(64)}]), /SOURCE_IDENTITY/);
  assert.throws(() => runtime([...rows, rows[0]]), /SOURCE_IDENTITY/);
  assert.throws(() => r.load(__filename), /UNPREPARED_ENTRY/);
  assert.throws(() => runtime([source('missing.js', `require('./absent')`)]).load(fixture('missing.js')), /UNPREPARED_IMPORT/);
  assert.throws(() => runtime([source('package.js', `require('pngjs')`)]).load(fixture('package.js')), /UNPREPARED_IMPORT/);
});

test('real Worker uses immutable verified bytes and preserves shared workerData without loader inheritance', {timeout: 10000}, async () => {
  const rows = [source('worker.cjs', `const {workerData,parentPort}=require('worker_threads');
    if(process.env.NODE_OPTIONS || process.execArgv.length)throw Error('inherited loader');
    const s=new Int32Array(workerData.buffer);Atomics.store(s,0,workerData.value);Atomics.notify(s,0);
    parentPort.postMessage(require('./value.json').n);`), source('value.json', '{"n":43}')];
  const r = runtime(rows);
  rows[0].base64 = Buffer.from(`throw Error('mutated caller record')`).toString('base64');
  const buffer = new SharedArrayBuffer(4), state = new Int32Array(buffer);
  const previous = process.env.NODE_OPTIONS; process.env.NODE_OPTIONS = '--require=/absent-preload.cjs';
  let w;
  try { w = new r.Worker(fixture('worker.cjs'), {workerData: {buffer, value: 42}}); }
  finally { if (previous === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = previous; }
  const message = new Promise((resolve, reject) => {w.once('message', resolve);w.once('error', reject);});
  const exited = new Promise(resolve => w.once('exit', resolve));
  try {
    assert.ok(['ok', 'not-equal'].includes(Atomics.wait(state, 0, 0, 3000)));
    assert.equal(state[0], 42); assert.equal(await message, 43); assert.equal(await exited, 0);
  } finally { await w.terminate(); }
});

test('real Worker fails closed on an unprepared dependency; launch rejects altered options and entry', {timeout: 10000}, async () => {
  const r = runtime([source('bad.cjs', `require('./not-admitted')`)]);
  assert.throws(() => new r.Worker(__filename), /UNPREPARED_WORKER/);
  assert.throws(() => new r.Worker(fixture('bad.cjs'), {execArgv: []}), /UNPREPARED_WORKER/);
  const w = new r.Worker(fixture('bad.cjs'));
  const exited = new Promise(resolve => w.once('exit', resolve));
  try {
    const error = await new Promise(resolve => w.once('error', resolve));
    assert.match(error.message, /SOLITAIRE_UNPREPARED_IMPORT/); assert.equal(await exited, 1);
  } finally { await w.terminate(); }
});

test('nested native Workers transfer admitted bytes and preserve each workerData', {timeout: 10000}, async () => {
  const rows = [source('outer.cjs', `const {Worker,workerData,parentPort}=require('node:worker_threads');
    const w=new Worker(require.resolve('./inner.cjs'),{workerData:{value:workerData.value+1}});
    w.on('message',n=>parentPort.postMessage(n));w.on('error',e=>{throw e});`),
  source('inner.cjs', `const {workerData,parentPort}=require('node:worker_threads');
    if(process.execArgv.length||process.env.NODE_OPTIONS)throw Error('inherited preload');
    parentPort.postMessage(workerData.value+1);`)];
  const w = new (runtime(rows).Worker)(fixture('outer.cjs'), {workerData: {value: 40}});
  const exited = new Promise(resolve => w.once('exit', resolve));
  try {
    assert.equal(await new Promise((resolve, reject) => {
      w.once('message', resolve); w.once('error', reject);
    }), 42);
    assert.equal(await exited, 0);
  } finally { await w.terminate(); }
});

test('package metadata resolves admitted bytes and never executes unprepared package bytes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solitaire-package-test-'));
  try {
    const pkg = path.join(dir, 'node_modules', 'prepared-package');
    fs.mkdirSync(pkg, {recursive: true});
    fs.writeFileSync(path.join(pkg, 'package.json'), '{"main":"entry.js"}');
    const entry = path.join(pkg, 'entry.js');
    fs.writeFileSync(entry, `throw Error('live package bytes')`);
    const main = path.join(dir, 'main.cjs');
    const rows = [row(main, `module.exports=require('prepared-package')`), row(entry, 'module.exports=42')];
    assert.equal(runtime(rows).load(main), 42);
    assert.throws(() => runtime(rows.slice(0, 1)).load(main), /UNPREPARED_IMPORT/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('late or corrupt installation rejects before changing global Worker/extensions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solitaire-late-test-'));
  const {install} = require('../tools/solitaire-runtime-startup.cjs');
  const M = require('node:module'), threads = require('node:worker_threads');
  const originalWorker = threads.Worker, extensions = {...M._extensions};
  const file = path.join(dir, 'cached.cjs');
  try {
    fs.writeFileSync(file, 'module.exports=1');
    assert.equal(require(file), 1);
    assert.throws(() => install([row(file, 'module.exports=42')]), /ALREADY_LOADED/);
    assert.throws(() => install([{...row(file, 'module.exports=42'), sha256:'0'.repeat(64)}]), /SOURCE_IDENTITY/);
    assert.equal(threads.Worker, originalWorker);
    assert.deepEqual({...M._extensions}, extensions);
    assert.equal(require(file), 1);
  } finally { delete require.cache[file]; fs.rmSync(dir, {recursive: true, force: true}); }
});

// Current production desktop + its finite dependency closure. No WASM, guest,
// historical run files, native graphics or game media participate in this test.
function desktopRecords() {
  const files = new Set([require.resolve('../lib/process-desktop.js')]), rows = [];
  for (const file of files) {
    const bytes = fs.readFileSync(file); rows.push(row(file, bytes));
    for (const m of bytes.toString().matchAll(/require\(['"](\.\.?\/[^'"]+)['"]\)/g))
      files.add(require.resolve(path.resolve(path.dirname(file), m[1])));
  }
  return rows;
}

test('original desktop: controlled inherited preload times out; transferred source completes hello/snapshot and cleanup', {timeout: 20000}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solitaire-startup-test-'));
  try {
    const preload = path.join(dir, 'preload.cjs'), marker = path.join(dir, 'preload.txt');
    fs.writeFileSync(preload, `const {isMainThread}=require('node:worker_threads');
      require('node:fs').appendFileSync(${JSON.stringify(marker)},isMainThread?'parent\\n':'worker\\n');
      if(!isMainThread)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,3300);`);
    const records = desktopRecords(), rowsFile = path.join(dir, 'records.json');
    fs.writeFileSync(rowsFile, JSON.stringify(records));
    const helper = require.resolve('../tools/solitaire-runtime-startup.cjs');
    const desktopFile = require.resolve('../lib/process-desktop.js');
    for (const fixed of [false, true]) {
      fs.writeFileSync(marker, '');
      const code = `(async()=>{const assert=require('node:assert/strict'),fs=require('node:fs');
        const held=${fixed ? `require(${JSON.stringify(helper)}).install(JSON.parse(fs.readFileSync(${JSON.stringify(rowsFile)})))` : 'null'};
        const {ProcessDesktop}=require(${JSON.stringify(desktopFile)});let desktop,directory;
        // Record only this constructor's directory so cleanup is independently checked.
        const mk=fs.mkdtempSync;fs.mkdtempSync=(...a)=>{directory=mk(...a);return directory;};
        const started=performance.now();
        try {desktop=new ProcessDesktop({endpoint:null,observeDirectory:null});
          assert.equal(${fixed},true);assert.ok(desktop.processId>0);
          assert.deepEqual(desktop.snapshot().rows,[]);
        }catch(e){if(${fixed})throw e;assert.equal(e.code,'ETIMEDOUT');}
        finally{await desktop?.close();held?.restore();fs.mkdtempSync=mk;}
        // Failed construction schedules close internally. Let its termination settle.
        for(let i=0;i<100&&fs.existsSync(directory);i++)await new Promise(r=>setTimeout(r,10));
        assert.equal(fs.existsSync(directory),false);
        console.log(JSON.stringify({fixed:${fixed},ms:performance.now()-started,closed:true}));
      })().catch(e=>{console.error(e);process.exitCode=1;});`;
      const env = {...process.env}; delete env.NODE_OPTIONS; delete env.WINE_PROCESS_DESKTOP;
      const child = cp.spawnSync(process.execPath, ['--require', preload, '-e', code],
        {env, timeout: 12000, maxBuffer: 32768, encoding: 'utf8'});
      assert.equal(child.error, undefined); assert.equal(child.signal, null);
      assert.equal(child.status, 0, child.stderr + child.stdout);
      assert.equal(fs.existsSync('/proc/' + child.pid), false);
      const loaded = fs.readFileSync(marker, 'utf8').trim().split('\n');
      assert.equal(loaded.filter(s => s === 'parent').length, 1);
      assert.equal(loaded.filter(s => s === 'worker').length, fixed ? 0 : 1);
      assert.equal(JSON.parse(child.stdout).closed, true);
    }
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});

test('installed parent compiles admitted sources and restores original Worker/extensions', {timeout: 10000}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solitaire-install-test-'));
  try {
    const main = path.join(dir, 'main.cjs'); fs.writeFileSync(main, `throw Error('live bytes')`);
    const data = path.join(dir, 'data.json'); fs.writeFileSync(data, '{"n":0}');
    const rows = [row(main, `module.exports=require('./data.json')`), row(data, '\uFEFF{"n":42}')];
    const helper = require.resolve('../tools/solitaire-runtime-startup.cjs');
    const code = `const assert=require('node:assert/strict'),M=require('node:module'),t=require('node:worker_threads');
      const W=t.Worker,ext=M._extensions['.json'];const held=require(${JSON.stringify(helper)}).install(${JSON.stringify(rows)});
      try{assert.equal(require(${JSON.stringify(main)}).n,42);assert.equal(held.audit.length,2);}
      finally{held.restore();held.restore();}assert.equal(t.Worker,W);assert.equal(M._extensions['.json'],ext);`;
    cp.execFileSync(process.execPath, ['-e', code], {timeout: 5000, maxBuffer: 4096});
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});

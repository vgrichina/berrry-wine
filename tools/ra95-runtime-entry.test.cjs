'use strict';
// Offline integration of the production entry, not a reconstruction of its
// callback. All sources/inputs below are AUTHORED fixtures, not RA imports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {create, admission, sha} = require('./ra95-runtime-entry.cjs');
let root;
let checks = 0;
const children = [];
// Install close/error/EOF observers and the watchdog before any caller setup.
// A setup exception still awaits actual close and both EOF, then checks ESRCH.
async function finiteSupervisor(command, opts, setup = () => {}, timeoutMs = 5000) {
  assert(Number.isFinite(timeoutMs) && timeoutMs > 0 && timeoutMs <= 60000);
  const child = cp.spawn(command[0], command.slice(1), {...opts,
    stdio: ['ignore', 'pipe', 'pipe', ...opts.stdio.slice(3)]});
  const state = {pid: child.pid, stdout: '', stderr: '', stdoutEOF: false, stderrEOF: false};
  let spawnError, size = 0;
  const closed = new Promise(resolve => {
    child.once('error', e => { spawnError = e; });
    child.once('close', (code, signal) => { state.exit = code; state.signal = signal; state.closed = true; resolve(); });
  });
  const terminate = () => child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
  process.on('SIGTERM', terminate);
  for (const name of ['stdout', 'stderr']) {
    child[name].on('data', b => { size += b.length; if (size > 65536) child.kill('SIGKILL'); else state[name] += b; });
    child[name].on('end', () => { state[name + 'EOF'] = true; });
  }
  let setupError;
  try { setup(child, state); } catch (e) { setupError = e; child.kill('SIGKILL'); }
  try {
    await closed;
    if (spawnError) throw spawnError;
    assert.throws(() => process.kill(child.pid, 0), {code: 'ESRCH'});
    assert.equal(state.stdoutEOF, true); assert.equal(state.stderrEOF, true);
    if(process.platform==='linux')assert.equal(fs.existsSync('/proc/'+child.pid),false);
    state.absent = true; children.push(state);
    if (setupError) { setupError.observation = state; throw setupError; }
    return {...state, leaked: false};
  } finally { clearTimeout(timer); process.removeListener('SIGTERM', terminate); }
}
function patch(file, source) {
  const rows = source.match(/[^\n]*\n|[^\n]+$/g) || [];
  return `diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}\n@@ -0,0 +1,${rows.length} @@\n` +
    rows.map(row => '+' + row + (row.endsWith('\n') ? '' : '\n\\ No newline at end of file\n')).join('');
}
function fixture() {
  const dir = fs.mkdtempSync(path.join(root, 'scope-'));
  const texts = {
    'native.cjs': `global.__ra95Imports++;module.exports={exitStatus:r=>r.exit,supervise(){throw Error('finite supervisor seam required')}};\n`,
    'proc.cjs': `module.exports={monotonic:()=>performance.now()/1000};\n`,
    'runner.cjs': `module.exports={weightFor:n=>n>512?2:1,trySlots(){throw Error('no real slot allowed')}};\n`,
    'dependency.cjs': `module.exports='AUTHORED';\n\n`,
    'runtime.cjs': `const value=require('./dependency.cjs');if(value!=='AUTHORED')throw Error('wrong runtime bytes');console.log(value);\n`,
    'wait.cjs': `console.log(require('./dependency.cjs'));setInterval(()=>{},1000);\n`,
    'failure.cjs': `console.error(require('./dependency.cjs'));process.exitCode=7;\n`,
    'missing-import.cjs': `require('./live-only.cjs');\n`,
  };
  fs.writeFileSync(path.join(dir, 'live-only.cjs'), 'throw Error("live code executed");\n');
  // Deliberately conflicting live bytes and a poisoned global require cache.
  fs.writeFileSync(path.join(dir, 'dependency.cjs'), 'module.exports="DECOY";\n');
  require.cache[path.join(dir, 'dependency.cjs')] = {exports: 'CACHE_DECOY'};
  const patchFile = path.join(dir, 'runtime.patch');
  fs.writeFileSync(patchFile, Object.entries(texts).map(([file, source]) => patch(file, source)).join(''));
  const input = path.join(dir, 'input'); fs.writeFileSync(input, 'input');
  const helper = path.join(dir, 'helper.cjs'); fs.writeFileSync(helper, 'throw Error("must not execute old helper");\n\n');
  const pin = file => ({file, sha256: sha(fs.readFileSync(file))});
  const events = [], receipts = []; let releases = 0, acquires = 0;
  const options = {root: dir, transferDir: dir,
    node: {...pin(process.execPath), version: process.version},
    provenance: [], inputs: [pin(input)], helpers: [pin(helper)], patches: [pin(patchFile)],
    sources: Object.entries(texts).map(([file, source]) => ({file, head: null,
      sha256: sha(source), patches: [patchFile]})),
    native: 'native.cjs', proc: 'proc.cjs', runner: 'runner.cjs',
    guard: phase => events.push(phase),
    acquire: () => { acquires++; return {slots: [], fds: [], release: () => { releases++; }}; },
    supervise: async (run, command, opts) => {
      events.push('supervise');
      // Exercise the exact production child command/transfer fd. The seam owns
      // finite process and pipe cleanup; no emulator or global locks are used.
      const state = await finiteSupervisor(command, opts);
      receipts.push(state); return state;
    },
  };
  return {dir, helper, input, patchFile, options, events, receipts,
    runtime: {entry: 'runtime.cjs', args: [], run: path.join(dir, 'native'), queueSeconds: 1, runtimeSeconds: 2, pollMs: 1},
    get releases() { return releases; }, get acquires() { return acquires; }};
}

// Small authored npm-format archive. Real original pngjs qualification lives in
// fresh evidence, never as a retained-run dependency of tracked tests.
function packageFixture(f, member = true) {
  const files = {'package/package.json': JSON.stringify({name:'pngjs',version:'7.0.0',main:'./lib/png.js'})};
  if (member) files['package/lib/png.js'] = "module.exports={marker:'PREPARED_PACKAGE'};\n";
  const blocks = [];
  for (const [name,text] of Object.entries(files)) {
    const bytes=Buffer.from(text), h=Buffer.alloc(512);
    h.write(name);h.write('0000644\0',100);h.write('0000000\0',108);h.write('0000000\0',116);
    h.write(bytes.length.toString(8).padStart(11,'0')+'\0',124);
    h.fill(32,148,156);h[156]=48;
    const sum=h.reduce((a,b)=>a+b,0);h.write(sum.toString(8).padStart(6,'0')+'\0 ',148);
    blocks.push(h,bytes,Buffer.alloc((512-bytes.length%512)%512));
  }
  blocks.push(Buffer.alloc(1024));
  const archive=require('node:zlib').gzipSync(Buffer.concat(blocks));
  const archiveFile=path.join(f.dir,'pngjs.tgz');fs.writeFileSync(archiveFile,archive);
  const lock=JSON.stringify({packages:{'node_modules/pngjs':{version:'7.0.0',
    resolved:'https://registry.npmjs.org/pngjs/-/pngjs-7.0.0.tgz',
    integrity:'sha512-'+require('node:crypto').createHash('sha512').update(archive).digest('base64')}}});
  const lockPatch=path.join(f.dir,'lock.patch');fs.writeFileSync(lockPatch,patch('package-lock.json',lock));
  const runtime="console.log(require('pngjs').marker);if(process.argv.includes('wait'))setInterval(()=>{},1000);\n";
  const p=path.join(f.dir,'package-runtime.patch');fs.writeFileSync(p,patch('package-runtime.cjs',runtime));
  for(const file of [lockPatch,p])f.options.patches.push({file,sha256:sha(fs.readFileSync(file))});
  f.options.sources.push({file:'package-runtime.cjs',head:null,sha256:sha(runtime),patches:[p]});
  f.options.pngjs={lock:{file:'package-lock.json',head:null,sha256:sha(lock),patches:[lockPatch]},
    archive:{file:archiveFile,sha256:sha(archive),bytes:archive.length}};
  f.runtime.entry='package-runtime.cjs';
  return {archiveFile,lockPatch};
}

async function check(name, fn) { await fn(); checks++; console.log('PASS ' + name); }
async function main() {
  root = fs.mkdtempSync(path.join(process.env.RA95_TEST_TMP || os.tmpdir(), 'ra95-entry-test-'));
  global.__ra95Imports = 0;
  await check('actual production entry transfers prepared bytes across real queue', async () => {
    const f = fixture(); const originalAcquire = f.options.acquire;
    let attempts = 0;
    f.options.acquire = () => ++attempts < 2 ? null : originalAcquire();
    const e = create(f.options), r = await e.run(f.runtime);
    assert.equal(r.exit, 0); assert.equal(f.receipts[0].stdout, 'AUTHORED\n');
    assert.equal(attempts, 2); assert.equal(f.releases, 1);
    assert(f.events.indexOf('postqueue') < f.events.indexOf('supervise'));
    assert.equal(fs.readdirSync(f.dir).some(n => n.startsWith('ra-source-')), false);
    await assert.rejects(e.run(f.runtime), /already closed or used/);
  });
  for (const kind of ['missing helper', 'corrupt helper', 'corrupt source', 'missing patch']) {
    await check(kind + ' closes before actual runtime imports or queue', async () => {
      const f = fixture(), before = global.__ra95Imports;
      if (kind === 'missing helper') fs.unlinkSync(f.helper);
      if (kind === 'corrupt helper') fs.appendFileSync(f.helper, 'corruption');
      if (kind === 'corrupt source') f.options.sources[3].sha256 = '0'.repeat(64);
      if (kind === 'missing patch') fs.unlinkSync(f.patchFile);
      const e = create(f.options);
      await assert.rejects(e.run(f.runtime));
      assert.equal(global.__ra95Imports, before); assert.equal(f.acquires, 0); assert.equal(f.receipts.length, 0);
      await assert.rejects(e.run(f.runtime), /already closed or used/);
    });
  }
  await check('stale success receipt cannot mask helper drift', async () => {
    const f = fixture(); fs.writeFileSync(path.join(f.dir, 'success.json'), '{"ok":true}');
    fs.appendFileSync(f.helper, 'drift');
    await assert.rejects(create(f.options).run(f.runtime), /input mismatch/);
    assert.equal(f.acquires, 0);
  });
  for (const target of ['helper', 'input', 'patchFile']) {
    await check('read-only postqueue rejects changed ' + target, async () => {
      const f = fixture(), acquire = f.options.acquire;
      f.options.acquire = () => { fs.appendFileSync(f[target], 'late drift'); return acquire(); };
      const before = fs.readFileSync(f[target]);
      await assert.rejects(create(f.options).run(f.runtime), /input mismatch/);
      assert.equal(f.receipts.length, 0); assert.equal(f.releases, 1);
      assert(fs.readFileSync(f[target]).equals(Buffer.concat([before, Buffer.from('late drift')])));
      assert.equal(fs.readdirSync(f.dir).some(n => n.startsWith('ra-source-')), false);
    });
  }
  for (const phase of ['postqueue', 'before-child']) {
    await check('late resource refusal at ' + phase + ' closes without child', async () => {
      const f = fixture();
      f.options.guard = p => { f.events.push(p); if (p === phase) throw Error('SYNTHETIC_RESOURCE_REFUSAL'); };
      await assert.rejects(create(f.options).run(f.runtime), /SYNTHETIC_RESOURCE_REFUSAL/);
      assert.equal(f.receipts.length, 0); assert.equal(f.releases, 1);
      assert.equal(fs.readdirSync(f.dir).some(n => n.startsWith('ra-source-')), false);
    });
  }
  await check('actual child failure preserves exit and both EOF without retry', async () => {
    const f = fixture(); f.runtime.entry = 'failure.cjs';
    const e = create(f.options), r = await e.run(f.runtime);
    assert.equal(r.exit, 7); assert.equal(f.receipts.length, 1); assert.equal(f.releases, 1);
    await assert.rejects(e.run(f.runtime), /already closed or used/);
  });
  await check('runtime relative import cannot consume live unprepared source', async () => {
    const f = fixture(); f.runtime.entry = 'missing-import.cjs';
    const r = await create(f.options).run(f.runtime);
    assert.equal(r.exit, 1); assert.match(f.receipts[0].stderr, /unprepared import/);
    assert.doesNotMatch(f.receipts[0].stderr, /live code executed/);
  });
  await check('repeated admission is terminal even when queue suppresses error', async () => {
    const f = fixture();
    f.options.admission = async (opts, enter, deps) => admission(opts, async allocation => {
      const r = await enter(allocation);
      await assert.rejects(enter(allocation), /repeated admission/); return r;
    }, deps);
    await assert.rejects(create(f.options).run(f.runtime), /repeated admission/);
    assert.equal(f.receipts.length, 1); assert.equal(f.releases, 1);
  });
  await check('queue cancellation closes without child', async () => {
    const f = fixture(), controller = new AbortController(); controller.abort(); f.runtime.signal = controller.signal;
    const r = await create(f.options).run(f.runtime);
    assert.equal(r.exit, 130); assert.equal(f.acquires, 0); assert.equal(f.receipts.length, 0);
  });
  await check('finite queue timeout closes without child', async () => {
    const f = fixture(); f.options.acquire = () => null; f.runtime.queueSeconds = 0.005;
    const r = await create(f.options).run(f.runtime);
    assert.equal(r.exit, 75); assert.equal(f.receipts.length, 0);
  });
  await check('native shebang compiles without changing authenticated bytes', async () => {
    const f = fixture();
    const native = f.options.sources.find(s => s.file === 'native.cjs');
    const text = '#!/usr/bin/env node\nmodule.exports={exitStatus:r=>r.exit};\n\n';
    const p = path.join(f.dir, 'shebang.patch'); fs.writeFileSync(p, patch(native.file, text));
    f.options.patches.push({file: p, sha256: sha(fs.readFileSync(p))});
    Object.assign(native, {sha256: sha(text), patches: [p]});
    assert.equal((await create(f.options).run(f.runtime)).exit, 0);
  });
  await check('unselected authenticated browser ESM does not block selected CommonJS', async () => {
    const f = fixture(), file = 'browser-only.js', text = "export const value = 'browser';\n";
    const p = path.join(f.dir, 'browser.patch'); fs.writeFileSync(p, patch(file, text));
    f.options.patches.push({file: p, sha256: sha(fs.readFileSync(p))});
    f.options.sources.push({file, head: null, sha256: sha(text), patches: [p]});
    assert.equal((await create(f.options).run(f.runtime)).exit, 0);
  });
  await check('historical helper bytes recover in memory without a materialized helper', async () => {
    const f = fixture(), file = 'historical.cjs';
    const text = "throw Error('historical helper must never execute');\r\n\r\n";
    const p = path.join(f.dir, 'historical.patch'); fs.writeFileSync(p, patch(file, text));
    f.options.patches.push({file: p, sha256: sha(fs.readFileSync(p))});
    f.options.helpers = [{file, head: null, sha256: sha(text), bytes: Buffer.byteLength(text), patches: [p]}];
    assert.equal(fs.existsSync(path.join(f.dir, file)), false);
    assert.equal((await create(f.options).run(f.runtime)).exit, 0);
    assert.equal(fs.existsSync(path.join(f.dir, file)), false);
  });
  await check('an omitted patch pin cannot silently select base bytes', async () => {
    const f = fixture(); f.options.sources[3].patches = ['not-pinned.patch'];
    await assert.rejects(create(f.options).run(f.runtime), /unpinned patch/);
    assert.equal(f.acquires, 0);
  });
  await check('running cancellation observes actual close, both EOF and PID absence', async () => {
    const f = fixture(), controller = new AbortController();
    f.runtime.entry = 'wait.cjs'; f.runtime.signal = controller.signal;
    f.options.supervise = (run, command, opts) => finiteSupervisor(command, opts, child => {
      child.stdout.once('data', () => controller.abort());
    });
    const result = await create(f.options).run(f.runtime);
    assert.equal(result.receipt.signal, 'SIGTERM'); assert.equal(f.releases, 1);
    assert.equal(result.receipt.absent, true);
  });
  await check('fallible child setup cannot skip registered closure observers', async () => {
    const f = fixture();
    f.options.supervise = (run, command, opts) => finiteSupervisor(command, opts, () => { throw Error('SETUP_FAILURE'); });
    await assert.rejects(create(f.options).run(f.runtime), e => {
      assert.equal(e.message, 'SETUP_FAILURE');
      assert.equal(e.observation.closed && e.observation.stdoutEOF && e.observation.stderrEOF && e.observation.absent, true);
      return true;
    });
    assert.equal(f.releases, 1);
  });
  // Real production supervision from immutable Git bytes, with no supervisor
  // callback substitute and no emulator slot acquisition. These tests never
  // depend on a retained scratch run.
  for (const kind of ['success', 'failure', 'cancellation', 'deadline', 'setup', 'output-limit', 'pipe-handshake', 'callback-failure']) {
    await check('authenticated native adapter ' + kind + ' closes pipes and independently proves absence', async () => {
      const f = fixture(), repo = path.resolve(__dirname, '..');
      f.options.root = repo;
      delete f.options.supervise;
      f.options.native = 'tools/native-supervise.cjs';
      f.options.proc = 'tools/native-proc.cjs';
      f.options.sources = f.options.sources.filter(s => !['native.cjs', 'proc.cjs'].includes(s.file));
      for (const file of ['tools/native-supervise.cjs', 'tools/native-proc.cjs', 'lib/cli-child-observation.js']) {
        const head = 'd6fde86aa1db0cffce1dd02f76539fb0a9dffa87';
        const bytes = cp.execFileSync('git', ['show', head + ':' + file], {cwd: repo});
        f.options.sources.push({file, head, sha256: sha(bytes), bytes: bytes.length, patches: []});
      }
      const controller = new AbortController(); let timer;
      const guard = f.options.guard;
      f.options.guard = (phase, bytes) => {
        guard(phase, bytes);
        if (phase === 'native-child') {
          if (kind === 'setup') throw Error('SYNTHETIC_SETUP_FAILURE');
          if (kind === 'cancellation') timer = setTimeout(() => controller.abort(), 300);
        }
      };
      if (['cancellation', 'deadline', 'setup'].includes(kind)) f.runtime.entry = 'wait.cjs';
      if (kind === 'failure') f.runtime.entry = 'failure.cjs';
      if (kind === 'output-limit') {
        const file = 'flood.cjs', source = "process.stdout.write('x'.repeat(131072));\n";
        const p = path.join(f.dir, 'flood.patch'); fs.writeFileSync(p, patch(file, source));
        f.options.patches.push({file: p, sha256: sha(fs.readFileSync(p))});
        f.options.sources.push({file, head: null, patches: [p], sha256: sha(source)});
        f.runtime.entry = file;
      }
      if (['pipe-handshake', 'callback-failure'].includes(kind)) {
        const file='pipe.cjs', source="const fs=require('fs');if(fs.readFileSync(__dirname+'/dependency.cjs','utf8')!==\"module.exports='AUTHORED';\\n\\n\")throw Error('live source read');require('readline').createInterface({input:process.stdin}).once('line',line=>{console.log('ACK:'+line);process.exit(0)});\n";
        const p=path.join(f.dir,'pipe.patch');fs.writeFileSync(p,patch(file,source));
        f.options.patches.push({file:p,sha256:sha(fs.readFileSync(p))});
        f.options.sources.push({file,head:null,patches:[p],sha256:sha(source)});
        f.runtime.entry=file;f.runtime.controlStdin=true;
        f.options.onChild=child=>{
          if(kind==='callback-failure')throw Error('PIPE_CALLBACK_FAILURE');
          assert(child.stdin.writable);child.stdin.end('nonce-731\n');
        };
      }
      if (kind === 'deadline') f.runtime.runtimeSeconds = 0.4;
      f.runtime.signal = controller.signal;
      let r;
      try {
        if (['setup', 'output-limit', 'callback-failure'].includes(kind)) await assert.rejects(create(f.options).run(f.runtime), e => {
          assert.match(e.message, kind === 'setup' ? /SYNTHETIC_SETUP_FAILURE/ : kind === 'callback-failure' ? /PIPE_CALLBACK_FAILURE/ : /native child output limit/); r = e; return true;
        });
        else r = await create(f.options).run(f.runtime);
      } finally { clearTimeout(timer); }
      const o = r.observation;
      assert.equal(o.closed && o.stdoutEOF && o.stderrEOF && o.absent, true);
      if (process.platform === 'linux') assert.equal(o.procAbsent, true);
      assert.throws(() => process.kill(o.pid, 0), {code: 'ESRCH'});
      assert.equal(r.receipt.pid, o.pid); assert.equal(r.receipt.leaked, false);
      if (kind === 'success') { assert.equal(r.exit, 0); assert.equal(o.stdout, 'AUTHORED\n'); }
      if (kind === 'pipe-handshake') { assert.equal(r.exit,0); assert.equal(o.stdout,'ACK:nonce-731\n'); }
      assert.equal(r.receipt.disk.minFreeBytes,1560000000);
      if (kind === 'failure') { assert.equal(r.exit, 7); assert.equal(o.stderr, 'AUTHORED\n'); }
      if (kind === 'cancellation') assert.equal(r.receipt.terminationCause.source, 'incoming-signal');
      if (kind === 'deadline') assert.equal(r.receipt.terminationCause.source, 'runtime-deadline');
      assert.equal(f.releases, 1);
      assert.equal(fs.readdirSync(f.dir).some(n => n.startsWith('ra-source-')), false);
      children.push(o);
    });
  }

  for (const kind of ['success','missing archive','corrupt archive','lock mismatch','missing main','postqueue drift','transfer corrupt','transfer missing','transfer corrupt source','transfer missing lock','transfer truncated','unselected bare package','cancellation']) {
    await check('package closure '+kind, async () => {
      const f=fixture(), p=packageFixture(f,kind!=='missing main');
      const controller=new AbortController();f.runtime.signal=controller.signal;
      if(kind==='missing archive')fs.unlinkSync(p.archiveFile);
      if(kind==='corrupt archive')fs.appendFileSync(p.archiveFile,'corrupt');
      if(kind==='lock mismatch')f.options.pngjs.lock.sha256='0'.repeat(64);
      if(kind==='postqueue drift'){
        const acquire=f.options.acquire;
        f.options.acquire=()=>{fs.appendFileSync(p.archiveFile,'drift');return acquire()};
      }
      if(kind.startsWith('transfer ')){
        const guard=f.options.guard;
        f.options.guard=(phase,bytes)=>{
          guard(phase,bytes);
          if(phase==='before-child'){
            const file=path.join(f.dir,fs.readdirSync(f.dir).find(n=>n.startsWith('ra-source-')));
            const b=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(file)));
            if(kind==='transfer missing')delete b.pngjs;
            else if(kind==='transfer missing lock')delete b.pngjs.lock;
            else if(kind==='transfer corrupt source')b.records[0].base64=Buffer.from('corrupt').toString('base64');
            else {const bytes=Buffer.from(b.pngjs.archive,'base64');bytes[0]^=1;b.pngjs.archive=bytes.toString('base64')}
            const encoded=require('node:zlib').gzipSync(Buffer.from(JSON.stringify(b)));
            fs.writeFileSync(file,kind==='transfer truncated'?encoded.subarray(0,20):encoded);
          }
        };
      }
      if(kind==='unselected bare package'){
        const source="require('assert/strict');require('this-package-is-not-prepared');\n";
        const file=path.join(f.dir,'bare.patch');fs.writeFileSync(file,patch('bare.cjs',source));
        f.options.patches.push({file,sha256:sha(fs.readFileSync(file))});
        f.options.sources.push({file:'bare.cjs',head:null,sha256:sha(source),patches:[file]});
        f.runtime.entry='bare.cjs';
      }
      // The installed/global cache copy must not participate.
      require.cache[require.resolve('pngjs')]={exports:{marker:'LIVE_CACHE_DECOY'}};
      if(kind==='cancellation'){
        f.runtime.args=['wait'];
        f.options.supervise=(run,command,opts)=>finiteSupervisor(command,opts,child=>{
          child.stdout.once('data',()=>controller.abort());
        });
      }
      if(['missing archive','corrupt archive','lock mismatch','missing main','postqueue drift'].includes(kind)) {
        await assert.rejects(create(f.options).run(f.runtime));assert.equal(f.receipts.length,0);
      } else {
        const r=await create(f.options).run(f.runtime);
        if(kind==='success'){assert.equal(r.exit,0);assert.equal(r.receipt.stdout,'PREPARED_PACKAGE\n');assert.equal(r.packageSources,2)}
        else if(kind==='cancellation')assert.equal(r.receipt.signal,'SIGTERM');
        else {assert.equal(r.exit,1);assert.match(r.receipt.stderr,/transferred bundle mismatch|unprepared package/)}
      }
      assert.equal(f.releases,f.acquires);
      assert(!fs.readdirSync(f.dir).some(n=>n.startsWith('ra-source-')));
    });
  }

  for (const kind of ['success', 'unprepared read', 'write', 'memory', 'compile', 'early exit', 'late input drift', 'unpinned fence', 'missing no-build', 'override', 'self identity', 'foreign identity']) {
    await check('startup fence ' + kind, async () => {
      const f = fixture();
      const source = kind === 'self identity' ? "require('fs').readFileSync('/proc/'+process.pid+'/stat');require('fs').readFileSync('/proc/sys/kernel/random/boot_id');require('fs').readFileSync(process.argv.find(a=>a.startsWith('--wasm=')).slice(7));" : kind === 'foreign identity' ? "require('fs').readFileSync('/proc/1/stat');" : kind === 'unprepared read' ? "require('fs').readFileSync(__dirname+'/live-only.cjs');" :
        kind === 'write' ? "require('fs').writeFileSync('bad','bad');" :
        kind === 'memory' ? 'new WebAssembly.Memory({initial:1});' :
        kind === 'compile' ? 'WebAssembly.compile(Buffer.from([]));' :
        kind === 'early exit' ? 'process.exit(0);' :
        "require('fs').readFileSync(process.argv.find(a=>a.startsWith('--wasm=')).slice(7));throw Error('past fence');";
      const file = path.join(f.dir, 'startup.patch'); fs.writeFileSync(file, patch('startup.cjs', source));
      f.options.patches.push({file, sha256:sha(fs.readFileSync(file))});
      f.options.sources.push({file:'startup.cjs', head:null, sha256:sha(source), patches:[file]});
      Object.assign(f.runtime, {entry:'startup.cjs', startupFence:f.input, args:['--no-build','--wasm='+f.input]});
      if (kind === 'unpinned fence') f.runtime.startupFence = f.input + '-missing';
      if (kind === 'missing no-build') f.runtime.args.shift();
      if (kind === 'override') process.env.WINE_RUN_EXTRA_ARGS = '--build';
      if (kind === 'late input drift') {
        const guard = f.options.guard;
        f.options.guard = phase => { guard(phase); if(phase === 'before-native') fs.appendFileSync(f.input, 'drift'); };
      }
      try {
        if (['unpinned fence','missing no-build','override','early exit'].includes(kind)) {
          await assert.rejects(create(f.options).run(f.runtime), /startup/);
          assert.equal(f.receipts.length, kind === 'early exit' ? 1 : 0);
        } else {
          const r = await create(f.options).run(f.runtime), o = r.receipt;
          assert(o.closed && o.stdoutEOF && o.stderrEOF && o.absent);
          if(kind === 'success' || kind === 'self identity') { assert.equal(r.exit,0); assert.equal(r.startup.startupFence,f.input); assert.doesNotMatch(o.stderr,/past fence/); }
          else { assert.equal(r.exit,1); assert.match(o.stderr,/unprepared startup read|unsupported startup filesystem|startup execution refused|startup input mismatch/); }
        }
      } finally { if(kind === 'override') delete process.env.WINE_RUN_EXTRA_ARGS; }
      assert.equal(f.releases,f.acquires);
      assert(!fs.readdirSync(f.dir).some(n=>n.startsWith('ra-source-')));
    });
  }

  for (const kind of ['success', 'late missing import', 'compile', 'temporary directory', 'module not read', 'early exit', 'missing fence']) {
    await check('preallocation fence ' + kind, async () => {
      const f = fixture();
      const read = "require('fs').readFileSync(process.argv.find(a=>a.startsWith('--wasm=')).slice(7));";
      const source = (kind === 'module not read' ? '' : read) +
        (kind === 'late missing import' ? "require('./unprepared-late.cjs');" :
          kind === 'temporary directory' ? "require('fs').mkdtempSync('/tmp/ra95-unprepared-');" :
          kind === 'compile' ? 'WebAssembly.compile(Buffer.from([]));' :
          kind === 'early exit' ? 'process.exit(0);' :
          "console.log(require('./dependency.cjs'));new WebAssembly.Memory({initial:8192});throw Error('allocated guest');");
      const file = path.join(f.dir, 'preallocation.patch'); fs.writeFileSync(file, patch('preallocation.cjs', source));
      f.options.patches.push({file, sha256:sha(fs.readFileSync(file))});
      f.options.sources.push({file:'preallocation.cjs', head:null, sha256:sha(source), patches:[file]});
      Object.assign(f.runtime, {entry:'preallocation.cjs', startupFence:f.input, preallocationFence:true,
        args:['--no-build','--wasm='+f.input]});
      if (kind === 'missing fence') delete f.runtime.startupFence;
      if (['early exit','missing fence'].includes(kind)) await assert.rejects(create(f.options).run(f.runtime), /startup/);
      else {
        const r = await create(f.options).run(f.runtime);
        if (kind === 'success') {
          assert.equal(r.exit,0); assert.equal(r.startup.boundary,'WebAssembly.Memory');
          assert(r.startup.loaded.includes(path.join(f.dir,'dependency.cjs')));
          assert.equal(r.startup.reads[0].file,f.input);
          assert.doesNotMatch(r.receipt.stderr,/allocated guest/);
        } else { assert.equal(r.exit,1); assert.match(r.receipt.stderr,/unprepared import|startup execution refused|module not read|unowned desktop temp prefix/); }
      }
      assert.equal(f.releases,f.acquires);
      assert(!fs.readdirSync(f.dir).some(n=>n.startsWith('ra-source-')));
    });
  }

  for (const kind of ['success','wrong filename','wrong role','extra options','foreign endpoint','foreign prefix','worker source mismatch']) {
    await check('authenticated desktop boundary ' + kind, async () => {
      const f=fixture();
      const workerSource="const wt=require('node:worker_threads');if(!wt.isMainThread){const d=wt.workerData;if(d.buffer){const a=new Int32Array(d.buffer);Atomics.store(a,0,1);Atomics.notify(a,0);}wt.parentPort.on('message',m=>{const a=new Int32Array(m.buffer);Atomics.store(a,1,m.request.value+1);Atomics.store(a,0,1);Atomics.notify(a,0);});}";
      const body="const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{Worker}=require('node:worker_threads');require('fs').readFileSync(process.argv.find(a=>a.startsWith('--wasm=')).slice(7));"+
        (kind==='foreign prefix'?"fs.mkdtempSync('/tmp/foreign-');":"const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-desktop-'));fs.chmodSync(dir,0o700);")+
        (kind==='foreign prefix'?'':"for(const role of ['desktop-authority','desktop-client']){const buffer=new SharedArrayBuffer(16);const data={role:"+(kind==='wrong role'?"'other'":"role")+",endpoint:{path:"+(kind==='foreign endpoint'?"'/tmp/foreign/socket'":"path.join(dir,'socket')")+",token:'authored-token'},...(role==='desktop-authority'?{buffer}: {})};const w=new Worker(__dirname+"+JSON.stringify(kind==='wrong filename'?'/dependency.cjs':'/lib/process-desktop.js')+",{workerData:data"+(kind==='extra options'?",eval:true":'')+"});if(role==='desktop-authority'){const a=new Int32Array(buffer);while(!Atomics.load(a,0))if(Atomics.wait(a,0,0,3000)==='timed-out')throw Error('ready timeout');}const b=new SharedArrayBuffer(16),a=new Int32Array(b);w.postMessage({request:{value:40},buffer:b});while(!Atomics.load(a,0))if(Atomics.wait(a,0,0,3000)==='timed-out')throw Error('reply timeout');if(a[1]!==41)throw Error('bad worker response');}new WebAssembly.Memory({initial:1});");
      const texts={'desktop-test.cjs':body,'lib/process-desktop.js':workerSource};
      const p=path.join(f.dir,'desktop.patch');fs.writeFileSync(p,Object.entries(texts).map(([n,b])=>patch(n,b)).join(''));
      f.options.patches.push({file:p,sha256:sha(fs.readFileSync(p))});
      for(const [name,b] of Object.entries(texts))f.options.sources.push({file:name,head:null,sha256:sha(b),patches:[p]});
      Object.assign(f.runtime,{entry:'desktop-test.cjs',startupFence:f.input,preallocationFence:true,args:['--no-build','--wasm='+f.input]});
      if(kind==='worker source mismatch'){
        // Direct boundary receives a conflicting per-source digest. The outer
        // thread transfer digest still matches, so the Worker loader must refuse.
        const {desktopScope}=require('./ra95-runtime-entry.cjs');
        const dir=fs.mkdtempSync(path.join(root,'boundary-'));
        const records=[{file:path.join(f.dir,'lib/process-desktop.js'),base64:Buffer.from(workerSource).toString('base64'),sha256:'0'.repeat(64)}];
        const api=desktopScope(records,f.dir,dir,require('./ra95-runtime-entry.cjs').sourceLoader,require('./ra95-runtime-entry.cjs').startupFilesystem,[],null,false);
        const owned=api.fs.mkdtempSync(path.join(dir,'wine-desktop-'));
        const w=new api.wt.Worker(records[0].file,{workerData:{role:'desktop-client',endpoint:{path:path.join(owned,'socket'),token:'authored'}}});
        const error=await new Promise(resolve=>w.once('error',resolve));assert.match(error.message,/transferred source mismatch/);
        const closed=await api.close();assert.equal(closed.length,1);assert.equal(closed[0].exit,1);fs.rmSync(dir,{recursive:true,force:true});return;
      }
      const r=await create(f.options).run(f.runtime);
      if(kind==='success'){
        assert.equal(r.exit,0);assert.equal(r.startup.desktop.length,2);
        for(const row of r.startup.desktop){assert.equal(row.requests,1);assert.equal(row.shared,true);assert.equal(row.responseCompleted,1);assert.equal(typeof row.exit,'number');}
        assert.equal(r.startup.desktop[0].readyCompleted,1);
      }else{assert.equal(r.exit,1);assert.match(r.receipt.stderr,/unprepared desktop Worker|unowned desktop temp prefix/);}
      assert.equal(f.releases,f.acquires);
      assert(!fs.readdirSync(f.dir).some(n=>n.startsWith('ra-source-')));
    });
  }

  await check('authenticated replay scanner shared buffers, refusal and actual close', async () => {
    const apiModule=require('./ra95-runtime-entry.cjs');
    const dir=fs.mkdtempSync(path.join(root,'scanner-'));
    const file=path.join(dir,'tools/wasm-replay/scan-worker.js');
    const source="const {workerData:d}=require('worker_threads');if(Buffer.from(d.memBuf)[0]!==23)throw Error('wrong memory');Atomics.store(new Int32Array(d.ctlBuf),1,17);require('node:worker_threads').parentPort.postMessage('prepared');";
    const records=[{file,base64:Buffer.from(source).toString('base64'),sha256:sha(source)}];
    const api=apiModule.desktopScope(records,dir,dir,apiModule.sourceLoader,apiModule.startupFilesystem,[],null,false);
    const data={memBuf:new SharedArrayBuffer(65536),shadowBuf:new SharedArrayBuffer(65536),ctlBuf:new SharedArrayBuffer(20),lo:0,hi:1,chunk:65536};
    new Uint8Array(data.memBuf)[0]=23;
    assert.throws(()=>new api.wt.Worker(file,{workerData:{...data,hi:2}}),/unprepared replay scanner/);
    assert.throws(()=>new api.wt.Worker(file,{workerData:data,eval:true}),/unprepared replay scanner/);
    const w=new api.wt.Worker(file,{workerData:data});
    const timer=setTimeout(()=>w.terminate(),3000);
    try { assert.equal(await new Promise((resolve,reject)=>{w.once('message',resolve);w.once('error',reject);w.once('exit',()=>reject(Error('scanner exited before message')));}), 'prepared');
      assert.equal(Atomics.load(new Int32Array(data.ctlBuf),1),17);
    } finally {clearTimeout(timer);const rows=await api.close();assert.equal(rows.length,1);assert.equal(rows[0].role,'replay-scanner');assert.equal(typeof rows[0].exit,'number');fs.rmSync(dir,{recursive:true,force:true});}
  });
  console.log(JSON.stringify({checks, children}));
}
module.exports = {finiteSupervisor, patch};
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => { delete global.__ra95Imports; if (root) fs.rmSync(root, {recursive: true, force: true}); });

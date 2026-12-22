'use strict';
// Actual renderer construction and CLI query factory; no extracted source,
// tagged toy callbacks, historical captures or game binaries.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto');
const rendererLib = require('../lib/renderer.js');
const {createCanvas} = require('../lib/raster-canvas.js');
const {createCliKeyDownQuery: queryFor, isReadonlyCliKeyDownQuery: eligible} = rendererLib;
const rendererFor = () => new rendererLib.Win98Renderer(createCanvas(8, 8));
const allowed = (fn, key = 65) => eligible(fn, 'get_key_down_state', [key]);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
let checks = 0;
function light() {
  const renderer = rendererFor(), query = queryFor(renderer);
  assert(allowed(query)); assert.equal(query(65), 0);
  renderer.pokeAsyncKeyState(65, true);
  assert(allowed(query)); assert.equal(query(65), 0x8000);
  renderer.pokeAsyncKeyState(65, false);
  assert(allowed(query)); assert.equal(query(65), 0); checks++;
  for (const key of [1, 2, 4, 5, 6]) {
    renderer._mouseButtonsMask = 127;
    assert(allowed(query, key)); assert.equal(query(key), 0x8000);
  } checks++;
  for (const fn of [v => query(v), new Proxy(query, {}), query.bind(null),
    queryFor(new Proxy(renderer, {})), queryFor(Object.create(rendererLib.Win98Renderer.prototype)),
    queryFor(null), v => { renderer._asyncKeys[v] = true; return query(v); }]) assert(!allowed(fn));
  assert(!eligible(query, 'get_async_key_state', [65]));
  for (const args of [[], [65, 66], [NaN], [Infinity], [65n], ['65'], [1.5], [{}]])
    assert(!eligible(query, 'get_key_down_state', args)); checks++;
  const peek = renderer.peekAsyncKeyState;
  renderer.peekAsyncKeyState = v => peek.call(renderer, v);
  assert(!allowed(query)); renderer.peekAsyncKeyState = new Proxy(peek, {});
  assert(!allowed(query));
  const inputLib=require('../lib/renderer-input.js');
  class OtherRenderer {}
  inputLib.installInputHandlers(OtherRenderer);
  assert(inputLib.isMaintainedAsyncKeyPeek(OtherRenderer.prototype.peekAsyncKeyState));
  renderer.peekAsyncKeyState=OtherRenderer.prototype.peekAsyncKeyState;
  assert(!allowed(query), 'another maintained construction does not replace this exact method identity');
  delete renderer.peekAsyncKeyState; assert(allowed(query)); checks++;
  let traps = 0;
  Object.defineProperty(renderer, '_mouseButtonsMask', {configurable:true, get(){traps++; return 0;}});
  assert(!allowed(query)); assert.equal(traps, 0);
  Object.defineProperty(renderer, '_mouseButtonsMask', {configurable:true, writable:true, value:0});
  const state = renderer._asyncKeys;
  renderer._asyncKeys = new Proxy(state, {get(){traps++; return true;}, getPrototypeOf(){traps++; return null;}});
  assert(!allowed(query)); assert.equal(traps, 0);
  renderer._asyncKeys = new Uint8Array(new SharedArrayBuffer(256)); assert(!allowed(query));
  renderer._asyncKeys = Object.create(null);
  Object.defineProperty(renderer._asyncKeys, '65', {get(){traps++; return true;}});
  assert(!allowed(query)); assert.equal(traps, 0); checks++;
  // Replaced containers are checked live, including objects decoded by the
  // maintained snapshot codec (which restores ordinary Object prototypes).
  const codec = require('../lib/snapshot/codec.js');
  const enc = codec.encode({65:true}); renderer._asyncKeys = codec.decode(enc.json, enc.blobs);
  assert(allowed(query)); assert.equal(query(65), 0x8000); checks++;
  const tiers = require('../tools/test-tiers.js');
  assert(tiers.discoverTests().includes('test/test-perf-cli-key-down-readonly.js'));
  assert.equal(tiers.classifyTest('test-perf-cli-key-down-readonly.js'), 'unit'); checks++;
}
if (process.argv.includes('--cli-wiring')) {
  // Inspect the REAL imports handed by run.js to native instantiation. The
  // factory returns its original function unchanged; no source excerpt or
  // function wrapper stands in for the CLI's actual query.
  const expected = new WeakSet(), factory = rendererLib.createCliKeyDownQuery;
  let constructed = 0, wired = 0;
  rendererLib.createCliKeyDownQuery = renderer => {
    const fn = factory(renderer); expected.add(fn); constructed++; return fn;
  };
  const instantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = function(module, imports) {
    if (imports?.host?.get_key_down_state) {
      assert(expected.has(imports.host.get_key_down_state), 'CLI must wire the exact factory query');
      assert(allowed(imports.host.get_key_down_state)); wired++;
    }
    return instantiate.call(this,module,imports);
  };
  process.on('exit',code=>{
    if (code === 0) {
      assert(constructed > 0 && wired > 0, 'real CLI query construction and native import required');
      const saved = process.argv.find(a=>a.startsWith('--wiring-snapshot='));
      let snapshot;
      if (saved) {
        const file=saved.slice('--wiring-snapshot='.length);
        const wasmFile=process.argv.find(a=>a.startsWith('--wasm=')).slice(7);
        const actual=require('../tools/perf-crossbuild-qualify.cjs').snapshot(file,fs.readFileSync(wasmFile),true);
        const memoryBytes=require('../lib/snapshot/format.js').readSnapshot(file)
          .find(c=>c.tag==='MEMM').data.readUInt32LE(0)*4096;
        assert.equal(memoryBytes,536870912);
        const canonical=require('../lib/snapshot/cli-schema.js').currentRegistry();
        assert.deepEqual(actual.meta.parts,canonical.ids());
        assert.equal(actual.meta.schema,canonical.schemaHash());
        assert.equal(actual.meta.instances.length,actual.globals.length);
        assert(actual.globals.every(g=>g.length===require('../lib/snapshot/wasm-state.js').mutableGlobals(fs.readFileSync(wasmFile)).length));
        snapshot={memoryBytes,parts:actual.meta.parts.length,instances:actual.globals.length,
          globals:actual.globals.map(g=>g.length),memorySha256:actual.memorySha256};
      }
      console.log(JSON.stringify({cliWiring:true, constructed, wired, snapshot}));
    }
  });
  require('./run.js');
} else {
light();
if (process.argv.includes('--light')) {
  console.log(JSON.stringify({checks, light:true, compiler:false, guest:false}));
} else {
  const O = require('../tools/perf-original-observer.cjs');
  const B = require('../tools/perf-full-state-blocks.cjs');
  const C = require('../tools/perf-compressed-endpoint-consumer.cjs');
  const W = require('../lib/snapshot/wasm-state.js');
  const F = require('../lib/snapshot/format.js'), codec = require('../lib/snapshot/codec.js');
  const pages = process.argv.includes('--full512') ? 8192 : 2;
  if (pages === 8192) assert(global.gc, 'full512 fixture requires --expose-gc');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-key-query-'));
  const source = Buffer.from(require('../tools/watx.js').compile(`
    (import "host" "memory" (memory ${pages} ${pages} shared))
    (import "host" "get_key_down_state" (func $key (param i32) (result i32)))
    (import "host" "input" (func $input))
    (global $n (mut i32) (i32.const 0))
    (global $present (mut i32) (i32.const 0))
    (global $wide (mut i64) (i64.const -1))
    (global $single (mut f32) (f32.const -0))
    (global $double (mut f64) (f64.const -0))
    (func (export "read") (result i32) (global.get $n))
    (func (export "get_present_frame_ends") (result i32) (global.get $present))
    (func (export "run") (effects)
      (global.set $n (i32.add (global.get $n) (i32.const 1)))
      (global.set $wide (i64.add (global.get $wide) (i64.const 1)))
      (global.set $single (f32.add (global.get $single) (f32.const 0.5)))
      (global.set $double (f64.add (global.get $double) (f64.const -0.25)))
      (call $input)
      (i32.store (i32.const 128) (call $key (i32.const 65))))
  `, new Map(), {mode:'production'}).wasmBinary);
  const wasm = W.prepareModuleBytes(source), globals = W.mutableGlobals(source);
  const scanCounts = [];
  function run(disabled, kind) {
    const dir = path.join(root, `${disabled}-${kind}`); fs.mkdirSync(dir);
    const input = dir + '/input.json'; fs.writeFileSync(input, '[]');
    const memory = new WebAssembly.Memory({initial:pages, maximum:pages, shared:true});
    const bytes = new Uint8Array(memory.buffer), renderer = rendererFor();
    const ctx = {getMemory:()=>memory.buffer, renderer,
      resourceJson:{menus:{}, dialogs:{}, strings:{}, bitmaps:{}}};
    const base = require('../lib/host-imports.js').createHostImports(ctx);
    const registry = require('../lib/snapshot/registry.js').createSnapshotRegistry();
    registry.state('clock', {});
    require('../lib/snapshot/host-parts.js').registerHostParts({registry, ctx, ...base, renderer});
    const parts = registry.ids().map(id=>({id, version:registry.get(id).version}));
    const make = B.createNode, authority = rendererLib.isReadonlyCliKeyDownQuery;
    let reader;
    B.createNode = (...args) => (reader = make(...args));
    if (disabled) rendererLib.isReadonlyCliKeyDownQuery = () => false;
    let bridge;
    try { bridge = O.create({sourceBytes:source, memory, input, registry, startBatch:2, endBatch:3,
      serializedWriters:true, blockCrossings:true,
      sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f))});
    } finally { rendererLib.isReadonlyCliKeyDownQuery = authority; }
    const recorder = require('../tools/wasm-replay/record.js').create({file:dir+'/record.warp.gz',
      wasmBytes:wasm, memory, maxPages:pages, from:2, to:3, sync:'all', scanThreads:0,
      compression:'gzip', outputBudget:1048576, segmentBytes:1024, guest:null,
      completeEffects:true, completeEffectsObservers:'crossings', completeEffectsSerializedWriters:true});
    const recordedModule = recorder.compileModule(), rows = [];
    const query = queryFor(renderer), peek = renderer.peekAsyncKeyState;
    let callback = query, pressed = false;
    if (kind === 'wrapper') callback = v => query(v);
    if (kind === 'proxy') callback = new Proxy(query, {});
    if (kind === 'writer') callback = v => { bytes[bytes.length-1] = 71; return query(v); };
    if (kind === 'reverted') callback = v => {
      bytes[bytes.length-1] = 71; rows[1].exports.read(); bytes[bytes.length-1] = 0; return query(v);
    };
    if (kind === 'replaced') renderer.peekAsyncKeyState = v => {
      bytes[bytes.length-1] = 83; return peek.call(renderer, v);
    };
    for (let i=0; i<2; i++) rows.push(bridge.instantiate({host:{memory, get_key_down_state:callback,
      input(){ pressed = !pressed; renderer.pokeAsyncKeyState(65, pressed); }
    }}, {instantiate:(m,h)=>recorder.instantiate(recordedModule,h)}));
    ctx.exports = rows[0].exports; renderer.wasm = rows[0]; renderer.wasmMemory = memory;
    let before, after;
    try {
      for (const batch of [2,3]) {
        const clock = {tick:{batch:batch-1,callsInBatch:0,lastTick:(batch-1)*10000,pausedMs:0},
          epoch:{batch:0,ms:0,step:10000},readers:null,startup:{active:false,offset:0}};
        const chunks = [
          {tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:hash(source),gexport:1,
            schema:codec.digest(parts.map(p=>[p.id,p.version])),parts:parts.map(p=>p.id),
            instances:[{kind:'main',tid:0},{kind:'coop',tid:7}],fingerprint:['CLI KEY QUERY FIXTURE']}))},
          {tag:'MEMM',data:W.saveMemory(memory).data},
          {tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals(rows.map(r=>r.exports),globals)))}];
        for (const p of parts) {
          const enc = p.id === 'clock' ? codec.encode(clock) : registry.get(p.id).save();
          chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});
        }
        const snapshot = dir+'/'+batch+'.wasnap'; F.writeSnapshot(snapshot,chunks);
        bridge.boundary({batch,snapshot,boundary:{batch,guestMilliseconds:(batch-1)*10000,
          presentation:{guestMs:(batch-1)*10000,logical:null,rows:{main:{frameEnds:0},T7:{frameEnds:0}}}}});
        recorder.mark(1,batch);
        if (batch === 2) {before=reader.statistics(); rows.forEach(r=>r.exports.run()); after=reader.statistics();}
      }
      const proof = bridge.finish(); bridge.release(); recorder.finish();
      const recorded = C.audit(dir+'/record.warp.gz',wasm,1024);
      assert.deepEqual(recorded.inputCoverage,proof.inputCoverage);
      assert.equal(proof.crossings.events,2*(recorded.counts.xcalls+recorded.counts.icalls));
      const hostBytes = [2,3].map(batch=>F.readSnapshot(dir+'/'+batch+'.wasnap')
        .filter(c=>c.tag==='HOST').map(c=>[c.id,c.data.toString('hex')]));
      return {proof:Object.fromEntries(['endpoints','crossings','inputCoverage'].map(k=>[k,proof[k]])),
        scans:after.scans-before.scans, hostBytes, parts:parts.length};
    } finally { B.createNode = make; ctx.stopAudio(); }
  }
  async function main() {try {
    for (const kind of ['exact','wrapper','proxy','writer','reverted','replaced']) {
      // The production host keeps WeakRefs to contexts for window lookup.
      // Newly referenced targets remain live until this JS turn ends, even
      // across explicit GC. Release the actual contexts between full512 arms.
      const baseline=run(true,kind); await new Promise(setImmediate); global.gc?.();
      const candidate=run(false,kind); await new Promise(setImmediate); global.gc?.();
      assert.deepEqual(candidate.proof,baseline.proof); assert.deepEqual(candidate.hostBytes,baseline.hostBytes);
      assert.equal(baseline.scans-candidate.scans,kind==='exact'?2:0);
      assert.equal(candidate.proof.endpoints[0].memoryBytes,pages*65536);
      assert.equal(candidate.proof.endpoints[0].rows.length,2);
      scanCounts.push({kind,baseline:baseline.scans,candidate:candidate.scans,parts:candidate.parts}); checks++;
    }
    // The consumer must read full memory on THROW, including writes made by
    // a replaced implementation. Compare every call/return/throw event and
    // all actual scalar globals with authority disabled in the baseline.
    function thrown(disabled) {
      const policy = {...require('../tools/perf-readonly-endpoint.cjs').create(WebAssembly),
        eligibleImport:(fn,name,args)=>!disabled && eligible(fn,name,args)};
      let reader;
      const o=C.observer(WebAssembly,require('../tools/wasm-replay/wasm-sigs.js').parse(wasm),hash,
        require('../tools/wasm-replay/log-format.js').valueWords,[2,3],
        m=>(reader=B.createNode(m,{flatCrossings:true})),policy);
      const memory=new o.webAssembly.Memory({initial:pages,maximum:pages,shared:true});
      const renderer=rendererFor(),query=queryFor(renderer);
      renderer.peekAsyncKeyState=()=>{new Uint8Array(memory.buffer)[memory.buffer.byteLength-1]=97;throw Error('actual query throw');};
      assert(!allowed(query));
      const instance=new o.webAssembly.Instance(o.webAssembly.Module(wasm),{host:{memory,
        get_key_down_state:query,input(){renderer.pokeAsyncKeyState(65,true);}}});
      o.mark(1,2);const before=reader.statistics().scans;
      assert.throws(()=>instance.exports.run(),/actual query throw/);
      const scans=reader.statistics().scans-before;
      o.mark(1,3);const proof=o.finish();assert.equal(proof.crossings.events,6);
      assert.equal(new Uint8Array(memory.buffer)[memory.buffer.byteLength-1],97);
      return {proof,scans};
    }
    const throwBaseline=thrown(true);await new Promise(setImmediate);global.gc?.();
    const throwCandidate=thrown(false);await new Promise(setImmediate);global.gc?.();
    assert.deepEqual(throwCandidate,throwBaseline);checks++;
    console.log(JSON.stringify({checks,pages,memoryBytes:pages*65536,scanCounts,cpu:null,fps:null}));
  } finally {fs.rmSync(root,{recursive:true,force:true});}}
  main().catch(e=>{console.error(e);process.exitCode=1;});
}
}

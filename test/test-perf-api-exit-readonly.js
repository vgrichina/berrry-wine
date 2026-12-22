'use strict';
// Exact maintained empty log_api_exit definition, real host/CLI construction,
// full-state recorder controls; no original game or retained run dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto');
const rendererLib = require('../lib/renderer.js');
const {createCanvas} = require('../lib/raster-canvas.js');
const hostLib = require('../lib/host-imports.js');
const {isMaintainedEmptyApiExit: eligible} = hostLib;
const rendererFor = () => new rendererLib.Win98Renderer(createCanvas(8, 8));
const allowed = fn => eligible(fn, 'log_api_exit');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
let checks = 0;
function light() {
  const memory = new WebAssembly.Memory({initial:2, maximum:2, shared:true});
  const contexts = [0,1].map(() => ({getMemory:()=>memory.buffer, renderer:rendererFor(),
    resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}}));
  const bases = contexts.map(ctx=>hostLib.createHostImports(ctx));
  try {
    const fn=bases[0].host.log_api_exit, other=bases[1].host.log_api_exit;
    assert(allowed(fn)); assert(allowed(other)); assert.notEqual(fn,other);
    assert.equal(fn.name,'log_api_exit'); assert.equal(fn.length,0);
    assert.equal(fn(),undefined); assert.equal(fn(1,2),undefined); checks++;
    let traps=0;
    for(const replacement of [()=>{}, ()=>fn(), fn.bind(null),
      new Proxy(fn,{apply(){traps++;}}), null, {}, undefined]) assert(!allowed(replacement));
    assert.equal(traps,0); assert(!eligible(fn,'log')); checks++;
    bases[0].host.log_api_exit=()=>{}; assert(!allowed(bases[0].host.log_api_exit));
    bases[0].host.log_api_exit=fn; assert(allowed(bases[0].host.log_api_exit)); checks++;
    const tiers=require('../tools/test-tiers.js');
    assert(tiers.discoverTests().includes('test/test-perf-api-exit-readonly.js'));
    assert.equal(tiers.classifyTest('test-perf-api-exit-readonly.js'),'unit'); checks++;
  } finally { contexts.forEach(ctx=>ctx.stopAudio()); }
}
if (process.argv.includes('--cli-wiring')) {
  // Capture the exact definition returned by the real factory, then inspect
  // the actual host object passed by run.js to native instantiation.
  const expected = new WeakSet(), factory = hostLib.createHostImports;
  const negative=process.argv.includes('--expect-trace-replacement');
  let constructed = 0, wired = 0;
  hostLib.createHostImports = (...args) => {
    const base=factory(...args),fn=base.host.log_api_exit;
    assert(allowed(fn)); expected.add(fn); constructed++; return base;
  };
  const instantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = function(module, imports) {
    if (imports?.host?.log_api_exit) {
      const fn=imports.host.log_api_exit;
      assert.equal(expected.has(fn),!negative,'CLI exact default vs trace replacement identity');
      assert.equal(allowed(fn),!negative); wired++;
    }
    return instantiate.call(this,module,imports);
  };
  process.on('exit',code=>{
    if (code === 0) {
      assert(constructed > 0 && wired > 0, 'real CLI host construction and native import required');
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
      console.log(JSON.stringify({cliWiring:true, negative, constructed, wired, snapshot}));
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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'api-exit-query-'));
  const source = Buffer.from(require('../tools/watx.js').compile(`
    (import "host" "memory" (memory ${pages} ${pages+1} shared))
    (import "host" "log_api_exit" (func $exit))
    (import "host" "input" (func $input))
    (global $n (mut i32) (i32.const 0))
    (global $present (mut i32) (i32.const 0))
    (global $wide (mut i64) (i64.const -1))
    (global $single (mut f32) (f32.const -0))
    (global $double (mut f64) (f64.const -0))
    (export "counter" (global $n))
    (export "wide" (global $wide))
    (export "single" (global $single))
    (export "double" (global $double))
    (func (export "read") (result i32) (global.get $n))
    (func (export "get_present_frame_ends") (result i32) (global.get $present))
    (func (export "run") (effects)
      (global.set $n (i32.add (global.get $n) (i32.const 1)))
      (global.set $wide (i64.add (global.get $wide) (i64.const 1)))
      (global.set $single (f32.add (global.get $single) (f32.const 0.5)))
      (global.set $double (f64.add (global.get $double) (f64.const -0.25)))
      (call $input)
      (call $exit)
      (i32.store (i32.const 128) (global.get $n)))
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
    const make = B.createNode, authority = hostLib.isMaintainedEmptyApiExit;
    let reader;
    B.createNode = (...args) => (reader = make(...args));
    if (disabled) hostLib.isMaintainedEmptyApiExit = () => false;
    let bridge;
    try { bridge = O.create({sourceBytes:source, memory, input, registry, startBatch:2, endBatch:3,
      serializedWriters:true, blockCrossings:true,
      sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f))});
    } finally { hostLib.isMaintainedEmptyApiExit = authority; }
    const recorder = require('../tools/wasm-replay/record.js').create({file:dir+'/record.warp.gz',
      wasmBytes:wasm, memory, maxPages:pages, from:2, to:3, sync:'all', scanThreads:0,
      compression:'gzip', outputBudget:1048576, segmentBytes:1024, guest:null,
      completeEffects:true, completeEffectsObservers:'crossings', completeEffectsSerializedWriters:true});
    const recordedModule = recorder.compileModule(), rows = [];
    const query = base.host.log_api_exit;
    let callback = query, pressed = false;
    if (kind === 'wrapper') callback = () => query();
    if (kind === 'proxy') callback = new Proxy(query, {});
    if (kind === 'bound') callback = query.bind(null);
    if (kind === 'writer') callback = () => { bytes[bytes.length-1] = 71; return query(); };
    if (kind === 'reverted') callback = () => {
      bytes[bytes.length-1] = 71; rows[1].exports.read(); bytes[bytes.length-1] = 0; return query();
    };
    if (kind === 'replaced') {
      base.host.log_api_exit = () => { bytes[bytes.length-1] = 83; };
      callback=base.host.log_api_exit;
    }
    assert.equal(allowed(callback),kind==='exact');
    for (let i=0; i<2; i++) rows.push(bridge.instantiate({host:{memory, log_api_exit:callback,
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
            instances:[{kind:'main',tid:0},{kind:'coop',tid:7}],fingerprint:['API EXIT FIXTURE']}))},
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
    for (const kind of ['exact','wrapper','proxy','bound','writer','reverted','replaced']) {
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
    // Real consumer call/return/throw events and fresh globals, with both a
    // throwing writer and buffer growth retaining every full scan.
    function adverse(disabled,kind) {
      const policy = {...require('../tools/perf-readonly-endpoint.cjs').create(WebAssembly),
        eligibleImport:(fn,name)=>!disabled && eligible(fn,name)};
      let reader;
      const o=C.observer(WebAssembly,require('../tools/wasm-replay/wasm-sigs.js').parse(wasm),hash,
        require('../tools/wasm-replay/log-format.js').valueWords,[2,3],
        m=>{
          if(kind!=='grow') return reader=B.createNode(m,{flatCrossings:true});
          // The production block reader has a fixed-size domain and refuses
          // growth. Exercise the consumer's unchanged buffer/length guard
          // with its full-byte reader interface, including every grown byte.
          let scans=0;
          return reader={fullHex(){scans++;return hash(new Uint8Array(m.buffer));},
            statistics:()=>({scans})};
        },policy);
      const memory=new o.webAssembly.Memory({initial:pages,maximum:pages+1,shared:true});
      const replacement=kind==='throw'?()=>{
        new Uint8Array(memory.buffer)[memory.buffer.byteLength-1]=97;throw Error('replacement throw');
      }:()=>{memory.grow(1);new Uint8Array(memory.buffer)[memory.buffer.byteLength-1]=101;};
      assert(!allowed(replacement));
      const instance=new o.webAssembly.Instance(o.webAssembly.Module(wasm),{host:{memory,
        log_api_exit:replacement,input(){}}});
      o.mark(1,2);const before=reader.statistics().scans;
      if(kind==='throw') assert.throws(()=>instance.exports.run(),/replacement throw/);
      else instance.exports.run();
      const scans=reader.statistics().scans-before;
      o.mark(1,3);const proof=o.finish();assert.equal(proof.crossings.events,6);
      assert.equal(new Uint8Array(memory.buffer)[memory.buffer.byteLength-1],kind==='throw'?97:101);
      assert.equal(proof.endpoints[1].memoryBytes,(pages+(kind==='grow'?1:0))*65536);
      // Resolve authored scalar indices from actual module exports: WATX
      // also inserts its own globals, which remain in the full observation.
      const end=proof.endpoints[1].rows[0].globals;
      const actualSigs=require('../tools/wasm-replay/wasm-sigs.js').parse(wasm);
      for(const [name,value] of [['counter',1],['wide',0n],['single',0.5],['double',-0.25]]) {
        const index=actualSigs.exports.find(e=>e.kind==='global'&&e.name===name).index;
        const cell=end.find(g=>g.index===index);
        assert.deepEqual(cell.words,require('../tools/wasm-replay/log-format.js').valueWords(cell.type,value));
      }
      return {proof,scans};
    }
    for(const kind of ['throw','grow']) {
      const baseline=adverse(true,kind);await new Promise(setImmediate);global.gc?.();
      const candidate=adverse(false,kind);await new Promise(setImmediate);global.gc?.();
      assert.deepEqual(candidate,baseline);scanCounts.push({kind,baseline:baseline.scans,candidate:candidate.scans});checks++;
    }
    console.log(JSON.stringify({checks,pages,memoryBytes:pages*65536,scanCounts,cpu:null,fps:null}));
  } finally {fs.rmSync(root,{recursive:true,force:true});}}
  main().catch(e=>{console.error(e);process.exitCode=1;});
}
}

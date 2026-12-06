'use strict';
// Tiny, self-contained closed archives; no retained-run dependencies.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../tools/corpus-supplement.cjs');
const C = require('../tools/corpus-completed.cjs');
const H = require('../tools/corpus-hotpaths.cjs');
const P = require('../tools/wasm-replay-profile.cjs');
const hash = 'a'.repeat(64);
function fixture(t, mutate = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-census-supplement-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const wasm = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,4,1,2,0,11]);
  const moduleSha256 = H.sha(wasm), map = P.moduleMap(wasm), proofs = {}, members = {};
  const games = [], reports = [];
  for (const [app, weight] of [['alpha', 10], ['beta', 30]]) {
    const counts = { xcalls: 1, icalls: 2, mem: 3, memBytes: 4, insts: 1 };
    const endpoint = { memory: { bytes: 64, hash: [1,2] }, globals: [[{ index: 0, type: 127, words: [-1] }]], counts };
    const endpoints = [structuredClone(endpoint), structuredClone(endpoint)];
    const proof = { moduleSha256, logSha256: hash, segmentSha256: [], start: 1, end: 2, instances: 1,
      expected: { counts, runCalls: 1, marks: 2, firstMark: 1, lastMark: 2 }, endpoints };
    proofs[app] = proof;
    const engines = Object.fromEntries(['v8','sm'].map(engine => [engine, { engineVersion: engine + '-fixture',
      executableSha256: hash, flags: engine === 'v8' ? ['--no-liftoff','--no-wasm-lazy-compilation'] : ['--wasm-compiler=ion'] }]));
    games.push({ app, module: null, engines });
    for (const engine of ['v8','sm']) {
      const id = app + '-' + engine, put = (n,v) => { members[id + '/' + n] = Buffer.isBuffer(v) ? v : Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)); };
      const boundaries = endpoints.map((observer,i) => ({ value: i+1, action: i ? 'disable':'enable', counts, observer,
        beforeMonotonicNs: i ? '2000000000':'900000000', afterMonotonicNs: i ? '2100000000':'1000000000' }));
      const replay = { ok: true, hash: { ok: true, recorded: [1,2], replayed: [1,2] }, hashMode: 'full',
        flushed: false, settings: [], looseMismatches: {}, ...proof.expected };
      const custody = Array.from({ length: 4 }, () => ({ pid: 17, startToken: '42', executableSha256: hash, descendants: [] }));
      const termination = { status: 0, signal: null, failure: null };
      put('boundaries.json', boundaries); put('stdout', 'WARP-RESULT ' + JSON.stringify(replay) + '\n');
      put('custody.json',custody); put('termination.json',termination);
      put('engine-version.json',{ status: 0, signal: null, error: null, stdout: engines[engine].engineVersion+'\n' });
      if (engine === 'sm') {
        reports.push({ app, engine, label: id, complete: false, error: { message: 'missing live start jitdump' }, summary: { samples: 999, period: 999 } });
        put('samples.txt', 'malformed cpu-clock:u: MUST NOT DECODE failed data');
        continue;
      }
      const binding = { engine, tier: 'optimized', pid: 17, moduleSha256, executableSha256: hash, observedExecutableSha256: hash,
        creationSite: '/fixture.js line 1 > WebAssembly.Module', moduleCount: 1, scriptSha256: hash, observedScriptSha256: hash };
      const name = Buffer.from('JS:wasm-function[0]-0-turbofan\0'), dump = Buffer.alloc(40+56+name.length+2);
      dump.writeUInt32LE(0x4a695444); dump.writeUInt32LE(1,4); dump.writeUInt32LE(40,8); dump.writeUInt32LE(62,12); dump.writeUInt32LE(17,20);
      dump.writeUInt32LE(56+name.length+2,44); dump.writeUInt32LE(17,56); dump.writeUInt32LE(17,60);
      dump.writeBigUInt64LE(0x1000n,72); dump.writeBigUInt64LE(2n,80); name.copy(dump,96); dump[dump.length-2]=0x90; dump[dump.length-1]=0xc3;
      const maps = '1000-2000 r-xp 0 00:00 0', ranges = P.bindV8Ranges(P.parseJitdump(dump),map,binding,maps);
      put('start.jitdump',dump); put('end.jitdump',dump); put('start.proc-maps',maps); put('end.proc-maps',maps);
      put('native-binding.json',binding); put('native-ranges.json',JSON.stringify(ranges, (_,v) => typeof v === 'bigint' ? '0x'+v.toString(16):v));
      if (app === 'alpha') {
        const code = Buffer.from([0x90,0xc3]), assembly = Buffer.from('nop\nret\n');
        put('code.bin',code); put('code.asm',assembly);
        put('disassembly.json',{ engine, moduleSha256, executableSha256: hash, tier: 'optimized', sameProcess: true,
          selected: [{ pid: 17, moduleSha256, executableSha256: hash, tier: 'optimized', functionIndex: 0,
            begin: '0x1000', end: '0x1002', codeSha256: H.sha(code), assemblySha256: H.sha(assembly), file: 'code.bin', assembly: 'code.asm' }] });
      }
      put('receipt.json',{ config: { ...proof, engine, mode: 'sampled', flags: engines[engine].flags,
        executableSha256: hash, engineVersion: engines[engine].engineVersion }, completeEnd: true,
        moduleSha256, logSha256: hash, executableSha256: hash, engineVersion: engines[engine].engineVersion,
        enginePid: 17, boundaries, replay, custody, termination });
      put('samples.txt', 'e 17/17 1.1: '+weight+' cpu-clock:u: 1001 leaf (jit)\n' +
        'e 17/17 1.2: 10 cpu-clock:u: 9000 [unknown] ([unknown])\n');
      reports.push({ app, engine, label: id, complete: true, summary: { samples: 2, period: weight+10 } });
    }
  }
  members['batch.json'] = Buffer.from(JSON.stringify({ reports }));
  mutate(members, proofs);
  const modulePath = path.join(dir,'module.wasm'); fs.writeFileSync(modulePath,wasm);
  const proofPath = path.join(dir,'proofs.json'); fs.writeFileSync(proofPath,JSON.stringify(proofs));
  const archive = path.join(dir,'native.wce');
  const files = Object.entries(members).map(([name,bytes],i) => {
    const file = path.join(dir,'member-'+i); fs.writeFileSync(file,bytes); return { path: name, file, bytes: bytes.length, sha256: H.sha(bytes) };
  });
  const packed = P.packClosedEvidence({ files, output: archive, maxBytes: 200000 });
  const descriptor = path.join(dir,'inputs.json');
  fs.writeFileSync(descriptor,JSON.stringify({ schemaVersion: 1, kind: 'partial-native-corpus-inputs',
    proofs: { path: proofPath, sha256: H.fileHash(proofPath) }, archive: { path: archive, sha256: packed.sha256, bytes: packed.bytes },
    games: games.map(g => ({ ...g, module: { path: modulePath, sha256: moduleSha256 } })) }));
  return descriptor;
}
test('partial cross-game ingestion preserves engine identities, unknown attribution and deterministic regeneration', t => {
  const file = fixture(t), a = S.load(file), b = S.load(file);
  assert.deepEqual(a,b); assert.equal(S.render(a),S.render(b));
  assert.equal(a.trials.length,4);
  assert.deepEqual(a.trials.filter(t => t.engine === 'v8').map(t => t.period),[20,40]);
  for (const trial of a.trials) {
    assert.equal(trial.handlerCpu,null); assert.equal(trial.loopCpu,null);
    assert.deepEqual(trial.nativeDisassembly,trial.app === 'alpha' && trial.engine === 'v8' ? [0] : null);
    assert.equal(trial.enginePin.engineVersion,trial.engine+'-fixture');
    if (trial.engine === 'sm') { assert.equal(trial.samples,null); assert.equal(trial.period,null); assert.deepEqual(trial.rows,[]); }
    else { assert.equal(trial.rows.find(r => r.category === 'wasm').sourceBound,false); }
  }
  assert.match(S.render(a),/UNKNOWN \/ UNKNOWN/); assert.doesNotMatch(S.render(a),/999/);
  // Neither matching indices nor their combined periods create source candidates.
  assert.equal(C.ownerFamily(a.trials[0].rows.find(r => r.category === 'wasm')),'wasm-source-unknown');
});
for (const [name,member,change,pattern] of [
  ['missing END count','alpha-v8/boundaries.json',d => { delete d[1].observer.counts.memBytes; },/endpoint|counts/],
  ['wrong all-instance globals','alpha-v8/boundaries.json',d => { d[1].observer.globals[0][0].words=[2]; },/observer/],
  ['wrong engine','alpha-v8/native-binding.json',d => { d.executableSha256='b'.repeat(64); },/binding|identity/],
  ['unbound JIT','alpha-v8/native-binding.json',d => { d.moduleCount=2; },/singleton/],
  ['foreign disassembly','alpha-v8/disassembly.json',d => { d.selected[0].pid=18; },/disassembly identity/],
  ['wrong assembly bytes','alpha-v8/disassembly.json',d => { d.selected[0].assemblySha256=hash; },/disassembly bytes/],
  ['missing native map','alpha-v8/native-ranges.json',d => { d.length=0; },/range mismatch/]
]) test('rejects '+name,t => {
  const f = fixture(t,m => { const d=JSON.parse(m[member]); change(d); m[member]=Buffer.from(JSON.stringify(d)); });
  assert.throws(() => S.load(f),pattern);
});
test('missing complete expected endpoint counts cannot pass by self-consistency',t => {
  const f=fixture(t,(_m,p) => { delete p.alpha.endpoints[1].counts.memBytes; });
  assert.throws(() => S.load(f),/endpoint counts/);
});
test('one-command partial regeneration is deterministic and protects its inputs',t => {
  const file=fixture(t), dir=path.dirname(file), out=path.join(dir,'report.md'), json=path.join(dir,'report.json');
  const args=['partial','--inputs='+file,'--out='+out,'--json='+json];
  C.main(args); const first=[fs.readFileSync(out),fs.readFileSync(json)];
  C.main(args); assert.deepEqual([fs.readFileSync(out),fs.readFileSync(json)],first);
  assert.match(first[0].toString(),/completed partial/);
  assert.throws(() => C.main(['partial','--inputs='+file,'--out='+file,'--json='+json]),/overlapping/);
});

test('exact retained facts bind original bodies and leave appended wrappers unknown', () => {
  const base = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,4,1,2,0,11]);
  const target = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,3,2,0,0,10,7,2,2,0,11,2,0,11]);
  const facts = { schema:'watx-facts',version:1,canonical:true,entry:'src/main.watx',regionShake:null,
    compiler:hash,build:{version:1,sha256:hash},inputs:{'main.watx':hash},
    artifact:{sha256:H.sha(base),bytes:base.length},module:{imports:[],functions:[{index:0,name:'$fixture_loop'}]} };
  const map=P.moduleMap(target), binding=S.bindSource(map,target,base,facts);
  assert.equal(map.functions[0].sourceName,'$fixture_loop');
  assert.equal(map.functions[1].sourceName,undefined);
  assert.equal(binding.identicalOriginalBodies,1); assert.equal(binding.appendedFunctions,1);
  for (const [label,mutate,pattern] of [
    ['wrong module', (f,b) => { f.artifact.sha256=hash; }, /base artifact/],
    ['wrong body', (f,b) => { b[b.length-4]=1; }, /body\/index/],
    ['wrong index', f => { f.module.functions[0].index=1; }, /function index/],
    ['missing build', f => { delete f.build; }, /provenance/],
    ['wrong import count', f => { f.module.imports=[{kind:'func',index:0,module:'host',name:'fake'}]; }, /import count/]
  ]) {
    const f=structuredClone(facts), b=Buffer.from(target); mutate(f,b);
    const m=P.moduleMap(b);
    assert.throws(()=>S.bindSource(m,b,base,f),pattern,label);
    assert.equal(m.functions[0].sourceName,undefined,label+' must fail atomically');
  }
  const wrong=P.moduleMap(target); wrong.moduleSha256=hash;
  assert.throws(()=>S.bindSource(wrong,target,base,facts),/target module/);
});

test('partial descriptor ingests sealed source facts without supplying source CPU or repairing missing SM', t => {
  const file=fixture(t), spec=JSON.parse(fs.readFileSync(file)), base=spec.games[0].module;
  const facts={schema:'watx-facts',version:1,canonical:true,entry:'src/main.watx',regionShake:null,
    compiler:hash,build:{version:1,sha256:hash},inputs:{'main.watx':hash},
    artifact:{sha256:base.sha256,bytes:fs.statSync(base.path).size},module:{imports:[],functions:[{index:0,name:'$fixture_loop'}]}};
  const fp=path.join(path.dirname(file),'facts.json');fs.writeFileSync(fp,JSON.stringify(facts));
  for(const game of spec.games)game.source={base,facts:{path:fp,sha256:H.fileHash(fp)},sourceCommit:'a'.repeat(40),sourcePatch:spec.proofs};
  fs.writeFileSync(file,JSON.stringify(spec));
  const d=S.load(file);
  for(const trial of d.trials){assert.equal(trial.sourceCpu,null);assert.equal(trial.apiCpu,null);
    if(trial.engine==='v8'){assert.equal(trial.status,'ACCEPTED_NATIVE_SOURCE_BOUND');assert.equal(trial.rows.find(r=>r.category==='wasm').name,'$fixture_loop');}
    else{assert.equal(trial.status,'UNKNOWN');assert.equal(trial.samples,null);}}
  assert.match(S.render(d),/Inspect \$fixture_loop/);
  spec.games[0].source.facts.sha256=hash;fs.writeFileSync(file,JSON.stringify(spec));
  assert.throws(()=>S.load(file),/input identity/);
});

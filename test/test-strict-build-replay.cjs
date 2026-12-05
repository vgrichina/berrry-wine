'use strict';
// Authored two-instance fixed work. No game media, retained runs or CPU claims.
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const G=require('../tools/canonical-cpu-gate.cjs'),B=require('../tools/bench-box.js');
const S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js'),R=require('../tools/wasm-replay/replay-core.js');
const Q=require('../tools/perf-crossbuild-qualify.cjs');
const u=n=>{const out=[];do{const b=n&127;n>>>=7;out.push(b|(n?128:0));}while(n);return out;};
const section=(id,b)=>Buffer.from([id,...u(b.length),...b]);
const str=s=>[...u(s.length),...Buffer.from(s)];
const run=[0,0x23,0,0x41,1,0x6a,0x24,0,0x41,0,0x23,0,0x36,2,0,11];
const raw=Buffer.concat([Buffer.from('0061736d01000000','hex'),section(1,[1,0x60,0,0]),
  section(2,[1,...str('host'),...str('memory'),2,3,1,1]),section(3,[1,0]),
  section(6,[1,127,1,0x41,0,11]),section(7,[2,...str('__wrg0'),3,0,...str('run'),0,0]),section(10,[1,...u(run.length),...run])]);
// Explicit complete declaration names and region identity for the maintained
// qualifier; names are identical on both arms, only code bytes change.
const source=Buffer.concat([raw,section(0,[...str('wine-region-layout'),1]),section(0,[...str('name'),...section(1,[1,0,...str('run')]),...section(7,[1,0,...str('g')])])]);
function edit(transform){return Buffer.concat([source.subarray(0,8),...Q.parts(source).map(s=>section(s.id,s.id===10?transform(s.body):s.body))]);}
const candidate=edit(b=>{const body=Q.bodies(source)[0];return Buffer.from([1,...u(body.length+1),body[0],1,...body.subarray(1)]);});
const wrong=edit(b=>{const copy=Buffer.from(b),at=copy.indexOf(Buffer.from([0x41,1]));a.ok(at>0);copy[at+1]=2;return copy;});
const sig=S.parse(source),xid=sig.exports.findIndex(x=>x.name==='run');
const initial=new Uint32Array(65536/4),final=new Uint32Array(65536/4);initial[0]=42;final[0]=7;
const log=new Uint32Array([L.MAGIC,3,1,1,sig.funcImports.length,sig.exports.length,source.length,L.fnvBytes(source),
  L.T_SNAP,2,1,0,127,3,0,127,6,1,0,...initial.subarray(0,L.PAGE/4),
  L.T_MARK,1,10,L.T_XCALL,xid,0,L.T_XRET,L.T_XCALL,xid,1,L.T_XRET,
  L.T_MARK,1,11,L.T_HASH,...L.hashWords(final,0,final.length),L.T_END]);
const gh=n=>L.hashWords([0,127,n],0,3);
const expected={firstMark:10,lastMark:11,runCalls:2,hash:L.hashWords(final,0,final.length),counts:{xcalls:2,icalls:0,mem:0,memBytes:0,insts:2},
  globalBoundaries:{sourceSha256:'a'.repeat(64),globalsPerInstance:1,boundaries:[{batch:10,instances:[gh(3),gh(6)]},{batch:11,instances:[gh(4),gh(7)]}]},
  memoryBoundaries:[{batch:10,bytes:65536,hash:L.hashWords(initial,0,initial.length)},{batch:11,bytes:65536,hash:L.hashWords(final,0,final.length)}]};
function local(bytes,mutate=()=>{}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-strict-build-'));
  try{
    const files=[['module.wasm',bytes],['recording-module.wasm',source],['window.warp',Buffer.from(log.buffer)]].map(([name,bytes])=>{const file=path.join(dir,name);fs.writeFileSync(file,bytes);return {local:file,remote:'/home/user/bench/toy/'+name,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};});
    const game={app:'toy',testedBuild:{},expected:structuredClone(expected)};mutate(game);
    return G.localReplay({games:[game],files},0);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('changed code restores exact SNAP, FULL memory and all globals of both instances at BOTH endpoints',()=>{
  a.notDeepEqual(candidate,source);a.equal(Q.compatible(source,candidate).kind,'entry-nop-control');
  const result=local(candidate);a.equal(result.ok,true);a.deepEqual(result.memoryBoundaries,expected.memoryBoundaries);a.deepEqual(result.globalBoundaries,expected.globalBoundaries);
  a.equal(result.hashMode,'full');a.equal(result.flushed,false);a.deepEqual(result.looseMismatches,{});a.deepEqual(result.settings,[]);
});
test('semantic changes fail before CPU; both endpoint memory and each instance/global are enforced',()=>{
  a.equal(Q.compatible(source,wrong).kind,'named-code-only');
  a.throws(()=>local(wrong),/endpoint|memory hash/);
  for(const endpoint of [0,1]){
    a.throws(()=>local(candidate,g=>g.expected.memoryBoundaries[endpoint].hash[0]++),/FULL memory endpoint/);
    for(const instance of [0,1])a.throws(()=>local(candidate,g=>g.expected.globalBoundaries.boundaries[endpoint].instances[instance][0]++),/global endpoint/);
  }
});
test('strict candidate refuses different layout and every guest-hash/flush/loose escape',()=>{
  const changed=Buffer.from(source),global=S.parse(source).sections.find(s=>s.id===6);changed[global.end-2]=1;
  a.throws(()=>Q.compatible(source,changed),/layout/);
  const opts={wasm:candidate,logWasm:source,strictCandidate:true,log,WasmSigs:S,WarpLog:L,now:()=>0};
  for(const extra of [{hash:'guest'},{flush:true},{crossBuild:true},{set:[{name:'run',value:0}]},{loose:['run']},{logWasm:null}])a.throws(()=>R.run({...opts,...extra}),/strict candidate|use --hash=guest/);
  a.throws(()=>R.run({...opts,wasm:changed}),/strict candidate layout/);
});
test('changed work refuses; changed module on the same proven work can regress >3pct over tested source commits',()=>{
  const proof=local(candidate);B.validateReplay(proof,expected);
  const capture={app:'toy',commit:'capture',recipeSha256:'recipe',work:{guestMilliseconds:10000},expected,moduleSha256:'source',recordingSha256:'warp',segmentSha256:[]};
  const baseline={app:'toy',engine:'v8',identity:{capture:G.captureIdentity(capture),engine:{version:'test'},cpuScope:'whole-process'},testedBuild:{commit:'old-source',moduleSha256:'source'},medianCpuMicroseconds:100000,medianCpuMilliseconds:100};
  const current={...baseline,identity:structuredClone(baseline.identity),testedBuild:{commit:'new-source',moduleSha256:'candidate'},medianCpuMicroseconds:103001,medianCpuMilliseconds:103.001};
  a.deepEqual(G.captureIdentity({...capture,moduleSha256:'candidate',captureModuleSha256:'source'}),G.captureIdentity(capture));
  const report=G.compare({rows:[current]},{rows:[baseline]},{fromCommit:'irrelevant invocation',toCommit:'different invocation'});
  a.equal(report.status,'regression');a.deepEqual(report.commitRange,{from:'old-source',to:'new-source'});a.equal(report.rows[0].testedBuild.moduleSha256,'candidate');
  current.identity.capture.work.guestMilliseconds++;const refused=G.compare({rows:[current]},{rows:[baseline]});a.equal(refused.status,'incomparable');a.equal(refused.rows[0].changePercent,null);
  const changed=structuredClone(proof);changed.counts.xcalls++;a.throws(()=>B.validateReplay(changed,expected),/counts/);
});
test('candidate provenance binds retained base, transformed module, facts, source commit and exact patch',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-candidate-source-'));
  try{
    const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
    const save=(name,bytes)=>{const file=path.join(dir,name);fs.writeFileSync(file,bytes);return {path:file,sha256:hash(bytes)};};
    const base=Buffer.concat([candidate.subarray(0,8),...Q.parts(candidate).map(s=>section(s.id,s.id===7?[1,...str('run'),0,0]:s.body))]);
    const module=require('../lib/snapshot/wasm-state.js').prepareModuleBytes(base);
    const facts={schema:'watx-facts',canonical:true,build:{version:1,sha256:hash(Buffer.from('build'))},compiler:hash(Buffer.from('compiler')),inputs:{'main.watx':hash(Buffer.from('authored source'))},artifact:{bytes:base.length,sha256:hash(base)}};
    const c={schemaVersion:1,commit:'a'.repeat(40),base:save('base.wasm',base),module:save('candidate.wasm',module),facts:save('facts.json',JSON.stringify(facts)),sourcePatch:save('source.patch','authored source patch')};
    c.moduleSha256=c.module.sha256;c.sourceIdentitySha256=hash(JSON.stringify({commit:c.commit,patch:c.sourcePatch.sha256,compiler:facts.compiler,build:facts.build,inputs:facts.inputs}));
    a.equal(G.verifyCandidate(c),c);
    for(const mutate of [x=>x.commit='b'.repeat(40),x=>x.moduleSha256='0'.repeat(64),x=>x.sourceIdentitySha256='0'.repeat(64),x=>x.base.sha256='0'.repeat(64)]){
      const bad=structuredClone(c);mutate(bad);a.throws(()=>G.verifyCandidate(bad),/candidate/);
    }
    fs.appendFileSync(c.sourcePatch.path,'drift');a.throws(()=>G.verifyCandidate(c),/artifact drift/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

'use strict';
// Small authored native fixture; never a game or performance measurement.
// Caller owns finite weighted slots and stream/process custody.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const P=require('../tools/perf-compressed-projection.cjs');
const Cache=require('../tools/perf-memory-sha-exact-cache.js');
const Helper=require('../tools/full-memory-sha256.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const root=path.resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)||'');
assert(process.argv.some(a=>a.startsWith('--out=')),'--out=NEW-directory required');
fs.mkdirSync(root);
const modules=require('../tools/full-memory-sha256-build.cjs').build().modules;
const options={kind:'full-memory-sha256-exact-cache-v1'};
for(const kind of ['shared','unshared']){options[kind]=path.join(root,kind+'.wasm');fs.writeFileSync(options[kind],modules[kind].bytes);}

// This function is serialized unchanged into each real native shell. Expected
// digests are produced independently by Node crypto, never by the cache.
function controls(Cache,Helper,codes,expected){
  let checks=0;
  function check(v){if(!v)throw Error('exact cache control '+checks);checks++;}
  for(const shared of [false,true]){
    const memory=new WebAssembly.Memory({initial:2,maximum:3,shared});
    let b=new Uint8Array(memory.buffer);
    for(let i=0;i<b.length;i++)b[i]=(i*73+19)&255;
    const reader=Helper.create(memory,{quiescent:true,moduleBytes:new Uint8Array(codes[shared?'shared':'unshared'])});
    const r=Cache.create(memory,reader,{quiescent:true});
    check(r.fullHex()===expected.initial);check(r.fullHex()===expected.initial);
    check(r.statistics().fullHashes===1);check(r.statistics().comparedBytes===b.length);
    for(const [offset,digest] of expected.changed){
      b[offset]^=128;check(r.fullHex()===digest);check(r.fullHex()===digest);
      b[offset]^=128;check(r.fullHex()===expected.initial);
    }
    // Independent read-only check after every mutation has been reverted.
    for(let i=0;i<b.length;i++)check(b[i]===((i*73+19)&255));
    const before=r.statistics();memory.grow(1);b=new Uint8Array(memory.buffer);
    check(r.fullHex()===expected.grown);check(r.fullHex()===expected.grown);
    check(r.statistics().fullHashes===before.fullHashes+1);
    check(r.statistics().comparedBytes===before.comparedBytes+b.length);
    check(r.statistics().calls===31);check(r.statistics().fullHashes===20);
    if(shared){let refused=false;try{Cache.create(memory,reader);}catch(e){refused=true;}check(refused);}
  }
  return checks;
}
const initial=Buffer.from(Array.from({length:131072},(_,i)=>(i*73+19)&255));
const expected={initial:sha(initial),changed:[],grown:sha(Buffer.concat([initial,Buffer.alloc(65536)]))};
for(const offset of [0,1,3,4,63,64,65535,65536,131071]){initial[offset]^=128;expected.changed.push([offset,sha(initial)]);initial[offset]^=128;}
const codes=Object.fromEntries(Object.entries(modules).map(([k,v])=>[k,Array.from(v.bytes)]));
const nodeChecks=controls(Cache,Helper,codes,expected);
// Failed hashes cannot publish a digest/copy that was never verified.
const memory=new WebAssembly.Memory({initial:1}),bytes=new Uint8Array(memory.buffer);
let fail=false;const reader={fullHex:()=>{if(fail)throw Error('hash failure');return sha(bytes);}};
const cache=Cache.create(memory,reader);const old=cache.fullHex();bytes[0]=1;fail=true;
assert.throws(()=>cache.fullHex(),/hash failure/);bytes[0]=0;assert.equal(cache.fullHex(),old);
assert.equal(cache.statistics().fullHashes,1);fail=false;bytes[65535]=128;assert.equal(cache.fullHex(),sha(bytes));
assert.throws(()=>Cache.create({},reader),/actual memory/);
assert.throws(()=>Cache.create(memory,{}),/complete SHA/);
assert.throws(()=>Cache.create(memory,{fullHex:()=>''}).fullHex(),/SHA-256/);
assert.equal(C.pinnedMemoryReader(options).identity.kind,options.kind);
assert.throws(()=>C.pinnedMemoryReader({...options,kind:'unknown'}),/version/);
async function main(){
  // Reuse the maintained authored producer and its original/replay negatives.
  const portable=path.join(root,'portable');
  const fixture=cp.spawnSync(process.execPath,['test/perf-compressed-endpoint-consumer.cjs','--out='+portable],{stdio:'inherit',timeout:300000});
  assert.equal(fixture.status,0);assert.equal(fixture.signal,null);
  const request=JSON.parse(fs.readFileSync(path.join(portable,'fixture/request.json')));
  const inputs=C.loadRequest(request),reference=C.observeNode(inputs),native=[];
  if(process.argv.includes('--native'))for(const [engine,key] of [['d8','WARP_D8'],['sm','WARP_SM']]){
    const dir=path.join(root,engine);fs.mkdirSync(dir);
    // This small non-GDI component fixture retains its 120s native bound.
    // The production GDI/game path's 900000ms bound is untouched.
    const qualification=await P.qualifyNative({request,engine,executable:process.env[key],scriptDirectory:dir,memoryReader:options,timeoutMs:120000});
    assert.deepEqual(qualification.observation.proof,reference.proof);
    assert.equal(qualification.memoryReader.identity.cacheSourceSha256,sha(fs.readFileSync(require.resolve('../tools/perf-memory-sha-exact-cache.js'))));
    assert(fs.readFileSync(path.join(dir,'compressed-endpoints-'+engine+'.js'),'utf8').includes(C.portableSha.toString()));
    for(const endpoint of [0,1]){
      const changed=structuredClone(qualification.observation);changed.proof.endpoints[endpoint].memorySha256='0'.repeat(64);
      assert.throws(()=>C.validateObservation(changed,inputs),/endpoints/);
      for(const row of reference.proof.endpoints[endpoint].rows)for(const global of row.globals){
        const changed=structuredClone(qualification.observation);
        changed.proof.endpoints[endpoint].rows[row.instance].globals.find(g=>g.index===global.index).words[0]^=1;
        assert.throws(()=>C.validateObservation(changed,inputs),/endpoints/);
      }
    }
    const file=path.join(dir,'cache-controls.js');
    fs.writeFileSync(file,fs.readFileSync(require.resolve('../tools/full-memory-sha256.js'),'utf8')+'\n'+fs.readFileSync(require.resolve('../tools/perf-memory-sha-exact-cache.js'),'utf8')+'\nprint("CACHE-CONTROLS "+('+controls.toString()+')(PerfMemoryShaExactCache,FullMemorySha256,'+JSON.stringify(codes)+','+JSON.stringify(expected)+'));');
    const run=cp.spawnSync(process.env[key],[file],{encoding:'utf8',timeout:120000});
    fs.writeFileSync(path.join(dir,'controls-result.json'),JSON.stringify({status:run.status,signal:run.signal,stdout:run.stdout,stderr:run.stderr}));
    assert.equal(run.status,0,run.stderr);assert.match(run.stdout,/CACHE-CONTROLS/);native.push(qualification);
  }
  const sources=[...new Set([...Object.keys(require.cache),
    ...['replay-core.js','log-format.js','wasm-sigs.js','gzip-native.cjs','gzip-reader.cjs'].map(n=>require.resolve('../tools/wasm-replay/'+n))])]
    .filter(f=>f.startsWith(path.resolve(__dirname,'..')+path.sep)).sort()
    .map(file=>({path:file,sha256:sha(fs.readFileSync(file))}));
  fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({sources,nodeChecks,native: native.map(q=>({engine:q.engine,proof:q.observation.proof,closure:q.retained.closure,memoryReader:q.memoryReader,toolSha256:q.toolSha256,nativeExecution:q.nativeExecution,identities:q.identities})),unchangedGrammar:true,allGlobals:true,allEndpoints:true,fullByteComparison:true,readOnly:true,grow:true,failedHashDoesNotPublish:true,cpu:null,fps:null},null,2));
  console.log('PASS exact full-byte SHA cache; native engines '+native.length);
}
main().catch(e=>{if(e.retained)fs.writeFileSync(path.join(root,'failure.json'),JSON.stringify(e.retained));console.error(e);process.exitCode=1;});

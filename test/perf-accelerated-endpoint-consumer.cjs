'use strict';
// Actual serialized consumer on authored data. Caller owns native slot custody.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const P=require('../tools/perf-compressed-projection.cjs');
const root=path.resolve(process.argv.find(a=>a.startsWith('--out=')).slice(6));fs.mkdirSync(root);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const modules=require('../tools/full-memory-sha256-build.cjs').build().modules;
const options={kind:'full-memory-sha256-v1'};
for(const kind of ['shared','unshared']){options[kind]=path.join(root,kind+'.wasm');fs.writeFileSync(options[kind],modules[kind].bytes);}
assert.equal(C.pinnedMemoryReader(options).identity.kind,options.kind);
assert.throws(()=>C.pinnedMemoryReader({...options,kind:'unknown'}),/version/);
const corrupt=path.join(root,'corrupt.wasm'),bad=Buffer.from(modules.shared.bytes);bad[bad.length-1]^=1;fs.writeFileSync(corrupt,bad);
assert.throws(()=>C.pinnedMemoryReader({...options,shared:corrupt}),/identity/);
async function main(){
  // Retain existing independent grammar, reverted-state, all-global and custody
  // negatives. No source rewriting or injection into the fixture producer.
  const fixtures=path.join(root,'portable');
  const run=cp.spawnSync(process.execPath,['test/perf-compressed-endpoint-consumer.cjs','--native','--out='+fixtures],{stdio:'inherit',timeout:300000});
  assert.equal(run.status,0);assert.equal(run.signal,null);
  const request=JSON.parse(fs.readFileSync(path.join(fixtures,'fixture/request.json'))),inputs=C.loadRequest(request);
  const portable=C.observeNode(inputs),receipts=[];
  for(const [engine,key] of [['d8','WARP_D8'],['sm','WARP_SM']]){
    const dir=path.join(root,engine);fs.mkdirSync(dir);
    const q=await P.qualifyNative({request,engine,executable:process.env[key],scriptDirectory:dir,memoryReader:options,timeoutMs:120000});
    assert.deepEqual(q.observation.proof,portable.proof);assert.equal(q.cpu,null);assert.equal(q.fps,null);
    for(const endpoint of [0,1]){
      const expected=structuredClone(inputs.original);expected.endpoints[endpoint].memorySha256='0'.repeat(64);
      assert.throws(()=>C.validateObservation(q.observation,{...inputs,original:expected}),/endpoints/);
      for(const row of expected.endpoints[endpoint].rows)for(const g of row.globals){
        const changed=structuredClone(portable);changed.proof.endpoints[endpoint].rows[row.instance].globals.find(v=>v.index===g.index).words[0]^=1;
        assert.throws(()=>C.validateObservation(changed,inputs),/endpoints/);
      }
    }
    const changed=structuredClone(q.observation);changed.proof.crossings.sha256='0'.repeat(64);
    assert.throws(()=>C.validateObservation(changed,inputs),/crossing state/);
    const source=fs.readFileSync(path.join(dir,'compressed-endpoints-'+engine+'.js'),'utf8');
    assert(source.includes('fullMemoryHelper.create(memory'));assert(source.includes(C.portableSha.toString()));
    assert.equal(q.memoryReader.identity.consumerSha256,hash(fs.readFileSync(require.resolve('../tools/perf-compressed-endpoint-consumer.cjs'))));
    // Native read-only/padding controls use real memory and independent digests.
    const fixture=path.join(dir,'readonly.js');
    const expected=[];for(const n of [0,1,55,56,63,64,65,257])expected.push([n,hash(Buffer.from(Array.from({length:n},(_,i)=>(i*73+19)&255)))]);
    const helper=fs.readFileSync(require.resolve('../tools/full-memory-sha256.js'),'utf8');
    fs.writeFileSync(fixture,helper+'\n'+`var checks=0;function check(v){if(!v)throw Error('readonly control');checks++;}
      var codes=${JSON.stringify(Object.fromEntries(Object.entries(modules).map(([k,v])=>[k,Array.from(v.bytes)])))};
      for(var shared of [false,true]){var m=new WebAssembly.Memory({initial:2,maximum:3,shared:shared}),b=new Uint8Array(m.buffer);
        for(var i=0;i<b.length;i++)b[i]=(i*73+19)&255;
        var before=new Uint8Array(b),r=FullMemorySha256.create(m,{moduleBytes:new Uint8Array(codes[shared?'shared':'unshared']),quiescent:true});
        for(var pair of ${JSON.stringify(expected)})check(r.hex(0,pair[0])===pair[1]);
        check(r.fullHex()===${JSON.stringify(hash(Buffer.from(Array.from({length:131072},(_,i)=>(i*73+19)&255))))});
        for(var i=0;i<b.length;i++)check(b[i]===before[i]);
        var d=r.fullHex();b[b.length-1]^=1;check(r.fullHex()!==d);b[b.length-1]^=1;b[0]^=1;check(r.fullHex()!==d);b[0]^=1;check(r.fullHex()===d);
        var refused=false;try{r.hex(1,b.length);}catch(e){refused=true;}check(refused);
        if(shared){refused=false;try{FullMemorySha256.create(m,{moduleBytes:new Uint8Array(codes.shared)});}catch(e){refused=true;}check(refused);}
      }print('READONLY '+checks);`);
    const native=cp.spawnSync(process.env[key],[fixture],{encoding:'utf8',timeout:120000});
    fs.writeFileSync(path.join(dir,'readonly-result.json'),JSON.stringify({status:native.status,signal:native.signal,stdout:native.stdout,stderr:native.stderr}));
    assert.equal(native.status,0,native.stderr);assert.match(native.stdout,/READONLY/);receipts.push(q);
  }
  fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({bothNative:true,sourcePins:true,defaultPortable:true,readonlyPaddingControls:true,receipts,cpu:null,fps:null},null,2));
  console.log('PASS accelerated independent consumer BOTH native, unchanged full state, read-only and refusal controls');
}
main().catch(e=>{if(e.retained)fs.writeFileSync(path.join(root,'failure.json'),JSON.stringify(e.retained));console.error(e);process.exitCode=1;});

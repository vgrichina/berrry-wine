'use strict';
// Authored FULL512, two-instance fixture at the real loadRequest boundary.
// Registration authority comes from current maintained registration code.
// These synthetic publication records cannot mint the live original capability.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const A=require('../lib/snapshot/cli-schema.js'),F=require('../lib/snapshot/format.js'),W=require('../lib/snapshot/wasm-state.js');
const codec=require('../lib/snapshot/codec.js'),L=require('../tools/wasm-replay/log-format.js'),S=require('../tools/wasm-replay/wasm-sigs.js');
const D=require('../tools/perf-original-directdraw-adapter.cjs'),G=require('../tools/perf-original-gdi-adapter.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v)+'\n');
const pin=(root,n)=>({path:n,sha256:sha(fs.readFileSync(path.join(root,n)))});

function fixture(root) {
  fs.mkdirSync(root);
  const source=Buffer.from(require('../tools/watx').compile(`
    (import "host" "memory" (memory 8192 8192 shared))
    (global $tick (mut i32) (i32.const 0))
    (global $present (mut i32) (i32.const 0))
    (global (mut i64) (i64.const 9223372036854775807))
    (global (mut f32) (f32.const -0)) (global (mut f64) (f64.const 1.25))
    (func (export "get_tick_count") (result i32) (global.get $tick))
    (func (export "get_present_frame_ends") (result i32) (global.get $present))
    (func (export "run") (effects)
      (global.set $tick (i32.add (global.get $tick) (i32.const 5000)))
      (global.set $present (i32.add (global.get $present) (i32.const 1)))
      (i32.store8 (i32.const 536870911) (global.get $present)))
  `,new Map(),{mode:'production'}).wasmBinary);
  const wasm=W.prepareModuleBytes(source),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const rec=require('../tools/wasm-replay/record.js').create({file:path.join(root,'window.warp.gz'),wasmBytes:wasm,memory,
    maxPages:8192,from:2,to:4,sync:'all',scanThreads:0,compression:'gzip',outputBudget:8*1024*1024,segmentBytes:65536,guest:null});
  const sigs=S.parse(wasm),gl=sigs.globals.filter(g=>g.mutable),module=new WebAssembly.Module(wasm);
  const instances=[rec.instantiate(module,{host:{memory}}),rec.instantiate(module,{host:{memory}})];
  const saved=[],endpoints=[];
  for(let b=0;b<=4;b++){
    rec.mark(1,b);
    if(b===2||b===4){
      saved.push({memory:W.saveMemory(memory).data,globals:W.saveGlobals(instances.map(i=>i.exports),W.mutableGlobals(source))});
      endpoints.push({batch:b,memoryBytes:memory.buffer.byteLength,memorySha256:sha(new Uint8Array(memory.buffer)),
        rows:instances.map((inst,i)=>({instance:i,globals:gl.map(g=>({index:g.index,type:g.type,words:L.valueWords(g.type,inst.exports['__wrg'+g.index].value)}))}))});
    }
    if(b>=2&&b<4)instances.forEach(i=>i.exports.run());
  }
  rec.finish();assert.ok(!rec.report().error,rec.report().error);
  fs.writeFileSync(path.join(root,'base.wasm'),source);fs.writeFileSync(path.join(root,'module.wasm'),wasm);
  write(path.join(root,'input.json'),[]);
  const registry=A.currentRegistry(),parts=A.descriptors(registry),authority=A.identity();
  write(path.join(root,'host-schema.json'),{schemaVersion:1,parts,authority});
  write(path.join(root,'source.json'),[...authority.sources,{path:'host.js',sha256:sha(fs.readFileSync(path.resolve('host.js')))},
    {path:'lib/snapshot/session.js',sha256:sha(fs.readFileSync(path.resolve('lib/snapshot/session.js')))}]);
  for(const [i,b] of [2,4].entries()){
    const meta={format:1,batch:b,moduleSha:sha(source),gexport:1,schema:registry.schemaHash(),parts:registry.ids(),
      instances:[{kind:'main',tid:0},{kind:'coop',tid:7}],fingerprint:['AUTHORED CURRENT CLI SCHEMA ONLY']};
    const chunks=[{tag:'META',data:Buffer.from(JSON.stringify(meta))},{tag:'MEMM',data:saved[i].memory},
      {tag:'GLOB',data:Buffer.from(JSON.stringify(saved[i].globals))}];
    for(const p of parts){
      const state=p.id==='clock'?{tick:{batch:b-1,callsInBatch:0,lastTick:(b-1)*5000,pausedMs:0},
        epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}}
        :p.id==='renderer'?{_immutablePublicationSequence:i}:{};
      const enc=codec.encode(state);chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});
    }
    F.writeSnapshot(path.join(root,i?'end.wasnap':'start.wasnap'),chunks);
  }
  const parsed=C.audit(path.join(root,'window.warp.gz'),wasm,65536);
  const work={startBatch:2,endBatch:4,replayCalls:4,guestMilliseconds:10000,presentedFrames:1,guestClock:'virtual',presentSource:'presentation-events'};
  const identity={input:pin(root,'input.json'),sources:authority.sources.map(p=>({path:path.resolve(p.path),sha256:p.sha256})),
    sourceSha256:sha(source),wasmSha256:sha(wasm),startBatch:2,endBatch:4};
  const from={publications:0,presentations:0,rendererSequence:0,chain:'0'.repeat(64)};
  const event={source:D.SOURCE,publication:1,previous:from.chain,rendererSequence:1,width:1,height:1,
    pixelsSha256:sha(Buffer.from([0,0,0,255])),directDraw:[{hwnd:7,kind:'canonical-directdraw'}]};
  const chain=sha(JSON.stringify(event)),to={publications:1,presentations:1,rendererSequence:1,chain};
  const cursors=[from,to],snapshots=['start.wasnap','end.wasnap'].map(n=>path.join(root,n));
  const boundaries=[2,4].map((b,i)=>({batch:b,guestMilliseconds:(b-1)*5000,presentation:{guestMs:(b-1)*5000,logical:null,
    rows:{main:{frameEnds:b-2},'I1:T7':{frameEnds:b-2}},directDraw:cursors[i]}}));
  const directDraw={schemaVersion:1,mode:D.SOURCE,identity,toolSha256:Object.fromEntries(D.toolFiles.map(f=>[f,sha(fs.readFileSync(f))])),
    endpoints:[2,4].map((b,i)=>({batch:b,cursor:cursors[i],canonical:G.rendererState(snapshots[i]).canonical})),
    events:[{...event,chain}],report:D.audit([{...event,chain}],from,to)};
  write(path.join(root,'original.json'),{schemaVersion:1,kind:'original-full-state-observation',inputSha256:pin(root,'input.json').sha256,endpoints,
    crossings:{encoding:'compressed-full-crossings-sha256-v1',events:2*(parsed.counts.xcalls+parsed.counts.icalls),sha256:'1'.repeat(64)},
    inputCoverage:parsed.inputCoverage,producer:{input:identity.input,sources:identity.sources,hostSchema:{schemaVersion:1,parts,authority},directDraw}});
  fs.writeFileSync(path.join(root,'boundaries.log'),boundaries.map(b=>'[replay-boundary] '+JSON.stringify(b)).join('\n')+'\n');
  const replayTransport={compression:'gzip',manifest:pin(root,'window.warp.gz.transport.json'),maxSegmentBytes:65536,cpuScope:'transport-host-and-native-shell'};
  const recipe={schemaVersion:1,kind:'game-measurement',app:'fixture',commit:'a'.repeat(40),sourcePatch:null,batch:{requested:2,slide:0,actual:2},
    input:pin(root,'input.json'),snapshot:pin(root,'start.wasnap'),wasm:pin(root,'module.wasm'),replay:pin(root,'window.warp.gz'),replayTransport,work};
  const evidence={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,
    captureCommand:'AUTHORED SCHEMA TEST ONLY',reviewedBy:'AUTHORED TEST ONLY',app:recipe.app,commit:recipe.commit,sourcePatchSha256:null,work,replayTransport,
    replayWindow:Object.fromEntries(['counts','hash','firstMark','lastMark','runCalls'].map(k=>[k,parsed[k]])),
    logs:['base.wasm','end.wasnap','source.json','host-schema.json','original.json','boundaries.log'].map(n=>pin(root,n))};
  for(const k of ['input','snapshot','wasm','replay'])evidence[k+'Sha256']=recipe[k].sha256;
  write(path.join(root,'capture.json'),evidence);recipe.evidence=pin(root,'capture.json');write(path.join(root,'recipe.json'),recipe);
  const request={schemaVersion:1,kind:'compressed-directdraw-endpoint-request',recipeDirectory:root};
  for(const [k,n] of Object.entries({sourceBase:'base.wasm',endSnapshot:'end.wasnap',sourceManifest:'source.json',hostSchema:'host-schema.json',originalObservation:'original.json',boundaryLog:'boundaries.log'}))request[k]=pin(root,n);
  write(path.join(root,'request.json'),request);return request;
}

function repin(request) {
  const root=request.recipeDirectory,recipe=JSON.parse(fs.readFileSync(path.join(root,'recipe.json'))),evidence=JSON.parse(fs.readFileSync(path.join(root,'capture.json')));
  for(const k of ['input','snapshot','wasm','replay']){recipe[k]=pin(root,recipe[k].path);evidence[k+'Sha256']=recipe[k].sha256;}
  evidence.logs=evidence.logs.map(p=>pin(root,p.path));write(path.join(root,'capture.json'),evidence);
  recipe.evidence=pin(root,'capture.json');write(path.join(root,'recipe.json'),recipe);
  for(const k of Object.keys(request))if(request[k]?.path)request[k]=pin(root,request[k].path);
}

function main() {
  const out=process.argv.find(a=>a.startsWith('--out='))?.slice(6),root=out?path.resolve(out):fs.mkdtempSync(path.join(os.tmpdir(),'canonical-consumer-'));
  if(out)fs.mkdirSync(root);
  try{
    const request=fixture(path.join(root,'fixture')),dir=request.recipeDirectory;
    if(process.argv.includes('--create-only'))return;
    const good=C.loadRequest(request);
    assert.equal(good.original.endpoints[0].memoryBytes,536870912);assert.equal(good.original.endpoints[0].rows.length,2);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'host-schema.json'))).parts.length,21);
    console.log('PASS actual consumer: current registered 21 parts, FULL512, every instance/global, END audit');
    const originals=new Map(fs.readdirSync(dir).map(n=>[n,fs.readFileSync(path.join(dir,n))]));
    for(const [label,edit] of [
      ['omission',p=>p.filter(x=>x.id!=='shared-heap')],['unknown',p=>p.map(x=>x.id==='shared-heap'?{...x,id:'unknown-part'}:x)],
      ['duplicate',p=>[...p,p.find(x=>x.id==='shared-heap')]],['version',p=>p.map(x=>x.id==='shared-heap'?{...x,version:99}:x)],
      ['order',p=>p.reverse()],['schema',p=>p]
    ]){
      const host=JSON.parse(originals.get('host-schema.json'));host.parts=edit(host.parts);
      const hash=label==='schema'?'f'.repeat(64):codec.digest(host.parts.map(p=>[p.id,p.version]));
      write(path.join(dir,'host-schema.json'),host);
      const original=JSON.parse(originals.get('original.json'));original.producer.hostSchema=host;write(path.join(dir,'original.json'),original);
      for(const file of ['start.wasnap','end.wasnap']){
        let chunks=F.readSnapshot(path.join(dir,file)),meta=JSON.parse(chunks.find(c=>c.tag==='META').data);
        meta.parts=host.parts.map(p=>p.id);meta.schema=hash;
        const hosts=host.parts.map(p=>{const old=chunks.find(c=>c.tag==='HOST'&&c.id===(p.id==='unknown-part'?'shared-heap':p.id));
          return {...old,id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),old.data.subarray(old.data.indexOf(0)+1)])};});
        chunks=chunks.filter(c=>c.tag!=='HOST').map(c=>c.tag==='META'?{...c,data:Buffer.from(JSON.stringify(meta))}:c);
        F.writeSnapshot(path.join(dir,file),[...chunks,...hosts]);
      }
      repin(request);
      assert.throws(()=>C.loadRequest(request),/canonical|unique versioned|host-part set/,'self-consistent '+label);
      console.log('PASS fully self-consistent consumer negative: '+label);
      for(const [name,bytes] of originals)fs.writeFileSync(path.join(dir,name),bytes);repin(request);
    }
    for(const [label,change] of [
      ['no authority',h=>delete h.authority],['runtime',h=>h.authority.node.sha256='0'.repeat(64)],
      ['registration source',h=>h.authority.sources[0].sha256='0'.repeat(64)]
    ]){
      const h=JSON.parse(originals.get('host-schema.json'));change(h);write(path.join(dir,'host-schema.json'),h);repin(request);
      assert.throws(()=>C.loadRequest(request),/source\/runtime provenance/);console.log('PASS consumer provenance negative: '+label);
      for(const [name,bytes] of originals)fs.writeFileSync(path.join(dir,name),bytes);repin(request);
    }
    assert.throws(()=>require('../tools/perf-compressed-measurement.cjs').prepare(request,good.original),/live original/);
    console.log('PASS serialized fixture cannot mint authenticated original/measurement authority');
  }finally{if(!out)fs.rmSync(root,{recursive:true,force:true});}
}
if(require.main===module)main();
module.exports={fixture,repin};

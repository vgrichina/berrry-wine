'use strict';
// Reproducible load admission, not original-game authority. The only original
// capability remains perf-original-observer's same-process WeakMap object.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const F=require('../lib/snapshot/format.js'),W=require('../lib/snapshot/wasm-state.js');
const codec=require('../lib/snapshot/codec.js'),L=require('./wasm-replay/log-format.js');
const Q=require('./perf-crossbuild-qualify.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('earned snapshot: '+m);};
const pin=file=>({path:path.resolve(file),sha256:sha(fs.readFileSync(file))});
function verified(p){check(p&&path.isAbsolute(p.path)&&/^[a-f0-9]{64}$/.test(p.sha256),'absolute SHA256 pin required');check(pin(p.path).sha256===p.sha256,'pin drift '+p.path);return p.path;}
// A closed maintained host recipe, including lazy libraries and consumer code.
// This list is exported so a capture can retain its pins before source changes.
function runtimeFiles(){
  const root=path.resolve(__dirname,'..'),files=[__filename,path.join(root,'host.js'),path.join(root,'test/run.js')];
  function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(/\.(js|cjs|json)$/.test(e.name))files.push(f);}}
  walk(path.join(root,'lib'));walk(path.join(__dirname,'wasm-replay'));
  walk(path.join(root,'node_modules','pngjs'));
  for(const n of ['package.json','package-lock.json'])files.push(path.join(root,n));
  // run.js and host.js also load maintained helpers outside lib/. Follow all
  // literal relative dependencies, including lazy ones, without executing them.
  // Pin the dynamic Win16 table too; the base module alone does not cover it.
  files.push(path.join(root,'src','win16-ordinals.generated.json'));
  const closure=new Set(files),queue=[...closure];
  while(queue.length){
    const file=queue.pop();if(!/\.(?:js|cjs)$/.test(file))continue;
    for(const m of fs.readFileSync(file,'utf8').matchAll(/\brequire\(\s*['"](\.[^'"]+)['"]\s*\)/g)){
      let dependency;try{dependency=require.resolve(path.resolve(path.dirname(file),m[1]));}catch{continue;}
      if(dependency.startsWith(root+path.sep)&&!closure.has(dependency)){
        closure.add(dependency);queue.push(dependency);
      }
    }
  }
  return [...closure].sort();
}
function runtimeManifest(){
  return {node:{...pin(process.execPath),version:process.version,execArgv:process.execArgv,nodeOptions:process.env.NODE_OPTIONS||null},
    regionMap:process.env.WINE_REGION_MAP?pin(process.env.WINE_REGION_MAP):null,files:runtimeFiles().map(pin)};
}
// File admission checks internal consistency. Only the restoring process's
// actual registry can establish the current canonical IDs and versions; prove
// checks it before any state callbacks or guest STEP can run.
function validateHostSchema(hosts,recipeSchema,meta,registry){
  const schema=hosts.map(p=>({id:p.id,version:p.version}));
  check(schema.length>0&&schema.every(p=>typeof p.id==='string'&&p.id.length&&Number.isInteger(p.version))&&
    new Set(schema.map(p=>p.id)).size===schema.length,'unique versioned host parts required');
  check(equal(meta.parts,schema.map(p=>p.id))&&equal(recipeSchema,schema)&&
    codec.digest(schema.map(p=>[p.id,p.version]))===meta.schema,'host recipe/schema drift');
  if(registry){
    const canonical=registry.ids().map(id=>({id,version:registry.get(id).version}));
    check(equal(schema,canonical)&&meta.schema===registry.schemaHash(),'current canonical host schema drift');
  }
}
function open({recipePin,source,args,startBatch}){
  const recipe=JSON.parse(fs.readFileSync(verified(recipePin)));
  check(recipe.schemaVersion===1&&recipe.kind==='earned-snapshot-load-recipe','recipe version');
  const snapshotFile=verified(recipe.snapshot),moduleFile=verified(recipe.module);
  verified(recipe.executable);
  check(Buffer.from(source).equals(fs.readFileSync(moduleFile)),'exact module bytes');
  const manifest=JSON.parse(fs.readFileSync(verified(recipe.runtime)));
  function identities(){
    verified(recipePin);verified(recipe.snapshot);verified(recipe.module);verified(recipe.runtime);verified(recipe.executable);
    check(manifest.node?.version===process.version&&verified(manifest.node)===process.execPath,'exact Node runtime');
    check(equal(manifest.node.execArgv,process.execArgv)&&manifest.node.nodeOptions===(process.env.NODE_OPTIONS||null),'Node runtime options drift');
    check(equal(manifest.regionMap,process.env.WINE_REGION_MAP?pin(process.env.WINE_REGION_MAP):null),'region-map recipe drift');
    check(Array.isArray(manifest.files)&&equal(manifest.files.map(p=>p.path),runtimeFiles()),'complete maintained runtime source set');
    manifest.files.forEach(verified);
  }
  identities();
  const saved=Q.snapshot(snapshotFile,source,true),chunks=F.readSnapshot(snapshotFile);
  check(saved.meta.batch===startBatch,'load must begin at absolute startBatch');
  check(equal(saved.meta.fingerprint,require('../lib/snapshot/session.js').runFingerprint(args)),'execution fingerprint drift');
  const hosts=chunks.filter(c=>c.tag==='HOST').map(c=>{
    const z=c.data.indexOf(0);check(z>0,'host header');
    return {id:c.id,version:JSON.parse(c.data.subarray(0,z)).v,...F.decodeHost(c.data.subarray(z+1))};
  });
  validateHostSchema(hosts,recipe.hostSchema,saved.meta);
  check(chunks.filter(c=>c.tag==='DIGS').length===1,'one saved host digest set');
  const digs=JSON.parse(chunks.find(c=>c.tag==='DIGS').data);
  check(equal(Object.keys(digs).sort(),hosts.map(p=>p.id).sort()),'complete host digest set');
  const data=chunks.find(c=>c.tag==='MEMM').data;
  check(data.readUInt32LE(0)*4096===536870912,'full512 snapshot required');
  let proved=false,bootSource=false;
  function admitExecutable(exe,bytes){
    check(path.resolve(exe)===recipe.executable.path&&sha(bytes)===recipe.executable.sha256,'loaded executable differs from earned recipe');
    bootSource=true;
  }
  function prove({snap,batch,memory}){
    check(bootSource,'actual loaded executable must be admitted');
    check(!proved&&batch===saved.meta.batch&&equal(snap.loadedMeta(),saved.meta),'actual loaded metadata');
    identities();
    check(snap.registry&&typeof snap.registry.ids==='function'&&typeof snap.registry.get==='function'&&
      typeof snap.registry.schemaHash==='function','live canonical host registry required');
    validateHostSchema(hosts,recipe.hostSchema,saved.meta,snap.registry);
    check(memory.buffer.byteLength===536870912,'full512 actual memory');
    // Collect host callbacks first. Even an unintended save/digest side effect
    // must be visible to the memory/global comparisons below, before resume.
    const actual=snap.registry.save({batch}),actualDigests=snap.registry.digests({batch});
    // Compare every byte, including every absent/zero page, without allocating
    // another full memory. A digest or a nonzero-page-only scan is insufficient.
    const bytes=Buffer.from(memory.buffer),n=data.readUInt32LE(0),bitmap=data.subarray(8,8+Math.ceil(n/8)),zero=Buffer.alloc(4096);
    let at=8+bitmap.length,nonzero=0;
    for(let i=0;i<n;i++){
      const set=bitmap[i>>3]&(1<<(i&7)),want=set?data.subarray(at,at+4096):zero;
      check(bytes.subarray(i*4096,(i+1)*4096).equals(want),'preSTEP memory page '+i);
      if(set){at+=4096;nonzero++;}
    }
    check(at===data.length&&nonzero===data.readUInt32LE(4),'complete memory encoding');
    check(equal(snap.natives.map(({kind,tid})=>({kind,tid})),saved.meta.instances),'every saved instance identity');
    const gl=W.mutableGlobals(source);
    check(saved.globals.length===snap.natives.length,'every saved instance globals');
    for(const [i,row] of snap.natives.entries()){
      check(saved.globals[i].length===gl.length,'every saved mutable global');
      for(const [j,g] of gl.entries()){
        const v=saved.globals[i][j],want=g.type===0x7e?BigInt(v):v==='-0'?-0:v==='NaN'?NaN:v;
        check(equal(L.valueWords(g.type,row.exports['__wrg'+g.index].value),L.valueWords(g.type,want)),'preSTEP global '+i+':'+g.index);
      }
      check(row.exports[W.RUN_DEPTH]?.value===0,'preSTEP run depth');
    }
    check(equal(actual.map(p=>({id:p.id,version:p.version})),recipe.hostSchema),'actual canonical host schema');
    const hostDigests={};
    let sharedHeapIdentityMapping=[];
    for(const p of actual){
      const expected=hosts.find(h=>h.id===p.id);
      if(p.id==='shared-heap'){
        // Use VERIFY's complete, bidirectionally importer-validated policy.
        // Physical authority identities must be fresh; every other envelope
        // field and backing byte remains significant. DIGS is checked below.
        const compared=require('../lib/snapshot/shared-heap-part').compareSnapshotStates(
          codec.decode(expected.json,expected.blobs),codec.decode(p.json,p.blobs));
        check(compared.equal,'preSTEP canonical host part '+p.id);
        sharedHeapIdentityMapping=compared.mapping;
      }else{
        check(equal(p.json,expected.json)&&p.blobs.length===expected.blobs.length&&p.blobs.every((b,i)=>Buffer.from(b).equals(expected.blobs[i])),'preSTEP canonical host part '+p.id);
      }
      hostDigests[p.id]=codec.digestEncoded(p);
    }
    check(equal(actualDigests,digs),'preSTEP all host digests');
    proved=true;
    return {schemaVersion:1,kind:'earned-snapshot-pre-step-proof',recipe:recipePin,snapshot:recipe.snapshot,executable:recipe.executable,
      batch,guestMilliseconds:saved.hostClock.publishedMilliseconds,memoryBytes:bytes.length,memorySha256:saved.memorySha256,
      zeroPagesIncluded:true,instances:saved.meta.instances,globalsPerInstance:gl.length,hostSchema:recipe.hostSchema,hostDigests,sharedHeapIdentityMapping};
  }
  return {prove,admitExecutable,clock:{mode:saved.hostClock.mode||'batch',
    ...(saved.hostClock.mode==='service'?{blocksPerSecond:saved.hostClock.blocksPerSecond}:{})},get proved(){return proved;}};
}
module.exports={open,runtimeFiles,runtimeManifest,pin,validateHostSchema};

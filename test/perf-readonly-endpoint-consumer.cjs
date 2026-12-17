'use strict';
// Generated independent-consumer controls; no retained-run dependencies.
// --emit=NEW_DIR --prepare-only emits the exact native script without running.
// --large is ONLY for a supervised two-slot bounded correctness scope.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),vm=require('node:vm');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const R=require('../tools/perf-readonly-endpoint.cjs');
const E=require('../tools/wasm-export-memory-effects.cjs');
const S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(pages,shared,start=false) {
  const u=n=>{const b=[];do{b.push((n&127)|((n>>>=7)?128:0));}while(n);return b;};
  const si=n=>{const b=[];n=BigInt(n);for(;;){const x=Number(n&127n);n>>=7n;const more=!((n===0n&&!(x&64))||(n===-1n&&(x&64)));b.push(x|(more?128:0));if(!more)return b;}};
  const str=s=>{const b=Buffer.from(s);return [...u(b.length),...b];};
  const vec=rows=>[...u(rows.length),...rows.flat()];
  const sec=(id,p)=>[id,...u(p.length),...p];
  const addr=pages*65536-1,ic=n=>[0x41,...si(n)];
  const types=[[0x60,0,0],[0x60,0,1,0x7f],[0x60,1,0x7f,0]];
  const imports=[[...str('host'),...str('memory'),2,shared?3:1,...u(pages),...u(pages+1)],
    [...str('host'),...str('poke'),0,0]];
  const funcs=[
    ['read',1,[...ic(addr),0x2d,0,0]],
    ['sleep',1,[0x23,...u(785),...ic(0),0x24,...u(785)]],
    ['setg',2,[0x20,0,0x24,0]],
    ['store',2,[...ic(addr),0x20,0,0x3a,0,0]],
    ['imported',0,[0x10,0]],
    ['trap',0,[...ic(33),0x24,0,0]],
    ['grow',0,[...ic(1),0x40,0,0x1a]],
    ['arg',2,[0x20,0,0x1a]],
    ['storetrap',0,[...ic(addr),...ic(44),0x3a,0,0,0]],
    ['transitive',1,[0x10,1]],
    ['startwrite',0,[...ic(0),...ic(13),0x3a,0,0]],
  ];
  if(shared)funcs.push(['atomic',0,[[0x10,2],[0x11,3],[0x12,0],[0x13,1],[0x14,0],[0x15,1],[0x16,2]]
    .flatMap(([opcode,align])=>[...ic(4),0xfe,opcode,align,0xfc,1,0x1a])]);
  funcs.push(['setall',0,[0x42,...si(123456789012345n),0x24,1,
    0x43,0,0,0xc0,0x3f,0x24,2,0x44,0,0,0,0,0,0,0x02,0x40,0x24,3]]);
  const globals=Array.from({length:786},(_,i)=>[0x7f,1,...ic(i===785?77:i),0x0b]);
  globals[1]=[0x7e,1,0x42,...si(-1),0x0b];
  globals[2]=[0x7d,1,0x43,0,0,0,0x80,0x0b];
  globals[3]=[0x7c,1,0x44,0,0,0,0,0,0,0x31,0x40,0x0b];
  const exports=[...funcs.map(([n],i)=>[...str(n),0,...u(i+1)]),
    ...globals.map((_,i)=>[...str('__wrg'+i),3,...u(i)])];
  const bodies=funcs.map(([, ,ops])=>{const b=[0,...ops,0x0b];return [...u(b.length),...b];});
  return new Uint8Array([0,97,115,109,1,0,0,0,...sec(1,vec(types)),...sec(2,vec(imports)),
    ...sec(3,vec(funcs.map(f=>u(f[1])))),...sec(6,vec(globals)),...sec(7,vec(exports)),
    ...(start?sec(8,u(11)):[]),...sec(10,vec(bodies))]);
}

// The exact function below runs in Node AND both actual native engines.
// Full-memory hashes use the pinned scalar helper; the ASCII chain uses the
// portable SHA. The two runs compare every crossing state, endpoint, instance
// and ALL 786 globals, including the changing sleep global at index 785.
function controls(C, S, L, library, Helper, codes, fixtures, expected, hash, large) {
  let checks=0;
  function check(v,m){if(!v)throw Error('readonly consumer: '+m);checks++;}
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const output=[];
  function run(bytes,optional,big,shared) {
    const states=[];let hashes=0,hashedBytes=0;
    function chainHash(b){
      const s=Array.from(b,x=>String.fromCharCode(x)).join('');
      if(s.startsWith('['))states.push(JSON.parse(s));
      return hash(b);
    }
    const policy=optional?library.create(WebAssembly):null;
    const o=C.observer(WebAssembly,S.parse(bytes),chainHash,L.valueWords,[0,1,2],memory=>{
      const reader=Helper.create(memory,{quiescent:true,moduleBytes:new Uint8Array(codes[shared?'shared':'unshared'])});
      return {fullHex(){hashes++;hashedBytes+=memory.buffer.byteLength;return reader.fullHex();}};
    },policy);
    const WA=o.webAssembly,m=new WA.Memory({initial:big?8192:1,maximum:big?8193:2,shared});
    const compiled=new WA.Module(new Uint8Array(bytes));
    let b=new Uint8Array(m.buffer), second;
    const host={memory:m,poke(){b[b.length-1]=91;second.store(92);}};
    const first=new WA.Instance(compiled,{host}).exports;
    second=new WA.Instance(compiled,{host}).exports;
    o.mark(1,0);
    const call=(name,...args)=>{try{return first[name](...args);}catch(e){check(e instanceof WebAssembly.RuntimeError,'actual trap '+name);}};
    call('read');call('sleep');call('setg',71);call('transitive');
    if(big){
      b[b.length-1]=18;check(call('read')===18,'512MiB host write');
      b[b.length-1]=19;call('store',23);check(call('read')===23,'512MiB guest store');
      if(shared)call('atomic');
      call('trap');
    }else{
      call('setall');
      b[b.length-1]=18; // host writes BEFORE a fresh observed call
      check(call('read')===18,'host before read');
      b[b.length-1]=19; // host writes AFTER the previous call
      check(call('read')===19,'host after read');
      second.store(22);check(call('read')===22,'other instance writer');
      call('store',23);call('imported');check(call('read')===92,'reentrant import writer');
      call('arg',{valueOf(){b[b.length-1]=24;return 0;}});
      check(call('read')===24,'host argument coercion writer');
      call('trap');call('storetrap');check(call('read')===44,'unproved trap store');
      if(shared)call('atomic');
      o.mark(1,1);
      // Instantiation/start can mutate the SAME memory. No previous digest
      // survives it, even when the new instance's function itself is proved.
      const startModule=new WA.Module(new Uint8Array(fixtures[shared?'startShared':'start']));
      const third=new WA.Instance(startModule,{host}).exports;
      check(b[0]===13,'start write observed');third.read();
      // Externally compiled module has no registered identity: refuse reuse.
      const unknown=new WebAssembly.Module(new Uint8Array(bytes));
      const fourth=new WA.Instance(unknown,{host}).exports;fourth.read();
      // Growth through host JS invalidates buffer/length. The next before is
      // fresh, and a guest memory.grow is always refused.
      m.grow(0);first.read();call('grow');b=new Uint8Array(m.buffer);
      check(b.length===131072,'actual growth');first.read();
    }
    o.mark(1,2);
    const proof=o.finish();
    check(proof.endpoints[0].memorySha256===expected[big?'largeInitial':'smallInitial'],'independent Node crypto INITIAL full memory');
    check(proof.endpoints.at(-1).memorySha256===expected[big?'largeFinal':'smallFinal'],'independent Node crypto FINAL full memory');
    check(proof.endpoints.every(e=>e.memoryBytes===(big?536870912:e.batch===2?131072:65536)),'full actual memory sizes');
    check(states.length===proof.crossings.events,'every crossing state retained');
    check(states.every(s=>s[6].rows.every(row=>row.globals.length===786)),'all globals fresh');
    // The global785 reset remains visible in the crossing states for instance0.
    const sleep=states.filter(s=>s[2]==='sleep');
    check(sleep.length===2&&sleep[0][6].rows[0].globals[785].words[0]===77&&sleep[1][6].rows[0].globals[785].words[0]===0,'global785 reset observed');
    // Independent full-byte check, including the last byte of a real 512MiB
    // allocation; this is never described as an original-game proof.
    if(big){let unexpected=0;for(let i=0;i<b.length;i++)unexpected|=b[i]^(i===b.length-1?23:0);check(unexpected===0,'ALL 512MiB bytes equal reference');}
    return {proof,states,hashes,hashedBytes};
  }
  for(const shared of [false,true]){
    const key=large?(shared?'largeShared':'large'):(shared?'shared':'small');
    const bytes=new Uint8Array(fixtures[key]);
    const report=library.effects.analyze(bytes),sha=hash(bytes);
    check(Object.isFrozen(report)&&Object.isFrozen(report.exports),'live frozen authority');
    check(!!library.effects.readonlyExportProof(report,'sleep',sha),'live proof');
    for(const bad of [JSON.parse(JSON.stringify(report)),Object.freeze({...report})]){
      let refused=false;try{library.effects.readonlyExportProof(bad,'read',sha);}catch(e){refused=true;}check(refused,'forged/JSON report refused');
    }
    let refused=false;try{library.effects.readonlyExportProof(report,'read','0'.repeat(64));}catch(e){refused=true;}check(refused,'wrong exact module SHA refused');
    if(shared)check(!!library.effects.readonlyExportProof(report,'atomic',sha),'all seven actual atomic loads proved');
    for(const name of ['store','imported','grow','storetrap'])
      check(!library.effects.readonlyExportProof(report,name,sha),'unproved '+name);
    const policy=library.create(WebAssembly,library.effects),copy=new Uint8Array(bytes),module=policy.compile(copy);
    copy[0]^=1;check(policy.eligible(module,'read',[]),'mutable caller bytes copied');
    check(!policy.eligible(new WebAssembly.Module(bytes),'read',[]),'foreign module identity');
    check(!policy.eligible(module,'arg',[{}]),'coercion excluded');
    const reference=run(bytes,false,large,shared),candidate=run(bytes,true,large,shared);
    check(same(reference.proof,candidate.proof),'ENTIRE proof/endpoint/chain equality');
    check(same(reference.states,candidate.states),'EVERY crossing/full-memory/all-global state equality');
    const avoided=reference.hashes-candidate.hashes;
    check(avoided===((large?6:14)+(shared?1:0)),'actual avoided hashes '+avoided);
    check(candidate.hashes===candidate.proof.crossings.events+(large?2:3)-avoided,'remaining observations counted');
    output.push({shared,memoryBytes:large?536870912:65536,finalMemoryBytes:large?536870912:131072,globalsPerInstance:786,
      crossings:candidate.proof.crossings.events,endpoints:large?2:3,referenceHashes:reference.hashes,actualHashes:candidate.hashes,
      avoidedHashes:avoided,referenceHashedBytes:reference.hashedBytes,actualHashedBytes:candidate.hashedBytes,
      proof:candidate.proof});
  }
  return {passed:true,checks,large,controls:output,cpu:null,fps:null};
}
async function main(){
  const fixtures=Object.fromEntries([['small',1,false,false],['shared',1,true,false],['start',1,false,true],['startShared',1,true,true],['large',8192,false,false],['largeShared',8192,true,false]].map(([k,p,s,t])=>[k,Array.from(fixture(p,s,t))]));
  for(const b of Object.values(fixtures))assert(WebAssembly.validate(new Uint8Array(b)));
  // The actual Node policy only accepts live reports from the published analyzer.
  const policy=R.create(WebAssembly),module=policy.compile(new Uint8Array(fixtures.small));
  assert(policy.eligible(module,'read',[]));assert(!policy.eligible(module,'store',[1]));
  const modules=require('../tools/full-memory-sha256-build.cjs').build().modules;
  const codes=Object.fromEntries(Object.entries(modules).map(([k,v])=>[k,Array.from(v.bytes)]));
  const zero=Buffer.alloc(1048576),tail=Buffer.alloc(1048576);tail[tail.length-1]=23;
  const stream=last=>{const h=crypto.createHash('sha256');for(let i=0;i<512;i++)h.update(i===511&&last?tail:zero);return h.digest('hex');};
  const small=Buffer.alloc(131072);small[0]=13;small[65535]=44;
  const expected={largeInitial:stream(false),largeFinal:stream(true),smallInitial:sha(Buffer.alloc(65536)),smallFinal:sha(small)};
  const helperSource=fs.readFileSync(require.resolve('../tools/full-memory-sha256.js'),'utf8');
  const libs=['wasm-sigs.js','log-format.js'].map(n=>fs.readFileSync(path.join(__dirname,'../tools/wasm-replay',n),'utf8').replace(/^if \(typeof module.*$/m,'')).join('\n');
  const source=libs+'\n'+helperSource+'\nvar C={observer:('+C.observer.toString()+')};\nvar hash=('+C.portableSha.toString()+');\nvar library='+R.nativeLibrarySource(C.portableSha.toString())+';\n'+
    'print("READONLY-CONTROLS "+JSON.stringify(('+controls.toString()+')(C,WasmSigs,WarpLog,library,FullMemorySha256,'+JSON.stringify(codes)+','+JSON.stringify(fixtures)+','+JSON.stringify(expected)+',hash,'+process.argv.includes('--large')+')));\n';
  const emit=process.argv.find(a=>a.startsWith('--emit='))?.slice(7);
  if(emit){fs.mkdirSync(emit);fs.writeFileSync(path.join(emit,'native-controls.js'),source);for(const [k,b] of Object.entries(fixtures))fs.writeFileSync(path.join(emit,k+'.wasm'),new Uint8Array(b));
    fs.writeFileSync(path.join(emit,'source-identities.json'),JSON.stringify(Object.fromEntries([__filename,require.resolve('../tools/perf-readonly-endpoint.cjs'),require.resolve('../tools/perf-compressed-endpoint-consumer.cjs'),require.resolve('../tools/wasm-export-memory-effects.cjs'),require.resolve('../tools/wasm-abi-diff.js'),require.resolve('../tools/full-memory-sha256.js'),require.resolve('../tools/wasm-replay/wasm-sigs.js'),require.resolve('../tools/wasm-replay/log-format.js')].map(f=>[f,sha(fs.readFileSync(f))])),null,2));}
  if(!process.argv.includes('--prepare-only')){
    let result;vm.runInNewContext(source,{WebAssembly,Uint8Array,ArrayBuffer,SharedArrayBuffer,DataView,print:s=>{result=JSON.parse(s.slice('READONLY-CONTROLS '.length));}},{timeout:300000});
    assert(result?.passed);if(emit)fs.writeFileSync(path.join(emit,'serialized-node-checks.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify({passed:result.passed,checks:result.checks,large:result.large,controls:result.controls.map(({proof,...rest})=>rest)}));
  }else console.log('PREPARED generated readonly-consumer controls');
  if(process.argv.includes('--native-replay')){
    assert(emit,'--native-replay needs --emit=NEW_DIRECTORY');
    const cp=require('node:child_process'),P=require('../tools/perf-compressed-projection.cjs');
    const directory=path.join(emit,'portable');
    const fixture=cp.spawnSync(process.execPath,['test/perf-compressed-endpoint-consumer.cjs','--out='+directory],{stdio:'inherit',timeout:120000});
    assert.equal(fixture.status,0);assert.equal(fixture.signal,null);
    const request=JSON.parse(fs.readFileSync(path.join(directory,'fixture/request.json')));
    const inputs=C.loadRequest(request),reference=C.observeNode(inputs);
    const options={kind:'full-memory-sha256-readonly-export-v1'};
    for(const kind of ['shared','unshared']){options[kind]=path.resolve(emit,kind+'.sha.wasm');fs.writeFileSync(options[kind],modules[kind].bytes);}
    const results=[];
    for(const [engine,key] of [['d8','WARP_D8'],['sm','WARP_SM']]){
      const dir=path.join(emit,engine);fs.mkdirSync(dir);
      const q=await P.qualifyNative({request,engine,executable:process.env[key],scriptDirectory:dir,memoryReader:options,timeoutMs:120000});
      assert.deepEqual(q.observation.proof,reference.proof);
      assert(q.observation.memoryReuse.avoidedFullHashes>0);
      assert.equal(q.memoryReader.identity.kind,options.kind);
      for(const endpoint of [0,1]){
        const bad=structuredClone(q.observation);bad.proof.endpoints[endpoint].memorySha256='0'.repeat(64);
        assert.throws(()=>C.validateObservation(bad,inputs),/endpoints/);
        for(const row of reference.proof.endpoints[endpoint].rows)for(const global of row.globals){
          const bad=structuredClone(q.observation);bad.proof.endpoints[endpoint].rows[row.instance].globals.find(g=>g.index===global.index).words[0]^=1;
          assert.throws(()=>C.validateObservation(bad,inputs),/endpoints/);
        }
      }
      results.push(q);
    }
    fs.writeFileSync(path.join(emit,'native-replay-checks.json'),JSON.stringify({results,cpu:null,fps:null},null,2));
    console.log('PASS optional nativeSource compressed replay BOTH engines; portable proof unchanged');
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

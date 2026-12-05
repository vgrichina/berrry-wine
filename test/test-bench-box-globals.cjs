'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const b=require('../tools/bench-box.js'),L=require('../tools/wasm-replay/log-format.js'),S=require('../tools/wasm-replay/wasm-sigs.js');
const u=n=>{const out=[];do{const x=n&127;n>>>=7;out.push(x|(n?128:0));}while(n);return out;};
const str=s=>[...u(s.length),...Buffer.from(s)];const section=(id,x)=>[id,...u(x.length),...x];
// Actual authored wasm: two mutable globals (i32 and i64), with named exports.
const wasm=Buffer.from([0,97,115,109,1,0,0,0,...section(6,[2,127,1,65,3,11,126,1,66,4,11]),...section(7,[2,...str('__wrg0'),3,0,...str('__wrg1'),3,1])]);
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('all-global proof binds both raw schemas, identity, every instance and endpoint',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-global-proof-'));
 try {
  const module=path.join(dir,'module.wasm'),raw=path.join(dir,'window.warp.globals.jsonl'),evidence=path.join(dir,'capture.json');fs.writeFileSync(module,wasm);
  const values=(x,y)=>[{name:'__wrg0',words:[x]},{name:'__wrg1',words:[y,0]}];
  const boundaries=[{batch:10,rows:[{instance:0,globals:values(3,4)},{instance:1,globals:values(5,6)}]},{batch:20,rows:[{instance:0,globals:values(7,8)},{instance:1,globals:values(9,10)}]}];
  const saveRaw=rows=>{fs.writeFileSync(raw,rows.map(x=>JSON.stringify(x)).join('\n')+'\n');fs.writeFileSync(evidence,JSON.stringify({logs:[{path:'window.warp.globals.jsonl',sha256:hash(raw)}],replayWindow:{counts:{insts:2}}}));};
  const loaded={directory:dir,recipe:{work:{startBatch:10,endBatch:20}},artifacts:{wasm:module,evidence}};
  saveRaw(boundaries);const proof=b.globalProof(loaded);a.equal(proof.globalsPerInstance,2);
  a.throws(()=>b.globalProof(loaded,{memory:true}),/FULL memory endpoint/);
  const full=boundaries.map((row,i)=>({...row,memoryBytes:65536,memoryHash:[i+1,i+2]}));saveRaw(full);
  a.deepEqual(b.globalProof(loaded,{memory:true}),full.map(row=>({batch:row.batch,bytes:row.memoryBytes,hash:row.memoryHash})));
  full[1].memoryHash=[-1,2];saveRaw(full);a.throws(()=>b.globalProof(loaded,{memory:true}),/FULL memory endpoint/);
  const objects=boundaries.map(x=>({batch:x.batch,instances:x.rows.map(row=>({instance:row.instance,globals:{__wrg0:row.globals[0].words[0],__wrg1:{bigint:String(row.globals[1].words[0])}}}))}));
  saveRaw(objects);a.deepEqual(b.globalProof(loaded).boundaries,proof.boundaries);
  fs.appendFileSync(raw,' ');a.throws(()=>b.globalProof(loaded),/identity/);
  for(const mutate of [x=>x.pop(),x=>x[1].batch++,x=>x[1].rows.pop(),x=>x[0].rows[1].instance=0,x=>x[1].rows[1].globals.pop(),x=>x[1].rows[0].globals[0].name='foreign']){const rows=structuredClone(boundaries);mutate(rows);saveRaw(rows);a.throws(()=>b.globalProof(loaded));}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('all-global proof uses strict producer projection for original window receipts',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-global-producer-'));
 try {
  const save=(name,value)=>{const file=path.join(dir,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value));return {path:name,sha256:hash(file)};};
  const module=path.join(dir,'module.wasm'),raw=path.join(dir,'window.warp.globals.jsonl');fs.writeFileSync(module,wasm);
  const boundaries=[10,20].map(batch=>({batch,rows:[0,1].map(instance=>({instance,globals:[{name:'__wrg0',words:[3]},{name:'__wrg1',words:[4,0]}]}))}));
  fs.writeFileSync(raw,boundaries.map(x=>JSON.stringify(x)).join('\n')+'\n');
  const segment=save('window.warp',{authored:true}),counts={xcalls:10,icalls:0,mem:0,memBytes:0,insts:2};
  const expected={firstMark:10,lastMark:20,runCalls:10,hash:[12,34],counts};
  const correctness={...expected,ok:true,hashMode:'full',hash:{recorded:expected.hash,replayed:expected.hash,ok:true},marks:11,settings:[],looseMismatches:{},flushed:false};
  const audit={...expected,complete:true,error:null,openStack:[],tail:[{tag:10}],exports:{run:10},snapshot:{instances:2},marks:11,segments:[{...segment,bytes:fs.statSync(path.join(dir,segment.path)).size}]};
  const instances=[0,1].map(instance=>({instance,kind:instance?'coop':'main',tid:instance,frameEnds:0}));
  const clock={boundaries:[{batch:10,guestMilliseconds:0},{batch:20,guestMilliseconds:10000}],actualGuestMilliseconds:10000,presentedFrames:3,allFiveSnapshotInstances:{start:instances,end:instances.map((s,i)=>({...s,frameEnds:i?0:3}))}};
  const evidence={expectedFullMemoryHash:expected.hash,expectedCounts:counts,segments:[segment],logs:[save('logs/audit.json',audit),save('logs/correctness.json',correctness),save('logs/boundaries.json',clock),{path:'window.warp.globals.jsonl',sha256:hash(raw)}]};
  const loaded={directory:dir,recipe:{replay:segment,work:{startBatch:10,endBatch:20,replayCalls:10,guestMilliseconds:10000,presentedFrames:3}},artifacts:{wasm:module,evidence:path.join(dir,'capture.json')}};
  save('capture.json',evidence);
  const proof=b.globalProof(loaded);a.equal(proof.globalsPerInstance,2);a.equal(proof.boundaries.length,2);a.equal(proof.boundaries[0].instances.length,2);
  // Counts cannot be accepted independently of the complete pinned producer.
  evidence.expectedCounts={...counts,insts:3};save('capture.json',evidence);a.throws(()=>b.globalProof(loaded),/count/);
  evidence.expectedCounts=counts;evidence.logs=evidence.logs.filter(x=>!x.path.endsWith('/audit.json'));save('capture.json',evidence);a.throws(()=>b.globalProof(loaded),/audit/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
test('generated timed shell checks real wasm globals at both endpoints and rejects mutation/missing boundary',()=>{
 const globals=S.parse(wasm).globals.filter(g=>g.mutable),wordHash=(x,y)=>L.hashWords([0,127,x,1,126,y,0],0,7);
 const proof={sourceSha256:'a'.repeat(64),globalsPerInstance:2,boundaries:[{batch:10,instances:[wordHash(3,4),wordHash(3,4)]},{batch:20,instances:[wordHash(7,8),wordHash(7,8)]}]};
 for(const engine of ['v8','sm'])for(const mode of ['pass','end-mutation','start-mutation','missing-end','missing-instance']){
  const WA={Instance:WebAssembly.Instance};let printed;
  const replay={run(opts){const instances=[new WA.Instance(new WebAssembly.Module(wasm)),new WA.Instance(new WebAssembly.Module(wasm))];if(mode==='start-mutation')instances[1].exports.__wrg1.value=99n;if(mode==='missing-instance')instances.pop();opts.onMark(1,10);for(const i of instances){i.exports.__wrg0.value=7;i.exports.__wrg1.value=8n;}if(mode==='end-mutation')instances[0].exports.__wrg0.value=99;if(mode!=='missing-end')opts.onMark(1,20);return {ok:true};}};
  const source=b.shellSource({app:'synthetic',expected:{globalBoundaries:proof}},engine);
  const bytes=p=>p.endsWith('.wasm')?new Uint8Array(wasm):new Uint8Array(4);
  const scope={WebAssembly:WA,WasmSigs:S,WarpLog:L,WarpReplay:replay,readbuffer:p=>bytes(p).buffer,os:{file:{readFile:bytes}},print:s=>{printed=JSON.parse(s.slice(12));},performance:{now:()=>0}};
  if(mode==='pass'){vm.runInNewContext(source,scope);a.deepEqual(JSON.parse(JSON.stringify(printed.globalBoundaries)),proof);}
  else a.throws(()=>vm.runInNewContext(source,scope),/global/);
  a.equal(WA.Instance,WebAssembly.Instance,'native constructor restored after success/failure');
 }
 const instances=[new WebAssembly.Instance(new WebAssembly.Module(wasm)),new WebAssembly.Instance(new WebAssembly.Module(wasm))];const observer=b.globalObserver(proof,globals,instances,L.hashWords,L.valueWords);observer.mark(1,10);a.throws(()=>observer.mark(1,10),/shape/);a.throws(()=>observer.finish(),/both/);
});
test('native sample validation requires the planned global endpoint receipt',()=>{
 const proof={sourceSha256:'a'.repeat(64),globalsPerInstance:2,boundaries:[{batch:10,instances:[[1,2]]},{batch:20,instances:[[3,4]]}]};
 const expected={firstMark:10,lastMark:20,runCalls:10,counts:{xcalls:10,icalls:0,mem:0,memBytes:0,insts:1},hash:[1,2],globalBoundaries:proof};
 const row={ok:true,hashMode:'full',hash:{ok:true,recorded:[1,2],replayed:[1,2]},firstMark:10,lastMark:20,runCalls:10,marks:11,flushed:false,settings:[],looseMismatches:{},counts:expected.counts,globalBoundaries:proof};
 a.equal(b.validateReplay(row,expected),row);
 for(const mutate of [x=>delete x.globalBoundaries,x=>x.globalBoundaries.boundaries.pop(),x=>x.globalBoundaries.sourceSha256='b'.repeat(64),x=>x.globalBoundaries.boundaries[1].instances[0][0]++,x=>x.globalBoundaries.globalsPerInstance--]){const changed=structuredClone(row);mutate(changed);a.throws(()=>b.validateReplay(changed,expected),/global/);}
});
test('raw endpoint selector binds recording paths and rejects calibration-only or ambiguous logs',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-global-selection-'));
 try {
  const module=path.join(dir,'module.wasm'),evidence=path.join(dir,'capture.json');fs.writeFileSync(module,wasm);
  const boundaries=[10,20].map(batch=>({batch,rows:[{instance:0,globals:[{name:'__wrg0',words:[3]},{name:'__wrg1',words:[4,0]}]}]}));
  const raw=boundaries.map(x=>JSON.stringify(x)).join('\n')+'\n';
  const save=name=>{const file=path.join(dir,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,raw);return {path:name,sha256:hash(file)};};
  const loaded={directory:dir,recipe:{replay:{path:'route/window.warp'},work:{startBatch:10,endBatch:20}},artifacts:{wasm:module,evidence}};
  const run=(logs,producer)=>{fs.writeFileSync(evidence,JSON.stringify({logs,producer,replayWindow:{counts:{insts:1}}}));return b.globalProof(loaded);};
  const canonical=save('route/window.warp.globals.jsonl'),calibration=save('route/calibration/window.warp.globals.jsonl');
  const expected=run([canonical]);a.deepEqual(run([calibration,canonical]),expected);
  a.throws(()=>run([calibration]),/unique pinned/);
  a.throws(()=>run([canonical,canonical]),/unique pinned/);
  const numbered=save('route/log-11-boundary-globals.jsonl');a.deepEqual(run([numbered]),expected);
  a.throws(()=>run([canonical,numbered]),/unique pinned/);
  a.throws(()=>run([save('other/window.warp.globals.jsonl')]),/unique pinned/);
  a.throws(()=>run([save('route/foreign.warp.globals.jsonl')]),/unique pinned/);
  loaded.recipe.replay.path='representative.warp';
  const relocated=save('capture-logs/representative.warp.globals.jsonl');a.deepEqual(run([relocated]),expected);
  const standardLogs=save('logs/representative.warp.globals.jsonl');a.deepEqual(run([standardLogs]),expected);
  a.throws(()=>run([relocated,standardLogs]),/unique pinned/);
  a.throws(()=>run([save('logs/calibration/representative.warp.globals.jsonl')]),/unique pinned/);
  const proofFile=save('proof/representative.warp.globals.jsonl');
  a.deepEqual(run([proofFile],{globals:proofFile}),expected);
  a.throws(()=>run([proofFile]),/unique pinned/);
  a.throws(()=>run([proofFile],{globals:{...proofFile,sha256:'0'.repeat(64)}}),/unique pinned/);
  a.throws(()=>run([relocated,proofFile],{globals:proofFile}),/unique pinned/);
  const foreign=save('proof/foreign.warp.globals.jsonl');
  a.throws(()=>run([foreign],{globals:foreign}),/unique pinned/);
  a.throws(()=>run([save('capture-logs/window.warp.globals.jsonl')]),/unique pinned/);
  const bad={...relocated,sha256:'0'.repeat(64)};a.throws(()=>run([bad]),/identity/);
  const changed=structuredClone(boundaries);changed[1].rows[0].globals[1].name='foreign';
  fs.writeFileSync(path.join(dir,relocated.path),changed.map(x=>JSON.stringify(x)).join('\n'));relocated.sha256=hash(path.join(dir,relocated.path));a.throws(()=>run([relocated]),/words/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
test('complete pinned capture selects nested producer endpoints and refuses ambiguity or broken identity',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wine-global-pinned-'));
 try {
  const module=path.join(dir,'module.wasm'),evidence=path.join(dir,'capture.json');fs.writeFileSync(module,wasm);
  const replay=path.join(dir,'capture/window.warp');fs.mkdirSync(path.dirname(replay),{recursive:true});fs.writeFileSync(replay,'authored recording identity');
  const rows=[10,20].map(batch=>({batch,memoryBytes:65536,memoryHash:[1,2],rows:[{instance:0,globals:[{name:'__wrg0',words:[3]},{name:'__wrg1',words:[4,0]}]}]}));
  const save=(name,data=rows)=>{const file=path.join(dir,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data.map(x=>JSON.stringify(x)).join('\n'));return {path:name,sha256:hash(file)};};
  const raw=save('capture/record/window.warp.globals.jsonl');
  const loaded={directory:dir,recipe:{replay:{path:'capture/window.warp',sha256:hash(replay)},wasm:{sha256:hash(module)},work:{startBatch:10,endBatch:20},evidence:{}},artifacts:{wasm:module,replay,evidence}};
  const run=(logs=[raw],change=()=>{})=>{
   const e={logs,replaySha256:hash(replay),wasmSha256:hash(module),replayWindow:{counts:{insts:1}}};change(e);
   fs.writeFileSync(evidence,JSON.stringify(e));loaded.recipe.evidence.sha256=hash(evidence);return b.globalProof(loaded,{memory:true});
  };
  a.deepEqual(run(),rows.map(x=>({batch:x.batch,bytes:x.memoryBytes,hash:x.memoryHash})));
  a.throws(()=>run([raw,raw]),/unique pinned/);
  a.throws(()=>run([raw,save('capture/another/window.warp.globals.jsonl')]),/unique pinned/);
  // Existing on disk is insufficient: only the capture's pinned inventory counts.
  a.throws(()=>run([]),/unique pinned/);
  a.throws(()=>run([{...raw,sha256:'0'.repeat(64)}]),/identity/);
  a.throws(()=>run([raw],e=>e.replaySha256='0'.repeat(64)),/capture identity/);
  a.throws(()=>run([raw],e=>e.wasmSha256='0'.repeat(64)),/capture identity/);
  run();fs.appendFileSync(evidence,' ');a.throws(()=>b.globalProof(loaded),/capture identity/);
  a.throws(()=>run([save('capture/record/foreign.warp.globals.jsonl')]),/unique pinned/);
  // Renamed immutable WARP capsules require the original pinned sidecar,
  // with matching window, FULL hash and producer crossing counters.
  const renamed=save('capture/renamed/original.warp.globals.jsonl');
  const sidePath='capture/renamed/original.warp.json';
  const producer={from:10,to:20,hash:[7,8],xcalls:9,icalls:10,memBytes:11,instances:1};
  const side=data=>{fs.writeFileSync(path.join(dir,sidePath),JSON.stringify(data));return {path:sidePath,sha256:hash(path.join(dir,sidePath))};};
  const window=e=>{e.replayWindow={counts:{insts:1,xcalls:9,icalls:10,memBytes:11},hash:[7,8]};};
  a.deepEqual(run([renamed,side(producer)],window),rows.map(x=>({batch:x.batch,bytes:x.memoryBytes,hash:x.memoryHash})));
  for(const key of ['from','to','xcalls','icalls','memBytes','instances'])a.throws(()=>run([renamed,side({...producer,[key]:producer[key]+1})],window),/unique pinned/);
  a.throws(()=>run([renamed,side({...producer,hash:[7,9]})],window),/unique pinned/);
  a.throws(()=>run([renamed],window),/unique pinned/);
  const validSide=side(producer);a.throws(()=>run([renamed,{...validSide,sha256:'0'.repeat(64)}],window),/producer identity/);
  a.throws(()=>run([raw,renamed,validSide],window),/unique pinned/);
  a.throws(()=>run([save('capture/record/window.warp.globals.jsonl',rows.slice(0,1))]),/both all-global/);
  save(raw.path);fs.unlinkSync(path.join(dir,raw.path));a.throws(()=>run(),/ENOENT/);
  // Realpath containment still rejects a correctly pinned external target.
  fs.symlinkSync(__filename,path.join(dir,raw.path));
  a.throws(()=>run([{...raw,sha256:hash(__filename)}]),/identity/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

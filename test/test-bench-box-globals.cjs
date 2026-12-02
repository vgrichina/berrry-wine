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
  const objects=boundaries.map(x=>({batch:x.batch,instances:x.rows.map(row=>({instance:row.instance,globals:{__wrg0:row.globals[0].words[0],__wrg1:{bigint:String(row.globals[1].words[0])}}}))}));
  saveRaw(objects);a.deepEqual(b.globalProof(loaded).boundaries,proof.boundaries);
  fs.appendFileSync(raw,' ');a.throws(()=>b.globalProof(loaded),/identity/);
  for(const mutate of [x=>x.pop(),x=>x[1].batch++,x=>x[1].rows.pop(),x=>x[0].rows[1].instance=0,x=>x[1].rows[1].globals.pop(),x=>x[1].rows[0].globals[0].name='foreign']){const rows=structuredClone(boundaries);mutate(rows);saveRaw(rows);a.throws(()=>b.globalProof(loaded));}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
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

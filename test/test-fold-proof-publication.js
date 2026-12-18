'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const P=require('../tools/fold-proof-publication.cjs'),X=require('../tools/exact-publication.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fold-proof-publication-'));let cases=0;
function diagnostic(){let primary=null,primaryGraph=null;const events=[];return{events,get primary(){return primary;},get primaryGraph(){return primaryGraph;},failure(stage,e){if(!primary){primary=e;primaryGraph=X.describe(e);}events.push({stage,primary:primaryGraph,error:X.describe(e)});},emit(kind,event){events.push({kind,...event});}};}
async function test(name,fn){await fn();cases++;console.log('PASS '+name);for(const n of fs.readdirSync(directory))fs.rmSync(path.join(directory,n),{recursive:true,force:true});}
async function main(){
 await test('all genuine endpoint and report names recover exact supplied bytes',()=>{
  const seen=[],store=P.create({directory,admit:(n,phase)=>{seen.push({n,...phase});if(phase.phase==='before-open')assert(!fs.existsSync(phase.logical+'.literal.gz'));}}),restore=store.install();
  try{for(const name of P.NAMES){const file=path.join(directory,name),text=' \n'+JSON.stringify({unknown:crypto.randomBytes(12000).toString('hex'),unicode:'🪨',null:null},null,2)+'\t\n';fs.writeFileSync(file,text,{flag:'wx'});assert(store.read(file).equals(Buffer.from(text)));assert(!fs.existsSync(file));const pin=store.identity(file);require('../lib/snapshot/phase-storage').verified(pin);assert.equal(store.observation(file).logical.sha256,X.sha(text));assert.deepEqual(store.observation(file).physical,pin);assert.equal(pin.sha256,X.sha(fs.readFileSync(pin.path)));assert(seen.some(p=>p.logical===file&&p.phase==='before-open'&&p.n>16384));fs.writeFileSync(file,text);assert.throws(()=>fs.writeFileSync(file,text,{flag:'wx'}),{code:'EEXIST'});assert.throws(()=>fs.writeFileSync(file,'changed'),/earlier literal bytes/);}}finally{restore();}
 });
 await test('complete encoded peak refusal precedes any endpoint open',()=>{
  const file=path.join(directory,'MARK-work.json'),first=Object.assign(Error('TOTAL'),{census:{actual:42,shortfall:17}}),store=P.create({directory,admit:()=>{throw first;}});
  assert.throws(()=>store.write(file,'irreducible '+crypto.randomBytes(40000).toString('hex')),e=>e===first);assert.deepEqual(fs.readdirSync(directory),[]);
 });
 await test('recovery refuses ambiguous raw state, wrong logical binding and corruption',()=>{
  const file=path.join(directory,'START-work.json'),store=P.create({directory,admit:()=>{}});store.write(file,'literal');fs.writeFileSync(file,'other');assert.throws(()=>store.read(file),/ambiguous/);fs.unlinkSync(file);
  const receipt=file+'.recovery.json',m=JSON.parse(fs.readFileSync(receipt));fs.writeFileSync(receipt,JSON.stringify({...m,logical:receipt}));assert.throws(()=>store.read(file));fs.writeFileSync(receipt,JSON.stringify(m));const b=fs.readFileSync(m.file);b[0]^=1;fs.writeFileSync(m.file,b);assert.throws(()=>store.read(file));
 });
 await test('legacy observations remain readable and unsupported names stay untouched',()=>{
  const store=P.create({directory,admit:()=>{}}),file=path.join(directory,'actualEND-work.json');fs.writeFileSync(file,' {"legacy":true} \n');assert.equal(store.readReport(file).legacy,true);assert.equal(store.identity(file).path,file);assert.throws(()=>store.write(path.join(directory,'other.json'),'{}'),/explicit capture/);
  const restore=store.install();try{fs.writeFileSync(path.join(directory,'other.json'),'unchanged');assert.equal(fs.readFileSync(path.join(directory,'other.json'),'utf8'),'unchanged');}finally{restore();}
 });
 await test('awaited report preserves literal equality, unknown fields and a single close',async()=>{
  const D=diagnostic(),store=P.create({directory,admit:()=>{},diagnostic:D}),file=path.join(directory,'scanner-joins.json'),report={unknown:crypto.randomBytes(50000).toString('hex'),empty:[],null:null,unicode:'🪨'},calls={close:0,restore:0};let join;
  const r={close:()=>{calls.close++;return new Promise(resolve=>join=resolve);},report:()=>report};store.attach(r,file,()=>calls.restore++);const pending=r.close();assert.equal(r.close(),pending);assert(!fs.existsSync(file+'.recovery.json'));join(123);assert.equal(await pending,123);assert.deepEqual(calls,{close:1,restore:1});
  const source=store.readReport(file),independent=D.events.find(e=>e.kind==='scanner-report');assert.equal(source.error,null);assert.equal(source.reportLiteralJSON,independent.literalJSON);assert.equal(JSON.stringify(source.report),independent.literalJSON);assert.equal(independent.literalJSON,JSON.stringify(report));
 });
 await test('close, restore, report and writer cascades rethrow exact first object and graph',async()=>{
  const D=diagnostic(),first=new assert.AssertionError({message:'first fold failure',actual:7932n,expected:undefined,operator:'authored'});Object.defineProperty(first,'hidden',{value:{shortfall:17},enumerable:false});first.hidden.cycle=first;Object.defineProperty(first,Symbol.for('fold-meta'),{value:-0});Object.defineProperty(first,'accessor',{get(){assert.fail('getter invoked');}});D.failure('original',first);
  const store=P.create({directory,diagnostic:D,admit:()=>{throw Error('later TOTAL');}}),r={close:async()=>{throw Error('later close');},report:()=>{throw Error('later report');}};store.attach(r,path.join(directory,'scanner-joins.json'),()=>{throw Error('later restore');});await assert.rejects(r.close(),e=>e===first);assert.deepEqual(D.events.map(e=>e.stage),['original','recorder-close','recorder-restore','recorder-report','scanner-publication']);assert(D.events.every(e=>JSON.stringify(e.primary)===JSON.stringify(D.primaryGraph)));assert(JSON.stringify(D.primaryGraph).includes('shortfall'));
 });
 await test('report failure explicitly leaves source unavailable rather than claiming equality',async()=>{
  const D=diagnostic(),first=Error('report unavailable'),store=P.create({directory,diagnostic:D,admit:()=>{}}),file=path.join(directory,'scanner-joins.json'),r={close:async()=>{},report:()=>{throw first;}};store.attach(r,file);await assert.rejects(r.close(),e=>e===first);const source=store.readReport(file);assert.equal(source.report,null);assert.equal(source.reportLiteralJSON,null);assert.deepEqual(source.error,D.primaryGraph);assert(!D.events.some(e=>e.kind==='scanner-report'));
 });
 await test('actual recorder, scanner joins, CLI report and cold WARP replay preserve every report byte',async()=>{
  const R=require('../tools/wasm-replay/record'),L=require('../tools/wasm-replay/log-format'),{compile}=require('../tools/watx');
  const compiled=compile('(import "host" "memory" (memory 1 1 shared)) (func (export "identity") (param i32) (result i32) (local.get 0))',new Map(),{mode:'production',standardWat:true,runtimeBuiltins:false});assert(compiled.wasmBinary,compiled.error);
  const wasm=Buffer.from(compiled.wasmBinary),memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true}),D=diagnostic(),store=P.create({directory,admit:()=>{},diagnostic:D}),restore=store.install();let r;
  try{
   r=R.create({file:directory+'/window.warp.gz',compression:'gzip',memory,wasmBytes:wasm,maxPages:1,from:1,to:2,scanThreads:2,sync:'all',syncExports:'all',syncImports:'all',completeEffects:true,completeEffectsObservers:'crossings'});
   const instance=r.instantiate(r.compileModule(),{host:{memory}});r.mark(L.MARK_BATCH,1);assert.equal(instance.exports.identity(123),123);
   for(const name of ['START','MARK','actualEND']){const text=' \n'+JSON.stringify({name,unknown:{null:null,unicode:'🪨'},counts:r.report().counts})+'\t\n';fs.writeFileSync(directory+'/'+name+'-work.json',text,{flag:'wx'});assert(store.read(directory+'/'+name+'-work.json').equals(Buffer.from(text)));}
   r.mark(L.MARK_BATCH,2);store.attach(r,directory+'/scanner-joins.json');await r.close();
   const supplied=JSON.stringify(r.report());fs.writeFileSync(directory+'/window.warp.gz.json',supplied,{flag:'wx'});
   const scanner=store.readReport(directory+'/scanner-joins.json');assert.equal(scanner.error,null);assert.equal(scanner.reportLiteralJSON,supplied);assert.equal(D.events.find(e=>e.kind==='scanner-report').literalJSON,supplied);
   assert(scanner.report.scannerRows.length>=2);assert(scanner.report.scannerRows.every(row=>row.joined&&row.code===0));
   for(const name of P.NAMES){const file=directory+'/'+name,m=JSON.parse(fs.readFileSync(file+'.recovery.json'));assert(!fs.existsSync(file));const independent=require('node:zlib').gunzipSync(fs.readFileSync(m.stored.path));assert.equal(independent.length,m.original.bytes);assert.equal(X.sha(independent),m.original.sha256);assert(independent.equals(store.read(file)));}
   const reader=require('../tools/wasm-replay/gzip-reader.cjs').createGzipReader(directory+'/window.warp.gz');reader.verifyAll();const replay=require('../tools/wasm-replay/replay-core').run({wasm,log:reader.segment(0),segment:reader.segment,now:()=>0,hash:'full',WasmSigs:require('../tools/wasm-replay/wasm-sigs'),WarpLog:L});assert(replay.ok);assert.deepEqual(replay.counts,scanner.report.counts);assert.deepEqual(replay.hash.replayed,scanner.report.hash);
  }finally{if(r)await r.close();restore();}
 });
 await test('actual endpoint refusal keeps its first graph through real recorder close and scanner joins',async()=>{
  const R=require('../tools/wasm-replay/record'),{compile}=require('../tools/watx'),D=diagnostic();
  const compiled=compile('(import "host" "memory" (memory 1 1 shared)) (func (export "identity") (param i32) (result i32) (local.get 0))',new Map(),{mode:'production',standardWat:true,runtimeBuiltins:false});assert(compiled.wasmBinary,compiled.error);
  const r=R.create({file:directory+'/failed.warp.gz',compression:'gzip',memory:new WebAssembly.Memory({initial:1,maximum:1,shared:true}),wasmBytes:Buffer.from(compiled.wasmBinary),maxPages:1,from:1,to:2,scanThreads:2,sync:'all',syncExports:'all',syncImports:'all',completeEffects:true,completeEffectsObservers:'crossings'});
  const store=P.create({directory,diagnostic:D,admit:(bytes,phase)=>{if(phase.logical===directory+'/MARK-work.json'){const e=new assert.AssertionError({message:'authored finite endpoint TOTAL',actual:bytes,expected:4096,operator:'<='});Object.defineProperty(e,'publicationBudget',{value:{completeEncodedBytes:bytes,shortfall:bytes-4096},enumerable:false});throw e;}}});
  let first;try{store.write(directory+'/MARK-work.json',JSON.stringify({unknown:crypto.randomBytes(40000).toString('hex')}),{flag:'wx'});}catch(e){first=e;D.failure('endpoint-publication',e);}assert(first);assert(!fs.existsSync(directory+'/MARK-work.json.literal.gz'));
  store.attach(r,directory+'/scanner-joins.json');await assert.rejects(r.close(),e=>e===first);assert.equal(r.close(),r.close());
  const source=store.readReport(directory+'/scanner-joins.json'),event=D.events.find(e=>e.kind==='scanner-report');assert.deepEqual(source.error,D.primaryGraph);assert.equal(source.reportLiteralJSON,event.literalJSON);assert.equal(JSON.stringify(source.report),event.literalJSON);assert(source.report.scannerRows.every(row=>row.joined&&row.code===0));assert(JSON.stringify(source.error).includes('publicationBudget'));
 });
 console.log('PASS fold proof publication '+cases+' controls');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(directory,{recursive:true,force:true}));

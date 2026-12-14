#!/usr/bin/env node
'use strict';
// Actual authored WASM/WARP and native Node engines, including hostile lifecycle
// fixtures. No retained runs, game programs, network, fake process or clock API.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const cp=require('node:child_process'),crypto=require('node:crypto');
const Unit=require('../tools/wasm-replay-unit.cjs');
const L=require('../tools/wasm-replay/log-format.js'),S=require('../tools/wasm-replay/wasm-sigs.js');
const F=require('../lib/snapshot/format.js');
const {compile}=require('../tools/watx.js');
const tool=require.resolve('../tools/wasm-replay-unit.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'replay-unit-test-'));
const proof=[]; let serial=0;
function identity(pid){try{const raw=fs.readFileSync('/proc/'+pid+'/stat','utf8'),f=raw.slice(raw.lastIndexOf(')')+2).split(/\s+/);return {pid,start:f[19],state:f[0]};}catch{return null;}}
function alive(x){const r=x&&identity(x.pid);return r&&r.start===x.start&&!['Z','X'].includes(r.state);}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(f,ms=3000){const end=Date.now()+ms;while(Date.now()<end){if(f())return;await sleep(10);}throw Error('finite test wait expired');}
const engine=fs.realpathSync(process.execPath);
const wasm=compile(`(import "host" "memory" (memory 1 1 shared))
 (func (export "run") (param $n i32) (result i32) (local $v i32)
   (loop $again (local.set $v (i32.add (local.get $v) (i32.const 1)))
     (br_if $again (i32.lt_u (local.get $v) (local.get $n))))
   (i32.store (i32.const 0) (local.get $v)) (local.get $v))`,new Map(),{mode:'production'}).wasmBinary;
const sigs=S.parse(wasm),run=sigs.exports.findIndex(x=>x.name==='run');
const mem=new Uint32Array(65536/4);mem[0]=10000;const full=L.hashWords(mem,0,mem.length);
const log=new Uint32Array([L.MAGIC,3,1,1,sigs.funcImports.length,sigs.exports.length,wasm.length,L.fnvBytes(wasm),
 L.T_SNAP,1,0,0,L.T_MARK,1,10,L.T_XCALL,run,0,10000,L.T_XRET,10000,L.T_MARK,1,11,L.T_HASH,...full,L.T_END]);
fs.writeFileSync(path.join(dir,'case.wasm'),wasm);fs.writeFileSync(path.join(dir,'case.warp'),Buffer.from(log.buffer));
F.writeSnapshot(path.join(dir,'case.wasnap'),['META','MEMM','GLOB'].map(tag=>({tag,data:Buffer.from(tag==='META'?'{}':tag==='GLOB'?'[]':'authored module-only companion')})));
const file=n=>({path:path.join(dir,n),sha256:sha(fs.readFileSync(path.join(dir,n)))});
const base={schema:1,engine:{kind:'node',path:engine,sha256:sha(fs.readFileSync(engine)),args:[],versionArgs:['--version'],version:process.version},
 module:file('case.wasm'),warp:file('case.warp'),wasnap:file('case.wasnap'),
 fixed:{counts:{xcalls:1,icalls:0,mem:0,memBytes:0,insts:1},runCalls:1,firstMark:10,lastMark:11,hash:full},
 warmup:1,repeats:2,runtimeMs:7000,apiEnvelopeMs:10000};
function fixture(name,source){const p=path.join(dir,name+'.cjs');fs.writeFileSync(p,source);return p;}
function launch(name,change=()=>{}){
 const id=name+'_'+serial++,c={...structuredClone(base),unitID:id,deadlineMs:Date.now()+10000,receipt:path.join(dir,id+'.receipt.json')};change(c);
 const config=path.join(dir,id+'.json');fs.writeFileSync(config,JSON.stringify(c));
 const child=cp.spawn(engine,[tool,'run',config],{stdio:['ignore','pipe','pipe'],env:{...process.env,TMPDIR:dir}});let out='',err='';
 const childIdentity=identity(child.pid);
 child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
 const done=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('test driver escaped finite outer budget'));},12000);
  child.on('error',reject);child.on('close',(code,signal)=>{clearTimeout(timer);const r={name,childIdentity,code,signal,out,err,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded};proof.push(r);resolve(r);});
 });return {c,child,done};
}
async function bad(name,change,pattern){const t=launch(name,change),r=await t.done;assert.notEqual(r.code,0,name);assert.match(r.err,pattern);assert(!fs.existsSync(t.c.receipt));console.log('PASS '+name);}
function readIDs(p){return fs.existsSync(p)?fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)):[];}
function treeFixture(name,exit){const ids=path.join(dir,name+'.ids');const p=fixture(name,`
 const fs=require('node:fs'),cp=require('node:child_process');
 const record=()=>{const r=fs.readFileSync('/proc/self/stat','utf8'),f=r.slice(r.lastIndexOf(')')+2).split(/\\s+/);fs.appendFileSync(${JSON.stringify(ids)},JSON.stringify({pid:Number(r.slice(0,r.indexOf(' '))),start:f[19],state:f[0]})+'\\n');};
 record();cp.spawn(process.execPath,['-e',${JSON.stringify("("+function(){const fs=require('node:fs');const r=fs.readFileSync('/proc/self/stat','utf8'),f=r.slice(r.lastIndexOf(')')+2).split(/\s+/);fs.appendFileSync(process.argv[1],JSON.stringify({pid:Number(r.slice(0,r.indexOf(' '))),start:f[19],state:f[0]})+'\n');setInterval(()=>{},100);}+")()")},${JSON.stringify(ids)}],{stdio:'inherit'});
 ${exit?'setTimeout(()=>process.exit(0),200);':'setInterval(()=>{},100);'}
 `);return {p,ids};}
(async()=>{
 try{
  {
   const t=launch('diagnostic_private_timer',c=>c.engine.args=['--require',fixture('diagnostic_private_timer',"process.stderr.write('authored legitimate engine warning\\n');")]);
   const r=await t.done;assert.equal(r.code,0,r.err);
   const receipt=JSON.parse(fs.readFileSync(t.c.receipt));
   assert.equal(receipt.schema,2);assert.equal(receipt.cpu.channel,'private-exclusive-file-v1');
   assert.equal(receipt.observations[1].stderr,'authored legitimate engine warning\n');
   assert.equal(Unit.aggregate([receipt]).units,1);console.log('PASS diagnostic with independent private timer');
  }
  for(const mode of ['exit','row']){
   const t=launch('retain_'+mode,c=>c.engine.args=['--require',fixture('retain_'+mode,
    mode==='exit'?"process.stdout.write('authored stdout before exit\\n');process.stderr.write('authored stderr before exit\\n');process.exit(9);":
    "process.stderr.write('authored engine diagnostic\\n');const log=console.log;console.log=s=>log(s.replace('REPLAY-UNIT ','INVALID-ROW '));")]);
   const r=await t.done;assert.notEqual(r.code,0);assert(!fs.existsSync(t.c.receipt));
   if(process.env.REPLAY_UNIT_TEST_REPORT)fs.writeFileSync(process.env.REPLAY_UNIT_TEST_REPORT,JSON.stringify({passed:false,proof},null,2));
   assert(r.err.includes('observations: '),'rejection must retain separate command observations');
   const diagnostic=JSON.parse(r.err.slice(r.err.indexOf('observations: ')+14));
   const execution=diagnostic.find(x=>x.phase==='execution');assert(execution);
   assert(execution.stdout.includes(mode==='exit'?'authored stdout before exit':'INVALID-ROW '));
   assert(execution.stderr.includes(mode==='exit'?'authored stderr before exit':'authored engine diagnostic'));
   if(mode==='exit')assert(execution.timer.raw.includes('Command exited with non-zero status 9'),'retain GNU time failure diagnostic on its own channel');
   assert(execution.closure.stdoutEOF);assert(execution.closure.stderrEOF);assert.equal(execution.closure.exit.code,mode==='exit'?9:0);
   console.log('PASS separate rejection streams '+mode);
  }
  {
   const t=launch('retain_overflow',c=>c.engine.args=['--require',fixture('retain_overflow',
    "const fs=require('fs');fs.writeSync(1,'overflow stdout sentinel');fs.writeSync(2,'x'.repeat(65536)+'overflow stderr sentinel');process.exit(9);")]);
   const r=await t.done;assert.notEqual(r.code,0);assert(!fs.existsSync(t.c.receipt));
   if(process.env.REPLAY_UNIT_TEST_REPORT)fs.writeFileSync(process.env.REPLAY_UNIT_TEST_REPORT,JSON.stringify({passed:false,proof},null,2));
   const observations=JSON.parse(r.err.slice(r.err.indexOf('observations: ')+14));
   const e=observations.find(x=>x.phase==='execution');assert(e.overflow);assert(e.stdout.includes('overflow stdout sentinel'));
   assert(e.stderr.startsWith('x'.repeat(65536)),'retain all bytes received before and across overflow');
   assert(e.stderr.includes('overflow stderr sentinel'),'retain the chunk crossing the rejection limit');
   assert(e.closure.stdoutEOF);assert(e.closure.stderrEOF);console.log('PASS overflow rejection retains received streams');
  }
  const t=launch('success'),r=await t.done;assert.equal(r.code,0,r.err);const receipt=JSON.parse(fs.readFileSync(t.c.receipt));
  assert.equal(Unit.aggregate([receipt]).units,1);assert.equal(receipt.cpu.parseCompileRuns,3);assert.equal(receipt.cpu.warmupRuns,1);assert.equal(receipt.cpu.measuredRuns,2);
  assert.equal(receipt.closure.execution.stdoutEOF,true);assert.equal(receipt.closure.execution.stderrEOF,true);console.log('PASS real fixed-work engine exit and EOF');
  await bad('invalid_hash',c=>c.module.sha256='0'.repeat(64),/SHA256/);
  await bad('invalid_schema',c=>c.unbounded=true,/schema/);
  await bad('wrong_fixed_count',c=>c.fixed.runCalls=2,/fixed work/);
  await bad('wrong_state',c=>c.fixed.hash[0]=(c.fixed.hash[0]^1)>>>0,/fixed work/);
  await bad('wrong_engine_version',c=>c.engine.version='wrong',/version mismatch/);
  await bad('wrong_row_schema',c=>c.engine.args=['--require',fixture('schema',`const log=console.log;console.log=s=>{const r=JSON.parse(s.slice(12));r.extra=1;log('REPLAY-UNIT '+JSON.stringify(r));};`)],/schema/);
  await bad('short_output',c=>c.engine.args=['--require',fixture('short',`console.log=()=>{};`)],/short\/extra/);
  await bad('nonzero_exit',c=>c.engine.args=['--require',fixture('nonzero',`process.exitCode=9;`)],/command failed/);
  {
   const t=launch('stderr_spoof',c=>c.engine.args=['--require',fixture('stderr_spoof',"console.error('REPLAY-CPU 99999.00 99999.00 0');")]);
   const r=await t.done;assert.equal(r.code,0,r.err);const receipt=JSON.parse(fs.readFileSync(t.c.receipt));
   assert(receipt.observations[1].stderr.includes('REPLAY-CPU 99999.00 99999.00 0'));
   assert(receipt.cpu.userMs<99999000);assert(receipt.cpu.systemMs<99999000);console.log('PASS stderr cannot spoof timer');
  }
  await bad('stdout_spoof',c=>c.engine.args=['--require',fixture('stdout_spoof',"console.log('REPLAY-CPU 99999.00 99999.00 0');")],/short\/extra/);
  for(const [name,body] of [
   ['missing',"fs.unlinkSync(p);"],
   ['duplicate',"fs.writeFileSync(p,'REPLAY-CPU 0.00 0.00 0\\n'.repeat(3));"],
   ['malformed',"fs.writeFileSync(p,'Z'.repeat(80));"],
   ['oversize',"fs.writeFileSync(p,'Z'.repeat(1024));"],
   ['replaced',"fs.unlinkSync(p);fs.writeFileSync(p,'REPLAY-CPU 0.00 0.00 0\\n');"]]){
   // Authored test script touches only its own timer; this is deliberately
   // stronger than ordinary stdout/stderr spoofing, not a hostile-code sandbox.
   const pre=fixture('timer_'+name,`const fs=require('fs');const stat=fs.readFileSync('/proc/self/stat','utf8');
    const ppid=stat.slice(stat.lastIndexOf(')')+2).split(/\\s+/)[1];
    const args=fs.readFileSync('/proc/'+ppid+'/cmdline','utf8').split('\\0');const p=args[args.indexOf('-o')+1];
    if(!p||!p.includes('wasm-replay-unit-'))throw Error('own timer not found');
    process.on('exit',()=>{${body}});`);
   await bad('timer_'+name,c=>c.engine.args=['--require',pre],/CPU counter protocol/);
  }
  for(const raw of ['REPLAY-CPU 0.00 0.00 0\n\n', 'REPLAY-CPU 0.00 0.00 0\n'.repeat(2),'REPLAY-CPU 00.00 0.00 0\n',
   'REPLAY-CPU 0.0 0.00 0\n','REPLAY-CPU 0.00 0.00 9\n','REPLAY-CPU -1.00 0.00 0\n',
   'REPLAY-CPU 1e2 0.00 0\n','REPLAY-CPU 0.00 0.00 0\r\n','X'.repeat(129)])assert.throws(()=>Unit.counter(raw),/CPU counter protocol/);
  assert.deepEqual(Unit.counter('REPLAY-CPU 0.00 1.23 0\n'),{userMs:0,systemMs:1230});
  console.log('PASS exact bounded timer grammar');
  await bad('expired',c=>c.deadlineMs=Date.now()-1,/deadline/);
  await bad('budget_too_large',c=>c.runtimeMs=20001,/finite budget/);
  const deadlineTree=treeFixture('deadline_tree',false);
  await bad('deadline',c=>{c.runtimeMs=2500;c.engine.args=['--require',deadlineTree.p];},/deadline/);
  const deadlineIDs=readIDs(deadlineTree.ids);assert.equal(deadlineIDs.length,2);
  await waitFor(()=>deadlineIDs.every(x=>!alive(x)));
  proof.push({name:'deadline-closure',ids:deadlineIDs,final:deadlineIDs.map(x=>identity(x.pid))});
  const orphan=treeFixture('grandchild',true),g=launch('grandchild',c=>c.engine.args=['--require',orphan.p]);
  const gr=await g.done;assert.equal(gr.code,0,gr.err);const ids=readIDs(orphan.ids);assert.equal(ids.length,2);await waitFor(()=>ids.every(x=>!alive(x)));proof.push({name:'grandchild-closure',ids,final:ids.map(x=>identity(x.pid))});console.log('PASS normal engine exit closes grandchild');
  const sibling=cp.spawn(engine,['-e','setInterval(()=>{},100)'],{stdio:'ignore'});const siblingID=identity(sibling.pid);
  try{for(const signal of ['SIGTERM','SIGKILL']){
   const tree=treeFixture('tree_'+signal,false),t=launch('parent_'+signal,c=>c.engine.args=['--require',tree.p]);
   await waitFor(()=>readIDs(tree.ids).length===2);const ids=readIDs(tree.ids);t.child.kill(signal);const r=await t.done;
   assert.notEqual(r.code,0);assert(!fs.existsSync(t.c.receipt));await waitFor(()=>ids.every(x=>!alive(x)));
   assert(alive(siblingID),'unrelated sibling survives');proof.push({name:'closure_'+signal,ids,final:ids.map(x=>identity(x.pid))});console.log('PASS '+signal+' parent/engine/grandchild closure; sibling preserved');
  }}finally{const closed=new Promise(r=>sibling.once('close',r));sibling.kill('SIGTERM');await closed;}
  for(const [name,mutate] of [
   ['legacy-schema',r=>r.schema=1],['forged-raw',r=>r.cpu.raw='REPLAY-CPU 999.00 0.00 0\n'],['truncated-diagnostic',r=>r.observations[1].streams.err.truncated=true],['partial',r=>r.status='partial'],['mixed',r=>r.module.sha256='f'.repeat(64)],['cancelled',r=>r.status='cancelled'],
   ['short',r=>r.rows.pop()],['bad-exit',r=>r.closure.execution.exit.code=1],['bad-eof',r=>r.closure.execution.stdoutEOF=false],
   ['bad-cpu',r=>r.cpu.userMs=-1],['wrong-work',r=>r.rows[0].result.runCalls=5]]){
    const other=structuredClone(receipt);other.unitID='other';other.rows.forEach(v=>v.unitID='other');mutate(other);assert.throws(()=>Unit.aggregate([receipt,other]),name);
  }
  assert.throws(()=>Unit.aggregate([receipt,receipt]),/duplicate/);
  const again=launch('receipt_exists',c=>c.receipt=t.c.receipt);assert.notEqual((await again.done).code,0);
  console.log('PASS aggregate rejects partial/mixed/duplicate/cancelled/invalid closure and CPU');
  if(process.env.REPLAY_UNIT_TEST_REPORT)fs.writeFileSync(process.env.REPLAY_UNIT_TEST_REPORT,JSON.stringify({passed:true,proof,receipt},null,2));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

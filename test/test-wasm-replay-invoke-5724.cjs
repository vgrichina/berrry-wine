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
const tool=process.env.REPLAY_INVOKE_ENTRY || require.resolve('../tools/wasm-replay-invoke.cjs');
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
async function child(args,cwd){
 const p=cp.spawn(engine,args,{cwd,stdio:['ignore','pipe','pipe'],env:{...process.env,TMPDIR:dir}});
 const id=identity(p.pid),chunks={stdout:[],stderr:[]};let exit,signal;
 for(const k of Object.keys(chunks))p[k].on('data',b=>chunks[k].push(b));
 const timer=setTimeout(()=>p.kill('SIGKILL'),12000);
 p.on('exit',(c,s)=>{exit=c;signal=s;});
 return await new Promise((resolve,reject)=>{
  p.on('error',reject);p.on('close',()=>{clearTimeout(timer);const r={exit,signal,pid:id,stdout:Buffer.concat(chunks.stdout).toString(),stderr:Buffer.concat(chunks.stderr).toString(),stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded,identityAbsent:!alive(id)};
   proof.push(r);assert(r.stdoutEOF&&r.stderrEOF&&r.identityAbsent);resolve(r);
  });
 });
}
const origin=path.join(dir,'eval origin $() `literal`');fs.mkdirSync(origin);
const configDir=path.join(dir,'configs');fs.mkdirSync(configDir);
for(const name of ['case.wasm','case.warp','case.wasnap'])fs.renameSync(path.join(dir,name),path.join(configDir,name));
const helper=require.resolve('../tools/wasm-replay-unit.cjs');
async function launch(name,change=()=>{},manifestChange=()=>{}){
 const c={...structuredClone(base),unitID:name,deadlineMs:Date.now()+10000,receipt:name+'.receipt.json'};
 for(const k of ['module','warp','wasnap'])c[k].path=path.basename(c[k].path);
 change(c);
 const configPath=path.join(configDir,name+'.config.json');fs.writeFileSync(configPath,JSON.stringify(c));
 const m={schema:1,helper:{path:helper,sha256:sha(fs.readFileSync(helper))},config:{path:path.relative(dir,configPath),sha256:sha(fs.readFileSync(configPath))}};
 manifestChange(m,configPath);
 const file=path.join(dir,name+'.invocation.json');fs.writeFileSync(file,JSON.stringify(m));
 return {c:{...c,receipt:path.join('configs',c.receipt)},r:await child([tool,file,sha(fs.readFileSync(file))],origin)};
}
(async()=>{try{
 // Actual eval's require origin remains origin, although chdir points at repo.
 const old=await child(['-e',"process.chdir(process.argv[1]);require('./tools/wasm-replay-unit.cjs')",path.dirname(path.dirname(helper))],origin);
 assert.notEqual(old.exit,0);assert.match(old.stderr,/MODULE_NOT_FOUND/);assert.match(old.stderr,/eval origin/);
 console.log('PASS causal old eval/chdir RED');
 const success=await launch('fixed');assert.equal(success.r.exit,0,success.r.stderr);
 const r=JSON.parse(fs.readFileSync(path.join(dir,success.c.receipt)));
 assert.equal(Unit.aggregate([r]).units,1);assert.equal(r.engine.sha256,base.engine.sha256);
 assert.equal(r.module.sha256,base.module.sha256);assert.equal(r.module.path,path.join(configDir,'case.wasm'));
 assert.equal(JSON.parse(success.r.stdout).receipt,path.join(dir,success.c.receipt));
 console.log('PASS pinned actual helper/config/ELF engine from foreign cwd, config-relative inputs/receipt');
 for(const mode of ['exit','row']){
  const preload=path.join(dir,mode+'.cjs');fs.writeFileSync(preload,mode==='exit'?"process.stdout.write('authored out\\n');process.stderr.write('authored err\\n');process.exit(9)":"process.stderr.write('authored warning\\n');const log=console.log;console.log=s=>log(s.replace('REPLAY-UNIT ','INVALID '))");
  const {c,r}=await launch('failure_'+mode,c=>c.engine.args=['--require',preload]);
  assert.notEqual(r.exit,0);assert(!fs.existsSync(path.join(dir,c.receipt)));
  const obs=JSON.parse(r.stderr.slice(r.stderr.indexOf('observations: ')+14).trim().split('\n    at ')[0]);
  const o=obs.at(-1);assert(o.closure.stdoutEOF&&o.closure.stderrEOF);assert.match(o.stderr,/authored/);
  if(mode==='exit'){assert.equal(o.closure.exit.code,9);assert.equal(o.stdout,'authored out\n');}
  else {assert.equal(o.closure.exit.code,0);assert.match(o.stdout,/INVALID /);}
  console.log('PASS preserved '+mode+' failure, separate streams, inner and outer EOF, no receipt');
 }
 for(const mode of ['missing-helper','wrong-helper','missing-config','wrong-config','relative-helper','wrong-engine']){
  const {c,r}=await launch(mode,c=>{if(mode==='wrong-engine')c.engine.sha256='0'.repeat(64);},(m,p)=>{
   if(mode==='missing-helper')m.helper.path=path.join(dir,'absent.cjs');
   if(mode==='wrong-helper')m.helper.sha256='0'.repeat(64);
   if(mode==='relative-helper')m.helper.path='helper.cjs';
   if(mode==='missing-config')m.config.path='absent.json';
   if(mode==='wrong-config')fs.appendFileSync(p,' ');
  });assert.notEqual(r.exit,0);assert(!fs.existsSync(path.join(dir,c.receipt)));console.log('PASS fail closed '+mode);
 }
 const missing=await child([tool,path.join(dir,'missing.json'),'0'.repeat(64)],origin);assert.notEqual(missing.exit,0);
 const wrong=await child([tool,path.join(dir,'fixed.invocation.json'),'0'.repeat(64)],origin);assert.notEqual(wrong.exit,0);
 console.log('PASS missing/wrong invocation config');
 if(process.env.REPLAY_INVOKE_REPORT)fs.writeFileSync(process.env.REPLAY_INVOKE_REPORT,JSON.stringify({passed:true,helperSHA256:sha(fs.readFileSync(helper)),entrySHA256:sha(fs.readFileSync(tool)),proof},null,2));
}finally{fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});

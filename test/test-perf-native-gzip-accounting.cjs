'use strict';
// Real OS counter/custody and gzip pipes; tiny authored fixture. These are
// correctness checks, never quiet performance numbers or game qualification.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {compile}=require('../tools/watx.js'),{gexport}=require('../tools/wasm-replay/gexport.js');
const R=require('../tools/wasm-replay/record.js'),A=require('../tools/wasm-replay/native-accounting.cjs');
const {runNative}=require('../tools/wasm-replay/gzip-native.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-native-accounting-'));
async function main(){
  const wasm=gexport(Buffer.from(compile('(import "host" "memory" (memory 1 1 shared)) (global $n (mut i32) (i32.const 0)) (func (export "run") (effects) (result i32) (global.get $n))',new Map(),{mode:'production'}).wasmBinary)).bytes;
  const memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true}),log=path.join(root,'tiny.warp.gz');
  const r=R.create({file:log,wasmBytes:wasm,memory,maxPages:1,from:1,to:2,compression:'gzip',outputBudget:1048576,segmentBytes:1024,sync:'all',scanThreads:0});
  const i=r.instantiate(new WebAssembly.Module(wasm),{host:{memory}});r.mark(1,1);i.exports.run();r.mark(1,2);r.finish();assert(!r.report().error);
  const count=JSON.parse(fs.readFileSync(log+'.transport.json')).segments.length;
  const protocol=`const fs=require('fs');function line(){let s='',b=Buffer.alloc(1);while(fs.readSync(0,b,0,1,null)){if(b[0]===10)return s;s+=b;}throw Error('EOF');}
for(let n=0;n<${count};n++){console.log('WARP-GZIP-SEG '+n);const h=line();if(!h.startsWith('WARP-GZIP '+n+' '))throw Error('header');while(!line().startsWith('WARP-GZIP-END ')){};}console.log('WARP-GZIP-DONE');`;
  const result=await runNative({log,executable:process.execPath,args:['-e',`const {Worker}=require('worker_threads');const w=new Worker('let n=0;for(let i=0;i<20000000;i++)n+=Math.sqrt(i);',{eval:true});w.on('exit',()=>{${protocol}});`],timeoutMs:10000});
  assert.equal(result.error,null,JSON.stringify(result));assert(result.cpu.userMicroseconds>0);assert(result.cpu.systemMicroseconds>=0);
  assert.equal(result.custody.identity.realpath,fs.realpathSync(process.execPath));assert.notEqual(result.custody.enginePid,process.pid);
  assert.deepEqual(A.accept(result.stderr,result.closure,result.custody),result.cpu);
  for(const edit of [c=>c.observations=0,c=>c.descendants=[1],c=>c.identityUnchanged=false,c=>c.target='transport-host-and-native-shell',c=>c.leaked=true]){
    const c=structuredClone(result.custody);edit(c);assert.throws(()=>A.accept(result.stderr,result.closure,c));
  }
  assert.throws(()=>A.accept('CPURUN 0 123 0\n',result.closure,result.custody));
  assert.throws(()=>A.accept(result.stderr+'CPURUN 1 2 0\n',result.closure,result.custody));
  assert.throws(()=>A.accept(result.stderr,{...result.closure,code:7},result.custody));
  const largeProof=await runNative({log,executable:process.execPath,args:['-e',protocol+"console.log('p'.repeat(2*1024*1024));"],timeoutMs:10000});
  assert.equal(largeProof.error,null);assert(largeProof.stdout.length>2*1024*1024);
  const overflow=await runNative({log,executable:process.execPath,args:['-e',"console.log('p'.repeat(5*1024*1024));setInterval(()=>{},1000);"],timeoutMs:10000});
  assert.match(overflow.error,/stdout limit/);assert(overflow.closure.stdoutEOF&&overflow.closure.stderrEOF);
  const descendant=await runNative({log,executable:process.execPath,args:['-e',"require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'inherit'});setInterval(()=>{},1000);"],timeoutMs:3000});
  assert(descendant.error);assert(descendant.custody.descendants.length>0);assert(descendant.closure.stdoutEOF&&descendant.closure.stderrEOF);
  const wrapper=path.join(root,'wrapper');fs.writeFileSync(wrapper,'#!/bin/sh\nexec '+process.execPath+' "$@"\n',{mode:0o700});
  await assert.rejects(runNative({log,executable:wrapper,args:[]}),/actual ELF/);
  console.log('PASS actual wait4 engine/all-thread accounting, distinct transport PID, raw counters, descendant and wrapper rejection');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));

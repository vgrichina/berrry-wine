'use strict';
// Harmless authored Win32 fixture: eleven sleeping guest threads plus main.
// This executes the actual CLI, snapshot container and recorder. Run under the
// global weighted emulator locks; --out-dir retains evidence outside Git.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const C=require('../tools/heroes3-checkpoint-capture.cjs');
const {makePe}=require('../tools/snapshot-harness-fixtures');
const {startControlSession}=require('./control-session');
async function main(){
 const arg=process.argv.find(x=>x.startsWith('--out-dir='));
 const dir=arg?path.resolve(arg.slice(10)):fs.mkdtempSync(path.join(os.tmpdir(),'h3-boundary-test-'));
 fs.mkdirSync(dir,{recursive:true});
 const exe=dir+'/sleepers.exe',snap=dir+'/checkpoint.wasnap',warp=dir+'/capture.warp';
 const code=[];for(let i=0;i<11;i++)code.push(0x6a,0,0x6a,0,0x6a,0,0x68,0,0x23,0x40,0,0x6a,0,0x6a,0,0xff,0x15,0,0x19,0x40,0);
 code.push(0x6a,10,0xff,0x15,4,0x19,0x40,0,0xeb,0xf6);
 fs.writeFileSync(exe,makePe(['CreateThread','Sleep'],Buffer.from(code),[[0x2300,Buffer.from([0x6a,10,0xff,0x15,4,0x19,0x40,0,0xeb,0xf6])]]));
 const wasm=process.argv.find(x=>x.startsWith('--wasm='));
 const common=['test/run.js','--exe='+exe,'--no-build','--quiet-api','--quiet-blocks','--control-stdin','--frozen','--snapshot-control','--batch-size=2000','--tick-ms-per-batch=100','--max-seconds=60','--max-batches=100',...(wasm?[wasm]:[])];
 async function scope(name,extra,work){
  const s=startControlSession([...common,...extra],{ackTimeoutMs:30000,idPrefix:name+'-',outputTailBytes:2000000,maxLineBytes:2000000});
  let eof1=false,eof2=false;s.child.stdout.once('end',()=>eof1=true);s.child.stderr.once('end',()=>eof2=true);
  const timer=setTimeout(()=>s.child.kill('SIGKILL'),70000);
  try {const value=await work(s);assert.equal(await s.quit(),0,s.output());assert(eof1&&eof2);return value;}
  catch(e){s.child.kill('SIGTERM');await s.exited;throw e;}
  finally{clearTimeout(timer);fs.writeFileSync(dir+'/'+name+'.log',s.output());}
 }
 const checkpoint=await scope('save',[],async s=>{
   await s.step(2);const before=await s.send({action:'ping'});
   const saved=await C.saveCheckpoint(c=>s.send(c),snap);
   assert.equal(saved.batch,before.batch+1,'regression: control save happens one boundary after frozen ACK');
   assert.throws(()=>C.captureArguments({...saved,batch:before.batch},warp,3),/returned saved batch/);
   return saved;
 });
 const proof=await scope('capture',C.captureArguments(checkpoint,warp,3),async s=>{
   await s.step(3);return C.closedCapture(warp,s.child.pid,checkpoint,3,12);
 });
 fs.writeFileSync(dir+'/proof.json',JSON.stringify({pass:true,checkpoint,proof},null,2));
 console.log('PASS actual CLI checkpoint equals first captured boundary, twelve instances, BOTH memory/globals endpoints, END writer closed BEFORE quit '+dir);
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={main};

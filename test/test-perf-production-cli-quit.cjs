'use strict';
// Actual production caller paths, using a tiny authored PE, never game media.
// The caller supplies the finite supervisor and weighted emulator slot.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..');
const {makePe}=require('../tools/snapshot-harness-fixtures.js');
function makeFixturePe(nativeExit=false){
const pe=makePe({'kernel32.dll':['GetTickCount','Sleep','ExitProcess'],
  'user32.dll':['GetDC','ReleaseDC'],'gdi32.dll':['SetPixel']},Buffer.from([
  0x6a,0,0xff,0x15,0x10,0x19,0x40,0x00,0x89,0xc3,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,
  0xff,0x15,0x00,0x19,0x40,0x00,0xa3,0x04,0x30,0x40,0x00,
  0x68,0xff,0,0,0,0x6a,1,0x6a,1,0x53,0xff,0x15,0x1c,0x19,0x40,0x00,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00, // Sleep before END
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,0xeb,0xf6 // Sleep forever; no ExitProcess
]),[]);
  // makePe's historical 40-byte directory covers at most two live DLLs.
  // This fixture has three descriptors plus the null descriptor. Keep the
  // correction local: the production loader must reject the malformed image.
  const optional=pe.readUInt32LE(0x3c)+24;
  pe.writeUInt32LE(4*20,optional+108);
  if(nativeExit){const at=pe.lastIndexOf(Buffer.from([0x6a,0,0xff,0x15,0x04,0x19,0x40,0,0xeb,0xf6]));assert.ok(at>0);pe[at+4]=8;}
  return pe;
}
function makeFixtureRoot(){
  // A run's evidence TMPDIR can exceed sockaddr_un's path limit. Desktop
  // workers need a short private disk directory, inherited by the record child.
  return fs.mkdtempSync(path.join(process.platform==='win32'?os.tmpdir():'/tmp','perf-cli-quit-'));
}
function retainFixtureRun(directory,name,result,details,fixture){
  const out=path.join(directory,name);fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'stdout.log'),result.stdout||'');
  fs.writeFileSync(path.join(out,'stderr.log'),result.stderr||'');
  fs.writeFileSync(path.join(out,'spawn.json'),JSON.stringify({...details,status:result.status,signal:result.signal,
    error:result.error?{message:result.error.message,code:result.error.code}:null},null,2));
  // Keep the last completed lifecycle stage before the private root is removed.
  for(const file of ['invocation.json','source-state.json','original/closure.json','record/closure.json',
    'original/evidence/original.json','record/evidence/original.json','record-child.closure.json','recipe.json']){
    const source=path.join(fixture,file);if(!fs.existsSync(source))continue;
    const target=path.join(out,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(source,target);
  }
}
function main(){
const root=makeFixtureRoot();
const evidenceArg=process.argv.find(a=>a.startsWith('--evidence-dir='));
const evidence=evidenceArg?path.resolve(evidenceArg.slice(15)):null;
const wasmArg=process.argv.find(a=>a.startsWith('--wasm='));
const wasm=wasmArg?path.resolve(wasmArg.slice(7)):path.join(repo,'build/wine-assembly.wasm');
const commitArg=process.argv.find(a=>a.startsWith('--commit='));
const commit=commitArg?commitArg.slice(9):cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(commit,/^[a-f0-9]{40}$/);
const pe=makeFixturePe();
const exe=path.join(root,'authored.exe');fs.writeFileSync(exe,pe);
function run(name){const dir=path.join(root,name);fs.mkdirSync(dir);
  const nativeExit=name==='guest'||name==='post-window';
  const guestExe=path.join(dir,'guest.exe');const bytes=makeFixturePe(nativeExit);
  fs.writeFileSync(guestExe,bytes);
  const config={directory:path.join(dir,'fixture'),app:'fixture',commit,
    reviewedBy:'AUTHORED CLI CLOSURE TEST ONLY',authoredFixture:true,startBatch:1,endBatch:2,timeoutMs:1000,
    recordTimeoutMs:60000,engines:{d8:path.join(root,'absent-native-test-engine')},...(name==='bound'||nativeExit?{}:{quitBatch:3})};
  const file=path.join(dir,'config.json');fs.writeFileSync(file,JSON.stringify(config));
  const preload=path.join(dir,'negative-control.cjs');
  const injection=name==='post-window'?'const top=api.top;api.top=batch=>{top(batch);if(batch===2){const instance=api.instantiate(new WebAssembly.Module(Buffer.from([0,97,115,109,1,0,0,0])),{});require("node:assert/strict").deepEqual(Object.keys(instance.exports),[]);}};':name==='missing'?'api.acknowledgeQuit=()=>{};':name==='input'?
    'const ack=api.acknowledgeQuit;api.acknowledgeQuit=x=>ack({...x,inputSpec:x.inputSpec+",4:stop"});':name==='signal'?
    'const complete=api.complete;api.complete=x=>complete({...x,terminationSignal:"SIGTERM"});':'';
  fs.writeFileSync(preload,`const p=require(${JSON.stringify(path.join(repo,'tools/perf-production-runner.cjs'))});const configure=p.configure;p.configure=args=>{const api=configure(args);if(api){${injection}}return api;};`);
  const args=['--require',preload,path.join(repo,'test/run.js'),'--exe='+guestExe,'--no-build','--wasm='+wasm,
    '--clock=batch','--tick-ms-per-batch=10000','--live-present','--screen=8x8','--batch-size=1000',
    '--max-batches=5','--max-seconds=45','--quiet-api','--quiet-blocks','--perf-original='+file,
    ...(name==='bound'||nativeExit?[]:['--input='+(name==='held'?'2:keydown:65,':'')+'3:stop'])];
  const env={...process.env,TMPDIR:root};for(const key of ['WINE_PROCESS_DESKTOP','WINE_PROCESS_DESKTOP_CLAIM','WINE_PROCESS_DESKTOP_OBSERVE'])delete env[key];
  const started=Date.now();
  const r=cp.spawnSync(process.execPath,args,{cwd:repo,env,timeout:60000,maxBuffer:2*1024*1024});
  if(evidence||r.error)retainFixtureRun(evidence||path.join(repo,'scratch/runs','cli-quit-failure-'+process.pid),name,r,
    {startedAt:new Date(started).toISOString(),elapsedMs:Date.now()-started,args},config.directory);
  assert.ifError(r.error);assert.equal(r.signal,null);assert.equal(r.status,1);
  const read=p=>JSON.parse(fs.readFileSync(path.join(config.directory,p)));
  if(name==='positive'||name==='guest'||name==='post-window'){
    assert.match(r.stderr.toString(),/ENOENT.*absent-native-test-engine/);
    for(const mode of ['original','record']){const c=read(mode+'/closure.json');
      assert.equal(c.normalExit,nativeExit);assert.equal(c.inputsReleased,true);
      if(nativeExit){assert.equal(c.exitCode,0);assert.equal(c.cliQuit,undefined);}
      else {assert.equal(c.terminationSignal,null);assert.equal(c.exitCode,null); // No invented guest ExitProcess status.
        assert.equal(c.cliQuit.kind,'acknowledged-scheduled-cli-quit');assert.equal(c.cliQuit.batch,3);assert.equal(c.cliQuit.acknowledged,true);}}
    const a=read('original/evidence/original.json'),b=read('record/evidence/original.json');
    for(const key of ['endpoints','crossings','inputCoverage'])assert.deepEqual(a[key],b[key]);
    assert.equal(a.endpoints[0].memoryBytes,536870912);
    assert.equal(read('recipe.json').replayTransport.maxSegmentBytes,
      require('../tools/wasm-replay/gzip-reader.cjs').DEFAULT_MAX_SEGMENT_BYTES);
    const child=read('record-child.closure.json');assert.equal(child.code,0);assert.equal(child.signal,null);
    assert.deepEqual(child.nodeArgs.slice(0,2),['--require',preload]);
  }else{
    assert.match(r.stderr.toString(),name==='input'?/CLI Quit acknowledgment/:/normal guest exit or acknowledged CLI Quit/);
    assert.equal(fs.existsSync(path.join(config.directory,'original/closure.json')),false);
    assert.equal(fs.existsSync(path.join(config.directory,'record')),false);
  }
  console.log('PASS actual production CLI '+name);
}
try{for(const name of process.argv.includes('--native-exit-only')?['guest','post-window']:['positive','guest','post-window','missing','input','signal','held','bound'])run(name);}
finally{fs.rmSync(root,{recursive:true,force:true});}
}
module.exports={makeFixturePe,makeFixtureRoot,retainFixtureRun};
if(require.main===module)main();

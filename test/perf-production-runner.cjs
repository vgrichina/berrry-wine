'use strict';
// Small authored PE through the maintained production CLI. No original media.
// The caller owns finite weighted slots, disk guard and detached supervision.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict');
const {configure}=require('../tools/perf-production-runner.cjs');
const out=process.argv.find(a=>a.startsWith('--out='));
assert.ok(out,'--out=NEW-directory required');
const root=path.resolve(out.slice(6));fs.mkdirSync(root);
const expectTimeout=process.argv.includes('--expect-native-timeout');
const expectCleanSource=process.argv.includes('--expect-clean-source');
const nativeTimeout=Number(process.argv.find(a=>a.startsWith('--native-timeout-ms='))?.split('=')[1]||900000);
assert(Number.isSafeInteger(nativeTimeout)&&nativeTimeout>0&&nativeTimeout<=900000);
assert(!expectTimeout||nativeTimeout<=1000);
const config={directory:path.join(root,'authored_production_gdi'),startBatch:1,endBatch:2,timeoutMs:nativeTimeout,recordTimeoutMs:900000,
  app:'authored_production_gdi',commit:cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  reviewedBy:'authored PE production integration test; no original game corpus credit',authoredFixture:true,
  engines:{d8:process.env.WARP_D8,sm:process.env.WARP_SM},
  ...(process.env.PERF_MEMORY_READER ? {memoryReader:JSON.parse(process.env.PERF_MEMORY_READER)} : {})};
const configFile=path.join(root,'config.json');fs.writeFileSync(configFile,JSON.stringify(config,null,2));
const baseArgs=['--no-build','--wasm='+path.resolve('build/wine-assembly.wasm'),'--clock=batch','--tick-ms-per-batch=10000',
  '--live-present','--screen=8x8','--batch-size=1000','--max-batches=5','--max-seconds=300','--quiet-api','--quiet-blocks'];
for(const flag of ['--threads','--real-ticks','--replay-sync=exports','--control-stdin','--snapshot-control','--gdi-display-audit']){
  assert.throws(()=>configure([...baseArgs,flag,'--perf-original='+configFile]),/cooperative hermetic/);
}
const {makePe}=require('../tools/snapshot-harness-fixtures.js');
const pe=makePe({'kernel32.dll':['GetTickCount','Sleep','ExitProcess'],
  'user32.dll':['GetDC','ReleaseDC'],'gdi32.dll':['SetPixel']},Buffer.from([
  0x6a,0,0xff,0x15,0x10,0x19,0x40,0x00, // GetDC(NULL)
  0x89,0xc3,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00, // boot Sleep(0)
  0xff,0x15,0x00,0x19,0x40,0x00,         // GetTickCount
  0xa3,0x04,0x30,0x40,0x00,
  0x68,0xff,0,0,0,0x6a,1,0x6a,1,0x53,
  0xff,0x15,0x1c,0x19,0x40,0x00,         // SetPixel(HDC,1,1,red)
  0xa3,0x00,0x30,0x40,0x00,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00, // Sleep before sealed END
  0x53,0x6a,0,0xff,0x15,0x14,0x19,0x40,0x00,
  0x6a,0,0xff,0x15,0x08,0x19,0x40,0x00, // ReleaseDC, normal ExitProcess
  0xeb,0xfe]),[]);
const exe=path.join(root,'authored.exe');fs.writeFileSync(exe,pe);
const args=['test/run.js','--exe='+exe,...baseArgs,'--perf-original='+configFile];
fs.writeFileSync(path.join(root,'command.json'),JSON.stringify([process.execPath,...args],null,2));
// This test is intentionally a real run.js process. The live original
// capability is created, retained and consumed there, never in this test.
const env={...process.env};
for(const name of ['WINE_PROCESS_DESKTOP','WINE_PROCESS_DESKTOP_CLAIM','WINE_PROCESS_DESKTOP_OBSERVE'])delete env[name];
const child=cp.spawn(process.execPath,args,{stdio:['ignore','pipe','pipe'],env});
let errors='';child.stdout.pipe(process.stdout,{end:false});child.stderr.on('data',b=>{errors=(errors+b).slice(-65536);});child.stderr.pipe(process.stderr,{end:false});
child.once('error',e=>{throw e;});
child.once('close',(code,signal)=>{
  assert.equal(signal,null);
  if(expectCleanSource){
    assert.equal(JSON.parse(fs.readFileSync(path.join(config.directory,'source-state.json'))).patch,null);
    assert.equal(fs.existsSync(path.join(config.directory,'source.patch')),false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(config.directory,'recipe.json'))).sourcePatch,null);
    assert.equal(JSON.parse(fs.readFileSync(path.join(config.directory,'capture.json'))).sourcePatchSha256,null);
  }
  if(expectTimeout){
    assert.equal(code,1);assert.match(errors,/native closure: gzip native deadline/);
    const a=JSON.parse(fs.readFileSync(path.join(config.directory,'original/evidence/original.json')));
    const b=JSON.parse(fs.readFileSync(path.join(config.directory,'record/evidence/original.json')));
    for(const k of ['endpoints','crossings','inputCoverage'])assert.deepEqual(a[k],b[k]);
    for(const mode of ['original','record'])assert.deepEqual(JSON.parse(fs.readFileSync(path.join(config.directory,mode,'closure.json'))),{normalExit:true,exitCode:0,inputsReleased:true,observationFinished:true});
    assert(a.producer.sources.some(p=>p.path.endsWith('/tools/wasm-replay/record.js')));
    const command=JSON.parse(JSON.parse(fs.readFileSync(path.join(config.directory,'capture.json'))).captureCommand);
    assert(command[1].endsWith('/test/run.js'));assert(!command.some(a=>a.startsWith('--snapshot-save=')));
    assert(!fs.existsSync(path.join(config.directory,'projection.json')));
    fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({productionRunner:true,authoredPE:true,originalGame:false,normalGuestExits:2,expectedNativeDeadline:true,recordingProducerSourcePinned:true,commandIdentity:true,bothNative:false,projection:false,cpu:null,fps:null},null,2));
    console.log('PASS production original/record identity + EXPECTED native deadline; no qualification');return;
  }
  assert.equal(code,0);
  const sourceState=JSON.parse(fs.readFileSync(path.join(config.directory,'source-state.json')));
  if(sourceState.patch===null){
    assert.equal(fs.existsSync(path.join(config.directory,'source.patch')),false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(config.directory,'recipe.json'))).sourcePatch,null);
    assert.equal(JSON.parse(fs.readFileSync(path.join(config.directory,'capture.json'))).sourcePatchSha256,null);
  }
  const projection=JSON.parse(fs.readFileSync(path.join(config.directory,'projection.json')));
  assert.equal(projection.measurementReady,false);assert.equal(projection.cpu,null);assert.equal(projection.fps,null);
  assert.equal(projection.presentationDenominator.gdiDisplayChanges,1);assert.equal(projection.directXFrameEnds,0);
  assert.deepEqual(projection.native.map(n=>n.engine).sort(),['d8','sm']);
  for(const mode of ['original','record']){
    const closure=JSON.parse(fs.readFileSync(path.join(config.directory,mode,'closure.json')));
    assert.equal(closure.normalExit,true);assert.equal(closure.exitCode,0);assert.equal(closure.inputsReleased,true);
    const o=JSON.parse(fs.readFileSync(path.join(config.directory,mode,'evidence/original.json')));
    assert.ok(o.endpoints.every(e=>e.memoryBytes===536870912));
    assert.ok(o.producer.hostSchema.parts.some(p=>p.id==='run-loop'));
    assert.ok(o.producer.hostSchema.parts.some(p=>p.id==='renderer'));
    assert.equal(o.producer.marks,2);
    // Disk JSON is useful evidence and cannot mint live authority.
    assert.throws(()=>require('../tools/perf-original-observer.cjs').authenticate(o),/live original/);
  }
  fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({productionRunner:true,authoredPE:true,originalGame:false,
    normalGuestExits:2,bothNative:true,qualificationOnly:true,cpu:null,fps:null},null,2));
  console.log('PASS production runner original + separate compressed record + BOTH native + suite projection');
});

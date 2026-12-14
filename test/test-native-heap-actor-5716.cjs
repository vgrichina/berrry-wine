'use strict';
// Source capture only. The original independently authored public heap/CS PE
// is shared with 5700. This test never attempts heap-bearing Worker adoption.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
(async()=>{
  assert(Number(process.versions.node.split('.')[0])>=24,'Node24');
  const dir=process.env.NATIVE_HEAP5700_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'heap-actor5716-'));
  const serial=!process.argv.includes('--parallel');fs.mkdirSync(dir,{recursive:true});
  const files=['lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js','lib/guest-thread-host.js',
    'lib/guest-worker.js','lib/guest-rpc.js','lib/worker-imports.js','lib/thread-manager.js','lib/host-imports.js',
    'test/run.js','src/13-exports.wat','test/helpers/native-shared-heap-snapshot-5700.cjs',
    'test/helpers/native-heap-actor-probe-5716.cjs','test/test-native-shared-heap-snapshot-5700.cjs',
    'test/test-native-heap-actor-5716.cjs','build/wine-assembly.wasm'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
  const before=pins();fs.writeFileSync(path.join(dir,'source-consumption.json'),JSON.stringify(before,null,2));
  const p=spawn(process.execPath,['test/test-native-shared-heap-snapshot-5700.cjs','--capture',...(serial?[]:['--parallel'])],{
    cwd:path.resolve(__dirname,'..'),env:{...process.env,NATIVE_HEAP5700_OUT:dir,NATIVE_HEAP5716_PROBE:'1'},stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
  const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
  fs.writeFileSync(path.join(dir,'actor-test-terminal.json'),JSON.stringify({terminal,stdout,stderr},null,2));
  fs.writeFileSync(path.join(dir,'source-after.json'),JSON.stringify(pins(),null,2));
  assert.deepEqual(pins(),before,'actual consumed source/module pins stable');
  assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
  const rows=fs.readdirSync(path.join(dir,'workers')).flatMap(f=>fs.readFileSync(path.join(dir,'workers',f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  const main=rows.filter(r=>r.type==='heap-main-actor'),native=rows.filter(r=>r.type==='heap-native-actor');
  assert(main.length&&main.every(r=>r.tid===1),'main remains actual TID1');
  assert(native.length&&native.every(r=>r.tid===2&&r.managerTid===2),'native actual context and logical TID2 agree');
  assert.equal(new Set(native.map(r=>r.endpoint)).size,1);assert.equal(new Set(native.map(r=>r.actualWorker)).size,1);
  const registration=rows.find(r=>r.type==='actual-native-registration');assert(registration);
  assert(native.every(r=>r.cpu===registration.exports.writer_cpu_id&&r.row===registration.exports.writer_cpu_row&&
    r.slot===registration.slot&&r.endpoint===registration.endpoint&&r.pid===registration.exports.get_process_id),
    'actual registered instance, physical row, endpoint, process and heap issuer match');
  const negatives=rows.filter(r=>r.type==='heap-negative');assert.equal(negatives.length,11,'actual bound protocol controls');
  assert(negatives.some(r=>r.name==='actual-retired-incarnation'&&r.retirementComplete),'actual retired Worker incarnation');
  assert(negatives.every(r=>r.authorityRequests===0||r.authorityRejected));
  console.log('PASS native issuing heap actor '+(serial?'serial':'parallel')+' live capture and 11 admission controls; '+dir);
})().catch(e=>{console.error(e);process.exitCode=1;});

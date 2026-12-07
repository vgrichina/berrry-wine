'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const { runControlled, runJoined } = require('../tools/bounded-control-driver.cjs');

const fixture = `
const mode=process.argv[1];
if(mode==='early-eof') { process.stdout.end(); setInterval(()=>{},1000); }
else if(mode==='exit') { process.exitCode=7; }
else {
const readline=require('node:readline').createInterface({input:process.stdin});
let held=false;
readline.on('line',line=>{ const q=JSON.parse(line);
 if(q.action==='pending') { held=true; return; }
 if(q.action==='noise') process.stderr.write('fixture-output');
 if(q.action==='big-noise') process.stderr.write('x'.repeat(2048));
 const value=q.action==='large'?{text:'x'.repeat(9000)}:q.action==='quit'?{quitting:true}:q.action==='state'?{held}: {pong:true};
 process.stdout.write('[ctl] '+JSON.stringify({id:q.id,ok:true,value})+'\\n');
 if(q.action==='quit') { readline.close(); process.stdin.destroy(); }
});
}
`;

(async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bounded-control-test-'));
  let count = 0;
  async function run(mode, callback, options = {}) {
    const result = await runControlled({ args: ['-e', fixture, mode],
      directory: path.join(directory, String(++count)), timeoutMs: 2000,
      ackTimeoutMs: 300, graceMs: 50, ...options }, callback);
    assert(result.pipes.every(p => p.eof), JSON.stringify(result));
    assert.throws(() => process.kill(result.close.pid, 0), { code: 'ESRCH' });
    for (const pipe of result.pipes.filter(p => p.gzipFinished)) {
      assert(pipe.fsynced);
      zlib.gunzipSync(fs.readFileSync(path.join(directory, String(count), pipe.name + '.gz')));
    }
    return result;
  }
  const good = await run('good', async ({send}) => {
    assert.deepEqual(await send({action:'state'}), {held:false});
    return 'normal';
  });
  assert(good.pass); assert.equal(good.value, 'normal');
  const controller = await run('good', async () => { throw Error('authored controller exception'); });
  assert(!controller.pass); assert.match(controller.error, /authored controller exception/);
  const pending = await run('good', async ({send}) => send({action:'pending'}));
  assert(!pending.pass); assert.match(pending.error, /ACK deadline/);
  const early = await run('early-eof', async ({send}) => send({action:'ping'}));
  assert(!early.pass); assert.match(early.error, /ACK deadline|EOF/);
  const exit = await run('exit', async ({send}) => send({action:'ping'}));
  assert(!exit.pass); assert.equal(exit.close.code, 7);
  const timeout = await run('good', async () => new Promise(()=>{}), {timeoutMs:100});
  assert(!timeout.pass); assert.match(timeout.error, /total deadline/);
  const ac = new AbortController();
  const cancel = await run('good', async ({send}) => {
    await send({action:'ping'}); ac.abort(); return new Promise(()=>{});
  }, {signal:ac.signal});
  assert(!cancel.pass); assert.match(cancel.error, /parent cancellation/);
  const budget = await run('good', async ({send}) => {
    await send({action:'noise'}); return new Promise(()=>{});
  }, {
    reserve() { throw Error('authored budget failure'); }
  });
  assert(!budget.pass); assert.match(budget.error, /authored budget failure/);
  assert(budget.pipes.some(p => !p.gzipFinished));
  const oversized = await run('good', async ({send}) => send({action:'ping',text:'x'.repeat(9000)}));
  assert(!oversized.pass); assert.match(oversized.error, /request size limit/);
  const largeReply=await run('good',async({send})=>send({action:'large'}));
  assert(!largeReply.pass);assert.match(largeReply.error,/stdout line exceeded/);
  const logLimit=await run('good',async({send})=>send({action:'big-noise'}),{maxLogBytes:1024});
  assert(!logLimit.pass);assert.match(logLimit.error,/log input limit/);
  const blocked=await run('good',async()=>{
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100);
  },{timeoutMs:50});
  assert(!blocked.pass);assert.match(blocked.error,/total deadline/);
  assert.equal(blocked.quitAcknowledged,false);
  const serialization=await run('good',async({send})=>send({action:'ping',get stalled(){
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100);return true;
  }}),{timeoutMs:50});
  assert(!serialization.pass);assert.match(serialization.error,/total deadline/);
  assert(!serialization.diagnosticTail.includes('[ctl]'));
  const concurrent=await run('good',async({send})=>Promise.all([send({action:'pending'}),send({action:'ping'})]));
  assert(!concurrent.pass);assert.match(concurrent.error,/already pending/);

  // Exact old orchestration pattern: rejected drains are observed only in a
  // later close callback. Node exits 1 before that callback can join them.
  const old = cp.spawnSync(process.execPath, ['-e', `
    const {PassThrough,Transform}=require('node:stream');
    const {pipeline}=require('node:stream/promises');
    const cp=require('node:child_process'),fs=require('node:fs'),z=require('node:zlib');
    const child=cp.spawn(process.execPath,['-e','setTimeout(()=>{},100)'],{stdio:'ignore'});
    console.log(child.pid);
    const source=new PassThrough(),gzip=z.createGzip();let charges=0;
    const charge=new Transform({transform(b,e,cb){cb(++charges===1?null:Error('authored stream reservation'),b);}});
    const drains=[pipeline(source,gzip,charge,fs.createWriteStream(process.argv[1]))];
    child.on('close',()=>Promise.allSettled(drains).then(()=>console.log('JOINED')));
    source.write('authored output');gzip.flush();
  `, path.join(directory,'old-unfinished.gz')], {encoding:'utf8',timeout:2000});
  assert.equal(old.status, 1); assert.match(old.stderr, /authored stream reservation/);
  assert(!old.stdout.includes('JOINED'));
  assert.throws(() => zlib.gunzipSync(fs.readFileSync(path.join(directory,'old-unfinished.gz'))));
  await new Promise(resolve => setTimeout(resolve,200));
  assert.throws(() => process.kill(Number(old.stdout.trim()),0), {code:'ESRCH'});
  // Actual outer native scope joins the inner child and delayed inherited
  // pipe writers, rather than equating exit with completed output.
  const nativeRun=path.join(directory,'native'), now=Date.now()/1000;
  const outer=await runJoined({directory:path.join(directory,'outer'),timeoutMs:5000,
    args:[path.join(__dirname,'../tools/native-supervise.cjs'),nativeRun,String(now+3),String(now+4),'--grace=0.1','--',process.execPath,'-e',
      `require('node:child_process').spawn(process.execPath,['-e',"setTimeout(()=>{process.stdout.write('delayed');process.stderr.write('stderr');},100)"],{stdio:['ignore',1,2]});` ]});
  assert(outer.pass,JSON.stringify(outer));assert.equal(outer.quitAcknowledged,null);
  const receipt=JSON.parse(fs.readFileSync(path.join(nativeRun,'receipt.json')));
  assert.equal(receipt.leaked,false);
  for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
  assert(outer.pipes.every(p=>p.eof&&p.gzipFinished&&p.fsynced));
  const failing=await runJoined({directory:path.join(directory,'nonzero'),timeoutMs:2000,
    args:['-e',"process.stderr.write('authored native failure');process.exitCode=7"]});
  assert(!failing.pass);assert.equal(failing.close.code,7);
  assert.match(failing.diagnosticTail,/authored native failure/);
  assert.match(failing.error,/exited 7/);
  assert(failing.pipes.every(p=>p.eof&&p.gzipFinished&&p.fsynced));
  const cancellationFile=path.join(directory,'cancel-receipt.json');
  const controllerCode=`
    const fs=require('node:fs');
    const {runControlled}=require(${JSON.stringify(path.join(__dirname,'../tools/bounded-control-driver.cjs'))});
    runControlled({args:['-e',${JSON.stringify(fixture)},'good'],directory:${JSON.stringify(path.join(directory,'cancel-child'))},timeoutMs:10000,ackTimeoutMs:5000,graceMs:100},async({send})=>send({action:'pending'})).then(r=>{
      fs.writeFileSync(${JSON.stringify(cancellationFile)},JSON.stringify(r));
      const fd=fs.openSync(${JSON.stringify(cancellationFile)},'r');fs.fsyncSync(fd);fs.closeSync(fd);
      process.exitCode=r.pass?0:1;
    });`;
  const until=Date.now()/1000, cancelNative=path.join(directory,'cancel-native');
  const parentTimeout=await runJoined({directory:path.join(directory,'parent-timeout'),timeoutMs:5000,
    args:[path.join(__dirname,'../tools/native-supervise.cjs'),cancelNative,String(until+1),String(until+3),'--grace=1','--',process.execPath,'-e',controllerCode]});
  assert(!parentTimeout.pass);
  const cancelled=JSON.parse(fs.readFileSync(cancellationFile));
  assert(!cancelled.pass);assert.match(cancelled.error,/parent cancellation/);
  assert(cancelled.events.some(e=>e.event==='incoming-signal'&&e.signal==='SIGTERM'&&e.sender===null));
  assert(cancelled.pipes.every(p=>p.eof&&p.gzipFinished&&p.fsynced));
  assert.throws(()=>process.kill(cancelled.close.pid,0),{code:'ESRCH'});
  const cancelledNative=JSON.parse(fs.readFileSync(path.join(cancelNative,'receipt.json')));
  assert.equal(cancelledNative.leaked,false);
  for(const pid of cancelledNative.tracked)assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
  console.log('bounded-control-driver: 14 lifecycle cases + unfinished gzip reproduction + native outer joins/nonzero/parent timeout PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });

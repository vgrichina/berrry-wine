'use strict';
// Exercise the real suite entry points after their checked guest initialization.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
if(process.env.TLS5868_CLEANUP_ACTOR){
  const mode=process.env.TLS5868_CLEANUP_ACTOR,semantic=Error('5868:first-fixture-assertion');
  const base=require('./test-startup-dll-tls-5548.cjs'),runtime=base.runtime;
  base.runtime=async function(...args){
    const result=await runtime.apply(this,args);assert(result.e);
    // Acquire the driver's real process-wide heap client/domain before failing.
    assert(require('../lib/thread-manager').ThreadManager.sharedHeapOperation(0,0,0,0,0));
    throw semantic;
  };
  if(mode==='combined'){
    const {ThreadManager}=require('../lib/thread-manager'),retire=ThreadManager.retireNamedEventInfrastructure;
    ThreadManager.retireNamedEventInfrastructure=async function(){await retire.call(this);throw Error('5868:cleanup-after-real-joins');};
  }
  if(mode==='reverted'){
    const Module=require('node:module'),extension=Module._extensions['.js'];
    Module._extensions['.js']=function(m,file){
      if(!/test-(entryless-startup-dll-tls-5640|native-dll-tls-validator-5592)\.cjs$/.test(file))return extension.apply(this,arguments);
      let source=fs.readFileSync(file,'utf8');
      const wrapper="require('./helpers/tls-fixture-cleanup-5864.cjs')";
      const before=file.endsWith('5640.cjs')?wrapper+'(main)':wrapper+'(()=>process.env.TLS5592_CASE?main():suite())';
      const after=file.endsWith('5640.cjs')?'main()':'(process.env.TLS5592_CASE?main():suite())';
      assert.equal(source.split(before).length,2,'exact owned suite-finally hunk');
      return m._compile(source.replace(before,after),file);
    };
  }
  const error=console.error;
  console.error=function(first,...args){
    assert.equal(first,semantic,'the original assertion object survives cleanup');
    fs.writeFileSync(path.join(process.env.EVIDENCE_DIR,'fixture-terminal.json'),JSON.stringify({at:process.hrtime.bigint().toString(),message:first.message,mode}));
    return error.call(this,first,...args);
  };
}
async function main(){
  const os=require('node:os');
  const root=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'tls-cleanup-5868-'));
  for(const driver of ['entryless-startup-dll-tls-5640','native-dll-tls-validator-5592'])for(const mode of ['failure','combined','reverted']){
    const d=path.resolve(root,driver,mode),workers=path.join(d,'workers');fs.mkdirSync(workers,{recursive:true});
    const stat=fs.statfsSync('/home'),available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1]);
    assert(stat.bavail*stat.bsize>1560000000&&available>=2500*1024,'resource floor');
    const slots=require('../tools/emu-slot-runner.cjs').trySlots(2);
    if(!slots){console.log('WAIT75 before guest');process.exitCode=75;return;}
    const now=Date.now()/1000,args=['tools/native-supervise.cjs',path.join(d,'native'),String(now+40),String(now+50),'--grace=2','--',
      process.execPath,'--require',path.resolve(__dirname,'helpers/cli-worker-observer.cjs'),'--require',__filename,path.join(__dirname,'test-'+driver+'.cjs')];
    const p=spawn(process.execPath,args,{env:{...process.env,EVIDENCE_DIR:d,CLI_WORKER_RECEIPTS:workers,TLS5868_CLEANUP_ACTOR:mode,
      ...(driver.includes('5592')?{TLS5592_CASE:'snapshot'}:{})},stdio:['ignore','pipe','pipe',...slots.fds]});
    const token=pid=>{try{const s=fs.readFileSync(`/proc/${pid}/stat`,'utf8');return s.slice(s.lastIndexOf(')')+2).split(' ')[19];}catch{return null;}};
    const start=token(p.pid);
    let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
    let terminal;
    try{terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({pid:p.pid,start,code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});}
    finally{slots.release();}
    fs.writeFileSync(path.join(d,'terminal.json'),JSON.stringify({terminal,args,stdout,stderr},null,2));
    assert.equal(terminal.code,1,stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    assert(start&&token(p.pid)!==start,'actual supervisor PID/start retired after close');
    assert.equal(JSON.parse(fs.readFileSync(path.join(d,'native/receipt.json'))).leaked,false);
    const end=JSON.parse(fs.readFileSync(path.join(d,'fixture-terminal.json')));
    const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
    const created=rows.filter(r=>r.type==='worker-created');assert.equal(created.length,2);
    for(const c of created){
      assert.match(c.label,/^named-event-(client|authority)$/);
      for(const type of ['worker-exit','terminate-joined'])assert.equal(rows.some(r=>r.type===type&&r.pid===c.pid&&r.id===c.id&&BigInt(r.at)<BigInt(end.at)),mode!=='reverted',c.label+' '+type+' before actual fixture terminal');
    }
    console.log('PASS',driver,mode,'first assertion retained; actual service joins',mode!=='reverted');
  }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

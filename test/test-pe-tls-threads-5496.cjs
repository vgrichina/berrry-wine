'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const fixture=require('./helpers/pe-tls-threads-5496.cjs');
const base=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'tls-threads-5496-'));
(async()=>{
  assert.equal(process.versions.node.split('.')[0],'24');
  for(const callbacks of [false,true]){
    const d=path.join(base,callbacks?'callbacks':'static-only');fs.mkdirSync(d,{recursive:true});
    const exe=path.join(d,'TLS5496.EXE');fs.writeFileSync(exe,fixture({callbacks}).bytes);
    const args=['test/run.js','--exe='+exe,'--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),
      '--threads','--threads-serial','--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--trace-api=OutputDebugStringA',
      '--max-seconds=18','--max-batches=1000000','--stuck-after=0'];
    const now=Date.now()/1000,child=spawn(process.execPath,['tools/native-supervise.cjs',path.join(d,'native'),String(now+28),String(now+35),'--grace=2','--',process.execPath,...args],{stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    const terminal=await new Promise(r=>child.on('close',(code,signal)=>r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
    fs.writeFileSync(path.join(d,'stdout.log'),stdout);fs.writeFileSync(path.join(d,'stderr.log'),stderr);fs.writeFileSync(path.join(d,'terminal.json'),JSON.stringify({terminal,args},null,2));
    const receipt=JSON.parse(fs.readFileSync(path.join(d,'native/receipt.json')));assert(!receipt.leaked);assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),/ESRCH/);
    if(process.argv.includes('--baseline-red'))assert.match(stdout,/5496:FAIL:missing-child-block/);
    else {assert.doesNotMatch(stdout+stderr,/5496:FAIL:|CRASH|\[max-seconds\]/);assert.match(stdout,/5496:PASS/);}
    console.log(process.argv.includes('--baseline-red')?'RED reproduced':'PASS',callbacks?'callback lifecycle':'static TLS isolation');
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(base,{recursive:true,force:true});});

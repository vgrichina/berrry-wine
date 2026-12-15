'use strict';
const assert=require('node:assert/strict');
const {startCli}=require('../tools/cli-control-ready.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const source=`const http=require('http');const [port,mode]=process.argv.slice(1);const s=http.createServer((q,r)=>{r.end(JSON.stringify({ok:true,value:{quitting:true}}));if(mode!=='stay')setTimeout(()=>s.close(),25);});
const marker=()=>console.log('[control] listening on http://127.0.0.1:'+port+'/ctl');
if(mode==='exit')process.exit(7);
if(mode==='partial'){process.stdout.write('[control] listening');process.exit(8);}
if(mode==='oversize'){console.log('x'.repeat(70000));setTimeout(()=>{},500);}
if(mode==='never')setInterval(()=>{},1000);
else if(mode==='foreign'){const net=require('net');const c=require('child_process').spawn(process.execPath,['-e',"const s=require('net').createServer();s.listen("+port+",'127.0.0.1',()=>console.log('bound'));setTimeout(()=>s.close(),500);"],{stdio:['ignore','pipe','ignore']});c.stdout.once('data',marker);}
else if(mode==='wrong') {console.log('[control] listening on http://127.0.0.1:1/ctl');setTimeout(()=>{},500);}
else if(mode!=='never')setTimeout(()=>s.listen(+port,'127.0.0.1',()=>{marker();if(mode==='duplicate')marker();}),mode==='delay'?180:0);`;
async function one(mode,options={}){return startCli({args:p=>['-e',source,String(p),mode],startupMs:1000,...options});}
async function stop(c){if(c.child.exitCode===null)c.child.kill();return c.joined;}
(async()=>{
  const c=await one('delay');
  // Literal old ordering: this authored child has not attempted listen yet.
  await assert.rejects(fetch('http://127.0.0.1:'+c.port+'/ctl',{method:'POST',body:'{}'}),e=>e.cause?.code==='ECONNREFUSED');
  let completed=false;const early=c.request({action:'quit'}).then(v=>{completed=true;return v;});
  await delay(50);assert(!completed);assert(!c.identity().socket);await early;assert((await c.joined).stdoutEOF);assert(!c.failure());
  for(const [mode,pattern]of [['never',/deadline/],['exit',/exit|EOF/],['partial',/exit|EOF/],['oversize',/line limit/],['foreign',/not owned/],['wrong',/endpoint/],['duplicate',/duplicate/]]){
    const x=await one(mode,{startupMs:250});await assert.rejects(x.request({action:'state'}),pattern);const first=x.failure();await assert.rejects(x.request({action:'png'}),e=>e===first);await stop(x);
  }
  const abort=new AbortController(),x=await one('never',{signal:abort.signal});abort.abort();await assert.rejects(x.ready,/cancel/);await stop(x);
  const immediate=await one('now');await immediate.request({action:'quit'});assert.equal((await immediate.joined).code,0);
  console.log('PASS delayed/early-command, immediate, never-ready, early-exit, cancel, foreign PID/socket, wrong endpoint, duplicate READY, first error');
})().catch(e=>{console.error(e);process.exitCode=1;});

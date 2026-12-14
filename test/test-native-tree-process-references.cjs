'use strict';
// Actual authored guest family; the observer records public outcomes only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),crypto=require('node:crypto');
const fixture=require('./helpers/native-tree-process-references-pe.cjs');
const root=path.resolve(__dirname,'..'),owned=!process.env.NATIVE_TREE_EVIDENCE;
const dir=process.env.NATIVE_TREE_EVIDENCE||fs.mkdtempSync(path.join(os.tmpdir(),'native-tree-'));
const off=process.env.NATIVE_TREE_OFF==='1',red=process.env.NATIVE_TREE_RED==='1';
async function unrelated(d,pid) {
 const exe=path.join(d,'PROBE.EXE');fs.writeFileSync(exe,fixture({role:'probe',probePid:pid}));
 const now=Date.now()/1000,argv=['tools/native-supervise.cjs',path.join(d,'probe-native'),String(now+12),String(now+18),'--grace=2','--',process.execPath,'test/run.js','--exe='+exe,'--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--max-seconds=5','--trace-api=OutputDebugStringA'];
 const child=spawn(process.execPath,argv,{cwd:root,env:process.env,stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
 const terminal=await new Promise(r=>child.once('close',(code,signal)=>r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
 fs.writeFileSync(path.join(d,'probe.log'),log);fs.writeFileSync(path.join(d,'probe-terminal.json'),JSON.stringify(terminal,null,2));
 const receipt=JSON.parse(fs.readFileSync(path.join(d,'probe-native/receipt.json')));assert.equal(terminal.code,0,log);assert(terminal.stdoutEOF&&terminal.stderrEOF&&!receipt.leaked);for(const hostPid of receipt.tracked)assert.throws(()=>process.kill(hostPid,0),/ESRCH/);
 assert.match(log,/5380:probe:done/);assert.doesNotMatch(log,/5380:probe:FAIL|\[max-seconds\]/);return receipt;
}
async function run(options,index){
 const d=path.join(dir,'case-'+index);fs.mkdirSync(d,{recursive:true});const vfs=path.join(d,'vfs');fs.mkdirSync(vfs);
 const roles=options.family==='parent'?['root','a']:['root','a','b'],hashes={};
 for(const role of roles){const image=fixture({...options,role});if(options.pipe&&role!=='root')fs.writeFileSync(path.join(d,role.toUpperCase()+'.EXE'),image);fs.writeFileSync(path.join(role==='root'?d:vfs,role.toUpperCase()+'.EXE'),image);hashes[role]=crypto.createHash('sha256').update(image).digest('hex');}
 const protocol=path.join(d,'protocol');fs.mkdirSync(protocol);
 const argv=['test/run.js','--exe='+path.join(d,'ROOT.EXE'),'--vfs-tree='+vfs,'--spawn-processes','--no-build',
 '--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),'--quiet-api','--quiet-blocks','--no-audio','--no-renderer',
 '--max-seconds=30','--max-batches=1000000000','--vlan-max-waits=1000000000','--stuck-after=0',
 ...(options.memory?['--child-transport=memory']:[]),...(!off?['--trace-api=OutputDebugStringA','--pipe-child-args=--trace-api=OutputDebugStringA']:[])];
 const now=Date.now()/1000,child=spawn(process.execPath,['tools/native-supervise.cjs',path.join(d,'native'),String(now+48),String(now+58),'--grace=2','--disk-path='+root,'--disk-min-free=1560000000','--',process.execPath,...argv],{cwd:root,env:{...process.env,WINE_COM_PROTOCOL_DIR:protocol},stdio:['ignore','pipe','pipe']});
 let stdout='',stderr='',probe,windowAt;child.stdout.on('data',b=>{
  stdout+=b;
  if(options.isolation&&!probe&&stdout.includes('5380:root:isolation-window')){
   const bits=[...stdout.matchAll(/5380:a:pid-bit:(\d+)/g)].map(m=>Number(m[1]));const pid=bits.reduce((n,bit)=>(n|2**bit)>>>0,0);assert(pid,'public child PID');windowAt=Date.now();
   probe=unrelated(d,pid).then(receipt=>({receipt}),error=>({error:String(error.stack)}));
  }
 });child.stderr.on('data',b=>stderr+=b);
 const terminal=await new Promise(r=>child.once('close',(code,signal)=>r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
 fs.writeFileSync(path.join(d,'stdout.log'),stdout);fs.writeFileSync(path.join(d,'stderr.log'),stderr);
 fs.writeFileSync(path.join(d,'run.json'),JSON.stringify({options,argv,hashes,...terminal},null,2));
 if(options.isolation){assert(probe,'public isolation window');const result=await probe;assert(!result.error,result.error);assert(Date.parse(result.receipt.finishedAt)<=windowAt+4500,'probe finished while original child held on finite wait');}
 const receipt=JSON.parse(fs.readFileSync(path.join(d,'native/receipt.json')));assert.equal(receipt.leaked,false);assert(terminal.stdoutEOF&&terminal.stderrEOF);assert.equal(terminal.code,0,stdout+stderr);
 for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),/ESRCH/);
 const waits=fs.readdirSync(protocol).filter(n=>/^native-child-.*-wait.json$/.test(n)).map(n=>JSON.parse(fs.readFileSync(path.join(protocol,n))));
 assert.equal(waits.length,options.pipe?0:roles.length-1);for(const w of waits)assert(w.closed&&w.actualWait&&w.stdoutEOF&&w.stderrEOF,JSON.stringify(w));
 if(red){assert.match(stdout,/5380:a:FAIL:open:root/);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);}
 else {
  assert.doesNotMatch(stdout+stderr,/5380:.*FAIL:|CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('^\\[Exit\\] code='+(options.ancestorExit?options.code|0:0)+'$','m'));
  if(!off) for(const role of roles)
   assert.match(stdout,new RegExp('5380:'+role+':'+(role==='root'?(options.ancestorExit?'natural-exit':'done'):'natural-exit|5380:'+role+':done')));
 }
 return {options,hashes,markers:stdout.match(/5380:[^\r\n"]+/g)?.sort(),exits:stdout.match(/\[Exit\] code=-?\d+/g)?.sort()};
}
(async()=>{fs.mkdirSync(dir,{recursive:true});const cases=red?[{family:'parent',code:37}]:['parent','siblings','lineage'].flatMap(family=>[0,37,259,0xfedcba98].map(code=>({family,code}))).concat([{family:'lineage',code:259,ancestorExit:true},{family:'lineage',code:0xfedcba98,ancestorExit:true},{family:'parent',code:37,memory:true},{family:'parent',code:259,pipe:true},{family:'parent',code:0xfedcba98,console:true},{family:'lineage',code:37,memory:true},{family:'parent',code:37,isolation:true,pipe:true}]);const results=[];for(let i=0;i<cases.length;i++)if(process.env.NATIVE_TREE_CASE==null||Number(process.env.NATIVE_TREE_CASE)===i)results.push(await run(cases[i],i));fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify({off,red,results},null,2));console.log('PASS native tree '+(red?'causal RED':'public contract')+' '+results.length);})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(owned)fs.rmSync(dir,{recursive:true,force:true});});

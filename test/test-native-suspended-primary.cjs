'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),fixture=require('./helpers/native-suspended-primary-pe.cjs');
const root=path.resolve(__dirname,'..'),dir=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'native-primary-'));
const red=process.argv.includes('--expect-red'),off=process.argv.includes('--off');
const selected=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
const stage=process.env.NATIVE_PRIMARY_SNAPSHOT_STAGE,checkpoint=process.env.NATIVE_PRIMARY_CHECKPOINT;
const cases=[{name:'A',code:37},{name:'W',wide:true,code:0xfedcba98},{name:'259',code:259},{name:'zero',code:0},
  {name:'ordinary',flags:0},{name:'sibling',sibling:true,code:0xfedcba98},{name:'pipe',pipe:true},{name:'memory',memory:true},
  {name:'terminate',terminate:true,code:0xfedcba98},{name:'early-terminate',terminate:true,early:true,code:259},{name:'hold',hold:true},{name:'resuspend',resuspend:true},{name:'processclosed',closeProcess:true},{name:'early',early:true},{name:'exitthread',exitThread:true,code:259},{name:'dll',dll:true}];
(async()=>{
  assert.equal(process.versions.node.split('.')[0],'24');fs.mkdirSync(dir,{recursive:true});const results=[];
  for(const original of cases.filter(t=>!selected||t.name===selected)) {
    const test={...original,...(checkpoint?{checkpoint,sibling:checkpoint==='exited'}:{})};
    const d=path.join(dir,test.name),vfs=path.join(d,'vfs'),protocol=path.join(d,stage?stage+'-protocol':'protocol');fs.mkdirSync(vfs,{recursive:true});fs.mkdirSync(protocol);
    const exe=path.join(d,'PARENT.EXE'),child=path.join(vfs,'CHILD.EXE');fs.writeFileSync(exe,fixture(test));fs.writeFileSync(child,fixture({...test,child:true,...(test.dll&&checkpoint?{exitThread:true}:{})}));
    if(test.pipe)fs.copyFileSync(child,path.join(d,'CHILD.EXE'));
    if(test.dll)fs.writeFileSync(path.join(vfs,'authored5400.dll'),fixture.dll());
    const argv=['test/run.js','--exe='+exe,'--vfs-tree='+vfs,'--spawn-processes','--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),
      '--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--max-seconds='+(test.hold?3:22),'--max-batches=1000000000','--vlan-max-waits=1000000000','--stuck-after=0',
      ...(test.memory?['--child-transport=memory']:[]),...(!off?['--trace-api=OutputDebugStringA']:[]),
      '--pipe-child-args=--threads --threads-serial'+(test.dll?' --dlls='+path.join(vfs,'authored5400.dll'):'')+(stage?' --clock=batch --tick-ms-per-batch=1':'')+(!off?' --trace-api=OutputDebugStringA,CreateEventA':''),
      ...(stage?['--batch-size=1','--clock=batch','--tick-ms-per-batch=1',stage==='save'?'--snapshot-save=80+100:'+path.join(d,'state.wasnap'):'--snapshot-load='+path.join(d,'state.wasnap'),...(stage==='save'?['--snapshot-save-exit']:[])]:[])];
    const now=Date.now()/1000,proc=spawn(process.execPath,['tools/native-supervise.cjs',path.join(d,stage?stage+'-native':'native'),String(now+35),String(now+45),'--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...argv],{cwd:root,env:{...process.env,WINE_COM_PROTOCOL_DIR:protocol},stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';proc.stdout.on('data',b=>stdout+=b);proc.stderr.on('data',b=>stderr+=b);
    const terminal=await new Promise(resolve=>proc.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:proc.stdout.readableEnded,stderrEOF:proc.stderr.readableEnded})));
    fs.writeFileSync(path.join(d,stage?stage+'-stdout.log':'stdout.log'),stdout);fs.writeFileSync(path.join(d,stage?stage+'-stderr.log':'stderr.log'),stderr);
    const receipt=JSON.parse(fs.readFileSync(path.join(d,(stage?stage+'-native':'native')+'/receipt.json')));
    const inputs=Object.fromEntries([exe,child].map(f=>[path.basename(f),require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
    results.push({test,inputs,argv,terminal,receipt});fs.writeFileSync(path.join(d,'terminal.json'),JSON.stringify(results.at(-1),null,2));
    assert.equal(receipt.leaked,false);assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    const waits=fs.readdirSync(protocol).filter(n=>/^native-child-.*-wait.json$/.test(n)).map(n=>JSON.parse(fs.readFileSync(path.join(protocol,n))));for(const w of waits)assert(w.actualWait&&w.closed&&w.stdoutEOF&&w.stderrEOF,JSON.stringify(w));
    for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),/ESRCH/);
    if(stage==='save'){assert(fs.existsSync(path.join(d,'state.wasnap')));assert.match(stdout,new RegExp(checkpoint==='exited'?'5400:parent:primary-exited-sibling-live':'5400:checkpoint:'+checkpoint));assert.doesNotMatch(stdout,/5400:FAIL:|CRASH|\[max-seconds\]/);}
    else if(red){assert.match(stdout,/5400:child:entry/);assert.match(stdout,new RegExp('5400:FAIL:'+(process.env.NATIVE_PRIMARY_EXPECT_FAILURE||'(wait:258|GetExitCodeProcess:DWORD)')));}
    else if(test.hold){if(!off)assert.match(stdout,/5400:parent:parked/);assert.match(stdout,/max-seconds/);assert.doesNotMatch(stdout,/5400:child:entry|5400:FAIL:/);}
    else {assert.doesNotMatch(stdout+stderr,/5400:FAIL:|CRASH|\[max-seconds\]/);assert.match(stdout,/^\[Exit\] code=0$/m);if(!off){assert.match(stdout,/5400:parent:done/);if(test.terminate)assert.doesNotMatch(stdout,/5400:child:entry|5400:child:DllMain/);if(test.flags!==0 && !test.terminate && stage!=='load'){assert(stdout.indexOf('5400:child:entry')>stdout.indexOf('5400:parent:resume'));if(test.dll)assert(stdout.indexOf('5400:child:DllMain')>stdout.indexOf('5400:parent:resume'));}}if(test.pipe&&!off)assert.match(stdout,/5400:parent:pipe-read/);}
    if(test.dll&&checkpoint&&stage==='load') {
      assert.equal((stdout.match(/str="5400:child:DllMain"/g)||[]).length,0,'restored initialized DLL must not attach again');
      assert.equal((stdout.match(/str="5400:child:DllThreadDetach"/g)||[]).length,1,'restored notification metadata detaches the actual primary once');
    }
    console.log('PASS',test.name,red?'causal RED':off?'off':'on');
  }
  assert(results.length);fs.writeFileSync(path.join(dir,stage?stage+'-results.json':'results.json'),JSON.stringify(results,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(dir,{recursive:true,force:true});});

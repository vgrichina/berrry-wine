'use strict';
// test/test-mdk2-local-runtime.js -- the MDK2 local-runtime contract
// (tools/mdk2-local-runtime.cjs) and the parts of the construction driver
// (tools/mdk2-construction-driver-integration.cjs) that stand on their own.
//
// What the 2026-11-04/05 MDK2 attempts proved, and this test keeps proving:
//   - one finite local release: real host/process identity, fresh nonce,
//     recorded candidate hashes, 720 s browser cap + 180 s cleanup reserve,
//     dated absolute bounds; every forged/stale field is rejected;
//   - the driver's entry refuses a stale/foreign release before any launch;
//   - the owned-Chrome lifecycle recorder and caller: a launch that times out
//     before returning a Browser still has its own child closed normally over
//     its own loopback endpoint (no signal), once, preserving the first fault;
//     the installed Puppeteer close path is told apart from its SIGKILL fallback;
//   - the additive local deadline (`within`), the board heavy-release gate,
//     the lock-required install guard;
//   - the source transforms (`translate`, `bindControllerSource`,
//     `reserveMediumRelease`) change exactly their anchors, nothing else, and
//     refuse a source whose anchor moved; the Medium reserve admits only the
//     fixed 32-step tail after an acknowledged Medium keyup (old: rejected);
//   - the passive frozen read of the mdk2Main.exe archive refill loop;
//   - the Python local transport and run-local bootstrap (Linux only: the
//     transport checks the release identity through /proc).
//
// Every input is in Git (the two tools, puppeteer from package.json) or is
// the MDK2 demo's mdk2Main.exe (lib/apps.js mdk2_demo; gitignored, per-test
// SKIP when absent). The 57 hand-written scripts and runtime-pins.json.gz the
// old test read from scratch/runs/20261104-mdk2-* were lost with the box
// scratch on 2026-12-01 and were never in Git, so checks that executed those
// scripts were dropped (listed in scratch/runs/20261213-mdk2-test/result.json):
// accepted/current manifest amendments, retained controller binding of the
// real controllers, the recorded Medium command prefix replay, the startup /
// review / menu Python operator chains, install() through finite-deadline,
// the composed entry, and the renewed-assignment deadline seam.
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const cp=require('node:child_process');
const Module=require('node:module');
const {createRequire}=Module;
const local=require('../tools/mdk2-local-runtime.cjs');
const integration=require('../tools/mdk2-construction-driver-integration.cjs');

// Process identity: /proc on Linux, ps/sysctl on macOS (tools/mdk2-local-runtime.cjs identity()).
const IDENTITY=['linux','darwin'].includes(process.platform)?false:'SKIP: no process identity source on '+process.platform+' (needs Linux /proc or macOS ps/sysctl)';
// The generated Python transport asserts the release identity via /proc.
const PYTHON=process.platform!=='linux'?'SKIP: the Python local transport reads /proc (Linux only); this is '+process.platform
  :cp.spawnSync('python3',['--version']).status!==0?'SKIP: python3 not installed':false;
const EXE=path.join(local.ROOT,'test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe');
const HAVE_EXE=fs.existsSync(EXE)?false:'SKIP: MDK2 demo not installed ('+path.relative(local.ROOT,EXE)+', gitignored)';

fs.mkdirSync(local.BASE,{recursive:true});
const run=fs.mkdtempSync(path.join(local.BASE,'mdk2-local-contract-test-'));
after(()=>fs.rmSync(run,{recursive:true,force:true}));
const now=Date.parse('2026-11-04T17:50:00Z');
function release(){return local.createRelease(run,now);}
const compile=(source,file)=>{const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(source,file);return m.exports;};

test('passive outer frozen read captures actual counter and stream, rejects unavailable bytes without zero invention',{skip:HAVE_EXE},()=>{
 const bytes=fs.readFileSync(EXE),pe=require('../lib/pe').readPE(EXE);
 assert.equal(integration.sha(bytes),'b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1');
 const memory=new Uint8Array(65536),mapping=new Map();let next=512;
 const write=(a,b)=>b.forEach((v,i)=>{if(!mapping.has(a+i))mapping.set(a+i,next+=7);memory[mapping.get(a+i)]=v;});
 const word=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return [...b];};
 const esp=0x74ffc78,stream=0x847a000,arg=77,destination=0x847b000;
 const frozen={frozen:true,hosts:1,steps:3648,ticks:1,guestMs:20};
 const stack=Array(96).fill(0x12345678);
 stack[30]=0x47ca7e;stack[40]=0x47a928;stack[45]=stream;stack[46]=0x47b393;
 stack[47]=arg;stack[48]=destination;stack[49]=32768;stack[59]=3;
 write(esp+192,stack.slice(48).flatMap(word));
 const object=Array(32).fill(0x10203040);object[2]=0x47a880;object[7]=arg;object[8]=destination;object[9]=0x847c000;object[31]=32768;
 write(stream,object.flatMap(word));
 for(const [pc,n] of [[0x47a880,8],[0x47b1a0,14],[0x47b38d,14],[0x47b549,15]])write(pc,[...bytes.subarray(pe.va2off(pc),pe.va2off(pc)+n)]);
 const main={realm:'actual-main-worker',values:{get_current_thread_id:1,get_esp:esp},stack:stack.slice(0,48),frozen};
 const realm={wine:{memory:{buffer:memory.buffer},_guestToWasmAddress:a=>mapping.get(a)??-1},WineFrozen:{status:()=>({...frozen})},main};
 const invoke=()=>vm.runInNewContext('('+integration.passiveOuterState.toString()+')(main)',realm);
 const before=integration.sha(memory),result=invoke();
 assert.equal(result.available,true,result.reason);assert.equal(result.outer.counterAddress,esp+59*4);
 assert.equal(result.outer.refillIterations,3);assert.equal(result.outer.stream,stream);
 assert.equal(result.outer.callback,0x47a880);assert.equal(result.outer.callbackArgument,arg);
 assert.equal(integration.sha(memory),before);
 for(const address of [esp+192,...Array.from({length:128},(_,i)=>stream+i)]){
  const physical=mapping.get(address);mapping.delete(address);
  const failed=invoke();assert.equal(failed.available,false);assert.equal(failed.outer,null);assert.match(failed.reason,/unmapped/);
  mapping.set(address,physical);
 }
 for(const address of [0x47a880,0x47b1a0,0x47b38d,0x47b549]){
  const physical=mapping.get(address);memory[physical]^=1;
  const failed=invoke();assert.equal(failed.available,false);assert.equal(failed.outer,null);assert.match(failed.reason,/instructions changed/);
  memory[physical]^=1;
 }
 for(const index of [30,40,46]){
  const saved=main.stack[index];main.stack[index]=0;
  assert.equal(invoke().outer,null);main.stack[index]=saved;
 }
 const physical=mapping.get(stream+8);memory[physical]^=1;
 assert.match(invoke().reason,/callback\/argument/);memory[physical]^=1;
 realm.WineFrozen.status=()=>({...frozen,steps:frozen.steps+1});assert.throws(invoke,/foreign\/unfrozen/);
 let reads=0;realm.WineFrozen.status=()=>({...frozen,steps:frozen.steps+(reads++?1:0)});
 assert.throws(invoke,/guest advanced/);
 realm.WineFrozen.status=()=>({...frozen});assert.equal(invoke().available,true);
 assert.equal(integration.sha(memory),before);
});

test('controller binding changes only the two exact source/module identity literals and refuses a moved anchor',()=>{
 const resolver=require('../tools/mdk2-immutable-runtime-resolver.cjs');
 const OLD_MODULE='cffca869b541e6eff12ae3a6b74c4476977e0a7e23cd43d8ec5ba8faecd4bcee',NEW_MODULE='e620f3adfc2850580004e204bc1fea495844e942806866f8ada24c215212e412';
 // The old literal is the retained 1329b1ba wine-assembly.wasm identity.
 assert(require('../tools/mdk2-retained-modules.cjs').MODULES.some(r=>r.sha256===OLD_MODULE));
 const original=`'use strict';\nconst SOURCE='${resolver.SOURCE}',MODULE='${OLD_MODULE}';\nexports.admit=s=>s.steps<=512&&s.source===SOURCE&&s.module===MODULE;\n`;
 const bound=local.bindControllerSource(original);
 assert.equal(bound,original.replace(resolver.SOURCE,resolver.CURRENT_SOURCE).replace(OLD_MODULE,NEW_MODULE));
 assert.equal(bound.replace(resolver.CURRENT_SOURCE,resolver.SOURCE).replace(NEW_MODULE,OLD_MODULE),original);
 const admit=compile(bound,path.join(run,'bound-fixture.cjs')).admit;
 assert.equal(admit({steps:512,source:resolver.CURRENT_SOURCE,module:NEW_MODULE}),true);
 assert.equal(admit({steps:513,source:resolver.CURRENT_SOURCE,module:NEW_MODULE}),false,'predicate unchanged');
 assert.throws(()=>local.bindControllerSource(bound),/anchor changed/);
 assert.throws(()=>local.bindControllerSource(original+original),/anchor changed/);
 assert.throws(()=>local.bindControllerSource(original.replace(OLD_MODULE,'')),/anchor changed/);
});

test('Medium release reserve: old selector rejects the 32-step rest after an acknowledged Medium keyup; repaired admits only to 544',async()=>{
 // A selector carrying the original's three anchors verbatim, around a step ledger.
 const original=[
  "const assert=require('node:assert');",
  'module.exports=phase=>{const ledger={steps:0},upEvents=[];const balanced=e=>assert.equal(e.length,0);',
  '    async function send(c) {',
  "      if(c.action==='keyup'){",
  '      balanced(upEvents);',
  '      }',
  "      if(c.action==='step'){ledger.steps+=c.n;assert(ledger.steps <= 512, 'menu step budget exhausted');}",
  '    }',
  ' return {send,ledger};};',''].join('\n');
 const repaired=local.reserveMediumRelease(original);
 const play=async(source,phase,commands)=>{const s=compile(source,path.join(run,'selector-fixture.cjs'))(phase);
  try{for(const c of commands)await s.send(c);return {steps:s.ledger.steps};}catch(e){return {steps:s.ledger.steps,error:String(e)};}};
 // Measured press: 496 aggregate steps before the acknowledged keyup, then the original 32 rest quantum.
 const press=[{action:'step',n:496}],rest=[{action:'step',n:32}];
 assert.match((await play(original,'medium',[...press,{action:'keyup'},...rest])).error,/menu step budget exhausted/,'old cap rejects the rest');
 assert.deepEqual(await play(repaired,'medium',[...press,{action:'keyup'},...rest,{action:'step',n:16}]),{steps:544});
 assert.match((await play(repaired,'medium',[...press,{action:'keyup'},...rest,{action:'step',n:17}])).error,/menu step budget exhausted/,'tail is fixed at 32');
 assert.match((await play(repaired,'medium',[...press,...rest])).error,/menu step budget exhausted/,'press ceiling remains 512 without release');
 assert.match((await play(repaired,'newgame',[...press,{action:'keyup'},...rest])).error,/menu step budget exhausted/,'only Medium earns the tail');
 assert.throws(()=>local.reserveMediumRelease(repaired),/anchor changed/);
 assert.throws(()=>local.reserveMediumRelease(original.replace('      balanced(upEvents);\n','')),/anchor changed/);
});

test('installed launch timeout: absent-Browser cleanup leaves the child; late owned endpoint cleanup closes it normally',{skip:IDENTITY},async()=>{
 const r=createRequire(require.resolve('puppeteer')),core=r.resolve('puppeteer-core');
 const launcherPath=path.join(path.dirname(core),'node/BrowserLauncher.js');
 const {BrowserLauncher}=await import(launcherPath);
 const diagnosticRun=fs.realpathSync(fs.mkdtempSync(path.join(local.BASE,'mdk2-late-endpoint-test-')));
 const tap=local.traceOwnedLifecycle(diagnosticRun,process.execPath);
 assert.equal(local.lifecycleForRun(diagnosticRun),tap);
 let owned,browser;
 class Launcher extends BrowserLauncher {
  async computeLaunchArguments(){return {executablePath:process.execPath,userDataDir:path.join(diagnosticRun,'chrome-profile'),isTempUserDataDir:false,
   args:['-e',"setTimeout(()=>process.stderr.write('DevTools listening on ws://127.0.0.1:12345/devtools/browser/ab'),100);setTimeout(()=>process.stderr.write('cd\\n'),200);process.stdin.once('data',()=>process.exit(0));setInterval(()=>{},1000)",'--','--user-data-dir='+path.join(diagnosticRun,'chrome-profile')]};}
  async cleanUserDataDir(){}
  async createCdpSocketConnection(process,options){owned=process;return super.createCdpSocketConnection(process,options);}
 }
 const launcher=new Launcher({},'chrome');
 try {
  await assert.rejects(async()=>{browser=await launcher.launch({timeout:20,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false});},/Timed out/);
  assert.equal(browser,undefined);
  // The old caller's exact cleanup: no Browser => no close.
  if(browser)await browser.close();
  assert.equal(owned.nodeProcess.exitCode,null,'old cleanup leaves the actual launch child running');
  let connections=0;
  const result=await local.closeUnreturnedLaunch(tap,{deadline:Date.now()+3000,connect:async options=>{
   connections++;assert.equal(options.browserWSEndpoint,'ws://127.0.0.1:12345/devtools/browser/abcd');
   const connected=new (require('node:events').EventEmitter)();connected.pages=async()=>[];
   connected.close=async()=>{owned.nodeProcess.stdin.write('quit\n');await owned.hasClosed();connected.emit('disconnected');};
   connected.disconnect=()=>{};return connected;
  }});
  assert.deepEqual(result,{pid:owned.nodeProcess.pid,code:0,signal:null});assert.equal(connections,1);
  await assert.rejects(local.closeUnreturnedLaunch(tap,{deadline:Date.now()+1000,connect:async()=>{throw Error('no retry');}}),/one launch-failure/);
  const rows=fs.readFileSync(tap.file,'utf8').trim().split('\n').map(JSON.parse);
  assert(rows.some(e=>e.kind==='launch-failure-cleanup-normal'));
  assert(rows.some(e=>e.kind==='spawn'&&e.command===process.execPath&&e.args.includes('--user-data-dir='+path.join(diagnosticRun,'chrome-profile'))));
  assert(!rows.some(e=>['process.kill','child.kill'].includes(e.kind)&&e.signal!==0),'no deliberate signal or fallback needed');
 }finally{
  if(owned&&owned.nodeProcess.exitCode===null&&owned.nodeProcess.signalCode===null)owned.nodeProcess.stdin.write('quit\n');
  if(owned)await owned.hasClosed();tap.restore();fs.rmSync(diagnosticRun,{recursive:true,force:true});
 }
 assert.throws(()=>local.lifecycleForRun(diagnosticRun),/not installed/);
});

test('launch-failure normal cleanup rejects stale identity, foreign endpoints, ambiguous history, abnormal exit and expired reserve',{skip:IDENTITY},async()=>{
 const self=local.identity(),logs=[];
 const make=(change={})=>({record:(kind,data)=>logs.push({kind,...data}),ownedLaunch:()=>({child:{pid:process.pid,exitCode:null,signalCode:null},identity:self,stderr:'',...change})});
 const never=async()=>{throw Error('must never connect');};
 await assert.rejects(local.closeUnreturnedLaunch(make(),{deadline:Date.now()-1,connect:never}),/finite 60 second/);
 await assert.rejects(local.closeUnreturnedLaunch(make(),{deadline:Date.now()+60001,connect:never}),/finite 60 second/);
 await assert.rejects(local.closeUnreturnedLaunch(make({identity:{...self,startTicks:'foreign'}}),{deadline:Date.now()+1000,connect:never}),/gone or replaced/);
 await assert.rejects(local.closeUnreturnedLaunch(make({stderr:'DevTools listening on ws://foreign:12345/devtools/browser/abcd\n'}),{deadline:Date.now()+30,connect:never}),/cleanup deadline/);
 await assert.rejects(local.closeUnreturnedLaunch(make({stderr:'DevTools listening on ws://127.0.0.1:1/devtools/browser/abcd\nDevTools listening on ws://127.0.0.1:2/devtools/browser/abcd\n'}),{deadline:Date.now()+1000,connect:never}),/ambiguous/);
 await assert.rejects(local.closeUnreturnedLaunch(make({child:{pid:process.pid,exitCode:null,signalCode:'SIGKILL'}}),{deadline:Date.now()+1000,connect:never}),/already exited/);
 assert(!logs.some(e=>e.kind==='launch-failure-cleanup-normal'));
});

test('actual caller recovers installed rejected-launch producer immediately and preserves first fault',{skip:IDENTITY},async()=>{
 const r=createRequire(require.resolve('puppeteer')),core=r.resolve('puppeteer-core');
 const {BrowserLauncher}=await import(path.join(path.dirname(core),'node/BrowserLauncher.js'));
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(local.BASE,'mdk2-actual-caller-test-')));
 const tap=local.traceOwnedLifecycle(dir,process.execPath);let owned,launches=0,connections=0;
 class Launcher extends BrowserLauncher {
  async computeLaunchArguments(){return {executablePath:process.execPath,userDataDir:path.join(dir,'chrome-profile'),isTempUserDataDir:false,
   args:['-e',"setTimeout(()=>process.stderr.write('DevTools listening on ws://127.0.0.1:12345/devtools/browser/abcd\\n'),150);process.stdin.once('data',()=>process.exit(0));setInterval(()=>{},1000)",'--','--user-data-dir='+path.join(dir,'chrome-profile')]};}
  async cleanUserDataDir(){}
  async createCdpSocketConnection(process,options){owned=process;return super.createCdpSocketConnection(process,options);}
 }
 const launcher=new Launcher({},'chrome');
 try {
  const api={launch:options=>{launches++;return launcher.launch(options);},connect:async options=>{
   connections++;assert.equal(options.browserWSEndpoint,'ws://127.0.0.1:12345/devtools/browser/abcd');
   const browser=new (require('node:events').EventEmitter)();browser.pages=async()=>[];
   browser.close=async()=>{owned.nodeProcess.stdin.write('quit\n');await owned.hasClosed();browser.emit('disconnected');};
   browser.disconnect=()=>{};return browser;
  }};
  await assert.rejects(local.launchOwned(api,tap,{timeout:20,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false}),/Timed out/);
  assert.equal(launches,1);assert.equal(connections,1);assert.equal(owned.nodeProcess.exitCode,0);assert.equal(owned.nodeProcess.signalCode,null);
  const rows=fs.readFileSync(tap.file,'utf8').trim().split('\n').map(JSON.parse);
  assert(rows.some(e=>e.kind==='launch-failure-cleanup-normal'));assert(!rows.some(e=>['process.kill','child.kill','caller-cleanup-failure'].includes(e.kind)));
 }finally{
  if(owned&&owned.nodeProcess.exitCode===null&&owned.nodeProcess.signalCode===null)owned.nodeProcess.stdin.write('quit\n');
  if(owned)await owned.hasClosed();tap.restore();fs.rmSync(dir,{recursive:true,force:true});
 }
});

test('actual launch caller observes normal own closure independently of historical require filename',{skip:IDENTITY},async()=>{
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(local.BASE,'mdk2-caller-closure-test-')));
 const tap=local.traceOwnedLifecycle(dir,process.execPath),EventEmitter=require('node:events');
 const child=cp.spawn(process.execPath,['-e',"process.stdin.once('data',()=>process.exit(0));console.log('ready');setInterval(()=>{},1000)",'--','--user-data-dir='+path.join(dir,'chrome-profile')],{stdio:['pipe','pipe','pipe']});
 const exit=new Promise((resolve,reject)=>{child.once('exit',(code,signal)=>resolve({code,signal}));child.once('error',reject);});
 const page=new EventEmitter(),browser=new EventEmitter();let launches=0,closes=0;
 browser.process=()=>child;browser.newPage=async()=>page;
 browser.close=async()=>{closes++;page.emit('framedetached');page.emit('close');child.stdin.write('quit\n');await exit;browser.emit('disconnected');};
 try {
  await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);});
  await assert.rejects(local.launchOwned({launch:async()=>({process:()=>({pid:child.pid})}),connect:async()=>{throw Error('foreign browser never connects');}},tap,{}),/observed owned child/);
  const returned=await local.launchOwned({launch:async()=>{launches++;return browser;},connect:async()=>{throw Error('no recovery on normal launch');}},tap,{});
  assert.equal(returned,browser);tap.watchBrowser(browser);tap.watchBrowser(browser);
  const actualPage=await returned.newPage();assert.equal(actualPage,page);tap.watchPage(page);tap.watchPage(page);
  await returned.close();assert.deepEqual(await exit,{code:0,signal:null});assert.equal(launches,1);assert.equal(closes,1);
  const rows=fs.readFileSync(tap.file,'utf8').trim().split('\n').map(JSON.parse);
  for(const kind of ['spawn','browser.close-called','browser.close-resolved','frame-detached','page-close','browser-disconnected','exit'])assert.equal(rows.filter(r=>r.kind===kind).length,1,kind);
  assert(!rows.some(r=>['process.kill','child.kill','launch-failure-cleanup-begin'].includes(r.kind)));
 }finally{
  if(child.exitCode===null&&child.signalCode===null)child.stdin.write('quit\n');await exit;tap.restore();fs.rmSync(dir,{recursive:true,force:true});
 }
});

test('installed Puppeteer close path distinguishes orderly own child from CDP-failure SIGKILL fallback',{skip:IDENTITY},async()=>{
 const r=createRequire(require.resolve('puppeteer'));
 const core=r.resolve('puppeteer-core'),browsers=createRequire(core).resolve('@puppeteer/browsers');
 const launcherPath=path.join(path.dirname(core),'node/BrowserLauncher.js');
 const processPath=path.join(path.dirname(browsers),'launch.js');
 const {BrowserLauncher}=await import(launcherPath),{launch}=await import(processPath);
 for(const failedCDP of [false,true]){
  const diagnosticRun=fs.realpathSync(fs.mkdtempSync(path.join(local.BASE,'mdk2-lifecycle-test-')));
  const tap=local.traceOwnedLifecycle(diagnosticRun,process.execPath);
  assert.throws(()=>local.traceOwnedLifecycle(diagnosticRun,process.execPath),/EEXIST/,'never overwrite lifecycle records');
  assert.throws(()=>tap.watchBrowser({process:()=>({pid:-1})}),/owned child/);
  const events=[],start=performance.now();
  const record=(kind,data={})=>events.push({kind,at:new Date().toISOString(),ms:performance.now()-start,...data});
  // The real installed launcher/process implementation with an owned Node child.
  const owned=launch({executablePath:process.execPath,args:['-e',
   "process.stdin.once('data',()=>process.exit(0));console.log('ready');setInterval(()=>{},1000)",
   '--','--user-data-dir='+path.join(diagnosticRun,'chrome-profile')],
   env:process.env,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false});
  const child=owned.nodeProcess,kill=process.kill;
  assert.throws(()=>tap.watchBrowser({process:()=>({pid:child.pid})}),/owned child/,'PID alone never binds a browser');
  await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);});
  record('spawn',{pid:child.pid,identity:local.identity(child.pid)});
  child.once('exit',(code,signal)=>record('exit',{code,signal}));
  process.kill=function(pid,signal){
   assert([child.pid,-child.pid].includes(pid),'fixture must never signal foreign processes');
   record('process.kill',{pid,signal,stack:new Error('kill caller').stack});
   return Reflect.apply(kill,this,[pid,signal]);
  };
  try{
   const launcher=new BrowserLauncher({},'chrome');
   const browser=new (require('node:events').EventEmitter)();
   browser.process=()=>child;
   browser.close=()=>launcher.closeBrowser(owned,{async closeBrowser(){
    record('Browser.close-request');
    if(failedCDP){record('Browser.close-rejected');throw Error('fixture CDP disconnected');}
    child.stdin.write('quit\n');
   }});
   tap.watchBrowser(browser);child.once('exit',()=>browser.emit('disconnected'));
   const page=new (require('node:events').EventEmitter)();tap.watchPage(page);
   page.emit('framedetached');page.emit('error',Error('fixture page crash'));page.emit('close');
   await browser.close();
  }finally{process.kill=kill;await owned.close();tap.restore();}
  record('closed',{code:child.exitCode,signal:child.signalCode});
  if(failedCDP){
   assert.equal(child.signalCode,'SIGKILL');
   assert(events.some(e=>e.kind==='process.kill'&&e.pid===-child.pid&&e.signal==='SIGKILL'&&/BrowserLauncher.closeBrowser/.test(e.stack)));
  }else{assert.equal(child.exitCode,0);assert.equal(child.signalCode,null);assert(!events.some(e=>e.signal==='SIGKILL'));}
  const diagnostic=fs.readFileSync(tap.file,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  for(const kind of ['observer-installed','spawn','browser.close-called','exit','browser-disconnected','browser.close-resolved','frame-detached','page-error','page-close','observer-restored'])assert(diagnostic.some(r=>r.kind===kind),kind);
  if(failedCDP)assert(diagnostic.some(r=>r.kind==='process.kill'&&r.signal==='SIGKILL'&&r.pid===-child.pid&&/BrowserLauncher.closeBrowser/.test(r.stack)));
  fs.rmSync(diagnosticRun,{recursive:true,force:true});
 }
});

test('startup assignment renews real local host/process release to 720 seconds and 180 seconds cleanup',{skip:IDENTITY},()=>{
 const r=release();assert.equal(local.validate(r,run,now),now+720000);
 assert.equal(r.assignment,'20261105-mdk2-post-medium-timer-onward');
 assert.equal(r.boxId,null);assert.equal(r.expiry,null);assert.equal(r.localIdentity.pid,process.pid);
 assert.equal(Date.parse(r.recoverBy)-Date.parse(r.closeBy),180000);
});
for(const [name,change] of Object.entries({
 'foreign run':r=>r.runDirectory+='/foreign', 'fake box':r=>r.boxId='bx_fake',
 'fake expiry':r=>r.expiry='2026-11-05T00:00:00Z', 'missing authorization':r=>delete r.localAuthorization,
 'wrong assignment':r=>r.assignment='other', 'wrong shutdown owner':r=>r.shutdownOwner='worker',
 'wrong host':r=>r.localIdentity.hostname+='x', 'wrong process':r=>r.localIdentity.pid++,
 'replaced process':r=>r.localIdentity.startTicks+='0', 'changed boot':r=>r.localIdentity.bootId+='x',
 'missing nonce':r=>delete r.nonce, 'malformed nonce':r=>r.nonce='fake',
 'missing candidate':r=>delete r.candidate, 'foreign driver':r=>r.candidate.driverSHA256='0'.repeat(64),
 'foreign local':r=>r.candidate.localSHA256='0'.repeat(64),
 'prior assignment release':r=>r.assignment='20261104-mdk2-bounded-trace-driver-repair',
 'long browser':r=>r.closeBy=new Date(now+720001).toISOString(),
 'short reserve':r=>r.recoverBy=new Date(now+899999).toISOString(),
 'nonfinite':r=>r.closeBy='unknown', 'future release':r=>r.issuedAt=new Date(now+1).toISOString()
}))test('reject '+name,{skip:IDENTITY},()=>{const r=release();change(r);assert.throws(()=>local.validate(r,run,now));});
test('original useful-window minimum and absolute launch cutoff cannot be extended',{skip:IDENTITY},()=>{
 assert.equal(local.validate(release(),run,now+539999),now+720000);
 assert.throws(()=>local.validate(release(),run,now+540000),/three-minute/);
 assert.throws(()=>local.createRelease(run,local.HARD_CLOSE-900000),/720\+180/);
});
test('renewed dated assignment retains exact absolute close and recovery bounds',{skip:IDENTITY},()=>{
 assert.equal(local.HARD_CLOSE,Date.parse('2026-11-05T02:20:00Z'));
 assert.equal(local.HARD_RECOVER,Date.parse('2026-11-05T02:23:00Z'));
 const r=release();r.recoverBy=new Date(local.HARD_RECOVER+1).toISOString();
 assert.throws(()=>local.validate(r,run,now),/cleanup reserve/);
 const late=local.createRelease(run,local.HARD_CLOSE-900001);
 assert.equal(local.validate(late,run,local.HARD_CLOSE-900001),local.HARD_CLOSE-180001);
});
test('one launch and fresh nonce bind each new local contract',{skip:IDENTITY},()=>{
 assert.notEqual(release().nonce,release().nonce);
 fs.mkdirSync(path.join(run,'browser'));
 try{assert.throws(()=>release(),/one original launch/);}finally{fs.rmdirSync(path.join(run,'browser'));}
});
test('driver entry refuses foreign, stale and prior-assignment releases before any launch artifact',{skip:IDENTITY},()=>{
 const cases=[
  [r=>{r.runDirectory=run+'-other';},/bind this exact run directory/],
  [r=>{r.assignment='20261104-mdk2-bounded-trace-driver-repair';},/Expected values|assignment/],
  [r=>{r.localIdentity={...r.localIdentity,startTicks:'replaced'};},/real host\/process identity/],
  [r=>{r.runtimeKind='box-v1';r.assignment='20261104-mdk2-measured-escape-original';},/fresh assignment required/],
 ];
 const originalNow=Date.now;Date.now=()=>now;
 try{
  for(const [change,error] of cases){
   const r=release();change(r);
   fs.writeFileSync(path.join(run,'runtime-release.json'),JSON.stringify(r));
   assert.throws(()=>integration.run(run),error);
   for(const artifact of ['browser','author.py','control.py','chrome-lifecycle.jsonl'])assert(!fs.existsSync(path.join(run,artifact)),artifact);
  }
 }finally{Date.now=originalNow;fs.rmSync(path.join(run,'runtime-release.json'),{force:true});}
});
test('translate changes only its local anchors, keeps the composed source parseable and refuses moved anchors',()=>{
 // The original composed driver's anchors verbatim, around a minimal bootstrap.
 const guard="if(release.authorization!=='RUNTIME RELEASE MDK2 TARGET ONWARD'||release.shutdownOwner!=='coordinator'||!release.boxId||Date.parse(release.expiry)<Date.now()+600000)throw Error('fresh authorized finite TTL required');";
 const source=['(async()=>{',guard,'let browser,page,halted=false,closing=false;',
  " browser=null;async function bootstrap(){",
  "  browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',protocolTimeout:60000,timeout:30000});",
  '  page=await browser.newPage();',
  '  await page.click(\'button[onclick="launchApp()"]\');',
  "  save('ready.json',await state());console.log('MDK2 ordinary browser launch ready');",
  ' }',' for(const [c,i] of queue)await command(c,i);','})();',''].join('\n');
 const translated=local.translate(source);
 new vm.Script(Module.wrap(translated));
 const tool=JSON.stringify(require.resolve('../tools/mdk2-local-runtime.cjs'));
 assert(translated.includes(`require(${tool}).validate(release,RUN);`));
 assert(!translated.includes('!release.boxId'),'box TTL guard replaced');
 assert.equal(translated.replace(`require(${tool}).validate(release,RUN);`,guard)
   .replace("executablePath:'/opt/google/chrome/chrome'","executablePath:'/usr/bin/google-chrome'")
   .replace('protocolTimeout:40000,timeout:30000','protocolTimeout:60000,timeout:30000')
   .replace(`await require(${tool}).within(()=>command(c,i),40000,()=>{halted=true;void close('local 40 second command deadline');});`,'await command(c,i);')
   .replace(`browser=await require(${tool}).launchOwned(puppeteer,require(${tool}).lifecycleForRun(RUN),`,'browser=await puppeteer.launch(')
   .replace(`  await require(${tool}).within(async()=>{\n  browser=await puppeteer.launch(`,'  browser=await puppeteer.launch(')
   .replace("  if(closing){await browser.close();throw Error('local bootstrap closed');}\n  page=await browser.newPage();",'  page=await browser.newPage();')
   .replace('  if(closing)throw Error(\'local bootstrap closed\');\n  await page.click(\'button[onclick="launchApp()"]\');','  await page.click(\'button[onclick="launchApp()"]\');')
   .replace("\n  },60000,()=>{halted=true;void close('local 60 second bootstrap deadline');});",''),source);
 for(const broken of [source.replace(guard,''),source+guard,source.replace("executablePath:'/usr/bin/google-chrome'",'')])
   assert.throws(()=>local.translate(broken),/anchor changed/);
});
test('local additive deadline returns actual result, preserves first fault and rejects timed-out operation',async()=>{
 assert.equal(await local.within(()=>7,100),7);
 await assert.rejects(local.within(()=>{throw Error('concrete first fault');},100),/concrete first fault/);
 let closed=false;
 await assert.rejects(local.within(()=>new Promise(()=>{}),5,()=>{closed=true;}),/local operation deadline/);
 assert.equal(closed,true);
 await assert.rejects(local.within(()=>{throw Error('must not start');},0),/local bootstrap deadline/);
});
test('real Python local transport validates actual process and forbids remote/detached transport',{skip:PYTHON},()=>{
 const tmp=fs.mkdtempSync(path.join(run,'transport-test-'));
 try {
  const r=release();r.runDirectory=tmp;
  fs.writeFileSync(path.join(tmp,'runtime-release.json'),JSON.stringify(r));
  fs.writeFileSync(path.join(tmp,'local-transport.py'),local.transportSource);
  const code="import importlib.util; s=importlib.util.spec_from_file_location('io',"+JSON.stringify(tmp+'/local-transport.py')+"); io=importlib.util.module_from_spec(s);s.loader.exec_module(io);assert io.allocation()['pid']=="+process.pid+";assert io.remote(\"printf local-ok\")['stdout']=='local-ok'\nfor cmd,detach in [('ssh host',False),('true',True)]:\n try:io.remote(cmd,detach=detach)\n except AssertionError:pass\n else:raise AssertionError('transport allowed')\n";
  cp.execFileSync('python3',['-c',code]);
  r.localIdentity.startTicks+='0';fs.writeFileSync(path.join(tmp,'runtime-release.json'),JSON.stringify(r));
  assert.throws(()=>cp.execFileSync('python3',['-c',code],{stdio:'pipe'}));
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('run-local bootstrap: a generated operator.py never shadows stdlib operator; child Python inherits runtime_io',{skip:PYTHON},()=>{
 const tmp=fs.mkdtempSync(path.join(run,'python-child-'));
 try {
  const r=release();r.runDirectory=tmp;
  fs.writeFileSync(path.join(tmp,'runtime-release.json'),JSON.stringify(r));
  local.prepareTransport(tmp);
  // The original operator chain writes an operator.py into the run directory.
  fs.writeFileSync(path.join(tmp,'operator.py'),"raise SystemExit('run-local operator.py shadowed stdlib operator')\n");
  fs.writeFileSync(path.join(tmp,'control.py'),[
   'import operator,sys,json,subprocess',
   "assert hasattr(operator,'itemgetter')",
   'import runtime_io',
   'r=runtime_io.remote(sys.argv[2])',
   "c=subprocess.run([sys.executable,'-c','import runtime_io;print(runtime_io.allocation()[\"pid\"])'],capture_output=True,text=True,check=True)",
   'print(json.dumps(dict(stdout=r["stdout"],childPid=int(c.stdout))))',''].join('\n'));
  // Old shape: the runtime_io hook in the run root, which goes on PYTHONPATH
  // ahead of the stdlib, so the interpreter's own startup imports find operator.py.
  fs.writeFileSync(path.join(tmp,'sitecustomize.py'),local.siteSource);
  const broken=cp.spawnSync('python3',[path.join(tmp,'control.py'),'remote','printf child-ok'],{encoding:'utf8',cwd:local.ROOT,env:{...process.env,PYTHONPATH:tmp}});
  assert.notEqual(broken.status,0);assert.match(broken.stderr,/shadowed stdlib operator|partially initialized module 'operator'/);
  fs.unlinkSync(path.join(tmp,'sitecustomize.py'));
  // Fixed shape: the hook lives in its own python-hooks directory.
  const fixed=cp.spawnSync('python3',[path.join(tmp,'control.py'),'remote','printf child-ok'],{encoding:'utf8',cwd:local.ROOT,env:{...process.env,PYTHONPATH:path.join(tmp,'python-hooks')}});
  assert.equal(fixed.status,0,fixed.stderr);assert.deepEqual(JSON.parse(fixed.stdout),{stdout:'child-ok',childPid:process.pid});
  const bootstrap=cp.spawnSync('python3',[path.join(tmp,'local-control.py'),'control.py','remote','printf bootstrap-ok'],{encoding:'utf8',cwd:local.ROOT});
  assert.equal(bootstrap.status,0,bootstrap.stderr);
  assert.deepEqual(JSON.parse(bootstrap.stdout),{stdout:'bootstrap-ok',childPid:process.pid});
  assert.throws(()=>cp.execFileSync('python3',[path.join(tmp,'local-control.py'),'foreign.py'],{stdio:'pipe'}));
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('install requires real inherited exclusive local lock before release or composition changes',()=>{
 const saved=process.env.WINE_LOCAL_RUNTIME_LOCK_FD;delete process.env.WINE_LOCAL_RUNTIME_LOCK_FD;
 try{assert.throws(()=>local.install(run),/lock required/);}finally{if(saved!==undefined)process.env.WINE_LOCAL_RUNTIME_LOCK_FD=saved;}
 assert(!fs.existsSync(path.join(run,'runtime-release.json')));
});
const dependencyRows=[
 '2026-11-05T00:51:40Z return-fire-playback-observation OWN docs/re-notes/return-fire-playback-observation-20261105.md',
 '2026-11-05T01:19:42Z return-fire-playback-observation LOCAL HEAVY RELEASE return-fire-playback-observation-0050 Chrome123EXIT0 portsrefused flockFREE',
 '2026-11-05T01:21:18Z return-fire-playback-observation FINAL runtime AND file RELEASE docs/re-notes/return-fire-playback-observation-20261105.md',
 '2026-11-05T01:21:35Z stronghold-host-capture-fault-repair OWN tools/stronghold-local-runtime.cjs',
 '2026-11-05T01:21:36Z stronghold-host-capture-fault-repair RELEASE tools/stronghold-local-runtime.cjs COMMIT'+'a'.repeat(40)+' main pullpushPASS ALLBUILDSFINISHED'
];
const dependencyBoard=dependencyRows.join('\n');
test('exact Return Fire0050 and Stronghold0104 require final releases and published completed builds',()=>{
 assert.equal(local.heavyRelease(dependencyBoard),dependencyRows[1]+'\n'+dependencyRows[4]);
 const bad=[...dependencyRows.map((_,i)=>dependencyRows.filter((_,j)=>i!==j).join('\n')),
  dependencyBoard+'\n'+dependencyRows[0],dependencyBoard+'\n'+dependencyRows[3],
  dependencyBoard.replace('01:21:18','01:19:41'),dependencyBoard.replace('01:21:36','01:21:17'),
  dependencyBoard.replace('01:19:42','01:18:31'),
  dependencyBoard.replace('2026-11-05T01:21:36Z',new Date(Date.now()+60000).toISOString()),
  ...['Chrome123EXIT0','portsrefused','flockFREE','COMMIT'+'a'.repeat(40),'pullpushPASS','ALLBUILDSFINISHED'].map(field=>dependencyBoard.replace(field,'')),
  dependencyBoard.replace('return-fire-playback-observation-0050','other-task'),
  dependencyBoard.replaceAll('stronghold-host-capture-fault-repair ','coordinator '),
  dependencyBoard.replace(' FINAL runtime AND file RELEASE',' waiting FINAL runtime AND file RELEASE')];
 for(const row of bad)assert.throws(()=>local.heavyRelease(row),/release|OWN|builds|required/i);
});

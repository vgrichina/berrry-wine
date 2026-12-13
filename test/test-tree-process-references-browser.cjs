'use strict';
// Opt-in public authored PE integration; caller owns admission/native custody.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const puppeteer=require('puppeteer'),fixture=require('./helpers/tree-process-references-pe.cjs');
const root=path.resolve(__dirname,'..'),output=process.env.EVIDENCE_DIR;assert(output);fs.mkdirSync(output,{recursive:true});
const save=(n,v)=>fs.writeFileSync(path.join(output,n+'.json'),JSON.stringify(v,null,2));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const off=process.argv.includes('--off'),red=process.argv.includes('--expect-red'),family=process.argv.find(a=>a.startsWith('--family='))?.slice(9)||'siblings';
const code=Number(process.argv.find(a=>a.startsWith('--code='))?.slice(7)??37),exitThread=!process.argv.includes('--exit-process'),isolation=process.argv.includes('--isolation');
const ancestorExit=process.argv.includes('--ancestor-exit');assert(!ancestorExit||family==='lineage');
assert(['parent','siblings','lineage'].includes(family));assert(!isolation||family==='parent');
let server,browser,profile,terminal,activePage;const pages=[],served=new Map(),inputs=new Map(),overrides=new Map(),cache=new Map();
const variant=process.env.TREE_PROCESS_VARIANT;
if(variant){
 let s=fs.readFileSync(path.join(root,'host.js'),'utf8');
 const edits={
  'truncate-pid':['pid >>>= 0; // full guest PID','pid = pid & 0xFFFF; // mutant'],
  'wrong-object':['const object = this._processDirectory.get(pid);','const object = this._processDirectory.has(pid) ? this._processObject : undefined;'],
  'all-access':['{ object, access, inherit: !!inherit }','{ object, access: 0x1FFFFF, inherit: !!inherit }'],
  'same-reference':['const handle = 0x00E60000 | this._nextProcessAlias++;','const handle = 0x00E60001;'],
  'close-all':['else this._processAliases.delete(handle >>> 0);','else this._processAliases.clear();'],
  'no-retirement':['object.directory.delete(object.pid);','void object.pid;'],
  'isolation':['processObject?.directory || new Map()','processObject?.directory || (WineAssembly._badDirectory ||= new Map())'],
 };
 if(variant==='baseline-host'){
  s=require('node:child_process').execFileSync('git',['show',process.env.TREE_PROCESS_BASE+':host.js'],{cwd:root,encoding:'utf8'});
 }else if(variant==='revert-open'){
  const base=require('node:child_process').execFileSync('git',['show',process.env.TREE_PROCESS_BASE+':host.js'],{cwd:root,encoding:'utf8'});
  const start='  _openProcess(pid, access, inherit) {',end='\n  _closeProcessHandle(handle) {';
  assert.equal(s.split(start).length,2);assert.equal(base.split(start).length,2);
  s=s.slice(0,s.indexOf(start))+base.slice(base.indexOf(start),base.indexOf(end))+s.slice(s.indexOf(end));
 }else{const e=edits[variant];assert(e);assert.equal(s.split(e[0]).length,2);s=s.replace(...e);}
 overrides.set('host.js',Buffer.from(s));save('variant',{variant,sha256:sha(Buffer.from(s))});
}
if(process.env.QUERY_WASM)overrides.set('build/wine-assembly.wasm',fs.readFileSync(process.env.QUERY_WASM));
const roles=family==='parent'?['root','a']:['root','a','b'];
for(const role of roles){const pe=fixture({role,family,code,exitThread,isolation,ancestorExit});inputs.set('binaries/'+role+'.exe',pe);fs.writeFileSync(path.join(output,role+'.exe'),pe);}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(pred,ms=45000){const end=Date.now()+ms;while(!await pred()){assert(Date.now()<end,'bounded public completion missing');await delay(20);}}
async function launch(name){
 const page=await browser.newPage();pages.push(page);activePage=page;const origin='http://127.0.0.1:'+server.address().port,literals=[],errors=[];
 page.on('console',m=>{const s=m.text();if(s.startsWith('[5360-public] '))literals.push(s.slice(14));});page.on('pageerror',e=>errors.push(String(e)));
 await page.setRequestInterception(true);page.on('request',req=>{if(req.url().startsWith(origin+'/')||/^(about:|blob:|data:)/.test(req.url()))void req.continue();else void req.abort();});
 await page.evaluateOnNewDocument(observed=>{
  const R=window.receipts5360={hosts:[],workers:[],links:[],initialized:[],slices:[],fatals:[],logs:[],observed};const Native=Worker;
  window.Worker=class extends Native{
   constructor(...args){super(...args);R.workers.push(this);this.addEventListener('message',e=>{const m=e.data;if(m?.t==='sliceDone'&&observed&&R.slices.length<96)R.slices.push({owner:this.owner5360,eipZero:!m.eip,yield:m.yield,trapped:m.trapped||null});});}
   postMessage(m,...args){if(m?.t==='init'){if(m.forwardGuestLogs||m.forwardGlLogs)throw Error('guest stack/API tracing stays off');this.owner5360={slot:m.slot,endpoint:m.endpointIdentity};}if(m?.t==='initGuestThread')R.initialized.push({...this.owner5360,tid:m.tid+1});return super.postMessage(m,...args);}
   terminate(){this.terminated5360=true;return super.terminate();}
  };
 },!off);
 await page.goto(origin+'/index.html',{waitUntil:'load',timeout:45000});await page.waitForFunction(()=>typeof launchApp==='function');
 await page.evaluate(({name,roles})=>{
  const R=receipts5360,init=WineAssembly.prototype.init,stop=WineAssembly.prototype.stop,create=ThreadManager.prototype.createEvent;
  ThreadManager.prototype.createEvent=function(manual,initial,name){const h=Reflect.apply(create,this,[manual,initial,name]);if(name?.startsWith('5360:')){if(!h)throw Error('marker failed');console.log('[5360-public] '+name.slice(5));}return h;};
  WineAssembly.prototype.init=function(...args){R.hosts.push(this);const log=this.logToUI;this.logToUI=function(message,...rest){if(/fatal:|trapped|worker loop failed/.test(message))R.fatals.push(message);if(/exited|guest main thread is running|fatal:/.test(message))R.logs.push({pid:this.processId,message,exitCode:this._exitCode??null});return Reflect.apply(log,this,[message,...rest]);};return Reflect.apply(init,this,args);};
  WineAssembly.prototype.stop=function(...args){const b=this.guestWorker||this.threadManager?.workerBackend;for(const l of [b?.link,...[...(b?.threadLinks||[])].map(([,l])=>l),...[...(b?._retirementLinks||[])]])if(l&&!R.links.includes(l))R.links.push(l);return Reflect.apply(stop,this,args);};
  apps.authored5360={expandedWorkerCodeCache:true,exe:'binaries/'+name+'.exe',files:roles.filter(r=>r!==name).map(r=>({url:'binaries/'+r+'.exe',vfsPath:'c:\\'+r.toUpperCase()+'.EXE'})),requiredFiles:true,spawnProcesses:true};document.querySelector('#app-select').add(new Option('Authored process family','authored5360'));
 },{name,roles:name==='probe'?['probe']:roles});
 await page.select('#app-select','authored5360');await page.evaluate(()=>{void launchApp();});
 return{page,name,literals,errors};
}
async function outcome(scope){
 const {page,name,literals,errors}=scope;await until(()=>literals.includes((ancestorExit?'a':name)+':done')||literals.some(s=>s.includes(':FAIL:')));
 if(!red&&name==='root'&&!literals.some(s=>s.includes(':FAIL:')))await until(()=>page.evaluate(()=>receipts5360.hosts.every(h=>h._processObject.exited)));
 const state=await page.evaluate(()=>({initialized:receipts5360.initialized,mainWorkers:receipts5360.workers.filter(w=>w.owner5360?.slot===0).map(w=>w.owner5360),logs:receipts5360.logs,fatals:receipts5360.fatals,slices:receipts5360.slices,hosts:receipts5360.hosts.map(h=>({pid:h.processId,exited:h._processObject.exited,code:h._processObject.exitCode}))}));
 save(name+'-outcome',{family,code,exitThread,off,literals,errors,state});assert.equal(errors.length,0);assert.equal(state.fatals.length,0);
 const failed=literals.some(s=>s.includes(':FAIL:'));if(red)assert(failed,'negative control must reach public FAIL');else{assert(!failed,literals.join('\n'));assert(literals.includes((ancestorExit?'a':name)+':done'));assert.equal(state.hosts.length,roles.length+(isolation?1:0));assert.equal(new Set(state.mainWorkers.map(w=>w.endpoint)).size,state.hosts.length,'each guest entered its actual main Worker');}
 return state;
}
async function close(){
 for(const page of pages){if(page.isClosed())continue;const receipt=await page.evaluate(async()=>{const R=receipts5360;for(const h of R.hosts)h.stop();const end=Date.now()+20000;while((R.hosts.some(h=>h.memory)||R.links.some(l=>!l._retirementComplete))&&Date.now()<end)await new Promise(r=>setTimeout(r,20));return{hosts:R.hosts.map(h=>({released:!h.memory,pinned:!!h.memoryPinned,retirement:h._guestRuntimeStopResult??null,directorySize:h._processDirectory?.size??null})),workers:R.workers.map(w=>({owner:w.owner5360,terminated:!!w.terminated5360})),links:R.links.map(l=>({retired:l._retirementComplete,pending:l._pending?.size??0}))};});save('closure-page-'+pages.indexOf(page),receipt);assert(receipt.hosts.every(h=>h.released&&!h.pinned));if(!red)assert(receipt.hosts.every(h=>h.directorySize===0),'all completed identities removed after final reference');assert(receipt.workers.every(w=>w.terminated));assert(receipt.links.every(l=>l.retired&&!l.pending));await page.close();}
}
(async()=>{
 assert.equal(process.versions.node.split('.')[0],'24');
 server=http.createServer((req,res)=>{const file=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html',headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cache-Control':'no-store'};try{assert(!file.split('/').includes('..'));assert(!/(?:^|\/)binaries\//.test(file)||inputs.has(file));if(!cache.has(file))cache.set(file,inputs.get(file)||overrides.get(file)||(file==='api/auth/user'?Buffer.from('{"user":null}'):fs.readFileSync(path.join(root,file))));const bytes=cache.get(file);served.set(file,sha(bytes));res.writeHead(200,{...headers,'Content-Type':file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':file.endsWith('.json')?'application/json':'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404,headers);res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 profile=fs.mkdtempSync('/tmp/tree-process5360-');browser=await puppeteer.launch({executablePath:'/opt/google/chrome/chrome',headless:false,defaultViewport:null,userDataDir:profile,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false,protocolTimeout:10000,args:['--no-sandbox','--no-first-run','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update','--disable-sync']});const child=browser.process();save('chrome',{pid:child.pid,args:child.spawnargs,profile});terminal=new Promise(r=>child.once('close',(code,signal)=>{save('chrome-terminal',{code,signal,stdoutEOF:child.stdout?.readableEnded??null,stderrEOF:child.stderr?.readableEnded??null});r();}));child.stdout?.resume();child.stderr?.resume();
 const main=await launch('root');
 if(isolation){await until(()=>main.literals.includes('root:isolation-window')||main.literals.some(s=>s.includes(':FAIL:')));if(!main.literals.some(s=>s.includes(':FAIL:'))){const bits=main.literals.filter(s=>s.startsWith('root:pid-bit:')).map(s=>Number(s.split(':')[2]));const pid=bits.reduce((n,b)=>(n|2**b)>>>0,0);assert(pid);const pe=fixture({role:'probe',probePid:pid});inputs.set('binaries/probe.exe',pe);fs.writeFileSync(path.join(output,'probe.exe'),pe);await main.page.evaluate(()=>{
 apps.authored5360probe={expandedWorkerCodeCache:true,exe:'binaries/probe.exe',requiredFiles:true};
 document.querySelector('#app-select').add(new Option('Authored unrelated root','authored5360probe'));
 });await main.page.select('#app-select','authored5360probe');await main.page.evaluate(()=>{void launchApp();});
 const probe={...main,name:'probe'};await outcome(probe);
 assert(await main.page.evaluate(()=>receipts5360.hosts.slice(0,2).every(h=>!h._processObject.exited)),'family remains live during unrelated-root probe');}}
 await outcome(main);console.log('PASS',family,code,exitThread?'ExitThread':'ExitProcess',off?'off':'on',red?'expected RED':'GREEN');
})().catch(e=>{save('failure',{error:e.stack});process.exitCode=1;}).finally(async()=>{try{await close();}catch(e){save('closure-failure',{error:e.stack});process.exitCode=1;}if(browser){await browser.close();await terminal;}if(server)await new Promise(r=>server.close(r));if(profile)fs.rmSync(profile,{recursive:true,force:true});save('served',Object.fromEntries(served));save('terminal',{profileRemoved:!profile||!fs.existsSync(profile),exitCode:process.exitCode||0});});

#!/usr/bin/env node
'use strict';
// Opt-in real browser + authored Windows PE. The caller supplies finite native
// custody/resource admission. No original media and no retained-run dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const puppeteer = require('puppeteer');
const { MiniPe } = require('./helpers/mini-pe');
const root = path.resolve(__dirname, '..');
const out = process.env.EVIDENCE_DIR;
assert(out, 'EVIDENCE_DIR required'); fs.mkdirSync(out, { recursive: true });
const save = (n,v) => fs.writeFileSync(path.join(out,n+'.json'),JSON.stringify(v,null,2)+'\n');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function fixture(quit) {
  const p = new MiniPe({ imports: {
    'KERNEL32.dll':['ExitProcess'],
    'USER32.dll':['RegisterClassA','CreateWindowExA','ShowWindow','SetFocus',
      'GetMessageA','DispatchMessageA','DefWindowProcA'],
  } });
  const cls=p.data('cls','RetiredKeyOwner'), title=p.data('title',quit?'Quit fixture':'Surviving fixture');
  const msg=p.data('msg',28), downs=p.data('downs',4), ups=p.data('ups',4);
  const wc=Buffer.alloc(40); wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(cls,36);
  p.data('wc',wc);p.dataLabel('wc',4,'proc');
  const call=(name,args=[])=>{for(const a of [...args].reverse())p.push(a);p.callImport(name);};
  p.label('entry');call('RegisterClassA',[p.addr('wc')]);
  call('CreateWindowExA',[0,cls,title,0x10cf0000,30,30,240,160,0,0,0x400000,0]);
  p.pushEax();p.callImport('SetFocus');
  p.label('loop');call('GetMessageA',[msg,0,0,0]);call('DispatchMessageA',[msg]);p.jmp('loop');
  p.label('proc');p.cmpArg(8,0x100);p.jnz('up');p.incMem(downs);
  p.cmpArg(12,13);p.jnz('def');if(quit)call('ExitProcess',[0]);p.jmp('def');
  p.label('up');p.cmpArg(8,0x101);p.jnz('def');p.incMem(ups);
  p.label('def');p.jmpImport('DefWindowProcA');
  return {bytes:p.build('entry'),downs,ups};
}
const pe=fixture(true),survivor=fixture(false);
let browser,server,profile,closed;
const served=new Map(),errors=[];
async function until(page,predicate) {
  const end=Date.now()+30000;
  while(!await page.evaluate(predicate)){assert(Date.now()<end,'ordinary lifecycle deadline');await new Promise(r=>setTimeout(r,20));}
}
async function main(){
  const inputs=new Map([['binaries/retired-key-quit.exe',pe.bytes],['binaries/retired-key-live.exe',survivor.bytes]]);
  for(const [f,b]of inputs)fs.writeFileSync(path.join(out,path.basename(f)),b);
  server=http.createServer((req,res)=>{
    const f=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
    const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cache-Control':'no-store'};
    try{assert(!f.split('/').includes('..'));assert(!/(?:^|\/)binaries\//.test(f)||inputs.has(f));
      const b=inputs.get(f)||(f==='build/wine-assembly.wasm'&&process.env.KEYUP_MODULE?fs.readFileSync(process.env.KEYUP_MODULE):fs.readFileSync(path.join(root,f)));
      if(served.has(f))assert.equal(served.get(f),sha(b));served.set(f,sha(b));
      res.writeHead(200,{...headers,'Content-Type':f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':f.endsWith('.wasm')?'application/wasm':f.endsWith('.json')?'application/json':'application/octet-stream'});res.end(b);
    }catch{res.writeHead(404,headers);res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  profile=fs.mkdtempSync('/tmp/retired-key-web-');
  fs.mkdirSync(profile+'/tmp');
  browser=await puppeteer.launch({executablePath:process.env.CHROME||'/opt/google/chrome/chrome',headless:false,userDataDir:profile,protocolTimeout:10000,
    env:{...process.env,TMPDIR:profile+'/tmp',TMP:profile+'/tmp',TEMP:profile+'/tmp'},
    handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false,args:['--no-sandbox','--no-first-run','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update','--disable-sync']});
  const child=browser.process();save('chrome',{pid:child.pid,args:child.spawnargs,profile});
  closed=new Promise(r=>child.once('close',(code,signal)=>{save('chrome-terminal',{code,signal});r();}));child.stdout?.resume();child.stderr?.resume();
  const page=await browser.newPage(),origin='http://127.0.0.1:'+server.address().port;
  page.on('pageerror',e=>errors.push(String(e)));
  await page.setRequestInterception(true);page.on('request',q=>void(q.url().startsWith(origin+'/')||/^(about:|blob:|data:)/.test(q.url())?q.continue():q.abort()));
  await page.evaluateOnNewDocument(()=>{window.__keyWorkers=[];const Native=Worker;window.Worker=class extends Native{
    constructor(...args){super(...args);const row={url:String(args[0]),terminated:false};__keyWorkers.push(row);this.__keyRow=row;}
    terminate(){this.__keyRow.terminated=true;return super.terminate();}
  };});
  await page.goto(origin+'/index.html',{waitUntil:'load',timeout:45000});
  await until(page,()=>typeof wineShell?.launchApp==='function');
  await page.evaluate(()=>{
    if(typeof closeReadme==='function')closeReadme();
    apps.retiredKeyLive={exe:'binaries/retired-key-live.exe',files:[],requiredFiles:true};
    apps.retiredKeyQuit={exe:'binaries/retired-key-quit.exe',files:[],requiredFiles:true};
    document.querySelector('#app-select').add(new Option('Authored survivor','retiredKeyLive'));
    document.querySelector('#app-select').add(new Option('Authored Quit','retiredKeyQuit'));
    window.__keyHosts=[];
  });
  // Ordinary shell launches, real native USER focus and DOM bridge input.
  for(const id of ['retiredKeyLive','retiredKeyQuit']){
    await page.evaluate(async id=>{await wineShell.launchApp(id,{beforeRun:w=>{__keyHosts.push(w);}});},id);
    await until(page,()=>__keyHosts.every(w=>w.running)&&Object.values(sharedRenderer.windows).filter(w=>w.visible&&!w.isChild).length>=__keyHosts.length);
  }
  const before=await page.evaluate(()=>({hosts:__keyHosts.length,liveApps:wineShell.runningApps.length,workers:__keyWorkers,windows:Object.values(sharedRenderer.windows).map(w=>({hwnd:w.hwnd,pid:w.processId}))}));save('before',before);
  assert.equal(before.hosts,2);
  await page.evaluate(()=>{
    const w=__keyHosts[1];
    window.__keyDeadMemory=new WeakRef(w.memory);
    window.__keyDeadNative=new WeakRef(w.instance.nativeInstance||w.instance);
  });
  await page.keyboard.down('Enter');
  await until(page,()=>__keyHosts[1]._stopped&&__keyHosts[1].memory===null&&__keyHosts[1].instance===null);
  // This is the actual late balanced menu-Enter order: DOM down, natural
  // guest ExitProcess/Stop/retirement, then the original DOM up.
  await page.keyboard.up('Enter');await page.keyboard.up('Enter');
  const retired=await page.evaluate(()=>{
    const r=sharedRenderer,w=__keyHosts[1],memory=__keyDeadMemory.deref(),native=__keyDeadNative.deref();
    const dead=o=>!!o&&(r._inputOwnerProcess(o)?.exited||
      (memory&&o.exports?.memory===memory)||(native&&(o===native||o.nativeInstance===native)));
    return {exit:w._exitCode,exited:w._processObject.exited,stopped:w._stopped,forced:!!w._guestRuntimeForced,
      runtimeRetired:w._guestRuntimeRetired,memoryReleased:w.memory===null&&w.instance===null,pending:r.inputQueue.length,
      physical:{...r._physicalKeys},owners:['wasm','mainWasm','_keyboardInputWasm'].map(k=>({key:k,dead:dead(r[k])})),
      held:[...(r._keyboardPressOwners||[])].map(([key,o])=>({key,hasMemory:!!o?.keyboardOwner?.exports?.memory,dead:!!o?.keyboardProcess?.exited})),
      queue:r.inputQueue.map(e=>({msg:e.msg,vk:e.wParam,dead:!!e.keyboardProcess?.exited,hasNative:!!e.keyboardOwner?.nativeInstance})),
      workers:__keyWorkers,liveApps:wineShell.runningApps.length,liveSibling:__keyHosts[0].running};
  });save('after-late-balanced-enter',retired);
  assert.equal(retired.exit,0);assert(retired.exited&&retired.stopped&&retired.memoryReleased&&retired.runtimeRetired&&!retired.forced);
  assert.equal(retired.pending,0);assert(Object.values(retired.physical).every(v=>!v));assert(retired.owners.every(o=>!o.dead));assert(retired.held.every(o=>!o.hasMemory&&!o.dead));
  assert(retired.liveSibling);assert.equal(retired.liveApps,1);
  await page.keyboard.press('a');
  await until(page,()=>sharedRenderer.inputQueue.length===0);
  const live=await page.evaluate(({downs,ups})=>{const e=__keyHosts[0].instance.exports;return {downs:e.guest_read32(downs),ups:e.guest_read32(ups),running:__keyHosts[0].running};},survivor);
  save('survivor-delivery',live);assert.equal(live.downs,1);assert.equal(live.ups,1);assert(live.running);
  await page.evaluate(()=>wineShell.stopAllApps());
  await until(page,()=>__keyHosts.every(w=>w.memory===null&&w.instance===null));
  const end=await page.evaluate(()=>({workers:__keyWorkers,liveApps:wineShell.runningApps.length,pending:sharedRenderer.inputQueue.length}));save('retirement',end);
  assert(end.workers.every(w=>w.terminated));assert.equal(end.liveApps,0);assert.equal(end.pending,0);assert.deepEqual(errors,[]);
  console.log('PASS actual browser DOM Enter down -> authored guest ExitProcess -> unforced retirement -> late/duplicate up; survivor unchanged');
}
main().catch(e=>{save('failure',{error:e.stack,errors});console.error(e);process.exitCode=1;}).finally(async()=>{
  if(browser){await browser.close();await closed;}if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}if(profile)fs.rmSync(profile,{recursive:true,force:true});
  save('served',Object.fromEntries(served));save('closure',{errors,profileRemoved:!profile||!fs.existsSync(profile)});
});

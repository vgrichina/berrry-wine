#!/usr/bin/env node
'use strict';
// Browser pending-capture ownership invariant; no Windows or original-game claim.
// Native acquisition/change/unlock, authored DOM blur order, controlled wrapper
// settlement (NOT native permission latency). Positive held control runs first.
// Trusted Chromium input -> actual DOM bridge/renderer -> production host imports
// -> checked authored PE -> public guest x86 DirectInput vtables, real TIDs 1..16.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const puppeteer = require('puppeteer');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const ROOT = path.resolve(__dirname, '..');

async function main() {
  const report = { rows: [], failures: [], errors: [], originalLaunches: 0 };
  const tids = Number(process.env.PENDING_LOCK_TIDS || 16);
  assert(Number.isInteger(tids) && tids >= 1 && tids <= 16);
  report.tids = tids;
  report.servedSources = {};
  const wasm = fs.readFileSync(process.env.PENDING_LOCK_WASM || path.join(ROOT, 'build/wine-assembly.wasm'));
  report.moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const list = index.match(/const WINE_RUNTIME_SCRIPTS = Object.freeze\(\[([^]*?)\]\);/)[1];
  const scripts = [...list.matchAll(/"([^"\n]+\.js)"/g)].map(m => m[1]);
  scripts.splice(scripts.indexOf('lib/host-imports.js') + 1);
  const html = `<style>body{margin:0}canvas{position:absolute;left:40px;top:60px;width:800px;height:720px}
    #screen{opacity:0;z-index:1}#screen-present{pointer-events:none}</style>
    <canvas id="screen-present" width="800" height="720"></canvas><canvas id="screen" width="640" height="480"></canvas>
    ${scripts.map(s => `<script src="/${s}"></script>`).join('')}`;
  // Freeze each served source for this page's entire lifetime.
  const served = new Map(scripts.map(s => [s, fs.readFileSync(
    s === 'lib/browser-input.js' && process.env.PENDING_LOCK_SOURCE || path.join(ROOT,s))]));
  for(const [name,bytes] of served)report.servedSources['/'+name]=crypto.createHash('sha256').update(bytes).digest('hex');
  const server = http.createServer((req, res) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    const name = req.url.split('?')[0];
    if (name === '/') { res.setHeader('Content-Type', 'text/html'); return res.end(html); }
    if (name === '/module.wasm') return res.end(wasm);
    if (!scripts.includes(name.slice(1))) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', 'text/javascript');
    // Run-only exact reversion/mutation route; never rewrites the shared tree.
    const bytes = served.get(name.slice(1));
    report.servedSources[name] = crypto.createHash('sha256').update(bytes).digest('hex');
    res.end(bytes);
  });
  const profile = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'wa-pending-lock-'));
  let browser, browserEnd;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await puppeteer.launch({ headless: true, userDataDir: profile,
      executablePath: process.env.CHROME || await puppeteer.executablePath(),
      defaultViewport: { width: 960, height: 840 },
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-first-run'] });
    report.browser = await browser.version();
    const child = browser.process();
    report.browserPID = child.pid;
    report.browserPipes = { stdout: child.stdout ? 'pending' : 'not-piped',
      stderr: child.stderr ? 'pending' : 'not-piped' };
    child.stdout?.once('end',()=>{report.browserPipes.stdout='EOF';});
    child.stderr?.once('end',()=>{report.browserPipes.stderr='EOF';});
    const close = new Promise(resolve => child.once('close', (code, signal) => {
      report.browserExit = { code, signal }; resolve();
    }));
    browserEnd = close;
    const page = await browser.newPage();
    page.on('pageerror', e => report.errors.push(String(e)));
    await page.goto('http://127.0.0.1:' + server.address().port + '/', { waitUntil: 'load' });
    report.boot = await page.evaluate(async ({ image, loadLibrary, getProc }) => {
      const check = (v, label) => { if (!v) throw Error(label); };
      const c = document.getElementById('screen');
      const r = new Win98Renderer(c);
      const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
      const ctx = { getMemory: () => memory.buffer, renderer: r, wasmMemory: memory,
        resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit() {} };
      const imports = createHostImports(ctx); imports.host.memory = memory;
      imports.host.get_ticks=()=>123;r._guestNowMs=r._inputNowMs=()=>123;
      const module = await WebAssembly.compile(await (await fetch('/module.wasm')).arrayBuffer());
      let instance = await WebAssembly.instantiate(module, imports), e = instance.exports;
      ctx.instance = instance; ctx.exports = e; r.wasm = instance; r.wasmMemory = memory;
      new Uint8Array(memory.buffer).set(image, e.get_staging());
      const { checkLoadPeEntry } = processBoot;
      checkLoadPeEntry(e.load_pe(image.length)); e.init_dx_com_thunks(); e.set_api_log(0);
      const boot = [e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(),
        e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()];
      const alloc = n => { const p = e.guest_alloc(n) >>> 0; check(p, 'allocation'); return p; };
      const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
      const put = (p,b) => b.forEach((v,i)=>e.guest_write8(p+i,v));
      const str = s => { const p=alloc(s.length+1);put(p,[...s].map(c=>c.charCodeAt(0)).concat(0));return p; };
      const stackBase=alloc(512),stack=stackBase+128,codeBase=alloc(1048576);
      let code=codeBase, calls=0;
      function call(entry,args) {
        put(stackBase,Array(512).fill(165));wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
        e.set_esp(stack);e.clear_yield();e.set_eip(entry);
        for(let i=0;i<32&&e.get_eip();i++)e.run(128);
        check(e.get_eip()===0,'bounded guest return');
        check((e.get_esp()>>>0)===stack+4+args.length*4,'stdcall ESP');
        check(e.guest_read8(stackBase)===165&&e.guest_read8(stackBase+511)===165,'stack guards');
        calls++;return e.get_eax()>>>0;
      }
      function com(obj,slot,...args) {
        const b=[0xb8,0,0,0,0,0x8b,0x10,0xff,0xa2,0,0,0,0];
        for(let i=0;i<4;i++){b[1+i]=obj>>>(i*8)&255;b[9+i]=(slot*4)>>>(i*8)&255;}
        const pc=code;code+=32;check(code<codeBase+1048576,'caller space');put(pc,b);
        return call(pc,[obj,...args]);
      }
      const dll=call(rd(loadLibrary),[str('dinput.dll')]);
      const factory=call(rd(getProc),[dll,str('DirectInputCreateA')]);
      const user=call(rd(loadLibrary),[str('user32.dll')]), entries=new Map();
      function api(name,...args) {
        if(!entries.has(name))entries.set(name,call(rd(getProc),[user,str(name)]));
        check(entries.get(name),name);return call(entries.get(name),args);
      }
      const out=alloc(4),guid=alloc(16),fmt=alloc(24),objs=alloc(96),prop=alloc(20);
      const stateArea=alloc(48),state=stateArea+16,dataArea=alloc(672),data=dataArea+16,count=alloc(4),point=alloc(8);
      check(call(factory,[0x400000,0x700,out,0])===0,'factory');const root=rd(out);
      [0x6f1d2b60,0x11cfd5a0,0x4544c7bf,0x00005453].forEach((v,i)=>wr(guid+i*4,v));
      function device() {
        check(com(root,3,guid,out,0)===0,'CreateDevice');const d=rd(out);
        [24,16,2,16,6,objs].forEach((v,i)=>wr(fmt+i*4,v));
        [[0,3],[4,0x103],[8,0x203],[12,0x30c],[13,0x40c],[14,0x50c]].forEach(([ofs,type],i)=>
          [0,ofs,type,0].forEach((v,j)=>wr(objs+i*16+j*4,v)));
        check(com(d,11,fmt)===0,'SetDataFormat');
        [20,16,0,0,32].forEach((v,i)=>wr(prop+i*4,v));check(com(d,6,1,prop)===0,'buffer');return d;
      }
      const mouse=device(),hint=device();
      // A real public DirectDraw exclusive presentation, with production Fit.
      const ddll=call(rd(loadLibrary),[str('ddraw.dll')]);
      const ddFactory=call(rd(getProc),[ddll,str('DirectDrawCreate')]);
      check(call(ddFactory,[0,out,0])===0,'DirectDrawCreate');const dd=rd(out);
      const app={relativeMouse:false,wine:{running:true}};
      const apps=[app];browserInput.wireCanvasInput(c,r,{runningApps:apps});
      const dom=[];document.addEventListener('mousemove',ev=>dom.push({x:ev.clientX,y:ev.clientY,
        dx:ev.movementX,dy:ev.movementY,trusted:ev.isTrusted,buttons:ev.buttons,locked:document.pointerLockElement===c}));
      const lockChanges=[];
      document.addEventListener('pointerlockchange',ev=>lockChanges.push({
        locked:document.pointerLockElement===c,trusted:ev.isTrusted}));
      let hwnd=0;
      const standardRequest=c.requestPointerLock.bind(c),standardExit=document.exitPointerLock.bind(document);
      
      const requests=[];let armed=false,exitCalls=0,heldExit=false,nativeCalls=0;
      function requestWrapper(){
        nativeCalls++;check(window.event?.type==='mousedown'&&window.event.isTrusted,'request only inside trusted DOM down');
        check(this===c&&arguments.length===0,'native method receiver/options');
        const native=standardRequest();
        if(!armed)return native;
        armed=false;
        let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});
        const token={resolve,reject,nativeDone:false};requests.push(token);
        native.then(()=>{token.nativeDone=true;},e=>{token.nativeError=String(e);reject(e);});
        // Authored cancellation through the installed DOM blur binding, after
        // mousedown has published ownership and before native lockchange.
        queueMicrotask(()=>window.dispatchEvent(new Event('blur')));
        return promise;
      }
      c.requestPointerLock=requestWrapper;
      document.exitPointerLock=function(){exitCalls++;if(!heldExit)standardExit();};
window.f={r,app,dom,lockChanges,api,com,mouse,hint,
        arm(){armed=true;heldExit=true;},
        finishExit(){heldExit=false;standardExit();},
        status(){return {exitCalls,nativeCalls,requests:requests.length,nativeDone:requests.at(-1)?.nativeDone,nativeError:requests.at(-1)?.nativeError};},
        settle(reject){const t=requests.at(-1);if(reject)t.reject(new Error('controlled settlement'));else t.resolve();},
        prefixed() {
          // Chromium supplies the real lock. Exercise the legacy method
          // fallback without claiming a native WebKit event implementation.
          c.webkitRequestPointerLock=requestWrapper;c.requestPointerLock=undefined;
          document.webkitExitPointerLock=document.exitPointerLock;document.exitPointerLock=undefined;
        },
        unlock(){(document.exitPointerLock||document.webkitExitPointerLock).call(document);},
        async thread(tid) {
          if(hwnd){check(com(dd,20,hwnd,8)===0,'leave exclusive');api('DestroyWindow',hwnd);}
          if(tid>1){instance=await WebAssembly.instantiate(module,imports);e=instance.exports;e.init_thread(tid-1,...boot);}
          ctx.instance=instance;ctx.exports=e;r.wasm=instance;r.wasmMemory=memory;
          check(e.get_current_thread_id()===tid,'real TID');e.set_api_log(0);
          hwnd=api('CreateWindowExA',0,str('STATIC'),str(''),0x90000000,0,0,640,480,0,0,0x400000,0);
          check(hwnd,'CreateWindow');check(api('GetWindowThreadProcessId',hwnd,0)===tid,'window TID');
          api('SetForegroundWindow',hwnd);
          check(com(dd,20,hwnd,0x11)===0,'exclusive presentation');
          check(com(mouse,13,hwnd,6)===0,'observer NONEXCLUSIVE FOREGROUND');
          check(com(hint,13,hwnd,5)===0,'hint EXCLUSIVE FOREGROUND');
          r.lazyPresentation=true;r.refreshInputPresentation();
          return {tid,hwnd,view:r._exclusivePresentationViewport,transform:r._exclusiveTransform};
        },
        acquire(auto) {
          check(com(mouse,7)===0,'observer Acquire');
          if(auto)check(com(hint,7)===0,'hint Acquire');
          r._captureHintCache=null;app.relativeMouse=auto?undefined:true;
        },
        absolute(auto) {
          if(auto)check(com(hint,8)===0,'hint Unacquire');else app.relativeMouse=false;
          r._captureHintCache=null;
        },
        warp(){check(api('SetCursorPos',320,240)===1,'public SetCursorPos');},
        sample() {
          put(stateArea,Array(48).fill(165));check(com(mouse,9,16,state)===0,'GetDeviceState');
          const immediate=[rd(state)|0,rd(state+4)|0,rd(state+8)|0,...Array.from({length:4},(_,i)=>e.guest_read8(state+12+i))];
          check(e.guest_read8(stateArea)===165&&e.guest_read8(stateArea+47)===165,'state guards');
          function buffered(flags) {
            put(dataArea,Array(672).fill(165));wr(count,32);check(com(mouse,10,20,data,count,flags)===0,'GetDeviceData');
            const n=rd(count);check(n<=32,'record count');
            const records=Array.from({length:n},(_,i)=>Array.from({length:4},(_,j)=>rd(data+i*20+j*4)));
            check(e.guest_read8(dataArea)===165&&e.guest_read8(data+n*20)===165,'buffer guards');return records;
          }
          const peek=buffered(1),records=buffered(0);check(JSON.stringify(peek)===JSON.stringify(records),'PEEK order stable '+JSON.stringify({peek,records}));
          check(buffered(0).length===0,'consumed once');
          check(api('GetCursorPos',point)===1,'GetCursorPos');
          const cursor=[rd(point)|0,rd(point+4)|0];
          const events=r.inputQueue.map(ev=>[ev.msg,ev.hwnd,ev.wParam,ev.lParam>>>0]);r.inputQueue.length=0;
          return{tid:e.get_current_thread_id(),cursor,immediate,records,events,dom:dom.at(-1),buttons:r._mouseButtonsMask,lock:document.pointerLockElement===c,lockChange:lockChanges.at(-1),calls};
        },
        release(){check(com(mouse,8)===0,'observer Unacquire');},
        close(){com(mouse,2);com(hint,2);com(dd,20,hwnd,8);com(dd,2);api('DestroyWindow',hwnd);com(root,2);f.r.wasm=null;f.r.wasmMemory=null;ctx.exports=null;ctx.instance=null;}
      };
      return {checkedPE:true,memoryBytes:memory.buffer.byteLength};
    }, { image: [...makeFixture()], loadLibrary: iat('LoadLibraryA'), getProc: iat('GetProcAddress') });

    const equal=(actual,expected,label)=>{try{assert.deepEqual(actual,expected,label);}catch{report.failures.push({label,actual,expected});}};
    async function read(label){assert.deepEqual(report.errors,[]);const s=await page.evaluate(()=>f.sample());report.rows.push({label,...s});return s;}
    async function lock(on){await page.waitForFunction(on=>document.pointerLockElement=== (on?document.getElementById('screen'):null)&&f.lockChanges.at(-1)?.locked===on,{},on);}
    if(process.env.PENDING_LOCK_PREFIXED)await page.evaluate(()=>f.prefixed());
    for(let tid=Number(process.env.PENDING_LOCK_TID||1);tid<=Number(process.env.PENDING_LOCK_TID||tids);tid++){
      report.rows.push({thread:await page.evaluate(t=>f.thread(t),tid)});
      await page.evaluate(()=>{f.app.relativeMouse=false;});await page.mouse.move(165,240);
      for(const automatic of (process.env.PENDING_LOCK_AUTO?[true]:[false])){
        await page.evaluate(()=>{f.app.relativeMouse=false;});await page.mouse.move(165,240);
        await page.evaluate(a=>f.acquire(a),automatic);await read('drain');
        const nativeBefore=(await page.evaluate(()=>f.status())).nativeCalls;
        await page.evaluate(()=>{const c=document.getElementById('screen');
          for(const type of ['mousedown','mouseup'])c.dispatchEvent(new MouseEvent(type,{bubbles:true,clientX:165,clientY:240,button:0,buttons:type==='mousedown'?1:0}));});
        equal((await page.evaluate(()=>f.status())).nativeCalls,nativeBefore,'synthetic DOM down never requests lock');
        await read('synthetic DOM pair drained');
        const trustedBase=(await page.evaluate(()=>f.status())).nativeCalls;
        // Independent positive: fresh trusted native lock AND owned held guest
        // button, before qualifying a cancellation scenario.
        await page.mouse.down();await lock(true);
        let v=await read('qualified held control T'+tid+' '+automatic);
        assert.equal(v.buttons,1,'control owns button');assert.equal(v.immediate[3],128,'public DI held');
        assert(v.lockChange.trusted,'genuine native lockchange');
        await page.mouse.up();v=await read('control up');
        assert.equal(v.buttons,0);assert.equal(v.immediate[3],0);
        await page.mouse.move(185,230);v=await read('control relative');
        assert.deepEqual(v.immediate.slice(0,2),[20,-10]);assert(v.dom.trusted&&v.dom.locked);
        await page.evaluate(()=>f.unlock());await lock(false);await read('control unlocked');
        if(process.env.PENDING_LOCK_CONTROLS){await page.evaluate(a=>{f.absolute(a);f.release();},automatic);continue;}
        await page.mouse.move(165,240);await read('pre-cancel');
        const exitsBefore=(await page.evaluate(()=>f.status())).exitCalls;
        await page.evaluate(()=>f.arm());await page.mouse.down();
        await page.waitForFunction(()=>f.status().nativeDone===true||!!f.status().nativeError);
        assert.equal((await page.evaluate(()=>f.status())).nativeError,undefined,'native request granted');
        v=await read('cancelled late native grant T'+tid+' '+automatic);
        const status=await page.evaluate(()=>f.status());report.rows.push({label:'late grant status',...status});
        equal(status.exitCalls, exitsBefore+1,'cancelled grant exits once');
        equal(status.nativeCalls,trustedBase+2,'only two trusted requests before late grant');
        await page.evaluate(()=>document.dispatchEvent(new Event('pointerlockchange')));
        equal((await page.evaluate(()=>f.status())).exitCalls,exitsBefore+1,'duplicate change exits once');
        equal(v.buttons,0,'cancelled down released once');equal(v.immediate[3],0,'DI cancelled button clear');
        const before=v.records.filter(x=>x[0]===12).map(x=>[x[0],x[1]]);
        equal(before,[[12,128],[12,0]],'cancelled FIFO pair');
        // Observe actual stream before settling the wrapper. Baseline remains
        // locked; correct controller has requested native unlock already.
        if(v.lock){await page.mouse.move(195,225);v=await read('obsolete stream');equal(v.immediate.slice(0,2),[0,0],'obsolete relative stream suppressed');}
        await page.evaluate(()=>f.settle(false));await page.mouse.up();
        await page.evaluate(()=>f.finishExit());
        await lock(false);await read('late unlocked');
        equal((await page.evaluate(()=>f.status())).nativeCalls,trustedBase+2,'settlement/unlock/motion never retries');
        // Later real trusted acquisition still succeeds without a retry.
        await page.mouse.move(165,240);await page.mouse.down();await lock(true);
        v=await read('later acquired');equal(v.buttons,1,'later down owns button');equal(v.immediate[3],128,'later DI held');
        equal((await page.evaluate(()=>f.status())).nativeCalls,trustedBase+3,'later trusted request admitted');
        await page.mouse.up();await read('later up');await page.evaluate(()=>f.unlock());await lock(false);await read('later unlocked');await page.evaluate(a=>{f.absolute(a);f.release();},automatic);
      }
      console.log('TID '+tid+' controls and pending native grant checked');
    }
    await page.evaluate(()=>f.close());report.guestResourcesReleased=true;report.memoryReleaseACK=null;
    equal(report.errors,[],'no fatal browser errors');
    assert.equal(report.failures.length,0,JSON.stringify(report.failures));
    console.log('PASS pending ownership Chromium/native changes + controlled settlement, public PE DirectInput TID '+(process.env.PENDING_LOCK_TID||1));
  } finally {
    if(browser){await browser.close();await browserEnd;report.browserClosed=true;}
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    fs.rmSync(profile,{recursive:true,force:true});report.profileRemoved=true;
    if(process.env.PENDING_LOCK_REPORT)fs.writeFileSync(process.env.PENDING_LOCK_REPORT,JSON.stringify(report,null,2)+'\n');
  }
}
async function suite(){
  const tids=Number(process.env.PENDING_LOCK_TIDS||16);
  assert(Number.isInteger(tids)&&tids>=1&&tids<=16);
  if(process.env.PENDING_LOCK_TID||tids===1)return main();
  // Chromium limits repeated lock requests within a document/process. Each
  // real TID gets a fresh finite browser scope, never a permission override or
  // a retry after an unqualified acquisition. Only one scope runs at a time.
  const dir=fs.mkdtempSync(path.join(process.env.TMPDIR||os.tmpdir(),'wa-pending-suite-'));
  const combined={cases:[],failures:[],errors:[],originalLaunches:0,tids,complete:false};
  try{
    for(let tid=1;tid<=tids;tid++){
      const output=path.join(dir,tid+'.json');
      const child=require('node:child_process').spawn(process.execPath,[__filename],{
        stdio:'inherit',env:{...process.env,PENDING_LOCK_TID:String(tid),PENDING_LOCK_REPORT:output}});
      const exit=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));});
      assert(fs.existsSync(output),'child must seal report');
      const row=JSON.parse(fs.readFileSync(output,'utf8'));combined.cases.push({tid,exit,...row});
      combined.failures.push(...row.failures.map(v=>({tid,...v})));
      combined.errors.push(...row.errors);
      if(process.env.PENDING_LOCK_REPORT)fs.writeFileSync(process.env.PENDING_LOCK_REPORT,JSON.stringify(combined,null,2)+'\n');
      if(exit.signal||row.errors.length||(exit.code!==0&&!row.failures.length))throw Error('terminal child failure '+JSON.stringify(exit));
    }
    combined.complete=true;
    assert(combined.cases.every(c=>c.exit.code===0),JSON.stringify(combined.failures));
    console.log('PASS '+tids+' fresh Chromium scopes, public guest TIDs 1..'+tids);
  }finally{
    if(process.env.PENDING_LOCK_REPORT)fs.writeFileSync(process.env.PENDING_LOCK_REPORT,JSON.stringify(combined,null,2)+'\n');
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
suite().catch(e=>{console.error(e.stack);process.exitCode=1;});

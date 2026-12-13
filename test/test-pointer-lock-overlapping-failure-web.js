#!/usr/bin/env node
'use strict';
// Two physical buttons through trusted Chromium DOM and the production bridge.
// Public checked-PE DirectInput state/FIFO, real TIDs 1..16.
// Denials are controlled API wrappers, not native permission-policy evidence.
// Each fresh scope proves genuine native acquisition/change/unlock first.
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
  const tids = Number(process.env.OVERLAP_LOCK_TIDS || 16);
  assert(Number.isInteger(tids) && tids >= 1 && tids <= 16);
  report.tids = tids;
  report.servedSources = {};
  const wasm = fs.readFileSync(process.env.OVERLAP_LOCK_WASM || path.join(ROOT, 'build/wine-assembly.wasm'));
  report.moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const sourceCommit=process.env.OVERLAP_LOCK_COMMIT;
  const sourceBytes=name=>sourceCommit
    ? require('node:child_process').execFileSync('git',['show',sourceCommit+':'+name],{cwd:ROOT,maxBuffer:8*1024*1024})
    : fs.readFileSync(path.join(ROOT,name));
  report.sourceCommit=sourceCommit||null;
  const index = sourceBytes('index.html').toString('utf8');
  const list = index.match(/const WINE_RUNTIME_SCRIPTS = Object.freeze\(\[([^]*?)\]\);/)[1];
  const scripts = [...list.matchAll(/"([^"\n]+\.js)"/g)].map(m => m[1]);
  scripts.splice(scripts.indexOf('lib/host-imports.js') + 1);
  const html = `<style>body{margin:0}canvas{position:absolute;left:40px;top:60px;width:800px;height:720px}
    #screen{opacity:0;z-index:1}#screen-present{pointer-events:none}</style>
    <canvas id="screen-present" width="800" height="720"></canvas><canvas id="screen" width="640" height="480"></canvas>
    ${scripts.map(s => `<script src="/${s}"></script>`).join('')}`;
  // Freeze each served source for this page's entire lifetime.
  const served = new Map(scripts.map(s => [s, s==='lib/browser-input.js'
    ? fs.readFileSync(process.env.OVERLAP_LOCK_SOURCE||path.join(ROOT,s)) : sourceBytes(s)]));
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
  const profile = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'wa-overlap-lock-'));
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
      const apps=[app];const physical=[];
      for(const type of ['mousedown','mouseup','mousemove'])window.addEventListener(type,ev=>physical.push({type,button:ev.button,buttons:ev.buttons,x:ev.clientX,y:ev.clientY,trusted:ev.isTrusted}),true);
      const edges=[];
      for(const name of ['handleMouseDown','handleMouseUp']){const original=r[name];r[name]=function(x,y,b,...args){edges.push([name,x,y,b]);return original.call(this,x,y,b,...args);};}
      browserInput.wireCanvasInput(c,r,{runningApps:apps});
      const dom=[];document.addEventListener('mousemove',ev=>dom.push({x:ev.clientX,y:ev.clientY,
        dx:ev.movementX,dy:ev.movementY,trusted:ev.isTrusted,buttons:ev.buttons,locked:document.pointerLockElement===c}));
      const lockChanges=[];
      document.addEventListener('pointerlockchange',ev=>lockChanges.push({
        locked:document.pointerLockElement===c,trusted:ev.isTrusted}));
      let hwnd=0;
      const standardRequest=c.requestPointerLock.bind(c),standardExit=document.exitPointerLock.bind(document);
      
      const requests=[];let mode='native',nativeCalls=0,attempts=0,exitCalls=0;
      function requestWrapper(){
        attempts++;check(window.event?.type==='mousedown'&&window.event.isTrusted,'request only inside trusted DOM down');
        check(this===c&&arguments.length===0,'native method receiver/options');
        if(mode==='native'||mode==='grant'){nativeCalls++;return standardRequest();}
        if(mode==='throw')throw new Error('controlled synchronous denial');
        if(mode==='void')return;
        let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});
        requests.push({resolve,reject});return promise;
      }
      c.requestPointerLock=requestWrapper;
      document.exitPointerLock=function(){exitCalls++;standardExit();};
      window.f={r,app,dom,physical,edges,lockChanges,api,com,mouse,hint,
        mode(value){mode=value;},
        status(){return {exitCalls,nativeCalls,attempts,requests:requests.length};},
        deny(error){
          if(mode!=='void'&&mode!=='throw')requests.at(-1).reject(new Error('controlled asynchronous denial'));
          if(error)document.dispatchEvent(new Event('pointerlockerror'));
        },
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
          return{tid:e.get_current_thread_id(),cursor,immediate,records,events,dom:dom.at(-1),buttons:r._mouseButtonsMask,lock:document.pointerLockElement===c,lockChange:lockChanges.at(-1),calls,physical:physical.splice(0),edges:edges.splice(0)};
        },
        release(){check(com(mouse,8)===0,'observer Unacquire');},
        close(){com(mouse,2);com(hint,2);com(dd,20,hwnd,8);com(dd,2);api('DestroyWindow',hwnd);com(root,2);f.r.wasm=null;f.r.wasmMemory=null;ctx.exports=null;ctx.instance=null;}
      };
      return {checkedPE:true,memoryBytes:memory.buffer.byteLength};
    }, { image: [...makeFixture()], loadLibrary: iat('LoadLibraryA'), getProc: iat('GetProcAddress') });

    const equal=(actual,expected,label)=>{try{assert.deepEqual(actual,expected,label);}catch{report.failures.push({label,actual,expected});}};
    async function read(label){assert.deepEqual(report.errors,[]);const s=await page.evaluate(()=>f.sample());report.rows.push({label,...s});return s;}
    async function lock(on){await page.waitForFunction(on=>document.pointerLockElement=== (on?document.getElementById('screen'):null)&&f.lockChanges.at(-1)?.locked===on,{},on);}
    if(process.env.OVERLAP_LOCK_PREFIXED)await page.evaluate(()=>f.prefixed());
    for(let tid=Number(process.env.OVERLAP_LOCK_TID||1);tid<=Number(process.env.OVERLAP_LOCK_TID||tids);tid++){
      report.rows.push({thread:await page.evaluate(t=>f.thread(t),tid)});
      await page.evaluate(()=>{f.app.relativeMouse=false;});await page.mouse.move(165,240);
      const automatic=!!process.env.OVERLAP_LOCK_AUTO;
      await page.evaluate(a=>f.acquire(a),automatic);await read('drain');
      // Independent positive qualification is fatal if absent, never a defect RED.
      await page.mouse.down();await lock(true);
      let v=await read('native held positive');
      assert.equal(v.buttons,1);assert.equal(v.immediate[3],128);assert(v.lockChange.trusted);
      await page.mouse.up();v=await read('native UP positive');assert.equal(v.buttons,0);assert.equal(v.immediate[3],0);
      await page.mouse.move(185,230);v=await read('native counts positive');
      assert.deepEqual(v.immediate.slice(0,2),[20,-10]);assert(v.dom.trusted&&v.dom.locked);
      await page.evaluate(()=>f.unlock());await lock(false);v=await read('native unlock positive');assert(v.lockChange.trusted);
      // Fit maps CSS (165,240)->(100,96), (185,255)->(116,108),
      // (210,270)->(136,120). Y = floor((floor((CSSy-60)*480/720)*720/480-60)*480/600).
      // These independently literal values precede any candidate.
      await page.mouse.move(165,240);await read('position for chord');
      const mode=process.env.OVERLAP_LOCK_MODE||'promise-error';await page.evaluate(m=>f.mode(m),mode);
      const all=[];const step=async label=>{const row=await read(label);all.push(row);return row;};
      if(mode==='grant'){
        await page.mouse.down({button:'left'});await lock(true);await step('grant LEFT');
        await page.mouse.down({button:'right'});v=await step('grant RIGHT overlaps');
        equal(v.immediate.slice(3,5),[128,128],'granted chord both held');
        await page.mouse.move(185,230);v=await step('grant movement both held');equal(v.immediate.slice(0,2),[0,0],'granted acquisition movement gated');
        await page.mouse.up({button:'left'});v=await step('grant LEFT UP');equal(v.immediate.slice(3,5),[0,128],'granted RIGHT retained');
        await page.mouse.move(195,225);v=await step('grant movement RIGHT held');equal(v.immediate.slice(0,2),[0,0],'grant gate retained until last UP');
        await page.mouse.up({button:'right'});v=await step('grant RIGHT UP');equal(v.immediate.slice(3,5),[0,0],'granted balanced chord');
        await page.mouse.move(215,215);v=await step('grant free relative');equal(v.immediate.slice(0,2),[20,-10],'grant counts resume after last UP');
        equal(all.flatMap(v=>v.records).map(r=>[r[0],r[1]|0]),[[12,128],[13,128],[12,0],[13,0],[0,20],[4,-10]],'granted public FIFO order');
        equal(all.flatMap(v=>v.events).filter(e=>[0x201,0x202,0x204,0x205].includes(e[0])).map(e=>[e[0],e[2],e[3]&65535,e[3]>>>16]),
          [[0x201,1,100,96],[0x204,3,100,96],[0x202,2,100,96],[0x205,0,100,96]],'granted WM virtual cursor edges');
        await page.evaluate(()=>f.unlock());await lock(false);await read('grant unlocked');
        await page.evaluate(a=>{f.absolute(a);f.release();},automatic);continue;
      }
      const settleAfterUp=!!process.env.OVERLAP_LOCK_SETTLE_AFTER_UP;
      assert(!settleAfterUp||mode!=='throw','post-UP settlement needs asynchronous wrapper');
      await page.mouse.down({button:'left'});v=await step('LEFT DOWN');
      equal(v.immediate.slice(3,5),[128,0],'LEFT held');
      await page.mouse.down({button:'right'});v=await step('RIGHT DOWN overlaps LEFT');
      equal(v.immediate.slice(3,5),[128,128],'both physical buttons retained');
      equal(v.buttons,3,'renderer both held');
      if(mode!=='throw'){
        await page.mouse.move(175,245);v=await step('pending chord movement');
        equal(v.immediate.slice(0,2),[0,0],'pending motion not guest relative counts');
        if(settleAfterUp){await page.mouse.up({button:'left'});v=await step('pending LEFT UP');equal(v.immediate.slice(3,5),[0,128],'pending RIGHT still owned');}
        await page.evaluate(error=>f.deny(error),mode==='void'||mode==='promise-error');
      }
      await page.mouse.move(185,255);v=await step('failed request absolute fallback');
      equal(v.cursor,[116,108],'fallback absolute cursor');equal(v.immediate.slice(0,2),[16,12],'fallback physical absolute counts');
      equal(v.immediate.slice(3,5),settleAfterUp?[0,128]:[128,128],'denial preserves physically held buttons');
      if(!settleAfterUp){await page.mouse.up({button:'left'});v=await step('LEFT UP while RIGHT held');
      equal(v.immediate.slice(3,5),[0,128],'LEFT only released');}
      await page.mouse.move(210,270);v=await step('absolute motion between UPs');
      equal(v.cursor,[136,120],'later physical absolute cursor');equal(v.immediate.slice(0,2),[20,12],'legitimate motion between UPs');
      await page.mouse.up({button:'right'});v=await step('RIGHT UP latest point');
      equal(v.immediate,[0,0,0,0,0,0,0],'both released without phantom counts');equal(v.cursor,[136,120],'final cursor retains latest physical point');
      const rawRecords=all.flatMap(v=>v.records);
      equal(rawRecords.map(r=>r[2]),Array(rawRecords.length).fill(123),'deterministic DI timestamps');
      for(let i=1;i<rawRecords.length;i++)equal(rawRecords[i][3],rawRecords[i-1][3]+1,'ordered DI sequence numbers');
      const rows=rawRecords.map(r=>[r[0],r[1]|0]);
      equal(rows,settleAfterUp?[[12,128],[13,128],[12,0],[0,16],[4,12],[0,20],[4,12],[13,0]]:[[12,128],[13,128],[0,16],[4,12],[12,0],[0,20],[4,12],[13,0]],'literal public DI FIFO edges and axes');
      const physical=all.flatMap(v=>v.physical).filter(e=>e.type!=='mousemove');
      equal(physical.map(e=>[e.type,e.button,e.buttons,e.x,e.y,e.trusted]),[
        ['mousedown',0,1,165,240,true],['mousedown',2,3,165,240,true],
        ['mouseup',0,2,settleAfterUp?175:185,settleAfterUp?245:255,true],['mouseup',2,0,210,270,true]],'trusted DOM chord bitmap and latest coordinates');
      const edges=all.flatMap(v=>v.events).filter(e=>[0x201,0x202,0x204,0x205].includes(e[0]));
      equal(edges.map(e=>[e[0],e[2],e[3]&65535,e[3]>>>16]),[
        [0x201,1,100,96],[0x204,3,100,96],[0x202,2,settleAfterUp?100:116,settleAfterUp?96:108],[0x205,0,136,120]],'renderer WM edge order and physical fallback UP mapping');
      // A new physical activation can acquire normally after complete denial.
      await page.evaluate(()=>f.mode('native'));await page.mouse.move(165,240);await read('later position');
      await page.mouse.down();await lock(true);v=await read('later native acquisition');
      equal(v.immediate[3],128,'later activation held');assert(v.lockChange.trusted);
      await page.mouse.up();await read('later up');await page.evaluate(()=>f.unlock());await lock(false);await read('later unlocked');
      await page.evaluate(a=>{f.absolute(a);f.release();},automatic);
      console.log('TID '+tid+' '+mode+' trusted chord checked');
    }
    await page.evaluate(()=>f.close());report.guestResourcesReleased=true;report.memoryReleaseACK=null;
    equal(report.errors,[],'no fatal browser errors');
    assert.equal(report.failures.length,0,JSON.stringify(report.failures));
    console.log('PASS overlapping failed capture Chromium/public PE DirectInput TID '+(process.env.OVERLAP_LOCK_TID||1));
  } finally {
    if(browser){await browser.close();await browserEnd;report.browserClosed=true;}
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    fs.rmSync(profile,{recursive:true,force:true});report.profileRemoved=true;
    if(process.env.OVERLAP_LOCK_REPORT)fs.writeFileSync(process.env.OVERLAP_LOCK_REPORT,JSON.stringify(report,null,2)+'\n');
  }
}
async function suite(){
  const tids=Number(process.env.OVERLAP_LOCK_TIDS||16);
  assert(Number.isInteger(tids)&&tids>=1&&tids<=16);
  if(process.env.OVERLAP_LOCK_TID||tids===1)return main();
  // Chromium limits repeated lock requests within a document/process. Each
  // real TID gets a fresh finite browser scope, never a permission override or
  // a retry after an unqualified acquisition. Only one scope runs at a time.
  const dir=fs.mkdtempSync(path.join(process.env.TMPDIR||os.tmpdir(),'wa-overlap-suite-'));
  const combined={cases:[],failures:[],errors:[],originalLaunches:0,tids,complete:false};
  try{
    for(let tid=1;tid<=tids;tid++){
      const output=path.join(dir,tid+'.json');
      const child=require('node:child_process').spawn(process.execPath,[__filename],{
        stdio:'inherit',env:{...process.env,OVERLAP_LOCK_TID:String(tid),OVERLAP_LOCK_REPORT:output}});
      const exit=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));});
      assert(fs.existsSync(output),'child must seal report');
      const row=JSON.parse(fs.readFileSync(output,'utf8'));combined.cases.push({tid,exit,...row});
      combined.failures.push(...row.failures.map(v=>({tid,...v})));
      combined.errors.push(...row.errors);
      if(process.env.OVERLAP_LOCK_REPORT)fs.writeFileSync(process.env.OVERLAP_LOCK_REPORT,JSON.stringify(combined,null,2)+'\n');
      if(exit.signal||row.errors.length||(exit.code!==0&&!row.failures.length))throw Error('terminal child failure '+JSON.stringify(exit));
    }
    combined.complete=true;
    assert(combined.cases.every(c=>c.exit.code===0),JSON.stringify(combined.failures));
    console.log('PASS '+tids+' fresh Chromium scopes, public guest TIDs 1..'+tids);
  }finally{
    if(process.env.OVERLAP_LOCK_REPORT)fs.writeFileSync(process.env.OVERLAP_LOCK_REPORT,JSON.stringify(combined,null,2)+'\n');
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
suite().catch(e=>{console.error(e.stack);process.exitCode=1;});

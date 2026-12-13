#!/usr/bin/env node
'use strict';
// Browser mapping invariant, not a Windows reference or an original-game test.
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
  const tids = Number(process.env.MOUSE_TRANSITION_TIDS || 16);
  assert(Number.isInteger(tids) && tids >= 1 && tids <= 16);
  report.tids = tids;
  report.servedSources = {};
  const wasm = fs.readFileSync(process.env.MOUSE_TRANSITION_WASM || path.join(ROOT, 'build/wine-assembly.wasm'));
  report.moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const list = index.match(/const WINE_RUNTIME_SCRIPTS = Object.freeze\(\[([^]*?)\]\);/)[1];
  const scripts = [...list.matchAll(/"([^"\n]+\.js)"/g)].map(m => m[1]);
  scripts.splice(scripts.indexOf('lib/host-imports.js') + 1);
  const html = `<style>body{margin:0}canvas{position:absolute;left:40px;top:60px;width:800px;height:720px}
    #screen{opacity:0;z-index:1}#screen-present{pointer-events:none}</style>
    <canvas id="screen-present" width="800" height="720"></canvas><canvas id="screen" width="640" height="480"></canvas>
    ${scripts.map(s => `<script src="/${s}"></script>`).join('')}`;
  const server = http.createServer((req, res) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    const name = req.url.split('?')[0];
    if (name === '/') { res.setHeader('Content-Type', 'text/html'); return res.end(html); }
    if (name === '/module.wasm') return res.end(wasm);
    if (!scripts.includes(name.slice(1))) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', 'text/javascript');
    // Run-only exact reversion/mutation route; never rewrites the shared tree.
    const override = name === '/lib/renderer-input.js' && process.env.MOUSE_TRANSITION_RENDERER;
    const bytes = fs.readFileSync(override || path.join(ROOT, name));
    report.servedSources[name] = crypto.createHash('sha256').update(bytes).digest('hex');
    res.end(bytes);
  });
  const profile = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'wa-mouse-transition-'));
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
      browserInput.wireCanvasInput(c,r,{runningApps:[app]});
      const dom=[];document.addEventListener('mousemove',ev=>dom.push({x:ev.clientX,y:ev.clientY,
        dx:ev.movementX,dy:ev.movementY,trusted:ev.isTrusted,buttons:ev.buttons,locked:document.pointerLockElement===c}));
      const lockChanges=[];
      document.addEventListener('pointerlockchange',ev=>lockChanges.push({
        locked:document.pointerLockElement===c,trusted:ev.isTrusted}));
      let hwnd=0;
      const standardRequest=c.requestPointerLock.bind(c),standardExit=document.exitPointerLock.bind(document);
      window.f={r,app,dom,lockChanges,api,com,mouse,hint,
        prefixed() {
          // Chromium supplies the real lock. Exercise the legacy method
          // fallback without claiming a native WebKit event implementation.
          c.webkitRequestPointerLock=standardRequest;c.requestPointerLock=undefined;
          document.webkitExitPointerLock=standardExit;document.exitPointerLock=undefined;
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

    const equal = (actual, expected, label) => {
      try { assert.deepEqual(actual, expected, label); }
      catch { report.failures.push({ label, actual, expected }); }
    };
    async function sample(label, expectedAxes, expectedCursor, expectedRecords) {
      assert.deepEqual(report.errors,[],'fatal page error');
      const s=await page.evaluate(()=>f.sample());report.rows.push({label,...s});
      equal(s.immediate,[...expectedAxes,0,0,0,0,0],label+' immediate');
      equal(s.cursor,expectedCursor,label+' cursor');
      equal(s.records.map(v=>[v[0],v[1]|0]),expectedRecords,label+' FIFO');
      equal(s.records.map(v=>v[2]),s.records.map(()=>123),label+' FIFO timestamp');
      for(let i=1;i<s.records.length;i++)assert.equal(s.records[i][3],(s.records[i-1][3]+1)>>>0,'FIFO sequence');
      equal(s.buttons,0,label+' no held buttons');
      return s;
    }
    for(let tid=1;tid<=tids;tid++) {
      report.rows.push({thread:await page.evaluate(t=>f.thread(t),tid)});
      // Canvas CSS (40,60) 800x720, 640x480 guest Fit: image y=60..660,
      // Guest anchor (100,96) is CSS (165,240). +5,+5 CSS maps to
      // guest (104,99): floor rounding gives the literal delta (+4,+3).
      await page.evaluate(()=>{f.app.relativeMouse=false;});
      await page.mouse.move(165,240);
      for(const automatic of [false,true]) {
        await page.evaluate(a=>f.acquire(a),automatic);
        await page.mouse.click(165,240);
        await page.waitForFunction(()=>document.pointerLockElement===document.getElementById('screen')&&f.lockChanges.at(-1)?.locked===true);
        const click=await page.evaluate(()=>f.sample());report.rows.push({label:'acquisition',...click});
        equal(click.immediate,[0,0,0,0,0,0,0],'click released physical buttons');
        // Controlled single motion while locked. DOM client coordinates stay frozen.
        await page.mouse.move(185,230);
        const locked=await sample('T'+tid+' locked '+automatic,[20,-10],[120,86],[[0,20],[4,-10]]);
        assert(locked.dom.trusted&&locked.dom.locked);assert.equal(locked.dom.dx,20);assert.equal(locked.dom.dy,-10);
        await page.evaluate(()=>f.warp());
        await page.evaluate(a=>{f.absolute(a);if(!a)f.unlock();},automatic);
        await page.waitForFunction(()=>document.pointerLockElement===null&&f.lockChanges.at(-1)?.locked===false);
        const loss=await sample('T'+tid+' loss '+automatic,[0,0],[320,240],[]);
        // CDP remembers its last virtual target; Chromium restores the actual
        // pointer to the capture anchor. Log both coordinates and movement.
        await page.mouse.move(170,245);
        const first=await sample('T'+tid+' first absolute '+automatic,[4,3],[104,99],[[0,4],[4,3]]);
        assert(first.dom.trusted&&!first.dom.locked);
        equal(first.events.filter(v=>v[0]===512).map(v=>[v[2],v[3]]),[[0,0x00630068]],'absolute WM coords');
        await page.mouse.move(165,240);
        await sample('T'+tid+' return '+automatic,[-4,-3],[100,96],[[0,-4],[4,-3]]);
        await page.evaluate(()=>f.release());
      }
      console.log('TID '+tid+' explicit/automatic cycles checked');
    }
    // Two small boundary cases retain unread locked input across the change.
    // The first also exercises the actual legacy method fallback. Neither
    // GetDeviceState nor GetDeviceData may cancel or reorder the old motion.
    await page.evaluate(()=>f.prefixed());
    for(const stationary of [false,true]) {
      await page.evaluate(()=>f.acquire(false));
      await page.mouse.click(165,240);
      await page.waitForFunction(()=>document.pointerLockElement!==null&&f.lockChanges.at(-1)?.locked===true);
      const click=await page.evaluate(()=>f.sample());
      equal(click.records.map(v=>[v[0],v[1]|0]),[[12,128],[12,0]],'legacy acquisition edges');
      await page.mouse.move(185,230);
      await page.evaluate(()=>{f.warp();f.absolute(false);f.unlock();});
      await page.waitForFunction(()=>document.pointerLockElement===null&&f.lockChanges.at(-1)?.locked===false);
      await page.mouse.move(stationary?165:170,stationary?240:245);
      await sample('legacy unread '+stationary,stationary?[20,-10]:[24,-7],
        stationary?[100,96]:[104,99],stationary?[[0,20],[4,-10]]:[[0,20],[4,-10],[0,4],[4,3]]);
      await page.mouse.move(165,240);await page.evaluate(()=>f.sample());
      await page.evaluate(()=>f.release());
    }
    await page.evaluate(()=>f.close());report.guestResourcesReleased=true;report.memoryReleaseACK=null;
    equal(report.errors,[],'no fatal browser errors');
    assert.equal(report.failures.length,0,JSON.stringify(report.failures));
    console.log('PASS trusted Chromium lock/unlock, production bridge and public PE DirectInput consumers TIDs 1..'+tids);
  } finally {
    if(browser){await browser.close();await browserEnd;report.browserClosed=true;}
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    fs.rmSync(profile,{recursive:true,force:true});report.profileRemoved=true;
    if(process.env.MOUSE_TRANSITION_REPORT)fs.writeFileSync(process.env.MOUSE_TRANSITION_REPORT,JSON.stringify(report,null,2)+'\n');
  }
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});

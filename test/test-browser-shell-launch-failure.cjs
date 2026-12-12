'use strict';
// Whole production launchVfsExe -> launchApp, including mounting, overlay,
// beforeRun and failure cleanup. Host initialization/image loading/stop and
// DOM are explicit stand-ins: no host.js, guest execution or renderer focus.
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const {createBrowserShell} = require(root+'/lib/browser-shell');
const {VirtualFS} = require(root+'/lib/filesystem');
const OverlayStore = require(root+'/lib/overlay-store');
const VfsOverlay = require(root+'/lib/vfs-overlay');
const processBoot = require(root+'/lib/process-boot');
const dllRegistry = require(root+'/lib/dll-registry');
const exe = 'C:\\Probe\\child.exe', output = 'C:\\Probe\\output.ini';
function put(vfs,file,text) {
 const bytes=Buffer.from(text), h=vfs.createFile(file,0x40000000,2);
 assert(h); assert(vfs.writeFile(h,bytes,bytes.length).ok); assert(vfs.closeHandle(h));
}
const globals=['document','window','location','Win98Renderer','WineAssembly','DllLoader'];
const saved=globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
const hosts=[], launches=[], failures=[], overlays=[];
const observedOverlay = {
 ...VfsOverlay,
 attach(...args) {
  const overlay = VfsOverlay.attach(...args), detach = overlay.detach;
  const record = {overlay, calls:0, pending:null};
  overlays.push(record);
  overlay.detach = () => { record.calls++; return record.pending = detach(); };
  return overlay;
 },
};
let mode='beforeRun', shell;
const elements={'app-select':{value:''},screen:{focus(){}},log:{textContent:''},status:{textContent:''}};
class BoundaryHost {
 constructor() { hosts.push(this); this.processId=hosts.length; this._helpCtx={vfs:new VirtualFS()}; this.memory={buffer:new ArrayBuffer(16)}; this.instance={exports:{}}; this.stops=0; this.runs=0; }
 hasGuestExport(){return false;}
 primeAudio(){}
 async init(){ this.initialized=true; if(mode==='init') throw new Error('controlled init rejection'); }
 async loadExe(file,opts){assert.equal(Buffer.from(opts.bytes).toString(),'inert fixture bytes'); return true;}
 async loadDlls(dlls){assert.deepEqual(dlls,[]);}
 run(){this.running=true; this.runs++;}
 startBackgroundAssets(){}
 stop(){this.stops++; this.running=false; this._stopped=true; this._helpCtx.vfs.closeAllDiskHandles(); this.onStopped(this);}
}
function check(name,condition,detail){console.log(JSON.stringify({name,pass:!!condition,detail})); if(!condition) failures.push(name);}
const watchdog=setTimeout(()=>{console.error('fixture watchdog'); process.exit(2);},5000);
(async()=>{
 try {
  globalThis.document={getElementById:id=>elements[id]||null,querySelector:()=>null};
  globalThis.window={browserInput:{wireCanvasInput(){}},OverlayStore,VfsOverlay:observedOverlay,processBoot,dllRegistry};
  globalThis.location={search:'?debug',href:'http://localhost/?debug'};
  globalThis.Win98Renderer=class{constructor(){this.windows={};} repaint(){}};
  globalThis.WineAssembly=BoundaryHost;
  globalThis.DllLoader={detectRequiredDlls:()=>[]};
  shell=createBrowserShell({apps:{},singleApp:false,debugMode:true,screenCanvasSize:()=>({w:640,h:480}),appendDebugLog(){}});
  const launch=shell.launchApp;
  shell.launchApp=(...args)=>{const p=launch(...args); launches.push(p); return p;};
  const vfs=new VirtualFS(); put(vfs,exe,'inert fixture bytes');
  const parent={_helpCtx:{vfs},memory:{},running:true,processId:90};
  shell.runningApps.push({wine:parent,name:'parent'});
  for(const tracked of [false,true]) {
   const exits=[];
   mode='beforeRun';
   assert(shell.launchVfsExe(exe,parent,'C:\\Probe','',{
    bypassSingleApp:tracked,showCmd:0,
    beforeRun:async child=>{assert(child.initialized); assert(child._vfsOverlay); child.overlayAtFailure=child._vfsOverlay; child.wrappedWrite=child._helpCtx.vfs.writeFile; put(child._helpCtx.vfs,output,'failed output'); throw new Error('controlled beforeRun rejection');},
    onExit:child=>exits.push(child),
   }));
   await launches.at(-1);
   await new Promise(resolve=>setImmediate(resolve));
   const failed=hosts.at(-1), stale=failed.onStopped;
   const failedOverlay = overlays.find(r=>r.overlay===failed.overlayAtFailure);
   if(failedOverlay.pending) await failedOverlay.pending;
   check('failed child stopped once '+tracked,failed.stops===1,{stops:failed.stops});
   check('failed launch exits once '+tracked,exits.length===1,{exits:exits.length});
   check('failed overlay detached '+tracked,failed._helpCtx.vfs.writeFile!==failed.wrappedWrite);
   check('actual detach called once '+tracked,failedOverlay.calls===1,{calls:failedOverlay.calls});
   check('failed overlay ownership cleared '+tracked,failed._vfsOverlay===null&&failed._flushVfsOverlay===null&&failed._vfsOverlayTimer===null);
   check('failed child cannot publish '+tracked,!vfs.files.has(vfs._normPath(output)));
   check('parent ownership preserved '+tracked,shell.runningApps.length===1&&shell.runningApps[0].wine===parent&&parent._helpCtx.vfs===vfs&&!parent._stopped);
   mode='success';
   const nextExits=[];
   assert(shell.launchVfsExe(exe,parent,'C:\\Probe','', {showCmd:0,onExit:child=>nextExits.push(child)}));
   await launches.at(-1);
   const next=hosts.at(-1);
   assert.equal(next.runs,1,elements.log.textContent);
   stale(failed); stale(failed);
   check('late failed exit remains single '+tracked,exits.length===1,{exits:exits.length});
   check('late callback preserves subsequent launch '+tracked,shell.currentWine===next&&next.running&&next.stops===0&&shell.runningApps.some(r=>r.wine===next));
   check('late callback cannot merge '+tracked,!vfs.files.has(vfs._normPath(output)));
   check('late callback cannot detach twice '+tracked,failedOverlay.calls===1);
   next.stop();
   next.onStopped(next);
   check('successful child exit retains identity once '+tracked,nextExits.length===1&&nextExits[0]===next);
  }
  mode='init'; const exits=[];
  assert(shell.launchVfsExe(exe,parent,'C:\\Probe','',{bypassSingleApp:true,onExit:child=>exits.push(child),showCmd:0}));
  await launches.at(-1);
  check('partial init stopped once',hosts.at(-1).stops===1);
  check('partial init notified once',exits.length===1,{exits:exits.length});
  check('no guest execution in failures',hosts.filter(h=>h.stops&&h.runs===0).length===3);
  vfs.closeAllDiskHandles();
  console.log('MODULES '+JSON.stringify(Object.keys(require.cache).filter(p=>p.startsWith(root+'/lib/'))));
 } finally {
  for(const r of overlays){if(r.pending) await r.pending; else await r.overlay.detach();}
  for(const h of hosts) h._helpCtx.vfs.closeAllDiskHandles();
  clearTimeout(watchdog);
  for(const [k,d] of saved){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
 }
 assert.deepEqual(failures,[],'production cleanup failures');
})().catch(e=>{console.error(e);process.exitCode=1;});

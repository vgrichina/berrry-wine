'use strict';
// Whole shell launch; image loading, devices and the snapshot owner are
// explicit boundaries. Tests the launch connection, not snapshot state codecs.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const hostRealm={console,TextEncoder,TextDecoder,URLSearchParams,setTimeout,clearTimeout,AbortController,
 DllLoader:{loadDlls(){throw Error('the Worker owns DLL execution');}}};
vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'),'utf8')+'\nglobalThis.Host=WineAssembly;',hostRealm,{filename:'host.js'});
const ownerRealm=vm.createContext({TextEncoder,TextDecoder,crypto:require('node:crypto').webcrypto,
 SnapshotRegistry:require('../lib/snapshot/registry'),SnapshotVfsPart:require('../lib/snapshot/vfs-part')});
vm.runInContext(fs.readFileSync(require.resolve('../lib/snapshot/browser-owner.js'),'utf8'),ownerRealm,{filename:'browser-owner.js'});
const {createBrowserShell}=require(process.cwd()+'/lib/browser-shell');
const {VirtualFS}=require(process.cwd()+'/lib/filesystem');
const processBoot=require(process.cwd()+'/lib/process-boot');
const dllRegistry=require(process.cwd()+'/lib/dll-registry');
const keys=['document','window','location','Win98Renderer','WineAssembly','DllLoader'];
const saved=keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
const elements={'app-select':{value:''},screen:{focus(){}},log:{textContent:''},status:{textContent:''}};
const hosts=[],bytes=Buffer.from('inert shell snapshot fixture');let mode='normal',gate;
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
class BoundaryHost extends hostRealm.Host {
 constructor(){super();hosts.push(this);this.events=[];this.processId=hosts.length;this._helpCtx=this.hostCtx={vfs:new VirtualFS()};this.runs=0;this.instance={exports:{}};this.memory={buffer:new ArrayBuffer(16)};this.guestWorker={threadLinks:new Map(),loadDlls:async()=>[]};}
 enableBrowserSnapshots(options){assert(!this.initialized);this.events.push('arm');this.options=options;
  if(mode==='arm-failure')throw Error('controlled arm failure');
  this._browserSnapshotOwner=new ownerRealm.BrowserSnapshotOwner(this,options);
  this._browserSnapshotOwner.ctx=this.hostCtx;
  const boot=this._browserSnapshotOwner.boot.bind(this._browserSnapshotOwner);
  this._browserSnapshotOwner.boot=async()=>{this.events.push('boot');assert(this.loaded&&this.dlls);
   assert.equal(this.running,true,'real loadDlls readiness is not an installed guest loop');
   assert.throws(()=>hostRealm.Host.prototype.run.call({...this,_browserSnapshotOwner:{booted:false}}),/await the browser snapshot boot boundary before run/);
   if(mode==='boot-failure')throw Error('controlled boot failure');if(mode==='pending')await gate.promise;
   await boot();};
  return this._browserSnapshotOwner;
 }
 hasGuestExport(){return false;}primeAudio(){}
 async init(){this.events.push('init');this.initialized=true;this._browserSnapshotOwner?.addInstance(this.instance,'main',0);}
 async loadExe(file,opts){assert.deepEqual(Buffer.from(opts.bytes),bytes);this.events.push('load');this.loaded=true;return true;}
 async loadDlls(){await super.loadDlls([]);this.events.push('dlls');this.dlls=true;assert.equal(this.running,true);}
 run(){assert(!this._stopped);if(this.options){assert(this._browserSnapshotOwner.booted);this._browserSnapshotOwner.wrapStep(async()=>{});}this.events.push('run');this.running=true;this.runs++;}
 startBackgroundAssets(){}
 stop(){this._stopped=true;this.running=false;this.events.push('stop');if(this._vfsOverlayTimer)clearInterval(this._vfsOverlayTimer);this.onStopped?.(this);}
}
const watchdog=setTimeout(()=>{console.error('shell snapshot test deadline');process.exit(2);},5000);
(async()=>{let shell;try{
 globalThis.document={getElementById:id=>elements[id]||null,querySelector:()=>null};
 globalThis.location={search:'?debug',href:'http://localhost/?debug'};
 globalThis.window={processBoot,dllRegistry,OverlayStore:require(process.cwd()+'/lib/overlay-store'),VfsOverlay:require(process.cwd()+'/lib/vfs-overlay'),browserInput:{wireCanvasInput(){}}};
 globalThis.Win98Renderer=class{constructor(){this.windows={};}repaint(){}};
 globalThis.WineAssembly=BoundaryHost;globalThis.DllLoader={detectRequiredDlls:()=>[]};
 const apps={probe:{dynamic:true,exe:'C:\\probe.exe',exeBytes:()=>bytes,dlls:[],files:[]}};
 shell=createBrowserShell({apps,singleApp:false,debugMode:true,screenCanvasSize:()=>({w:640,h:480})});
 await shell.launchApp('probe');let h=hosts.at(-1);assert.deepEqual(h.events,['init','load','dlls','run']);assert.equal(h._browserSnapshotOwner,undefined);h.stop();
 const options={maxOutputBytes:1024,maxChunkBytes:1024,maxChunks:32};
 await shell.launchApp('probe',{browserSnapshots:options,beforeRun:async w=>{const o=w._browserSnapshotOwner;assert(o.booted);assert.equal(w.running,true);w.events.push('restore');
  // The actual owner must admit DLL readiness before entering its existing
  // transaction boundary. State codecs have independent full-state coverage.
  o.readSnapshot=async()=>[];o.admit=()=>({});let entered=false;
  o.boundary=async()=>{await Promise.resolve();entered=true;return 'fresh';};
  assert.equal(await o.restore(new Uint8Array()),'fresh');assert(entered);}});
 h=hosts.at(-1);assert.equal(h.options,options);assert.deepEqual(h.events,['arm','init','load','dlls','boot','restore','run']);h.stop();
 for(mode of ['arm-failure','boot-failure']){let called=false;await shell.launchApp('probe',{browserSnapshots:options,beforeRun(){called=true;}});h=hosts.at(-1);assert.equal(h.runs,0,mode);assert(h._stopped,mode);assert.equal(called,false,mode);assert(!shell.runningApps.some(r=>r.wine===h));}
 mode='pending';gate=deferred();let called=false;const pending=shell.launchApp('probe',{browserSnapshots:options,beforeRun(){called=true;}});
 await new Promise(r=>setImmediate(r));h=hosts.at(-1);assert.equal(h.events.at(-1),'boot');assert.equal(h.runs,0);assert.equal(called,false);h.stop();gate.resolve();await pending;assert.equal(h.runs,0);assert.equal(called,false);assert(h._stopped);
 console.log('PASS whole shell with real host DLL-loader and snapshot boot: real running-readiness / loop guard, defaults, pre-init arm, complete loaded boot, awaited restore hook, arm/boot failure cleanup, stop during pending boundary');
}finally{for(const h of hosts){if(!h._stopped)h.stop();await h._vfsOverlay?.detach();}clearTimeout(watchdog);for(const[k,d]of saved){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}})().catch(e=>{console.error(e);process.exitCode=1;});

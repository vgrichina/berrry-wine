'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.cwd(),hostRealm={console,TextEncoder,TextDecoder,URLSearchParams,setTimeout,clearTimeout,setInterval,clearInterval,WebAssembly};
vm.runInNewContext(fs.readFileSync(path.join(root,'host.js'),'utf8')+';globalThis.Host=WineAssembly;',hostRealm);
const realm=vm.createContext({TextEncoder,TextDecoder,SnapshotRegistry:require(path.join(root,'lib/snapshot/registry')),DOMException});
vm.runInContext(fs.readFileSync(path.join(root,'lib/snapshot/browser-owner.js'),'utf8'),realm);
const options={maxOutputBytes:1024,maxChunkBytes:1024,maxChunks:32};
function make(renderer=null){const w=new hostRealm.Host(),memory=new WebAssembly.Memory({initial:1}),instance={exports:{memory}};Object.assign(w,{memory,instance,renderer,hostCtx:{memory},_stopped:true,_guestRuntimeRetired:true,_renderWorkerRetired:true});const owner=w._browserSnapshotOwner=new realm.BrowserSnapshotOwner(w,options);owner.ctx=w.hostCtx;owner.base={host:{memory}};owner.addInstance(instance,'main',0);return {w,owner};}
function dropped(w,o){assert.equal(w.memory,null);assert.equal(w.instance,null);assert.equal(w._browserSnapshotOwner,null);assert(o.retired);assert.equal(o.instances.length,0);for(const field of ['ctx','base','bootVfs','registry'])assert.equal(o[field],null,field);assert.equal(o.presentationBindings.length,0);}
(async()=>{
 const {w,owner}=make();w._releaseGuestMemory();dropped(w,owner);owner.retire();dropped(w,owner);
 const originals={handleKeyDown(){return 'key';},repaint(){return 'paint';},_workerCompositeNow(){return 11;},_inputNowMs(){return 12;}};
 const renderer={...originals,windows:{}};const a=make(renderer);a.w._guestContinuousMs=()=>77;a.owner.installPresentationBoundary();a.owner.installClockBoundary();assert.equal(renderer._inputNowMs(),77);const newer=()=>88;renderer.repaint=newer;a.w._releaseGuestMemory();dropped(a.w,a.owner);assert.strictEqual(renderer.handleKeyDown,originals.handleKeyDown);assert.strictEqual(renderer._inputNowMs,originals._inputNowMs);assert.strictEqual(renderer.repaint,newer,'must not overwrite a newer renderer binding');
 // A later clock may retain the released owner's wrapper as its predecessor.
 const shared={windows:{},_inputNowMs:()=>19},b=make(shared);b.w._guestContinuousMs=()=>88;b.owner.installClockBoundary();const predecessor=shared._inputNowMs;shared._inputNowMs=()=>predecessor();b.w._releaseGuestMemory();dropped(b.w,b.owner);assert.equal(shared._inputNowMs(),19);
 // Existing release ownership defers destruction until boundary cleanup ends.
 const c=make();c.w._stopped=false;c.w._audioSchedulerNow=()=>0;c.w._guestTickState=()=>({});c.owner.booted=true;c.owner.bootVfs=c.owner.ctx.vfs;
 await assert.rejects(c.owner.boundary(async()=>{c.w._stopped=true;c.w._releaseGuestMemory();assert(c.owner.retirePending);assert(c.owner.ctx);}),e=>e.name==='AbortError');dropped(c.w,c.owner);assert.equal(c.owner.busy,false);assert.equal(c.owner.holding,false);
 console.log('PASS real host snapshot-owner release, renderer binding restoration/newer binding preservation, predecessor clocks, deferred in-flight boundary cleanup and idempotence');
})().catch(error=>{console.error(error);process.exitCode=1;});

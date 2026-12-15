'use strict';
// Supplement to the actual authored native-PE test. No JS-only acceptance:
// these controls isolate IPC channel/lifetime and snapshot metadata boundaries.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const nativeInputIdle = require('../lib/native-inputidle.cjs');
const memory = new WebAssembly.Memory({initial:1, maximum:1, shared:true});
const words = new Int32Array(memory.buffer, 0, 1), sent = [];
const publish = nativeInputIdle.publisher(() => memory.buffer, 0, message => sent.push(message));
publish(); assert.deepEqual(sent, [{t:'process-input-idle',state:0}]);
Atomics.store(words,0,1); publish(); publish(); assert.equal(sent.length,2);
assert.equal(Atomics.load(words,0),1,'publisher never writes guest queue state');
Atomics.store(words,0,3); publish(); assert.equal(sent.length,3); assert.equal(sent[2].state,3);
const consoleChild={inputIdleConsole:true,exited:false};
assert.equal(nativeInputIdle.status(consoleChild),0,'console success needs no message');
const gui={inputIdleState:0,exited:false};
assert.equal(nativeInputIdle.status(gui),258,'birth never establishes GUI first-idle');
for(const message of [null,{}, {t:'process-input-ready'}, {t:'child-ready'},
  {t:'process-input-idle',state:2}, {t:'process-input-idle',state:4},
  {t:'process-input-idle',state:1.5}, {t:'process-input-idle',state:'3'}]) {
  nativeInputIdle.receive(gui,message); assert.equal(nativeInputIdle.status(gui),258);
}
nativeInputIdle.receive(gui,{t:'process-input-idle',state:1}); assert.equal(nativeInputIdle.status(gui),258);
nativeInputIdle.receive(gui,sent[2]); assert.equal(nativeInputIdle.status(gui),0);
nativeInputIdle.receive(gui,sent[1]); assert.equal(nativeInputIdle.status(gui),0,'late pre-idle cannot reset first-idle');
gui.exited=true; nativeInputIdle.receive(gui,{t:'process-input-idle',state:0});
assert.equal(nativeInputIdle.status(gui),0,'completed once-idle reference stays latched');
const preExit={inputIdleState:1,exited:true};nativeInputIdle.receive(preExit,sent[2]);
assert.equal(preExit.inputIdleState,1,'post-close IPC cannot manufacture a final idle');
assert.equal(nativeInputIdle.status(preExit),-50,'exit-before-idle remains explicitly unsupported');
const fresh={inputIdleState:0,exited:false}; assert.equal(nativeInputIdle.status(fresh),258,'another child cannot inherit a latch');

const source=fs.readFileSync(require.resolve('./run.js'),'utf8');
const {createHostImports}=require('../lib/host-imports');
const ctx={processId:1000,getMemory:()=>memory.buffer,exports:{get_process_id:()=>1000,get_current_thread_id:()=>1}};
const h=createHostImports(ctx).host;
const begin=source.indexOf('  const pipeChildren = [];'),end=source.indexOf('  const relayChild =',begin);
assert(begin>=0&&end>begin);
const box={require,process:{env:{}},nativeTree:null,exeBytes:Buffer.alloc(0),nativeInputIdle,h,ctx,memory,instance:{exports:ctx.exports},DataView,onFailure(){},threadManager:null,
  winexecReadiness:{control:()=>-1},performance:{now:()=>12},snap:{active:false}};
vm.runInNewContext(source.slice(begin,end)+'\nthis.tree=nativeTree;this.identities=nativeProcessIdentities;this.objects=nativeProcessObjects;this.originals=pipeChildByPid;this.aliases=nativeProcessAliases;',box);
const object={inputIdleState:1,exited:false,child:{kill:()=>true}};
object.objectId='child';object.originalLease='original';
box.tree.request({op:'birth',pid:1004,id:'child',owner:box.tree.id,lease:'original'});
box.identities.set('child',object);
box.objects.set(1004,object);box.originals.set(1004,object);
const ctl=h.process_ctl, e4=0x00e403ec, opened=ctl(15,1004,0x100400), denied=ctl(15,1004,0x400);
assert.equal(ctl(18,e4,0),258);assert.equal(ctl(18,opened,0),258);assert.equal(ctl(18,denied,0),-5);
nativeInputIdle.receive(object,sent[2]);assert.equal(ctl(18,e4,0),0);assert.equal(ctl(18,opened,0),0);
ctl(7,e4,0);assert.equal(ctl(18,e4,0),-6);assert.equal(ctl(18,opened,0),0);
object.exited=true;object.exitCode=37;box.tree.request({op:'state',id:'child',exited:true,exitCode:37});assert.equal(ctl(18,opened,0),0);ctl(7,opened,0);ctl(7,denied,0);
assert.equal(ctl(15,1004,0x100400),-87,'last reference retires completed discovery');
nativeInputIdle.receive(object,sent[2]);assert.equal(ctl(15,1004,0x100400),-87,'late IPC cannot resurrect retired discovery');

// Execute the installed process-tree snapshot save/restore, including live
// descriptors below checked in the actual native snapshot integration.
const start=source.indexOf('    const state = () => ({ count: pipeChildren.length');
const finish=source.indexOf('    snap.tree.setRespawn(',start);assert(start>=0&&finish>start);
let part;const savedGui={inputIdleState:3,inputIdleConsole:false,exited:true,exitCode:37,ready:false};
const originals=new Map([[1004,savedGui]]),objects=new Map([[1004,savedGui],[1008,{...savedGui}]]),aliases=new Map([[0xe60001,{pid:1008,access:0x100400}]]);
const snapshotTree=new (require('../lib/native-process-tree.cjs').NativeProcessTree)({pid:1000,id:'snapshot'});
const snapshotBox={nativeTree:snapshotTree,nativeTreeOpens:new Map(),nativeTreeCloses:new Map(),nativeTreeDuplicates:new Map(),nativeProcessIdentities:new Map(),pipeChildren:[],livePipeChildren:new Set(),startupNotified:false,
  pipeChildByPid:originals,nativeProcessObjects:objects,nativeProcessAliases:aliases,
  nativeRetained:pid=>originals.has(pid)||[...aliases.values()].some(e=>e.pid===pid),
  ctx:{vlanWire:null,snapshot:{register:p=>part=p}},ParentHub:class{},codec:require('../lib/snapshot/codec'),ensureParentHub(){throw Error('unexpected hub');},
  // Primary-thread references and the native DLL list share this snapshot part (10f21906d).
  nativePrimaries:new (require('../lib/native-primary-thread.cjs').NativePrimaryReferences)(),
  nativePrimary:require('../lib/native-primary-thread.cjs').childPrimary({id:undefined,initial:0,send:()=>{}}),
  nativeLoadedDlls:[],moduleBases:{},callDllMain(){throw Error('unexpected DllMain');},onLoadLibraryYield:null,
  threadManager:{setLoadedDlls:list=>restoredDlls=list}};
let restoredDlls;
new Function(...Object.keys(snapshotBox),source.slice(start,finish))(...Object.values(snapshotBox));
const encoded=part.save();originals.clear();objects.clear();aliases.clear();part.restore(encoded);
assert.deepEqual(restoredDlls,[],'native DLL list restores through the thread manager');
assert.equal(nativeInputIdle.status(originals.get(1004)),0,'completed original snapshot restores latch');
assert.equal(nativeInputIdle.status(objects.get(1008)),0,'alias-only snapshot restores latch');
assert.equal(aliases.size,1);
console.log('PASS native input-idle IPC, shared references, late message, retirement and snapshot controls');

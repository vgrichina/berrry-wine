'use strict';
// Object lifetime complements the actual authored browser public API contract.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let source=fs.readFileSync(require.resolve('../host.js'),'utf8');
if(process.env.TREE_DIRECTORY_MUTANT){const from='object.directory.delete(object.pid);';assert.equal(source.split(from).length,2);source=source.replace(from,'void object.pid;');}
const c={console,setTimeout,clearTimeout,setInterval,clearInterval,URLSearchParams};vm.runInNewContext(source+'\nglobalThis.Wine=WineAssembly;',c);const Wine=c.Wine;
const child=parent=>{const object={pid:Wine._nextProcessId++,directory:parent._processDirectory,pending:true,exited:false,exitCode:259};return new Wine(object);};
for(const code of [0,37,259,0xfedcba98]){
 const root=new Wine(),a=child(root),b=child(root),grand=child(a),other=new Wine();
 assert.equal(new Set([root,a,b,grand].map(h=>h._processDirectory)).size,1);assert.notEqual(other._processDirectory,root._processDirectory);
 const refs=[];
 for(const owner of [root,a,b,grand])for(const target of [root,a,b,grand]){
  const h=owner._openProcess(target.processId,0x100400,7);assert(h>0);refs.push([owner,target,h]);
  assert.equal(owner._processHandleEntry(h).object,target._processObject);assert.equal(owner._processHandleEntry(h).inherit,true);
  assert.equal(other._openProcess(target.processId,0x400,0),-87);assert.equal(owner._openProcess((target.processId+0x10000)>>>0,0x400,0),-87);
 }
 assert.equal(root._processAliases.size,4);assert.equal(a._processAliases.size,4);
 const one=refs.find(([o,t])=>o===a&&t===b);assert.equal(a._closeProcessHandle(one[2]),1);refs.splice(refs.indexOf(one),1);
 assert.equal(b._processObject.processReferences,3);assert.equal(root._processHandleEntry(refs.find(([o,t])=>o===root&&t===b)[2]).object,b._processObject);
 for(const h of [root,a,b,grand]){Object.assign(h._processObject,{exited:true,exitCode:code,wine:null,pending:false});h._retireProcessObject(h._processObject);}
 assert.equal(root._processDirectory.size,4,'retained completed objects remain');
 for(const [owner,target,h]of refs){assert.equal(owner._processHandleEntry(h).object.exitCode,code>>>0);assert.equal(owner._closeProcessHandle(h),1);}
 assert.equal(root._processDirectory.size,0,'final close eagerly removes every completed identity');
 for(const h of [root,a,b,grand])assert.equal(other._openProcess(h.processId,0x400,0),-87);
 // No-handle live birth and completion, and delayed cleanup of an old object.
 const live=child(other);assert(other._processDirectory.has(live.processId));
 Object.assign(live._processObject,{exited:true,wine:null});live._retireProcessObject(live._processObject);assert(!other._processDirectory.has(live.processId));
 const stale=live._processObject,replacement={pid:stale.pid};other._processDirectory.set(stale.pid,replacement);live._retireProcessObject(stale);assert.equal(other._processDirectory.get(stale.pid),replacement);
}
{
 const root=new Wine(),a=child(root);
 for(const access of [0,1,0x40,0x200,0x400,0x100000,0x100641]){
  const h=a._openProcess(root.processId,access,9);assert(h>0);const e=a._processHandleEntry(h);assert.equal(e.access,access);assert.equal(e.inherit,true);a._closeProcessHandle(h);
 }
 assert.equal(a._openProcess(root.processId,0x80000000,false),-50);
}
Wine._nextProcessId=0xfedcb123;
{const r=new Wine(),a=child(r);const h=a._openProcess(r.processId,0x400,false);assert(h>0);assert.equal(a._openProcess(0xb123,0x400,false),-87);assert.equal(a._processHandleEntry(h).object.pid,0xfedcb123);}
console.log('PASS private tree directory: parent/sibling/ancestor/descendant identity, local handles, rights metadata, eager retirement, full PID, unrelated roots');

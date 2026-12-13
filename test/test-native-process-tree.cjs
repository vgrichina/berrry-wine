'use strict';
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {NativeProcessTree}=require('../lib/native-process-tree.cjs');
const root=new NativeProcessTree({pid:1000,id:'root'}),other=new NativeProcessTree({pid:2000,id:'unrelated'});
const birth=(tree,pid,id,lease='creation')=>tree.request({op:'birth',pid,id,lease,owner:'root'});
const open=(tree,pid,lease,owner='caller')=>tree.request({op:'open',pid,lease,owner});
const release=(id,lease,owner='caller')=>root.request({op:'release',id,lease,owner});
const state=(id,exitCode)=>root.request({op:'state',id,exited:true,exitCode});
birth(root,0xfedcba98,'child');
assert.equal(open(other,0xfedcba98,'foreign'),-87,'unrelated tree cannot discover even known full PID');
assert.equal(open(root,0xba98,'truncated'),-87);
const a=open(root,0xfedcba98,'a');assert.equal(a.id,'child');assert.equal(a.exitCode,259);assert.equal(a.exited,false);
root.request({op:'state',id:'child',inputIdleState:1});assert.equal(root.rows.get('child').inputIdleState,1);
root.request({op:'state',id:'child',inputIdleState:3});root.request({op:'state',id:'child',inputIdleState:1});assert.equal(root.rows.get('child').inputIdleState,3);
state('child',259);assert.equal(open(root,0xfedcba98,'b').exited,true);assert.equal(open(root,0xfedcba98,'c').exitCode,259);
root.request({op:'state',id:'child',exited:true,exitCode:37,inputIdleState:0});assert.equal(root.rows.get('child').exitCode,259,'late completion cannot rewrite DWORD');
birth(root,0xfedcba98,'replacement','new-original');
assert.equal(open(root,0xfedcba98,'new').id,'replacement');assert.equal(root.rows.get(a.id).exitCode,259,'retained reference does not rebind');
for(const lease of ['a','b','c'])release('child',lease);
release('child','creation','root');assert(!root.rows.has('child'));assert.equal(root.directory.get(0xfedcba98),'replacement','old final close cannot erase replacement');
assert.equal(birth(root,0xfedcba98,'child'),-87,'late old birth cannot resurrect a retired incarnation');
assert.equal(root.request({op:'state',id:'child',exited:true,exitCode:0}),-87);
for(const code of [0,37,259,0xfedcba98]){const id='code-'+code;birth(root,code+1,id,id);state(id,code);const row=open(root,code+1,'read-'+id);assert(row.exited);assert.equal(row.exitCode,code);}
const saved=structuredClone(root.save());const restored=new NativeProcessTree({pid:7000,id:'boot'});restored.restore(saved);assert.deepEqual(restored.save(),saved);assert.equal(restored.rows.get('child'),undefined);assert.equal(restored.directory.get(0xfedcba98),'replacement');
// Exercise actual asynchronous routing through two bound IPC-shaped channels.
function pair(){const parent=new EventEmitter(),child=new EventEmitter();parent.connected=child.connected=true;parent.send=(m,cb)=>{setImmediate(()=>child.emit('message',structuredClone(m)));cb?.();};child.send=(m,cb)=>{setImmediate(()=>parent.emit('message',structuredClone(m)));cb?.();};return {parent,child};}
(async()=>{const link=pair();root.adopt(link.parent);birth(root,3000,'descendant','desc-original');const descendant=new NativeProcessTree({pid:3000,id:'descendant',parent:link.child});const siblingLink=pair();root.adopt(siblingLink.parent);birth(root,4000,'sibling','sib-original');const sibling=new NativeProcessTree({pid:4000,id:'sibling',parent:siblingLink.child});
const row=await open(descendant,4000,'from-descendant','descendant');assert.equal(row.id,'sibling');
root.request({op:'owner-exit',owner:'root'});state('root',0xfedcba98);assert.equal((await open(descendant,4000,'after-ancestor','descendant')).exited,false);
await descendant.request({op:'owner-exit',owner:'descendant'});assert.equal(await open(descendant,4000,'late','descendant'),-6,'retired owner cannot retain new refs');
link.parent.emit('close');const before=descendant.save();descendant.receiveParent({t:'native-process-object',reply:'unknown',result:{id:'replacement'}});assert.deepEqual(descendant.save(),before);
descendant.close();sibling.close();root.close();other.close();restored.close();console.log('PASS native tree full PID, object incarnation, authority isolation, refs, late IPC, snapshots and async routing');})().catch(e=>{console.error(e);process.exitCode=1;});

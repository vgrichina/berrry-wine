'use strict';
const assert=require('node:assert/strict');
const {VirtualFS}=require('../lib/filesystem');
const {createSnapshotRegistry}=require('../lib/snapshot/registry');
const {registerVfsPart}=require('../lib/snapshot/vfs-part');
function boot(order){const vfs=new VirtualFS(),reg=createSnapshotRegistry();for(const n of order)vfs.files.set('c:\\'+n,{data:Uint8Array.of(n.charCodeAt(0)),attrs:32});registerVfsPart(reg,vfs);reg.boot();return{vfs,reg};}
(async()=>{const a=boot(['a','b','c']),b=boot(['c','a','b']),original=[...b.vfs.files],undo=b.reg.checkpoint(),saved=a.reg.save();
const entries=new Map(b.vfs.files);await b.reg.restore(saved);assert.deepEqual([...b.vfs.files.keys()],[...a.vfs.files.keys()]);assert.deepEqual(b.reg.digests(),a.reg.digests());for(const [p,e]of b.vfs.files)assert.equal(e,entries.get(p),'clean backing keeps physical entry');
await undo();assert.deepEqual([...b.vfs.files],original,'rollback recovers boot iteration order');await b.reg.restore(saved);assert.deepEqual(b.reg.digests(),a.reg.digests());
console.log('PASS saved VFS file enumeration order across different boot mount order, clean entry identity and repeated transactional rollback');})().catch(e=>{console.error(e);process.exitCode=1;});

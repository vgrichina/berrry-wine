'use strict';
// Complement the actual-browser public PE tests with exact object-table checks.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={console,setTimeout,clearTimeout,setInterval,clearInterval,URLSearchParams};
vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'),'utf8')+'\nglobalThis.Wine = WineAssembly;',context);
const Wine=context.Wine,make=()=>new Wine();
function frame(host,source,target,access=0,inherit=0,options=2){
 host.memory ||= new WebAssembly.Memory({initial:1});
 const d=new DataView(host.memory.buffer);
 [0,0xffffffff,source,target,64,access,inherit,options].forEach((v,i)=>d.setUint32(i*4,v>>>0,true));
 return host._duplicateProcessHandle(0);
}
for(const code of [0,37,259,0xfedcba98]){
 const p=make(),other=make(),pid=0x4004;
 const child={pid,processReferences:1,wine:null,pending:true,exited:false,exitCode:259,mainThread:{state:'active'}};
 p._children=new Map([[pid,{object:child}]]);child.directory=p._processDirectory;p._processDirectory.set(pid,child);
 assert.equal(other._openProcess(pid,0x100400,false),-87,'another root cannot discover this child');
 assert.equal(p._openProcess(pid+0x10000,0x400,false),-87,'full PID comparison');
 const a=p._openProcess(pid,0x100400,false),b=p._openProcess(pid,0x400,7),c=p._openProcess(pid,0x100000,false);
 assert(a>0&&b>0&&c>0);assert.equal(new Set([a,b,c]).size,3);
 assert.equal(p._processHandleEntry(a).object,child);assert.equal(p._processHandleEntry(b).access,0x400);
 assert.equal(p._processHandleEntry(b).inherit,true);assert.equal(p._processHandleEntry(c).inherit,false);
 const d=frame(p,a,0xffffffff,0,9);assert(d>0&&d!==a);assert.equal(p._processHandleEntry(d).access,0x100400);assert.equal(p._processHandleEntry(d).inherit,true);
 assert.equal(p._closeProcessHandle(a),1);assert.equal(p._closeProcessHandle(a),-6);assert(!p._processHandleEntry(a));
 assert.equal(p._processHandleEntry(d).object,child);assert.equal(child.mainThread.state,'active');
 assert.equal(p._closeProcessHandle(0xe40000|pid),1);assert(!p._children.has(pid));assert.equal(child.processReferences,3);
 Object.assign(child,{pending:false,exited:true,exitCode:code});
 const reopened=p._openProcess(pid,0x100400,false);assert(reopened>0);assert.equal(p._processHandleEntry(reopened).object.exitCode,code>>>0);
 for(const h of [b,c,d,reopened])assert.equal(p._closeProcessHandle(h),1);
 assert.equal(child.processReferences,0);assert.equal(p._openProcess(pid,0x400,false),-87,'last completed reference ends PID retention');
}
{
 const p=make();
 assert.equal(p._openProcess(p.processId,0x80000000,false),-50,'unsupported rights stay explicit');
 const a=p._openProcess(p.processId,0x600,false);assert(a>0);assert.equal(p._processHandleEntry(a).object,p._processObject);
 const b=frame(p,a,0xffffffff,0x400,0,1);assert(b>0);assert(!p._processHandleEntry(a));assert.equal(p._processHandleEntry(b).access,0x400);
 assert.equal(frame(p,b,0xffffffff,0x100400,0,0),-5,'duplicate cannot expand granted rights');
 p._nextProcessAlias=0xffff;assert(p._openProcess(p.processId,0,false)>0);assert.equal(p._openProcess(p.processId,0,false),-4);
}
{
 // A target-owned reference remains valid after its source reference closes.
 const p=make(),target=make(),pid=0x4010;
 const obj=target._processObject;obj.processReferences=1;
 p._children=new Map([[pid,{object:obj}]]);p._processDirectory.set(pid,obj);
 const a=p._openProcess(p.processId,0x400,false),b=frame(p,a,0xe40000|pid);
 assert(b>0);assert.equal(p._closeProcessHandle(a),1);assert.equal(target._processHandleEntry(b).object,p._processObject);
 p._processObject.exited=true;p._processObject.exitCode=259;p._processObject.wine=null;
 assert.equal(target._processHandleEntry(b).object.exitCode,259);assert.equal(target._closeProcessHandle(b),1);
}
{
 const p=make(),pid=0x4020,object={pid,processReferences:1,pending:false,exited:false,exitCode:259};
 p._children=new Map([[pid,{object}]]);object.directory=p._processDirectory;p._processDirectory.set(pid,object);
 assert.equal(p._closeProcessHandle(0xe40000|pid),1);assert.equal(object.processReferences,0);
 const a=p._openProcess(pid,0x400,false);assert(a>0,'live PID remains discoverable without an existing handle');
 assert.equal(p._closeProcessHandle(a),1);
}
Wine._nextProcessId=0xfedcb123;
{
 const p=make(),a=p._openProcess(0xfedcb123,0x400,false);assert(a>0);
 assert.equal(p._openProcess(0xb123,0x400,false),-87);assert.equal(p._processHandleEntry(a).object.pid,0xfedcb123);
}
Wine._nextProcessId=0x100000000;assert.throws(make,/process ID space exhausted/);
console.log('PASS guest process table: durable independent references, masks, inheritance metadata, full PIDs, root isolation, exhausted IDs');
{
 // Default single-process hosts share typed references, and snapshot restores
 // both rights/inheritance and the monotonic allocator without handle reuse.
 const {createHostImports}=require('../lib/host-imports');
 const {registerHostParts}=require('../lib/snapshot/host-parts');
 const memory=new WebAssembly.Memory({initial:1});
 const ctx={getMemory:()=>memory.buffer,processId:0x12345678};
 const one=createHostImports(ctx),two=createHostImports(ctx),host=one.host;
 const a=host.process_ctl(16,ctx.processId,0x400),b=host.process_ctl(15,ctx.processId,0x100000);
 assert(a>0&&b>0&&a!==b);assert.equal(two.host.process_ctl(6,a,0x400),1);
 assert.equal(host.process_ctl(6,a,0x100000),-5);assert.equal(host.process_ctl(8,b,0),258);
 const parts=[];registerHostParts({registry:{register:p=>parts.push(p),state:()=>{}},ctx,host,gdi:one.gdi,renderer:{}});
 const part=parts.find(p=>p.id==='process-references');assert(part);
 const saved=part.save();assert.equal(host.process_ctl(7,a,0),1);
 assert.equal(two.host.process_ctl(6,a,0),-6);part.restore(saved);
 assert.equal(host.process_ctl(6,a,0x400),1);assert.equal(host.process_ctl(6,a,0x100000),-5);
 const entries=one.gdi.processReferences.save();assert.equal(entries.aliases.find(([h])=>h===a)[1].inherit,true);
 assert.equal(host.process_ctl(15,0x5678,0x400),-87);assert.equal(host.process_ctl(15,ctx.processId,0x80000000),-50);
 const c=host.process_ctl(15,ctx.processId,0x100400);assert(c!==a&&c!==b);
 assert.equal(createHostImports({getMemory:()=>new ArrayBuffer(16),processId:42}).host.process_ctl(6,a,0),-6);
 console.log('PASS default process-reference snapshot/access/inheritance/owner isolation');
}

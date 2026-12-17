'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),z=require('node:zlib');
const {createSnapshotSession}=require('../lib/snapshot/session'),F=require('../lib/snapshot/format');
const source=Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,
 6,6,1,127,1,65,0,11,7,7,1,3,114,117,110,0,0,10,4,1,2,0,11]);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'snapshot-storage-session-'));
const listeners=new Set(process.listeners('exit'));
const base=path.join(dir,'base.wasnap'),reference=path.join(dir,'reference.wasnap');
function make(args,{fingerprint=['--authored=one'],bytes=source}={}){
 const s=createSnapshotSession({getArg:(n,d)=>Object.hasOwn(args,n)?args[n]:d,hasFlag:n=>args[n]===true,log:()=>{},fingerprint});
 s.prepareBytes(bytes);const memory=new WebAssembly.Memory({initial:1});s.bindMemory(memory);
 const state={value:0};s.registry.register({id:'authored-storage',version:1,quiesce:()=>null,
  save:()=>({json:{value:state.value,all:'complete authored Host state'},blobs:[Uint8Array.of(7,8,9)]}),
  restore:({json,blobs})=>{assert.deepEqual(blobs,[Uint8Array.of(7,8,9)]);state.value=json.value;}});
 return{s,memory:new Uint8Array(memory.buffer),state};
}
async function main(){
 try{
  const a=make({'snapshot-save':'9:'+base});a.memory[123]=91;a.state.value=37;
  await a.s.atLoopTop(9);a.s.finish();
  const b=make({'snapshot-save':'9:'+reference,'snapshot-save-reference-base':base,
   'snapshot-save-reference-max-bytes':65536,'snapshot-save-reference-min-free-bytes':1500000000});
  b.memory.set(a.memory);b.state.value=37;await b.s.atLoopTop(9);b.s.finish();
  assert.equal(JSON.parse(fs.readFileSync(reference)).kind,'exact-snapshot-encoded-spans');
  const x=F.readSnapshot(base),y=F.readSnapshot(reference);
  assert.deepEqual(x.filter(c=>c.tag!=='META'),y.filter(c=>c.tag!=='META'));
  const loaded=make({'snapshot-load':reference});assert.equal(await loaded.s.restoreAtStart(),9);
  assert.deepEqual(loaded.memory,a.memory);assert.equal(loaded.state.value,37);loaded.s.finish();
  const badSource=make({'snapshot-load':reference},{bytes:Buffer.concat([source,Buffer.from([0,2,1,120])])});
  await assert.rejects(badSource.s.restoreAtStart(),/module sha256 .*different build/);
  assert.equal(badSource.memory[123],0);badSource.s.finish();
  const badConfig=make({'snapshot-load':reference},{fingerprint:['--authored=two']});
  await assert.rejects(badConfig.s.restoreAtStart(),/run-config fingerprint differs/);
  assert.equal(badConfig.memory[123],0);badConfig.s.finish();
  const delta=path.join(dir,'delta.wasnap'),c=make({'snapshot-save':'9:'+delta,
   'snapshot-save-delta-base':base,'snapshot-save-delta-max-bytes':65536,'snapshot-save-delta-min-free-bytes':1500000000});
  c.memory.set(a.memory);c.memory[65000]=177;c.state.value=38;await c.s.atLoopTop(9);c.s.finish();
  assert.equal(JSON.parse(fs.readFileSync(delta)).kind,'exact-snapshot-zstd-delta');
  const deltaChunks=F.readSnapshot(delta);assert(deltaChunks.some(x=>x.tag==='MEMM'));
  const deltaLoad=make({'snapshot-load':delta});assert.equal(await deltaLoad.s.restoreAtStart(),9);
  assert.deepEqual(deltaLoad.memory,c.memory);assert.equal(deltaLoad.state.value,38);deltaLoad.s.finish();
  const deltaSource=make({'snapshot-load':delta},{bytes:Buffer.concat([source,Buffer.from([0,2,1,120])])});
  await assert.rejects(deltaSource.s.restoreAtStart(),/module sha256 .*different build/);
  assert.equal(deltaSource.memory[123],0);deltaSource.s.finish();
  const deltaConfig=make({'snapshot-load':delta},{fingerprint:['--authored=two']});
  await assert.rejects(deltaConfig.s.restoreAtStart(),/run-config fingerprint differs/);
  assert.equal(deltaConfig.memory[123],0);deltaConfig.s.finish();
  const page=path.join(dir,'page.wasnap'),pg=make({'snapshot-save':'9:'+page,
   'snapshot-save-delta-pages':true,'snapshot-save-delta-base':base,
   'snapshot-save-delta-max-bytes':65536,'snapshot-save-delta-min-free-bytes':1500000000});
  pg.memory.set(c.memory);pg.state.value=38;await pg.s.atLoopTop(9);pg.s.finish();
  assert.equal(JSON.parse(fs.readFileSync(page)).kind,'exact-snapshot-page-delta');
  const pageLoad=make({'snapshot-load':page});assert.equal(await pageLoad.s.restoreAtStart(),9);
  assert.deepEqual(pageLoad.memory,pg.memory);assert.equal(pageLoad.state.value,38);pageLoad.s.finish();
  for(const override of [{bytes:Buffer.concat([source,Buffer.from([0,2,1,120])])},{fingerprint:['--authored=two']}]){
   const refused=make({'snapshot-load':page},override);
   await assert.rejects(refused.s.restoreAtStart(),override.bytes?/module sha256 .*different build/:/run-config fingerprint differs/);
   assert.equal(refused.memory[123],0);refused.s.finish();
  }
  assert.throws(()=>make({'snapshot-save':'9:'+delta,'snapshot-save-reference-base':base,'snapshot-save-delta-base':base}),/choose reference or delta/);
  const alternate=path.join(dir,'alternate.wasnap');
  const selected=make({'snapshot-save':'9:'+alternate,'snapshot-save-delta-base':path.join(dir,'missing-base'),
   'snapshot-save-delta-base-at':'9:'+base,'snapshot-save-delta-max-bytes':65536,'snapshot-save-delta-min-free-bytes':1500000000});
  selected.memory.set(c.memory);selected.state.value=38;await selected.s.atLoopTop(9);selected.s.finish();
  assert.equal(JSON.parse(fs.readFileSync(alternate)).base.path,base);
  assert.deepEqual(F.readSnapshot(alternate).filter(c=>c.tag!=='META'),deltaChunks.filter(c=>c.tag!=='META'));
  assert.throws(()=>make({'snapshot-save':'9:'+alternate,'snapshot-save-delta-base-at':'9:'+base}),/requires default/);
  assert.throws(()=>make({'snapshot-save':'9:'+alternate,'snapshot-save-delta-base':base,'snapshot-save-delta-base-at':'9+:'+base}),/unique exact batches/);
  assert.throws(()=>make({'snapshot-save':'9:'+alternate,'snapshot-save-delta-base':base,'snapshot-save-delta-base-at':'9:'+base+',9:'+base}),/unique exact batches/);
  const reports=[];
  for(const suffix of ['.json','.json.gz']){
   const file=path.join(dir,'report'+suffix),m=make({'snapshot-verify-at':'2:'+file});
   m.memory[123]=91;m.state.value=37;assert.equal(await m.s.atLoopTop(2),'stop');m.s.finish();
   const read=p=>suffix.endsWith('.gz')?z.gunzipSync(fs.readFileSync(p)):fs.readFileSync(p);
   reports.push([read(file),read(path.join(dir,'report.parts'+suffix))]);
  }
  assert.deepEqual(reports[1],reports[0],'gzip reconstructs exact complete report/parts bytes');
  console.log('PASS maintained snapshot session: exact reference save/restore, source/config refusal before state, complete gzip report bytes');
 }finally{
  for(const l of process.listeners('exit'))if(!listeners.has(l))process.removeListener('exit',l);
  fs.rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

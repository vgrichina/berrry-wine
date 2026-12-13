'use strict';
// Actual native GUI process trees: the caller supplies two-slot admission.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const {readSnapshot,decodeHost}=require('../lib/snapshot/format');
const codec=require('../lib/snapshot/codec');
const output=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'native-idle-snapshot-'));
fs.mkdirSync(output,{recursive:true});
const selected=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
async function stage(checkpoint,snapshotStage) {
 const dir=path.join(output,checkpoint);fs.mkdirSync(dir,{recursive:true});
 const mutant=snapshotStage==='load'&&process.env.NATIVE_IDLE_MUTANT_LOAD;
 const child=spawn(process.execPath,['test/test-native-gui-inputidle.cjs','--case=gui-A',...(mutant?['--expect-red']:[])],{cwd:path.resolve(__dirname,'..'),
  env:{...process.env,EVIDENCE_DIR:dir,NATIVE_IDLE_CHECKPOINT:checkpoint,NATIVE_IDLE_SNAPSHOT_STAGE:snapshotStage,NATIVE_IDLE_MUTANT:mutant||'',NATIVE_IDLE_EXPECT_FAILURE:'retained-once-idle'},stdio:['ignore','pipe','pipe']});
 let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
 const terminal=await new Promise(r=>child.once('close',(code,signal)=>r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
 fs.writeFileSync(path.join(dir,snapshotStage+'-wrapper.json'),JSON.stringify({terminal,stdout,stderr},null,2));
 assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
}
(async()=>{
 for(const checkpoint of ['preidle','live','exited'].filter(x=>!selected||x===selected)) {
  await stage(checkpoint,'save');
  const chunks=readSnapshot(path.join(output,checkpoint,'gui-A/state.wasnap'));
  const meta=JSON.parse(chunks.find(c=>c.tag==='META').data);
  if(checkpoint!=='exited') {
   assert.equal(meta.tree.length,1,'snapshot must contain actual live GUI child');
   assert.equal(meta.tree[0].inputIdleState,checkpoint==='preidle'?1:3,'live descriptor transports exact queue state');
  } else {
   assert.equal(meta.tree?.length||0,0,'child must actually exit before checkpoint');
   const data=chunks.find(c=>c.tag==='HOST'&&c.id==='process-tree').data;
   const split=data.indexOf(0),part=decodeHost(data.subarray(split+1));
   const state=codec.decode(part.json,part.blobs);
   assert.equal(state.exited.length,0,'original E4 closed before exit');
   assert.equal(state.retained.length,1,'alias-only process object retained');
   assert.equal(state.retained[0][4],3,'completed alias-only latch serialized');
  }
  await stage(checkpoint,'load');
  const on=JSON.parse(fs.readFileSync(path.join(output,checkpoint,'save-results.json'))).results[0];
  const loaded=JSON.parse(fs.readFileSync(path.join(output,checkpoint,'load-results.json'))).results[0];
  assert.deepEqual(on.inputs,loaded.inputs,'save/load execute identical authored PE inputs');
  console.log('PASS native GUI snapshot',checkpoint);
 }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(output,{recursive:true,force:true});});

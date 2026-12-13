'use strict';
// Caller supplies two emulator slots. Each stage has its own finite supervisor.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const {readSnapshot,decodeHost}=require('../lib/snapshot/format'),codec=require('../lib/snapshot/codec');
const dir=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'native-primary-snapshot-'));
const selected=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
async function stage(checkpoint,stage,kind,label) {
  const output=path.join(dir,label);fs.mkdirSync(output,{recursive:true});
  const child=spawn(process.execPath,['test/test-native-suspended-primary.cjs','--case='+kind],{cwd:path.resolve(__dirname,'..'),
    env:{...process.env,EVIDENCE_DIR:output,NATIVE_PRIMARY_CHECKPOINT:checkpoint,NATIVE_PRIMARY_SNAPSHOT_STAGE:stage},stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
  const terminal=await new Promise(r=>child.once('close',(code,signal)=>r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
  fs.writeFileSync(path.join(output,stage+'-wrapper.json'),JSON.stringify({terminal,stdout,stderr},null,2));
  assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
}
(async()=>{
  for(const label of ['pre','live','exited','live-dll'].filter(x=>!selected||x===selected)) {
    const checkpoint=label==='live-dll'?'live':label,kind=label==='live-dll'?'dll':'A';
    await stage(checkpoint,'save',kind,label);
    const chunks=readSnapshot(path.join(dir,label,kind+'/state.wasnap'));
    const meta=JSON.parse(chunks.find(c=>c.tag==='META').data);assert.equal(meta.tree.length,1);
    const part=chunks.find(c=>c.tag==='HOST'&&c.id==='process-tree').data;
    const decoded=decodeHost(part.subarray(part.indexOf(0)+1)),state=codec.decode(decoded.json,decoded.blobs);
    assert.equal(state.primaries.objects.length,1);const primary=state.primaries.objects[0][1];
    assert.equal(primary.count,checkpoint==='pre'?1:0);assert.equal(primary.exited,checkpoint==='exited');
    assert.equal(state.primaries.refs.length,1,'independent primary alias survives canonical close');
    await stage(checkpoint,'load',kind,label);
    const saved=JSON.parse(fs.readFileSync(path.join(dir,label,'save-results.json')))[0];
    const loaded=JSON.parse(fs.readFileSync(path.join(dir,label,'load-results.json')))[0];
    assert.deepEqual(saved.inputs,loaded.inputs);console.log('PASS native primary snapshot',label);
  }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(dir,{recursive:true,force:true});});

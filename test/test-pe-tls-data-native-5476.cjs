'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const fixture=require('./helpers/pe-tls-data-5476.cjs'),callbacks=require('./helpers/pe-tls-process-attach.cjs'),parent=require('./helpers/native-suspended-primary-pe.cjs');
const base=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'tls-data-5476-'));
const only=process.argv.find(a=>a.startsWith('--case='))?.slice(7),stage=process.env.TLS_SNAPSHOT_STAGE;
(async()=>{
  assert.equal(process.versions.node.split('.')[0],'24');
  for(const name of (only?[only]:['ordinary','suspended','terminate'])){
    const snapshot=name==='pre'||name==='post',d=path.join(base,name),vfs=path.join(d,'vfs'),protocol=path.join(d,(stage||'run')+'-protocol');
    fs.mkdirSync(vfs,{recursive:true});fs.mkdirSync(protocol,{recursive:true});
    const exe=path.join(d,'PARENT.EXE');fs.writeFileSync(exe,snapshot?callbacks.snapshotParent(name):parent({flags:name==='ordinary'?0:4,direct:true,early:true,terminate:name==='terminate'}));
    fs.writeFileSync(path.join(vfs,'CHILD.EXE'),fixture({pause:snapshot}).bytes);
    const argv=['test/run.js','--exe='+exe,'--vfs-tree='+vfs,'--spawn-processes','--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),
      '--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--trace-api=OutputDebugStringA','--max-seconds=22','--max-batches=1000000000','--stuck-after=0',
      '--pipe-child-args=--threads --threads-serial --trace-api=OutputDebugStringA'+(stage?' --clock=batch --tick-ms-per-batch=1':''),
      ...(stage?['--batch-size=1','--clock=batch','--tick-ms-per-batch=1',stage==='save'?'--snapshot-save=80+100:'+path.join(d,'state.wasnap'):'--snapshot-load='+path.join(d,'state.wasnap'),...(stage==='save'?['--snapshot-save-exit']:[])]:[])];
    const now=Date.now()/1000,proc=spawn(process.execPath,['tools/native-supervise.cjs',path.join(d,(stage||'run')+'-native'),String(now+40),String(now+50),'--grace=2','--',process.execPath,...argv],{env:{...process.env,WINE_COM_PROTOCOL_DIR:protocol},stdio:['ignore','pipe','pipe']});
    let out='',err='';proc.stdout.on('data',b=>out+=b);proc.stderr.on('data',b=>err+=b);
    const terminal=await new Promise(r=>proc.on('close',(code,signal)=>r({code,signal,stdoutEOF:proc.stdout.readableEnded,stderrEOF:proc.stderr.readableEnded})));
    fs.writeFileSync(path.join(d,(stage||'run')+'-stdout.log'),out);fs.writeFileSync(path.join(d,(stage||'run')+'-stderr.log'),err);fs.writeFileSync(path.join(d,(stage||'run')+'-terminal.json'),JSON.stringify({terminal,argv},null,2));
    const receipt=JSON.parse(fs.readFileSync(path.join(d,(stage||'run')+'-native/receipt.json')));assert(!receipt.leaked);assert.equal(terminal.code,0,out+err);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    for(const n of fs.readdirSync(protocol).filter(n=>/^native-child-.*-wait.json$/.test(n))){const w=JSON.parse(fs.readFileSync(path.join(protocol,n)));assert(w.closed&&w.actualWait&&w.stdoutEOF&&w.stderrEOF,JSON.stringify(w));}
    for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),/ESRCH/);
    assert.doesNotMatch(out+err,/5476:FAIL:|5452:FAIL:|5400:FAIL:|CRASH|\[max-seconds\]/);
    const marker=s=>'str="5476:'+s+'"',count=s=>out.split(marker(s)).length-1;
    if(stage==='save'){
      assert(fs.existsSync(path.join(d,'state.wasnap')));assert.match(out,new RegExp('5400:checkpoint:'+(name==='pre'?'pre':'live')));
      const {readSnapshot,decodeHost}=require('../lib/snapshot/format'),codec=require('../lib/snapshot/codec');
      const trees=readSnapshot(path.join(d,'state.wasnap')).filter(c=>c.tag==='TREE');assert.equal(trees.length,1);
      const temp=path.join(d,'inspect-child.wasnap');fs.writeFileSync(temp,trees[0].data);const chunks=readSnapshot(temp);fs.unlinkSync(temp);
      const part=chunks.find(c=>c.tag==='HOST'&&c.id==='process-tree').data,encoded=decodeHost(part.subarray(part.indexOf(0)+1)),saved=codec.decode(encoded.json,encoded.blobs).primary;
      assert.equal(saved.count,name==='pre'?1:0);assert.equal(saved.initialized,name!=='pre');assert.equal(saved.exited,false);
      for(const s of ['callback:0','callback:1','entry'])assert.equal(count(s),name==='pre'?0:1);
      fs.writeFileSync(path.join(d,'snapshot-primary.json'),JSON.stringify(saved,null,2));
    }else{
      assert.match(out,/5400:parent:done/);
      if(name==='terminate'||name==='post'&&stage==='load')for(const s of ['callback:0','callback:1','entry'])assert.equal(count(s),0,'no attach repeated/started');
      else{
        let prior=-1;for(const s of ['callback:0','callback:1','entry']){assert.equal(count(s),1);const at=out.indexOf(marker(s));assert(at>prior);prior=at;}
        if(name!=='ordinary'&&stage!=='load')assert(out.indexOf(marker('callback:0'))>out.indexOf('str="5400:parent:resume"'),'no callback before Resume admission');
      }
      if(snapshot)assert.equal(count('gate-data'),1,'restored guest observes initialized TLS writes after gate');
    }
    console.log('PASS native combined TLS',name,stage||'');
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(base,{recursive:true,force:true});});

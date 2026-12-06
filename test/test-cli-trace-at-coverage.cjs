'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'..');
const supplied=process.argv.find(x=>x.startsWith('--out-dir='));
const dir=supplied?path.resolve(supplied.slice(10)):fs.mkdtempSync(path.join(require('os').tmpdir(),'trace-at-coverage-'));
fs.mkdirSync(dir,{recursive:true});
const {makePe,assemble,iatOf}=require(root+'/tools/snapshot-harness-fixtures');
const {startControlSession}=require(root+'/test/control-session');
const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24],push=n=>[0x68,...le(n)];
const api={'kernel32.dll':['Sleep','CreateThread','CreatePropertySheetPageA','DestroyPropertySheetPage']};
const call=(dll,name)=>[0xff,0x15,...le(iatOf(api,dll,name))],inc=a=>[0xff,0x05,...le(a)];
const main=assemble(['loop',inc(0x402900),push(0x402800),call('kernel32.dll','CreatePropertySheetPageA'),[0x50],call('kernel32.dll','DestroyPropertySheetPage'),push(10),call('kernel32.dll','Sleep'),['jmp8','loop']]);
const thread=assemble(['loop',inc(0x402908),push(10),call('kernel32.dll','Sleep'),['jmp8','loop']]);
const code=Buffer.from([...[0,0,0,0x402700,0,0].flatMap(push),...call('kernel32.dll','CreateThread'),0xe9,...le(0x402100-(0x402000+30+6+5))]);
// Compute the entry jump from its actual position (six PUSH imm32 + CALL).
code.writeInt32LE(0x402100-(0x402000+code.length),code.length-4);
const psp=Buffer.alloc(44);psp.writeUInt32LE(44);psp.writeUInt32LE(0x80,4);psp.writeUInt32LE(0x402600,32);
const callback=Buffer.from([...inc(0x402904),0xb8,...le(1),0xc2,12,0]);
fs.writeFileSync(dir+'/fixture.exe',makePe(api,code,[[0x2100,main],[0x2600,callback],[0x2700,thread],[0x2800,psp]]));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(dir+'/identity.json',JSON.stringify({node:process.execPath,nodeSHA:hash(process.execPath),wasm:hash(root+'/build/wine-assembly.wasm'),fixture:hash(dir+'/fixture.exe')},null,2));
const common=['test/run.js','--exe='+dir+'/fixture.exe','--no-build','--control-stdin','--frozen','--snapshot-control','--quiet-api','--quiet-blocks','--max-seconds=45','--max-batches=2000','--batch-size=1','--tick-ms-per-batch=100'];
async function session(name,args,work){
 const s=startControlSession([...common,...args],{cwd:root,ackTimeoutMs:20000,spawnOptions:{env:{...process.env,NODE_OPTIONS:'--require='+root+'/test/helpers/trace-at-restore-hook.cjs',COVERAGE_STRICT:dir+'/'+name+'-strict.jsonl'}}});
 const timer=setTimeout(()=>s.child.kill('SIGKILL'),55000);
 try{const r=await work(s);assert.equal(await s.quit(),0);return r;}
 catch(e){s.child.kill('SIGKILL');await s.exited;throw e;}
 finally{clearTimeout(timer);fs.writeFileSync(dir+'/'+name+'.log',s.output());}
}
const read=s=>s.send({action:'eval',code:'({batch:tickState.batch,bp:exports.get_bp_addr(),counters:Array.from(new Uint32Array(memory.buffer,g2w(0x402900),3))})'});
(async()=>{
 await session('save',[],async s=>{await s.step(30);await s.send({action:'snapshot-save',path:dir+'/fixture.wasnap'});await s.step(1);});
 for(const [name,flags] of [['ordinary',['--thread-slices=1']],['worker',['--threads']]])
  await session('save-'+name,flags,async s=>{await s.step(30);await s.send({action:'snapshot-save',path:dir+'/'+name+'.wasnap'});await s.step(1);});
 const results=[];
 for(const [name,flags] of [
  ['trace-at',['--trace-at=402100,402600,402700','--trace-at-start-batch=35','--trace-at-limit=3','--trace-at-mem=402900:12']],
  ['trace-at-main',['--trace-at=402100','--trace-at-start-batch=35','--trace-at-limit=3','--trace-at-mem=402900:12']],
  ['trace-at-ordinary',['--trace-at=402100','--trace-at-start-batch=35','--trace-at-limit=3','--trace-at-mem=402900:12','--thread-slices=1']],
  ['trace-at-worker',['--threads','--trace-at=402100','--trace-at-start-batch=35','--trace-at-limit=3','--trace-at-mem=402900:12']],
  ['entry-all',['--trace-eip-range=402100-402700','--trace-eip-detail','--trace-eip-from=35','--trace-eip-dump=402900:12']],
  ['entry-bounded',['--trace-eip-range=402100-402700','--trace-eip-detail','--trace-eip-entry','--trace-eip-from=35']]
 ]){
  const r=await session(name,['--snapshot-load='+dir+'/'+(name==='trace-at-ordinary'?'ordinary':name==='trace-at-worker'?'worker':'fixture')+'.wasnap',...flags],async s=>{
   const restored=await read(s);await s.step(5);const before=await read(s);await s.step(100);const after=await read(s);return {name,restored,before,after};
  });results.push(r);
 }
 fs.writeFileSync(dir+'/observations.json',JSON.stringify(results,null,2));
 for(const r of results)for(let i=0;i<3;i++)assert(r.after.counters[i]>r.before.counters[i],r.name+' actual guest side effect '+i);
 for(const r of results){
  const log=fs.readFileSync(dir+'/'+r.name+'.log','utf8');
  const strict=fs.readFileSync(dir+'/'+r.name+'-strict.jsonl','utf8').trim().split('\n').map(JSON.parse);
  assert(strict.some(x=>x.memoryBytes===512*1024*1024));
  assert(strict.some(x=>x.globals>0&&x.instances===(r.name==='trace-at-worker'?1:2)));
  if(r.name.startsWith('trace-at')){
   assert.equal((log.match(/\[TRACE-AT #/g)||[]).length,3,'shared cap across every main path');
   assert.equal(r.before.bp,0x402100,'delayed arming occurred after strict restore');
   const hits=[...log.matchAll(/\[TRACE-AT #(\d+)\] batch=(\d+) EIP=0x00402100[^\n]*mem\{402900@0x00402900=([0-9a-f]{24})\}/g)];
   assert.equal(hits.length,3,r.name+': one shared process cap');
   assert.deepEqual(hits.map(x=>+x[1]),[1,2,3]);
   const receipts=hits.map(x=>Buffer.from(x[3],'hex').readUInt32LE());
   assert.equal(new Set(receipts).size,3,r.name+': no duplicate entry receipt');
   assert(receipts.every(x=>x>=r.before.counters[0]&&x<r.after.counters[0]));
   assert(hits.every(x=>+x[2]>=35));
  }
  if(r.name==='entry-all'){
   for(const [address,index] of [['00402100',0],['00402600',1],['00402700',2]]){
    const lines=log.split('\n').filter(x=>x.startsWith(address==='00402700'?'[EIP T1] 0x'+address:'[EIP] 0x'+address));
    assert(lines.length>=r.after.counters[index]-r.before.counters[index],'actual guest increments independently require entries '+address);
    const values=lines.map(x=>Buffer.from(x.match(/mem\[0x00402900:12\]=([0-9a-f ]+)/)[1].replaceAll(' ',''),'hex').readUInt32LE(index*4));
    assert.equal(new Set(values).size,values.length,'no duplicate synchronous entry receipts '+address);
    if(index===1)assert(lines.every(x=>x.includes('syncDepth=1')),'actual nested callback');
   }
  }
  if(r.name==='entry-bounded'){
   const report=JSON.parse(log.split('\n').find(x=>x.startsWith('[eip-entry] ')).slice(12));
   assert.equal(report.records.length,4);assert(report.suppressed>0);
  }
 }
 console.log('PASS restored delayed trace-at: ordinary/interleaved main, cap and unique guest receipts; synchronous callback/cooperative entry coverage and bounded suppression');
})().catch(e=>{console.error(e);process.exitCode=1;});

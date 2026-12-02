'use strict';
// Authored closed files and a mocked maintained lifecycle only: no API, key,
// engine, game, timing measurement or retained historical run dependency.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const b=require('../tools/bench-box.js');
const retention=require('../tools/wasm-replay-profile.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'wine-retention-transfer-'));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const json=p=>JSON.parse(fs.readFileSync(p));
const save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v));
let index=0;
function fixture(mode='ok') {
  const dir=path.join(root,String(index++));fs.mkdirSync(dir);
  const source=path.join(dir,'closed'),out=path.join(dir,'local');fs.mkdirSync(source);fs.mkdirSync(out);
  const requiredPaths=['environment.json','sampled/receipt.json','sampled/native-binding.json',
    'sampled/native-ranges.json','sampled/start.jitdump','sampled/end.jitdump',
    'sampled/start.proc-maps','sampled/end.proc-maps','sampled/start.observer.json',
    'sampled/end.observer.json','sampled/perf.data','sampled/samples.txt',
    'failed/termination.json','failed/stdout','failed/stderr'];
  for(const name of [...requiredPaths,'failed/unique-pid-923-code-index-13.bin','sampled/unexpected.diagnostic']) {
    const file=path.join(source,name);fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,JSON.stringify({name,pid:923,index:13,address:'0x123',module:'a'.repeat(64),synthetic:true}));
  }
  const config={root:source,output:path.join(dir,'packed.wce'),closed:true,requiredPaths,maxBytes:50000,guardBytes:1500000000,timeoutMs:1000};
  const lease={id:'bx_fixture',name:'wine-bench-fixture-202612021700',startedAt:Date.now(),deadline:Date.now()+10800000,results:[],parentPid:999999999};
  const events=[];let state='running';
  const boat={
    async exec(l,command) {
      events.push('exec');assert(json(path.join(out,'lease.json')).nativeEvidence,'intent durable before command');
      if(mode==='terminal')throw Error('remote command failed/UNKNOWN; scope closed');
      // Execute the actual generated packaging body with only its collector
      // require redirected to the maintained local API. No subprocess/network.
      assert(command.startsWith("node -e '"));
      const code=command.slice(9,-1).replace(/'\\''/g,"'");
      vm.runInNewContext(code,{require:name=>name==='/home/user/bench/tools/wasm-replay-profile.cjs'?retention:require(name),Buffer});
      if(mode==='omit') {
        const inventory=json(config.output+'.json');
        inventory.files=inventory.files.filter(f=>f.path!=='sampled/native-binding.json');save(config.output+'.json',inventory);
      }
      if(mode==='logical') {
        const inventory=json(config.output+'.json');inventory.files[0].sha256='0'.repeat(64);save(config.output+'.json',inventory);
      }
      if(mode==='logical-size') {
        const inventory=json(config.output+'.json');inventory.files[0].bytes++;save(config.output+'.json',inventory);
      }
      if(mode==='archive-omit') {
        const inventory=json(config.output+'.json');
        const reduced=retention.packClosedEvidence({files:inventory.files.slice(1),output:config.output+'.reduced',maxBytes:config.maxBytes,guardBytes:config.guardBytes});
        fs.renameSync(config.output+'.reduced',config.output);inventory.archive={bytes:reduced.bytes,sha256:reduced.sha256};save(config.output+'.json',inventory);
      }
    },
    async download(l,file){events.push('inventory');return fs.readFileSync(file.startsWith('/home/user/bench/results/')?path.join(source,file.slice('/home/user/bench/results/'.length)):file);},
    async downloadTo(l,file,destination,options) {
      events.push('download');let raw=fs.readFileSync(file);
      if(mode==='truncated')raw=raw.subarray(0,raw.length-1);
      if(mode==='corrupt'){raw=Buffer.from(raw);raw[raw.length-1]^=1;}
      async function* body(){yield raw.subarray(0,17);yield raw.subarray(17);}
      const stream=mode==='timeout'?{[Symbol.asyncIterator]:()=>({next:()=>new Promise(()=>{})})}:body();
      await b.receiveRetained(stream,destination,{...options,timeoutMs:mode==='timeout'?5:options.timeoutMs});
    },
    async verify(){events.push('verify');return {id:lease.id,state};},
    async call(method,route){assert.equal(method,'POST');assert(route.endsWith('/stop'));events.push('stop');state='archived';return {operation:{id:'mock-stop'}};}
  };
  return {dir,source,out,config,lease,boat,events,requiredPaths};
}
async function main() {
  assert(fs.statfsSync(root).bavail*fs.statfsSync(root).bsize>1500000000,'actual hard floor');
  const good=fixture();
  good.lease.results=['environment.json'];
  const inventory=b.enumerateClosedProfiles(good.config);
  assert.equal(inventory.files.length,17);assert.deepEqual(inventory.missing,[]);
  await b.closeNativeProfiles(good.boat,good.lease,good.out,good.config);
  assert.equal(good.lease.nativeEvidenceVerified,true);
  const receipt=json(path.join(good.out,'native-transfer.json'));
  assert.equal(receipt.files.length,17);
  for(const file of inventory.files)assert(receipt.files.some(f=>f.path===file.path&&f.bytes===file.bytes&&f.sha256===file.sha256));
  assert(receipt.files.some(f=>f.path==='failed/unique-pid-923-code-index-13.bin'));
  assert.equal(hash(fs.readFileSync(path.join(good.out,'native-evidence.wce'))),receipt.sha256);
  await b.cleanup(good.boat,good.lease,good.out);
  assert(good.events.indexOf('download')<good.events.indexOf('stop'));
  assert.equal(good.lease.stopReceipt.verifiedState,'archived');
  assert(fs.existsSync(path.join(good.out,'remote','environment.json')),'legacy receipts still retrieved');
  assert(!fs.existsSync(path.join(good.out,'sampled')),'no raw extraction');
  console.log('PASS complete archive + every logical identity before STOP; failed/unique/unexpected files retained');

  for(const mode of ['omit','logical','logical-size','archive-omit','truncated','corrupt','timeout','terminal']) {
    const f=fixture(mode);
    await assert.rejects(b.closeNativeProfiles(f.boat,f.lease,f.out,f.config));
    if(mode==='terminal')assert.match(json(path.join(f.out,'native-close-error.json')).error,/scope closed/);
    assert(!f.lease.nativeEvidenceVerified);assert(!f.events.includes('stop'));
    await assert.rejects(b.cleanup(f.boat,f.lease,f.out),/retrieval incomplete/);
    assert(!f.events.includes('stop'),'ordinary failed transfer preserves remote diagnostics');
    assert.equal(f.events.filter(e=>e==='exec').length,1,'no command retry after terminal failure');
    if(['truncated','corrupt','timeout'].includes(mode))assert(fs.existsSync(path.join(f.out,'native-evidence.wce.partial')));
    // Independent finite watchdog path still stops at the deadline, but fails
    // qualification and preserves the partial archive/inventory/failure receipt.
    f.lease.deadline=Date.now();save(path.join(f.out,'lease.json'),f.lease);
    save(path.join(f.out,'result.json'),{benchmarkVerified:true,status:'cleanup-required'});
    await b.watchdog(f.out,{boat:f.boat,lock:path.join(f.dir,'lock'),registry:path.join(f.dir,'registry.json'),alive:()=>false,pollMs:1});
    const result=json(path.join(f.out,'result.json'));
    assert.equal(result.status,'failed');assert.equal(result.benchmarkVerified,false);
    assert.equal(result.stopReceipt.verifiedState,'archived');assert(result.missingResults.length);
    console.log('PASS '+mode+' fails qualification; finite independent stop; diagnostics preserved');
  }
  const missing=fixture();fs.unlinkSync(path.join(missing.source,'sampled/native-binding.json'));
  await assert.rejects(b.closeNativeProfiles(missing.boat,missing.lease,missing.out,missing.config),/required native evidence missing/);
  await assert.rejects(b.cleanup(missing.boat,missing.lease,missing.out),/retrieval incomplete/);
  assert(json(path.join(missing.out,'native-inventory.json')).missing.includes('sampled/native-binding.json'));
  assert(!missing.events.includes('stop'));
  console.log('PASS missing unique source file closes packaging and preserves incomplete inventory');

  const disk=fixture(),originalStat=fs.statfsSync;
  await b.closeNativeProfiles(disk.boat,disk.lease,disk.out,disk.config);
  fs.unlinkSync(path.join(disk.out,'native-evidence.wce'));
  try {
    fs.statfsSync=()=>({bavail:1499999999,bsize:1});
    const fetched=await b.fetchResults(disk.boat,disk.lease,disk.out);
    assert.match(fetched[0].error,/disk guard/);assert.equal(disk.lease.nativeEvidenceVerified,false);
    assert(!fs.existsSync(path.join(disk.out,'native-evidence.wce.partial')));
  } finally {fs.statfsSync=originalStat;}
  await assert.rejects(b.receiveRetained((async function*(){yield Buffer.alloc(1);})(),path.join(disk.out,'unsafe'),{expectedBytes:1,timeoutMs:100,guardBytes:1499999999}),/disk guard/);
  console.log('PASS low disk admission and hard floor');

  // Exercise the real Boat streaming-download method with an offline transport.
  const wire=fixture();await b.closeNativeProfiles(wire.boat,wire.lease,wire.out,wire.config);
  const packed=fs.readFileSync(wire.config.output),routes=[];
  const transport=async(url,opt)=>{
    routes.push(url);
    if(url.endsWith('/files/download-url'))return new Response(JSON.stringify({url:'https://authored.invalid/bytes'}));
    assert.equal(url,'https://authored.invalid/bytes');return new Response(packed);
  };
  const boat=new b.Boat('AUTHORED NOT A KEY',transport);boat.verify=async()=>({state:'running'});
  const received=path.join(wire.out,'wire.wce');
  await boat.downloadTo(wire.lease,wire.config.output,received,{expectedBytes:packed.length,timeoutMs:1000,guardBytes:1500000000});
  assert.equal(hash(fs.readFileSync(received)),hash(packed));assert.equal(routes.length,2);
  console.log('PASS maintained Boat bounded stream with mocked file capability');

  const unsafe=fixture();fs.symlinkSync(path.join(unsafe.source,'environment.json'),path.join(unsafe.source,'alias'));
  assert.throws(()=>b.enumerateClosedProfiles(unsafe.config),/symlink/);
  assert.throws(()=>b.enumerateClosedProfiles({...unsafe.config,closed:false}),/closed/);
  assert.throws(()=>b.enumerateClosedProfiles({...unsafe.config,requiredPaths:['../escape']}),/invalid/);
  console.log('PASS symlink, unclosed and unsafe required-path refusals');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));

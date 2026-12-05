'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('./pinball-runner-imports.cjs');
const packages = require('./quake2-authenticated-package.cjs');
const {sha} = require('./pinball-queue-adapter.cjs');

function contracts() {
  assert.throws(()=>api.prepareRenderer({sources:new Map(),pins:{}}),/RENDERER_SOURCE_DRIFT/);
  const sources=new Map(api.files.map(f=>[f,Buffer.from('module.exports={};')]));
  const pins=Object.fromEntries([...sources].map(([f,b])=>[f,sha(b)]));
  assert.throws(()=>api.prepareRenderer({sources,pins}),/ORIGINAL_RUNNER_REQUIRED/);
  assert.throws(()=>api.paintBoundary(null,[256]),/PIXEL_CONTRACT/);
  assert.throws(()=>packages.authenticate(Buffer.from('{}'),Buffer.alloc(0)),/LOCK_PIN_MISMATCH/);
  return {status:'pass',checks:4};
}

// Original material is passed in memory by a fresh run-local recovery. This
// tracked test never opens scratch/runs or historical executable helpers.
async function exercise(material,directory,guard) {
  contracts();
  const checks=[],observations=[];
  function check(name,fn){fn();checks.push(name);}
  const fresh=()=>api.prepareRenderer(material);
  const expected=[255,0,0,255,0,255,0,255];
  for(const file of api.files){
    const sources=new Map(material.sources);sources.delete(file);
    check('missing '+file,()=>assert.throws(()=>api.prepareRenderer({...material,sources}),/RENDERER_SOURCE_DRIFT/));
    sources.set(file,Buffer.from('corrupt'));
    check('drift '+file,()=>assert.throws(()=>api.prepareRenderer({...material,sources}),/RENDERER_SOURCE_DRIFT/));
    const pins={...material.pins,[file]:sha(sources.get(file))};
    check('forged pin '+file,()=>assert.throws(()=>api.prepareRenderer({...material,sources,pins}),
      file==='test/run.js'?/ORIGINAL_RUNNER_REQUIRED/:/ORIGINAL_RENDERER_PIN/));
  }
  const badArchive=Buffer.from(material.archive);badArchive[100]^=1;
  check('corrupt archive',()=>assert.throws(()=>api.prepareRenderer({...material,archive:badArchive}),/ARCHIVE_INTEGRITY/));
  check('missing archive',()=>assert.throws(()=>api.prepareRenderer({...material,archive:Buffer.alloc(0)}),/ARCHIVE_INTEGRITY/));
  check('lock drift',()=>assert.throws(()=>api.prepareRenderer({...material,lockBytes:Buffer.from('{}')}),/LOCK_PIN_MISMATCH/));
  // Loading the original raster module in the old adapter would reject its
  // bare pngjs require. The new package consumer traverses that actual edge.
  const prepared=fresh(),adapter=api.createRendererAdapter(prepared,guard);
  let acquisitions=0,releases=0,saved;
  const poison='/authenticated/lib/canvas-compat.js',previous=require.cache[poison];
  require.cache[poison]={exports:{createCanvas(){throw Error('CACHE_FALLBACK');}}};
  try{
    await adapter.run({async admission(_,enter){acquisitions++;
      for(const b of prepared.sources.values())b.fill(0);
      prepared.archive.fill(0);prepared.lockBytes.fill(0);
      try{return await enter({slots:[],fds:[]});}finally{releases++;}},
    async consume(retained){
      saved=api.openRenderer(retained);
      const result=api.paintBoundary(saved,expected);
      assert.deepEqual(result.pixels,expected);
      assert(result.rendererConstructed&&result.offscreen);
      assert(result.imported.includes('lib/renderer.js'));
      assert(result.imported.includes('lib/renderer-input.js'));
      assert(result.imported.includes('node_modules/pngjs/lib/png.js'));
      const auth=packages.authenticate(retained.lockBytes,retained.archive);
      const decoder=packages.consumer({authenticated:auth,sources:new Map(),pins:new Map()});
      const decoded=decoder.load(auth.main).PNG.sync.read(Buffer.from(result.pngBase64,'base64'));
      assert.equal(decoded.width,2);assert.equal(decoded.height,1);assert.deepEqual([...decoded.data],expected);
      assert.equal(result.historicalHelperObservedSha256,null);
      saved.close();assert.throws(()=>saved.load(),/RENDERER_CLOSED/);
      checks.push('real renderer/offscreen/PNG roundtrip across admission and cache poison');
    }});
  }finally{if(previous)require.cache[poison]=previous;else delete require.cache[poison];saved?.close();}
  assert.equal(adapter.state(),'closed');assert.equal(acquisitions,1);assert.equal(releases,1);

  function absent(pid){assert(Number.isSafeInteger(pid)&&pid>1);assert.equal(fs.existsSync('/proc/'+pid),false);
    assert.throws(()=>process.kill(pid,0),e=>e.code==='ESRCH');return {pid,procAbsent:true,killZero:'ESRCH'};}
  async function child(name,options={},expectedError,alter){
    const p=fresh();if(alter)alter(p);
    const adapter=api.createRendererAdapter(p,guard);
    let result,error,released=0;
    try {result=await adapter.run({async admission(_,enter){try{return await enter({slots:[],fds:[]});}finally{released++;}},
      consume: retained=>api.runRendererChild(retained,{run:path.join(directory,name),guard,...options})});}
    catch(e){error=e;}
    if(expectedError){assert(error);assert.match(error.message,expectedError);}else{assert.ifError(error);assert.deepEqual(result.consumed.pixels,expected);}
    assert.equal(released,1);
    const o=error?.observation||result?.observation;
    assert(o&&o.closed&&o.stdoutEOF&&o.stderrEOF);
    if(o.receipt){assert.equal(o.targetClose.pid,o.receipt.pid);assert(o.targetClose.stdoutEOF&&o.targetClose.stderrEOF);}
    observations.push({name,error:error?.message??null,observation:o,
      absence:[...new Set([o.supervisorPid,...(o.receipt?.tracked||[])])].map(absent),consumed:result?.consumed??null});
    return result;
  }
  await child('renderer');
  for(const defect of ['missing','corrupt'])await child(defect,{setup(c){const end=c.stdin.end.bind(c.stdin);
    c.stdin.end=()=>end(defect==='missing'?Buffer.alloc(0):Buffer.from('corrupt'));}},/TRANSFER_DIGEST/);
  // Valid transport digest, corrupted package: tamper only after admitted
  // recovery so the child must independently authenticate the package.
  for(const defect of ['archive-drift','archive-missing','lock-drift','forged-renderer','forged-runner']){
    const p=fresh();let error;
    if(defect==='archive-drift')p.archive[100]^=1;
    if(defect==='archive-missing')p.archive=Buffer.alloc(0);
    if(defect==='lock-drift')p.lockBytes=Buffer.from('{}');
    if(defect.startsWith('forged-')){
      const file=defect==='forged-runner'?'test/run.js':'lib/renderer.js',b=Buffer.from('module.exports={};');
      p.sources.set(file,b);p.pins.set(file,sha(b));
    }
    try{await api.runRendererChild(p,{run:path.join(directory,defect),guard});}catch(e){error=e;}
    assert(error);assert.match(error.message,defect==='lock-drift'?/LOCK_PIN_MISMATCH/:
      defect==='forged-runner'?/ORIGINAL_RUNNER_REQUIRED/:defect==='forged-renderer'?/ORIGINAL_RENDERER_PIN/:/ARCHIVE_INTEGRITY/);
    const o=error.observation;assert(o.closed&&o.stdoutEOF&&o.stderrEOF&&o.targetClose);
    assert(o.targetClose.stdoutEOF&&o.targetClose.stderrEOF);
    observations.push({name:defect,error:error.message,observation:o,
      absence:[o.supervisorPid,...o.receipt.tracked].map(absent)});
  }
  const controller=new AbortController();
  await child('cancel',{signal:controller.signal,setup(c){c.stdin.end=()=>{};c.stderr.once('data',()=>controller.abort());}},/CHILD_CANCELLED/);
  assert.equal(observations.at(-1).observation.receipt.terminationCause.source,'incoming-signal');
  await child('setup',{setup(){throw Error('AUTHORED_SETUP_FAILURE');}},/AUTHORED_SETUP_FAILURE/);
  const stopped=new AbortController();stopped.abort();
  await assert.rejects(api.runRendererChild(fresh(),{run:path.join(directory,'preabort'),guard,signal:stopped.signal}),/CHILD_CANCELLED_BEFORE_SETUP/);
  assert.equal(fs.existsSync(path.join(directory,'preabort')),false);
  checks.push('preabort creates no child');
  const drift=fresh();drift.sources.get('lib/renderer.js').fill(0);
  await assert.rejects(api.runRendererChild(drift,{run:path.join(directory,'prespawn-drift'),guard}),/RENDERER_SOURCE_DRIFT/);
  assert.equal(fs.existsSync(path.join(directory,'prespawn-drift')),false);
  checks.push('source drift rejected before spawn');
  const dead=fresh(),session=api.openRenderer(dead);
  // Missing lazy GL dependency cannot reach working tree or installed modules.
  assert.throws(()=>session.load().createCanvas(1,1).getContext('webgl'),/MISSING_ACTIVE_IMPORT/);
  assert.throws(()=>session.check(),/MISSING_ACTIVE_IMPORT/);session.close();
  checks.push('unsupported lazy GL import fails closed permanently');
  return {status:'pass',checks,observations,acquisitions,releases,gameBoots:0,globalSlots:0,
    fullRunnerImported:false,historicalHelperObservedSha256:null};
}
if(require.main===module)console.log(JSON.stringify(contracts()));
// Test inputs recover outside this tracked file. No retained helpers execute.
async function exerciseIo(material,directory,guard) {
  const checks=[],observations=[];
  const fresh=()=>api.prepareIo(material);
  for(const file of api.ioFiles){
    for(const defect of ['missing','corrupt','forged-pin']){
      const sources=new Map(material.sources),pins={...material.pins};
      if(defect==='missing')sources.delete(file);
      else {sources.set(file,Buffer.from('module.exports={}'));if(defect==='forged-pin')pins[file]=sha(sources.get(file));}
      assert.throws(()=>api.prepareIo({sources,pins}),/ORIGINAL_IO_SOURCE_DRIFT/);
      checks.push(defect+' '+file);
    }
  }
  function verify(result,scenario){
    assert.equal(result.scenario,scenario);assert.equal(result.state,'closed');
    assert.equal(result.historicalHelperObservedSha256,null);
    assert.equal(result.ioHelperObservedSha256,api.ioHelperSha256);
    assert.equal(result.fullRunnerImported,false);assert.equal(result.authorityClientExecuted,false);
    const initial=['call:get_yield_reason','read:get_yield_reason','pending:1'];
    const filled=[...initial,'fill:start','fill:settled'];
    if(['filled','fault','retired','throw'].includes(scenario)){
      assert.deepEqual(result.events,[...filled,...(scenario==='throw'?[]:['call:clear_yield'])]);
      assert.deepEqual(result.traces,['[yield] T0 reason=12 (io_wait) path=finite-fixture.bin off=7 len=3']);
    }else if(scenario==='missing'){
      assert.deepEqual(result.events,[...initial,'call:clear_yield']);
      assert.deepEqual(result.traces,['[yield] T0 reason=12 (io_wait) no pending record']);
    }else{
      assert.deepEqual(result.events,scenario==='async-inactive'?['read:get_yield_reason']:['call:get_yield_reason']);
      assert.deepEqual(result.traces,[]);
    }
    assert.equal(result.error,scenario==='throw'?'FINITE_FILL_ERROR':scenario==='retired'?'OWNER_RETIRED':null);
    assert.equal(result.cleared,['filled','fault','missing'].includes(scenario)?1:0);
    assert.equal(result.parked,['throw','retired'].includes(scenario));
  }
  const p=fresh(),adapter=api.createIoAdapter(p,guard);let acquisitions=0,releases=0,saved;
  const poison='/__pinball_original0025_io__/lib/main-io-wait.js',previous=require.cache[poison];
  require.cache[poison]={exports:{serviceMainIoWait(){throw Error('CACHE_FALLBACK');}}};
  try{
    await adapter.run({async admission(_,enter){acquisitions++;
      for(const b of p.sources.values())b.fill(0);
      try{return await enter({slots:[],fds:[]});}finally{releases++;}},async consume(retained){
      saved=retained;verify(await api.consumeIo(retained,'filled'),'filled');
    }});
  }finally{if(previous)require.cache[poison]=previous;else delete require.cache[poison];}
  assert.equal(adapter.state(),'closed');assert.equal(acquisitions,1);assert.equal(releases,1);
  assert(saved);checks.push('original IO body and observed helper retained across admission/cache poisoning');

  function absent(pid){assert(Number.isSafeInteger(pid)&&pid>1);assert.equal(fs.existsSync('/proc/'+pid),false);
    assert.throws(()=>process.kill(pid,0),e=>e.code==='ESRCH');return {pid,procAbsent:true,killZero:'ESRCH'};}
  async function child(name,options={},expectedError,alter){
    let result,error,released=0;
    const p=fresh(),queue=api.createIoAdapter(p,guard);
    try {result=await queue.run({async admission(_,enter){try{return await enter({slots:[],fds:[]});}finally{released++;}},
      consume(retained){if(alter)alter(retained);return api.runIoChild(retained,{run:path.join(directory,name),guard,...options});}});}
    catch(e){error=e;}
    if(expectedError){assert(error);assert.match(error.message,expectedError);assert.equal(queue.state(),'failed');}
    else {assert.ifError(error);verify(result.consumed,options.scenario||'filled');assert.equal(queue.state(),'closed');}
    assert.equal(released,1);
    const o=error?.observation||result?.observation;assert(o&&o.closed&&o.stdoutEOF&&o.stderrEOF);
    if(o.receipt){assert(o.targetClose&&o.targetClose.stdoutEOF&&o.targetClose.stderrEOF);assert.equal(o.targetClose.pid,o.receipt.pid);assert.equal(o.receipt.leaked,false);}
    observations.push({name,error:error?.message??null,observation:o,
      absence:[...new Set([o.supervisorPid,...(o.receipt?.tracked||[])])].map(absent),consumed:result?.consumed??null});
    checks.push(name);
  }
  for(const scenario of ['filled','fault','throw','retired','missing','sync-skip','async-inactive'])
    await child('io-'+scenario,{scenario});
  for(const defect of ['missing','corrupt'])await child('transport-'+defect,{setup(c){const end=c.stdin.end.bind(c.stdin);
    c.stdin.end=()=>end(defect==='missing'?Buffer.alloc(0):Buffer.from('corrupt'));}},/TRANSFER_DIGEST/);
  for(const file of api.ioFiles)await child('forged-'+path.basename(file),{},/ORIGINAL_IO_SOURCE_DRIFT/,
    p=>{const b=Buffer.from('module.exports={}');p.sources.set(file,b);p.pins.set(file,sha(b));});
  const controller=new AbortController();
  await child('cancel',{signal:controller.signal,setup(c){c.stdin.end=()=>{};c.stderr.once('data',()=>controller.abort());}},/CHILD_CANCELLED/);
  assert.equal(observations.at(-1).observation.receipt.terminationCause.source,'incoming-signal');
  await child('setup',{setup(){throw Error('FINITE_SETUP_FAILURE');}},/FINITE_SETUP_FAILURE/);
  const stop=new AbortController();stop.abort();
  await assert.rejects(api.runIoChild(fresh(),{run:path.join(directory,'preabort'),guard,signal:stop.signal}),/CHILD_CANCELLED_BEFORE_SETUP/);
  assert.equal(fs.existsSync(path.join(directory,'preabort')),false);checks.push('preabort no child');
  for(const file of api.ioFiles){const p=fresh();p.sources.delete(file);
    await assert.rejects(api.runIoChild(p,{run:path.join(directory,'missing-source'),guard}),/ORIGINAL_IO_SOURCE_DRIFT/);}
  assert.equal(fs.existsSync(path.join(directory,'missing-source')),false);checks.push('missing source before spawn');
  return {status:'pass',checks,observations,acquisitions,releases,gameBoots:0,globalSlots:0,
    historicalHelperObservedSha256:null,fullRunnerImported:false,authorityClientExecuted:false};
}
module.exports={exercise,contracts,exerciseIo};

#!/usr/bin/env node
'use strict';

// GPU arm of the mirror UV contract: 'gps' (the WAT GPU stream producer
// drained into lib/gpu-stream-software.js; the browser runs the same arm).
// --offline runs gps in node against
// build/wine-assembly.wasm; --plan does not launch a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const {plan, oracle, fixtureSource: softwareSource} = require('./test-legacy-mirror-uv-contract');
const ROOT = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const scripts = ['region-map.generated','gl-command-stream','d3d-command-stream','guest-rpc',
  'guest-thread-host','render-worker','gpu-backend','d3d9-shader','d3d-shader-ir',
  'render-clear','gpu-stream.generated','gpu-stream','d3d-geometry-batches',
  'd3d9-software-backend','gpu-stream-software'].map(n=>'lib/'+n+'.js');

function fixtureSource() {
  // The browser fixture runs unchanged in 'gps'. The old 'worker' arm queued
  // D3DIM draws to a legacy WebGL render endpoint; D3DIM is the WAT GPU stream
  // producer and never reaches that endpoint, so its adaptations are gone.
  // Cleanup belongs to the ordinary fixture; no resource-lifetime contract.
  return softwareSource();
}

function apiVersion(value='auto') {
  assert(['auto','1','2'].includes(value),'--webgl must be 1, 2 or auto');
  return value==='auto'?value:Number(value);
}

// The D3DIMGpu / D3DIMRenderWorker webglVersion forwarding controls went
// with the deleted JS executor (lib/d3dim-gpu.js), and d3d9-backend's
// WebGL-API refusal with lib/d3d9-backend.js (d3d9-retire S4). Remaining:
// the CLI version parser.
function versionControls() {
  assert.equal(apiVersion('1'),1);assert.equal(apiVersion('2'),2);assert.equal(apiVersion(), 'auto');
  for(const bad of ['0','3','webgl1',''])assert.throws(()=>apiVersion(bad));
  fixtureSource();
}

async function runtime() {
  const inputs=require('./evidence-inputs');
  inputs.requireInputs({LEGACY_MIRROR_GPU_MODULE_DIR:'explicit prebuilt module directory',
    LEGACY_MIRROR_GPU_SOURCE:'40-hex Git source the modules were built from'});
  const dir=inputs.evidenceDir('LEGACY_MIRROR_GPU_EVIDENCE');
  const moduleDir=process.env.LEGACY_MIRROR_GPU_MODULE_DIR;
  const source=process.env.LEGACY_MIRROR_GPU_SOURCE;
  assert.match(source,/^[0-9a-f]{40}$/,'full Git source identity required');
  fs.mkdirSync(dir,{recursive:true});
  const webglVersion=apiVersion(process.argv.find(a=>a.startsWith('--webgl='))?.slice(8));
  const p=plan(),pe=fs.readFileSync(path.join(ROOT,'test/binaries/calc.exe'));
  const config={...p,webglVersion,thunkBase:require('../lib/region-map.generated').BASE.THUNK_BASE,
    factoryId:require('../src/api_table.json').find(x=>x.name==='DirectDrawCreateEx').id,
    imageBase:pe.readUInt32LE(pe.readUInt32LE(0x3c)+52)};
  const evidence={source,webglVersion,status:'RUNNING',node:process.version,
    fixtureSha256:sha(fs.readFileSync(__filename)),adaptedFixtureSha256:sha(fixtureSource()),
    oracleFixtureSha256:sha(fs.readFileSync(path.join(__dirname,'test-legacy-mirror-uv-contract.js'))),
    publicFixtureSha256:sha(fs.readFileSync(path.join(__dirname,'test-legacy-texture-rendered-contract.js'))),
    calc:{path:'test/binaries/calc.exe',sha256:sha(pe)},plan:p,modules:[],results:[],negativeControls:[],requests:[],
    unexecuted:['software (covered by predecessor)','physical hardware GPU','original games / full27']};
  const {startStaticServer,closeServer}=require('./static-server');
  let wasm,browser,server,page;
  const save=()=>fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(evidence,null,2)+'\n');
  try {
    server=await startStaticServer({root:ROOT,crossOriginIsolated:true,handleRequest(req,res){
      res.setHeader('Cross-Origin-Opener-Policy','same-origin');
      res.setHeader('Cross-Origin-Embedder-Policy','require-corp');
      if(req.url==='/legacy-render.wasm'){
        evidence.requests.push({url:req.url,sha256:sha(wasm),bytes:wasm.length});
        res.writeHead(200,{'Content-Type':'application/wasm'});res.end(wasm);return true;
      }
      if(req.url!=='/legacy-render-fixture')return false;
      res.writeHead(200,{'Content-Type':'text/html'});
      res.end(scripts.map(p=>`<script src="/${p}"></script>`).join('\n'));return true;
    }});
    evidence.browserOpenedAt=new Date().toISOString();
    browser=await require('puppeteer').launch({headless:true,
      executablePath:process.env.CHROME||undefined,
      args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],protocolTimeout:120000});
    evidence.browser=await browser.version();evidence.browserPid=browser.process().pid;
    const cdp=await browser.target().createCDPSession();
    evidence.systemInfo=await cdp.send('SystemInfo.getInfo');await cdp.detach();
    const fixture=Function('return ('+fixtureSource()+')')();
    for(const name of ['wine-assembly.wasm','wine-assembly.compat.wasm']){
      wasm=fs.readFileSync(path.join(moduleDir,name));
      const module={name,sha256:sha(wasm),bytes:wasm.length};evidence.modules.push(module);
      fs.writeFileSync(path.join(dir,name),wasm);
      for(const mode of ['gps']){
        page=await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}/legacy-render-fixture`);
        const result=await page.evaluate(fixture,mode,config,oracle.toString(),null);
        assert.equal(result.status,'PASS');
        assert.equal(result.observations.length,480);
        evidence.results.push({module,...result});
        await page.screenshot({path:path.join(dir,name+'-'+mode+'.png')});
        await page.close();page=null;save();
        console.log('PASS '+name+' '+mode+' exact pixels '+result.observations.length);
        for(const filter of [1,2])for(const negative of ['wrap-for-mirror','stale-u','stale-v','coupled-u','coupled-v']){
          page=await browser.newPage();
          await page.goto(`http://127.0.0.1:${server.address().port}/legacy-render-fixture`);
          let failure;
          try {await page.evaluate(fixture,mode,{...config,states:config.states.filter(s=>s.filter===filter)},oracle.toString(),negative);}
          catch(error){failure=String(error);}
          const partial=await page.evaluate(()=>globalThis.legacyTextureEvidence);
          evidence.negativeControls.push({module,mode,filter,negative,failure,partial});save();
          assert(failure?.includes('PIXEL ORACLE'),'negative must reach rendered pixel failure: '+failure);
          assert(partial.observations.some(o=>JSON.stringify(o.actual)!==JSON.stringify(o.expected)),
            'negative must observe a wrong actual rendered pixel');
          assert(partial.calls.some(c=>c.label==='DrawPrimitive7'&&c.result===0),'successful public draw');
          await page.close();page=null;
          console.log('PASS rendered negative '+name+' '+mode+' '+filter+' '+negative);
        }
      }
    }
    evidence.status='PASS';
  }catch(error){
    evidence.status='FAIL / remaining combinations unexecuted';evidence.error=error.stack||String(error);
    if(page)evidence.partial=await page.evaluate(()=>globalThis.legacyTextureEvidence||null).catch(()=>null);
    throw error;
  }finally{
    if(browser)await browser.close();evidence.browserClosedAt=new Date().toISOString();
    if(server)await closeServer(server);evidence.helpersClosedAt=new Date().toISOString();save();
  }
}

async function offline() {
  versionControls();
  const base=require('./test-legacy-texture-rendered-contract');
  const p=plan(),pe=fs.readFileSync(path.join(ROOT,'test/binaries/calc.exe'));
  const config={...p,webglVersion:'auto',noPreview:true,thunkBase:require('../lib/region-map.generated').BASE.THUNK_BASE,
    factoryId:require('../src/api_table.json').find(x=>x.name==='DirectDrawCreateEx').id,
    imageBase:pe.readUInt32LE(pe.readUInt32LE(0x3c)+52)};
  const source=fixtureSource();
  const run=async(cfg,negative=null)=>{
    const context=base.offlineContext();
    try{return await vm.runInContext('('+source+')',context)('gps',cfg,oracle.toString(),negative);}
    finally{cfg.lastEvidence=context.legacyTextureEvidence;}
  };
  const result=await run({...config});
  assert.equal(result.status,'PASS');assert.equal(result.observations.length,480);
  console.log('PASS offline gps exact pixels '+result.observations.length+' draws='+result.stats.drawCalls+' readbacks='+result.stats.readbacks);
  for(const filter of [1,2])for(const negative of ['wrap-for-mirror','stale-u','stale-v','coupled-u','coupled-v']){
    const cfg={...config,states:config.states.filter(s=>s.filter===filter)};let failure;
    try{await run(cfg,negative);}catch(error){failure=String(error);}
    const partial=cfg.lastEvidence;
    assert(failure?.includes('PIXEL ORACLE'),'negative must reach rendered pixel failure: '+failure);
    assert(partial.observations.some(o=>JSON.stringify(o.actual)!==JSON.stringify(o.expected)),'negative must observe a wrong actual rendered pixel');
    assert(partial.calls.some(c=>c.label==='DrawPrimitive7'&&c.result===0),'successful public draw');
    console.log('PASS offline negative gps '+filter+' '+negative);
  }
}

if(require.main===module){
  if(process.argv.includes('--offline'))offline().catch(error=>{console.error(error);process.exitCode=1;});
  else if(process.argv.includes('--plan')){versionControls();console.log(JSON.stringify({webglVersion:apiVersion(process.argv.find(a=>a.startsWith('--webgl='))?.slice(8)),...plan()},null,2));}
  else runtime().catch(error=>{console.error(error);process.exitCode=1;});
}
module.exports={fixtureSource,apiVersion,versionControls};

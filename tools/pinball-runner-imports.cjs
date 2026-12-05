'use strict';
// Original0025 renderer imports and selected parked-I/O runner body.
// No game or full CLI execution.
const path = require('node:path').posix;
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const vm = require('node:vm');
const Module = require('node:module');
const packageApi = require('./quake2-authenticated-package.cjs');
const {sha, create} = require('./pinball-queue-adapter.cjs');
const {originalConsumerSha256} = require('./pinball-timing-loader.cjs');
const files = Object.freeze(['test/run.js', 'lib/canvas-compat.js', 'lib/raster-canvas.js',
  'lib/renderer.js', 'lib/surface.js', 'lib/presentation-filter.js',
  'lib/renderer-input.js', 'lib/region-map.generated.js', 'lib/mem-utils.js', 'lib/dib.js']);
// Observed in original0025 opening-source-pins-before.json, unlike the timing
// helper and package lock, whose historical observed identities remain null.
const originalRendererPins = Object.freeze({
  'lib/canvas-compat.js':'6e04a892db299ab17d5d30df645c846f9302407d461d3b25e50f34ac55808373',
  'lib/raster-canvas.js':'892cc68d831e5191a540181b1d11e7a53bee84ceb5c0b902e1af866e9d2ce9c2',
  'lib/renderer.js':'bf75af977a5b15c1e110f106d57ecbadd51e3a1d3fdde8c1c5ef191f1c8ba5e1',
  'lib/surface.js':'78fc5304fe8a51aee13b65e6fef7dcb218c302716dfe46c61c22224fb33bb36b',
  'lib/presentation-filter.js':'4967b6555fb1a12d65e16d53774af9ab631a281a38ec5f58d353fc8977d6b979',
  'lib/renderer-input.js':'c6443e5da10a6cc2362abf8e011ad1916005ed275ce06e9d64755ad0ada8c232',
  'lib/region-map.generated.js':'dd48efa1c7f4606f18d0aedefd0a5cb78b906646b88be071b42d39bb7e5714f8',
  'lib/mem-utils.js':'c1164402fac449f7006c11acb557cfc70c7a2d4bf298c9fc61fea9cf3b4b4580',
  'lib/dib.js':'63a6045429754293b6fb826309110e36b75a0984e93d663baa9e612654d79a34',
});
const declarations = Object.freeze([
  "  createCanvas = require('../lib/canvas-compat').createCanvas;",
  "  Win98Renderer = require('../lib/renderer').Win98Renderer;",
]);
const rendererSupervisorProgram = `'use strict';
const cp=require('node:child_process'),native=require(process.argv[1]);
const spawn=cp.spawn;let targetClosed;
cp.spawn=function(...args){const child=spawn(...args);let stdoutEOF=false,stderrEOF=false;
child.stdout.once('end',()=>{stdoutEOF=true;});child.stderr.once('end',()=>{stderrEOF=true;});
child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);
targetClosed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({pid:child.pid??null,code,signal,stdoutEOF,stderrEOF})));
return child;};
(async()=>{let receipt,error;try{receipt=await native.supervise(process.argv[2],[process.execPath,'-e',process.argv[5]],{
deadline:Number(process.argv[3]),cleanup_deadline:Number(process.argv[4]),grace:0.1,stdio:['inherit','pipe','pipe']});}
catch(e){error=e;}if(targetClosed)console.error('RENDERER_TARGET_CLOSE '+JSON.stringify(await targetClosed));
if(error){console.error(error.message);process.exitCode=1;}else process.exitCode=native.exitStatus(receipt);})();`;

function prepareRenderer({sources, pins, lockBytes, archive}) {
  const retained = new Map();
  for (const file of files) {
    const b = sources.get(file);
    if (!Buffer.isBuffer(b) || !pins[file] || sha(b) !== pins[file]) throw Error('RENDERER_SOURCE_DRIFT ' + file);
    retained.set(file, Buffer.from(b));
  }
  if (pins['test/run.js'] !== originalConsumerSha256) throw Error('ORIGINAL_RUNNER_REQUIRED');
  for (const [file,pin] of Object.entries(originalRendererPins))
    if (pins[file] !== pin) throw Error('ORIGINAL_RENDERER_PIN ' + file);
  const runner = retained.get('test/run.js').toString();
  for (const line of declarations) if (runner.split('\n').filter(l => l === line).length !== 1)
    throw Error('RENDERER_EDGE_DRIFT');
  const selected = 'test/.pinball-renderer-consumer.cjs';
  // Keep the actual original relative imports. Startup/CLI code is excluded.
  retained.set(selected, Buffer.from('let createCanvas, Win98Renderer;\n' +
    declarations.join('\n') + '\nmodule.exports={createCanvas,Win98Renderer};\n'));
  const selectedPins = new Map([...retained].map(([f,b]) => [f,sha(b)]));
  const locked = Buffer.from(lockBytes), packed = Buffer.from(archive);
  // Authenticate before admission, retaining bytes, never installed packages.
  packageApi.authenticate(locked, packed);
  return {sources: retained, pins: selectedPins, lockBytes: locked, archive: packed, selected,
    runnerSha256: pins['test/run.js'], historicalHelperObservedSha256: null};
}

function openRenderer(prepared) {
  if (process.env.WINE_REGION_MAP) throw Error('AMBIENT_REGION_MAP_FORBIDDEN');
  const authenticated = packageApi.authenticate(prepared.lockBytes, prepared.archive);
  const privateSources = new Map([...prepared.sources].map(([f,b]) => [f, Buffer.from(b)]));
  const consumer = packageApi.consumer({authenticated, sources: privateSources, pins: prepared.pins});
  let closed = false;
  function load() {
    if (closed) throw Error('RENDERER_CLOSED');
    return consumer.load(prepared.selected);
  }
  return {load, imported: consumer.imported,
    close() {closed = true; privateSources.clear();}, check() {if (closed) throw Error('RENDERER_CLOSED'); consumer.check();}};
}

// Preserve the renderer and package bytes through the real queue adapter.
// Caller-owned Maps are never consulted after create(). No global slots are
// necessary when a finite admission implementation is explicitly supplied.
function createRendererAdapter(prepared, guard) {
  const {create} = require('./pinball-queue-adapter.cjs');
  const root = '/__pinball_original0025__';
  const sources = new Map([...prepared.sources].filter(([f]) => files.includes(f))
    .map(([f,b]) => [root+'/'+f,Buffer.from(b)]));
  sources.set(root+'/package-lock.json',Buffer.from(prepared.lockBytes));
  sources.set(root+'/pngjs.tgz',Buffer.from(prepared.archive));
  const pins=Object.fromEntries([...sources].map(([f,b])=>[f,sha(b)]));
  const roles=Object.fromEntries(['guest','native','authority','client'].map(r=>[r,[...sources.keys()]]));
  const adapter=create({own:{},historical:{},roles,guard:()=>guard(0),reconstruct:()=>({sources,pins}),
    read(){throw Error('LIVE_SOURCE_READ_FORBIDDEN');}});
  return {state:adapter.state, run({admission,consume}) {
    return adapter.run({admission,async consume(context){
      const retained=context.bytes('guest');
      const material={sources:new Map(files.map(f=>[f,retained.get(root+'/'+f)])),
        pins:Object.fromEntries(files.map(f=>[f,pins[root+'/'+f]])),
        lockBytes:retained.get(root+'/package-lock.json'),archive:retained.get(root+'/pngjs.tgz')};
      return consume(prepareRenderer(material));
    }});
  }};
}

// Only authored boundary pixels; no emulator, input, game or timing claims.
function paintBoundary(session, rgba) {
  if (!Array.isArray(rgba) || rgba.length !== 8 || rgba.some(n => !Number.isInteger(n) || n < 0 || n > 255))
    throw Error('PIXEL_CONTRACT');
  const {createCanvas, Win98Renderer} = session.load();
  const canvas = createCanvas(2, 1), renderer = new Win98Renderer(canvas);
  const back = renderer._createOffscreen(2, 1);
  if (!back) throw Error('OFFSCREEN_UNAVAILABLE');
  const ctx = back.getContext('2d');
  const image = ctx.createImageData(2,1); image.data.set(rgba); ctx.putImageData(image,0,0);
  renderer.ctx.drawImage(back,0,0);
  const png = canvas.toBuffer('image/png');
  session.check();
  return {pngBase64: png.toString('base64'),
    pixels: [...renderer.ctx.getImageData(0,0,2,1).data], offscreen: true,
    rendererConstructed: true, imported: [...session.imported], fullRunnerImported: false,
    historicalHelperObservedSha256: null};
}

function rendererChildProgram(expected, rgba) {
  // Serialize maintained algorithms, not historical helpers or recovered CLI.
  return `'use strict';
const crypto=require('node:crypto'),zlib=require('node:zlib'),path=require('node:path').posix,
vm=require('node:vm'),Module=require('node:module');
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex'),sha=sha256;
const URL=${JSON.stringify(packageApi.URL)},SRI=${JSON.stringify(packageApi.SRI)},authenticatedPackages=new WeakMap();
const packageApi={authenticate:${packageApi.authenticate.toString()},consumer:${packageApi.consumer.toString()}};
const files=${JSON.stringify(files)},declarations=${JSON.stringify(declarations)},originalConsumerSha256=${JSON.stringify(originalConsumerSha256)},originalRendererPins=${JSON.stringify(originalRendererPins)};
const prepareRenderer=${prepareRenderer.toString()},openRenderer=${openRenderer.toString()},paintBoundary=${paintBoundary.toString()};
let n=0;const chunks=[];process.stderr.write('RENDERER_CHILD_READY\\n');
process.stdin.on('data',b=>{n+=b.length;if(n>4000000){console.error('TRANSFER_LIMIT');process.exit(1);}chunks.push(b);});
process.stdin.on('end',()=>{let session;try{const body=Buffer.concat(chunks);
if(sha(body)!==${JSON.stringify(expected)})throw Error('TRANSFER_DIGEST');
const bundle=JSON.parse(body),sources=new Map(),pins={};
if(!Array.isArray(bundle.records)||bundle.records.length!==files.length)throw Error('TRANSFER_RECORDS');
for(const r of bundle.records){if(sources.has(r.file))throw Error('TRANSFER_DUPLICATE');const b=Buffer.from(r.base64,'base64');
if(sha(b)!==r.sha256)throw Error('TRANSFER_SOURCE_DRIFT');sources.set(r.file,b);pins[r.file]=r.sha256;}
const p=prepareRenderer({sources,pins,lockBytes:Buffer.from(bundle.lock,'base64'),archive:Buffer.from(bundle.archive,'base64')});
session=openRenderer(p);console.log(JSON.stringify({pid:process.pid,runnerSha256:p.runnerSha256,...paintBoundary(session,${JSON.stringify(rgba)})}));
}catch(e){console.error(e.message);process.exitCode=1;}finally{session?.close();}});`;
}

async function runRendererChild(prepared, {run, guard, signal, setup = () => {}, runtimeMs = 3000,
  rgba = [255,0,0,255,0,255,0,255]}) {
  if (!path.isAbsolute(run) || typeof guard !== 'function' || !Number.isSafeInteger(runtimeMs) ||
      runtimeMs < 100 || runtimeMs > 30000) throw Error('CHILD_OPTIONS');
  if (signal?.aborted) throw Error('CHILD_CANCELLED_BEFORE_SETUP');
  const records = files.map(file => {
    const b = prepared.sources.get(file), pin = prepared.pins.get(file);
    if (!b || sha(b) !== pin) throw Error('RENDERER_SOURCE_DRIFT ' + file);
    return {file, sha256: pin, base64: b.toString('base64')};
  });
  const body = Buffer.from(JSON.stringify({records, lock: prepared.lockBytes.toString('base64'), archive: prepared.archive.toString('base64')}));
  return runNativeTransfer(body, rendererChildProgram(sha(body),rgba), {run,guard,signal,setup,runtimeMs});
}

// Shared finite transport/lifecycle, independent of the selected consumer.
async function runNativeTransfer(body, program, {run, guard, signal, setup = () => {}, runtimeMs = 3000}) {
  const fs = require('node:fs'), cp = require('node:child_process');
  if (!path.isAbsolute(run) || typeof guard !== 'function' || !Number.isSafeInteger(runtimeMs) ||
      runtimeMs < 100 || runtimeMs > 30000) throw Error('CHILD_OPTIONS');
  if (signal?.aborted) throw Error('CHILD_CANCELLED_BEFORE_SETUP');
  if (body.length > 4000000) throw Error('TRANSFER_LIMIT');
  guard(65536);
  const now = Date.now()/1000;
  const child = cp.spawn(process.execPath, ['-e', rendererSupervisorProgram,
    path.join(__dirname,'native-supervise.cjs'), run, String(now+runtimeMs/1000), String(now+runtimeMs/1000+2),
    program], {stdio:['pipe','pipe','pipe'],
    env:{...process.env,NODE_OPTIONS:'',NODE_PATH:'',WINE_REGION_MAP:''}});
  let stdout='',stderr='',stdoutEOF=false,stderrEOF=false,error,cancelled=false,total=0;
  const stop=()=>{cancelled=true;child.kill('SIGTERM');};
  const closed=new Promise(resolve=>{
    child.once('error',e=>{error=e;});
    child.stdout.on('end',()=>{stdoutEOF=true;});child.stderr.on('end',()=>{stderrEOF=true;});
    for(const [stream,kind] of [[child.stdout,'out'],[child.stderr,'err']])stream.on('data',b=>{
      total+=b.length;if(total>65536)stop();else if(kind==='out')stdout+=b;else stderr+=b;
    });
    child.stdin.on('error',e=>{if(e.code!=='EPIPE'){error ||= e;stop();}});
    child.once('close',(code,signal)=>resolve({code,signal}));
  });
  const timer=setTimeout(stop,runtimeMs+3000);
  try {
    try {signal?.addEventListener('abort',stop,{once:true});setup(child);if(signal?.aborted)stop();child.stdin.end(body);}
    catch(e){error=e;child.stdin.destroy();stop();}
    const terminal=await closed;let receipt=null;
    try{const {command,wrapped,...rest}=JSON.parse(fs.readFileSync(path.join(run,'receipt.json')));receipt={...rest,commandSha256:sha(Buffer.from(JSON.stringify(command))),wrappedSha256:sha(Buffer.from(JSON.stringify(wrapped)))};}catch{}
    const line=stderr.split('\n').find(l=>l.startsWith('RENDERER_TARGET_CLOSE '));
    const targetClose=line?JSON.parse(line.slice('RENDERER_TARGET_CLOSE '.length)):null;
    const observation={supervisorPid:child.pid??null,closed:true,stdoutEOF,stderrEOF,targetClose,receipt,...terminal};
    if(error||cancelled||terminal.code!==0||!stdoutEOF||!stderrEOF||!receipt||receipt.leaked||receipt.exit!==0||!targetClose||!targetClose.stdoutEOF||!targetClose.stderrEOF||targetClose.pid!==receipt.pid){
      const e=error||Error(cancelled?'CHILD_CANCELLED':'CHILD_FAILED '+stderr.trim());e.observation=observation;throw e;
    }
    return {observation,consumed:JSON.parse(stdout)};
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);child.stdin.destroy();}
}
// Next original selected body: the CLI's actual parked ReadFile service edge.
// Unlike the historical timing helper, this library has an observed census pin.
const ioFiles = Object.freeze(['test/run.js','lib/main-io-wait.js']);
const ioHelperSha256 = '41c30f3509232a895b791d5fcaa323e8ed19e58c1985362b5ed1577489ac9ea5';
const ioDeclaration = "const {serviceMainIoWait} = require('../lib/main-io-wait');";
const ioBody = "    if (!syncMain || mainOwner.call('get_yield_reason') === 12)\n" +
  "      await serviceMainIoWait(mainOwner, ctx.vfs, TRACE_YIELD ? console.log : null);";

function prepareIo({sources, pins}) {
  const expected = {'test/run.js':originalConsumerSha256,'lib/main-io-wait.js':ioHelperSha256};
  const retained = new Map();
  for (const file of ioFiles) {
    const b = sources.get(file);
    if (!Buffer.isBuffer(b) || pins[file] !== expected[file] || sha(b) !== expected[file])
      throw Error('ORIGINAL_IO_SOURCE_DRIFT '+file);
    retained.set(file,Buffer.from(b));
  }
  const runner = retained.get('test/run.js').toString();
  for (const text of [ioDeclaration,ioBody])
    if (runner.split(text).length !== 2) throw Error('ORIGINAL_IO_EDGE_DRIFT');
  const selected = 'test/.pinball-io-consumer.cjs';
  // Both the declaration AND the executable conditional/await are verbatim
  // authenticated runner text. Only their lexical fixture arguments are new.
  retained.set(selected,Buffer.from(ioDeclaration+'\nmodule.exports = async function({syncMain,mainOwner,ctx,TRACE_YIELD,console}) {\n'+ioBody+'\n};\n'));
  return {sources:retained,pins:new Map([...retained].map(([f,b])=>[f,sha(b)])),selected,
    runnerSha256:originalConsumerSha256,historicalHelperObservedSha256:null};
}

function createIoAdapter(prepared, guard) {
  const root='/__pinball_original0025_io__';
  const sources=new Map([...prepared.sources].filter(([f])=>ioFiles.includes(f))
    .map(([f,b])=>[root+'/'+f,Buffer.from(b)]));
  const pins=Object.fromEntries([...sources].map(([f,b])=>[f,sha(b)]));
  const roles=Object.fromEntries(['guest','native','authority','client'].map(r=>[r,[...sources.keys()]]));
  const adapter=require('./pinball-queue-adapter.cjs').create({own:{},historical:{},roles,guard:()=>guard(0),
    reconstruct:()=>({sources,pins}),read(){throw Error('LIVE_SOURCE_READ_FORBIDDEN');}});
  return {state:adapter.state,run({admission,consume}){return adapter.run({admission,consume(context){
    const bytes=context.bytes('guest');
    return consume(prepareIo({sources:new Map(ioFiles.map(f=>[f,bytes.get(root+'/'+f)])),
      pins:Object.fromEntries(ioFiles.map(f=>[f,pins[root+'/'+f]]))}));
  }});}};
}

// Original execution uses the maintained private Map loader, never a recovered
// executable helper. The harness supplies finite owner/VFS fixtures only.
async function consumeIo(prepared, scenario) {
  prepared=prepareIo({sources:prepared.sources,pins:Object.fromEntries(prepared.pins)});
  const allowed=['filled','fault','throw','retired','missing','sync-skip','async-inactive'];
  if (!allowed.includes(scenario)) throw Error('IO_SCENARIO');
  const root='/__pinball_original0025_io__';
  const sources=new Map([...prepared.sources].map(([f,b])=>[root+'/'+f,Buffer.from(b)]));
  const pins=Object.fromEntries([...sources].map(([f,b])=>[f,sha(b)]));
  const adapter=create({own:{},historical:{},roles:Object.fromEntries(['guest','native','authority','client'].map(r=>[r,[...sources.keys()]])),
    reconstruct:()=>({sources,pins}),guard:()=>{},read(){throw Error('LIVE_SOURCE_READ_FORBIDDEN');}});
  const events=[],traces=[];
  let parked=!['sync-skip','async-inactive'].includes(scenario),cleared=0,selectedCall;
  const owner={async read(names){events.push('read:'+names.join(','));return {get_yield_reason:parked?12:0};},
    call(name){events.push('call:'+name);if(name==='get_yield_reason')return parked?12:0;
      if(name!=='clear_yield')throw Error('OWNER_CALL');if(scenario==='retired')throw Error('OWNER_RETIRED');parked=false;cleared++;}};
  const pending={path:'finite-fixture.bin',offset:7,length:3};
  const vfs={getPendingRead(thread){events.push('pending:'+thread);return scenario==='missing'?null:pending;},
    async fillPendingRead(p){if(p!==pending)throw Error('PENDING_IDENTITY');events.push('fill:start');
      await new Promise(resolve=>setImmediate(resolve));events.push('fill:settled');
      if(scenario==='throw')throw Error('FINITE_FILL_ERROR');return scenario!=='fault';}};
  let error=null;
  await adapter.run({admission:async(_,enter)=>enter({slots:[],fds:[]}),async consume(context){
    selectedCall=context.load('guest',root+'/'+prepared.selected);
    try {await selectedCall({syncMain:scenario!=='async-inactive',mainOwner:owner,ctx:{vfs},
      TRACE_YIELD:true,console:{log:s=>traces.push(s)}});}catch(e){error=e.message;}
  }});
  // Retained callable cannot use imports after the session closes; no later
  // call is made. The adapter's byte and load APIs expire on callback return.
  return {scenario,events,traces,parked,cleared,error,state:adapter.state(),
    runnerSha256:prepared.runnerSha256,ioHelperObservedSha256:ioHelperSha256,
    historicalHelperObservedSha256:null,fullRunnerImported:false,authorityClientExecuted:false};
}

function ioChildProgram(expected, scenario) {
  const createSource=require('./pinball-queue-adapter.cjs').create.toString();
  return `'use strict';
const fs=require('node:fs'),path=require('node:path').posix,Module=require('node:module'),crypto=require('node:crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const create=${createSource};
const ioFiles=${JSON.stringify(ioFiles)},ioHelperSha256=${JSON.stringify(ioHelperSha256)},originalConsumerSha256=${JSON.stringify(originalConsumerSha256)},ioDeclaration=${JSON.stringify(ioDeclaration)},ioBody=${JSON.stringify(ioBody)};
const prepareIo=${prepareIo.toString()},consumeIo=${consumeIo.toString()};
let n=0;const chunks=[];console.error('IO_CHILD_READY');
process.stdin.on('data',b=>{n+=b.length;if(n>2000000){console.error('TRANSFER_LIMIT');process.exit(1);}chunks.push(b);});
process.stdin.on('end',async()=>{try{const body=Buffer.concat(chunks);
if(sha(body)!==${JSON.stringify(expected)})throw Error('TRANSFER_DIGEST');
const bundle=JSON.parse(body),sources=new Map(),pins={};
if(!Array.isArray(bundle.records)||bundle.records.length!==ioFiles.length)throw Error('TRANSFER_RECORDS');
for(const r of bundle.records){if(sources.has(r.file))throw Error('TRANSFER_DUPLICATE');const b=Buffer.from(r.base64,'base64');
if(sha(b)!==r.sha256)throw Error('TRANSFER_SOURCE_DRIFT');sources.set(r.file,b);pins[r.file]=r.sha256;}
const p=prepareIo({sources,pins});console.log(JSON.stringify({pid:process.pid,...await consumeIo(p,${JSON.stringify(scenario)})}));
}catch(e){console.error(e.message);process.exitCode=1;}});`;
}

async function runIoChild(prepared, options) {
  const records=ioFiles.map(file=>{
    const b=prepared.sources.get(file),pin=prepared.pins.get(file);
    if(!b||sha(b)!==pin)throw Error('ORIGINAL_IO_SOURCE_DRIFT '+file);
    return {file,sha256:pin,base64:b.toString('base64')};
  });
  const body=Buffer.from(JSON.stringify({records}));
  return runNativeTransfer(body,ioChildProgram(sha(body),options.scenario||'filled'),options);
}

module.exports={files,originalRendererPins,declarations,prepareRenderer,openRenderer,paintBoundary,rendererChildProgram,runRendererChild,createRendererAdapter,
  ioFiles,ioHelperSha256,ioDeclaration,ioBody,prepareIo,createIoAdapter,consumeIo,ioChildProgram,runIoChild};

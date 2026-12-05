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
deadline:Number(process.argv[3]),cleanup_deadline:Number(process.argv[4]),grace:0.1,
disk:{path:'/home',minFreeBytes:1560000000},stdio:['inherit','pipe','pipe']});}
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
  // Full CLI consumers also need Canvas (GDI restore constructs offscreens),
  // so expose the complete authenticated module rather than a factory facade.
  retained.set(selected, Buffer.from('let createCanvas, Win98Renderer;\n' +
    declarations.join('\n') +
    "\nconst canvasCompat=require('../lib/canvas-compat');\n" +
    'module.exports={createCanvas,Win98Renderer,canvasCompat};\n'));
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
  guard(65536 + Buffer.byteLength(program) * 8);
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
    const queueThreads=stderr.split('\n').find(l=>l.startsWith('QUEUE_THREADS_CLOSED '));
    const queueSocket=stderr.split('\n').find(l=>l.startsWith('QUEUE_SOCKET_REMOVED '));
    const observation={supervisorPid:child.pid??null,closed:true,stdoutEOF,stderrEOF,targetClose,receipt,...terminal,
      ...(queueThreads?{queueThreadExits:JSON.parse(queueThreads.slice('QUEUE_THREADS_CLOSED '.length))}:{}),
      ...(queueSocket?{removedSocketRoot:JSON.parse(queueSocket.slice('QUEUE_SOCKET_REMOVED '.length))}:{})};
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

// Original desktop caller and its complete literal source closure. Worker
// bootstraps carry these bytes, not __filename reads from a recovered tree.
const queuePins = Object.freeze({
  'test/run.js':originalConsumerSha256,
  'lib/process-desktop.js':'e326511b777ef8a5b5302bad61e1df2a5d5dfb3968f062850dcccfd73b5c6cc2',
  'lib/com-owned-channel.js':'6f67f4b1387b9e22e8a3e2af4a593d319d6d47b95c3c837bdcb330bd81d9ef8f',
  'lib/com-owned-transport.js':'547a76304dbcbccab7b20d83d5bc7604aa7283ec407619611c707749136c0e15',
  'lib/snapshot/codec.js':'eb950ebfdbacd95c1f2619aa88cef20032102ec72b80d0aa8097fa34ab259de3',
  'lib/snapshot/refusals.js':'bfb06b0bb2d8145f6e9b8f1f0cfbfca632b5de67498b43a647dad64fd14bb42a',
  'lib/com-ids.js':'b388918d463686ef76069e0c3b34c9e2d25a929b7bf9a6020785d9fa5f814282',
  'lib/com-owned-activation.js':'f126858d761a372042d9bd297a171f810b5cfcb0d9ad1b21186721ceac92fd03',
  'lib/com-standard-marshaler.js':'20d8d33f03d2ce48266aeb25431b9adf2c6069c12e808ac1d4c33735ae884516',
  'lib/com-objref.js':'09cdb7ff727c05196c8063ac302a59b9f16288179b5d64ffaa7fc2279c2f709c',
});
const queueFiles = Object.freeze(Object.keys(queuePins));
const queueDeclaration = "  const { ProcessDesktop } = require('../lib/process-desktop');";
const queueConstruction = '  const processDesktop = new ProcessDesktop({ preparation: desktopPreparation });';
const queueTurn = '    processDesktop.poll();\n    processDesktop.serviceSends(threadManager);';

function prepareQueue({sources,pins}) {
  const retained=new Map();
  for(const file of queueFiles){
    const b=sources.get(file);
    if(!Buffer.isBuffer(b)||pins[file]!==queuePins[file]||sha(b)!==queuePins[file])
      throw Error('ORIGINAL_QUEUE_SOURCE_DRIFT '+file);
    retained.set(file,Buffer.from(b));
  }
  const runner=retained.get('test/run.js').toString();
  for(const text of [queueDeclaration,queueConstruction,queueTurn])
    if(runner.split(text).length!==2)throw Error('ORIGINAL_QUEUE_EDGE_DRIFT');
  const selected='test/.pinball-queue-consumer.cjs';
  retained.set(selected,Buffer.from(queueDeclaration+'\nmodule.exports={open(desktopPreparation) {\n'+
    queueConstruction+'\nreturn processDesktop;\n},turn(processDesktop,threadManager) {\n'+queueTurn+'\n}};\n'));
  return {sources:retained,pins:new Map([...retained].map(([f,b])=>[f,sha(b)])),selected,
    historicalHelperObservedSha256:null,runnerSha256:originalConsumerSha256};
}

function createQueueAdapter(prepared,guard) {
  const root='/__pinball_original0025_queue__';
  const sources=new Map(queueFiles.map(f=>[root+'/'+f,Buffer.from(prepared.sources.get(f))]));
  const pins=Object.fromEntries([...sources].map(([f,b])=>[f,sha(b)]));
  const roles=Object.fromEntries(['guest','native','authority','client'].map(r=>[r,[...sources.keys()]]));
  const adapter=create({own:{},historical:{},roles,guard:()=>guard(0),reconstruct:()=>({sources,pins}),
    read(){throw Error('LIVE_SOURCE_READ_FORBIDDEN');}});
  return {state:adapter.state,run({admission,consume}){return adapter.run({admission,consume(context){
    const bytes=context.bytes('guest');
    return consume(prepareQueue({sources:new Map(queueFiles.map(f=>[f,bytes.get(root+'/'+f)])),
      pins:Object.fromEntries(queueFiles.map(f=>[f,pins[root+'/'+f]]))}));
  }});}};
}

function openQueue(prepared,{directory,roleData}={}) {
  // Re-authenticate at every native/thread boundary; ignore caller selection.
  prepared=prepareQueue({sources:prepared.sources,pins:Object.fromEntries(prepared.pins)});
  const native=require('node:worker_threads'),Module=require('node:module'),path=require('node:path').posix;
  const root='/__pinball_original0025_queue__',cache=new Map(),imported=[],workers=[],exits=[],boundaries=[];
  const bootstrap=queueWorkerProgram();
  let closed=false;
  const records=queueFiles.map(file=>({file,sha256:prepared.pins.get(file),base64:prepared.sources.get(file).toString('base64')}));
  class MapWorker extends native.Worker {
    constructor(filename,options){
      if(closed||filename!==root+'/lib/process-desktop.js'||!bootstrap||
        !['desktop-authority','desktop-client'].includes(options?.workerData?.role))throw Error('UNPREPARED_WORKER');
      // Structured clone retains SharedArrayBuffer backing and aliases. Do not
      // JSON-encode the original workerData or substitute a new response buffer.
      super(bootstrap,{eval:true,workerData:{records,roleData:options.workerData}});
      this.boundary={role:options.workerData.role,ready:options.workerData.buffer,requests:[]};
      boundaries.push(this.boundary);
      workers.push(this);
      const threadId=this.threadId;
      exits.push(new Promise(resolve=>this.once('exit',code=>resolve({threadId,role:options.workerData.role,code}))));
    }
    postMessage(message,...args){
      if(message.request)this.boundary.requests.push({buffer:message.buffer,op:message.request.op});
      return super.postMessage(message,...args);
    }
  }
  function load(file){
    if(closed)throw Error('QUEUE_SESSION_CLOSED');
    if(!prepared.sources.has(file)||file==='test/run.js')throw Error('UNPREPARED_QUEUE_IMPORT '+file);
    if(cache.has(file))return cache.get(file).exports;
    const mod=new Module(root+'/'+file);mod.filename=root+'/'+file;cache.set(file,mod);
    mod.require=name=>{
      if(closed)throw Error('QUEUE_SESSION_CLOSED');
      if(name==='node:worker_threads'||name==='worker_threads')return {...native,Worker:MapWorker,
        workerData:roleData===undefined?native.workerData:roleData};
      if(name==='node:os'&&directory)return {...require(name),tmpdir:()=>directory};
      if(Module.isBuiltin(name))return require(name);
      if(!name.startsWith('.'))throw Error('UNPREPARED_QUEUE_IMPORT '+name);
      const base=path.normalize(path.join(path.dirname(file),name));
      const resolved=[base,base+'.js',base+'.cjs',base+'.json'].find(f=>prepared.sources.has(f));
      if(!resolved)throw Error('UNPREPARED_QUEUE_IMPORT '+base);
      return load(resolved);
    };
    try {const b=prepared.sources.get(file);if(sha(b)!==prepared.pins.get(file))throw Error('QUEUE_SOURCE_DRIFT');
      mod._compile(b.toString(),mod.filename);mod.loaded=true;imported.push(file);return mod.exports;
    }catch(e){cache.delete(file);throw e;}
  }
  return {load,imported,sharedBoundaries(){return boundaries.map(b=>({role:b.role,
    readyShared:b.ready instanceof SharedArrayBuffer,
    readyCompleted:b.ready?Atomics.load(new Int32Array(b.ready,0,2),0):null,
    requests:b.requests.length,
    requestBackingShared:b.requests.every(r=>r.buffer instanceof SharedArrayBuffer),
    requestBackingReused:b.requests.every(r=>r.buffer===b.requests[0].buffer),
    responseCompleted:b.requests.length?Atomics.load(new Int32Array(b.requests.at(-1).buffer,0,2),0):null
  }));},async close(){closed=true;await Promise.all(workers.map(w=>w.terminate()));
    cache.clear();prepared.sources.clear();return Promise.all(exits);}};
}

function queueRuntimeProgram() {
  return `const crypto=require('node:crypto'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const queuePins=${JSON.stringify(queuePins)},queueFiles=${JSON.stringify(queueFiles)},originalConsumerSha256=${JSON.stringify(originalConsumerSha256)},queueDeclaration=${JSON.stringify(queueDeclaration)},queueConstruction=${JSON.stringify(queueConstruction)},queueTurn=${JSON.stringify(queueTurn)};
const prepareQueue=${prepareQueue.toString()},openQueue=${openQueue.toString()};
const queueRuntimeProgram=${queueRuntimeProgram.toString()},queueWorkerProgram=${queueWorkerProgram.toString()};`;
}

function queueWorkerProgram() {
  return "'use strict';\n"+queueRuntimeProgram()+`
const {workerData}=require('node:worker_threads'),sources=new Map(),pins={};
if(!['desktop-authority','desktop-client'].includes(workerData.roleData?.role))throw Error('WORKER_ROLE');
if(workerData.records.length!==queueFiles.length)throw Error('WORKER_RECORDS');
for(const r of workerData.records){if(sources.has(r.file))throw Error('WORKER_DUPLICATE');
const b=Buffer.from(r.base64,'base64');if(sha(b)!==r.sha256)throw Error('WORKER_SOURCE_DRIFT');sources.set(r.file,b);pins[r.file]=r.sha256;}
const session=openQueue(prepareQueue({sources,pins}),{roleData:workerData.roleData});
session.load('lib/process-desktop.js');`;
}

async function consumeQueue(prepared,scenario,{directory}) {
  if(!['ordering','generation','retired','capacity','wrong-token','hold'].includes(scenario))throw Error('QUEUE_SCENARIO');
  for(const key of ['WINE_PROCESS_DESKTOP','WINE_PROCESS_DESKTOP_CLAIM','WINE_PROCESS_DESKTOP_OBSERVE','WINE_PROCESS_SENDS'])
    if(process.env[key])throw Error('AMBIENT_DESKTOP_FORBIDDEN');
  const session=openQueue(prepared,{directory});
  let authority,client,error=null,threadExits;
  // Original Workers are unref'ed. Keep this cancellation fixture alive until
  // its awaited Worker exits and socket cleanup have actually completed.
  const keeper=scenario==='hold'?setInterval(()=>{},1000):null;
  const events=[],delivered=[],turns=[];
  try {
    const consumer=session.load(prepared.selected);
    authority=consumer.open(null);
    process.env.WINE_PROCESS_DESKTOP=JSON.stringify({...authority.endpoint,
      ...(scenario==='wrong-token'?{token:'finite-wrong-token'}:{})});
    try{client=consumer.open(null);}catch(e){error=e.code;}
    finally{delete process.env.WINE_PROCESS_DESKTOP;}
    if(scenario==='wrong-token'){
      if(error!=='EAUTH')throw Error('EXPECTED_AUTH_REFUSAL');
    }else{
      if(error)throw Error('CLIENT_SETUP '+error);
      if(scenario==='hold'){
        // A cancellation fixture with the actual authority and both original
        // bridges alive. Signal handling belongs to this finite harness only.
        await new Promise(resolve=>{
          process.once('SIGTERM',resolve);
          console.error('QUEUE_LIVE_READY');
        });
        throw Error('QUEUE_LIVE_CANCELLED');
      }
      // Only the guest export boundary is authored. The original rows(),
      // publish(), route(), authority FIFO, bridge and poll() are unchanged.
      let generation=1,accept=scenario!=='ordering',live=true;
      const hwnd=client.hwndBase;
      const e={wnd_lookup_slot:n=>n===0&&live?hwnd:-1,wnd_lookup_live:h=>live&&h===hwnd,
        wnd_lookup_generation:()=>generation,wnd_lookup_class:()=>0x80,wnd_get_parent:()=>0,
        wnd_get_style_export:()=>0x10000000,wnd_z_get:()=>1,wnd_lookup_title:()=>0,
        post_message_q(h,msg,wp,lp){events.push('post:'+wp+':'+accept);
          if(accept)delivered.push({hwnd:h,msg,wParam:wp,lParam:lp});return accept?1:0;}};
      client.contexts.push({ctx:{exports:e},original:{activate_window:h=>events.push('activate:'+h)}});
      client.publish();
      const n=scenario==='capacity'?256:3;
      for(let i=1;i<=n;i++){
        if(authority.route('post',hwnd,{msg:0x400,wParam:i,lParam:100+i})!==1)throw Error('POST_FAILED');
      }
      let overflow=null;
      if(scenario==='capacity')overflow=authority.route('post',hwnd,{msg:0x400,wParam:257,lParam:357});
      if(scenario==='generation'){generation=2;client.publish();}
      if(scenario==='retired')client.retire();
      // lockstep asks on each real caller turn, avoiding wall-time notification
      // scheduling as a fixture dependency. It is an original supported mode.
      client.lockstep=true;
      consumer.turn(client,null);turns.push({pending:client.pending.length,delivered:delivered.length});
      if(scenario==='ordering'){
        accept=true;
        if(authority.route('post',hwnd,{msg:0x400,wParam:4,lParam:104})!==1)throw Error('POST_FAILED');
        consumer.turn(client,null);turns.push({pending:client.pending.length,delivered:delivered.length});
        consumer.turn(client,null);turns.push({pending:client.pending.length,delivered:delivered.length});
      }
      events.push('complete');
      return {scenario,events,delivered,turns,overflow,originalCallerExecuted:true,authorityClientExecuted:true,
        runnerSha256:prepared.runnerSha256,historicalHelperObservedSha256:null,fullRunnerImported:false,
        imported:session.imported,threadExits:await finish(),sharedBoundaries:session.sharedBoundaries()};
    }
    return {scenario,error,events,delivered,turns,originalCallerExecuted:true,authorityClientExecuted:true,
      historicalHelperObservedSha256:null,fullRunnerImported:false,imported:session.imported,threadExits:await finish(),sharedBoundaries:session.sharedBoundaries()};
  }finally{delete process.env.WINE_PROCESS_DESKTOP;
    try{console.error('QUEUE_THREADS_CLOSED '+JSON.stringify(await finish()));}
    finally{if(keeper)clearInterval(keeper);}}
  async function finish(){
    if(threadExits)return threadExits;
    await client?.close();await authority?.close();threadExits=await session.close();return threadExits;
  }
}

function queueChildProgram(expected,scenario) {
  return "'use strict';\n"+queueRuntimeProgram()+`
const consumeQueue=${consumeQueue.toString()};
let n=0;const chunks=[];console.error('QUEUE_CHILD_READY');
process.stdin.on('data',b=>{n+=b.length;if(n>2000000){console.error('TRANSFER_LIMIT');process.exit(1);}chunks.push(b);});
process.stdin.on('end',async()=>{let directory;try{const body=Buffer.concat(chunks);
if(sha(body)!==${JSON.stringify(expected)})throw Error('TRANSFER_DIGEST');
const bundle=JSON.parse(body),sources=new Map(),pins={};
if(!Array.isArray(bundle.records)||bundle.records.length!==queueFiles.length)throw Error('TRANSFER_RECORDS');
for(const r of bundle.records){if(sources.has(r.file))throw Error('TRANSFER_DUPLICATE');const b=Buffer.from(r.base64,'base64');
if(sha(b)!==r.sha256)throw Error('TRANSFER_SOURCE_DRIFT');sources.set(r.file,b);pins[r.file]=r.sha256;}
const p=prepareQueue({sources,pins});
// Unix socket names are bounded by sockaddr_un; evidence directory names need
// not fit that limit. Only this empty, task-owned socket directory uses /tmp.
directory=require('node:fs').mkdtempSync('/tmp/pinball-queue-');
console.log(JSON.stringify({pid:process.pid,socketRoot:directory,...await consumeQueue(p,${JSON.stringify(scenario)},{directory})}));
}catch(e){console.error(e.stack);process.exitCode=1;}
finally{if(directory){require('node:fs').rmSync(directory,{recursive:true,force:true});console.error('QUEUE_SOCKET_REMOVED '+JSON.stringify(directory));}}});`;
}

async function runQueueChild(prepared,options) {
  const records=queueFiles.map(file=>{
    const b=prepared.sources.get(file),pin=prepared.pins.get(file);
    if(!b||sha(b)!==pin)throw Error('ORIGINAL_QUEUE_SOURCE_DRIFT '+file);
    return {file,sha256:pin,base64:b.toString('base64')};
  });
  const body=Buffer.from(JSON.stringify({records}));
  return runNativeTransfer(body,queueChildProgram(sha(body),options.scenario||'ordering'),options);
}
Object.assign(module.exports,{queuePins,queueFiles,queueDeclaration,queueConstruction,queueTurn,
  prepareQueue,createQueueAdapter,openQueue,queueWorkerProgram,queueChildProgram,runQueueChild,runNativeTransfer});

// Original CLI DLL search order probes these exact candidates before selecting
// retained system DLLs. Absence is an authenticated input, not a disk fallback.
function prepareNegativeLookups(root, disk = require('node:fs')) {
  if (!path.isAbsolute(root) || path.normalize(root) !== root || root === '/')
    throw Error('NEGATIVE_LOOKUP_ROOT');
  const dirs = ['binaries/pinball/dlls', 'binaries/pinball',
    'binaries/Shared_DLLs', 'binaries/shared_dlls'];
  const files = ['shell32.dll', 'comctl32.dll', 'msvcrt.dll']
    .flatMap(name => dirs.map(dir => root+'/'+dir+'/'+name));
  files.push(root+'/test/binaries/dlls/shell32.dll');
  const allowed = new Set(files), observations = [];
  function absent(file) {
    try { disk.lstatSync(file); }
    catch (e) { if (e.code === 'ENOENT') return; throw e; }
    throw Error('NEGATIVE_LOOKUP_PRESENT '+file);
  }
  for (const file of files) absent(file);
  return {
    files: Object.freeze([...files]), observations,
    // Unknown paths must be handled by the positive pinned map or rejected.
    has(file) { return allowed.has(file); },
    exists(file) {
      if (!allowed.has(file)) throw Error('UNPREPARED_NEGATIVE_LOOKUP '+file);
      absent(file); observations.push({file, absent:true}); return false;
    },
    check() { for (const file of files) absent(file); },
  };
}
module.exports.prepareNegativeLookups = prepareNegativeLookups;

// Prepare the original runtime search independently of startup resolveDllGraph.
// This executes only resolver/source inspection code, before guest allocation.
// Every host operation it observes becomes a finite, revalidated input; later
// calls cannot extend the prepared set. expectedFiles is the caller's already
// authenticated media/system/DLL identity map, never a basename allowlist.
function prepareRuntimeCompanions({root, runnerBytes, vfs, exePath, guestPath,
  load, expectedFiles, searchDirectories = [], disk = require('node:fs')}) {
  if (!path.isAbsolute(root) || path.normalize(root) !== root || root === '/' ||
      !path.isAbsolute(exePath) || !Buffer.isBuffer(runnerBytes) ||
      sha(runnerBytes) !== originalConsumerSha256 || !(expectedFiles instanceof Map))
    throw Error('RUNTIME_COMPANION_INPUT');
  const expected = new Map(expectedFiles), probes = new Map(), directories = new Map();
  const observations = [], resolutions = [], names = new Set(), pending = [];
  let recording = true, directoryFault = null;
  const absolute = file => {
    if (typeof file !== 'string' || !path.isAbsolute(file) || path.normalize(file) !== file ||
        !file.startsWith(root+'/')) throw Error('RUNTIME_COMPANION_PATH');
    return file;
  };
  function identity(file) {
    const st = disk.statSync(file);
    if (!st.isFile()) throw Error('RUNTIME_COMPANION_NOT_FILE '+file);
    return {dev:String(st.dev), ino:String(st.ino), size:st.size,
      realpath:disk.realpathSync(file)};
  }
  function observe(file) {
    absolute(file);
    try { disk.lstatSync(file); }
    catch (e) { if (e.code === 'ENOENT') return {absent:true}; throw e; }
    if (!expected.has(file)) throw Error('UNPINNED_RUNTIME_COMPANION '+file);
    const before = identity(file), bytes = Buffer.from(disk.readFileSync(file));
    const after = identity(file), hash = sha(bytes);
    if (JSON.stringify(before) !== JSON.stringify(after) || hash !== expected.get(file) || bytes.length !== before.size)
      throw Error('RUNTIME_COMPANION_IDENTITY '+file);
    return {...before, sha256:hash};
  }
  function probe(file) {
    absolute(file);
    if (!recording && !probes.has(file)) throw Error('UNPREPARED_RUNTIME_COMPANION '+file);
    const value = observe(file), prior = probes.get(file);
    if (prior && JSON.stringify(value) !== JSON.stringify(prior)) throw Error('RUNTIME_COMPANION_CHANGED '+file);
    if (!prior) probes.set(file,Object.freeze(value));
    observations.push({file,...value}); return value;
  }
  function listing(dir) {
    absolute(dir);
    if (!recording && !directories.has(dir)) throw Error('UNPREPARED_RUNTIME_DIRECTORY '+dir);
    let value;
    try { value = {entries:Object.freeze([...disk.readdirSync(dir)])}; }
    catch (e) { if (e.code !== 'ENOENT') {directoryFault=e;throw e;} value={absent:true}; }
    const prior = directories.get(dir);
    if (!recording && !prior) throw Error('UNPREPARED_RUNTIME_DIRECTORY '+dir);
    if (prior && JSON.stringify(value) !== JSON.stringify(prior)) throw Error('RUNTIME_DIRECTORY_CHANGED '+dir);
    if (!prior) directories.set(dir,Object.freeze(value));
    if (value.absent) {const e=Error('Missing prepared directory');e.code='ENOENT';throw e;}
    return [...value.entries];
  }
  const finiteFs = {
    existsSync(file) { return !probe(file).absent; },
    readdirSync: listing,
    readFileSync(file) {
      const p=probe(file);if(p.absent)throw Error('ABSENT_RUNTIME_READ '+file);
      const bytes=Buffer.from(disk.readFileSync(file));
      if(sha(bytes)!==p.sha256)throw Error('RUNTIME_COMPANION_IDENTITY '+file);
      return bytes;
    },
  };
  if(!Array.isArray(searchDirectories)||searchDirectories.length>16)throw Error('RUNTIME_DIRECTORY_BOUND');
  for(const file of expected.keys())probe(file);
  for(const dir of searchDirectories)try{listing(dir);}catch(e){if(e.code!=='ENOENT')throw e;}
  const text=runnerBytes.toString();
  function select(start,end) {
    const at=text.indexOf(start), to=text.indexOf(end,at);
    if(at<0||to<0||text.indexOf(start,at+1)>=0)throw Error('RUNTIME_RESOLVER_EDGE');
    return text.slice(at,to+end.length);
  }
  const hostSource=select('const findHostFileCi =','\n};');
  const runtimeSource=select('const findRuntimeDllBytes =','\n  };');
  const findHostFileCi=vm.runInNewContext(hostSource+';findHostFileCi',{fs:finiteFs,path});
  const boot=load('lib/process-boot.js'), ne=load('lib/ne-sources.js'), errors=load('lib/ne-load-error.js');
  const resolve=vm.runInNewContext(runtimeSource+';findRuntimeDllBytes',{
    require(name) {if(name!=='../lib/installed-dll-closure')throw Error('RUNTIME_RESOLVER_IMPORT');return load('lib/installed-dll-closure.js');},
    ctx:{vfs},EXE_PROCESS_GUEST_PATH:guestPath,EXE_PATH:exePath,__dirname:root+'/test',
    findVfsDllBytes:boot.findVfsDllBytes,findHostFileCi,path,Uint8Array,readAssetBytes:finiteFs.readFileSync,
  });
  function enqueue(name) {
    if(!/^[A-Za-z0-9_$.-]{1,64}\.dll$/i.test(name))return;
    name=name.toLowerCase();if(names.has(name))return;
    if(names.size>=256)throw Error('RUNTIME_COMPANION_NAME_BOUND');
    names.add(name);pending.push(name);
  }
  function inspect(bytes) {
    // Complete NUL-terminated ASCII and UTF-16 DLL literals include native FT
    // companion names that are absent from PE imports (COMCTL32 -> COMMCTRL).
    for(const encoding of ['latin1','utf16le']) {
      for(const value of bytes.toString(encoding).split('\0'))
        if(/^[A-Za-z0-9_$.-]{1,64}\.dll$/i.test(value))enqueue(value);
    }
  }
  for(const [file,entry]of vfs.files)if(/\.(?:dll|exe)$/i.test(file)&&entry.data)inspect(Buffer.from(entry.data));
  while(pending.length) {
    const name=pending.shift(), found=resolve(name,name);
    if(directoryFault)throw directoryFault;
    resolutions.push({name,found:!!found,sha256:found?sha(found):null});
    if(!found) {
      try {ne.prepareNeSources(name,resolve);} catch(e) {
        if(!(e instanceof errors.NeLoadError && e.guestCode===2))throw e;
      }
      if(directoryFault)throw directoryFault;
      continue;
    }
    const bytes=Buffer.from(found);inspect(bytes);
    if(bytes.length>=64 && bytes.readUInt16LE(0)===0x5a4d) {
      const offset=bytes.readUInt32LE(0x3c);
      if(offset+2<=bytes.length && bytes.readUInt16LE(offset)===0x454e) {
        try { const closure=ne.prepareNeSources(name,(file,full)=>{
          enqueue(file);const result=resolve(file,full);if(directoryFault)throw directoryFault;
          if(result)inspect(Buffer.from(result));return result;
        }); for(const data of closure.sources.values())inspect(Buffer.from(data)); }
        catch(e) {if(!(e instanceof errors.NeLoadError && e.guestCode===2))throw e;}
      }
    }
  }
  recording=false;
  function check() {
    for(const file of probes.keys())probe(file);
    for(const dir of directories.keys())try{listing(dir);}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  check();
  return {files:Object.freeze([...probes.keys()]),directories:Object.freeze([...directories.keys()]),
    probes:new Map(probes),observations,resolutions,hostSource,runtimeSource,
    has:file=>probes.has(file),hasDirectory:dir=>directories.has(dir),
    exists:file=>finiteFs.existsSync(file),read:file=>finiteFs.readFileSync(file),
    readdir:dir=>finiteFs.readdirSync(dir),check};
}
module.exports.prepareRuntimeCompanions=prepareRuntimeCompanions;

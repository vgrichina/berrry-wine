'use strict';
// Production CLI wiring. Authority never leaves this process: a recording
// child returns data, while the ORIGINAL finish() object stays in this closure.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const cp=require('node:child_process'),zlib=require('node:zlib');
const {pipeline}=require('node:stream/promises');
const {isDeepStrictEqual:equal}=require('node:util');
const O=require('./perf-original-observer.cjs');
const proofStorage=require('./perf-proof-storage.cjs');
const {withCliFinalCleanup}=require('../lib/cli-failure-cleanup.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('production observation: '+m);};
const write=(file,value)=>{const fd=fs.openSync(file,'wx');try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}};
const pin=(root,file)=>({path:path.relative(root,file),sha256:sha(fs.readFileSync(file))});
function configure(args){
  const flags=args.filter(a=>/^--perf-(original|record)=/.test(a));
  if(!flags.length)return null;
  check(flags.length===1,'one observation mode');
  const recording=flags[0].startsWith('--perf-record='),configFile=path.resolve(flags[0].slice(flags[0].indexOf('=')+1));
  const c=JSON.parse(fs.readFileSync(configFile));
  const readerBlocks=require('./perf-full-state-blocks.cjs');
  const readerBackend=readerBlocks.validateBackend(c.originalReaderBackend===undefined?'auto':c.originalReaderBackend);
  check(c.observerCost===undefined||typeof c.observerCost==='boolean','boolean observer cost diagnostics');
  check(c.compactProofs===undefined||typeof c.compactProofs==='boolean','boolean compact proof storage');
  check(c.recordScanThreads===undefined||(Number.isSafeInteger(c.recordScanThreads)&&c.recordScanThreads>=0&&c.recordScanThreads<=4),
    'record scanner count must be an integer in 0..4');
  const continuation=c.captureSegment?require('./perf-capture-continuation.cjs'):null;
  if(continuation)check(c.presentation==='directdraw'&&c.quitBatch===undefined&&c.captureSegment.phase===(recording?'record':'original'),
    'explicit DirectDraw segment phase without post-window guest work required');
  // Display measurement capture can exceed 15 minutes. Its native samples
  // have separate limits; the legacy GDI path uses this limit for replay too.
  const maxCaptureTimeout=['directdraw','d3dim','opengl'].includes(c.presentation)?2400000:900000;
  const maxTimeout=continuation?9600000:maxCaptureTimeout;
  check(c.presentation===undefined||['gdi','directdraw','d3dim','opengl'].includes(c.presentation),'presentation adapter');
  check(path.isAbsolute(c.directory)&&Number.isSafeInteger(c.startBatch)&&c.startBatch>0&&
    Number.isSafeInteger(c.endBatch)&&c.endBatch>c.startBatch,'absolute NEW directory and batch window');
  check(Number.isSafeInteger(c.timeoutMs)&&c.timeoutMs>0&&c.timeoutMs<=maxTimeout,'finite capture timeout');
  if(c.quitBatch!==undefined)check(Number.isSafeInteger(c.quitBatch)&&c.quitBatch>c.endBatch&&
    args.some(a=>/^--max-batches=\d+$/.test(a)&&+a.split('=')[1]>c.quitBatch),'explicit CLI quit after window and before outer bound required');
  check(c.recordTimeoutMs===undefined||(Number.isSafeInteger(c.recordTimeoutMs)&&c.recordTimeoutMs>0&&c.recordTimeoutMs<=maxCaptureTimeout),'finite recording timeout <= '+maxCaptureTimeout);
  check(c.outputBudget===undefined||(Number.isSafeInteger(c.outputBudget)&&c.outputBudget>=8*1024*1024&&c.outputBudget<=128*1024*1024),'bounded compressed capture budget 8..128 MiB');
  check(typeof c.app==='string'&&/^[a-z0-9_-]+$/.test(c.app)&&/^[a-f0-9]{40}$/.test(c.commit)&&
    typeof c.reviewedBy==='string'&&c.reviewedBy.trim(),'app/commit/reviewer identity');
  // Keep the first maintained implementation deliberately narrow. Other
  // modes need their own faithful boundary/child-process integration.
  check(!args.some(a=>/^--(?:replay-|snapshot-(?!load=)|threads(?:=|$)|control|frozen|real-|gdi-display-audit|video|gpu-stream-dump|cpu-(?!blocks-per-second=)|profile|spawn-processes|vlan|tee=)/.test(a)),
    'cooperative hermetic run without other capture/control modes required');
  const clock=require('./perf-service-clock.cjs').declaration(args,c.clock);
  check(args.includes('--no-build')&&args.some(a=>a.startsWith('--wasm='))&&
    args.includes('--live-present'),'pinned module, deterministic clock and live renderer required');
  check(args.some(a=>/^--max-batches=\d+$/.test(a)&&+a.split('=')[1]>c.endBatch)&&
    args.some(a=>/^--max-seconds=\d+$/.test(a)&&+a.split('=')[1]>0&&+a.split('=')[1]<=maxTimeout/1000),'finite guest bounds required');
  const invocationArgs=[...args];
  const executionArgs=args.filter(a=>!/^--perf-(original|record)=/.test(a));
  const loadArgs=executionArgs.filter(a=>a.startsWith('--snapshot-load='));
  check(loadArgs.length<=1&&!!loadArgs.length===!!c.snapshotLoad,'one recipe-pinned snapshot load required');
  const load=loadArgs.length?require('./perf-earned-snapshot.cjs').open({recipePin:c.snapshotLoad,
    source:fs.readFileSync(executionArgs.find(a=>a.startsWith('--wasm=')).slice(7)),args:executionArgs,startBatch:c.startBatch}):null;
  if(load)check(path.resolve(loadArgs[0].slice(16))===JSON.parse(fs.readFileSync(c.snapshotLoad.path)).snapshot.path,'load path differs from recipe');
  if(load)check(clock.mode===load.clock.mode&&
    (clock.mode!=='service'||clock.blocksPerSecond===load.clock.blocksPerSecond),'loaded clock declaration mismatch');
  const root=path.resolve(c.directory),dir=path.join(root,recording?'record':'original');
  check(path.basename(root)===c.app,'app must match suite directory');
  if(!recording){fs.mkdirSync(root);write(path.join(root,'invocation.json'),{node:process.execPath,nodeVersion:process.version,args:[...args],configFile,configSha256:sha(fs.readFileSync(configFile)),config:c});}
  else {
    const original=JSON.parse(fs.readFileSync(path.join(root,'invocation.json'))).config;
    if(continuation){
      const common=v=>{const {captureSegment,snapshotLoad,...rest}=v;return rest;};
      check(equal(common(original),common(c))&&original.captureSegment?.phase==='original'&&c.captureSegment.reference,
        'independent segment configuration/reference required');
    }else check(equal(original,c),'record configuration drift');
  }
  fs.mkdirSync(dir);
  args.push('--snapshot-save='+c.startBatch+':'+path.join(dir,'start.wasnap')+','+c.endBatch+':'+path.join(dir,'end.wasnap'));
  if(continuation)args.push('--snapshot-save-exit');
  let bridge,recorder,observation,source,wasm,input,actualMemory,actualInputSpec,lastTopBatch=null,quitReceipt=null,readerBinding;
  function attach({sourceBytes,memory,ctx,base,renderer,registry,exe,executableBytes,inputSpec}){
    check(memory.buffer.byteLength===536870912,'strict full512 memory required');
    check(!readerBinding&&!closing,'runtime already attached or retired');
    // Explicit Node modes (including whole-shadow) are selected only here,
    // against this actual memory. Serialized metadata cannot create a reader.
    readerBinding=readerBlocks.bindNode(memory,readerBackend);
    write(path.join(dir,'reader-selection.json'),readerBinding.metadata);
    source=Buffer.from(sourceBytes);wasm=require('../lib/snapshot/wasm-state.js').prepareModuleBytes(source);actualMemory=memory;actualInputSpec=inputSpec;
    if(continuation){
      continuation.admit({segment:c.captureSegment,startBatch:c.startBatch,endBatch:c.endBatch,inputSpec,
        sourceSha256:sha(source),wasmSha256:sha(wasm)});
      if(c.captureSegment.previous){
        const previous=JSON.parse(fs.readFileSync(continuation.verified(c.captureSegment.previous)));
        check(load&&equal(JSON.parse(fs.readFileSync(c.snapshotLoad.path)).snapshot,previous.snapshots[1]),'load exact preceding end snapshot');
      }
    }
    if(c.quitBatch!==undefined){const entries=(inputSpec||'').split(',');
      check(entries.at(-1)===c.quitBatch+':stop'&&entries.filter(e=>e.split(':')[1]==='stop').length===1,
        'one final explicit scheduled CLI stop matching quitBatch required');}
    input=path.join(continuation?dir:root,'input.json');
    const fileArg=executionArgs.find(a=>a.startsWith('--input-file='));
    check(executableBytes && Buffer.from(executableBytes).equals(fs.readFileSync(exe)), 'loaded executable differs from source');
    load?.admitExecutable(exe,executableBytes);
    if(fileArg)check(fs.readFileSync(fileArg.slice(13),'utf8')===inputSpec,'loaded input differs from source');
    const inputIdentity={executionArgs,effectiveInput:inputSpec||null,executable:{path:path.resolve(exe),sha256:sha(executableBytes)},
      originalReader:readerBinding.metadata,
      input:fileArg?{path:path.resolve(fileArg.slice(13)),sha256:sha(fs.readFileSync(fileArg.slice(13)))}:
        {value:executionArgs.find(a=>a.startsWith('--input='))?.slice(8)||null},
      regionMap:process.env.WINE_REGION_MAP||null,...(load?{earnedSnapshotLoad:c.snapshotLoad}:{})};
    if(recording&&!continuation)check(equal(JSON.parse(fs.readFileSync(input)),inputIdentity),'record runtime/input drift');
    else if(recording)write(input,inputIdentity);
    else {write(input,inputIdentity);fs.writeFileSync(path.join(root,'base.wasm'),source,{flag:'wx'});fs.writeFileSync(path.join(root,'module.wasm'),wasm,{flag:'wx'});}
    if(recording)check(source.equals(fs.readFileSync(path.join(root,'base.wasm'))),'record module drift');
    const repo=path.resolve(__dirname,'..'),sources=new Set([__filename,path.join(repo,'host.js'),path.join(repo,'test/run.js'),path.resolve(exe),configFile]);
    // Pin the production host implementation, including modules loaded lazily
    // after interpreter instantiation. No source tree is copied into evidence.
    for(const f of cp.execFileSync('git',['ls-tree','-r','--name-only',c.commit,'--','lib','tools/wasm-replay'],{cwd:repo}).toString().trim().split('\n'))
      if(/\.(js|cjs)$/.test(f))sources.add(path.join(repo,f));
    for(const helper of readerBinding.metadata.helperSources||[])sources.add(helper.path);
    for(const f of Object.keys(require.cache))if(f.startsWith(repo+path.sep))sources.add(f);
    if(load){
      sources.add(c.snapshotLoad.path);const r=JSON.parse(fs.readFileSync(c.snapshotLoad.path));sources.add(r.runtime.path);
      const runtime=JSON.parse(fs.readFileSync(r.runtime.path));
      for(const p of runtime.files)sources.add(p.path);
      if(runtime.regionMap)sources.add(runtime.regionMap.path);
    }
    if(fileArg)sources.add(path.resolve(fileArg.slice(13)));
    if(!recording){
      const files=[...sources].map(f=>path.relative(repo,f)).filter(f=>!f.startsWith('../')&&!f.startsWith('scratch/')&&!f.startsWith('node_modules/')&&!f.startsWith('test/binaries/'));
      // Diff the bytes actually read by this runtime. A scoped immutable
      // loader may serve published Git blobs while unrelated WIP is present.
      const git=(args,input)=>cp.execFileSync('git',args,{cwd:repo,input,maxBuffer:16*1024*1024});
      const patches=[],empty=git(['hash-object','-w','--stdin'],Buffer.alloc(0)).toString().trim();
      for(const f of files){
        const old=cp.spawnSync('git',['rev-parse','--verify',c.commit+':'+f],{cwd:repo,encoding:'utf8'});
        const before=old.status===0?old.stdout.trim():empty;
        const after=git(['hash-object','-w','--stdin'],fs.readFileSync(path.join(repo,f))).toString().trim();
        if(before===after)continue;
        let diff=git(['diff','--binary',before,after]).toString();
        diff=diff.replace(/^diff --git .*$/m,'diff --git a/'+f+' b/'+f+(old.status===0?'':'\nnew file mode 100644'))
          .replace(/^--- .*$/m,old.status===0?'--- a/'+f:'--- /dev/null').replace(/^\+\+\+ .*$/m,'+++ b/'+f);
        patches.push(Buffer.from(diff));
      }
      const patch=Buffer.concat(patches);
      if(patch.length)fs.writeFileSync(path.join(root,'source.patch'),patch,{flag:'wx'});
      write(path.join(root,'source-state.json'),{commit:c.commit,patch:patch.length?pin(root,path.join(root,'source.patch')):null,
        files:[...sources].sort().map(f=>({path:f,sha256:sha(fs.readFileSync(f))})),node:process.execPath,nodeVersion:process.version,
        originalReader:readerBinding.metadata});
    }
    bridge=O.create({sourceBytes:source,memory,input,sourceFiles:[...sources].sort(),registry,
      startBatch:c.startBatch,endBatch:c.endBatch,serializedWriters:true,blockCrossings:c.memoryReader?.kind==='full-memory-sha256-block-crossings-v1',windowPolicy:c.windowPolicy,captureSegment:!!continuation,
      costFile:c.observerCost?path.join(dir,'observer-cost.jsonl'):null,
      display:{kind:c.presentation,renderer,ctx,...base}});
    if(recording){
      // These existing scanners compare every byte of the actual shared
      // memory. Cloning an unshared ArrayBuffer would observe stale state.
      check(!c.recordScanThreads||memory.buffer instanceof SharedArrayBuffer,'record scanners require actual shared memory');
      recorder=require('./wasm-replay/record.js').create({file:path.join(dir,'window.warp.gz'),wasmBytes:wasm,memory,
        maxPages:8192,from:c.startBatch,to:c.endBatch,sync:'all',scanThreads:c.recordScanThreads??0,compression:'gzip',
        outputBudget:c.outputBudget||(continuation?128:8)*1024*1024,segmentBytes:1024*1024,guest:null},
        failed=>{recorder=failed;});
    }
    return api;
  }
  function instantiate(module,imports){
    check(bridge,'attach actual runtime first');
    // The sealed window no longer observes execution. A game's normal exit
    // path can create another cooperative instance after release, and the
    // recording has already finished too. Keep that execution outside both.
    if(bridge.state==='released')return new WebAssembly.Instance(module,imports);
    return bridge.instantiate(imports,recorder?{instantiate:(m,h)=>recorder.instantiate(m,h)}:{});
  }
  function top(batch){
    lastTopBatch=batch;
    if(load)check(load.proved,'restore must be proved before the first loop top/STEP');
    if(batch<c.startBatch||batch>c.endBatch)return;
    const endpoint=batch===c.startBatch||batch===c.endBatch;
    let packet={batch};
    if(endpoint){
      const snapshot=path.join(dir,batch===c.startBatch?'start.wasnap':'end.wasnap');
      const saved=require('./perf-crossbuild-qualify.cjs').snapshot(snapshot,source,true);
      check(clock.mode===(saved.hostClock.mode||'batch')&&
        (clock.mode!=='service'||clock.blocksPerSecond===saved.hostClock.blocksPerSecond),'actual clock declaration mismatch');
      const index=require('./perf-crossbuild-qualify.cjs').getterGlobal(wasm,'get_present_frame_ends');
      const gl=require('./wasm-replay/wasm-sigs.js').parse(source).globals.filter(g=>g.mutable),offset=gl.findIndex(g=>g.index===index);
      check(offset>=0,'actual presentation global');
      const ms=saved.hostClock.publishedMilliseconds,rows={};
      saved.meta.instances.forEach((v,i)=>{rows[i?(['directdraw','d3dim','opengl'].includes(c.presentation)?'I'+i+':':'')+'T'+v.tid:'main']={frameEnds:saved.globals[i][offset]>>>0};});
      packet={batch,snapshot,boundary:{batch,guestMilliseconds:ms,presentation:{guestMs:ms,logical:null,rows}}};
    }
    // Same exact loop-top order in the original and separate recording.
    // No guest getter calls are introduced at the recording boundaries.
    try {bridge.boundary(packet);recorder?.mark(1,batch);
    if(batch===c.startBatch)write(path.join(dir,'reader-authority.json'),readerBinding.authenticate());
    if(batch===c.endBatch){
      check(equal(readerBinding.authenticate(),JSON.parse(fs.readFileSync(path.join(dir,'reader-authority.json')))),'actual reader authority drift');
      observation=bridge.finish();O.writeEvidence(path.join(dir,'evidence'),observation,{compact:c.compactProofs===true});
      if(recorder){recorder.finish();check(!recorder.report().error,recorder.report().error);}
      bridge.release();
      readerBinding.close();
    }
    } catch(error) {readerBinding?.close();throw error;}
  }
  function acknowledgeQuit({kind,batch,inputSpec}){
    check(c.quitBatch!==undefined&&kind==='scheduled-stop'&&batch===c.quitBatch&&batch===lastTopBatch&&
      inputSpec===actualInputSpec&&!quitReceipt&&observation&&bridge.state==='released',
      'explicit CLI Quit acknowledgment must follow the completed window and match actual input');
    quitReceipt={schemaVersion:1,kind:'acknowledged-scheduled-cli-quit',batch,
      inputSpecSha256:sha(inputSpec),acknowledged:true};
  }
  let closing;
  function close(){
    if(closing)return closing;
    closing=withCliFinalCleanup(async()=>{},[
      async()=>{
        if(readerBinding){
          const report=await readerBinding.close();
          write(path.join(dir,'reader-lifecycle.json'),report);
          check(!report.error&&report.threads.length===(readerBinding.metadata.actualThreads||0)&&
            report.threads.every(r=>r.joined&&r.code===0&&!r.terminated&&!r.error),'actual successful reader exit joins required');
        }
      },
      async()=>{if(recorder)await closeRecording(recorder,dir,c.recordScanThreads??0);},
    ]);
    return closing;
  }
  async function complete({normalExit,exitCode,inputsReleased,terminationSignal}){
    await close();
    check(observation&&bridge.state==='released','complete original window required');
    if(continuation){
      check(lastTopBatch===c.endBatch&&!normalExit&&exitCode===null&&!terminationSignal,'stop at exact sealed snapshot boundary required');
      // Held buttons/queues are deliberately preserved IN the end WASNAP.
      // No post-window input release or guest batch belongs to this interval.
      write(path.join(dir,'closure.json'),{kind:'sealed-snapshot-stop',normalExit,exitCode,inputsReleased,
        heldInputInSnapshot:true,lastTopBatch,observationFinished:true,wholeWindowQualified:false});
      continuation.seal({segment:c.captureSegment,observation,observationFile:path.join(dir,'evidence/original.json'),
        loadProof:path.join(dir,'load-proof.json'),output:path.join(dir,'segment.json')});
      return;
    }
    check((normalExit&&exitCode===0||quitReceipt&&lastTopBatch===c.quitBatch&&terminationSignal===null&&exitCode===null)&&inputsReleased,
      'normal guest exit or acknowledged CLI Quit, no signal and released input required');
    write(path.join(dir,'closure.json'),{normalExit,exitCode,inputsReleased,observationFinished:true,
      ...(quitReceipt?{cliQuit:quitReceipt,terminationSignal}: {})});
    if(recording)return;
    O.authenticate(observation);
    const childArgs=executionArgs.concat('--perf-record='+configFile);
    await runRecording(path.join(repoRoot(),'test/run.js'),childArgs,path.join(root,'record-child'),c.recordTimeoutMs??c.timeoutMs);
    const recorded=proofStorage.read(path.join(root,'record/evidence/original.json'+(c.compactProofs?'.gz':'')));
    if(load)check(equal(JSON.parse(fs.readFileSync(path.join(root,'original/load-proof.json'))),
      JSON.parse(fs.readFileSync(path.join(root,'record/load-proof.json')))),'separate recording load proof differs');
    for(const key of ['endpoints','crossings','inputCoverage'])check(equal(observation[key],recorded[key]),'separate recording '+key+' differs');
    const request=makeRequest({root,c,observation,command:[process.execPath,process.argv[1],...invocationArgs],source,wasm,originalReader:readerBinding.metadata});
    if(['directdraw','d3dim','opengl'].includes(c.presentation)){
      write(path.join(root,'measurement-plan.json'),require('./perf-compressed-measurement.cjs').prepare(request,observation,c.memoryReader||null));
      return; // BOTH native engines qualify every measured sample on a quiet box.
    }
    const qualifications=[];
    for(const engine of ['d8','sm']){
      const scriptDirectory=path.join(root,engine);fs.mkdirSync(scriptDirectory);
      const q=await require('./perf-compressed-projection.cjs').qualifyNative({request,engine,executable:c.engines?.[engine],scriptDirectory,
        timeoutMs:c.timeoutMs,memoryReader:c.memoryReader,originalObservation:observation});
      const file=path.join(root,engine+'-qualification.json.gz'),receipt=proofStorage.write(file,q);
      write(file+'.recovery.json',{schemaVersion:1,kind:'exact-proof-gzip',source:pin(root,file),...receipt});
      qualifications.push(q);
    }
    const projection=require('./perf-suite.js').projectCompressedQualification({request,qualifications,originalObservation:observation});
    write(path.join(root,'projection.json'),projection);
  }
  function restored({snap,batch}){
    check(load,'unexpected production restore');
    write(path.join(dir,'load-proof.json'),load.prove({snap,batch,memory:actualMemory}));
  }
  const api={attach,instantiate,top,acknowledgeQuit,complete,close,restored,executionArgs,get inputSpec(){return actualInputSpec;},get recording(){return recording;}};return api;
}
const repoRoot=()=>path.resolve(__dirname,'..');
async function closeRecording(recorder,directory,expectedThreads){
  await withCliFinalCleanup(()=>recorder.close(),[async()=>{
    const report=recorder.report();
    write(path.join(directory,'recorder.json'),report);
    check(!report.error,report.error);
    check(report.finished&&(expectedThreads===undefined||report.scannerRows.length===expectedThreads)&&
      report.scannerRows.every(r=>r.joined&&r.code===0&&!r.terminated&&!r.error),'actual successful recorder exit joins required');
  }]);
}
async function runRecording(runner,args,prefix,timeoutMs){
  // An independent recording boots a NEW desktop. The original authority
  // has retired normally; never contact its closed endpoint from the child.
  const env={...process.env,WINE_RUN_EXTRA_ARGS:''};
  for(const name of ['WINE_PROCESS_DESKTOP','WINE_PROCESS_DESKTOP_CLAIM','WINE_PROCESS_DESKTOP_OBSERVE'])delete env[name];
  const nodeArgs=[...process.execArgv,runner,...args];
  const child=cp.spawn(process.execPath,nodeArgs,{stdio:['ignore','pipe','pipe'],env});
  const closed=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));});
  let bytes=0,overflow=false,failure=null,killTimer,killEscalated=false;
  const stop=reason=>{
    if(overflow)return;
    overflow=true;failure=reason;child.kill('SIGTERM');
    // The work deadline is unchanged. Bound cleanup even when the child is
    // busy in synchronous JS/Wasm and cannot dispatch its TERM handler.
    killTimer=setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null){killEscalated=true;child.kill('SIGKILL');}},5000);
  };
  const timer=setTimeout(()=>stop('deadline'),timeoutMs);
  const drains=['stdout','stderr'].map(async name=>{
    child[name].on('data',b=>{bytes+=b.length;if(bytes>2*1024*1024)stop('log-limit');});
    const file=prefix+'.'+name+'.gz',out=fs.createWriteStream(file,{flags:'wx'});
    await pipeline(child[name],zlib.createGzip(),out);
    const fd=fs.openSync(file,'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    return {name,eof:child[name].readableEnded,finish:out.writableFinished,fsync:true};
  });
  const joined=Promise.allSettled(drains);
  let closure,streams;
  try{closure=await closed;streams=await joined;}finally{clearTimeout(timer);clearTimeout(killTimer);}
  write(prefix+'.closure.json',{pid:child.pid,args,nodeArgs,...closure,streams,bytes,overflow,failure,killEscalated});
  check(!overflow&&closure.code===0&&!closure.signal&&streams.every(r=>r.status==='fulfilled'&&r.value.eof&&r.value.finish),'record child/BOTH EOF gzip finish/fsync');
}
function makeRequest({root,c,observation,command,wasm,originalReader}){
  // Initial memory/global state and one indivisible PATCH may exceed the
  // recorder's segment target. Use the maintained reader's bounded default.
  const maxSegmentBytes=require('./wasm-replay/gzip-reader.cjs').DEFAULT_MAX_SEGMENT_BYTES;
  const replay=path.join(root,'record/window.warp.gz'),parsed=require('./perf-compressed-endpoint-consumer.cjs').audit(replay,wasm,maxSegmentBytes);
  const work={startBatch:c.startBatch,endBatch:c.endBatch,replayCalls:parsed.runCalls,
    guestMilliseconds:observation.producer.boundaries[1].guestMilliseconds-observation.producer.boundaries[0].guestMilliseconds,
    presentedFrames:c.presentation==='opengl'?observation.producer.opengl.report.presentations:c.presentation==='d3dim'?observation.producer.d3dim.report.presentations:c.presentation==='directdraw'?observation.producer.directDraw.report.presentations:observation.producer.gdi.report.gdiDisplayChanges,guestClock:'virtual',presentSource:'presentation-events'};
  const replayTransport={compression:'gzip',manifest:pin(root,replay+'.transport.json'),maxSegmentBytes,cpuScope:['directdraw','d3dim','opengl'].includes(c.presentation)?'engine-process':'transport-host-and-native-shell'};
  const recipe={schemaVersion:1,kind:'game-measurement',app:c.app,commit:c.commit,sourcePatch:null,...(c.windowPolicy?{windowPolicy:c.windowPolicy}:{}),
    batch:{requested:c.startBatch,slide:0,actual:c.startBatch},input:pin(root,path.join(root,'input.json')),
    snapshot:pin(root,path.join(root,'original/start.wasnap')),wasm:pin(root,path.join(root,'module.wasm')),replay:pin(root,replay),replayTransport,work};
  recipe.sourcePatch=fs.existsSync(path.join(root,'source.patch'))?pin(root,path.join(root,'source.patch')):null;
  const names={sourceBase:'base.wasm',endSnapshot:'original/end.wasnap',sourceManifest:'original/evidence/source.json',
    hostSchema:'original/evidence/host-schema.json',originalObservation:'original/evidence/original.json'+(c.compactProofs?'.gz':''),boundaryLog:'original/evidence/boundaries.log'};
  // These are the frozen consumer's capture vocabulary. The explicit fixture
  // label remains in the invocation, reviewer, app and projection sidecar;
  // this never grants game corpus credit or performance admission.
  const evidence={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,
    captureCommand:JSON.stringify(command),reviewedBy:c.reviewedBy,app:c.app,commit:c.commit,sourcePatchSha256:recipe.sourcePatch?.sha256??null,work,
    authoredFixture:c.authoredFixture===true,logs:Object.values(names).map(n=>pin(root,path.join(root,n))),replayTransport,
    replayWindow:Object.fromEntries(['counts','hash','firstMark','lastMark','runCalls'].map(k=>[k,parsed[k]]))};
  if(c.snapshotLoad){
    evidence.earnedSnapshotLoad=c.snapshotLoad;
    evidence.logs.push(...['original','record'].map(mode=>pin(root,path.join(root,mode,'load-proof.json'))));
  }
  evidence.logs.push(...['original','record'].map(mode=>pin(root,path.join(root,mode,'closure.json'))));
  evidence.originalReader=originalReader;
  check(['original','record'].every(mode=>equal(originalReader,JSON.parse(fs.readFileSync(path.join(root,mode,'reader-authority.json'))))),
    'independent reader authority differs');
  evidence.logs.push(...['original','record'].map(mode=>pin(root,path.join(root,mode,'reader-authority.json'))));
  for(const k of ['input','snapshot','wasm','replay'])evidence[k+'Sha256']=recipe[k].sha256;
  write(path.join(root,'capture.json'),evidence);recipe.evidence=pin(root,path.join(root,'capture.json'));write(path.join(root,'recipe.json'),recipe);
  const request={schemaVersion:1,kind:c.presentation==='opengl'?'compressed-opengl-endpoint-request':c.presentation==='d3dim'?'compressed-d3dim-endpoint-request':c.presentation==='directdraw'?'compressed-directdraw-endpoint-request':'compressed-gdi-endpoint-request',recipeDirectory:root,
    ...Object.fromEntries(Object.entries(names).map(([k,n])=>[k,pin(root,path.join(root,n))]))};
  write(path.join(root,'request.json'),request);return request;
}
module.exports={configure};

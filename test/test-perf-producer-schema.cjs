'use strict';
// Authored producer receipts only; no retained-run dependencies or game timing.
const a=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),c=require('node:crypto');
const {projectCapture}=require('../tools/perf-suite.js');
const dir=fs.mkdtempSync(p.join('/tmp','wine-producer-schema-'));
const hash=b=>c.createHash('sha256').update(b).digest('hex');
const save=(name,value)=>{const bytes=Buffer.from(JSON.stringify(value));fs.mkdirSync(p.dirname(p.join(dir,name)),{recursive:true});fs.writeFileSync(p.join(dir,name),bytes);return {path:name,sha256:hash(bytes)};};
const copy=x=>JSON.parse(JSON.stringify(x));
try {
  const segments=Array.from({length:7},(_,i)=>save('window.warp'+(i?'.s'+i:''),{segment:i}));
  const work={startBatch:1,endBatch:3,replayCalls:4,guestMilliseconds:10000,presentedFrames:300,guestClock:'virtual',presentSource:'presentation-events'};
  const expected={firstMark:1,lastMark:3,runCalls:4,hash:[12,34],counts:{xcalls:8,icalls:7,mem:6,memBytes:5,insts:5}};
  const correctness={...expected,ok:true,hashMode:'full',hash:{recorded:expected.hash,replayed:expected.hash,ok:true},marks:3,settings:[],looseMismatches:{},flushed:false};
  const audit={...expected,complete:true,error:null,openStack:[],tail:[{tag:10}],exports:{run:4},snapshot:{instances:5},marks:3,
    segments:segments.map(s=>({...s,bytes:fs.statSync(p.join(dir,s.path)).size}))};
  const instances=Array.from({length:5},(_,i)=>({instance:i,kind:i?'coop':'main',tid:i,frameEnds:0}));
  const boundaries={boundaries:[{batch:1,guestMilliseconds:500},{batch:3,guestMilliseconds:10500}],actualGuestMilliseconds:10000,presentedFrames:300,
    allFiveSnapshotInstances:{start:instances,end:instances.map((s,i)=>({...s,frameEnds:i?0:300}))}};
  const e={expectedFullMemoryHash:expected.hash,expectedCounts:expected.counts,segments,logs:[]};
  const setLogs=(au=audit,co=correctness,bo=boundaries)=>{e.logs=[save('logs/audit.json',au),save('logs/correctness.json',co),save('logs/boundaries.json',bo)];};
  const loaded={directory:dir,recipe:{app:'test',replay:segments[0],work},artifacts:{evidence:p.join(dir,'capture.json')}};
  const run=(evidence=e)=>{save('capture.json',evidence);return projectCapture(loaded);};
  setLogs();a.deepEqual(run().expected,expected);a.equal(run().segments.length,6);a.equal(run().presentationDenominator.presentations,300);
  // Distinct recipe/producer relative spellings and optional producer sizes
  // must identify the same actual files, including every continuation.
  const nested=segments.map(s=>{
    const bytes=fs.readFileSync(p.join(dir,s.path));
    fs.mkdirSync(p.join(dir,'capture'),{recursive:true});
    fs.writeFileSync(p.join(dir,'capture',s.path),bytes);
    return {...s,size:bytes.length};
  });
  const oldEvidence=loaded.artifacts.evidence,oldReplay=loaded.recipe.replay;
  loaded.artifacts.evidence=p.join(dir,'capture','capture.json');
  loaded.recipe.replay={path:'capture/window.warp',sha256:nested[0].sha256};
  const nestedRun=(value={...e,segments:nested})=>{save('capture/capture.json',value);return projectCapture(loaded);};
  a.deepEqual(nestedRun().expected,expected);
  a.deepEqual(nestedRun().segments,segments.slice(1).map(s=>({...s,path:'capture/'+s.path})));
  const different=copy(nested);different[0].path='other.warp';
  fs.copyFileSync(p.join(dir,'capture','window.warp'),p.join(dir,'capture','other.warp'));
  a.throws(()=>nestedRun({...e,segments:different}),/first segment mismatch/,'identical bytes at a different target are rejected');
  for(const mutate of [x=>x[0].sha256='0'.repeat(64),x=>x[0].size++,x=>x[0].size=-1,x=>x[1].size++,x=>x[0].extra=true,x=>x[0].path='../window.warp']) {
    const x=copy(nested);mutate(x);a.throws(()=>nestedRun({...e,segments:x}));
  }
  fs.symlinkSync(p.join(dir,'window.warp'),p.join(dir,'capture','escape.warp'));
  const escaped=copy(nested);escaped[0].path='escape.warp';
  a.throws(()=>nestedRun({...e,segments:escaped}),/escapes/);
  for(const mutate of [x=>x.replayWindow=expected,x=>x.replaySegments=[]]) {
    const x={...copy(e),segments:copy(nested)};mutate(x);a.throws(()=>nestedRun(x),/conflicting producer schemas/);
  }
  // Actual bytes, not just mutually agreeing declarations, remain authoritative.
  fs.appendFileSync(p.join(dir,'capture','window.warp'),'changed');
  a.throws(()=>nestedRun(),/SHA-256 mismatch/);
  loaded.artifacts.evidence=oldEvidence;loaded.recipe.replay=oldReplay;
  const canonical={replayWindow:expected,replaySegments:segments.slice(1),logs:[]};
  const redundant={...copy(canonical),expectedFullMemoryHash:copy(expected.hash),expectedCounts:copy(expected.counts)};
  a.deepEqual(run(redundant),run(canonical),'identical redundant assertions preserve canonical projection');
  const recipe=loaded.recipe;recipe.kind='game-measurement';recipe.commit='a'.repeat(40);recipe.sourcePatch=null;
  loaded.recipeSha256=hash('authored recipe');
  for(const key of ['input','snapshot','wasm'])recipe[key]={sha256:hash(key)};
  const record={schemaVersion:1,kind:'game-measurement',synthetic:false,app:recipe.app,commit:recipe.commit,recipeSha256:loaded.recipeSha256,
    ...Object.fromEntries(['input','snapshot','wasm','replay'].map(k=>[k+'Sha256',recipe[k].sha256])),sourcePatchSha256:null,
    engine:{name:'d8',version:'authored',tier:'authored',architecture:'authored',host:'authored',executableSha256:hash('engine')},runnerSha256:hash('runner'),
    status:'complete',exitCode:0,signal:null,replayVerified:true,snapshotRestored:true,work,
    engineTermination:{status:'verified',exitCode:0,signal:null,source:'wait4-child-receipt'},
    cpu:{source:'process-user-system',scope:'whole-process',allThreads:true,descendants:'none',counterApi:'wait4(child).ru_utime+ru_stime',target:'engine-process',userMicroseconds:1,systemMicroseconds:0},
    presentationDenominator:run(redundant).presentationDenominator};
  require('../tools/perf-suite.js').validateRecord(record,loaded,'d8');
  a.throws(()=>require('../tools/perf-suite.js').validateRecord({...record,presentationDenominator:{...record.presentationDenominator,source:'wrong'}},loaded,'d8'),/presentation provenance/);
  for(const mutate of [x=>x.expectedFullMemoryHash[0]++,x=>x.expectedCounts.icalls++,x=>delete x.expectedFullMemoryHash,x=>delete x.expectedCounts,x=>delete x.replayWindow,x=>delete x.replaySegments,x=>x.segments=segments]){const x=copy(redundant);mutate(x);a.throws(()=>run(x));}
  for(const mutate of [x=>delete x.expectedCounts,x=>delete x.expectedFullMemoryHash,x=>x.replayWindow=expected,x=>x.replaySegments=[],x=>x.segments=x.segments.slice(1),x=>x.segments=x.segments.slice(0,6),x=>x.logs=[],x=>x.logs.push(x.logs[0]),x=>x.segments[1].sha256='0'.repeat(64)]){const x=copy(e);mutate(x);a.throws(()=>run(x));}
  for(const mutate of [x=>x.complete=false,x=>x.hash[0]++,x=>x.counts.insts++,x=>x.exports.run++,x=>x.tail[0].tag=9,x=>x.segments[6].bytes++,x=>x.segments[6].sha256='0'.repeat(64),x=>x.marks++]){const x=copy(audit);mutate(x);setLogs(x);a.throws(()=>run());}
  for(const mutate of [x=>delete x.looseMismatches,x=>x.hashMode='guest',x=>x.hash.replayed[0]++,x=>x.runCalls++,x=>x.settings.push({}),x=>x.flushed=true,x=>x.counts.icalls++]){const x=copy(correctness);mutate(x);setLogs(audit,x);a.throws(()=>run());}
  for(const mutate of [x=>x.boundaries[1].guestMilliseconds++,x=>x.presentedFrames++,x=>x.allFiveSnapshotInstances.end.pop(),x=>x.allFiveSnapshotInstances.end[4].frameEnds++,x=>x.allFiveSnapshotInstances.end[0].tid++]){const x=copy(boundaries);mutate(x);setLogs(audit,correctness,x);a.throws(()=>run());}
  setLogs();const original=fs.readFileSync(p.join(dir,segments[6].path));fs.appendFileSync(p.join(dir,segments[6].path),'changed');a.throws(()=>run());fs.writeFileSync(p.join(dir,segments[6].path),original);
  // A real hash-chained authored GDI publication, with 99 uploads explicitly
  // unrelated to its single completed display change.
  const gdi=require('../lib/gdi-display-audit.js'),from={...gdi.INITIAL};
  const ev={source:gdi.SOURCE,publication:1,rendererSequence:1,previous:from.chain,width:1,height:1,pixelsHash:'a'.repeat(64),changed:true,dx:false,gpu:false,sources:[{id:1,hwnd:1,directDraw:false}],kind:'gdi-change'};
  const event={...ev,chain:hash(JSON.stringify(ev))};
  const to={...from,publications:1,changes:1,gdiChanges:1,chain:event.chain,width:1,height:1,pixelsHash:ev.pixelsHash};
  const ge={replayWindow:expected,replaySegments:[],logs:[save('logs/display-ledger.json',[event])],boundaries:[{batch:1,guestMilliseconds:500,presentation:{gdiDisplay:from,rows:{main:{frameEnds:0}}}},{batch:3,guestMilliseconds:10500,presentation:{gdiDisplay:to,rows:{main:{frameEnds:0}}}}],presentationDenominator:{source:gdi.SOURCE,gdiDisplayChanges:1,publications:1,mixed:0,logicalFrames:null,logicalGameFrames:null,rawUploads:99,dxByThread:{main:0}}};
  loaded.recipe.work={...work,presentedFrames:1};
  a.equal(run(ge).presentationDenominator.source,gdi.SOURCE);a.equal(run(ge).presentationDenominator.presentations,1);
  for(const mutate of [x=>x.presentationDenominator.source='uploads',x=>x.presentationDenominator.gdiDisplayChanges=99,x=>x.presentationDenominator.mixed=1,x=>delete x.presentationDenominator.logicalGameFrames,x=>x.boundaries[1].guestMilliseconds++,x=>x.boundaries[1].presentation.rows.main.frameEnds++,x=>x.boundaries[1].presentation.gdiDisplay.gdiChanges++,x=>x.logs=[]]){const x=copy(ge);mutate(x);a.throws(()=>run(x));}
  const rows=require('../tools/bench-box.js').progressRows({repeats:5,games:[{app:'test',work:loaded.recipe.work,presentationDenominator:ge.presentationDenominator}]},Array.from({length:5},(_,i)=>({app:'test',engine:'sm',cpu:{userMicroseconds:50000,systemMicroseconds:0},cpuMilliseconds:50,legacyPureMilliseconds:25})));
  a.equal(rows[0].presentationDenominator.source,gdi.SOURCE);a.equal(rows[0].medianPureMs,25);a.equal(rows[0].fpsCeiling,40);a.equal(rows[0].cpuMsPerPresentedFrame,50);
  ge.logs=[save('logs/display-ledger.json',[])];a.throws(()=>run(ge));
  {
  // Compact window-* producer: real typed WARP bytes and raw all-instance
  // globals, composed here. No guest or replay is executed by this test.
  const L=require('../tools/wasm-replay/log-format.js'),S=require('../tools/wasm-replay/wasm-sigs.js');
  const compiled=require('../tools/watx.js').compile(`
    (import "host" "emit" (func $emit (param i32) (result i32)))
    (global $clock (mut i32) (i32.const 0))
    (global $present (mut i32) (i32.const 0))
    (global $extra (mut f64) (f64.const 0))
    (export "__wrg0" (global $clock))
    (export "__wrg1" (global $present))
    (export "__wrg2" (global $extra))
    (func $run (export "run"))
    (func $present_read (export "get_present_frame_ends") (result i32) (global.get $present))`,
    new Map(),{mode:'production',standardWat:true,runtimeBuiltins:false,tailCalls:false});
  a.equal(compiled.success,true,compiled.error);
  const wasm=Buffer.from(compiled.wasmBinary),m=S.parse(wasm),gl=m.globals.filter(g=>g.mutable);
  const wsave=(n,v)=>save('compact/'+n,v);
  const wbytes=(n,bytes)=>{fs.mkdirSync(p.dirname(p.join(dir,'compact',n)),{recursive:true});fs.writeFileSync(p.join(dir,'compact',n),bytes);return {path:'compact/'+n,sha256:hash(bytes)};};
  const wm=wbytes('module.wasm',wasm),ex=n=>m.exports.findIndex(x=>x.name===n);
  const rows=main=>[main,0].map((value,instance)=>({instance,globals:gl.map(g=>({name:'__wrg'+g.index,words:g.index===1?[value]:g.type===0x7c?[0,0]:[0]}))}));
  const raw=[{batch:1,rows:rows(5)},{batch:3,rows:rows(7)}];
  const events=[L.T_SNAP,2,gl.length];
  for(const row of raw[0].rows)for(const [i,g] of gl.entries())events.push(g.index,g.type,...row.globals[i].words);
  events.push(L.SNAP_PAGES_FOLLOW,L.T_PAGES,0,L.T_MARK,1,1);
  const getter=(inst,value)=>events.push(L.T_XCALL,ex('get_present_frame_ends'),inst,L.T_XRET,value);
  const call=()=>events.push(L.T_XCALL,ex('run'),0,L.T_ICALL,0,0,1,L.T_IRET,1,L.T_XRET);
  getter(0,5);getter(1,0);call();events.push(L.T_MARK,1,2);call();events.push(L.T_MARK,1,3);getter(0,7);getter(1,0);
  const splitPoint=events.length;
  events.push(L.T_MEM,1,0,3,0x030201,L.T_HASH,12,34,L.T_GHASH,0,1,0,0x7f,1,ex('get_present_frame_ends'),56,78,L.T_END);
  const header=[L.MAGIC,3,1,1,m.funcImports.length,m.exports.length,wasm.length,L.fnvBytes(wasm)];
  const encode=words=>Buffer.from(new Uint32Array(words).buffer);
  const replayBytes=encode([...header,...events]);
  const wx={firstMark:1,lastMark:3,runCalls:2,hash:[12,34],counts:{xcalls:6,icalls:2,mem:1,memBytes:3,insts:2}};
  const wa={completeEnd:true,segments:[],perInstance:{0:{xcalls:4,icalls:2,runCalls:2,presentReads:[5,7]},1:{xcalls:2,icalls:0,runCalls:0,presentReads:[0,0]}},...wx,marks:3};
  const wb={boundaries:[1,3].map((batch,i)=>({batch,guestMilliseconds:500+i*10000,presentation:{guestMs:500+i*10000,logical:null,rows:{main:{frameEnds:i?7:5},T1:{frameEnds:0}}}})),
    ledger:[0,1].map(i=>({instance:i,kind:i?'coop':'main',tid:i,start:i?0:5,end:i?0:7,presentations:i?0:2,liveCounterRead:true,source:'SYNTHETIC raw all-global proof'})),
    guestMilliseconds:10000,presentations:2,logicalGameFrames:null,source:'SYNTHETIC CLI clock plus raw all-instance globals'};
  const wc={...copy(correctness),...wx,hash:{ok:true,recorded:wx.hash,replayed:wx.hash}};
  const wg={status:'PASS',observed:raw.map(b=>({batch:b.batch,instances:2,globalsPerInstance:[3,3]})),globalOnlyNegativeControl:'PASS; one changed global word is refused'};
  const F=require('../lib/snapshot/format.js'),snapshotFile=p.join(dir,'compact/s.wasnap');
  F.writeSnapshot(snapshotFile,[{tag:'META',data:Buffer.from(JSON.stringify({instances:[{kind:'main',tid:0},{kind:'coop',tid:1}]}))}]);
  const ws={path:'compact/s.wasnap',sha256:hash(fs.readFileSync(snapshotFile))};
  const wl={directory:dir,recipe:{app:'SYNTHETIC',replay:null,wasm:wm,snapshot:ws,work:{...work,replayCalls:2,presentedFrames:2}},artifacts:{evidence:p.join(dir,'compact/capture.json')}};
  function compact(edit=()=>{}, versioned=false) {
    const f={audit:copy(wa),boundaries:copy(wb),correctness:copy(wc),globals:copy(raw),proof:copy(wg),events:[...events],extraLogs:[],omit:null,split:false};
    if(versioned) {
      f.globals=f.globals.map((b,i)=>({...b,schemaVersion:1,memoryBytes:65536,memoryHash:i?[...wx.hash]:[1,2]}));
      f.proof.observed=f.proof.observed.map((b,i)=>({...b,memoryBytes:65536,memoryHash:i?[...wx.hash]:[1,2]}));
    }
    edit(f);
    const split=splitPoint; // final MEM/HASH/GHASH/END start at an event boundary
    const first=f.split?encode([...header,...f.events.slice(0,split),L.T_SEG,1]):encode([...header,...f.events]);
    wl.recipe.replay=wbytes('window.warp',first);
    const pins=[{path:'window.warp',sha256:wl.recipe.replay.sha256,size:first.length}];
    if(f.split){const bytes=encode([L.SEG_MAGIC,1,L.fnvBytes(wasm),...f.events.slice(split)]);const pin=wbytes('window.warp.s1',bytes);pins.push({path:'window.warp.s1',sha256:pin.sha256,size:bytes.length});}
    f.audit.segments=pins.map(s=>({...s}));
    const logs=[['window-audit.json',f.audit],['window-correctness.json',f.correctness],['window-boundaries.json',f.boundaries],['window-all-globals.json',f.proof]].filter(([n])=>n!==f.omit).map(([n,v])=>wsave('logs/'+n,v));
    if(f.omit!=='window.warp.globals.jsonl')logs.push(wbytes('logs/window.warp.globals.jsonl',Buffer.from(f.globals.map(b=>JSON.stringify(b)).join('\n')+'\n')));
    const stdout=wbytes((versioned?'successful-record2':'record')+'/stdout.log',Buffer.from(wb.boundaries.map(b=>'[replay-boundary] '+JSON.stringify(b)).join('\n')+'\n'));
    logs.push(stdout);
    logs.push(...f.extraLogs);
    const evidence={expectedFullMemoryHash:copy(wx.hash),expectedCounts:copy(wx.counts),segments:pins,allInstancePresentationLedger:f.boundaries.ledger,logs};
    if(versioned)evidence.producer={schemaVersion:1,kind:'warp-loop-boundaries',stdout,
      globals:logs.find(a=>a.path.endsWith('/window.warp.globals.jsonl')),
      stderr:{...wbytes('successful-record2/stderr.log',Buffer.alloc(0)),bytes:0}};
    if(f.evidenceEdit)f.evidenceEdit(evidence);
    wsave('capture.json',evidence);
    return projectCapture(wl);
  }
  a.deepEqual(compact().expected,wx);
  a.equal(compact().presentationDenominator.presentations,2);
  a.deepEqual(compact(f=>{f.split=true;}).expected,wx,'complete END across two segments');
  for(const name of ['window-audit.json','window-correctness.json','window-boundaries.json','window-all-globals.json','window.warp.globals.jsonl'])
    a.throws(()=>compact(f=>{f.omit=name;}),/unique pinned producer receipt required/);
  a.throws(()=>compact(f=>{f.extraLogs=[wsave('other/window-audit.json',wa)];}),/unique pinned/);
  a.throws(()=>compact(f=>{f.extraLogs=[wsave('other/audit.json',audit)];}),/conflicting producer receipt schemas/);
  for(const edit of [
    f=>f.audit.completeEnd=false,
    f=>f.audit.counts.icalls++,
    f=>f.audit.hash[0]++,
    f=>f.audit.perInstance[0].runCalls++,
    f=>f.audit.perInstance[0].presentReads[1]++,
    f=>f.audit.error=null,
    f=>f.correctness.hashMode='guest',
    f=>f.correctness.hash.replayed[0]++,
    f=>f.correctness.settings.push({}),
    f=>f.correctness.flushed=true,
    f=>f.correctness.looseMismatches={emit:1},
    f=>f.proof.status='UNKNOWN',
    f=>f.proof.hash=[12,35],
    f=>f.proof.observed[1].globalsPerInstance.pop(),
    f=>f.globals.pop(),
    f=>f.globals[1].rows.pop(),
    f=>f.globals[0].rows[0].globals[0].words[0]++,
    f=>f.globals[1].rows[1].globals.pop(),
    f=>f.globals[1].rows[1].globals[2].words.pop(),
    f=>f.globals[1].rows[1].globals[0].name='__wrg9999',
    f=>f.globals[1].rows[1].globals[0].words[0]=0xffffffff,
    f=>f.globals[1].batch++,
    f=>f.boundaries.boundaries[1].guestMilliseconds++,
    f=>f.boundaries.boundaries[1].presentation.guestMs++,
    f=>f.boundaries.boundaries[1].presentation.rows.main.frameEnds++,
    f=>f.boundaries.boundaries[1].presentation.rows.T2={frameEnds:0},
    f=>f.boundaries.ledger.pop(),
    f=>f.boundaries.ledger[1].instance=0,
    f=>f.boundaries.ledger[1].tid=2,
    f=>f.boundaries.ledger[1].liveCounterRead=false,
    f=>f.boundaries.ledger[0].end++,
    f=>f.boundaries.guestMilliseconds++,
    f=>f.boundaries.presentations++,
    f=>f.boundaries.actualGuestMilliseconds=9999,
    f=>f.boundaries.allFiveSnapshotInstances={start:[],end:[]},
    f=>f.evidenceEdit=x=>{x.allInstancePresentationLedger=[];},
    f=>f.evidenceEdit=x=>{x.logs.find(a=>a.path.endsWith('/window.warp.globals.jsonl')).sha256='0'.repeat(64);},
    f=>f.events.pop(), // missing END
    f=>f.events.push(L.T_MARK,1,4), // trailing data after END
    f=>f.events.splice(-1,0,L.T_XCALL,ex('run'),0), // open stack/work after hash
    f=>f.events.splice(-4), // truncated FULL hash
    f=>f.events.splice(0,1,0x1234), // unknown event
    f=>f.events.splice(3,1,9999), // unknown SNAP global
    f=>f.events[f.events.length-7]=9999, // unknown GHASH global
    f=>f.events[f.events.length-4]=9999, // unknown GHASH getter
    f=>f.events.splice(-1,0,L.T_INST,2), // ambiguous instance set
  ])a.throws(()=>compact(edit));
  // A raw file next to the WARP is insufficient when capture.logs omits it.
  a.throws(()=>compact(f=>{f.omit='window.warp.globals.jsonl';}),/unique pinned producer receipt required: window.warp.globals.jsonl/);
  a.deepEqual(compact().expected,wx,'all negative mutations remain isolated');
  a.deepEqual(compact(()=>{},true).expected,wx,'explicit rich original boundary schema, actual successful stdout path');
  for(const edit of [
    f=>f.globals[0].schemaVersion=2,
    f=>f.globals[0].extra=true,
    f=>f.globals[1].memoryBytes++,
    f=>f.globals[1].memoryHash[0]++,
    f=>f.proof.observed[0].memoryHash[0]++,
    f=>f.proof.observed[0].memoryBytes++,
    f=>f.proof.observed[0].globalsPerInstance.pop(),
    f=>f.globals[1].rows.pop(),
    f=>f.globals[0].rows[0].globals[0].words[0]++,
    f=>f.evidenceEdit=x=>x.producer.schemaVersion=2,
    f=>f.evidenceEdit=x=>x.producer.extra=true,
    f=>f.evidenceEdit=x=>delete x.producer.stderr,
    f=>f.evidenceEdit=x=>x.producer.stderr.bytes=1,
    f=>f.evidenceEdit=x=>x.producer.stderr.sha256='0'.repeat(64),
    f=>f.evidenceEdit=x=>x.producer.stderr.extra=true,
    f=>f.evidenceEdit=x=>x.producer.stderr.path='../escape.log',
    f=>f.evidenceEdit=x=>x.producer.stdout.sha256='0'.repeat(64),
    f=>f.evidenceEdit=x=>x.logs=x.logs.filter(a=>a!==x.producer.stdout),
    f=>f.evidenceEdit=x=>x.logs.push(x.producer.globals),
    f=>f.events.splice(-1,1),
    f=>f.correctness.settings.push({}),
    f=>f.correctness.hashMode='guest',
    f=>f.correctness.flushed=true,
    f=>f.correctness.looseMismatches={emit:1},
  ])a.throws(()=>compact(edit,true));
  // Every count and raw global still agrees. Only the missing actual call
  // fails, proving endpoint metadata cannot manufacture getter history.
  a.throws(()=>compact(f=>{
    f.events.splice(3+2*gl.reduce((n,g)=>n+2+S.words(g.type),0)+3+3,5);
    f.audit.perInstance[0].presentReads.shift();f.audit.perInstance[0].xcalls--;f.audit.counts.xcalls--;
    f.correctness.counts.xcalls--;f.evidenceEdit=x=>x.expectedCounts.xcalls--;
  },true),/producer getter boundary conflict/);
  a.deepEqual(compact(()=>{},true).expected,wx);
  }
  console.log('producer schema: canonical/seven segments, compact typed WARP/END/all-globals, strict receipt/clock/presentation conflicts and GDI ledger rejection PASS');
} finally {fs.rmSync(dir,{recursive:true,force:true});}

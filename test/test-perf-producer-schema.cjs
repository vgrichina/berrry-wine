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
  const rows=require('../tools/bench-box.js').progressRows({repeats:5,games:[{app:'test',work:loaded.recipe.work,presentationDenominator:ge.presentationDenominator}]},Array.from({length:5},(_,i)=>({app:'test',engine:'sm',cpuMilliseconds:50,legacyPureMilliseconds:25})));
  a.equal(rows[0].presentationDenominator.source,gdi.SOURCE);a.equal(rows[0].medianPureMs,25);a.equal(rows[0].fpsCeiling,40);a.equal(rows[0].cpuMsPerPresentedFrame,50);
  ge.logs=[save('logs/display-ledger.json',[])];a.throws(()=>run(ge));
  console.log('producer schema: seven pinned segments, strict correctness/audit/boundary conflicts and GDI source/ledger rejection PASS');
} finally {fs.rmSync(dir,{recursive:true,force:true});}

'use strict';
// Lossless, independently sealed capture intervals. Persisted certificates are
// data, never a recovered ORIGINAL WeakMap capability or a perf-suite recipe.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const F=require('../lib/snapshot/format.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('capture continuation: '+m);};
const pin=file=>({path:path.resolve(file),sha256:sha(fs.readFileSync(file))});
function verified(p){check(p&&path.isAbsolute(p.path)&&/^[a-f0-9]{64}$/.test(p.sha256),'absolute pin');check(pin(p.path).sha256===p.sha256,'artifact drift '+p.path);return p.path;}
const read=p=>JSON.parse(fs.readFileSync(verified(p)));
function write(file,value){const fd=fs.openSync(file,'wx');try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}const d=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}
function chunks(file){
  const rows=F.readSnapshot(file),keys=new Set();
  return rows.map(c=>{const key=c.tag+':'+c.id;check(!keys.has(key),'duplicate snapshot chunk');keys.add(key);
    let b=c.data;if(c.tag==='META'){const m=JSON.parse(b);delete m.savedAt;b=Buffer.from(JSON.stringify(m));}
    return {tag:c.tag,id:c.id,bytes:b.length,sha256:sha(b)};});
}
function exactJoin(end,start){check(equal(chunks(verified(end)),chunks(verified(start))),'end-to-next-start full snapshot differs');}
function sameState(a,b){const {batch:aa,...x}=a,{batch:bb,...y}=b;check(aa===bb&&equal(x,y),'full memory/all-instance globals join');}
function sameRecording(reference,r,observation){
  check(reference.phase==='original','independent original phase');
  for(let i=0;i<2;i++)exactJoin(reference.snapshots[i],observation.producer.snapshots[i]);
  for(const k of ['endpoints','crossings','inputCoverage'])check(equal(r.o[k],observation[k]),'independent record '+k);
  for(const k of ['endpoints','events','report'])check(equal(r.dd[k],observation.producer.directDraw[k]),'independent publication '+k);
}
function validateData(c){
  check(c?.schemaVersion===1&&c.kind==='sealed-full-state-capture-segment'&&['original','record'].includes(c.phase),'segment certificate');
  const series=read(c.series),o=read(c.observation);
  check(series.kind==='full-state-capture-series'&&series.schemaVersion===1&&series.startBatch<=c.startBatch&&c.endBatch<=series.endBatch&&c.endBatch>c.startBatch,'series bounds');
  check(o.kind==='original-full-state-segment'&&o.endpoints.length===2,'partial observation');
  check(o.endpoints[0].batch===c.startBatch&&o.endpoints[1].batch===c.endBatch&&o.producer.marks===c.endBatch-c.startBatch+1,'complete segment loop tops');
  check(o.crossings.events===2*(o.producer.imports+o.producer.exports)&&o.endpoints.every(e=>e.memoryBytes===536870912),'full512/crossing coverage');
  check(o.producer.sourceSha256===series.sourceSha256&&o.producer.wasmSha256===series.wasmSha256,'exact series module');
  check(o.producer.boundaries.length===2&&o.producer.snapshots.length===2,'complete canonical endpoints');
  for(let i=0;i<2;i++)check(equal(c.snapshots[i],o.producer.snapshots[i])&&verified(c.snapshots[i]),'pinned endpoint');
  const input=read(o.producer.input);
  check(input.effectiveInput===series.inputSpec,'unchanged complete ordinary input plan');
  check(equal(c.crossings,o.crossings)&&equal(c.inputCoverage,o.inputCoverage),'crossing/input certificate');
  const dd=o.producer.directDraw;
  check(dd,'DirectDraw segment required');
  require('./perf-original-directdraw-adapter.cjs').validateChain(dd,o.producer.boundaries,c.snapshots.map(verified));
  const state={series:c.series,phase:c.phase,startBatch:c.startBatch,endBatch:c.endBatch,observation:c.observation,snapshots:c.snapshots,
    crossings:c.crossings,inputCoverage:c.inputCoverage,previous:c.previous,...(c.reference?{reference:c.reference}:{})};
  if(c.phase==='record'){
    check(c.reference,'independent original reference required');const reference=read(c.reference);check(reference.phase==='original','independent original phase');const r=validateData(reference);
    check(equal(reference.series,c.series)&&reference.startBatch===c.startBatch&&reference.endBatch===c.endBatch,'independent original interval');
    sameRecording(reference,r,o);
  }
  check(c.chain===sha(JSON.stringify(state)),'segment chain');
  return {series,o,dd};
}
function inspect(token){
  const seen=new Set(),rows=[];let p=token;
  while(p){check(!seen.has(p.sha256),'cyclic segment chain');seen.add(p.sha256);const c=read(p),v=validateData(c);rows.unshift({pin:p,c,...v});p=c.previous;check(rows.length<=10000,'segment chain bound');}
  check(rows.length,'empty chain');
  for(let i=0;i<rows.length;i++){
    const r=rows[i];check(equal(r.c.series,rows[0].c.series)&&r.c.phase===rows[0].c.phase,'series/phase drift');
    if(!i){check(r.c.startBatch===r.series.startBatch,'missing first segment');continue;}
    const before=rows[i-1];check(before.c.endBatch===r.c.startBatch,'gap/overlap in segment batches');
    exactJoin(before.c.snapshots[1],r.c.snapshots[0]);sameState(before.o.endpoints[1],r.o.endpoints[0]);
    check(before.dd.endpoints[1].cursor.rendererSequence===r.dd.endpoints[0].cursor.rendererSequence&&
      equal(before.dd.endpoints[1].canonical,r.dd.endpoints[0].canonical),'completed publication continuity');
  }
  const last=rows.at(-1),presentations=rows.reduce((n,r)=>n+r.dd.report.presentations,0);
  const guestMilliseconds=last.o.producer.boundaries[1].guestMilliseconds-rows[0].o.producer.boundaries[0].guestMilliseconds;
  return {kind:'inspected-partial-capture-chain',liveAuthority:false,complete:last.c.endBatch===last.series.endBatch,
    nextBatch:last.c.endBatch,endBatch:last.series.endBatch,segments:rows.length,presentations,guestMilliseconds,
    crossings:rows.reduce((n,r)=>n+r.o.crossings.events,0),rows};
}
function admit({segment,startBatch,endBatch,inputSpec,sourceSha256,wasmSha256}){
  check(segment&&['original','record'].includes(segment.phase),'explicit segment phase');
  check(segment.phase!=='record'||segment.reference,'independent original reference required');
  const series=read(segment.series);
  check(series.schemaVersion===1&&series.kind==='full-state-capture-series'&&series.inputSpec===inputSpec&&series.sourceSha256===sourceSha256&&series.wasmSha256===wasmSha256,'series input/module drift');
  check(startBatch>=series.startBatch&&endBatch<=series.endBatch&&endBatch>startBatch,'segment bounds');
  if(segment.previous){const v=inspect(segment.previous),last=v.rows.at(-1);check(last.c.phase===segment.phase&&equal(last.c.series,segment.series)&&v.nextBatch===startBatch&&!v.complete,'exact predecessor required');}
  else check(startBatch===series.startBatch,'first segment starts at series origin');
  return series;
}
function seal({segment,observation,observationFile,loadProof,output}){
  require('./perf-original-observer.cjs').authenticateSegment(observation);
  const input=read(observation.producer.input),startBatch=observation.endpoints[0].batch,endBatch=observation.endpoints[1].batch;
  admit({segment,startBatch,endBatch,inputSpec:input.effectiveInput,sourceSha256:observation.producer.sourceSha256,wasmSha256:observation.producer.wasmSha256});
  check(equal(read(pin(observationFile)),observation),'written live segment differs');
  const c={schemaVersion:1,kind:'sealed-full-state-capture-segment',series:segment.series,phase:segment.phase,startBatch,endBatch,
    observation:pin(observationFile),snapshots:observation.producer.snapshots,crossings:observation.crossings,inputCoverage:observation.inputCoverage,previous:segment.previous||null};
  if(segment.previous){const previous=read(segment.previous);exactJoin(previous.snapshots[1],c.snapshots[0]);
    const proof=read(pin(loadProof));check(equal(proof.snapshot,previous.snapshots[1])&&proof.batch===startBatch&&proof.zeroPagesIncluded===true&&proof.memoryBytes===536870912,'actual preSTEP restore of exact predecessor required');}
  if(segment.reference){const reference=read(segment.reference),r=validateData(reference);check(segment.phase==='record'&&reference.phase==='original'&&equal(reference.series,c.series)&&reference.startBatch===startBatch&&reference.endBatch===endBatch,'independent original interval');
    sameRecording(reference,r,observation);c.reference=segment.reference;}
  c.chain=sha(JSON.stringify(Object.fromEntries(['series','phase','startBatch','endBatch','observation','snapshots','crossings','inputCoverage','previous',...(c.reference?['reference']:[])].map(k=>[k,c[k]]))));
  validateData(c);write(output,c);return c;
}
module.exports={pin,verified,write,chunks,exactJoin,admit,seal,inspect};
if(require.main===module){const v=inspect(pin(process.argv[2]));delete v.rows;console.log(JSON.stringify(v,null,2));}

#!/usr/bin/env node
'use strict';
// Sends NEW finished evidence to the owner chat: scratch/runs/<id>/result.json is
// written last by convention, so a settled result.json means a finished run. Each
// digest is one compact text (run, app, what was measured, key numbers, commit) plus
// a few representative images, delivered through telegram-media.js receipts.
// See ops/TELEGRAM.md "Media updates".
//
//   node ops/telegram-evidence-notify.js [--root DIR] [--label NAME]      service loop
//   node ops/telegram-evidence-notify.js --once [--dry-run]               one scan
//   node ops/telegram-evidence-notify.js --runs ID,ID [--dry-run]         digest of named runs now
const fs=require('node:fs/promises'),fss=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const media=require('./telegram-media');

const DEFAULTS={intervalMs:60000,minGapMs:10*60000,settleMs:30000,maxRuns:8,maxPhotos:3,photosPerRun:2,invalidAfterMs:10*60000};
const BLANK_BYTES=8192;
const IMAGE=/\.(png|jpe?g|webp)$/i;
// Paths under result.json "results"-like objects worth quoting; noise such as load averages or hashes is dropped.
const PERF_KEY=/fps|ms|cpu|ins(n|tr)|present|delta|wall|frame|blocks|speed|rate|p95|median|time|%|instructions|throughput/i;
const NOISE_KEY=/load|sha|hash|pid|seed|range|^n$|count_before|^lost/i;
const PERF_TEXT=/\d(?:\.\d+)?\s*(?:fps|ms\b|ms\/|%)|\bfps\b|\binsns?\b|instructions|\bCPU\b|presents?\/s/i;
const NUMBER_FIELDS=['results','metrics','measurements','perf','numbers','deltas','benchmark'];
const short=(s,n)=>{s=String(s??'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1)+'…':s;};

function parseArgs(argv){
 const o={root:path.resolve(__dirname,'..'),label:null,once:false,dryRun:false,runs:null,...DEFAULTS};
 const num=v=>{const n=Number(v);if(!Number.isFinite(n)||n<0)throw Error('Bad number '+v);return n;};
 for(let i=0;i<argv.length;i++){
  const a=argv[i],v=()=>argv[++i];
  if(a==='--root')o.root=path.resolve(v());
  else if(a==='--label')o.label=v();
  else if(a==='--once')o.once=true;
  else if(a==='--dry-run')o.dryRun=true;
  else if(a==='--runs')o.runs=v().split(',').map(s=>s.trim()).filter(Boolean);
  else if(a==='--interval-ms')o.intervalMs=num(v());
  else if(a==='--min-gap-ms')o.minGapMs=num(v());
  else if(a==='--settle-ms')o.settleMs=num(v());
  else if(a==='--max-runs')o.maxRuns=num(v());
  else if(a==='--max-photos')o.maxPhotos=num(v());
  else throw Error('Unknown option: '+a);
 }
 return o;
}

// Opt-out markers: a run that is private, sensitive, or explicitly not for Telegram is never sent.
function skipReason(r){
 if(!r||typeof r!=='object'||Array.isArray(r))return 'not an object';
 if(r.private===true||r.sensitive===true)return 'private';
 if(r.notify===false||r.telegram===false||r.telegram?.notify===false)return 'notify:false';
 if(r.outcome==='running')return 'running';
 return null;
}

function flatten(value,prefix,out,depth){
 if(depth>5||out.length>200)return;
 if(value&&typeof value==='object'&&!Array.isArray(value)){for(const [k,v] of Object.entries(value))flatten(v,prefix?prefix+'.'+k:k,out,depth+1);return;}
 if(typeof value==='number'&&Number.isFinite(value))out.push([prefix,value]);
 else if(typeof value==='string'&&/\d/.test(value)&&value.length<=120)out.push([prefix,value]);
}
// Key numbers: presentation rates from "performance", then perf-looking leaves of results-like objects.
function keyNumbers(r,limit=6){
 const lines=[];
 const p=r.performance;
 if(p&&Array.isArray(p.samples)&&p.samples.length){
  const frames=p.samples.reduce((a,s)=>a+(Number(s.frames)||0),0),ms=p.samples.reduce((a,s)=>a+(Number(s.durationMs)||0),0);
  const p95=p.samples.map(s=>s.p95FrameMs).filter(Number.isFinite);
  if(ms>0)lines.push(`${p.metric||'presents'}: ${(frames*1000/ms).toFixed(1)}/s over ${(ms/1000).toFixed(0)} s`+(p95.length?`, p95 ${Math.max(...p95)} ms`:'')+(p.renderer?` (${short(p.renderer,30)})`:''));
 }
 const leaves=[];
 const sampled=lines.length>0;
 for(const k of Object.keys(r))if(NUMBER_FIELDS.includes(k)||(k==='performance'&&!sampled)||(k!=='performance'&&PERF_KEY.test(k)&&!NOISE_KEY.test(k)))flatten(r[k],k,leaves,0);
 const picked=leaves.filter(([k,v])=>{const parts=k.split('.');return !parts.some(x=>NOISE_KEY.test(x))&&(PERF_KEY.test(parts.slice(1).join('.')||k)||(typeof v==='string'&&PERF_TEXT.test(v)));});
 const rank=k=>/delta/i.test(k)?0:/fps|presents|median/i.test(k)?1:2;
 picked.sort((a,b)=>rank(a[0])-rank(b[0]));
 for(const [k,v] of picked){if(lines.length>=limit)break;lines.push(short(k.replace(/^(results|metrics|measurements|perf|numbers)\./,'')+': '+v,110));}
 return lines;
}
const isPerf=(r,numbers)=>numbers.length>0||/perf|fps|bench|profile/i.test(String(r.kind||''))||PERF_TEXT.test(String(r.summary||''));

// Images named by the record first (screenshots, then artifacts/files), else found in the run folder.
// Paths must stay inside the run folder and be regular files (no symlinks).
async function pickPhotos(dir,r,limit){
 const named=[];
 const add=v=>{if(typeof v==='string')named.push(v);else if(Array.isArray(v))v.forEach(add);else if(v&&typeof v==='object')Object.values(v).forEach(add);};
 add(r.gameplayScreenshots);add(r.screenshots);add(r.screenshot);
 const explicit=named.length;
 add(r.artifacts);add(r.files);
 const ok=[];
 const consider=async (rel,screen)=>{
  if(typeof rel!=='string'||!IMAGE.test(rel)||path.isAbsolute(rel))return;
  const file=path.resolve(dir,rel);if(!file.startsWith(dir+path.sep))return;
  try{const st=await fs.lstat(file);if(st.isFile()&&st.size>0&&st.size<=media.DOCUMENT_MAX&&!ok.some(x=>x.file===file))ok.push({file,rel,mtime:st.mtimeMs,size:st.size,screen});}catch{}
 };
 for(let i=0;i<named.length;i++)await consider(named[i],i<explicit);
 if(!ok.length){
  // No usable named image: scan the folder (bounded) and prefer the newest.
  const found=[];
  const walk=async(d,depth)=>{if(depth>2||found.length>400)return;let es;try{es=await fs.readdir(d,{withFileTypes:true});}catch{return;}
   for(const e of es){const f=path.join(d,e.name);if(e.isDirectory())await walk(f,depth+1);else if(e.isFile()&&IMAGE.test(e.name))found.push(path.relative(dir,f));}};
  await walk(dir,0);for(const rel of found)await consider(rel);
  ok.sort((a,b)=>b.mtime-a.mtime);
 }else if(!explicit)ok.sort((a,b)=>b.mtime-a.mtime);
 // A near-empty PNG is almost always a blank frame: drop those while anything larger remains.
 const solid=ok.filter(x=>x.size>=BLANK_BYTES);if(solid.length)ok.splice(0,ok.length,...solid);
 // Prefer an after/before pair (after first: a lone photo should be the end state), else the record's order.
 const before=ok.find(x=>/before|baseline|-off\b/i.test(x.rel)),after=ok.find(x=>/after|(?:^|[-_/.])end\b|final|gameplay|[-_]gp[-_]|-on\b/i.test(x.rel)&&x!==before);
 const chosen=[];
 if(before&&after&&limit>=2)chosen.push(after,before);
 for(const x of [after,...ok])if(x&&chosen.length<limit&&!chosen.includes(x))chosen.push(x);
 return chosen.slice(0,limit);
}

async function describe(root,id){
 const dir=path.join(root,'scratch/runs',id),file=path.join(dir,'result.json');
 const st=await fs.stat(file);
 const r=JSON.parse(await fs.readFile(file,'utf8'));
 const skip=skipReason(r);if(skip)return {id,skip,mtime:st.mtimeMs};
 const numbers=keyNumbers(r),photos=await pickPhotos(dir,r,DEFAULTS.photosPerRun);
 if(!photos.length&&!isPerf(r,numbers))return {id,skip:'no images or numbers',mtime:st.mtimeMs};
 const str=v=>typeof v==='string'&&v.trim()?v:null;
 const app=str(r.candidateId)||str(r.app)||(Array.isArray(r.apps)?r.apps.join(', '):null)||(r.results&&typeof r.results==='object'&&!Array.isArray(r.results)?Object.keys(r.results).slice(0,4).join(', '):null)||null;
 const commit=str(r.build?.commit)||str(r.commit)||(r.builds&&typeof r.builds==='object'?str(Object.values(r.builds)[0]?.source):null);
 const reviewed=r.verification==='reviewed'||r.reviewed===true;
 const what=str(r.question)||str(r.route)||str(r.route?.stage)||str(r.kind)||str(r.purpose)||'';
 const summary=str(r.summary)||str(r.verdict)||(Array.isArray(r.findings)?str(r.findings[0]):null)||str(r.note)||'';
 const lines=[id,[app,str(r.outcome)||str(r.status),reviewed?'reviewed':'unreviewed',commit&&'commit '+String(commit).slice(0,9)].filter(Boolean).join(' · ')];
 if(what)lines.push('Measured: '+short(what,160));
 for(const n of numbers)lines.push('- '+n);
 if(summary)lines.push(short(summary,numbers.length?240:420));
 return {id,mtime:st.mtimeMs,text:lines.join('\n'),photos};
}

function digest(label,runs,overflow,maxPhotos){
 const head=`New evidence${label?' on '+label:''}: ${runs.length+overflow.length} run${runs.length+overflow.length===1?'':'s'}`;
 const text=[head,...runs.map(r=>r.text),...(overflow.length?[`+${overflow.length} more: `+short(overflow.join(', '),600)]:[])].join('\n\n');
 const steps=[{kind:'text',text}];
 // Round-robin over runs, runs with recorded screenshots first, so one run cannot use the whole photo budget.
 const order=[...runs].sort((a,b)=>(b.photos[0]?.screen?1:0)-(a.photos[0]?.screen?1:0));
 for(let i=0;i<DEFAULTS.photosPerRun;i++)for(const r of order){
  const p=r.photos[i];if(!p||steps.length-1>=maxPhotos)continue;
  steps.push({kind:'photo',file:p.file,caption:short(r.id+' / '+p.rel,200)});
 }
 return steps;
}

async function loadState(file,now){
 try{return JSON.parse(await fs.readFile(file,'utf8'));}
 catch(e){if(e.code!=='ENOENT')throw e;return {version:1,since:new Date(now).toISOString(),seen:{},lastBatchAt:0,batches:0};}
}
async function saveState(file,state){await fs.writeFile(file+'.tmp',JSON.stringify(state,null,1)+'\n',{mode:0o600});await fs.rename(file+'.tmp',file);}

// One scan + at most one digest. Returns {sent, pending, skipped}.
async function tick(o,state,{now=Date.now(),send,log=console.log}={}){
 const runsDir=path.join(o.root,'scratch/runs'),since=Date.parse(state.since);
 let ids;
 if(o.runs)ids=o.runs;
 else{
  ids=[];
  for(const e of await fs.readdir(runsDir,{withFileTypes:true}).catch(()=>[])){
   if(!e.isDirectory()||state.seen[e.name])continue;
   let st;try{st=await fs.stat(path.join(runsDir,e.name,'result.json'));}catch{continue;}
   if(st.mtimeMs<since||now-st.mtimeMs<o.settleMs)continue;
   ids.push(e.name);
  }
 }
 const ready=[];let skipped=0;
 for(const id of ids){
  if(!/^[A-Za-z0-9._-]+$/.test(id)||id.startsWith('.'))continue;
  let d;
  try{d=await describe(o.root,id);}
  catch(e){
   // A result.json still unparseable long after it settled is recorded and never retried.
   let age=0;try{age=now-(await fs.stat(path.join(runsDir,id,'result.json'))).mtimeMs;}catch{}
   if(o.runs||age>o.invalidAfterMs){state.seen[id]={status:'invalid',at:new Date(now).toISOString()};skipped++;log(`skip ${id}: ${short(e.message,100)}`);}
   continue;
  }
  if(d.skip){state.seen[id]={status:'skipped',reason:d.skip,at:new Date(now).toISOString()};skipped++;continue;}
  ready.push(d);
 }
 if(!ready.length)return {sent:0,pending:0,skipped};
 if(!o.runs&&now-(state.lastBatchAt||0)<o.minGapMs)return {sent:0,pending:ready.length,skipped};
 ready.sort((a,b)=>a.mtime-b.mtime);
 const runs=ready.slice(0,o.maxRuns),overflow=ready.slice(o.maxRuns).map(r=>r.id);
 const steps=digest(o.label,runs,overflow,o.maxPhotos);
 const all=[...runs.map(r=>r.id),...overflow],key='evidence-'+createHash('sha256').update(all.join(',')).digest('hex').slice(0,24);
 if(o.dryRun){log(JSON.stringify({key,steps:steps.map(s=>s.kind==='text'?{text:s.text}:{photo:path.relative(o.root,s.file),caption:s.caption})},null,1));return {sent:0,pending:ready.length,skipped,dryRun:true};}
 const at=new Date(now).toISOString();
 try{
  const r=await send({key,steps});
  for(const id of all)state.seen[id]={status:'sent',key,at};
  state.lastBatchAt=now;state.batches=(state.batches||0)+1;
  log(`sent ${key}: ${all.length} runs, ${r.messageIds.length} messages${r.duplicate?' (receipt already delivered)':''}`);
  return {sent:all.length,pending:0,skipped};
 }catch(e){
  state.lastBatchAt=now;
  if(!e.definitelyRejected){for(const id of all)state.seen[id]={status:'uncertain',key,at};log(`UNCERTAIN ${key}: ${short(e.message,160)} - not resent; inspect Telegram and the receipt`);}
  else log(`rejected ${key}: ${short(e.message,160)} - retry after the gap`);
  return {sent:0,pending:ready.length,skipped,error:e.message};
 }
}

// One notifier per checkout: a lock directory with the owner's pid; a dead owner's lock is taken over.
async function acquireLock(lock){
 for(let i=0;i<2;i++){
  try{await fs.mkdir(lock,{mode:0o700});await fs.writeFile(path.join(lock,'pid'),String(process.pid));return;}
  catch(e){
   if(e.code!=='EEXIST')throw e;
   let pid=0;try{pid=Number(await fs.readFile(path.join(lock,'pid'),'utf8'));}catch{}
   let alive=false;if(pid>0){try{process.kill(pid,0);alive=true;}catch(k){alive=k.code==='EPERM';}}
   if(alive)throw Error('Another evidence notifier is running (pid '+pid+')');
   await fs.rm(lock,{recursive:true,force:true});
  }
 }
 throw Error('Could not take the evidence notifier lock');
}

async function main(){
 const o=parseArgs(process.argv.slice(2));
 const dir=path.join(o.root,'scratch/telegram');await fs.mkdir(dir,{recursive:true,mode:0o700});
 const stateFile=path.join(dir,'evidence-notify.json'),health=path.join(dir,'evidence-notify-health.json'),lock=path.join(dir,'evidence-notify.lock');
 const log=m=>console.log(new Date().toISOString()+' '+m);
 const send=({key,steps})=>media.sendMedia({root:o.root,key,steps});
 if(!o.dryRun)await media.credentials(o.root); // fail early on a missing token or pairing
 await acquireLock(lock);
 const release=()=>{try{fss.rmSync(lock,{recursive:true,force:true});}catch{}};
 process.on('exit',release);for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>process.exit(0));
 const state=await loadState(stateFile,Date.now());
 if(!o.dryRun)await saveState(stateFile,state);
 log(`evidence notifier ${o.once||o.runs?'single pass':'started'}: root ${o.root}, runs since ${state.since}`);
 for(;;){
  let r;
  try{r=await tick(o,state,{send,log});if(!o.dryRun)await saveState(stateFile,state);}
  catch(e){r={error:e.message};log('scan failed: '+short(e.message,200));}
  if(!o.dryRun)await fs.writeFile(health,JSON.stringify({pid:process.pid,updatedAt:new Date().toISOString(),since:state.since,lastBatchAt:state.lastBatchAt?new Date(state.lastBatchAt).toISOString():null,batches:state.batches||0,pending:r.pending||0,lastError:r.error||null})+'\n',{mode:0o600});
  if(o.once||o.runs){if(r.error)process.exitCode=1;return;}
  await new Promise(res=>setTimeout(res,o.intervalMs));
 }
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exit(1);});
module.exports={parseArgs,skipReason,keyNumbers,pickPhotos,describe,digest,tick,loadState,DEFAULTS};

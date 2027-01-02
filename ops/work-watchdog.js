#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const inbox=require('./telegram-inbox');
const execFile=require('node:util').promisify(require('node:child_process').execFile);
const zlib=require('node:zlib'),{pipeline}=require('node:stream/promises'),os=require('node:os');
async function queueCodexInbox({root,thread,message,consumer,command=process.env.CODEX_BIN||'codex',exec=execFile}){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(thread)||!inbox.NUDGE_RE.test(message))throw Error('Invalid inbox queue target or message');
  inbox.cursorPath('.',consumer); // Validate before including the consumer in instructions.
  const text=message+`. Prioritize this owner request before autonomous work or worker closeouts. Run node ops/telegram-send.js --pending --consumer ${consumer}; reply using --consumer ${consumer} --reply-to ID --text-file FILE and confirm its delivery receipt. If the work is unfinished, send a truthful status reply now. A terminal answer is not Telegram delivery. Do not send duplicate replies to delivered IDs.`;
  await exec(command,['queue','--thread',thread,'--message',text],{cwd:root,timeout:15000,maxBuffer:65536});
}
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
// TODOS owners are written both as the full session id and as its first UUID
// group (claude:d10ba697); both name the same agent.
const sameAgent=(owner,agentId)=>!!owner && !!agentId && (owner===agentId || agentId.startsWith(owner+'-'));
async function readWorkState(request,now=Date.now()) {
  const [snapshot,terminals]=await Promise.all([request('/api/work-state'),request('/api/work-status')]);
  const stamp=Date.parse(snapshot.generatedAt);
  if(!Number.isFinite(stamp) || now-stamp>120000)throw Error('Stale dashboard snapshot');
  return {snapshot,terminals};
}
function eligible(tasks,agentId,config={}) {
  const byId=new Map(tasks.map(t=>[t.id,t]));
  return tasks.filter(t=>sameAgent(t.owner,agentId) && ['active','ready','review'].includes(t.status) && !t.blocker &&
    !(config.excludedTasks||[]).includes(t.id) &&
    !(t.dependencies||[]).some(id=>byId.get(id)?.status!=='done'))
    .sort((a,b)=>({active:0,review:1,ready:2}[a.status]-{active:0,review:1,ready:2}[b.status])||a.id.localeCompare(b.id));
}
function decide(snapshot,terminal,config,previous={},now=Date.now()) {
  const tasks=eligible(snapshot.tasks||[],terminal.agentId,config);
  const signature=hash(tasks.map(t=>[t.id,t.status,t.next,t.evidence,t.notes]));
  const same=previous.signature===signature && previous.agentId===terminal.agentId;
  const record={...previous,agentId:terminal.agentId,signature,taskIds:tasks.map(t=>t.id),checkedAt:now,
    attempts:same?(previous.attempts||0):0,lastNudgeAt:same?previous.lastNudgeAt:null};
  const skip=reason=>({send:false,record:{...record,reason}});
  if(!config.enabled || config.paused || (config.pausedTerminals||[]).includes(terminal.id)){record.idleSince=null;return skip('paused');}
  if(!tasks.length){record.idleSince=null;return skip('no actionable owned tasks');}
  const agent=snapshot.agents?.find(a=>a.id===terminal.agentId);
  if(snapshot.agents && agent?.state!=='idle'){record.idleSince=null;return skip('session has not reported an idle turn');}
  if(!terminal.idle){record.idleSince=null;return skip('busy, prompt, draft, controller, or unavailable');}
  if(!same || previous.screenHash!==terminal.screenHash || !previous.idleSince)record.idleSince=now;
  record.screenHash=terminal.screenHash;
  if(now-record.idleSince<(config.idleMs??120000))return skip('observing stable idle terminal');
  if(record.attempts>=(config.maxUnchangedNudges??2))return skip('stalled: repeated nudges without task progress; inspect agent');
  if(record.lastNudgeAt && now-record.lastNudgeAt<(config.cooldownMs??900000))return skip('cooldown');
  return {send:true,tasks,record:{...record,reason:'idle with actionable work'}};
}
// A worker with nothing it owns has no one to nudge it; tell the dispatcher
// (config.dispatcher, a terminal id) once workers have sat idle and unassigned
// for unassignedMs, so it can hand out the next ready task.
function unassigned(snapshot,terminal,config,previous={},now=Date.now()) {
  const agent=snapshot.agents?.find(a=>a.id===terminal.agentId);
  const idle=terminal.idle && (!snapshot.agents || agent?.state==='idle') && !eligible(snapshot.tasks||[],terminal.agentId,config).length;
  return idle?(previous.unassignedSince||now):null;
}
function dispatch(snapshot,terminals,config,previous={},now=Date.now()) {
  const skip=reason=>({send:false,record:{...previous,reason,checkedAt:now}});
  const target=terminals.find(t=>t.id===config.dispatcher);
  if(!config.enabled || config.paused || !target || (config.pausedTerminals||[]).includes(target.id))return skip('no dispatcher');
  const wait=config.unassignedMs??600000;
  const idle=terminals.filter(t=>t.id!==target.id && (config.terminals||[]).includes(t.id) &&
    !(config.pausedTerminals||[]).includes(t.id) && t.unassignedSince!=null && now-t.unassignedSince>=wait).map(t=>t.id).sort();
  const signature=hash(idle);
  const same=previous.signature===signature;
  const record={...previous,signature,workers:idle,checkedAt:now,attempts:same?(previous.attempts||0):0,lastNudgeAt:same?previous.lastNudgeAt:null};
  const hold=reason=>({send:false,record:{...record,reason}});
  if(!idle.length)return hold('every worker has owned work or is busy');
  if(!target.idle)return hold('dispatcher busy, prompt, draft, controller, or unavailable');
  if(record.attempts>=(config.maxUnchangedNudges??2))return hold('stalled: dispatcher did not assign work; inspect it');
  if(record.lastNudgeAt && now-record.lastNudgeAt<(config.cooldownMs??900000))return hold('cooldown');
  return {send:true,workers:idle,record:{...record,reason:'idle workers without owned tasks'}};
}
function dispatchMessage(workers) {
  return `Idle with no owned task: ${workers.join(', ').slice(0,120)}. Give each the next ready TODOS task (user asks first, then new games, GL/D3D goal, sweep crashes): set owner to its full agent id, post CLAIM, message its pane. Unowned tasks with prev-owner codex are free. One browser at a time. Do not deploy publicly.`;
}
function message(tasks,config) {
  const names=tasks.slice(0,2).map(t=>t.id).join(', ').slice(0,100);
  // Short literal drafts avoid the TUI collapsing long input into a paste chip,
  // whose hidden contents cannot be checked by the exact-draft delivery guard.
  return `Resume assigned work (${names}). Read TODOS.md, messageboard.txt and ops/work-watchdog.json first; reconcile merged work and collect worker results. Respect pauses and laptop-owned Heroes II. Continue the two-game lane; serialize runtime tests. Do not deploy publicly or answer approvals. If blocked, update tasks. Intentional pause: scratch/work-watchdog/control.json paused=true.`;
}
// Codex goal keeper: a coordinator that marks its own goal blocked stops taking
// turns until someone types /goal resume (it sat idle 3-23h at a time, Oct 27-30).
// Resume any watched Codex terminal stalled for goalStallMs, at most once per
// goalResumeCooldownMs, with no attempt cap: being stalled is never the goal.
function goalStallDecision(terminal,config,previous={},now=Date.now()) {
  const record={stalledSince:null,lastResumeAt:previous.lastResumeAt??null,resumes:previous.resumes||0};
  const skip=reason=>({send:false,record:{...record,reason}});
  if(!config.enabled||config.paused||(config.pausedTerminals||[]).includes(terminal.id))return skip('paused');
  if(terminal.provider!=='codex'||!terminal.stalled)return skip('not stalled');
  if(terminal.promptOpen)return skip('prompt open');
  record.stalledSince=previous.stalledSince??now;
  if(now-record.stalledSince<(config.goalStallMs??300000))return skip('observing stalled goal');
  if(record.lastResumeAt!=null&&now-record.lastResumeAt<(config.goalResumeCooldownMs??600000))return skip('goal resume cooldown');
  return {send:true,record:{...record,reason:'goal stalled'}};
}

// Telegram inbox fallback: the bot never types; this nudges a consumer that has
// left inbox entries unread past its cursor with one fixed line (see telegram-inbox.js).
// A consumer names its terminal by agentId (full id or first UUID group), resolved
// against ops/terminals.json through /api/work-status.
async function inboxNudges({root,config,terminals,state,save,request,dir,queue=queueCodexInbox,now=Date.now()}) {
  const cfg=config.telegramInbox;if(!cfg?.consumers?.length)return;
  const file=path.join(root,inbox.INBOX),tgDir=path.join(root,'scratch/telegram');
  state.telegramInbox??={};
  for(const consumer of cfg.consumers){
    let unread;try{unread=inbox.readPendingSync(file,consumer);}catch(e){state.telegramInbox[consumer.agent]={...state.telegramInbox[consumer.agent],reason:'inbox read failed: '+e.message};continue;}
    const terminal=terminals.find(t=>sameAgent(consumer.agentId,t.agentId));
    const previous=state.telegramInbox[consumer.agent]||{};
    const d=inbox.nudgeDecision({unread,terminal,consumer,previous,now,config:{...cfg,enabled:config.enabled!==false&&cfg.enabled!==false,
      paused:config.paused||cfg.paused||(config.pausedTerminals||[]).includes(terminal?.id)}});
    state.telegramInbox[consumer.agent]={...d.record,terminalId:terminal?.id};
    if(!d.send)continue;
    // Persist the attempt first: an uncertain delivery still starts the cooldown.
    const record=state.telegramInbox[consumer.agent];record.lastNudgeAt=now;save();
    if(d.transport==='codex-queue'){
      // Persist before invoking the CLI: ambiguous failure must not flood the thread.
      record.lastQueueAt=now;record.queuedPendingKey=d.pendingKey;save();
      try{await queue({root,thread:d.thread,message:d.message,consumer:consumer.agent});record.reason='inbox notification queued; reply still pending';}
      catch(e){record.reason='inbox queue not confirmed: '+e.message;}
      save();
      fs.appendFileSync(path.join(dir,'events.jsonl'),JSON.stringify({at:new Date(now).toISOString(),terminalId:terminal.id,telegramInbox:consumer.agent,...record})+'\n');
      continue;
    }
    try{
      await request('/api/work-nudge',{terminalId:terminal.id,screenHash:terminal.screenHash,kind:'telegram-inbox',message:d.message});record.reason='inbox nudge delivered';
      if(d.goalResume){
        const fresh=(await request('/api/work-status')).find(t=>t.id===terminal.id);
        await request('/api/work-nudge',{terminalId:terminal.id,screenHash:fresh?.screenHash,kind:'goal-resume',message:'/goal resume'});record.reason+=' + /goal resume';
      }
    }catch(e){record.reason='inbox nudge not confirmed: '+e.message;}
    fs.appendFileSync(path.join(dir,'events.jsonl'),JSON.stringify({at:new Date(now).toISOString(),terminalId:terminal.id,telegramInbox:consumer.agent,...record})+'\n');
  }
}
// Box health alert. Telegram keeps receiving when tmux, the coordinator and workers are gone
// (global OOM from /dev/shm 2026-11-21 and 2026-11-27; full disk 2026-11-14 and 2026-11-19),
// so the owner only noticed by silence. Message the owner directly, once per cooldown.
function healthProblems({rootFreeBytes,shmUsedPct,tmuxAlive},cfg={}){
  const p=[];
  if(rootFreeBytes<(cfg.minRootFreeGB??3)*2**30)p.push(`/ has ${(rootFreeBytes/2**30).toFixed(1)} GB free`);
  if(shmUsedPct>(cfg.maxShmPct??60))p.push(`/dev/shm is ${shmUsedPct}% full (RAM tmpfs, OOM risk)`);
  if(!tmuxAlive)p.push('coordinator tmux session is gone');
  return p;
}
function healthDecision(problems,previous={},now=Date.now(),cooldownMs=3600000){
  // Keep lastAlertAt across healthy probes: a value flapping around a threshold must not re-alert every dip.
  if(!problems.length)return {send:false,record:previous.lastAlertAt?{lastAlertAt:previous.lastAlertAt}:{}};
  const send=!previous.lastAlertAt||now-previous.lastAlertAt>=cooldownMs;
  return {send,record:{problems,lastAlertAt:send?now:previous.lastAlertAt}};
}
async function probeHealth(session){
  const st=p=>{const s=fs.statfsSync(p);return {free:s.bavail*s.bsize,used:Math.round(100-100*s.bavail/s.blocks)};};
  let tmuxAlive=true;
  if(session)try{await execFile('tmux',['has-session','-t',session],{timeout:5000});}catch{tmuxAlive=false;}
  return {rootFreeBytes:st('/').free,shmUsedPct:fs.existsSync('/dev/shm')?st('/dev/shm').used:0,tmuxAlive};
}
async function checkHealth({root,config,state}){
  const cfg=config.healthAlert||{};if(cfg.enabled===false)return;
  try{
    const session=(JSON.parse(fs.readFileSync(path.join(root,'ops/terminals.json'),'utf8')).terminals||[]).find(t=>t.id===config.dispatcher)?.session;
    // Record in memory before sending: state.json may not be writable on a full disk.
    const h=healthDecision(healthProblems(await probeHealth(session),cfg),state.health,Date.now(),cfg.cooldownMs);state.health=h.record;
    if(h.send)await execFile(process.execPath,[path.join(root,'ops/telegram-send.js'),'Boat health alert: '+h.record.problems.join('; ')+'. Agents may be stalled or dead.'],{cwd:root,timeout:45000});
  }catch(e){state.health={...state.health,error:e.message};}
}
// Codex rollouts (~/.codex/sessions) grow ~85 MB per worker-hour and pushed / under 3 GB on 2026-11-30.
// Gzip each one untouched for idleMs that no process has open. Search with zgrep; gunzip before `codex resume`.
function idleRollouts(files,open,now,idleMs){return files.filter(f=>f.path.endsWith('.jsonl')&&!open.has(f.path)&&now-f.mtimeMs>=idleMs);}
function listRollouts(dir){
  const out=[];const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);
    if(e.isDirectory())walk(p);else if(e.isFile()&&e.name.endsWith('.jsonl'))out.push({path:p,mtimeMs:fs.statSync(p).mtimeMs});}};
  try{walk(dir);}catch(e){if(e.code!=='ENOENT')throw e;}return out;
}
function openFiles(){
  const s=new Set();let pids=[];try{pids=fs.readdirSync('/proc').filter(p=>/^\d+$/.test(p));}catch{return s;}
  for(const p of pids){let fds;try{fds=fs.readdirSync(`/proc/${p}/fd`);}catch{continue;}for(const fd of fds){try{s.add(fs.readlinkSync(`/proc/${p}/fd/${fd}`));}catch{}}}
  return s;
}
async function gzipIdleRollouts({config,state}){
  const cfg=config.rolloutGzip||{};if(cfg.enabled===false)return;
  const now=Date.now();if(state.rolloutGzip?.lastRunAt&&now-state.rolloutGzip.lastRunAt<(cfg.everyMs??600000))return;
  const todo=idleRollouts(listRollouts(cfg.dir||path.join(os.homedir(),'.codex/sessions')),openFiles(),now,cfg.idleMs??7200000);
  let gzipped=0,savedBytes=0;
  for(const f of todo){
    const gz=f.path+'.gz',tmp=gz+'.tmp';
    try{
      if(fs.existsSync(gz))continue;
      const before=fs.statSync(f.path);
      await pipeline(fs.createReadStream(f.path),zlib.createGzip({level:6}),fs.createWriteStream(tmp));
      if(fs.statSync(f.path).mtimeMs!==before.mtimeMs){fs.rmSync(tmp,{force:true});continue;} // written meanwhile: keep it
      fs.utimesSync(tmp,before.atime,before.mtime);fs.renameSync(tmp,gz);fs.unlinkSync(f.path);
      gzipped++;savedBytes+=before.size-fs.statSync(gz).size;
    }catch(e){fs.rmSync(tmp,{force:true});}
  }
  state.rolloutGzip={lastRunAt:now,gzipped,savedBytes};
}
// scratch/runs grows ~1 GB/day. Owner policy (2026-12-01): keep the last day in full; older runs keep
// result.json, headline screenshots, the newest image, saves, .wasm/.iso, small notes, git-tracked files and
// anything read in the last 3 days. Runs ops/prune-runs.js in the background at most once per everyMs.
const RUN_PRUNE_ARGS=['--keep-ext=.wasm,.iso','--min-age-days=1','--keep-latest-images=1','--old-keep-fields=screenshot,gameplayScreenshots','--keep-read-days=3','--prune-text-ext=.json,.jsonl,.ndjson,.log'];
function runPruneDue(cfg,last,now){return cfg.enabled!==false&&(!last||now-last>=(cfg.everyMs??86400000));}
let runPruneActive=null;
function pruneRuns({root,config,state}){
  const cfg=config.runPrune||{},now=Date.now();
  if(runPruneActive||!runPruneDue(cfg,state.runPrune?.lastRunAt,now))return runPruneActive;
  state.runPrune={...(state.runPrune||{}),lastRunAt:now,running:true};
  runPruneActive=execFile(process.execPath,[path.join(root,'ops/prune-runs.js'),path.join(root,'scratch/runs'),...(cfg.args||RUN_PRUNE_ARGS),'--apply'],
    {cwd:root,timeout:cfg.timeoutMs??1800000,maxBuffer:64<<20})
    .then(({stdout})=>{const m=/DELETED (\d+) files, (\d+)M/.exec(stdout);state.runPrune={lastRunAt:now,deleted:m?+m[1]:null,freedMB:m?+m[2]:null};})
    .catch(e=>{state.runPrune={lastRunAt:now,error:String(e.message||e).slice(0,300)};})
    .finally(()=>{runPruneActive=null;});
  return runPruneActive;
}
async function run({root=path.resolve(__dirname,'..'),base=process.env.OPS_URL||'http://127.0.0.1:8098'}={}) {
  const dir=path.join(root,'scratch/work-watchdog');fs.mkdirSync(dir,{recursive:true});
  const lock=path.join(dir,'lock');
  try{fs.mkdirSync(lock);}catch{
    let pid;try{pid=Number(fs.readFileSync(path.join(lock,'pid'),'utf8'));process.kill(pid,0);}catch(e){
      if(e.code==='ESRCH' && pid>0){fs.rmSync(lock,{recursive:true});return run({root,base});}
    }
    throw Error('Work watchdog lock exists; verify its PID before restarting');
  }
  fs.writeFileSync(path.join(lock,'pid'),String(process.pid));
  let stopping=false;const stop=()=>{stopping=true;};process.on('SIGTERM',stop);process.on('SIGINT',stop);
  const read=(f,fallback)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
  const stateFile=path.join(dir,'state.json');let state=read(stateFile,{targets:{}});
  const save=()=>{fs.writeFileSync(stateFile+'.tmp',JSON.stringify(state,null,2)+'\n');fs.renameSync(stateFile+'.tmp',stateFile);};
  const request=async(url,body)=>{const r=await fetch(base+url,{signal:AbortSignal.timeout(15000),...(body?{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(`${url}: ${r.status} ${(await r.text()).slice(0,180)}`);return r.json();};
  try{while(!stopping){
    try{
      const config={...read(path.join(root,'ops/work-watchdog.json'),{enabled:false}),...read(path.join(dir,'control.json'),{})};
      await checkHealth({root,config,state});
      await gzipIdleRollouts({config,state});
      pruneRuns({root,config,state});
      // Queue on main/source/recipe change and each UTC day. This never runs an
      // engine locally: final CPU belongs exclusively to the quietrunner inbox.
      try { state.performanceGate=await require('../tools/perf-gate-job.cjs').tick({root,config:config.performanceGate||{}}); }
      catch(e) { state.performanceGate={status:'error',reason:e.message}; }
      const {snapshot,terminals}=await readWorkState(request);
      const watched=terminals.filter(t=>(config.terminals||[]).includes(t.id));
      for(const terminal of watched){
        const previous=state.targets[terminal.id]||{};
        const d=decide(snapshot,terminal,config,previous);state.targets[terminal.id]=d.record;
        d.record.unassignedSince=terminal.unassignedSince=unassigned(snapshot,terminal,config,previous);
        if(d.send){
          // Persist an attempt before delivery; uncertain sends must never replay immediately.
          d.record.attempts++;d.record.lastNudgeAt=Date.now();save();
          try{await request('/api/work-nudge',{terminalId:terminal.id,screenHash:terminal.screenHash,message:message(d.tasks,config)});d.record.reason='nudge delivered';}
          catch(e){d.record.reason='delivery not confirmed: '+e.message;}
          fs.appendFileSync(path.join(dir,'events.jsonl'),JSON.stringify({at:new Date().toISOString(),terminalId:terminal.id,...d.record})+'\n');
        }
      }
      const dd=dispatch(snapshot,watched,config,state.dispatch);state.dispatch=dd.record;
      if(dd.send){
        const target=watched.find(t=>t.id===config.dispatcher);
        dd.record.attempts++;dd.record.lastNudgeAt=Date.now();save();
        try{await request('/api/work-nudge',{terminalId:target.id,screenHash:target.screenHash,message:dispatchMessage(dd.workers)});dd.record.reason='dispatch nudge delivered';}
        catch(e){dd.record.reason='dispatch delivery not confirmed: '+e.message;}
        fs.appendFileSync(path.join(dir,'events.jsonl'),JSON.stringify({at:new Date().toISOString(),terminalId:target.id,dispatch:true,...dd.record})+'\n');
      }
      await inboxNudges({root,config,terminals,state,save,request,dir});
      state.goalKeeper??={};
      for(const terminal of watched){
        const g=goalStallDecision(terminal,config,state.goalKeeper[terminal.id]);state.goalKeeper[terminal.id]=g.record;
        if(!g.send)continue;
        g.record.lastResumeAt=Date.now();g.record.resumes++;save();
        try{await request('/api/work-nudge',{terminalId:terminal.id,screenHash:terminal.screenHash,kind:'goal-resume',message:'/goal resume'});g.record.reason='goal resume delivered';}
        catch(e){g.record.reason='goal resume not confirmed: '+e.message;}
        fs.appendFileSync(path.join(dir,'events.jsonl'),JSON.stringify({at:new Date().toISOString(),terminalId:terminal.id,goalKeeper:true,...g.record})+'\n');
      }
      state.error=null;
    }catch(e){state.error=e.message;console.error(e.message);}
    state.checkedAt=new Date().toISOString();state.pid=process.pid;save();
    if(process.argv.includes('--once'))break;
    for(let n=0;n<30&&!stopping;n++)await new Promise(r=>setTimeout(r,1000));
  }}finally{fs.rmSync(lock,{recursive:true,force:true});}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run,readWorkState,eligible,decide,message,unassigned,dispatch,dispatchMessage,inboxNudges,queueCodexInbox,goalStallDecision,healthProblems,healthDecision,idleRollouts,gzipIdleRollouts,RUN_PRUNE_ARGS,runPruneDue,pruneRuns};

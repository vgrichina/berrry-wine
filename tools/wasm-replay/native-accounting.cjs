'use strict';

// The transport is the counter's parent, never its measured child. wait4
// includes every engine thread from exec through exit. Independently inspect
// all task children; wrappers, descendants and unobserved scopes fail closed.
const fs = require('node:fs'), cp = require('node:child_process');
const path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
let counter;
function counterPath() {
  if (counter) return counter;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-engine-counter-'));
  process.once('exit', () => fs.rmSync(dir, {recursive:true, force:true}));
  counter = path.join(dir, 'cpurun');
  cp.execFileSync('cc', ['-O2', '-o', counter, path.join(__dirname, '../wat-microbench/cpurun.c')], {timeout:30000});
  return counter;
}
function identity(executable) {
  const realpath = fs.realpathSync(executable), bytes = fs.readFileSync(realpath);
  if (bytes.subarray(0,4).toString('hex') !== '7f454c46') throw Error('native accounting requires actual ELF engine, not wrapper');
  return {realpath, sha256:sha(bytes), format:'ELF'};
}
function watch(child, engine, counter, fail) {
  const counterSha256 = sha(fs.readFileSync(counter));
  let enginePid=null, startToken=null, observations=0, custodyError=null;
  const descendants = new Map();
  const state = pid => {const raw=fs.readFileSync('/proc/'+pid+'/stat','utf8'),s=raw.slice(raw.lastIndexOf(')')+2).split(/\s+/);return {phase:s[0],start:s[19]};};
  const token = pid => state(pid).start;
  const observedExit = pid => {const s=state(pid);return pid===enginePid&&s.start===startToken&&observations>0&&['Z','X'].includes(s.phase);};
  const children = pid => [...new Set(fs.readdirSync('/proc/'+pid+'/task').flatMap(t =>
    fs.readFileSync('/proc/'+pid+'/task/'+t+'/children','utf8').trim().split(/\s+/).filter(Boolean).map(Number)))];
  const poll = () => {
    let pid=null;
    try {
      const ids=children(child.pid);
      if (!ids.length) return;
      if (ids.length!==1) throw Error('counter child ambiguity');
      pid=ids[0];
      // Linux removes the executable link while an exited child awaits wait4.
      // Only a previously observed engine with the same start token may close.
      if(observedExit(pid))return;
      const exe=fs.realpathSync('/proc/'+pid+'/exe');
      if (enginePid===null && exe===counter) return;
      if (exe!==engine.realpath) throw Error('actual engine executable mismatch');
      const start=token(pid);
      if (enginePid!==null && (pid!==enginePid || start!==startToken)) throw Error('engine identity changed');
      enginePid=pid;startToken=start;observations++;
      const queue=children(pid);
      while(queue.length) {const p=queue.shift();if(descendants.has(p))continue;descendants.set(p,token(p));queue.push(...children(p));}
      if(descendants.size) throw Error('engine descendants unsupported');
    } catch(e) {
      if(e.code==='EACCES'&&pid!==null)try{if(observedExit(pid))return;}catch(exitError){if(!['ENOENT','ESRCH'].includes(exitError.code)){custodyError=exitError.message;fail(exitError);return;}}
      if(!['ENOENT','ESRCH'].includes(e.code)){custodyError=e.message;fail(e);}
    }
  };
  const timer=setInterval(poll,1);
  return () => {
    clearInterval(timer);
    let leaked=false;
    try {process.kill(-child.pid,0);leaked=true;process.kill(-child.pid,'SIGKILL');} catch(e){if(e.code!=='ESRCH')leaked=true;}
    for(const [pid,start] of descendants)try{if(token(pid)===start)process.kill(pid,'SIGKILL');}catch(e){if(!['ENOENT','ESRCH'].includes(e.code))custodyError=e.message;}
    return {schemaVersion:1,source:'independent-proc-task-children-poll',target:'engine-process',counterPid:child.pid,
      enginePid,startToken,observations,descendants:[...descendants.keys()],descendantTokens:Object.fromEntries(descendants),
      leaked,custodyError,identity:engine,counterSha256,
      identityUnchanged:sha(fs.readFileSync(engine.realpath))===engine.sha256 && sha(fs.readFileSync(counter))===counterSha256};
  };
}
function accept(stderr, closure, custody) {
  const lines=stderr.split(/\r?\n/).filter(s=>s.startsWith('CPURUN'));
  const m=lines.length===1 && /^CPURUN (\d+) (\d+) 0$/.exec(lines[0]);
  if(!m || closure.code!==0 || closure.signal!==null || !closure.stdoutEOF || !closure.stderrEOF ||
    custody?.target!=='engine-process' || custody.source!=='independent-proc-task-children-poll' ||
    custody.schemaVersion!==1 || !Number.isSafeInteger(custody.counterPid) || custody.counterPid<=0 ||
    !Number.isSafeInteger(custody.enginePid) || custody.enginePid<=0 || custody.enginePid===custody.counterPid ||
    !/^\d+$/.test(custody.startToken) || !Number.isSafeInteger(custody.observations) || !(custody.observations>0) ||
    !Array.isArray(custody.descendants) || custody.descendants.length || Object.keys(custody.descendantTokens||{}).length ||
    !/^[a-f0-9]{64}$/.test(custody.counterSha256) || custody.identity?.format!=='ELF' ||
    !path.isAbsolute(custody.identity.realpath) || !/^[a-f0-9]{64}$/.test(custody.identity.sha256) ||
    custody.leaked || custody.custodyError || !custody.identityUnchanged) throw Error('unverified native engine CPU custody/termination');
  const userMicroseconds=Number(m[1]),systemMicroseconds=Number(m[2]);
  if(![userMicroseconds,systemMicroseconds,userMicroseconds+systemMicroseconds].every(Number.isSafeInteger) || userMicroseconds<=0)
    throw Error('invalid native engine CPU counters');
  return {source:'process-user-system',scope:'whole-process',allThreads:true,descendants:'none',
    counterApi:'wait4(child).ru_utime+ru_stime',target:'engine-process',userMicroseconds,systemMicroseconds};
}
module.exports={counterPath,identity,watch,accept};

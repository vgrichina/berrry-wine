'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const a = require('node:assert/strict');
const {once} = require('node:events');
const reg = require('../ops/worker-registry.cjs');
const launch = require('../ops/launch-worker.cjs');
if (process.platform !== 'linux') { console.log('SKIP worker registration requires Linux /proc identities'); process.exit(77); }
let checks = 0;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-worker-registration-'));
const state = path.join(root, 'scratch/usage-watch');
fs.mkdirSync(state, {recursive: true});
const rowsFile = path.join(state, 'rows.json');
fs.writeFileSync(rowsFile, '[]');
const children = new Set();
const modulePath = require.resolve('../ops/worker-registry.cjs');
const target = path.join(root, 'target.cjs');
fs.writeFileSync(target, `
const fs=require('node:fs'),path=require('node:path');
const out=process.argv[process.argv.indexOf('--output-last-message')+1];
const dir=path.dirname(out),r=JSON.parse(fs.readFileSync(path.join(dir,'worker-registration.json')));
const registry=require(process.env.REGISTRY_MODULE),me=registry.identity(process.pid);
if(r.child!==process.pid||r.childStart!==me.start||!r.approvedBeforeExec)throw Error('exec before registration');
fs.writeFileSync(path.join(dir,'target-started.json'),JSON.stringify({pid:process.pid,start:me.start,registered:true}));
let text='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>text+=x);
process.stdin.on('end',()=>{fs.writeFileSync(out,text);console.log('target-complete');});
`);
const entry = path.join(state, 'start-worker.cjs');
fs.writeFileSync(entry, `
const fs=require('node:fs'),path=require('node:path');
const reg=require(process.env.REGISTRY_MODULE),task=process.argv[2],out=process.argv[3];
const grant=reg.claimGrant(process.env.GRANT,{root:process.env.FIXTURE_ROOT,taskFile:task,outputDirectory:out});
const options={grant,resources:()=>({ram:Number(process.env.RAM||3000000000),disk:6000000000}),
 onRegistered:async row=>{process.send({kind:'held',row});if(process.env.PAUSE==='1')await new Promise(r=>process.once('message',r));}};
if(process.env.FAIL_WRITE==='1')options.write=()=>{throw Error('authored registration write failure');};
const env={...process.env};delete env.NODE_CHANNEL_FD;delete env.NODE_CHANNEL_SERIALIZATION_MODE;
const child=reg.spawnRegistered(process.execPath,[process.env.TARGET,'--profile','wine-worker','--output-last-message',path.join(out,'final.txt')],{cwd:process.env.FIXTURE_ROOT,stdio:['pipe','pipe','pipe'],env},options);
child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);child.stdin.end('untouched prompt');
process.on('SIGTERM',()=>child.kill('SIGTERM'));
child.once('close',(code,signal)=>{process.send({kind:'closed',code,signal,registrationError:child.registrationError||null});if(process.connected)process.disconnect();process.exitCode=code===0?0:1;});
`);

let next = 0;
function fixture(options = {}) {
  const name = 'case-' + (++next), taskFile = path.join(state, name + '.task.txt'), out = path.join(state, name);
  fs.writeFileSync(taskFile, 'fixture'); fs.mkdirSync(out);
  const grantPath = path.join(state, name + '.grant.json');
  const grant = {version: 1, taskFile, outputDirectory: out, rowsFile, label: name, priority: 3,
    expiresAt: new Date(Date.now() + 60000).toISOString()};
  fs.writeFileSync(grantPath, JSON.stringify(grant), {mode: 0o600});
  const child = cp.spawn(process.execPath, [entry, taskFile, out], {stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: {...process.env, REGISTRY_MODULE: modulePath, TARGET: target, FIXTURE_ROOT: root, GRANT: grantPath,
      PAUSE: options.pause === false ? '0' : '1', FAIL_WRITE: options.failWrite ? '1' : '0', RAM: String(options.ram || 3000000000)}});
  children.add(child);
  const messages = [], waiters = [];
  child.on('message', message => { messages.push(message); for (const w of [...waiters]) if (w.kind === message.kind) { waiters.splice(waiters.indexOf(w), 1); clearTimeout(w.timer); w.resolve(message); } });
  let stderr = ''; child.stderr.on('data', b => { stderr += b; }); child.stdout.resume();
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => { children.delete(child); resolve({code, signal, stderr}); });
  });
  function message(kind) {
    const prior = messages.find(x => x.kind === kind); if (prior) return Promise.resolve(prior);
    return new Promise((resolve, reject) => { const w = {kind, resolve}; w.timer = setTimeout(() => reject(Error('fixture message timeout: ' + kind + '\n' + stderr)), 10000); waiters.push(w); });
  }
  return {child, taskFile, out, grantPath, grant, closed, message};
}
function facts(count = 4) {
  const rows = [], models = [], launchers = [];
  for (let i = 0; i < count; i++) {
    const out = path.join(state, 'facts-' + i), task = out + '.task.txt';
    rows.push({child: 200 + i, childStart: 's' + i, launcher: 100 + i, launcherStart: 'l' + i, out, task, registration: {version: 1, phase: 'pre-exec'}});
    models.push({pid: 200 + i, start: 's' + i, parent: 100 + i, uid: process.getuid(), args: ['/opt/codex','--profile','wine-worker','--output-last-message',out+'/final.txt']});
    launchers.push({pid: 100 + i, start: 'l' + i, uid: process.getuid(), args: ['node',entry,task,out]});
  }
  return {root, own: {pid: 200, start: 's0'}, rows, models, launchers, uid: process.getuid(), ram: 3000000000, disk: 6000000000};
}
function pass(edit = () => {}) { const x = facts(); edit(x); a(reg.checkFacts(x).pass); checks++; }
function reject(edit) { const x = facts(); edit(x); a.throws(() => reg.checkFacts(x)); checks++; }

(async () => {
  pass(); pass(x => { x.models = x.models.slice(0, 1); });
  pass(x => { x.models = x.models.slice(0, 2); x.ram = 2500000000; });
  reject(x => { x.ram = 2999999999; });
  reject(x => { x.models = x.models.slice(0, 1); x.ram = 2499999999; });
  reject(x => { x.models = x.models.slice(0, 1); x.ram = 2900000000; x.admission = true; });
  reject(x => { x.disk--; }); reject(x => { x.ram = NaN; });
  reject(x => { x.models[0].start = 'reused'; }); reject(x => { x.launchers[0].start = 'reused'; });
  reject(x => { x.models[0].uid = -1; }); reject(x => { x.launchers[0].uid = -1; });
  reject(x => { x.models[0].parent = 1; }); reject(x => { x.models[0].args[2] = 'foreign'; });
  reject(x => { x.models[0].args[4] = '/tmp/foreign'; }); reject(x => { x.rows.shift(); });
  reject(x => { x.rows[0].registration.phase = 'after-exec'; }); reject(x => { x.rows[0].out += '/../escape'; });
  reject(x => { x.launchers.shift(); }); reject(x => { x.models.shift(); });
  const order = [], x = facts(2);
  const identity = pid => x.models.concat(x.launchers).find(y => y.pid === pid) || null;
  const result = reg.verifyFleet(x.own, 'unused', false, {root, listModels() { order.push('models'); return x.models; }, readRows() { order.push('rows'); return x.rows; }, identity, resources: () => ({ram:x.ram,disk:x.disk})});
  a.equal(result.modelCount,2); a.deepEqual(order,['models','rows']); checks++;
  a.equal(reg.verifyFleet(x.own,'unused',false,{root,listModels:()=>x.models,readRows:()=>x.rows.slice(0,1),identity:pid=>pid===201?null:identity(pid),resources:()=>({ram:x.ram,disk:x.disk})}).modelCount,1); checks++;
  a.throws(()=>reg.verifyFleet(x.own,'unused',false,{root,listModels:()=>x.models,readRows:()=>x.rows.slice(0,1),identity,resources:()=>({ram:x.ram,disk:x.disk})}),/unapproved model/); checks++;
  let approvals=x.rows.slice(0,1);
  const stale=approvals.slice();
  const born=()=>{approvals=x.rows;return x.models;};
  a.throws(()=>reg.checkFacts({...x,rows:stale,models:born()}),/unapproved model/); checks++;
  approvals=x.rows.slice(0,1);
  a.equal(reg.verifyFleet(x.own,'unused',false,{root,listModels:born,readRows:()=>approvals,identity,resources:()=>({ram:x.ram,disk:x.disk})}).modelCount,2); checks++;
  a.equal(reg.verifyFleet(x.own,'unused',false,{root,listModels:()=>x.models,readRows:()=>x.rows,identity:pid=>pid===201?{...identity(pid),state:'Z',args:[]}:identity(pid),resources:()=>({ram:x.ram,disk:x.disk})}).modelCount,1); checks++;
  let ended=false;
  a.equal(reg.verifyFleet(x.own,'unused',false,{root,listModels:()=>x.models,readRows:()=>x.rows,identity:pid=>{if(pid===101){ended=true;return null;}return pid===201&&ended?null:identity(pid);},resources:()=>({ram:x.ram,disk:x.disk})}).modelCount,1); checks++;
  a.throws(()=>reg.verifyFleet(x.own,'unused',false,{root,listModels:()=>x.models,readRows:()=>x.rows,identity:pid=>pid===101?null:identity(pid),resources:()=>({ram:x.ram,disk:x.disk})}),/launcher absent/);checks++;

  // fork() briefly exposes the parent's Codex argv before the tool execs bash.
  // The actual model remains registered; the same-identity shell is not a model.
  function forkCensus(edit = () => {}) {
    const f = facts(2), parent = f.models[1];
    const sampled = {...parent, pid: 400, start: 'fork1', parent: parent.pid, args: [...parent.args]};
    const current = {...sampled, args: ['/bin/bash', '-c', 'true']};
    const state = {f, sampled, current, parent: {...parent}};
    edit(state);
    const read = pid => pid === sampled.pid ? state.current : pid === parent.pid ? state.parent : f.models.concat(f.launchers).find(y => y.pid === pid) || null;
    return reg.verifyFleet(f.own, 'unused', false, {root, listModels: () => [...f.models, sampled], readRows: () => f.rows,
      identity: read, resources: () => ({ram:f.ram, disk:f.disk})});
  }
  a.equal(forkCensus().modelCount, 2); checks++;
  for (const edit of [
    s => { s.current.start = 'reused'; },
    s => { s.current.uid++; },
    s => { s.current.parent = 1; },
    s => { s.sampled.args = [...s.sampled.args, '--different']; },
    s => { s.parent.start = 'reused-parent'; },
    s => { s.parent.args = ['/bin/bash']; },
    s => { s.parent = null; },
    s => { s.f.rows.pop(); },
    s => { s.current.args = [...s.sampled.args]; },
    s => { s.f.rows.push({child:s.sampled.pid, childStart:s.sampled.start}); },
  ]) { a.throws(() => forkCensus(edit)); checks++; }
  a.throws(() => reg.verifyFleet(x.own, 'unused', false, {root, listModels: () => x.models, readRows: () => x.rows,
    identity: pid => pid === 201 ? {...identity(pid), args: ['/bin/bash']} : identity(pid), resources: () => ({ram:x.ram,disk:x.disk})})); checks++;

  const one = fixture(); const held = await one.message('held');
  a.equal(reg.identity(held.row.child).args[0], '/bin/bash');
  a(fs.existsSync(path.join(one.out,'worker-registration.json'))); a(!fs.existsSync(path.join(one.out,'target-started.json'))); checks++;
  one.child.send('release'); const done = await one.closed; a.equal(done.code,0,done.stderr);
  const targetState=JSON.parse(fs.readFileSync(path.join(one.out,'target-started.json')));
  a.equal(targetState.pid,held.row.child); a.equal(targetState.start,held.row.childStart); a.equal(fs.readFileSync(path.join(one.out,'final.txt'),'utf8'),'untouched prompt'); checks++;
  await reg.retire(rowsFile,held.row); a.equal(JSON.parse(fs.readFileSync(rowsFile)).length,0); checks++;

  const bad = fixture({failWrite:true,pause:false}); const badDone=await bad.closed;
  a.notEqual(badDone.code,0); a(!fs.existsSync(path.join(bad.out,'target-started.json'))); a.match((await bad.message('closed')).registrationError,/write failure/); checks++;
  for(const row of JSON.parse(fs.readFileSync(rowsFile)))await reg.retire(rowsFile,row);

  const cancel = fixture(); const pending=await cancel.message('held'); cancel.child.kill('SIGTERM'); await cancel.closed;
  a(!fs.existsSync(path.join(cancel.out,'target-started.json'))); await reg.retire(rowsFile,pending.row); checks++;

  const left=fixture(),right=fixture(); const [lh,rh]=await Promise.all([left.message('held'),right.message('held')]);
  a.equal(JSON.parse(fs.readFileSync(rowsFile)).length,2); a(!fs.existsSync(path.join(left.out,'target-started.json'))); a(!fs.existsSync(path.join(right.out,'target-started.json'))); checks++;
  left.child.send('release');right.child.send('release');const both=await Promise.all([left.closed,right.closed]);for(const r of both)a.equal(r.code,0,r.stderr);
  await Promise.all([reg.retire(rowsFile,lh.row),reg.retire(rowsFile,rh.row)]);a.equal(JSON.parse(fs.readFileSync(rowsFile)).length,0); checks++;

  const grantCase=fixture({pause:false});await grantCase.closed;
  a.throws(()=>reg.claimGrant(grantCase.grantPath,{root,taskFile:grantCase.taskFile,outputDirectory:grantCase.out}),/EEXIST/);checks++;
  const makeGrant=(name,edit=()=>{})=>{
    const taskFile=path.join(state,name+'.task.txt'),out=path.join(state,name),file=path.join(state,name+'.grant.json');
    fs.writeFileSync(taskFile,'fixture');const data={version:1,taskFile,outputDirectory:out,rowsFile,label:name,priority:3,expiresAt:new Date(Date.now()+60000).toISOString()};
    edit(data);fs.writeFileSync(file,JSON.stringify(data),{mode:0o600});return{file,taskFile,out};
  };
  const expired=makeGrant('expired',g=>{g.expiresAt='2000-01-01T00:00:00Z';});
  a.throws(()=>reg.claimGrant(expired.file,{root,taskFile:expired.taskFile,outputDirectory:expired.out}),/expired/);checks++;
  const publicGrant=makeGrant('public');fs.chmodSync(publicGrant.file,0o644);
  a.throws(()=>reg.claimGrant(publicGrant.file,{root,taskFile:publicGrant.taskFile,outputDirectory:publicGrant.out}),/private owned/);checks++;
  const wrong=makeGrant('wrong');a.throws(()=>reg.claimGrant(wrong.file,{root,taskFile:wrong.taskFile,outputDirectory:wrong.out+'other'}));checks++;

  const original=["const ROOT = path.resolve(__dirname, '../..');",
    'async function gzipWorker(codexBin, args, prompt, outputDirectory, errorFD) {',
    "    child = cp.spawn(codexBin, args, {});",
    "    if (childClose.signal) failure ||= new Error('worker signal ' + childClose.signal);",'}',
    "async function launchWorker(taskFile, outputDirectory, {eventCompression = process.env.WINE_WORKER_EVENT_COMPRESSION || 'none'} = {}) {",
    "  const body = fs.readFileSync(taskFile, 'utf8');",
    "streamedResult = await gzipWorker(codexBin, args, body + '\\n' + POLICY, outputDirectory, errorFD);",
    'const child = cp.spawn(codexBin, args, {});',
    'child.once("close", (code, signal) => {',
    '          if (signal) launcherError ||= `worker signal ${signal}`;', '});','}'].join('\n');
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  const patched=launch.patchSource(original,{legacyHash:hash(original)});
  a(patched.includes(launch.MARKER)&&patched.includes('registrationGrant')&&patched.includes('spawnRegistered'));checks++;
  a.equal(launch.patchSource(patched,{legacyHash:hash(original),patchedHash:hash(patched)}),patched);checks++;
  a.throws(()=>launch.patchSource(original+'\n',{legacyHash:hash(original)}),/unreviewed/);checks++;
  const ambiguous=original.replace('child = cp.spawn(codexBin, args, {});','child = otherSpawn(codexBin, args, {});');
  a.throws(()=>launch.patchSource(ambiguous,{legacyHash:hash(ambiguous)}),/exactly two/);checks++;
  fs.writeFileSync(entry,original);
  a.throws(()=>launch.installEntry({root,entry,processRows:[{args:[entry]}]}),/legacy launchers/);checks++;
  console.log('PASS worker registration: '+checks+' boundary, ordering, cancellation, process and concurrency checks');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;}).finally(async()=>{
  for(const child of children){if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');}
  await Promise.allSettled([...children].map(child=>once(child,'close')));
  fs.rmSync(root,{recursive:true,force:true});
});

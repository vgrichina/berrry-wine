'use strict';
// Ordinary Node children only. No worker launcher entry point is executed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {once} = require('node:events');
const {build} = require('../tools/launcher-signal-audit.cjs');
const helper = path.resolve(__dirname, '../tools/launcher-signal-audit.cjs');
const launcher = path.resolve(__dirname, '../scratch/usage-watch/start-worker.cjs');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-signal-test-'));
const binary = path.join(temporary, 'audit.node');
const children = new Set();
let checks = 0;
function spawn(script) {
  const child = cp.spawn(process.execPath, ['-e', script], {stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
  children.add(child);
  let stderr = '';
  child.stderr.on('data', data => { stderr += data; });
  const messages = [], waiters = [];
  child.on('message', value => { if (waiters.length) waiters.shift()(value); else messages.push(value); });
  const closed = once(child, 'close').then(([code, signal]) => {
    children.delete(child); return {code, signal, stderr};
  });
  return {child, closed, next: () => messages.length ? Promise.resolve(messages.shift()) : new Promise(resolve => waiters.push(resolve))};
}
const base = `const fs=require('node:fs'); const {startAudit}=require(${JSON.stringify(helper)});
const binary=${JSON.stringify(binary)}; const file=${JSON.stringify(path.join(temporary, 'signals.jsonl'))};`;
async function helperControls() {
  build(binary);
  const p = spawn(base + `
let count=0; const handler=()=>{count++; audit.flush(); process.send({count});};
process.on('SIGTERM',handler); process.on('SIGINT',handler);
// Warm up Node's IPC and filesystem before counting the audit pipe.
fs.readdirSync('/proc/self/fd');
const before=fs.readdirSync('/proc/self/fd').length;
const audit=startAudit({file,binary});
process.send({ready:audit.summary, before, during:fs.readdirSync('/proc/self/fd').length});
process.on('message',()=>{audit.dispose(); audit.dispose();
const after=fs.readdirSync('/proc/self/fd').length;
const again=startAudit({file,binary}); again.dispose();
process.send({after,again:again.summary}); process.disconnect();});`);
  const ready = await p.next();
  assert.equal(ready.ready.status, 'READY');
  assert.equal(ready.during, ready.before + 2);
  const started = Date.now();
  for (const [i, signal] of ['SIGTERM', 'SIGINT', 'SIGTERM', 'SIGINT'].entries()) {
    p.child.kill(signal);
    assert.equal((await p.next()).count, i + 1);
  }
  p.child.send('dispose');
  const disposed = await p.next();
  assert.equal(disposed.after, ready.before);
  assert.equal(disposed.again.status, 'UNKNOWN');
  assert.deepEqual(await p.closed, {code: 0, signal: null, stderr: ''});
  const rows = fs.readFileSync(path.join(temporary, 'signals.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).filter(row => row.event === 'signal');
  assert.equal(rows.length, 4);
  for (const row of rows) {
    assert.equal(row.senderPID, process.pid); assert.equal(row.senderUID, process.getuid());
    assert.equal(row.receiverPID, p.child.pid); assert.equal(row.signalCode, 0);
    assert.equal(row.status, 'OBSERVED'); assert.match(row.receiverStartTicks, /^\d+$/);
    assert.ok(row.seconds * 1000 + row.nanoseconds / 1e6 >= started - 1);
    assert.ok(row.seconds * 1000 + row.nanoseconds / 1e6 <= Date.now());
  }
  console.log(JSON.stringify({control: 'actual external sender', rows}));
  checks++;
  // Default disposition is refused; after disposal Node's default termination
  // must return when the final JS listener is removed.
  for (const mode of ['default', 'disposed', 'replaced', 'missing', 'unwritable']) {
    const q = spawn(base + `
const handler=()=>{};
if (${JSON.stringify(mode)}!=='default') {process.on('SIGTERM',handler);process.on('SIGINT',handler);}
const audit=startAudit({file:${mode === 'unwritable' ? JSON.stringify(temporary) : 'file'},binary:${mode === 'missing' ? JSON.stringify(path.join(temporary, 'absent.node')) : 'binary'}});
if (${JSON.stringify(mode)}==='replaced') {process.removeListener('SIGTERM',handler);process.on('SIGTERM',()=>{process.send('replacement');});}
audit.dispose();
if (${JSON.stringify(mode)}!=='replaced') process.removeAllListeners('SIGTERM');
process.send(audit.summary);setInterval(()=>{},1000);`);
    const summary = await q.next();
    if (['default', 'missing', 'unwritable'].includes(mode)) assert.equal(summary.status, 'UNKNOWN');
    q.child.kill('SIGTERM');
    if (mode === 'replaced') { assert.equal(await q.next(), 'replacement'); q.child.kill('SIGKILL'); }
    const exit = await q.closed;
    assert.equal(exit.signal, mode === 'replaced' ? 'SIGKILL' : 'SIGTERM');
    assert.equal(exit.stderr, ''); checks++;
  }
  // A queued signal may land before install, during disposal or after it.
  // Keep the original listeners live through every boundary, then prove they
  // still receive signals and the pipe is closed. Separate fresh processes
  // avoid mutating saved handler state across installation lifetimes.
  for (let i = 0; i < 12; i++) {
    const q = spawn(base + `
let count=0;const h=()=>{count++;};process.on('SIGTERM',h);process.on('SIGINT',h);
process.send('ready');process.on('message',()=>{
const before=fs.readdirSync('/proc/self/fd').length;
const a=startAudit({file,binary});a.dispose();
setTimeout(()=>{process.send({count,before,after:fs.readdirSync('/proc/self/fd').length});process.disconnect();},30);});`);
    assert.equal(await q.next(), 'ready');
    q.child.send('go'); q.child.kill(i % 2 ? 'SIGINT' : 'SIGTERM');
    const result = await q.next();
    assert.ok(result.count >= 1); assert.equal(result.before, result.after);
    assert.equal((await q.closed).code, 0); checks++;
  }
}
async function siginfoChainControl() {
  // Exercise the alternate saved SA_SIGINFO disposition as well as libuv's
  // ordinary handler. This fixture runs inside an ordinary Node child.
  const source = path.join(temporary, 'chain.c'), addon = path.join(temporary, 'chain.node');
  fs.writeFileSync(source, `#define _GNU_SOURCE
#include <node_api.h>
#include <signal.h>
static volatile sig_atomic_t count, sender, masked, unblocked;
static void h(int n, siginfo_t *i, void *u) {
  (void)u; sigset_t mask; sigprocmask(SIG_SETMASK, NULL, &mask);
  count++; sender=i->si_pid; masked=sigismember(&mask,SIGUSR1);
  unblocked=!sigismember(&mask,n);
}
static napi_value install(napi_env e,napi_callback_info c) {
  (void)c; struct sigaction a={0}; a.sa_sigaction=h;
  a.sa_flags=SA_SIGINFO|SA_NODEFER|SA_RESTART;sigemptyset(&a.sa_mask);sigaddset(&a.sa_mask,SIGUSR1);
  sigaction(SIGTERM,&a,NULL);sigaction(SIGINT,&a,NULL);
  napi_value v;napi_get_undefined(e,&v);return v;
}
static napi_value readcount(napi_env e,napi_callback_info c) {
  (void)c;napi_value v;napi_create_array_with_length(e,4,&v);
  int values[]={count,sender,masked,unblocked};
  for(int j=0;j<4;j++){napi_value x;napi_create_int32(e,values[j],&x);napi_set_element(e,v,j,x);}return v;
}
static napi_value init(napi_env e,napi_value x) {
  napi_property_descriptor p[]={{"install",NULL,install,NULL,NULL,NULL,napi_default,NULL},{"read",NULL,readcount,NULL,NULL,NULL,napi_default,NULL}};
  napi_define_properties(e,x,2,p);return x;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
`);
  const headers = path.resolve(path.dirname(process.execPath), '../include/node');
  cp.execFileSync('cc', ['-std=c11', '-shared', '-fPIC', '-I' + (fs.existsSync(path.join(headers, 'node_api.h')) ? headers : '/usr/include/node'), source, '-o', addon], {timeout: 30000});
  const q = spawn(base + `const chain=require(${JSON.stringify(addon)});chain.install();
const audit=startAudit({file,binary});process.send(audit.summary.status);
let phase=0;process.on('message',()=>{
if(phase++===0){audit.dispose();process.send(chain.read());}
else{process.send(chain.read());process.disconnect();}});`);
  assert.equal(await q.next(), 'READY');
  q.child.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 30)); q.child.send('dispose');
  assert.deepEqual(await q.next(), [1, process.pid, 1, 1]);
  q.child.kill('SIGINT');
  await new Promise(resolve => setTimeout(resolve, 30)); q.child.send('finish');
  assert.deepEqual(await q.next(), [2, process.pid, 1, 1]);
  assert.equal((await q.closed).code, 0); checks++;
}
async function boundedDrainControl() {
  const q = spawn(base + `process.on('SIGTERM',()=>process.send('signal'));process.on('SIGINT',()=>{});
const a=startAudit({file,binary});process.send(a.summary.status);
process.on('message',()=>{a.dispose();process.send(a.summary);process.disconnect();});`);
  assert.equal(await q.next(), 'READY');
  for (let i = 0; i < 180; i++) { q.child.kill('SIGTERM'); assert.equal(await q.next(), 'signal'); }
  q.child.send('dispose');
  assert.equal((await q.next()).status, 'UNKNOWN');
  assert.equal((await q.closed).code, 0); checks++;
}
async function launcherControls() {
  const {cancellation} = require(launcher);
  assert.equal(typeof cancellation, 'function');
  // Run the real cancellation function in an ordinary Node parent. Its child
  // is a Node fixture, never Codex. Both cooperative and stubborn dispositions.
  for (const mode of ['cooperative', 'stubborn', 'unknown']) {
    const q = spawn(`const cp=require('node:child_process');const fs=require('node:fs');
const {cancellation}=require(${JSON.stringify(launcher)});
const child=cp.spawn(process.execPath,['-e',${JSON.stringify("process.on('SIGTERM',()=>{process.send('SIGTERM');});process.on('SIGINT',()=>{process.send('SIGINT');});process.on('message',()=>process.exit(0));process.send('ready');setInterval(()=>{},1000);")}],{stdio:['ignore','ignore','pipe','ipc']});
const dispose=cancellation(child,err=>process.send({cancel:err.message}),${JSON.stringify(mode === 'unknown' ? temporary : path.join(temporary, mode + '.jsonl'))},${JSON.stringify(binary)});
process.send({audit:dispose.signalAudit.status});
child.on('message',m=>{process.send(m);if(m!=='ready'&&${JSON.stringify(mode)}==='cooperative') child.send('exit');});
child.on('close',(code,signal)=>{dispose();process.send({closed:signal});process.disconnect();});`);
    assert.deepEqual(await q.next(), {audit: mode === 'unknown' ? 'UNKNOWN' : 'READY'});
    assert.equal(await q.next(), 'ready');
    const start = Date.now(); q.child.kill('SIGTERM');
    assert.deepEqual(await q.next(), {cancel: 'launcher cancelled by SIGTERM'});
    assert.equal(await q.next(), 'SIGTERM');
    if (mode !== 'cooperative') {
      q.child.kill('SIGINT');
      assert.deepEqual(await q.next(), {cancel: 'launcher cancelled by SIGINT'});
      assert.equal(await q.next(), 'SIGINT');
    }
    assert.deepEqual(await q.next(), {closed: mode === 'cooperative' ? null : 'SIGKILL'});
    if (mode !== 'cooperative') assert.ok(Date.now() - start >= 1900);
    assert.equal((await q.closed).code, 0);
    if (mode !== 'unknown') {
      const rows = fs.readFileSync(path.join(temporary, mode + '.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
      assert.equal(rows[0].status, 'READY');
      assert.equal(rows.filter(row => row.event === 'signal').length, mode === 'cooperative' ? 1 : 2);
      assert.equal(rows[1].senderPID, process.pid);
    }
    checks++;
  }
}
(async () => {
  const deadline = setTimeout(() => { for (const child of children) child.kill('SIGKILL'); throw new Error('test deadline'); }, 25000);
  try {
    if (process.platform !== 'linux') { console.log('SKIP Linux SA_SIGINFO'); return; }
    await helperControls();
    await siginfoChainControl();
    await boundedDrainControl();
    if (!process.argv.includes('--helper-only')) await launcherControls();
    console.log(`PASS ${checks} signal provenance controls; Node ${process.version}`);
  } finally {
    clearTimeout(deadline);
    for (const child of children) child.kill('SIGKILL');
    fs.rmSync(temporary, {recursive: true, force: true});
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

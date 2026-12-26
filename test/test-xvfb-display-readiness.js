'use strict';

const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {spawn} = require('node:child_process');
const {waitForDisplay, identity} = require('../tools/xvfb-display-readiness.cjs');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const owner = {pid: 123, startToken: '456', parent: 10, pgid: 10, sid: 10, uid: 1000};
let cases = 0;
function fixture(options = {}) {
  const child = Object.assign(new EventEmitter(), {pid: 123, exitCode: null, signalCode: null,
    stdio: [null, null, null, new EventEmitter()]});
  const records = [];
  const promise = waitForDisplay({child, deadline: Date.now() + 500, observationMs: 10,
    readIdentity: () => owner, record: row => records.push(row), ...options});
  // Install rejection observation before dispatching synchronous controls.
  promise.catch(() => {});
  return {child, stream: child.stdio[3], records, promise};
}
async function failure(action, pattern, options) {
  const f = fixture(options);
  await action(f);
  await assert.rejects(f.promise, pattern);
  assert.equal(f.child.listenerCount('exit'), 0);
  assert.equal(f.stream.listenerCount('data'), 0);
  assert.equal(f.records.at(-1).kind, 'failed');
  cases++;
}

(async () => {
  const f = fixture();
  f.stream.emit('data', Buffer.from('12'));
  await sleep(45); // Multiple short observations preserve the original stream.
  assert(f.records.filter(r => r.kind === 'pending').length >= 2);
  f.stream.emit('data', Buffer.from('3\n'));
  assert.deepEqual((await f.promise).identity, owner);
  assert.equal((await f.promise).display, ':123');
  assert.equal(f.records.at(-1).rawBase64, Buffer.from('123\n').toString('base64'));
  cases++;
  await failure(f => f.child.emit('exit', 0, null), /child exit/);
  await failure(f => f.child.emit('exit', null, 'SIGTERM'), /child exit/);
  await failure(f => f.child.emit('close', 1, null), /child close/);
  await failure(f => f.stream.emit('end'), /EOF/);
  await failure(f => f.stream.emit('close'), /closed/);
  await failure(f => f.child.emit('error', Error('spawn failure')), /child error/);
  await failure(f => f.stream.emit('error', Error('read failure')), /displayfd error/);
  for (const data of ['abc\n', '12\n3\n', '-1\n', '01\n', '65536\n', '123456', '\n', Buffer.from([0xb1, 10])])
    await failure(f => f.stream.emit('data', Buffer.from(data)), /malformed/);
  await failure(f => f.stream.emit('data', Buffer.alloc(33, 49)), /oversized/);
  const cancellation = new AbortController();
  await failure(() => cancellation.abort(), /cancelled/, {signal: cancellation.signal});
  const already = new AbortController(); already.abort();
  await failure(() => {}, /cancelled/, {signal: already.signal});
  await failure(() => {}, /operation deadline/, {deadline: Date.now() + 30});
  await failure(() => {}, /operation deadline/, {deadline: Date.now() - 1});
  let current = owner;
  await failure(f => {current = {...owner, startToken: '789'}; f.stream.emit('data', Buffer.from('1\n'));},
    /identity changed/, {readIdentity: () => current});
  await failure(f => { f.child.exitCode = 0; f.stream.emit('data', Buffer.from('1\n')); }, /child exited/);
  await failure(f => { f.child.signalCode = 'SIGKILL'; f.stream.emit('data', Buffer.from('1\n')); }, /child exited/);
  await failure(f => { f.stream.destroyed = true; f.stream.emit('data', Buffer.from('1\n')); }, /closed/);
  current = owner;
  await failure(() => { current = {...owner, pgid: 999}; }, /identity changed/,
    {readIdentity: () => current});
  assert.throws(() => waitForDisplay({child: {}, deadline: Infinity}), /finite absolute/);
  cases++;

  // Bounded real delayed process, no X server/browser/game. Production defaults
  // cross the former 3s boundary on ONE handle and ONE displayfd publication.
  let spawns = 0;
  const child = (++spawns, spawn(process.execPath, ['-e',
    "const fs=require('node:fs');setTimeout(()=>{fs.writeSync(3,'42\\n');},3200);setTimeout(()=>process.exit(0),4500);"],
  {stdio: ['ignore', 'ignore', 'pipe', 'pipe']}));
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal})));
  const watchdog = setTimeout(() => child.kill('SIGKILL'), 7000);
  const records = [], original = identity(child.pid), handle = child, displayfd = child.stdio[3];
  try {
    const result = await waitForDisplay({child, deadline: Date.now() + 6000, record: row => records.push(row)});
    assert.equal(result.display, ':42');
    assert.deepEqual(result.identity, original);
    assert.equal(child, handle); assert.equal(child.stdio[3], displayfd); assert.equal(spawns, 1);
    assert(records.filter(r => r.kind === 'pending').length >= 2);
    assert.deepEqual(await closed, {code: 0, signal: null});
    assert.equal(child.stdio[3].readableEnded, true);
    cases++;
    console.log(JSON.stringify({pass: true, cases, delayedProcess: {spawns, identity: original,
      sameHandle: child === handle, sameDisplayfd: child.stdio[3] === displayfd, records, actualClose: true}}));
  } finally { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await closed; clearTimeout(watchdog); }
})().catch(error => {console.error(error); process.exitCode = 1;});

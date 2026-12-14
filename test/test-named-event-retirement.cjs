'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { NamedEventAuthority, NamedEventClient, settleRetirements } = require('../lib/named-event-authority');
const { ThreadManager } = require('../lib/thread-manager');
const { fork } = require('node:child_process');
const tick = () => new Promise(resolve => setImmediate(resolve));
const manager = () => {
  const memory = new WebAssembly.Memory({ initial: 2, maximum: 2, shared: true });
  const tm = new ThreadManager({}, memory, { exports: { get_sync_table: () => 0 } }, () => ({}));
  tm.enableNamedEventAuthority(); return tm;
};
async function main() {
  const authority = new NamedEventAuthority();
  const a = new NamedEventClient(authority.endpoint), b = new NamedEventClient(authority.endpoint);
  const ref = a.create('handoff');
  const waiting = a.registerWait(ref.handle, 10000, a.waitClock());
  const peer = b.open('handoff');
  const closed = a.shutdown();
  assert.equal(a.closed, true); assert.equal(a.shutdown(), closed);
  assert.equal(b.peek(peer.handle).refs, 1, 'lease release is synchronous, before shutdown Promise settles');
  assert.throws(() => a.waitStatus(waiting.waitId), { code: 'ECLOSED' });
  await closed;
  assert.equal(a.worker.threadId, -1, 'shutdown result joins the actual client Worker');
  const exit = once(authority.worker, 'exit');
  let drained = false;
  const retiring = authority.retire().then(() => { drained = true; });
  assert.equal(authority.retire(), authority.closing);
  await tick();
  assert.equal(drained, false, 'external live lease keeps its server');
  b.set(peer.handle); assert.equal(b.acquire(peer.handle), true);
  b.close(peer.handle); await b.shutdown();
  await retiring; await exit; await settleRetirements();
  assert.equal(authority.worker.threadId, -1);
  assert.equal(require('node:fs').existsSync(authority.directory), false);

  // Root process retirement while a real separate process owns a live lease.
  delete process.env.WINE_NAMED_EVENT_ENDPOINT;
  const treeOwner = manager(); treeOwner.createEvent(true, false, 'external-process');
  const peerProcess = fork(__filename, ['--peer', ThreadManager.namedEventEnvironment().WINE_NAMED_EVENT_ENDPOINT], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  const peerClose = once(peerProcess, 'close');
  assert.equal((await once(peerProcess, 'message'))[0].ready, true);
  await treeOwner.closeNamedEventAuthority();
  let rootJoined = false;
  const rootRetirement = ThreadManager.retireNamedEventInfrastructure().then(() => { rootJoined = true; });
  const peerResult = once(peerProcess, 'message'); peerProcess.send({ op: 'acquire' });
  assert.deepEqual((await peerResult)[0], { acquired: true });
  assert.equal(rootJoined, false, 'root cannot kill or report a join over a separate active process lease');
  peerProcess.send({ op: 'stop' });
  const [peerCode, peerSignal] = await peerClose;
  assert.equal(peerCode, 0); assert.equal(peerSignal, null);
  await rootRetirement;

  // Namespace ownership remains process-level across individual managers.
  delete process.env.WINE_NAMED_EVENT_ENDPOINT;
  const first = manager(); const h = first.createEvent(true, false, 'generation');
  assert(h); const endpoint = ThreadManager.namedEventEnvironment().WINE_NAMED_EVENT_ENDPOINT;
  await first.closeNamedEventAuthority();
  assert.throws(() => first.createEvent(true, false, 'stale'), { code: 'ECLOSED' });
  const barrier = ThreadManager.retireNamedEventInfrastructure();
  assert.equal(ThreadManager.retireNamedEventInfrastructure(), barrier);
  assert.throws(() => ThreadManager.namedEventEnvironment(), { code: 'ECLOSED' });
  assert.throws(() => ThreadManager.sharedHeapOperation(0, 0, 0, 0, 0), { code: 'ECLOSED' });
  await barrier;
  const next = manager(); next.createEvent(true, false, 'generation');
  const replacement = ThreadManager.namedEventEnvironment().WINE_NAMED_EVENT_ENDPOINT;
  assert.notEqual(replacement, endpoint);
  assert.throws(() => first.createEvent(true, false, 'stale'), { code: 'ECLOSED' });
  await next.closeNamedEventAuthority(); await ThreadManager.retireNamedEventInfrastructure();

  // An inherited authority belongs to another owner. Retire only our clients.
  const external = new NamedEventAuthority(), keeper = new NamedEventClient(external.endpoint);
  const live = keeper.create('external');
  process.env.WINE_NAMED_EVENT_ENDPOINT = JSON.stringify(external.endpoint);
  const inherited = manager(); assert(inherited.openEvent('external'));
  assert.equal(keeper.peek(live.handle).refs, 2);
  await inherited.closeNamedEventAuthority(); await ThreadManager.retireNamedEventInfrastructure();
  assert.notEqual(external.worker.threadId, -1); keeper.set(live.handle);
  assert.equal(keeper.peek(live.handle).refs, 1); assert.equal(keeper.acquire(live.handle), true);
  await keeper.shutdown(); await external.retire(); delete process.env.WINE_NAMED_EVENT_ENDPOINT;

  // Broken initialization still owns a Worker that the barrier must join.
  assert.throws(() => new NamedEventClient({ path: '/nonexistent/5544', token: 'missing' }), { code: 'ECONNECTION' });
  await settleRetirements();
  console.log('PASS synchronous lease release, pending wait cancellation, actual Worker joins, external drain, inherited ownership, reinit and stale-owner fences');
}
if (process.argv[2] === '--peer') {
  const client = new NamedEventClient(JSON.parse(process.argv[3]));
  const ref = client.open('external-process');
  process.on('message', async message => {
    if (message.op === 'acquire') { client.set(ref.handle); process.send({ acquired: client.acquire(ref.handle) }); }
    if (message.op === 'stop') { await client.shutdown(); process.disconnect(); }
  });
  process.send({ ready: true });
} else main().catch(error => { console.error(error); process.exitCode = 1; });

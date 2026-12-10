// Pure JS: actual VirtualFS/tracker/memory store, controlled async publication.
const assert = require('node:assert/strict');
const { VirtualFS } = require('../lib/filesystem');
const { attach } = require('../lib/vfs-overlay');
const { memoryStore } = require('../lib/overlay-store');
const pathname = 'C:\\slot.sav', normalized = 'c:\\slot.sav';
const wrapped = ['createFileResult', 'writeFile', 'setEndOfFileResult', 'setFileTimes',
  'setFileAttributes', 'deleteFile', 'createDirectory', 'removeDirectory', 'moveFile', 'copyFile'];
function write(vfs, value) {
  const h = vfs.createFile(pathname, 0x40000000, 2);
  assert.ok(h);
  try {
    const data = Buffer.from(value);
    assert.ok(vfs.writeFile(h, data, data.length).ok);
  } finally { vfs.closeHandle(h); }
}
function controlled() {
  const backing = memoryStore(), pending = [], waiters = [];
  const store = { ...backing, writeBatch(records) {
    return new Promise((resolve, reject) => {
      pending.push({ records, resolve, reject });
      waiters.shift()?.();
    });
  } };
  return { backing, store,
    async next(fail) {
      if (!pending.length) await new Promise(resolve => waiters.push(resolve));
      const call = pending.shift();
      if (fail) call.reject(new Error('controlled writeBatch rejection'));
      else call.resolve(await backing.writeBatch(call.records));
      return call.records;
    },
  };
}
async function verify(backing, expected) {
  const vfs = new VirtualFS();
  // Mounted content proves a whiteout hides the base during replay.
  write(vfs, 'base');
  const replay = attach(vfs, { store: backing });
  const report = await replay.hydrate();
  assert.equal(report.errors.length, 0);
  if (expected === null) {
    assert.equal(vfs.createFile(pathname, 0x80000000, 3), 0);
    assert.equal((await backing.list())[0].kind, 'whiteout');
  } else {
    const h = vfs.createFile(pathname, 0x80000000, 3);
    assert.ok(h, 'replayed save must exist');
    try {
      const data = Buffer.alloc(64), result = vfs.readFile(h, data, data.length);
      assert.ok(result.ok);
      assert.equal(data.subarray(0, result.bytesRead).toString(), expected);
    } finally { vfs.closeHandle(h); }
    assert.equal(Buffer.from(await backing.read(normalized)).toString(), expected);
  }
  await replay.detach();
}
const cases = [];
const watchdog = setTimeout(() => {
  console.error('FAIL controlled publication did not settle within 5 seconds');
  process.exit(1);
}, 5000);
for (const initial of ['file', 'whiteout']) for (const latest of ['file', 'whiteout']) {
  for (const queued of [false, true]) for (const reject of [false, true]) {
    cases.push([`${initial}->${latest}, queued=${queued}, reject=${reject}`, async () => {
      const vfs = new VirtualFS(), boundary = controlled();
      write(vfs, 'base');
      const overlay = attach(vfs, { store: boundary.store });
      if (initial === 'file') write(vfs, 'old');
      else assert.ok(vfs.deleteFile(pathname));
      const first = overlay.flush();
      // Wait until writeBatch has actually entered, without settling it.
      await Promise.resolve();
      if (latest === 'file') write(vfs, 'latest');
      else {
        if (initial === 'whiteout') write(vfs, 'temporary');
        assert.ok(vfs.deleteFile(pathname));
      }
      const second = queued ? overlay.flush() : null;
      const captured = await boundary.next(reject);
      if (initial === 'file') assert.equal(Buffer.from(captured[0].data).toString(), 'old');
      assert.equal((await first).failed, reject ? 1 : 0);
      if (second) { await boundary.next(false); assert.equal((await second).failed, 0); }
      // A supported subsequent flush must never resurrect an obsolete kind.
      const needsRetry = overlay.dirtyPaths().length !== 0;
      const retry = overlay.flush();
      if (overlay.dirtyPaths().length) assert.fail('flush must consume dirty paths synchronously');
      // A queued success can already cover the failed predecessor. Only await
      // a store write when the checkpoint actually had pending work.
      if (needsRetry) await boundary.next(false);
      assert.equal((await retry).failed, 0);
      await verify(boundary.backing, latest === 'file' ? 'latest' : null);
      await overlay.detach();
      assert.ok([...vfs.handles.values()].every(h => h.closed));
    }]);
  }
}
cases.push(['detach restores every wrapper after rejected publication', async () => {
  const vfs = new VirtualFS(), boundary = controlled();
  const originals = new Map(wrapped.map(name => [name, vfs[name]]));
  const overlay = attach(vfs, { store: boundary.store });
  write(vfs, 'latest');
  const detached = overlay.detach();
  await boundary.next(true);
  const report = await detached;
  assert.equal(report.failed, 1);
  assert.match(report.errors[0].message, /controlled writeBatch rejection/);
  for (const [name, original] of originals) assert.equal(vfs[name], original, name);
  const retry = overlay.flush();
  await boundary.next(false);
  assert.equal((await retry).failed, 0);
  assert.equal(overlay.errors.length, 1, 'historical error survives recovery');
  await verify(boundary.backing, 'latest');
  assert.ok([...vfs.handles.values()].every(h => h.closed));
}]);
cases.push(['two rejected queued checkpoints retain a later recreation', async () => {
  const vfs = new VirtualFS(), boundary = controlled();
  write(vfs, 'base');
  const overlay = attach(vfs, { store: boundary.store });
  assert.ok(vfs.deleteFile(pathname));
  const first = overlay.flush();
  await Promise.resolve();
  write(vfs, 'queued');
  const second = overlay.flush();
  write(vfs, 'newest');
  await boundary.next(true);
  assert.equal((await first).failed, 1);
  await boundary.next(true);
  assert.equal((await second).failed, 1);
  assert.deepEqual(overlay.dirtyPaths(), [normalized]);
  const retry = overlay.flush();
  await boundary.next(false);
  assert.equal((await retry).failed, 0);
  await verify(boundary.backing, 'newest');
  await overlay.detach();
}]);
cases.push(['rejected directory whiteout cannot erase a queued recreation', async () => {
  const vfs = new VirtualFS(), boundary = controlled();
  assert.ok(vfs.createDirectory('C:\\saves'));
  const overlay = attach(vfs, { store: boundary.store });
  assert.ok(vfs.removeDirectory('C:\\saves'));
  const first = overlay.flush();
  await Promise.resolve();
  assert.ok(vfs.createDirectory('C:\\saves'));
  const second = overlay.flush();
  await boundary.next(true); await first;
  await boundary.next(false); await second;
  assert.deepEqual(overlay.dirtyPaths(), [], 'queued recreation already covers the older failed deletion');
  const retry = overlay.flush();
  assert.equal((await retry).failed, 0);
  assert.equal((await boundary.backing.list())[0].kind, 'dir');
  await overlay.detach();
}]);
(async () => {
  let failures = 0;
  for (const [name, run] of cases) {
    try { await run(); console.log('PASS', name); }
    catch (error) { failures++; console.error('FAIL', name, error.stack); }
  }
  console.log(`${cases.length - failures}/${cases.length} passed`);
  process.exitCode = failures ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => clearTimeout(watchdog));

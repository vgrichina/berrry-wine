'use strict';
// Authored guest-controller fixtures only. No game or user input is involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');
const {publishJSON} = require('../tools/atomic-json-channel.cjs');
const {createQueueClient, runQueuedControlled} = require('../tools/bounded-control-queue.cjs');
const proc = require('../tools/native-proc.cjs');
const {exitStatus} = require('../tools/native-supervise.cjs');
const historyName = 'completed-exchanges.jsonl';
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const result = check(); if (result) return result; await delay(5); }
  throw Error('history fixture wait deadline');
}
function guard(bytes) {
  const st = fs.statfsSync('/home');
  if (st.bavail * st.bsize < 8000000000 + bytes)
    throw Object.assign(Error('8GB floor plus owned output capacity required'), {code: 'RESOURCE_SKIP'});
  const mem = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m);
  if (Number(mem[1]) * 1024 < 2500000000)
    throw Object.assign(Error('available RAM guard'), {code: 'RESOURCE_SKIP'});
}
function allocation(directory) {
  let allocatedBytes = 0, contentBytes = 0, files = 0;
  for (const name of fs.readdirSync(directory)) {
    const stat = fs.statSync(path.join(directory, name));
    allocatedBytes += stat.blocks * 512; contentBytes += stat.size; files++;
  }
  return {allocatedBytes, contentBytes, files};
}
function history(directory) {
  const text = fs.readFileSync(path.join(directory, historyName), 'utf8');
  assert(text === '' || text.endsWith('\n'), 'partial final archive line is not a completed exchange');
  return text === '' ? [] : text.slice(0, -1).split('\n').map((line, id) => {
    const row = JSON.parse(line);
    assert.equal(row.version, 1); assert.equal(row.id, id);
    assert.equal(JSON.parse(row.requestJSON).id, id);
    assert.equal(JSON.parse(row.responseJSON).id, String(id));
    return row;
  });
}
function fake(directory, archive) {
  fs.mkdirSync(directory);
  if (archive) fs.writeFileSync(path.join(directory, historyName), '');
  publishJSON(path.join(directory, 'ready.json'), {pid: process.pid, startToken: proc.token(process.pid),
    ...(archive ? {completedExchangeArchive: true} : {})});
  return createQueueClient(directory, {pollMs: 1, timeoutMs: 2000});
}
async function exchange(directory, client, id, command = {action: 'ping', index: id, text: '\n☃"'}) {
  const sent = client.send(command);
  const request = fs.readFileSync(path.join(directory, 'command-' + id + '.json'), 'utf8');
  const response = {id: String(id), ok: true, value: {echo: JSON.parse(request).command, nested: [null, false, 0]}};
  publishJSON(path.join(directory, id + '.json'), response);
  const responseJSON = fs.readFileSync(path.join(directory, id + '.json'), 'utf8');
  assert.deepEqual(await sent, response.value);
  return {version: 1, id, requestJSON: request, responseJSON};
}
async function light(root, count) {
  // Both modes have the same actual IPC publisher, content, IDs and order.
  // These owned outputs are removed only by this test's normal final lifecycle.
  guard(count * 8192 + 4 * 1024 * 1024);
  const measurements = {};
  for (const archive of [false, true]) {
    const directory = path.join(root, archive ? 'archive' : 'default');
    const client = fake(directory, archive), expected = [];
    for (let id = 0; id < count; id++) expected.push(await exchange(directory, client, id));
    if (archive) {
      assert.deepEqual(history(directory), expected, 'every original request/reply byte and ordered ID reconstructs');
      assert(!fs.existsSync(path.join(directory, 'command-0.json')));
      assert(!fs.existsSync(path.join(directory, '0.json')));
      await assert.rejects(createQueueClient(directory).send({action: 'reuse'}), /EEXIST/);
      await assert.rejects(client.send({action: 'after-failure'}), /queue cancelled/);
    } else assert.equal(fs.readdirSync(directory).filter(n => /^command-\d+\.json$/.test(n)).length, count);
    measurements[archive ? 'archive' : 'default'] = allocation(directory);
  }
  assert(measurements.archive.allocatedBytes < measurements.default.allocatedBytes / 4);
  const orderedDirectory = path.join(root, 'durability-order'), orderedClient = fake(orderedDirectory, true);
  const saved = {open: fs.openSync, sync: fs.fsyncSync, unlink: fs.unlinkSync, write: fs.writeSync};
  const events = [], fds = new Map();
  fs.openSync = function(file, ...args) { const fd = saved.open.call(fs, file, ...args); fds.set(fd, file); return fd; };
  fs.writeSync = function(fd, buffer, offset, length, ...args) {
    // Exercise successful partial writes as well as a non-progressing failure.
    return saved.write.call(fs, fd, buffer, offset,
      fds.get(fd) === path.join(orderedDirectory, historyName) ? Math.min(length, 17) : length, ...args);
  };
  fs.fsyncSync = function(fd) { saved.sync.call(fs, fd); events.push(['fsync', fds.get(fd)]); };
  fs.unlinkSync = function(file) { events.push(['unlink', file]); return saved.unlink.call(fs, file); };
  try { await exchange(orderedDirectory, orderedClient, 0); }
  finally { fs.openSync = saved.open; fs.fsyncSync = saved.sync; fs.unlinkSync = saved.unlink; fs.writeSync = saved.write; }
  const archiveSync = events.findIndex(e => e[0] === 'fsync' && e[1] === path.join(orderedDirectory, historyName));
  const directorySync = events.findIndex((e, i) => i > archiveSync && e[0] === 'fsync' && e[1] === orderedDirectory);
  for (const name of ['command-0.json', '0.json'])
    assert(events.findIndex(e => e[0] === 'unlink' && e[1] === path.join(orderedDirectory, name)) > directorySync);
  assert(archiveSync >= 0 && directorySync > archiveSync);
  assert.equal(history(orderedDirectory).length, 1);
  const faults = [];
  for (const kind of ['write', 'short-write', 'fsync', 'directory-fsync', 'partial-line', 'deadline']) {
    const directory = path.join(root, kind), client = fake(directory, true);
    const originalOpen = fs.openSync, originalWrite = fs.writeSync, originalSync = fs.fsyncSync;
    const archiveFDs = new Set(), directoryFDs = new Set();
    let injected = false;
    fs.openSync = function(file, ...args) {
      const fd = originalOpen.call(fs, file, ...args);
      archiveFDs.delete(fd); directoryFDs.delete(fd);
      if (file === path.join(directory, historyName)) archiveFDs.add(fd);
      else if (file === directory) directoryFDs.add(fd);
      return fd;
    };
    fs.writeSync = function(fd, buffer, offset, length, ...args) {
      if (archiveFDs.has(fd) && !injected && ['write', 'short-write', 'partial-line'].includes(kind)) {
        injected = true;
        if (kind === 'partial-line') originalWrite.call(fs, fd, buffer, offset, 13, ...args);
        if (kind === 'short-write') return 0;
        throw Error('injected archive ' + kind);
      }
      return originalWrite.call(fs, fd, buffer, offset, length, ...args);
    };
    fs.fsyncSync = function(fd) {
      if (!injected && ((archiveFDs.has(fd) && ['fsync', 'deadline'].includes(kind)) ||
          (directoryFDs.has(fd) && kind === 'directory-fsync' && fs.statSync(path.join(directory, historyName)).size))) {
        injected = true;
        if (kind === 'deadline') { const end = performance.now() + 2100; while (performance.now() < end) {} }
        else throw Error('injected archive ' + kind);
      }
      return originalSync.call(fs, fd);
    };
    try { await assert.rejects(exchange(directory, client, 0), /injected archive|no progress|ACK deadline/); }
    finally { fs.openSync = originalOpen; fs.writeSync = originalWrite; fs.fsyncSync = originalSync; }
    assert(injected);
    assert(fs.existsSync(path.join(directory, 'command-0.json')));
    assert(fs.existsSync(path.join(directory, '0.json')));
    assert(fs.existsSync(path.join(directory, 'cancel.json')));
    const before = fs.readFileSync(path.join(directory, 'command-0.json'));
    await assert.rejects(client.send({action: 'reuse'}));
    await assert.rejects(createQueueClient(directory).send({action: 'reuse'}), /queue cancelled/);
    assert.deepEqual(fs.readFileSync(path.join(directory, 'command-0.json')), before);
    assert(!fs.existsSync(path.join(directory, 'command-1.json')));
    if (kind === 'partial-line') assert.throws(() => history(directory), /partial final/);
    faults.push({kind, injected, originalsPreserved: true, postFailureRefused: true});
  }
  return {count, measurements, exactReconstruction: true, durableBeforeRetirement: true, faults};
}
async function nativeCases(root) {
  guard(4 * 1024 * 1024);
  const results = [];
  for (const kind of ['success', 'initial-parent-fsync-failure', 'cancel-pending', 'late-zero', 'write-failure', 'fsync-failure', 'interrupted']) {
    const directory = path.join(root, kind); fs.mkdirSync(directory);
    const queueDirectory = path.join(directory, 'queue');
    const config = {queueDirectory, completedExchangeArchive: true, pollMs: 5,
      args: [__filename, '--guest', directory, kind], directory: path.join(directory, 'output'),
      maxCommands: 100, timeoutMs: kind === 'interrupted' ? 1200 : 5000,
      ackTimeoutMs: 1000, graceMs: 100, maxLogBytes: 65536, maxReplyBytes: 8192};
    const configFile = path.join(directory, 'config.json'); fs.writeFileSync(configFile, JSON.stringify(config));
    const epoch = Date.now() / 1000, receiptDirectory = path.join(directory, 'native');
    const child = cp.spawn('flock', ['-F', '-n', path.join(directory, 'lock'), process.execPath,
      path.resolve(__dirname, '../tools/native-supervise.cjs'), receiptDirectory,
      String(epoch + 8), String(epoch + 10), '--grace=0.1', '--disk-path=/home',
      '--disk-min-free=8000000000', '--disk-poll-ms=250', '--', process.execPath,
      __filename, '--controller', configFile], {stdio: ['ignore', 'pipe', 'pipe']});
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => {
      output += data; if (output.length > 65536) child.kill('SIGTERM');
    });
    const closed = new Promise(resolve => child.on('close', (code, signal) => resolve({code, signal})));
    try {
      if (kind === 'initial-parent-fsync-failure') {
        const close = await closed, report = read(path.join(queueDirectory, 'report.json'));
        const receipt = read(path.join(receiptDirectory, 'receipt.json'));
        const initialization = read(path.join(directory, 'initialization.json'));
        assert.equal(close.code, 1, output);
        assert.equal(report.pass, false);
        assert.match(report.error, /initial parent fsync failure/);
        assert.equal(exitStatus(receipt), 1);
        assert.equal(receipt.leaked, false);
        assert(initialization.injected);
        assert(!fs.existsSync(path.join(queueDirectory, 'ready.json')));
        assert.equal(fs.readFileSync(path.join(queueDirectory, historyName), 'utf8'), '');
        assert(!fs.existsSync(path.join(queueDirectory, 'command-0.json')));
        assert(report.pipes.every(p => p.eof && p.gzipFinished && p.fsynced));
        for (const pid of receipt.tracked) await until(() => !proc.exists(pid));
        assert.equal(cp.spawnSync('flock', ['-n', path.join(directory, 'lock'), 'true']).status, 0);
        results.push({kind, close, pass: report.pass, error: report.error, pipes: report.pipes,
          nativeStatus: exitStatus(receipt), leaked: false, ownedProcesses: 0, initialization});
        continue;
      }
      await until(() => fs.existsSync(path.join(queueDirectory, 'ready.json')));
      const ac = new AbortController();
      const client = createQueueClient(queueDirectory, {pollMs: 5, timeoutMs: 2000, signal: ac.signal});
      if (kind === 'interrupted') {
        const writer = cp.spawn(process.execPath, [__filename, '--interrupt-client', queueDirectory], {stdio: 'ignore'});
        const writerClose = await new Promise(resolve => writer.on('close', (code, signal) => resolve({code, signal})));
        assert.deepEqual(writerClose, {code: null, signal: 'SIGKILL'});
        assert.throws(() => history(queueDirectory), /partial final/);
        assert(fs.existsSync(path.join(queueDirectory, 'command-0.json')));
        assert(fs.existsSync(path.join(queueDirectory, '0.json')));
        assert(!proc.exists(writer.pid));
      } else if (kind === 'write-failure' || kind === 'fsync-failure') {
        const open = fs.openSync, write = fs.writeSync, sync = fs.fsyncSync;
        let archiveFD, injected = false;
        fs.openSync = function(file, ...args) {
          const fd = open.call(fs, file, ...args);
          if (fd === archiveFD) archiveFD = undefined;
          if (file === path.join(queueDirectory, historyName)) archiveFD = fd;
          return fd;
        };
        fs.writeSync = function(fd, ...args) {
          if (fd === archiveFD && kind === 'write-failure') { injected = true; throw Error('native archive write failure'); }
          return write.call(fs, fd, ...args);
        };
        fs.fsyncSync = function(fd) {
          if (fd === archiveFD && kind === 'fsync-failure') { injected = true; throw Error('native archive fsync failure'); }
          return sync.call(fs, fd);
        };
        try { await assert.rejects(client.send({action: 'ping'}), /native archive/); }
        finally { fs.openSync = open; fs.writeSync = write; fs.fsyncSync = sync; }
        assert(injected);
        assert(fs.existsSync(path.join(queueDirectory, 'command-0.json')));
        assert(fs.existsSync(path.join(queueDirectory, '0.json')));
        await assert.rejects(client.send({action: 'reuse'}), /native archive/);
      } else {
        assert.deepEqual(await client.send({action: 'ping', payload: ['☃', 0, false]}), {pong: true});
        assert.equal(history(queueDirectory).length, 1);
        if (kind === 'success') await client.finish();
        else {
          const pending = client.send({action: 'pending'});
          await until(() => fs.readFileSync(path.join(directory, 'accepted.jsonl'), 'utf8').includes('pending'));
          ac.abort();
          await assert.rejects(pending, /cancel|UNKNOWN/);
        }
      }
      const close = await closed, report = read(path.join(queueDirectory, 'report.json'));
      const receipt = read(path.join(receiptDirectory, 'receipt.json'));
      const initialization = read(path.join(directory, 'initialization.json'));
      const first = event => initialization.events.findIndex(e => e === event);
      assert(first('history-fsync') >= 0);
      assert(first('queue-fsync') > first('history-fsync'));
      assert(first('parent-fsync') > first('queue-fsync'));
      assert(first('ready-publication') > first('parent-fsync'));
      assert.equal(report.pass, kind === 'success', JSON.stringify(report));
      assert.equal(exitStatus(receipt) === 0, kind === 'success', JSON.stringify(receipt));
      assert.equal(close.code === 0, kind === 'success', output);
      assert.equal(receipt.leaked, false);
      assert(report.pipes.every(p => p.eof && p.gzipFinished && p.fsynced));
      await assert.rejects(client.send({action: 'after-failure'}));
      await assert.rejects(createQueueClient(queueDirectory).send({action: 'after-failure'}), /queue closed/);
      const accepted = fs.readFileSync(path.join(directory, 'accepted.jsonl'), 'utf8');
      assert(!accepted.includes('after-failure'));
      assert.equal(accepted.includes('quit'), kind === 'success');
      assert(fs.existsSync(path.join(queueDirectory, 'archive-client.json')), 'client claim is permanent');
      if (kind === 'success') {
        assert(fs.existsSync(path.join(queueDirectory, 'command-1.json')), 'finish stays outside the archive');
        assert.equal(read(path.join(queueDirectory, 'command-1.json')).finish, true);
        assert(!fs.existsSync(path.join(queueDirectory, '1.json')), 'finish is not a successful command reply');
      }
      if (kind === 'cancel-pending' || kind === 'late-zero') {
        assert.equal(history(queueDirectory).length, 1);
        assert(fs.existsSync(path.join(queueDirectory, 'command-1.json')));
        assert(!fs.existsSync(path.join(queueDirectory, '1.json')));
      }
      if (kind === 'late-zero') assert.equal(report.close.code, 0);
      for (const pid of new Set([...receipt.tracked, report.close.pid, read(path.join(queueDirectory, 'ready.json')).pid]))
        await until(() => !proc.exists(pid));
      assert.equal(cp.spawnSync('flock', ['-n', path.join(directory, 'lock'), 'true']).status, 0);
      results.push({kind, close, pass: report.pass, error: report.error, pipes: report.pipes,
        nativeStatus: exitStatus(receipt), leaked: receipt.leaked, ownedProcesses: 0, initialization});
    } finally {
      if (child.exitCode === null && child.signalCode === null) { child.kill('SIGTERM'); await closed; }
    }
  }
  return results;
}
async function main() {
  const mode = process.argv[2];
  if (mode === '--guest') {
    const directory = process.argv[3], kind = process.argv[4];
    const lines = require('node:readline').createInterface({input: process.stdin});
    if (kind === 'late-zero') process.on('SIGTERM', () => { lines.close(); process.stdin.destroy(); });
    lines.on('line', line => {
      const request = JSON.parse(line);
      fs.appendFileSync(path.join(directory, 'accepted.jsonl'), line + '\n');
      if (request.action === 'pending') return;
      process.stdout.write('[ctl] ' + JSON.stringify({id: request.id, ok: true,
        value: request.action === 'quit' ? {quitting: true} : {pong: true}}) + '\n');
      if (request.action === 'quit') { lines.close(); process.stdin.destroy(); }
    }); return;
  }
  if (mode === '--controller') {
    const config = read(process.argv[3]), directory = path.dirname(config.queueDirectory);
    const saved = {open: fs.openSync, sync: fs.fsyncSync, link: fs.linkSync};
    const fds = new Map(), events = [];
    let injected = false;
    // Observe the actual native queue's initialization, including the final
    // parent-directory sync, before readiness can expose a usable endpoint.
    fs.openSync = function(file, ...args) {
      const fd = saved.open.call(fs, file, ...args); fds.set(fd, file); return fd;
    };
    fs.fsyncSync = function(fd) {
      const file = fds.get(fd);
      if (file === directory && config.args[3] === 'initial-parent-fsync-failure' && !injected) {
        injected = true; throw Error('initial parent fsync failure');
      }
      saved.sync.call(fs, fd);
      if (file === path.join(config.queueDirectory, historyName)) events.push('history-fsync');
      else if (file === config.queueDirectory) events.push('queue-fsync');
      else if (file === directory) events.push('parent-fsync');
    };
    fs.linkSync = function(from, to) {
      if (to === path.join(config.queueDirectory, 'ready.json')) events.push('ready-publication');
      return saved.link.call(fs, from, to);
    };
    try {
      const report = await runQueuedControlled(config);
      process.exitCode = report.pass ? 0 : 1;
    } finally {
      fs.openSync = saved.open; fs.fsyncSync = saved.sync; fs.linkSync = saved.link;
      fs.writeFileSync(path.join(directory, 'initialization.json'), JSON.stringify({events, injected}) + '\n');
    }
    return;
  }
  if (mode === '--interrupt-client') {
    const directory = process.argv[3], open = fs.openSync, write = fs.writeSync;
    let archiveFD;
    fs.openSync = function(file, ...args) { const fd = open.call(fs, file, ...args); if (file === path.join(directory, historyName)) archiveFD = fd; return fd; };
    fs.writeSync = function(fd, buffer, offset, length, ...args) {
      if (fd === archiveFD) { write.call(fs, fd, buffer, offset, 13, ...args); process.kill(process.pid, 'SIGKILL'); }
      return write.call(fs, fd, buffer, offset, length, ...args);
    };
    await createQueueClient(directory, {pollMs: 5, timeoutMs: 2000}).send({action: 'ping'});
    throw Error('interruption fixture did not interrupt');
  }
  const retain = process.argv.find(a => a.startsWith('--retain='))?.slice(9);
  const root = retain ? path.resolve(retain) : fs.mkdtempSync(path.join(os.tmpdir(), 'bounded-history-'));
  if (retain) fs.mkdirSync(root, {recursive: false});
  try {
    const countArg = process.argv.find(a => a.startsWith('--count='));
    const count = countArg ? Number(countArg.slice(8)) : 512;
    assert(Number.isSafeInteger(count) && count >= 64 && count <= 6000);
    console.log(JSON.stringify(mode === '--native' ? {native: await nativeCases(root)} : {light: await light(root, count)}));
  } finally { if (!retain) fs.rmSync(root, {recursive: true, force: true}); }
}
main().catch(error => {
  console.error(error.code === 'RESOURCE_SKIP' ? 'SKIP ' + error.message : error);
  process.exitCode = error.code === 'RESOURCE_SKIP' ? 77 : 1;
});

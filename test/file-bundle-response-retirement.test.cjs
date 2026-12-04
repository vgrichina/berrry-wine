'use strict';

const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const http = require('node:http');
const vm = require('node:vm');
const path = require('node:path');
const { test } = require('node:test');

const sourcePath = process.env.FILE_BUNDLE_TEST_SOURCE || path.join(__dirname, '../lib/file-bundle.js');
const source = fs.readFileSync(sourcePath, 'utf8');
function load(io) {
  const module = { exports: {} };
  vm.runInNewContext(source, { module, Buffer, require(name) {
    assert.equal(name, 'fs/promises'); return io;
  } });
  return module.exports;
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
function fixture(stage, retire, reject = false) {
  const gate = deferred(), reached = deferred();
  const calls = [];
  async function step(name, value) {
    calls.push(name);
    if (name === stage) { reached.resolve(); return gate.promise; }
    return value;
  }
  const handle = {
    stat: () => step('stat', { size: 1, isFile: () => true }),
    read: () => step('read', { bytesRead: 0 }),
    close: () => step('close'),
  };
  const res = new EventEmitter();
  res.writeHead = () => { calls.push('head'); if (retire === 'head') res.emit('close'); };
  res.end = () => calls.push('end');
  return { api: load({ open: () => step('open', handle) }), res, calls, reached: reached.promise,
    resolve: () => step('resolve', 'file'),
    settle() {
      if (reject) gate.reject(new Error('late failure'));
      else gate.resolve(stage === 'open' ? handle : stage === 'stat'
        ? { size: 1, isFile: () => true } : stage === 'read' ? { bytesRead: 0 } : 'file');
    } };
}
function clean(res) {
  assert.equal(res.listenerCount('close'), 0);
  assert.equal(res.listenerCount('error'), 0);
}

test('real ServerResponse disconnect during owned read stops successor work', { timeout: 5000 }, async () => {
  const f = fixture('read');
  let response, operation;
  const received = deferred();
  const server = http.createServer((req, res) => {
    response = res;
    operation = f.api.writeBundle(res, ['first', 'second'], f.resolve);
    received.resolve();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = http.get({ host: '127.0.0.1', port: server.address().port });
  client.on('error', () => {});
  try {
    await received.promise;
    await f.reached;
    const closed = once(response, 'close');
    client.destroy();
    await closed;
    assert.equal(response.destroyed, true);
    f.settle();
    await operation;
    console.log('real disconnect calls:', JSON.stringify(f.calls), 'headersSent:', response.headersSent);
    assert.deepEqual(f.calls, ['resolve', 'open', 'stat', 'read', 'close']);
    assert.equal(response.headersSent, false);
    clean(response);
  } finally {
    f.settle();
    await operation;
    client.destroy();
    await new Promise(resolve => server.close(resolve));
  }
});

test('real opened file closes once after deferred read settles on real disconnect', { timeout: 5000 }, async () => {
  const reached = deferred(), gate = deferred(), received = deferred();
  let handle, response, operation, reads = 0, closes = 0, resolves = 0;
  const api = load({ async open(file, flags) {
    handle = await fsp.open(file, flags);
    return {
      stat: () => handle.stat(),
      async read(...args) {
        reads++;
        const result = await handle.read(...args);
        reached.resolve(); await gate.promise;
        return result;
      },
      async close() { closes++; await handle.close(); },
    };
  } });
  const server = http.createServer((req, res) => {
    response = res;
    operation = api.writeBundle(res, ['first', 'second'], () => { resolves++; return sourcePath; });
    received.resolve();
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const client = http.get({ host: '127.0.0.1', port: server.address().port });
  client.on('error', () => {});
  try {
    await received.promise; await reached.promise;
    const closed = once(response, 'close'); client.destroy(); await closed;
    assert.equal(closes, 0, 'pending read retains the handle until it settles');
    gate.resolve(); await operation;
    assert.equal(reads, 1); assert.equal(closes, 1); assert.equal(resolves, 1);
    await assert.rejects(handle.stat(), { code: 'EBADF' });
    assert.equal(response.headersSent, false); clean(response);
  } finally {
    gate.resolve(); await operation; client.destroy();
    await new Promise(resolve => server.close(resolve));
  }
});

test('initially destroyed response does no resolver work', async () => {
  const f = fixture(); f.res.destroyed = true;
  await f.api.writeBundle(f.res, ['a'], f.resolve);
  assert.deepEqual(f.calls, []); clean(f.res);
});

test('real initially destroyed ServerResponse does no work', async () => {
  const f = fixture();
  const res = new http.ServerResponse({ method: 'GET' });
  res.destroy(); assert.equal(res.destroyed, true);
  await f.api.writeBundle(res, ['a'], f.resolve);
  assert.deepEqual(f.calls, []); clean(res);
});

for (const stage of ['resolve', 'open', 'stat', 'read', 'close']) {
  for (const rejection of [false, true]) {
    test(`close during ${stage}, late ${rejection ? 'rejection' : 'success'}`, async () => {
      const f = fixture(stage, null, rejection);
      const pending = f.api.writeBundle(f.res, ['a', 'b'], f.resolve);
      await f.reached;
      f.res.emit('close'); f.res.emit('close');
      f.settle(); await pending;
      assert.equal(f.calls.filter(x => x === 'resolve').length, 1);
      assert.equal(f.calls.includes('head'), false);
      assert.equal(f.calls.filter(x => x === 'close').length,
        stage === 'resolve' || (stage === 'open' && rejection) ? 0 : 1);
      clean(f.res);
    });
  }
}

test('response error during read retires without escaping and preserves foreign listeners', async () => {
  const f = fixture('read'); let seen = 0;
  const observer = () => seen++;
  f.res.on('close', observer);
  const pending = f.api.writeBundle(f.res, ['a', 'b'], f.resolve);
  await f.reached;
  f.res.emit('error', new Error('response failure'));
  f.res.emit('close'); f.settle(); await pending;
  assert.equal(seen, 1);
  assert.deepEqual(f.calls, ['resolve', 'open', 'stat', 'read', 'close']);
  assert.deepEqual(f.res.listeners('close'), [observer]);
  f.res.removeListener('close', observer); clean(f.res);
});

test('normal writes and synchronous write failures preserve caller handling', async () => {
  for (const method of [null, 'writeHead', 'end']) {
    const f = fixture(); const error = new Error('caller-visible');
    if (method) f.res[method] = () => { throw error; };
    const pending = f.api.writeBundle(f.res, ['a', 'b'], f.resolve, { Custom: 'yes' });
    if (method) await assert.rejects(pending, e => e === error);
    else { await pending; assert.deepEqual(f.calls.slice(-2), ['head', 'end']); }
    clean(f.res);
  }
});

test('close reentered from writeHead prevents end', async () => {
  const f = fixture(null, 'head');
  await f.api.writeBundle(f.res, ['a'], f.resolve);
  assert.equal(f.calls.at(-1), 'head'); clean(f.res);
});

test('error reentered from writeHead prevents end; close from end removes listeners', async () => {
  for (const method of ['writeHead', 'end']) {
    const f = fixture();
    f.res[method] = () => f.res.emit(method === 'writeHead' ? 'error' : 'close', new Error('retired'));
    await f.api.writeBundle(f.res, ['a'], f.resolve);
    if (method === 'writeHead') assert.equal(f.calls.includes('end'), false);
    clean(f.res);
  }
});

test('actual dev-server caller retains successful framing and per-file 404 behavior', { timeout: 5000 }, async () => {
  const { createServer } = require('../tools/dev-server');
  const server = createServer({ quiet: true });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const result = await new Promise((resolve, reject) => {
      const request = http.get({ host: '127.0.0.1', port: server.address().port,
        path: '/__bundle?f=lib%2Ffile-bundle.js&f=no-such-bundle-fixture' }, res => {
        const chunks = [];
        res.on('error', reject);
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      request.on('error', reject);
    });
    assert.equal(result.status, 200);
    assert.equal(Number(result.headers['content-length']), result.body.length);
    assert.equal(result.headers['cache-control'], 'no-store');
    assert.equal(result.headers['access-control-allow-origin'], '*');
    assert.equal(result.body.toString('ascii', 0, 4), 'WAB1');
    const end = 8 + result.body.readUInt32LE(4);
    const data = fs.readFileSync(path.join(__dirname, '../lib/file-bundle.js'));
    assert.deepEqual(JSON.parse(result.body.toString('utf8', 8, end)), [
      { f: 'lib/file-bundle.js', size: data.length }, { f: 'no-such-bundle-fixture', status: 404 },
    ]);
    assert.deepEqual(result.body.subarray(end), data);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

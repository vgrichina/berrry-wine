'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { HttpRangeProvider, HttpByteRangeProvider, SliceProvider } = require('../lib/byte-provider');
const turn = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function bounded(promise) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('fixture settlement deadline')), 500);
  })]); } finally { clearTimeout(timer); }
}
function fixture(status, headers = {}, mode = 'resolve') {
  const state = { cancels: 0, live: true };
  const response = new Response(new ReadableStream({
    cancel(reason) {
      state.cancels++; state.reason = reason; state.live = false;
      if (mode === 'reject') return Promise.reject(new Error('cancel failed'));
      if (mode === 'stall') return new Promise(() => {});
    },
  }), { status, headers });
  return { response, state };
}
const good = (range = false) => new Response(Uint8Array.of(1, 2, 3, 4), {
  status: range ? 206 : 200,
  headers: range ? { 'Content-Range': 'bytes 0-3/8', ETag: '"valid"' } : {},
});

for (const mode of ['resolve', 'reject', 'stall']) {
  for (const ranged of [false, true]) test(`spaced retry retires only discarded transport: ${mode}, range=${ranged}`, async () => {
    const old = fixture(404, {}, mode), signals = [], urls = [];
    const Provider = ranged ? HttpByteRangeProvider : HttpRangeProvider;
    const p = new Provider('local name?x=1', ranged ? 8 : 4, { fetch: async (url, init) => {
      signals.push(init.signal); urls.push(url);
      if (signals.length === 1) return old.response;
      assert.equal(old.state.cancels, 1, 'retire before replacement fetch');
      assert.equal(signals[0].aborted, true);
      assert.equal(init.signal.aborted, false);
      return good(ranged);
    }});
    assert.deepEqual([...await bounded(p.readRange(0, 4))], [1, 2, 3, 4]);
    assert.deepEqual(urls, ['local name?x=1', 'local_name?x=1']);
    assert.equal(old.state.live, false);
    assert.equal(signals[1].aborted, false, 'successful transport is preserved');
    p.close();
    assert.equal(signals[1].aborted, false, 'settled request detached from provider close');
  });
  for (const spec of [
    { status: 503, ranged: false, error: /HttpRangeProvider: GET local → 503/ },
    { status: 206, ranged: false, error: /HttpRangeProvider: GET local → 206/ },
    { status: 503, ranged: true, error: /HttpByteRangeProvider: GET local → 503/ },
    { status: 206, ranged: true, headers: { 'Content-Range': 'bytes 1-4/8' }, error: /invalid partial response/ },
    { status: 206, ranged: true, headers: { 'Content-Range': 'bytes 0-3/8', 'Content-Encoding': 'gzip' }, error: /invalid partial response/ },
  ]) test(`rejection retires unread body: ${mode} ${JSON.stringify(spec)}`, async () => {
    const f = fixture(spec.status, { ...spec.headers, ETag: '"invalid"' }, mode);
    const caller = new AbortController();
    let signal;
    const Provider = spec.ranged ? HttpByteRangeProvider : HttpRangeProvider;
    const p = new Provider('local', 8, { signal: caller.signal,
      fetch: async (_url, init) => { signal = init.signal; return f.response; } });
    await assert.rejects(bounded(p.readRange(0, 4)), spec.error);
    assert.equal(f.state.cancels, 1); assert.equal(f.state.live, false); assert.equal(signal.aborted, true);
    assert.equal(caller.signal.aborted, false, 'borrowed cancellation source is preserved');
    assert.match(signal.reason.message, spec.error); assert.equal(f.state.reason, signal.reason);
    assert.equal(p._whole, null);
    if (spec.ranged) { assert.equal(p._firstRange, null); assert.equal(p._strongETag, null); }
    p.close(); assert.equal(f.state.cancels, 1);
  });
}

test('retry fetch failure keeps original error and retires first response', async () => {
  const f = fixture(404), error = new Error('replacement fetch failed'); let calls = 0;
  await assert.rejects(bounded(HttpRangeProvider.open('local name', { fetch: async () => {
    if (++calls === 1) return f.response;
    throw error;
  }})), e => e === error);
  assert.equal(f.state.cancels, 1);
});

for (const control of ['timeout', 'close', 'abort']) for (const phase of ['headers', 'body'])
  test(`${control} during ${phase} settles and retires late owned transport`, async () => {
    const headers = deferred(), entered = deferred(), caller = new AbortController();
    const f = fixture(200, {}, 'stall'); let requestSignal;
    // An adapter with deferred decoding, leaving its transport body unlocked.
    if (phase === 'body') f.response.arrayBuffer = () => new Promise(() => {});
    const p = new HttpRangeProvider('local', 4, { timeoutMs: control === 'timeout' ? 10 : 1000,
      signal: caller.signal, fetch: async (_url, init) => {
        requestSignal = init.signal; entered.resolve();
        return phase === 'headers' ? headers.promise : f.response;
      } });
    const reason = new Error('caller cancellation');
    const pending = p.readRange(0, 4);
    const rejected = assert.rejects(bounded(pending), e => control === 'timeout' ? e.name === 'TimeoutError'
      : control === 'close' ? /closed/.test(e.message) : e === reason);
    await entered.promise; await turn();
    if (control === 'close') p.close();
    if (control === 'abort') caller.abort(reason);
    await rejected; assert.equal(requestSignal.aborted, true);
    if (phase === 'headers') headers.resolve(f.response);
    await turn(); assert.equal(f.state.cancels, 1); assert.equal(p._whole, null); p.close();
  });

test('body read error identity survives throwing cancellation and aborts owned request', async () => {
  const original = new Error('body read failed'); let signal, cancels = 0;
  const p = new HttpRangeProvider('local', 4, { fetch: async (_url, init) => {
    signal = init.signal;
    return { status: 200, body: { cancel() { cancels++; throw new Error('cancel threw'); } },
      arrayBuffer: async () => { throw original; } };
  } });
  await assert.rejects(bounded(p.readRange(0, 4)), e => e === original);
  assert.equal(cancels, 1); assert.equal(signal.aborted, true); p.close();
});

test('successful body, borrowed parent, and caller controller remain untouched', async () => {
  const caller = new AbortController(); let signal, cancels = 0;
  const p = new HttpRangeProvider('local', 4, { signal: caller.signal, fetch: async (_url, init) => {
    signal = init.signal;
    return { status: 200, body: { cancel() { cancels++; } }, arrayBuffer: async () => Uint8Array.of(1,2,3,4).buffer };
  } });
  const slice = new SliceProvider(p, 0, 4); slice.close();
  assert.deepEqual([...await bounded(p.readRange(0, 4))], [1,2,3,4]);
  assert.equal(cancels, 0); assert.equal(signal.aborted, false);
  caller.abort(); p.close(); assert.equal(cancels, 0); assert.equal(signal.aborted, false);
});

test('invalid partial response cannot pin ETag; subsequent valid response can', async () => {
  const bad = fixture(206, { 'Content-Range': 'bytes 1-4/8', ETag: '"bad"' });
  let calls = 0;
  const p = new HttpByteRangeProvider('local', 8, { fetch: async () => ++calls === 1 ? bad.response : good(true) });
  await assert.rejects(bounded(p.readRange(0, 4)), /invalid partial/);
  assert.equal(p._strongETag, null); assert.equal(bad.state.cancels, 1);
  assert.deepEqual([...await bounded(p.readRange(0, 4))], [1,2,3,4]);
  assert.equal(p._strongETag, '"valid"'); p.close();
});

test('locked body is left to its reader while owned request is aborted', async () => {
  const f = fixture(503); const reader = f.response.body.getReader(); let signal;
  const p = new HttpRangeProvider('local', 4, { fetch: async (_url, init) => { signal = init.signal; return f.response; } });
  await assert.rejects(bounded(p.readRange(0, 4)), /503/);
  assert.equal(signal.aborted, true); assert.equal(f.state.cancels, 0);
  assert.equal(f.response.body.locked, true);
  await reader.cancel(); reader.releaseLock(); p.close();
});

test('pre-aborted caller starts no transport and keeps its reason', async () => {
  const caller = new AbortController(), reason = new Error('already aborted'); caller.abort(reason);
  let calls = 0;
  await assert.rejects(bounded(HttpRangeProvider.open('local', { signal: caller.signal,
    fetch: async () => { calls++; return good(); } })), e => e === reason);
  assert.equal(calls, 0);
});

test('range close during deferred body preserves unpublished ETag and bytes', async () => {
  const gate = deferred(), entered = deferred(); let signal;
  const f = fixture(206, { 'Content-Range': 'bytes 0-3/8', ETag: '"late"' });
  f.response.arrayBuffer = async () => { entered.resolve(); return gate.promise; };
  const p = new HttpByteRangeProvider('local', 8, { fetch: async (_url, init) => { signal = init.signal; return f.response; } });
  const pending = p.readRange(0, 4), rejected = assert.rejects(bounded(pending), /closed/);
  await entered.promise; p.close(); await rejected;
  gate.resolve(Uint8Array.of(1,2,3,4).buffer); await turn();
  assert.equal(signal.aborted, true); assert.equal(f.state.cancels, 1);
  assert.equal(p._strongETag, null); assert.equal(p._whole, null); assert.equal(p._firstRange, null);
});

test('successful native Response is consumed without cancellation', async () => {
  let cancels = 0, signal;
  const response = new Response(new ReadableStream({ start(c) { c.enqueue(Uint8Array.of(1,2,3,4)); c.close(); },
    cancel() { cancels++; } }));
  const p = await HttpRangeProvider.open('local', { fetch: async (_url, init) => { signal = init.signal; return response; } });
  assert.equal(response.bodyUsed, true); assert.equal(cancels, 0); assert.equal(signal.aborted, false); p.close();
});

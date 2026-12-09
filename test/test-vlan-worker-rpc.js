#!/usr/bin/env node
// The virtual LAN wire as a guest thread in a Worker reaches it.
//
// In the browser's Threads mode (and for every CreateThread thread) the guest
// runs in a Worker and each net_frame_* import is a blocking round trip to the
// page: a postMessage, a page task and an Atomics.wait. $vsock_pump peeks the
// wire on every socket call and every Get/PeekMessage, so before this a
// Blobby host's game thread made 150,645 net_frame_peek round trips to
// receive 10,745 frames, plus a net_frame_commit round trip per frame
// (scratch/runs/20261209-vlanperf-blobby-census-before).
//
// Now the page publishes the inbox depth in shared memory (lib/guest-rpc.js
// SLOT.NET_*), so an empty inbox is answered in the Worker; a consumption is
// counted in shared memory and applied before the page next reads the inbox;
// and a datagram or DirectPlay frame is posted without waiting for a verdict.
//
// This drives the real WAT Winsock through the real broker (test/vlan-node.js
// workerNet), with the page side served synchronously, and counts round trips.

'use strict';

const assert = require('assert');
const { LoopbackSegment } = require('../lib/vlan-wire');
const { compile, makeNode, AF_INET } = require('./vlan-node');

const SOCK_DGRAM = 2;
const IPPROTO_UDP = 17;
const HOST_IP = '10.0.0.1';
const PEER_IP = '10.0.0.2';
const PORT = 8035;

let failures = 0;
async function check(what, fn) {
  try { await fn(); console.log(`PASS  ${what}`); }
  catch (err) { failures++; console.log(`FAIL  ${what}\n      ${err.stack || err}`); }
}

const rpcs = node => node.workerNet.posts.rpc;
const posted = node => node.workerNet.posts.calls;
const census = node => {
  const out = {};
  for (const c of node.broker.stats().calls) out[c.name] = (out[c.name] || 0) + c.count;
  return out;
};

(async () => {
  const wasm = await compile();
  const segment = new LoopbackSegment();
  const host = await makeNode(wasm, segment.attach(), HOST_IP, { workerNet: true });
  const peer = await makeNode(wasm, segment.attach(), PEER_IP);

  const udpHost = host.wat.test_call_socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP) | 0;
  const udpPeer = peer.wat.test_call_socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP) | 0;
  host.nonblocking(udpHost);
  peer.nonblocking(udpPeer);
  assert.strictEqual(host.wat.test_call_bind(udpHost, host.sockaddr('0.0.0.0', PORT), 16) | 0, 0);
  assert.strictEqual(peer.wat.test_call_bind(udpPeer, peer.sockaddr('0.0.0.0', PORT), 16) | 0, 0);
  const rx = host.buf(256);

  await check('an empty wire is answered in the Worker: 1000 pumps, 0 round trips', () => {
    const before = rpcs(host);
    for (let i = 0; i < 1000; i++) host.wat.vlan_pump();
    assert.strictEqual(host.workerNet.stats.local >= 1000, true);
    assert.strictEqual(rpcs(host) - before, 0, `round trips: ${rpcs(host) - before}`);
  });

  await check('a nonblocking recvfrom on an empty socket costs no round trip', () => {
    const before = rpcs(host);
    for (let i = 0; i < 100; i++) assert.strictEqual(host.wat.test_call_recvfrom(udpHost, rx, 256, 0, 0, 0) | 0, -1);
    assert.strictEqual(rpcs(host) - before, 0);
  });

  await check('arriving datagrams are all received, in order, one round trip each', () => {
    const dst = peer.sockaddr(HOST_IP, PORT);
    const sent = [[1, 2, 3], [4, 5], [6]];
    for (const d of sent) assert.strictEqual(peer.wat.test_call_sendto(udpPeer, peer.buf(d), d.length, 0, dst, 16) | 0, d.length);
    const before = rpcs(host);
    const got = [];
    for (let i = 0; i < 10 && got.length < sent.length; i++) {
      const n = host.wat.test_call_recvfrom(udpHost, rx, 256, 0, 0, 0) | 0;
      if (n > 0) got.push(host.readBuf(rx, n));
    }
    assert.deepStrictEqual(got, sent);
    // One peek per frame; the commits and the closing empty peek are local.
    assert.strictEqual(rpcs(host) - before, sent.length, `round trips: ${rpcs(host) - before}`);
    assert.strictEqual(census(host).net_frame_commit || 0, 0, 'a commit made a round trip');
    // The page has the consumptions too once it next looks at the wire.
    host.hostTable.vlanRefresh();
    assert.strictEqual(host.wire.pending, 0);
  });

  await check('a page-side read never sees a frame a Worker already consumed', () => {
    const dst = peer.sockaddr(HOST_IP, PORT);
    for (const d of [[7, 7], [8, 8, 8]]) peer.wat.test_call_sendto(udpPeer, peer.buf(d), d.length, 0, dst, 16);
    const w = host.workerNet.imports.host;
    const buf = host.wa(host.alloc(2048));
    const first = w.net_frame_peek(buf, 2048);
    assert.strictEqual(first, 28 + 2);
    w.net_frame_commit();                       // deferred: the page has not shifted it yet
    assert.strictEqual(host.wire.pending, 2);
    // The page's own instance reads the wire directly (no broker).
    const second = host.hostTable.net_frame_peek(buf, 2048);
    assert.strictEqual(second, 28 + 3, 'the page was shown the consumed frame again');
    host.hostTable.net_frame_commit();
    assert.strictEqual(host.wire.pending, 0);
    assert.strictEqual(w.net_frame_peek(buf, 2048), 0);
  });

  await check('a frame left unconsumed stays at the head', () => {
    peer.wat.test_call_sendto(udpPeer, peer.buf([9]), 1, 0, peer.sockaddr(HOST_IP, PORT), 16);
    const w = host.workerNet.imports.host;
    const buf = host.wa(host.alloc(2048));
    assert.strictEqual(w.net_frame_peek(buf, 2048), 29);
    assert.strictEqual(w.net_frame_peek(buf, 2048), 29);
    w.net_frame_commit();
    assert.strictEqual(w.net_frame_peek(buf, 2048), 0);
  });

  await check('a datagram is sent without waiting; the peer gets it intact', () => {
    const beforeRpc = rpcs(host), beforePost = posted(host);
    const msg = Array.from(Buffer.from('ping over the room'));
    assert.strictEqual(host.wat.test_call_sendto(udpHost, host.buf(msg), msg.length, 0,
      host.sockaddr(PEER_IP, PORT), 16) | 0, msg.length);
    assert.strictEqual(rpcs(host) - beforeRpc, 0, 'the send made a round trip');
    assert.strictEqual(posted(host) - beforePost, 1);
    const prx = peer.buf(256);
    let n = -1;
    for (let i = 0; i < 4 && n < 0; i++) n = peer.wat.test_call_recvfrom(udpPeer, prx, 256, 0, 0, 0) | 0;
    assert.strictEqual(n, msg.length);
    assert.deepStrictEqual(peer.readBuf(prx, n), msg);
    assert.strictEqual(census(host)['net_frame_send~async'], 1);
  });

  await check('a stream frame still waits for the page (send window depends on it)', () => {
    const w = host.workerNet.imports.host;
    const ga = host.alloc(64);
    const dv = new DataView(host.memory.buffer, host.wa(ga), 64);
    dv.setUint32(0, 0x314E4C56, true); dv.setUint32(4, 3, true);   // vln/1 DATA
    dv.setUint32(8, 0x0A000001, true); dv.setUint32(16, 0x0A000003, true); dv.setUint32(24, 4, true);
    const before = rpcs(host);
    assert.strictEqual(w.net_frame_send(host.wa(ga), 32), 1);
    assert.strictEqual(rpcs(host) - before, 1);
    for (let i = 0; i < 4; i++) peer.wat.vlan_pump();   // nobody listens: peer answers RST
    host.wat.vlan_pump();
  });

  await check('a wire that cannot announce arrivals keeps every peek a round trip', async () => {
    const inbox = [];
    const bare = { peek: () => inbox[0] || null, commit: () => inbox.shift(), get pending() { return inbox.length; },
      send: () => true };
    const lone = await makeNode(wasm, bare, '10.0.0.5', { workerNet: true });
    const before = rpcs(lone);
    for (let i = 0; i < 10; i++) lone.wat.vlan_pump();
    assert.strictEqual(rpcs(lone) - before, 10);
  });

  console.log(failures ? `test-vlan-worker-rpc: ${failures} FAILED` : 'test-vlan-worker-rpc: all checks passed');
  process.exit(failures ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });

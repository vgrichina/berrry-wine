'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pair = require('../lib/agent-pair');
const nacl = require('../lib/vendor/tweetnacl');
const { getEventListeners } = require('node:events');
const vm = require('node:vm');

// Only the relative ES-module import is relocated to a data URL. Both
// production modules and the actual pairing/framing library run unchanged.
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const drain = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const sdp = pair.minimalSdp({ ufrag: 'fixture', pwd: 'authored-password',
  fingerprint: new Uint8Array(32).fill(7), candidates: [] }, 'offer');

async function main() {
  const keys = ['window', 'location', 'document', 'CustomEvent', 'RTCPeerConnection', 'fetch', 'setTimeout', 'clearTimeout'];
  const saved = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const realNow = Date.now;
  let now = 1800000000000, timerId = 0;
  const timers = new Map();
  Date.now = () => now;
  globalThis.setTimeout = (fn, delay) => {
    const id = ++timerId;
    timers.set(id, { fn, at: now + delay });
    return id;
  };
  globalThis.clearTimeout = id => timers.delete(id);
  async function advance(ms, fire = true) {
    now += ms;
    if (fire) {
      for (const [id, timer] of [...timers]) if (timer.at <= now && timers.delete(id)) timer.fn();
    }
    await drain();
  }
  const unhandled = [];
  const onUnhandled = error => unhandled.push(error);
  process.on('unhandledRejection', onUnhandled);
  const peers = [], requests = [], events = [], calls = [];
  const plans = [];
  const gate = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
  const listeners = new Map();
  class Channel {
    readyState = 'connecting';
    sent = [];
    send(frame) { assert.equal(this.readyState, 'open'); this.sent.push(JSON.parse(frame)); }
    open() { this.readyState = 'open'; this.onopen(); }
    close() { this.readyState = 'closed'; }
    // Deliberately retain delivery after close to exercise already queued callbacks.
    deliver(msg) { for (const frame of pair.frames(msg)) this.onmessage({ data: frame }); }
  }
  class Peer {
    iceGatheringState = 'complete';
    channel = new Channel();
    constructor() {
      this.plan = plans.shift() || {};
      this.iceListeners = new Set();
      if (this.plan.gathered) this.iceGatheringState = 'gathering';
      peers.push(this);
    }
    createDataChannel() { return this.channel; }
    async createOffer() { if (this.plan.offer) await this.plan.offer.promise; return { type: 'offer', sdp }; }
    async setLocalDescription(description) { if (this.plan.local) await this.plan.local.promise; this.localDescription = description; }
    async setRemoteDescription() { this.channel.open(); }
    addEventListener(type, fn) { this.iceListeners.add(fn); }
    removeEventListener(type, fn) { this.iceListeners.delete(fn); }
    gathered() { this.iceGatheringState = 'complete'; for (const fn of this.iceListeners) fn(); }
    close() { this.closed = true; }
  }
  Object.assign(globalThis, {
    window: {
      nacl, AgentPair: pair,
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatchEvent(event) { events.push(event); for (const fn of listeners.get(event.type) || []) fn(event); },
      WineFrozen: {
        step(n) { calls.push(['step', n]); return { stepped: n }; },
        setEnabled(on) { calls.push(['frozen', on]); return { frozen: on }; },
      },
    },
    location: { origin: 'https://authored.invalid', href: 'https://authored.invalid/?debug', search: '?debug' },
    document: { get title() { calls.push('title'); return 'authored guest fixture'; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    RTCPeerConnection: Peer,
    // Ignore abort deliberately: ownership must end even if transport/body does not.
    fetch: (url, options) => new Promise((resolve, reject) => {
      resolve.signal = options.signal;
      resolve.reject = reject;
      requests.push(resolve);
    }),
  });
  const remoteSource = fs.readFileSync(path.join(__dirname, '../lib/agent-remote.js'), 'utf8');
  const connectSource = fs.readFileSync(path.join(__dirname, '../lib/agent-connect.js'), 'utf8');
  const connect = await import(moduleUrl(connectSource.replace("'./agent-remote.js'", JSON.stringify(moduleUrl(remoteSource)))));
  const controllers = [];
  globalThis.__webrtcLifetime = { calls };
  async function connected() {
    const states = [];
    const controller = await connect.startPairing({ perms: { eval: true }, onState: state => states.push(state) });
    controllers.push(controller);
    const sealed = pair.sealAnswer(pair.readToken(controller.state.token), sdp,
      { username: 'fixturebot', secretKey: nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(3)).secretKey });
    requests.shift()({ ok: true, json: async () => [{ value: sealed }] });
    await drain();
    assert.equal(controller.state.phase, 'asking');
    await controller.allow();
    assert.equal(controller.state.phase, 'connected');
    return { controller, states, channel: peers.at(-1).channel };
  }
  function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    globalThis.__webrtcLifetime.gate = promise;
    return { resolve, reject };
  }
  const batch = id => ({ t: 'cmds', id, commands: [
    { id: 'first', action: 'eval', code: '__webrtcLifetime.calls.push("started"); __webrtcLifetime.gate.then(v => { __webrtcLifetime.calls.push("settled"); return v; })' },
    { id: 'step', action: 'step', n: 9 },
    { id: 'frozen', action: 'frozen', mode: 'on' },
    { id: 'input', action: 'user-input', mode: 'off' },
    { id: 'release-input', action: 'user-input', mode: 'on' },
    { id: 'tail', action: 'eval', code: '__webrtcLifetime.calls.push("tail"); "done"' },
    { id: 'ping', action: 'ping' },
  ] });
  try {
    // User listeners run synchronously. These VM callbacks call only the
    // exported controller and the authored channel, never real page input.
    for (const mode of ['watch', 'paused']) {
      const live = await connected();
      let armed = false;
      const unsubscribe = live.controller.subscribe(vm.runInNewContext(`state => {
        if (!isArmed() || state.mode !== target) return;
        disarm();
        controller.setMode('drive');
        deliver({ t: 'cmds', id: 'nested-drive', commands: [{ action: 'user-input', mode: 'off' }] });
      }`, { isArmed: () => armed, disarm: () => { armed = false; },
        target: mode, controller: live.controller, deliver: msg => live.channel.deliver(msg) }));
      armed = true;
      live.controller.setMode(mode);
      const immediateInput = window.__agentInputExclusive;
      await drain();
      assert.deepEqual({ mode: live.controller.state.mode, input: immediateInput,
        event: live.channel.sent.filter(m => m.event?.type === 'mode').at(-1).event.mode },
      { mode: 'drive', input: true, event: 'drive' },
      `${mode}: outer continuation must preserve reclaimed input and the listener's final mode event`);
      unsubscribe();
      live.controller.disconnect();
      console.log(`PASS synchronous ${mode} listener resumes drive: input and mode event ownership`);
    }
    for (const replacement of [false, true]) {
      const live = await connected();
      let armed = false;
      const starting = [];
      let closedNotifications = 0;
      const observed = [];
      const stopFirst = live.controller.subscribe(vm.runInNewContext(`state => {
        if (isArmed() && state.phase === 'connected' && state.mode === 'watch') {
          disarm();
          controller.disconnect();
        }
      }`, { isArmed: () => armed, disarm: () => { armed = false; }, controller: live.controller }));
      const stopSecond = live.controller.subscribe(state => {
        observed.push([state.phase, state.mode]);
        if (state.phase === 'closed') {
          closedNotifications++;
          if (replacement) starting.push(connect.startPairing());
        }
      });
      // Exceptions must still be isolated from the remaining listeners.
      let throwArmed = false;
      const stopException = live.controller.subscribe(() => { if (throwArmed) throw new Error('listener fixture'); });
      let afterException = 0;
      const stopAfter = live.controller.subscribe(() => { afterException++; });
      const before = afterException;
      throwArmed = true;
      armed = true;
      live.controller.setMode('watch');
      const freshControllers = await Promise.all(starting);
      controllers.push(...freshControllers);
      assert.deepEqual({ closedNotifications, replacementPhases: freshControllers.map(c => c.state.phase) },
        { closedNotifications: 1, replacementPhases: replacement ? ['waiting'] : [] },
        'nested retirement must not deliver twice and spuriously retire a listener-started replacement');
      assert.deepEqual(observed, [['connected', 'drive'], ['closed', 'watch']]);
      assert.equal(afterException, before + 1, 'throwing listener must not prevent terminal delivery');
      assert.equal(live.channel.sent.filter(m => m.event?.type === 'mode').length, 0,
        'retired continuation cannot send a mode event');
      if (replacement) {
        const fresh = freshControllers[0];
        assert.equal(connect.current(), fresh);
        assert.equal(fresh.state.phase, 'waiting');
        // Consume its real sealed answer and reclaim input through its channel.
        const peer = peers.at(-1);
        const sealed = pair.sealAnswer(pair.readToken(fresh.state.token), sdp,
          { username: 'listenerbot', secretKey: nacl.sign.keyPair().secretKey });
        requests.shift()({ ok: true, json: async () => [{ value: sealed }] });
        await drain();
        await fresh.allow();
        peer.channel.deliver({ t: 'cmds', id: 'listener-owner', commands: [{ action: 'user-input', mode: 'off' }] });
        await drain();
        live.controller.setMode('paused'); live.controller.disconnect();
        assert.equal(window.__agentInputExclusive, true);
        assert.equal(listeners.get('agent-remote-input').size, 1);
        fresh.disconnect();
      }
      for (const stop of [stopFirst, stopSecond, stopException, stopAfter]) stop();
      console.log(`PASS synchronous listener ${replacement ? 'replacement' : 'disconnect'}: single terminal delivery and retired continuation`);
    }
    for (const mode of ['watch', 'paused', 'drive']) {
      const live = await connected();
      live.channel.deliver({ t: 'cmds', id: 'initial-drive', commands: [{ action: 'user-input', mode: 'off' }] });
      await drain();
      live.controller.setMode(mode);
      assert.equal(window.__agentInputExclusive, mode === 'drive');
      live.channel.deliver({ t: 'cmds', id: 'mode-check', commands: [{ action: 'step', n: 1 }, { action: 'ping' }] });
      await drain();
      const results = live.channel.sent.find(m => m.id === 'mode-check').results;
      assert.equal(results[0].ok, mode === 'drive');
      assert.equal(results[1].ok, true, 'ping remains available in every mode');
      assert.equal(live.channel.sent.filter(m => m.event?.type === 'mode').at(-1).event.mode, mode);
      live.controller.disconnect();
      console.log(`PASS ordinary ${mode}: input release, command permissions and mode event`);
    }
    for (const stage of ['fetch', 'json']) for (const retirement of ['expiry', 'disconnect', 'replacement']) {
      for (const lateReject of [false, true]) {
        const states = [];
        const old = await connect.startPairing({ autoAllow: true, onState: s => states.push(s) });
        controllers.push(old);
        const peer = peers.at(-1), body = gate(), respond = requests.shift();
        let bodyReads = 0;
        const sealed = pair.sealAnswer(pair.readToken(old.state.token), sdp,
          { username: 'latebot', secretKey: nacl.sign.keyPair().secretKey });
        const response = { ok: true, json: () => { bodyReads++; return body.promise; } };
        if (stage === 'json') { respond(response); await drain(); }
        let fresh;
        if (retirement === 'expiry') await advance(old.state.expires - now);
        else if (retirement === 'replacement') fresh = await connected();
        else { old.disconnect(); await drain(); }
        assert.equal(old.state.phase, retirement === 'expiry' ? 'expired' : 'closed',
          `hung ${stage} must retire at ${retirement} without transport settlement`);
        assert.ok(respond.signal instanceof AbortSignal, 'fetch carries this pairing\'s signal');
        assert.equal(respond.signal.aborted, true);
        assert.equal(getEventListeners(respond.signal, 'abort').length, 0, 'cancellation waiter released');
        assert.equal(timers.size, 0, 'no waiting/retry timers survive retirement or accepted answer');
        assert.ok(peer.closed);
        if (!fresh) fresh = await connected();
        fresh.channel.deliver({ t: 'cmds', id: 'new-owner', commands: [{ action: 'user-input', mode: 'off' }] });
        await drain();
        const oldState = old.state, count = states.length, freshState = fresh.controller.state;
        if (stage === 'fetch') {
          if (lateReject) respond.reject(new Error('late ignored-abort fetch rejection'));
          else respond(response);
        } else if (lateReject) body.reject(new Error('late ignored-abort body rejection'));
        else body.resolve([{ value: sealed }]);
        await drain();
        assert.deepEqual(old.state, oldState);
        assert.equal(states.length, count);
        assert.equal(bodyReads, stage === 'json' ? 1 : 0, 'late response must not start reading its body');
        assert.deepEqual(fresh.controller.state, freshState);
        assert.equal(connect.current(), fresh.controller);
        assert.equal(window.__agentInputExclusive, true);
        assert.equal(listeners.get('agent-remote-input').size, 1);
        old.disconnect(); old.deny();
        fresh.controller.takeBack();
        assert.equal(fresh.channel.sent.at(-2).event.type, 'user-took-input');
        fresh.controller.disconnect();
        assert.equal(timers.size, 0);
        console.log(`PASS hung ${stage} ${retirement}, late ${lateReject ? 'rejection' : 'answer'}: bounded ownership, new input preserved`);
      }
    }
    for (const stage of ['fetch', 'json']) {
      const old = await connect.startPairing();
      controllers.push(old);
      const oldRequest = requests.shift(), body = gate();
      if (stage === 'json') { oldRequest({ ok: true, json: () => body.promise }); await drain(); }
      await advance(2000);
      const fresh = await connect.startPairing();
      controllers.push(fresh);
      const freshRequest = requests.shift();
      assert.notEqual(freshRequest.signal, oldRequest.signal);
      assert.equal(oldRequest.signal.aborted, true);
      assert.equal(freshRequest.signal.aborted, false, 'replacement owns a separate request');
      old.disconnect(); old.deny();
      if (stage === 'fetch') oldRequest.reject(new Error('retired request'));
      else body.reject(new Error('retired body'));
      await advance(old.state.expires - now);
      assert.equal(fresh.state.phase, 'waiting', 'old deadline cannot expire replacement');
      assert.equal(freshRequest.signal.aborted, false, 'retired controls never abort replacement');
      assert.equal(timers.size, 1, 'only replacement deadline remains');
      const sealed = pair.sealAnswer(pair.readToken(fresh.state.token), sdp,
        { username: 'replacement', secretKey: nacl.sign.keyPair().secretKey });
      freshRequest({ ok: true, json: async () => [{ value: sealed }] });
      await drain();
      assert.equal(fresh.state.phase, 'asking');
      assert.equal(timers.size, 0);
      fresh.disconnect();
      console.log(`PASS hung ${stage} replacement request/deadline isolation`);
    }
    for (const stage of ['fetch', 'json']) {
      const old = await connect.startPairing();
      controllers.push(old);
      const respond = requests.shift(), body = gate();
      respond.signal.addEventListener('abort', () => {
        if (stage === 'fetch') respond.reject(new Error('fetch honored abort'));
        else body.reject(new Error('body honored abort'));
      }, { once: true });
      if (stage === 'json') { respond({ ok: true, json: () => body.promise }); await drain(); }
      await advance(old.state.expires - now);
      assert.equal(old.state.phase, 'expired');
      assert.equal(getEventListeners(respond.signal, 'abort').length, 0);
      assert.equal(timers.size, 0);
      console.log(`PASS hung ${stage} transport honors abort without unhandled rejection`);
    }
    // A throttled timer cannot admit an answer after the deadline either.
    for (const stage of ['fetch', 'json']) {
      const old = await connect.startPairing({ autoAllow: true });
      controllers.push(old);
      const respond = requests.shift(), body = gate();
      const sealed = pair.sealAnswer(pair.readToken(old.state.token), sdp,
        { username: 'expired', secretKey: nacl.sign.keyPair().secretKey });
      const response = { ok: true, json: () => body.promise };
      if (stage === 'json') { respond(response); await drain(); }
      await advance(old.state.expires - now, false);
      if (stage === 'fetch') respond(response);
      body.resolve([{ value: sealed }]);
      await drain();
      assert.equal(old.state.phase, 'expired');
      assert.equal(timers.size, 0);
      console.log(`PASS late ${stage} completion ahead of delayed deadline timer`);
    }
    for (const failure of ['fetch', 'json', 'http', 'empty', 'invalid']) {
      const live = await connect.startPairing();
      controllers.push(live);
      const first = requests.shift();
      if (failure === 'fetch') first.reject(new Error('offline fixture'));
      else first({ ok: failure !== 'http', json: async () => {
        if (failure === 'json') throw new Error('body fixture');
        return failure === 'invalid' ? [{ value: 'invalid sealed answer' }] : [];
      } });
      await drain();
      assert.equal(live.state.phase, 'waiting');
      assert.equal(getEventListeners(first.signal, 'abort').length, 0);
      assert.equal(timers.size, 2, 'retry and independent deadline are both owned');
      await advance(1499);
      assert.equal(requests.length, 0);
      await advance(1);
      const retry = requests.shift();
      assert.equal(retry.signal, first.signal);
      const sealed = pair.sealAnswer(pair.readToken(live.state.token), sdp,
        { username: 'retrybot', secretKey: nacl.sign.keyPair().secretKey });
      retry({ ok: true, json: async () => [{ value: sealed }] });
      await drain();
      assert.equal(live.state.phase, 'asking');
      assert.equal(timers.size, 0, 'accepted answer releases waiting deadline');
      await advance(1000000);
      assert.equal(live.state.phase, 'asking', 'expiry applies only while waiting');
      await live.allow();
      assert.equal(live.state.phase, 'connected');
      live.disconnect();
      console.log(`PASS ordinary ${failure} retry then consent and connection`);
    }
    for (const stage of ['library', 'offer', 'local', 'gathered']) {
      const pending = gate(), states = [];
      if (stage === 'library') window.AgentPair = pending.promise;
      else plans.push({ [stage]: pending });
      const starting = connect.startPairing({ onState: s => states.push(s) });
      await drain();
      const oldPeer = stage === 'library' ? null : peers.at(-1);
      window.AgentPair = pair;
      const fresh = await connected();
      fresh.channel.deliver({ t: 'cmds', id: 'ownership', commands: [{ action: 'user-input', mode: 'off' }] });
      await drain();
      const requestCount = requests.length;
      if (stage === 'gathered') {
        assert.equal(oldPeer.iceListeners.size, 0, 'retirement releases gathering listener');
        oldPeer.gathered();
      }
      else pending.resolve(stage === 'library' ? pair : undefined);
      const retired = await starting;
      controllers.push(retired);
      assert.equal(retired.state.phase, 'closed', `${stage}: superseded startup stays closed`);
      assert.equal(retired.link, null, `${stage}: no retired link publication`);
      assert.equal(requests.length, requestCount, 'retired startup never polls');
      assert.equal(connect.current(), fresh.controller);
      assert.equal(window.__agentInputExclusive, true);
      assert.equal(listeners.get('agent-remote-input').size, 1);
      if (oldPeer) { assert.ok(oldPeer.closed); oldPeer.channel.open(); oldPeer.connectionState = 'failed'; oldPeer.onconnectionstatechange(); }
      retired.takeBack(); retired.setMode('watch'); retired.setPerms({ control: false }); retired.disconnect(); retired.deny();
      assert.equal(window.__agentInputExclusive, true, 'retired controls/callbacks preserve input');
      assert.equal(retired.state.phase, 'closed');
      fresh.controller.takeBack();
      assert.equal(fresh.channel.sent.at(-2).event.type, 'user-took-input');
      fresh.controller.disconnect();
      console.log(`PASS deferred ${stage} overlap: latest controller, listener and input ownership`);
    }
    for (const stage of ['library', 'offer', 'local']) for (const replace of [false, true]) {
      const pending = gate(), states = [];
      if (stage === 'library') window.AgentPair = pending.promise;
      else plans.push({ [stage]: pending });
      const starting = connect.startPairing({ onState: s => states.push(s) });
      const failed = assert.rejects(starting, /startup fixture/);
      await drain();
      const oldPeer = stage === 'library' ? null : peers.at(-1);
      window.AgentPair = pair;
      const fresh = replace ? await connected() : null;
      if (fresh) {
        fresh.channel.deliver({ t: 'cmds', id: 'failure-owner', commands: [{ action: 'user-input', mode: 'off' }] });
        await drain();
        assert.equal(window.__agentInputExclusive, true);
      }
      pending.reject(new Error('startup fixture'));
      await failed;
      if (oldPeer) {
        assert.ok(oldPeer.closed);
        assert.equal(oldPeer.channel.readyState, 'closed');
      }
      assert.equal(states.at(-1).phase, replace ? 'closed' : 'failed');
      assert.equal(listeners.get('agent-remote-input').size, fresh ? 1 : 0);
      if (fresh) {
        assert.equal(connect.current(), fresh.controller);
        assert.equal(window.__agentInputExclusive, true, 'stale startup rejection preserves latest input');
        fresh.controller.takeBack();
        assert.equal(fresh.channel.sent.at(-2).event.type, 'user-took-input');
        fresh.controller.disconnect();
      }
      console.log(`PASS ${stage} startup failure ${replace ? 'after replacement' : 'while current'}: resource cleanup`);
    }
    for (const stage of ['fetch', 'json']) for (const replace of [false, true]) {
      const states = [];
      const old = await connect.startPairing({ onState: s => states.push(s), autoAllow: true });
      controllers.push(old);
      const peer = peers.at(-1), pending = gate();
      const sealed = pair.sealAnswer(pair.readToken(old.state.token), sdp,
        { username: 'stalebot', secretKey: nacl.sign.keyPair().secretKey });
      const response = { ok: true, json: () => pending.promise };
      const respond = requests.shift();
      if (stage === 'json') { respond(response); await drain(); }
      const fresh = replace ? await connected() : null;
      if (!fresh) old.disconnect();
      const count = states.length;
      if (stage === 'fetch') respond(response);
      pending.resolve([{ value: sealed }]);
      await drain();
      assert.equal(old.state.phase, 'closed');
      assert.equal(states.length, count, 'retired poll cannot publish asking/connecting');
      assert.equal(peer.channel.readyState, 'closed');
      if (fresh) { assert.equal(connect.current(), fresh.controller); fresh.controller.disconnect(); }
      console.log(`PASS stale ${stage} ${replace ? 'replacement' : 'disconnect'}: no answer resurrection`);
    }
    for (const rejected of [false, true]) {
      calls.length = 0;
      const live = await connected(), gate = deferred();
      live.channel.deliver(batch('normal'));
      await drain();
      assert.deepEqual(calls, ['started']);
      assert.equal(live.channel.sent.filter(m => m.t === 'results').length, 0);
      if (rejected) gate.reject(new Error('deferred fixture rejection'));
      else gate.resolve({ completed: true });
      await drain();
      const reply = live.channel.sent.find(m => m.t === 'results');
      assert.equal(reply.results.length, 7);
      assert.deepEqual(reply.results[0], rejected
        ? { id: 'first', ok: false, error: 'deferred fixture rejection' }
        : { id: 'first', ok: true, value: { completed: true } });
      assert.ok(reply.results.slice(1).every(result => result.ok));
      assert.equal(live.controller.state.commands, 7);
      assert.ok(calls.includes('tail'), 'a live rejection only fails its own command');
      live.controller.disconnect();
      console.log(`PASS normal ${rejected ? 'rejection' : 'completion'}: awaited ordering and batch result contract`);
    }
    for (const replacement of [false, true]) for (const rejected of [false, true]) {
      calls.length = 0;
      const old = await connected(), gate = deferred();
      old.channel.deliver(batch('retired'));
      await drain();
      assert.deepEqual(calls, ['started']);
      let fresh;
      if (replacement) fresh = await connected();
      else old.controller.disconnect();
      assert.equal(old.controller.state.phase, 'closed');
      assert.equal(window.__agentInputExclusive, false);
      const oldState = old.controller.state, stateCount = old.states.length;
      const eventCount = events.length, sentCount = old.channel.sent.length;
      if (fresh) {
        fresh.channel.deliver({ t: 'cmds', id: 'fresh', commands: [{ action: 'user-input', mode: 'off' }] });
        await drain();
        assert.equal(window.__agentInputExclusive, true);
        assert.equal(fresh.controller.state.commands, 1);
      }
      const freshState = fresh?.controller.state;
      const settledEvents = events.length;
      if (rejected) gate.reject(new Error('retired deferred rejection'));
      else gate.resolve('in-flight completion is permitted');
      await drain();
      assert.deepEqual(calls, rejected ? ['started'] : ['started', 'settled'],
        'already executing page promise may complete; retired tail must not act');
      assert.deepEqual(old.controller.state, oldState, 'retired batch must not publish stale state');
      assert.equal(old.states.length, stateCount);
      assert.equal(old.channel.sent.length, sentCount, 'retired batch must not send results');
      assert.equal(events.length, settledEvents, 'retired completion must not publish input/action events');
      old.channel.deliver({ t: 'cmds', id: 'late', commands: [{ action: 'step', n: 77 }] });
      await drain();
      assert.equal(window.__agentInputExclusive, !!fresh, 'a retired delivery cannot change input ownership');
      assert.equal(old.states.length, stateCount);
      assert.equal(events.length, settledEvents);
      assert.deepEqual(calls, rejected ? ['started'] : ['started', 'settled']);
      if (fresh) {
        assert.deepEqual(fresh.controller.state, freshState);
        assert.equal(connect.current(), fresh.controller);
        assert.equal(window.__agentInputExclusive, true, 'old work must preserve new input ownership');
        fresh.controller.takeBack();
        assert.equal(fresh.channel.sent.at(-2).event.type, 'user-took-input', 'new pairing listener stays installed');
        fresh.controller.disconnect();
      } else assert.equal(events.length, eventCount);
      console.log(`PASS ${replacement ? 'replacement' : 'disconnect'} + deferred ${rejected ? 'rejection' : 'completion'}: tail, input, state, events, pairing`);
    }
    assert.equal(timers.size, 0, 'all pairing timers released');
    await drain();
    assert.deepEqual(unhandled, [], 'late transport/body rejections are handled');
  } finally {
    for (const controller of controllers) controller.disconnect();
    connect.current()?.disconnect();
    for (const peer of peers) { peer.channel.close(); peer.close(); }
    delete globalThis.__webrtcLifetime;
    Date.now = realNow;
    process.removeListener('unhandledRejection', onUnhandled);
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

main().catch(error => {
  console.error(String(error.stack || error).replace(/data:text\/javascript;base64,[A-Za-z0-9+/=]+/g, 'production-module'));
  // A deliberately broken baseline can leave setup/timers alive. Never let
  // them run against globals restored by fixture teardown after a failure.
  process.exit(1);
});

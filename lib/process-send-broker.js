'use strict';

// Request ownership only. Adapters execute on the receiving guest thread and
// report deferred without entering a callback when it is not at a message call.
// A scheduler calls notifyReady after receiver progress; no polling loop here.
class ProcessSendBroker {
  constructor() { this.processes = new Map(); this.requests = new Set(); this.serial = 0; }

  register(pid, adapter) {
    if (this.processes.has(pid)) throw new Error('Process already registered');
    if (typeof adapter.dispatch !== 'function') throw new TypeError('Missing send dispatcher');
    const endpoint = { pid, adapter, live: true, queue: [], stack: [], readyEpoch: 0, threads: new Map() };
    this.processes.set(pid, endpoint);
    return endpoint;
  }

  _live(endpoint) {
    return endpoint?.live && this.processes.get(endpoint.pid) === endpoint;
  }

  _error(code) { return Object.assign(new Error(code), { code }); }

  async send(sender, receiver, message, context, senderLink, senderKey) {
    if (!this._live(sender)) return Promise.reject(this._error('sender-gone'));
    if (senderLink && sender.adapter.ownsLink && !sender.adapter.ownsLink(senderLink))
      throw this._error('sender-gone');
    if (!this._live(receiver)) return Promise.reject(this._error('receiver-gone'));
    // A restored sender reattaches to the receiving request. Reissuing the
    // callback would repeat guest side effects already retained in its SNAP.
    const restored = this._restored?.find(r => r.sender === sender && r.senderLink === senderLink &&
      r.senderKey === senderKey);
    if (restored) {
      if (restored.receiver !== receiver || restored.message.windowToken !== message.windowToken ||
          (restored.parent || null) !== (context?.request || null) ||
          JSON.stringify({ ...restored.message, windowToken: null }) !== JSON.stringify({ ...message, windowToken: null }))
        throw this._error('restored-send-mismatch');
      this._restored.splice(this._restored.indexOf(restored), 1);
      return restored.promise;
    }
    // Context is supplied only to a currently executing adapter callback.
    // Reusing a completed context must not bypass another callback's ownership.
    if (context && (!this.requests.has(context.request) || context.request.settled ||
        context.request.receiver !== sender ||
        (sender.adapter.resolve && context.request.lane.link !== senderLink)))
      return Promise.reject(this._error('stale-send-context'));
    let link;
    this._resolving = (this._resolving || 0) + 1;
    try { link = receiver.adapter.resolve ? await receiver.adapter.resolve(message) : undefined; }
    finally { this._resolving--; }
    if (!this._live(receiver) || (receiver.adapter.resolve && !link)) throw this._error('receiver-gone');
    if (!this._live(sender)) throw this._error('sender-gone');
    if (senderLink && sender.adapter.ownsLink && !sender.adapter.ownsLink(senderLink))
      throw this._error('sender-gone');
    if (context && (!this.requests.has(context.request) || context.request.settled))
      throw this._error('stale-send-context');
    let lane = receiver;
    if (link !== undefined) {
      lane = receiver.threads.get(link);
      if (!lane) {
        lane = { link, queue: [], stack: [], readyEpoch: 0, endpoint: receiver };
        receiver.threads.set(link, lane);
      }
    }
    const chain = context ? context.chain : Symbol('send chain');
    return new Promise((resolve, reject) => {
      if (!Number.isSafeInteger(++this.serial)) throw Error('Process send serial exhausted');
      const request = { id: this.serial, sender, senderLink, senderKey, receiver, lane, message: Object.freeze({...message}),
        chain, parent: context?.request || null, resolve, reject,
        settled: false, deferred: false, executing: false };
      this.requests.add(request);
      request.unsubscribeRetiring = senderLink?.onRetiring?.(() =>
        this._settle(request, this._error('sender-gone')));
      // onRetiring may call back synchronously for an already retired link.
      if (request.settled) { request.unsubscribeRetiring?.(); return; }
      request.unsubscribeReceiverRetiring = link?.onRetiring?.(() => {
        request.receiverRetiring = true;
        // An in-flight adapter still owns its frame/retirement receipt. If it
        // returns deferred below, no frame was entered and cancellation wins.
        if (!request.executing) this._settle(request, this._error('receiver-gone'));
      });
      if (request.settled) { request.unsubscribeReceiverRetiring?.(); return; }
      lane.queue.push(request);
      this._pump(receiver, lane);
    });
  }

  enterWait(context, link, token) {
    const request = context?.request;
    if (!this.requests.has(request) || request.settled || request.lane.stack.at(-1) !== request ||
        request.lane.link !== link || !Number.isSafeInteger(token?.frameToken) ||
        !Number.isSafeInteger(token?.waitEpoch) || (request.wait && !(request._restoredWait &&
          request.wait.frameToken === token.frameToken && request.wait.waitEpoch === token.waitEpoch)))
      throw this._error('stale-send-context');
    const restored = request._restoredWait;
    delete request._restoredWait;
    const wait = request.wait || Object.freeze({ frameToken: token.frameToken, waitEpoch: token.waitEpoch, yield: token.yield || 10 });
    request.wait = wait;
    if (!restored) {
      request.lane.readyEpoch++;
      for (const queued of request.lane.queue) queued.deferred = false;
      this._pump(request.receiver, request.lane);
    }
    return async () => {
      if (request.wait === wait) request.wait = null;
      await this._waitTop(request);
    };
  }

  async enterThreadWait(endpoint, link, token) {
    if (!this._live(endpoint) || !link || token?.frameToken !== 0 || !Number.isSafeInteger(token.waitEpoch))
      throw this._error('stale-send-context');
    let lane = endpoint.threads.get(link);
    if (!lane) {
      lane = { link, queue: [], stack: [], readyEpoch: 0, endpoint };
      endpoint.threads.set(link, lane);
    }
    if (lane._restoredRootWait && lane.wait?.frameToken === token.frameToken && lane.wait?.waitEpoch === token.waitEpoch) {
      delete lane._restoredRootWait;
      const wait = lane.wait;
      return async () => {
        if (lane.wait === wait) lane.wait = null;
        while (lane.stack.length) await lane.stack.at(-1).unwound;
      };
    }
    // Admission may already be in flight when the Worker captures the root
    // wait. Its atomic guard defers that unowned offer; let the broker receipt
    // drain before publishing the new token.
    while (lane.stack.length) await lane.stack.at(-1).unwound;
    if (!this._live(endpoint) || (endpoint.adapter.ownsLink && !endpoint.adapter.ownsLink(link)))
      throw this._error('sender-gone');
    if (lane.wait) throw this._error('stale-send-context');
    lane.wait = Object.freeze({...token});
    lane.readyEpoch++;
    for (const queued of lane.queue) queued.deferred = false;
    this._pump(endpoint, lane);
    return async () => {
      lane.wait = null;
      while (lane.stack.length) await lane.stack.at(-1).unwound;
    };
  }

  async _waitTop(request) {
    while (request.lane.stack.includes(request) && request.lane.stack.at(-1) !== request)
      await request.lane.stack.at(-1).unwound;
  }

  _settle(request, error, result) {
    if (request.settled) return;
    request.settled = true;
    request.unsubscribeRetiring?.();
    request.unsubscribeReceiverRetiring?.();
    const queued = request.lane.queue.indexOf(request);
    if (queued >= 0) request.lane.queue.splice(queued, 1);
    this.requests.delete(request);
    if (error) request.reject(error);
    else request.resolve(result | 0);
  }

  retire(endpoint) {
    if (!this._live(endpoint)) return;
    endpoint.live = false;
    this.processes.delete(endpoint.pid);
    for (const request of [...this.requests]) {
      if (request.receiver === endpoint || request.sender === endpoint) {
        this._settle(request, this._error(request.receiver === endpoint
          ? 'receiver-gone' : 'sender-gone'));
      }
    }
    // An executing receiver callback still owns its frame after sender exit.
    // Let it unwind; do not inject aborts into a possibly nested guest frame.
    for (const other of this.processes.values()) this._pump(other);
  }

  notifyReady(endpoint, link) {
    if (!this._live(endpoint)) return;
    if (link !== undefined) {
      const lane = endpoint.threads.get(link);
      if (!lane) return;
      lane.readyEpoch++;
      for (const request of lane.queue) request.deferred = false;
      this._pump(endpoint, lane);
      return;
    }
    endpoint.readyEpoch++;
    for (const request of endpoint.queue) request.deferred = false;
    for (const lane of endpoint.threads.values()) {
      lane.readyEpoch++;
      for (const request of lane.queue) request.deferred = false;
    }
    this._pump(endpoint);
  }

  hasPending(endpoint, link) {
    const lanes = link === undefined ? [endpoint, ...endpoint.threads.values()] : [endpoint.threads.get(link)];
    return this._live(endpoint) && lanes.some(lane => lane && (lane.stack.length > 0 ||
      lane.queue.some(request => !request.settled)));
  }

  _pump(endpoint, lane) {
    if (!this._live(endpoint) || this._snapshotHeld) return;
    if (!lane) {
      for (const target of [endpoint, ...endpoint.threads.values()]) this._pump(endpoint, target);
      return;
    }
    for (const request of [...lane.queue]) {
      if (!this._live(request.sender) || (request.senderLink && request.sender.adapter.ownsLink &&
          !request.sender.adapter.ownsLink(request.senderLink)))
        this._settle(request, this._error('sender-gone'));
      else if (request.receiverRetiring || (lane.link && endpoint.adapter.ownsLink &&
          !endpoint.adapter.ownsLink(lane.link)))
        this._settle(request, this._error('receiver-gone'));
    }
    lane.queue = lane.queue.filter(r => !r.settled);
    const owner = lane.stack.at(-1);
    const canEnter = request => {
      if (!owner) return true;
      if (request.chain !== owner.chain) return !!owner.wait;
      // Same-chain siblings are independent callbacks too. Only a descendant
      // of the current frame may reenter it, maintaining a real call stack.
      for (let parent=request.parent;parent;parent=parent.parent)
        if (parent === owner) return true;
      return false;
    };
    const index = lane.queue.findIndex(r => !r.deferred && canEnter(r));
    if (index < 0) return;
    const request = lane.queue.splice(index, 1)[0];
    request.executing = true;
    let release;
    request.unwound = new Promise(resolve => { release = resolve; });
    lane.stack.push(request);
    const context = Object.freeze({chain: request.chain, request});
    const admittedEpoch = lane.readyEpoch;
    const admission = owner?.wait || (!owner && lane.wait);
    this._drive(request, () => {
      if (request.settled || !this._live(endpoint)) return {unavailable:true};
      if (request.receiverRetiring || (lane.link && endpoint.adapter.ownsLink &&
          !endpoint.adapter.ownsLink(lane.link))) return {unavailable:true};
      if (!this._live(request.sender) || (request.senderLink && request.sender.adapter.ownsLink &&
          !request.sender.adapter.ownsLink(request.senderLink))) throw this._error('sender-gone');
      return endpoint.adapter.dispatch(request.message, context, lane.link, admission);
    }, admittedEpoch, release);
  }

  _drive(request, dispatch, admittedEpoch, release) {
    const lane = request.lane, endpoint = request.receiver;
    Promise.resolve().then(dispatch).then(async reply => {
      await this._waitTop(request);
      if (request.settled) return;
      if (reply?.deferred) {
        if (request.receiverRetiring || (lane.link && endpoint.adapter.ownsLink &&
            !endpoint.adapter.ownsLink(lane.link))) {
          this._settle(request, this._error('receiver-gone'));
          return;
        }
        request.deferred = lane.readyEpoch === admittedEpoch;
        lane.queue.unshift(request);
      } else if (reply?.unavailable) {
        this._settle(request, this._error('receiver-gone'));
      } else if (reply?.done === true && Number.isInteger(reply.result)) {
        this._settle(request, null, reply.result);
      } else {
        this._settle(request, this._error('invalid-send-reply'));
      }
    }, async error => {
      await this._waitTop(request);
      this._settle(request, error);
    }).finally(() => {
      request.executing = false;
      const index = lane.stack.indexOf(request);
      if (index >= 0) lane.stack.splice(index, 1);
      release();
      this._pump(endpoint, lane);
    });
  }

  snapshotHold() { this._snapshotHeld = true; }
  async snapshotSettle() {
    this.snapshotHold();
    // Resolution/admission commands finish on their original endpoint; an
    // entered receiver becomes the frame record parked by GuestThreadHost.
    while (this._resolving || [...this.requests].some(r => r.executing && !r.delivery))
      await new Promise(resolve => setTimeout(resolve, 1));
  }
  snapshotRelease() {
    this._snapshotHeld = false;
    if (!this._restoreExecuting) for (const endpoint of this.processes.values()) this._pump(endpoint);
  }

  // Only data crosses the boundary. Adapter/link identity is resolved by the
  // process owner, and an entered callback names its existing Worker frame.
  // Promises, subscriptions, chain Symbols and adapters remain physical wiring.
  snapshotState() {
    if (!this._snapshotHeld) throw Error('Process send snapshot requires a held broker');
    if (this._resolving) throw Error('Process send resolution has not settled');
    const requests = new Set(this.requests);
    for (const ep of this.processes.values()) for (const lane of [ep, ...ep.threads.values()])
      for (const r of lane.stack) requests.add(r);
    const chains = new Map();
    const link = (ep, value) => value === undefined ? null : ep.adapter.snapshotLink(value);
    const outLane = (ep, lane) => ({ link: link(ep, lane.link), readyEpoch: lane.readyEpoch,
      wait: lane.wait || null, queue: lane.queue.map(r => r.id), stack: lane.stack.map(r => r.id) });
    return { serial: this.serial,
      endpoints: [...this.processes.values()].map(ep => ({ pid: ep.pid,
        lanes: [ep, ...ep.threads.values()].map(lane => outLane(ep, lane)) })),
      requests: [...requests].map(r => {
        if (!r.settled && typeof r.senderKey !== 'string') throw Error('Process send has no sender-table identity');
        if (r.executing && !r.delivery) throw Error('Process send receiver admission has not settled');
        if (!chains.has(r.chain)) chains.set(r.chain, chains.size + 1);
        return { id: r.id, sender: r.sender.pid, receiver: r.receiver.pid,
          senderLink: link(r.sender, r.senderLink), receiverLink: link(r.receiver, r.lane.link),
          senderKey: r.senderKey, message: r.message, chain: chains.get(r.chain), parent: r.parent?.id || null,
          settled: r.settled, deferred: r.deferred, executing: r.executing,
          receiverRetiring: !!r.receiverRetiring, wait: r.wait || null, delivery: r.delivery || null };
      }) };
  }

  // All fresh physical endpoints and adopted Worker frames must exist first.
  // No dispatch is entered until snapshotResume; failed admission mutates none
  // of the current broker's lanes or callback lifetimes.
  snapshotRestore(saved) {
    if (!this._snapshotHeld) throw Error('Process send restore requires a held broker');
    if (this.requests.size || [...this.processes.values()].some(ep =>
      [ep, ...ep.threads.values()].some(l => l.queue.length || l.stack.length)))
      throw Error('Process send restore requires fresh receiver lanes');
    if (!Number.isSafeInteger(saved?.serial) || saved.serial < 0 || !Array.isArray(saved.endpoints) || !Array.isArray(saved.requests))
      throw Error('Invalid process send snapshot');
    const endpoints = new Map(), lanes = new Map(), rows = new Map(), chains = new Map();
    const resolveLink = (ep, token) => {
      if (token === null) return undefined;
      const value = ep.adapter.restoreLink(token);
      if (!value || ep.adapter.ownsLink && !ep.adapter.ownsLink(value)) throw Error('Process send restore link is not owned');
      return value;
    };
    for (const s of saved.endpoints) {
      const ep = this.processes.get(s.pid);
      if (!ep || endpoints.has(s.pid)) throw Error('Process send restore endpoint mismatch');
      endpoints.set(s.pid, ep);
      const list = [];
      for (const l of s.lanes) {
        const physical = resolveLink(ep, l.link);
        if (list.some(n => n.link === physical)) throw Error('Duplicate process send lane');
        list.push({ link: physical, endpoint: ep, readyEpoch: l.readyEpoch, wait: l.wait && Object.freeze({...l.wait}),
          _restoredRootWait: !!l.wait, queue: [], stack: [], saved: l });
      }
      if (list[0]?.link !== undefined) throw Error('Missing process send root lane');
      lanes.set(ep, list);
    }
    if (endpoints.size !== this.processes.size) throw Error('Process send restore process set mismatch');
    for (const s of saved.requests) {
      const sender = endpoints.get(s.sender), receiver = endpoints.get(s.receiver);
      if (!sender || !receiver || !Number.isSafeInteger(s.id) || s.id <= 0 || s.id > saved.serial || rows.has(s.id))
        throw Error('Invalid process send request owner');
      const receiverLink = resolveLink(receiver, s.receiverLink);
      const lane = lanes.get(receiver).find(l => l.link === receiverLink);
      if (!lane) throw Error('Missing process send receiver lane');
      if (!chains.has(s.chain)) chains.set(s.chain, Symbol('restored send chain'));
      const r = { ...s, sender, receiver, senderLink: resolveLink(sender, s.senderLink), lane,
        chain: chains.get(s.chain), message: Object.freeze({...s.message}), wait: s.wait && Object.freeze({...s.wait}), _restoredWait: !!s.wait };
      if (r.executing && (!r.delivery || typeof receiver.adapter.resume !== 'function')) throw Error('Missing process send receiver continuation');
      r.promise = new Promise((resolve, reject) => { r.resolve = resolve; r.reject = reject; });
      r.promise.catch(() => {}); // Sender may reattach after receiver completion.
      rows.set(r.id, r);
    }
    const assigned = new Set();
    for (const list of lanes.values()) for (const l of list) {
      for (const kind of ['queue', 'stack']) l[kind] = l.saved[kind].map(id => {
        const r = rows.get(id);
        if (!r || r.lane !== l || assigned.has(id) || r.executing !== (kind === 'stack')) throw Error('Invalid process send lane ownership');
        assigned.add(id); return r;
      });
      delete l.saved;
    }
    if (assigned.size !== rows.size) throw Error('Unowned process send request');
    for (const r of rows.values()) {
      const parent = r.parent && rows.get(r.parent);
      if (r.parent && (!parent || parent.id >= r.id || parent.chain !== r.chain)) throw Error('Invalid process send parent chain');
      r.parent = parent || null;
    }
    // Admission above is read-only. Commit the new lane graph in one turn.
    this.serial = saved.serial;
    this._restored = [...rows.values()].filter(r => !r.settled);
    for (const [ep, list] of lanes) {
      const root = list[0];
      Object.assign(ep, { queue: root.queue, stack: root.stack, readyEpoch: root.readyEpoch, wait: root.wait,
        threads: new Map(list.slice(1).map(l => [l.link, l])) });
      for (const r of [...root.queue, ...root.stack]) r.lane = ep;
    }
    for (const r of rows.values()) {
      if (!r.settled) this.requests.add(r);
      if (r.executing) {
        r.unwound = new Promise(resolve => { r._restoreRelease = resolve; });
      }
      if (!r.settled) {
        r.unsubscribeRetiring = r.senderLink?.onRetiring?.(() => this._settle(r, this._error('sender-gone')));
        r.unsubscribeReceiverRetiring = r.lane.link?.onRetiring?.(() => {
          r.receiverRetiring = true;
          if (!r.executing) this._settle(r, this._error('receiver-gone'));
        });
      }
    }
    this._restoreExecuting = [...rows.values()].filter(r => r.executing);
  }

  snapshotResume() {
    const executing = this._restoreExecuting || [];
    this._restoreExecuting = null;
    // Establish every unwinding promise before starting even the outermost
    // driver. Nested waits then retain the saved lane's real stack order.
    for (const r of executing) {
      const context = Object.freeze({ chain: r.chain, request: r });
      this._drive(r, () => r.receiver.adapter.resume(r.delivery, context, r.lane.link),
        r.lane.readyEpoch, r._restoreRelease);
      delete r._restoreRelease;
    }
    this.snapshotRelease();
  }

  snapshotCheckpoint() {
    const serial = this.serial, requests = new Set(this.requests), restored = this._restored,
      executing = this._restoreExecuting;
    const lanes = [...this.processes.values()].map(ep => [ep, ep.queue, ep.stack, ep.threads, ep.readyEpoch, ep.wait]);
    return () => {
      for (const r of this.requests) if (!requests.has(r)) {
        r.unsubscribeRetiring?.(); r.unsubscribeReceiverRetiring?.();
      }
      this.requests = requests; this.serial = serial;
      this._restored = restored; this._restoreExecuting = executing;
      for (const [ep, queue, stack, threads, readyEpoch, wait] of lanes)
        Object.assign(ep, {queue, stack, threads, readyEpoch, wait});
    };
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ProcessSendBroker };
else globalThis.ProcessSendBroker = ProcessSendBroker;

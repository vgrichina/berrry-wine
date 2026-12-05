'use strict';

// The file boundary of --control-stdin clients. A final ID.json is a complete,
// immutable message; a missing final name is the only retryable read outcome.
const path = require('node:path');
const {performance} = require('node:perf_hooks');
const {setTimeout: delay} = require('node:timers/promises');
const {publishJSON, createResponseReader, validResponseId} = require('./atomic-json-channel.cjs');

function publishResponse(directory, reply) {
  if (!reply || Array.isArray(reply) || !validResponseId(reply.id) || typeof reply.ok !== 'boolean') {
    throw new Error('invalid control response');
  }
  publishJSON(path.join(directory, reply.id + '.json'), reply);
}

function createResponseClient(directory, {timeoutMs, signal, scopeError = () => null, pollMs = 20} = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(pollMs) || pollMs <= 0) {
    throw new TypeError('finite positive timeoutMs and pollMs required');
  }
  const reader = createResponseReader(directory);
  let failure;
  function fail(error) { failure ||= error; throw failure; }
  function check(deadline) {
    if (failure) throw failure;
    if (signal?.aborted) fail(Object.assign(new Error('control wait cancelled; completion UNKNOWN'), {code:'CONTROL_CANCELLED', cause:signal.reason}));
    const closed = scopeError();
    if (closed) fail(closed instanceof Error ? closed : new Error(String(closed)));
    if (performance.now() >= deadline) fail(Object.assign(new Error('control ACK deadline; completion UNKNOWN'), {code:'CONTROL_ACK_TIMEOUT'}));
  }
  return {
    get closed() { return !!failure; },
    async wait(id) {
      const deadline = performance.now() + timeoutMs;
      try {
        for (;;) {
          check(deadline);
          const reply = reader.read(id);
          check(deadline);
          if (reply) {
            if (typeof reply.ok !== 'boolean') throw new Error('invalid control response');
            if (!reply.ok) throw new Error(reply.error || 'control command failed');
            return reply;
          }
          await delay(Math.min(2147483647, pollMs, Math.max(1, deadline - performance.now())), undefined, {signal});
        }
      } catch (error) {
        // Cancellation may arrive during the delay. Preserve an earlier failure.
        if (!failure && signal?.aborted) check(deadline);
        fail(error);
      }
    }
  };
}

module.exports = {publishResponse, createResponseClient};

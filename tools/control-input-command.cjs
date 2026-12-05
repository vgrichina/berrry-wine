'use strict';

const { performance } = require('perf_hooks');

// Validate the envelope, leaving the action vocabulary to run.js. Never repair
// {action:'input', spec:...}, coerce values, or invoke caller serialization hooks.
function validateInputCommand(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new TypeError('guest input requires exactly {cmd:"action:args"}');
  }
  const keys = Reflect.ownKeys(value);
  const descriptor = Object.getOwnPropertyDescriptor(value, 'cmd');
  if (keys.length !== 1 || keys[0] !== 'cmd' || !descriptor ||
      !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'string' ||
      !descriptor.value.trim() || /[\r\n\0]/.test(descriptor.value)) {
    throw new TypeError('guest input requires exactly {cmd:"action:args"}');
  }
  return Object.freeze({ cmd: descriptor.value });
}

// Compose the existing session API; no process, endpoint, framing or retry here.
function createInputCommandClient(session, { timeoutMs, signal } = {}) {
  if (!session || typeof session.send !== 'function') throw new TypeError('session.send required');
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('timeoutMs must be positive and finite');
  }
  let terminal;
  let tail = Promise.resolve();
  function fail(error) {
    if (!terminal) terminal = error;
    return terminal;
  }
  function canceled() {
    const error = new Error('control input sequence canceled; in-flight completion UNKNOWN');
    error.code = 'CONTROL_INPUT_CANCELED';
    return error;
  }
  function enqueue(prepare) {
    // Snapshot validated arguments at admission; mutation cannot change dispatch.
    let command, invalid;
    try { command = prepare(); } catch (error) { invalid = error; }
    const result = tail.then(async () => {
      if (terminal) throw terminal;
      if (signal?.aborted) throw fail(canceled());
      if (invalid) throw fail(invalid);
      const started = performance.now();
      let timer, abort;
      const expired = () => {
        const error = new Error('control input ACK deadline exceeded; completion UNKNOWN');
        error.code = 'CONTROL_INPUT_TIMEOUT';
        return error;
      };
      try {
        return await new Promise((resolve, reject) => {
          const rejectTerminal = error => reject(fail(error));
          abort = () => rejectTerminal(canceled());
          signal?.addEventListener('abort', abort, { once: true });
          function arm() {
            const remaining = timeoutMs - (performance.now() - started);
            if (remaining <= 0) { rejectTerminal(expired()); return; }
            timer = setTimeout(arm, Math.min(2147483647, remaining));
          }
          arm();
          if (signal?.aborted) { abort(); return; }
          if (terminal) return;
          // A late settlement is observed but cannot reopen or replay the sequence.
          Promise.resolve(session.send(command)).then(value => {
            if (terminal) { reject(terminal); return; }
            if (signal?.aborted) { abort(); return; }
            if (performance.now() - started >= timeoutMs) { rejectTerminal(expired()); return; }
            resolve(value);
          }, rejectTerminal);
        });
      } catch (error) {
        throw fail(error);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      }
    });
    tail = result.catch(() => {});
    return result;
  }
  return {
    input: value => enqueue(() => validateInputCommand(value)),
    step: n => enqueue(() => {
      if (!Number.isSafeInteger(n) || n < 1) throw new TypeError('step needs a positive safe integer');
      return { action: 'step', n };
    }),
    capture: file => enqueue(() => {
      if (typeof file !== 'string' || !file.trim() || /[\r\n\0]/.test(file)) {
        throw new TypeError('capture needs a nonempty file path');
      }
      return { cmd: `png:${file}` };
    }),
  };
}

module.exports = { validateInputCommand, createInputCommandClient };

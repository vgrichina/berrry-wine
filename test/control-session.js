'use strict';

const { spawn } = require('child_process');
const { performance } = require('perf_hooks');
const { StringDecoder } = require('string_decoder');

// Shared client for test/run.js --control-stdin. Callers retain ownership of
// the input schedule and assertions; this module owns the byte-stream framing,
// request ids, reply routing, output capture, and pending-request teardown.
function startControlSession(args, options = {}) {
  const {
    command = process.execPath,
    cwd = process.cwd(),
    idPrefix = 'ctl-',
    spawnOptions = {},
    ackTimeoutMs,
    responseDirectory,
    // Independent opt-ins: output() retains a UTF8 diagnostic suffix; framing
    // refuses any stdout line over maxLineBytes (excluding LF, including CR).
    // Replies are never parsed from the suffix. Omitted limits stay unbounded.
    outputTailBytes,
    maxLineBytes,
  } = options;
  // Opt in before spawn. Omission preserves the unbounded client contract.
  if (ackTimeoutMs !== undefined &&
      (typeof ackTimeoutMs !== 'number' || !Number.isFinite(ackTimeoutMs) || ackTimeoutMs <= 0)) {
    throw new TypeError('ackTimeoutMs must be a positive finite number of milliseconds');
  }
  for (const [name, value] of Object.entries({ outputTailBytes, maxLineBytes })) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0)) {
      throw new TypeError(`${name} must be a positive safe integer byte count`);
    }
  }
  const child = spawn(command, args, {
    cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
    ...spawnOptions,
  });

  let output = '';
  let lineBuffer = '';
  let lineBytes = 0;
  const stdoutDecoder = new StringDecoder('utf8');
  const stderrDecoder = new StringDecoder('utf8');
  const bounded = outputTailBytes !== undefined || maxLineBytes !== undefined;
  let stopRequested = false;
  let nextId = 1;
  const pending = new Map();
  let closed = false;
  let terminalError = null;
  // close follows exit AND stdio draining, so a final reply isn't discarded
  // merely because the process exited before its stdout data was delivered.
  const exited = new Promise(resolve => child.on('close', resolve));
  function rejectPending(error) {
    for (const waiter of pending.values()) waiter.reject(error);
    pending.clear();
  }
  // Timers cannot preempt synchronous JS. Enforce the oldest absolute deadline
  // whenever control returns to a settlement/admission boundary, even if its
  // timer callback has not run. Serialization never restarts an older allowance.
  function enforceElapsedDeadline(secondaryError) {
    if (!terminalError && ackTimeoutMs !== undefined) {
      let earliest;
      for (const [id, waiter] of pending) {
        if (!earliest || waiter.startedAt < earliest.waiter.startedAt) earliest = { id, waiter };
      }
      if (earliest && performance.now() - earliest.waiter.startedAt >= ackTimeoutMs) {
        const sentPayload = JSON.parse(earliest.waiter.line);
        const commandName = JSON.stringify(sentPayload.action || sentPayload.cmd || 'unknown');
        terminalError = new Error(
          `Control request ${earliest.id} (${commandName}) exceeded ` +
          `${ackTimeoutMs} ms total ACK deadline; completion UNKNOWN`);
        terminalError.code = 'CONTROL_ACK_TIMEOUT';
        rejectPending(terminalError);
      }
    }
    if (terminalError && terminalError.code === 'CONTROL_ACK_TIMEOUT' &&
        secondaryError && !terminalError.cause) terminalError.cause = secondaryError;
    return terminalError;
  }

  // The tail is diagnostic retention only. Reply routing always sees the full
  // decoded line, independently of whether that text remains in output().
  function capture(text) {
    output += text;
    if (outputTailBytes !== undefined && Buffer.byteLength(output) > outputTailBytes) {
      const bytes = Buffer.from(output);
      let start = bytes.length - outputTailBytes;
      while (start < bytes.length && (bytes[start] & 0xc0) === 0x80) start++;
      output = bytes.subarray(start).toString('utf8');
    }
  }
  function failOutput(error) {
    terminalError = enforceElapsedDeadline(error) || error;
    lineBuffer = '';
    lineBytes = 0;
    rejectPending(terminalError);
    if (!stopRequested) {
      stopRequested = true;
      child.kill('SIGTERM');
    }
  }
  function stdoutText(text) {
    capture(text);
    if (terminalError) return;
    let start = 0;
    while (start < text.length) {
      const end = text.indexOf('\n', start);
      const part = text.slice(start, end === -1 ? text.length : end);
      lineBytes += Buffer.byteLength(part);
      if (maxLineBytes !== undefined && lineBytes > maxLineBytes) {
        const error = new Error(`Control stdout line exceeded ${maxLineBytes} bytes; completion UNKNOWN`);
        error.code = 'CONTROL_LINE_TOO_LONG';
        failOutput(error);
        return;
      }
      lineBuffer += part;
      if (end === -1) return;
      const line = lineBuffer.replace(/\r$/, '');
      lineBuffer = '';
      lineBytes = 0;
      start = end + 1;
      const match = line.match(/^\[ctl\] (.*)$/);
      if (!match) continue;
      let reply;
      try { reply = JSON.parse(match[1]); } catch (_) { continue; }
      if (!reply || typeof reply !== 'object' || Array.isArray(reply)) continue;
      if (enforceElapsedDeadline()) continue;
      const waiter = pending.get(reply.id);
      if (!waiter) continue;
      // Only a framed, matching reply reaches the file channel. Publication
      // failure is terminal: a command may already have executed, so never replay.
      if (responseDirectory !== undefined) {
        try {
          require('../tools/control-file-channel.cjs').publishResponse(responseDirectory, reply);
        } catch (error) {
          terminalError = enforceElapsedDeadline(error) || error;
          rejectPending(terminalError);
          continue;
        }
        if (enforceElapsedDeadline()) continue;
      }
      pending.delete(reply.id);
      if (reply.ok) waiter.resolve(reply.value);
      else waiter.reject(new Error(reply.error || 'control command failed'));
    }
  }
  const decode = (decoder, data) => typeof data === 'string' ? data : decoder.write(data);
  child.stdout.on('data', data => stdoutText(decode(stdoutDecoder, data)));
  child.stderr.on('data', data => capture(decode(stderrDecoder, data)));
  child.stdout.on('end', () => stdoutText(stdoutDecoder.end()));
  child.stderr.on('end', () => capture(stderrDecoder.end()));
  // Bounded sessions own pipe faults as terminal scope failures too. Continue
  // draining, but admit no commands or replies after requesting termination.
  if (bounded) {
    child.stdout.on('error', failOutput);
    child.stderr.on('error', failOutput);
  }
  child.on('error', error => {
    terminalError = enforceElapsedDeadline(error) || error;
    rejectPending(terminalError);
  });
  child.stdin.on('error', error => {
    terminalError = enforceElapsedDeadline(error) || error;
    rejectPending(terminalError);
  });
  child.on('close', (code, signal) => {
    closed = true;
    lineBuffer = '';
    lineBytes = 0;
    const how = `exit ${code}${signal ? `, signal ${signal}` : ''}`;
    const closeError = new Error(`run.js exited before replying (${how})`);
    enforceElapsedDeadline(closeError);
    // A spawn or stdin failure already rejected what was pending with its own
    // cause. Otherwise name each unanswered request: which command the process
    // died under is the first thing a failing route needs to know.
    if (!terminalError) {
      for (const [id, waiter] of pending) {
        waiter.reject(new Error(`run.js exited before replying to ${id} (${how})`));
      }
      pending.clear();
      terminalError = closeError;
    }
    rejectPending(terminalError);
  });

  function send(commandValue) {
    const id = `${idPrefix}${nextId++}`;
    return new Promise((resolve, reject) => {
      if (enforceElapsedDeadline() || closed || child.exitCode !== null || child.signalCode !== null) {
        reject(terminalError || new Error('run.js exited; control session is closed'));
        return;
      }
      // Serialize before adding a waiter: cyclic inputs must not leak one.
      let line;
      try {
        const payload = typeof commandValue === 'string'
          ? { id, cmd: commandValue }
          : { ...commandValue, id };
        line = `${JSON.stringify(payload)}\n`;
      } catch (error) {
        reject(enforceElapsedDeadline(error) || error);
        return;
      }
      if (enforceElapsedDeadline()) { reject(terminalError); return; }
      const startedAt = performance.now();
      let timer;
      const settle = callback => value => {
        clearTimeout(timer);
        callback(value);
      };
      const waiter = { resolve: settle(resolve), reject: settle(reject), startedAt, line };
      pending.set(id, waiter);
      function armDeadline() {
        if (enforceElapsedDeadline()) return;
        // Node clamps overflowing timeouts to 1 ms. Chunk only that timer
        // limit; elapsed time always counts from send, never from progress.
        timer = setTimeout(armDeadline,
          Math.min(2147483647, ackTimeoutMs - (performance.now() - startedAt)));
      }
      if (ackTimeoutMs !== undefined) armDeadline();
      if (!pending.has(id)) return;
      try {
        child.stdin.write(line, error => {
          if (!error) return;
          if (enforceElapsedDeadline(error)) return;
          pending.delete(id);
          waiter.reject(error);
        });
      } catch (error) {
        if (enforceElapsedDeadline(error)) return;
        pending.delete(id);
        waiter.reject(error);
      }
    });
  }

  const step = n => send({ action: 'step', n });
  async function quit(optionsValue = {}) {
    const { ignoreReplyError = false } = optionsValue;
    let replyError = null;
    if (!closed && !terminalError && child.exitCode === null && child.signalCode === null) {
      try { await send({ action: 'quit' }); } catch (error) { replyError = error; }
      if (!terminalError) child.stdin.end();
    }
    const code = await exited;
    if (replyError && !ignoreReplyError) throw replyError;
    return code;
  }

  return {
    child,
    exited,
    send,
    step,
    quit,
    output: () => output,
  };
}

module.exports = { startControlSession };

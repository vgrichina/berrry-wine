'use strict';

const fs = require('node:fs');

function identity(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  if (['Z', 'X', 'x'].includes(fields[0])) throw Error('private display: Xvfb process not live');
  return {pid, startToken: fields[19], parent: +fields[1], pgid: +fields[2],
    sid: +fields[3], uid: fs.statSync(`/proc/${pid}`).uid};
}

// Observe one already-owned Xvfb and its original displayfd. This function
// never spawns, signals or joins a child; the caller retains that custody.
function waitForDisplay({child, deadline, observationMs = 3000, signal,
  record = () => {}, readIdentity = identity}) {
  if (!Number.isFinite(deadline) || !Number.isSafeInteger(observationMs) || observationMs <= 0)
    throw new TypeError('finite absolute display deadline and positive observation interval required');
  const stream = child.stdio[3];
  if (!stream || !Number.isInteger(child.pid)) throw Error('owned Xvfb/displayfd required');
  const owner = readIdentity(child.pid);
  if (!owner || owner.pid !== child.pid || !/^\d+$/.test(owner.startToken))
    throw Error('Xvfb identity unavailable');
  const ownerKey = JSON.stringify(owner);
  return new Promise((resolve, reject) => {
    let timer, done = false, raw = Buffer.alloc(0), observations = 0;
    const note = (kind, extra = {}) => record({at: Date.now(), kind, identity: owner, ...extra});
    const finish = (error, display) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.removeListener('exit', onExit);
      child.removeListener('close', onClose);
      child.removeListener('error', onError);
      stream.removeListener('data', onData);
      stream.removeListener('end', onEnd);
      stream.removeListener('close', onStreamClose);
      stream.removeListener('error', onStreamError);
      signal?.removeEventListener('abort', onAbort);
      try { note(error ? 'failed' : 'ready', {error: error?.message ?? null,
        display: display ?? null, rawBase64: raw.toString('base64'), observations}); }
      catch (e) { error = e; }
      if (error) reject(error); else resolve({display, identity: owner, observations});
    };
    const fail = reason => finish(Error(`private display: ${reason}`));
    const check = () => {
      if (signal?.aborted) throw Error('private display: cancelled');
      if (Date.now() >= deadline) throw Error('private display: operation deadline');
      if (child.exitCode !== null || child.signalCode !== null) throw Error('private display: child exited');
      if (stream.readableEnded || stream.destroyed) throw Error('private display: displayfd EOF/closed');
      if (JSON.stringify(readIdentity(child.pid)) !== ownerKey) throw Error('private display: identity changed');
    };
    function terminal(kind, reason, extra) {
      try { note(kind, extra); fail(reason); } catch (error) { finish(error); }
    }
    function onExit(code, signal) { terminal('exit', 'child exit', {code, signal}); }
    function onClose(code, signal) { terminal('close', 'child close', {code, signal}); }
    function onError(error) { terminal('child-error', 'child error', {error: String(error)}); }
    function onEnd() { terminal('displayfd-EOF', 'displayfd EOF'); }
    function onStreamClose() { terminal('displayfd-close', 'displayfd closed'); }
    function onStreamError(error) { terminal('displayfd-error', 'displayfd error', {error: String(error)}); }
    function onAbort() { fail('cancelled'); }
    function onData(value) {
      try {
        check();
        const chunk = Buffer.from(value);
        // Keep the entire valid/invalid protocol payload up to a fixed bound.
        // For an oversized chunk retain its bounded prefix and exact byte count.
        note('displayfd-data', {bytes: chunk.length, rawBase64: chunk.subarray(0, 32).toString('base64')});
        if (raw.length + chunk.length > 32) { raw = Buffer.concat([raw, chunk.subarray(0, 32 - raw.length)]); return fail('oversized display data'); }
        raw = Buffer.concat([raw, chunk]);
        const text = raw.toString('ascii');
        if ([...raw].some(b => b !== 10 && (b < 48 || b > 57))) return fail('malformed display data');
        if (text.includes('\n')) {
          if (!/^(0|[1-9][0-9]{0,4})\n$/.test(text) || +text.trim() > 65535) return fail('malformed display data');
          check();
          finish(null, ':' + text.trim());
        } else if (text.length > 5 || (text.length > 1 && text[0] === '0')) fail('malformed display data');
      } catch (error) { finish(error); }
    }
    function observe() {
      try {
        check();
        note('pending', {observation: ++observations, deadline, bufferedBytes: raw.length});
        timer = setTimeout(observe, Math.min(observationMs, Math.max(1, deadline - Date.now())));
      } catch (error) { finish(error); }
    }
    child.on('exit', onExit);
    child.on('close', onClose);
    child.on('error', onError);
    stream.on('data', onData);
    stream.on('end', onEnd);
    stream.on('close', onStreamClose);
    stream.on('error', onStreamError);
    signal?.addEventListener('abort', onAbort, {once: true});
    try { note('begin', {deadline, observationMs, fd: 3}); observe(); }
    catch (error) { finish(error); }
  });
}

module.exports = {waitForDisplay, identity};

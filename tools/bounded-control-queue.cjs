'use strict';

// Run INSIDE native-supervise, after acquiring the stage's locks. This process
// owns command admission; native-supervise owns descendant discovery/cleanup.
const fs = require('node:fs');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {runControlled} = require('./bounded-control-driver.cjs');
const {publishJSON, createReader} = require('./atomic-json-channel.cjs');
const {createResponseClient} = require('./control-file-channel.cjs');
const proc = require('./native-proc.cjs');
const {performance} = require('node:perf_hooks');

const historyName = 'completed-exchanges.jsonl';
function syncDirectory(directory) {
  const fd = fs.openSync(directory, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function read(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function runQueuedControlled({queueDirectory, maxCommands = 200,
  pollMs = 20, completedExchangeArchive = false, signal: parentSignal, ...options}) {
  if (!Number.isSafeInteger(maxCommands) || maxCommands < 1 ||
      !Number.isSafeInteger(pollMs) || pollMs < 1 || pollMs > 1000)
    throw Error('bounded queue limits required');
  if (typeof completedExchangeArchive !== 'boolean') throw Error('boolean completedExchangeArchive required');
  fs.mkdirSync(queueDirectory, {recursive: false});
  const terminal = path.join(queueDirectory, 'closed.json');
  const cancellation = new AbortController();
  const parent = process.ppid;
  const cancel = () => cancellation.abort(Error('queue parent cancellation; completion UNKNOWN'));
  parentSignal?.addEventListener('abort', cancel, {once: true});
  if (parentSignal?.aborted) cancel();
  // Parent liveness only cancels this scope. It grants no signalling authority.
  const checkCancellation = () => {
    if (process.ppid !== parent || parent <= 1 || fs.existsSync(path.join(queueDirectory, 'cancel.json'))) cancel();
  };
  const parentWatch = setInterval(checkCancellation, pollMs);
  let publicationError;
  const close = error => {
    if (fs.existsSync(terminal)) return;
    try { publishJSON(terminal, {at: new Date().toISOString(), error: error?.message ?? null}); }
    catch (e) { publicationError = e; }
  };
  let report;
  try {
    report = await runControlled({...options, signal: cancellation.signal}, async ({send, signal}) => {
      // fail() aborts synchronously, before sending TERM or joining pipes.
      const failed = () => close(signal.reason);
      signal.addEventListener('abort', failed, {once: true});
      const requests = createReader(queueDirectory);
      try {
        if (completedExchangeArchive) {
          const fd = fs.openSync(path.join(queueDirectory, historyName), 'wx', 0o600);
          try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
          syncDirectory(queueDirectory);
          syncDirectory(path.dirname(path.resolve(queueDirectory)));
        }
        publishJSON(path.join(queueDirectory, 'ready.json'), {
          pid: process.pid, startToken: proc.token(process.pid),
          ...(completedExchangeArchive ? {completedExchangeArchive: true} : {})
        });
        for (let id = 0; id < maxCommands; id++) {
          let request;
          while (!(request = requests.read(id))) {
            checkCancellation();
            signal.throwIfAborted();
            await delay(pollMs, undefined, {signal});
          }
          checkCancellation(); signal.throwIfAborted();
          if (request.finish === true) {
            // Close admission before the driver's normal quit. Finish has no
            // success reply: only the joined report can prove normal completion.
            close(null);
            if (publicationError) throw publicationError;
            return;
          }
          const value = await send(request.command);
          signal.throwIfAborted();
          publishJSON(path.join(queueDirectory, String(id) + '.json'), {id: String(id), ok: true, value});
        }
        throw Error('queue command limit; completion UNKNOWN');
      } catch (error) { close(error); throw error; }
      finally { signal.removeEventListener('abort', failed); }
    });
    close(report.pass ? null : Error(report.error));
    if (publicationError) throw publicationError;
    publishJSON(path.join(queueDirectory, 'report.json'), report);
    return report;
  } catch (error) { close(error); throw error; }
  finally {
    clearInterval(parentWatch);
    parentSignal?.removeEventListener('abort', cancel);
  }
}

function createQueueClient(directory, {timeoutMs = 30000, pollMs = 20, signal} = {}) {
  let failure, pending = false, next = 0, archive = false, claimed = false;
  const cancel = error => {
    failure ||= error;
    try {
      if (!fs.existsSync(path.join(directory, 'closed.json')))
        publishJSON(path.join(directory, 'cancel.json'), {error: failure.message});
    } catch (e) { if (e.code !== 'EEXIST') failure.publicationError = e; }
    signal?.removeEventListener('abort', aborted);
  };
  const aborted = () => cancel(Error('queue client cancelled; completion UNKNOWN'));
  signal?.addEventListener('abort', aborted, {once: true});
  if (signal?.aborted) aborted();
  const scopeError = () => {
    if (failure) return failure;
    try {
      const terminal = read(path.join(directory, 'closed.json'));
      if (terminal) throw Error('queue closed: ' + (terminal.error || 'completion pending; inspect joined report'));
      if (fs.existsSync(path.join(directory, 'cancel.json'))) throw Error('queue cancelled; completion UNKNOWN');
      const owner = read(path.join(directory, 'ready.json'));
      if (!owner || proc.token(owner.pid) !== owner.startToken || !proc.alive(owner.pid))
        throw Error('queue owner absent; completion UNKNOWN');
      archive = owner.completedExchangeArchive === true;
      if (signal?.aborted) throw Error('queue client cancelled; completion UNKNOWN');
    } catch (error) { failure = error; }
    return failure;
  };
  const replies = createResponseClient(directory, {timeoutMs, pollMs, signal, scopeError});
  async function submit(command, finish) {
    try {
      const error = scopeError(); if (error) throw error;
      if (pending) throw Error('queue command already pending');
      pending = true;
      if (archive && !claimed) {
        // Retiring IPC names must never permit a second client to reuse IDs.
        // This permanent claim is retained on every outcome, including failure.
        publishJSON(path.join(directory, 'archive-client.json'), {pid: process.pid});
        claimed = true;
        if (fs.statSync(path.join(directory, historyName)).size !== 0)
          throw Error('queue archive is not fresh; completion UNKNOWN');
      }
      const id = next++;
      publishJSON(path.join(directory, 'command-' + id + '.json'), {id, ...(finish ? {finish: true} : {command})});
      if (finish) {
        failure = Error('queue finish submitted; inspect joined report');
        signal?.removeEventListener('abort', aborted); return;
      }
      const deadline = performance.now() + timeoutMs;
      const reply = await replies.wait(String(id));
      if (archive) {
        const check = () => {
          const error = scopeError(); if (error) throw error;
          if (performance.now() >= deadline) throw Object.assign(
            Error('control ACK deadline; completion UNKNOWN'), {code: 'CONTROL_ACK_TIMEOUT'});
        };
        check();
        const commandFile = path.join(directory, 'command-' + id + '.json');
        const responseFile = path.join(directory, id + '.json');
        // Preserve the exact published JSON bytes, not a reserialization of the
        // caller's object (which may have getters or have since been mutated).
        const requestJSON = fs.readFileSync(commandFile, 'utf8');
        const responseJSON = fs.readFileSync(responseFile, 'utf8');
        const request = JSON.parse(requestJSON), response = JSON.parse(responseJSON);
        if (request.id !== id || request.finish === true || response.id !== String(id) ||
            response.ok !== true || responseJSON !== JSON.stringify(reply) + '\n')
          throw Error('queue archive exchange mismatch; completion UNKNOWN');
        const record = Buffer.from(JSON.stringify({version: 1, id, requestJSON, responseJSON}) + '\n');
        // No create, truncate, repair or retry: partial writes remain evidence.
        const fd = fs.openSync(path.join(directory, historyName), fs.constants.O_WRONLY | fs.constants.O_APPEND);
        try {
          for (let offset = 0; offset < record.length;) {
            const written = fs.writeSync(fd, record, offset, record.length - offset);
            if (written <= 0) throw Error('queue archive write made no progress');
            offset += written;
          }
          fs.fsyncSync(fd);
        } finally { fs.closeSync(fd); }
        syncDirectory(directory);
        check();
        // Only this helper's completed pair, and only after durable history.
        fs.unlinkSync(commandFile);
        fs.unlinkSync(responseFile);
        syncDirectory(directory);
        check();
      }
      return reply.value;
    } catch (error) { cancel(error); throw failure; }
    finally { pending = false; }
  }
  return {send: async command => {
    // Only the driver may issue controller Quit, after admission is closed by
    // finish(). This is a local usage error: consume no ID, publish no request,
    // and leave the client usable. It is not a successful controller reply.
    if (command?.action === 'quit') throw Object.assign(
      Error('controller Quit requires client.finish(); retire the guest first'),
      {code: 'CONTROL_QUIT_REQUIRES_FINISH'});
    return submit(command, false);
  }, finish: () => submit(null, true)};
}

module.exports = {runQueuedControlled, createQueueClient};
if (require.main === module) {
  const options = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  runQueuedControlled(options).then(report => { process.exitCode = report.pass ? 0 : 1; })
    .catch(error => { console.error(error); process.exitCode = 1; });
}

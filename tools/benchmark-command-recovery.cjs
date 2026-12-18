'use strict';

// Command custody for finite, owned benchmark jobs. No measurement decisions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const equal = (a, b) => a.bytes === b.bytes && a.sha256 === b.sha256;
const pin = b => ({ bytes: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') });
function sync(file) { const fd = fs.openSync(file, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }
function save(file, value) {
  const tmp = file + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  sync(tmp); fs.renameSync(tmp, file); sync(path.dirname(file));
}
function read(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function safe(name) {
  if (typeof name !== 'string' || !name || name.length > 1024 || name.includes('\\') ||
      path.isAbsolute(name) || name.split('/').some(s => !s || s === '.' || s === '..')) throw Error('unsafe evidence path');
  return name;
}
async function hash(file) {
  const h = crypto.createHash('sha256'); let bytes = 0;
  for await (const b of fs.createReadStream(file, { highWaterMark: 65536 })) { bytes += b.length; h.update(b); }
  return { bytes, sha256: h.digest('hex') };
}
function validPin(p) {
  if (!p || !Number.isSafeInteger(p.bytes) || p.bytes < 0 || !/^[a-f0-9]{64}$/.test(p.sha256)) throw Error('invalid evidence pin');
  return p;
}
function terminal(s) {
  if (s.known !== true || s.status !== 'exited' || !Number.isInteger(s.exitCode) || !s.finishedAt ||
      s.stdoutTruncated || s.stderrTruncated) throw Error('terminal disposition UNKNOWN');
  return s;
}
class Command {
  constructor(file, transport) { this.file = file; this.transport = transport; }
  async start(command, seconds) {
    if (fs.existsSync(this.file)) throw Error('spent command; never submit twice');
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 600) throw Error('finite command timeout');
    save(this.file, { state: 'intent', command, seconds, requestedAt: new Date().toISOString() });
    // Persist the actual response BEFORE the first status request. A lost POST
    // answer is reconciled by documented history; it is never submitted again.
    const r = await this.transport.start(command, seconds);
    if (!r.success || !Number.isSafeInteger(r.processId) || r.command !== command || !r.startedAt) throw Error('command start UNKNOWN');
    save(this.file, { ...read(this.file), state: 'started', started: r });
    return r;
  }
  async identity() {
    let j = read(this.file);
    if (j.state === 'unknown') throw Error('closed UNKNOWN command scope; no endpoint retry');
    if (!j.started) {
      const matches = (await this.transport.history()).filter(r => r.command === j.command &&
        Date.parse(r.startedAt) >= Date.parse(j.requestedAt) - 1000);
      if (matches.length !== 1) throw Error('ambiguous command intent; no retry');
      const r = matches[0];
      if (!Number.isSafeInteger(r.processId) || !r.commandId) throw Error('history identity UNKNOWN');
      const status = await this.transport.status(r.processId);
      if (status.command !== j.command || status.processId !== r.processId || status.known !== true) throw Error('reconciled identity UNKNOWN');
      j = { ...j, state: 'started', started: status, history: r }; save(this.file, j);
    }
    if (!j.history) {
      if (j.started.commandId) {
        j.history = { commandId: j.started.commandId, processId: j.started.processId,
          command: j.command, startedAt: j.started.startedAt, source: 'actual start answer' };
        save(this.file, j); return j;
      }
      const rows = (await this.transport.history()).filter(r => r.processId === j.started.processId && r.command === j.command);
      if (rows.length !== 1 || !rows[0].commandId) throw Error('command history identity UNKNOWN');
      j.history = rows[0]; save(this.file, j);
    }
    return j;
  }
  async wait(deadline, interval = 500) {
    if (read(this.file).state === 'terminal') return terminal(read(this.file).disposition);
    try {
    const j = await this.identity();
    for (;;) {
      if (Date.now() >= deadline) throw Error('finite disposition deadline; command not retried');
      const s = await this.transport.status(j.started.processId);
      if (s.known !== true || s.processId !== j.started.processId || s.command !== j.command || s.startedAt !== j.started.startedAt) throw Error('command identity UNKNOWN');
      if (s.status === 'exited') {
        terminal(s); save(this.file, { ...j, state: 'terminal', disposition: s }); return s;
      }
      if (s.status !== 'running') throw Error('command disposition UNKNOWN');
      await delay(interval);
    }
    } catch (e) {
      save(this.file, { ...read(this.file), state: 'unknown', error: e.stack });
      throw e;
    }
  }
}
async function waitPublication(inspect, deadline, interval = 500) {
  for (;;) {
    if (Date.now() >= deadline) throw Error('terminal publication deadline');
    // inspect uses file metadata. Absent is pending; failed requests are fatal.
    const publication = await inspect();
    if (publication) { validPin(publication); return publication; }
    await delay(interval);
  }
}
// lstat, never open a FIFO/socket/device or follow a symlink. This inventory is
// published only after the actual producer child's close and both output EOFs.
async function inventory(root) {
  const rows = [];
  async function walk(dir) {
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name), st = fs.lstatSync(file), relative = path.relative(root, file);
      if (st.isDirectory()) { rows.push({ path: safe(relative), kind: 'directory', mode: st.mode }); await walk(file); }
      else if (st.isFile()) {
        const p = await hash(file), after = fs.lstatSync(file);
        if (st.size !== after.size || st.mtimeMs !== after.mtimeMs || p.bytes !== st.size) throw Error('evidence changed during inventory');
        rows.push({ path: safe(relative), kind: 'file', ...p });
      } else {
        rows.push({ path: safe(relative), kind: st.isFIFO() ? 'fifo' : st.isSocket() ? 'socket' : st.isSymbolicLink() ? 'symlink' : 'device', mode: st.mode, bytes: st.size,
          ...(st.isSymbolicLink() ? { target: fs.readlinkSync(file) } : {}) });
      }
      if (rows.length > 4096) throw Error('inventory count bound');
    }
  }
  await walk(root); return rows;
}
function checkInventory(rows) {
  if (!Array.isArray(rows) || rows.length > 4096) throw Error('inventory bounds');
  const seen = new Set();
  for (const r of rows) {
    safe(r.path); if (seen.has(r.path)) throw Error('duplicate inventory path'); seen.add(r.path);
    if (r.kind === 'file') validPin(r);
    else if (!['directory', 'fifo', 'socket', 'symlink', 'device'].includes(r.kind) || !Number.isInteger(r.mode)) throw Error('nonregular metadata');
  }
  return rows;
}
async function verifyRecovery(rows, resolve, { dispose } = {}) {
  checkInventory(rows); const verified = [], metadata = [];
  for (const row of rows) {
    if (row.kind !== 'file') { metadata.push(row); continue; }
    const source = await resolve(row), actual = await hash(source);
    if (!equal(actual, row) || !fs.lstatSync(source).isFile()) throw Error('recovery identity ' + row.path);
    verified.push({ ...row, recovered: actual });
    if (dispose) await dispose(source);
  }
  return { pass: true, files: verified, metadata, metadataPin: pin(Buffer.from(JSON.stringify(metadata))) };
}
async function recover({ journal, commands, inspect, copy, verify, archive, deadline, interval }) {
  const previous = fs.existsSync(journal) ? read(journal) : {};
  if (previous.cleaned) return previous;
  try {
    const dispositions = [];
    for (const command of commands) dispositions.push(await command.wait(deadline, interval));
    save(journal, { cleaned: false, state: 'terminal', dispositions });
    const publication = await waitPublication(inspect, deadline, interval);
    save(journal, { cleaned: false, state: 'published', dispositions, publication });
    const copied = await copy(publication), verified = await verify(copied);
    if (verified.pass !== true) throw Error('recovery verification failed');
    save(journal, { cleaned: false, state: 'verified', dispositions, publication, verified });
    const receipt = await archive();
    if (receipt.verifiedState !== 'archived') throw Error('archive unverified');
    const result = { cleaned: true, pass: true, state: 'archived', dispositions, publication, verified, receipt };
    save(journal, result); return result;
  } catch (e) {
    save(journal, { ...readIfExists(journal), cleaned: false, pass: false, error: e.stack, custodianRequired: true });
    throw e;
  }
}
function readIfExists(file) { return fs.existsSync(file) ? read(file) : {}; }
// Failure must not end the independent custodian early. It remains alive until
// verified cleanup or its absolute TTL, and still reports the earlier failure.
async function custodian({ file, deadline, trigger, attempt, cleaned, interval = 500 }) {
  let attempted = false, failure = null;
  while (Date.now() < deadline) {
    if (await cleaned()) {
      save(file, { pass: !failure, cleaned: true, failure, reason: 'verified archive' });
      return failure ? 1 : 0;
    }
    if (!attempted && await trigger()) {
      attempted = true;
      try { await attempt(); } catch (e) {
        failure = e.stack;
        save(file, { pass: false, cleaned: false, failure, aliveUntil: new Date(deadline).toISOString(), serverTTLFinalAuthority: true });
      }
    }
    await delay(interval);
  }
  save(file, { pass: false, cleaned: false, failure, reason: 'finite TTL; no cleanup inference', serverTTLFinalAuthority: true });
  return 1;
}
module.exports = { Command, waitPublication, inventory, checkInventory, verifyRecovery, recover, custodian, hash, pin, equal, save, read, safe };

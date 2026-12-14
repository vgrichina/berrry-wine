'use strict';
// Explicit caller-owned evidence only. No fs/loader/Worker interception, stale
// recovery, process graph, or exit hook. Reserve before caller side effects.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const wt = require('node:worker_threads');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const slot = Symbol.for('wine.worker-consumption-recorder.incarnation.v1');
if (!Object.hasOwn(globalThis, slot)) Object.defineProperty(globalThis, slot, {value: crypto.randomUUID()});
const incarnation = globalThis[slot];
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
if (!uuid(incarnation)) throw Error('invalid isolate incarnation');
function processIdentity() {
  const stat = fs.readFileSync('/proc/self/stat', 'utf8');
  const start = stat.slice(stat.lastIndexOf(') ') + 2).split(' ')[19];
  if (!/^\d+$/.test(start)) throw Error('missing actual process start');
  return {pid: process.pid, start};
}
function directoryCheck(directory) {
  if (!path.isAbsolute(directory) || fs.realpathSync(directory) !== directory)
    throw Error('canonical existing recorder directory required');
}
function scopeCheck(scope) {
  if (typeof scope !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(scope))
    throw Error('explicit bounded recorder scope required');
}
function durableExclusive(file, bytes) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
}
function createScope({directory, scope}) {
  directoryCheck(directory); scopeCheck(scope);
  if (!wt.isMainThread) throw Error('only parent creates recorder scope');
  const descriptor = {version: 1, scope, ...processIdentity(), processToken: crypto.randomUUID()};
  durableExclusive(path.join(directory, 'scope.json'), JSON.stringify(descriptor) + '\n');
  return descriptor.processToken;
}
function reserveRecorder({directory, scope, processToken}) {
  directoryCheck(directory); scopeCheck(scope);
  const scopePath = path.join(directory, 'scope.json');
  if (fs.lstatSync(scopePath).isSymbolicLink() || fs.statSync(scopePath).size > 1024) throw Error('invalid recorder scope descriptor');
  const descriptor = JSON.parse(fs.readFileSync(scopePath, 'utf8'));
  const actual = processIdentity();
  if (Object.keys(descriptor).sort().join(',') !== 'pid,processToken,scope,start,version' ||
      descriptor.version !== 1 || descriptor.scope !== scope || descriptor.processToken !== processToken ||
      !uuid(processToken) || descriptor.pid !== actual.pid || descriptor.start !== actual.start)
    throw Error('recorder scope/process incarnation mismatch');
  const identity = {...descriptor, threadId: wt.threadId, incarnation};
  const stem = `${actual.pid}-${actual.start}-${processToken}-${wt.threadId}-${incarnation}`;
  const claimPath = path.join(directory, stem + '.claim.json');
  const ledgerPath = path.join(directory, stem + '.ledger.json');
  durableExclusive(claimPath, JSON.stringify(identity) + '\n');
  // A partial reservation stays spent. Never unlink/recover either path.
  const fd = fs.openSync(ledgerPath, 'wx', 0o600);
  const rows = [], seen = new Set();
  let first = null, finished = false;
  const fail = error => {
    first ??= {message: String(error.message || error).slice(0, 2048), code: String(error.code || '').slice(0, 64)};
  };
  function record(row) {
    try {
      if (finished) throw Error('recorder already terminal');
      if (!row || Object.keys(row).sort().join(',') !== 'bytes,path,role,sha256' ||
          typeof row.path !== 'string' || !row.path.length || row.path.length > 4096 || /[\0\r\n]/.test(row.path) ||
          !/^[a-f0-9]{64}$/.test(row.sha256) || !Number.isSafeInteger(row.bytes) || row.bytes < 0 ||
          typeof row.role !== 'string' || !/^[a-zA-Z0-9_.:-]{1,128}$/.test(row.role))
        throw Error('invalid bounded consumption evidence');
      const key = row.role + '\0' + row.path;
      if (seen.has(key)) throw Error('duplicate consumption evidence');
      if (rows.length >= 4096) throw Error('consumption evidence limit');
      rows.push({...row}); seen.add(key);
    } catch (error) { fail(error); throw error; }
  }
  function finish(code, phase = 'exit') {
    if (finished) throw Error('recorder already terminal');
    if (!Number.isInteger(code) || code < 0 || code > 255 || !['exit', 'consumption-complete'].includes(phase)) {
      const error = Error('invalid terminal code'); fail(error); throw error;
    }
    finished = true;
    const bytes = Buffer.from(JSON.stringify({version: 1, identity, terminal: {code, phase}, failure: first, consumed: rows}) + '\n');
    try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); fs.fchmodSync(fd, 0o400); }
    finally { fs.closeSync(fd); }
    return {claimPath, ledgerPath, sha256: hash(bytes), bytes: bytes.length};
  }
  return {identity, claimPath, ledgerPath, record, fail, finish};
}
module.exports = {createScope, reserveRecorder};

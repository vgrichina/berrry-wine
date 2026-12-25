#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const a = require('node:assert/strict');
const registry = require('./worker-registry.cjs');
const ROOT = path.resolve(__dirname, '..');
const LEGACY_SHA = '217ff95cc9639b9caf3337468513dfce6d8b0707702812be5a23bb42c77d1070';
const PATCHED_SHA = '9e3ba75d9fba9d58cd9b1604dfdd9250509741e87d0d199c5f810e29d6166d07';
const MARKER = '// Worker registration is durable before worker exec.';
const sha = text => crypto.createHash('sha256').update(text).digest('hex');

function patchSource(source, {legacyHash = LEGACY_SHA, patchedHash = PATCHED_SHA} = {}) {
  if (sha(source) === patchedHash) return source;
  a.equal(sha(source), legacyHash, 'unreviewed worker entry; refusing to overwrite it');
  function once(before, after) {
    a.equal(source.split(before).length, 2, 'worker entry anchor missing or ambiguous: ' + before.slice(0, 60));
    source = source.replace(before, after);
  }
  once("const ROOT = path.resolve(__dirname, '../..');", "const ROOT = path.resolve(__dirname, '../..');\n" + MARKER + "\nconst workerRegistry = require('../../ops/worker-registry.cjs');");
  once('async function gzipWorker(codexBin, args, prompt, outputDirectory, errorFD) {', 'async function gzipWorker(codexBin, args, prompt, outputDirectory, errorFD, spawnWorker = cp.spawn) {');
  once("eventCompression = process.env.WINE_WORKER_EVENT_COMPRESSION || 'none'} = {}) {", "eventCompression = process.env.WINE_WORKER_EVENT_COMPRESSION || 'none', registrationGrant = process.env.WINE_WORKER_REGISTRATION_GRANT} = {}) {");
  once('  const body = fs.readFileSync(taskFile, \'utf8\');',
    "  const grant = registrationGrant ? workerRegistry.claimGrant(registrationGrant, {root: ROOT, taskFile, outputDirectory}) : null;\n" +
    "  let actualCodex = codexBin === CODEX;\n" +
    "  try { actualCodex ||= fs.realpathSync(codexBin) === fs.realpathSync(CODEX); } catch {}\n" +
    "  if (actualCodex && !grant) throw new Error('Coordinator registration grant required before worker exec');\n" +
    "  const spawnWorker = grant ? (binary, args, options) => workerRegistry.spawnRegistered(binary, args, options, {grant}) : cp.spawn;\n" +
    "  const body = fs.readFileSync(taskFile, 'utf8');");
  a.equal(source.split('cp.spawn(codexBin, args,').length, 3, 'expected exactly two worker spawn sites');
  source = source.replaceAll('cp.spawn(codexBin, args,', 'spawnWorker(codexBin, args,');
  once("streamedResult = await gzipWorker(codexBin, args, body + '\\n' + POLICY, outputDirectory, errorFD);", "streamedResult = await gzipWorker(codexBin, args, body + '\\n' + POLICY, outputDirectory, errorFD, spawnWorker);");
  once('    if (childClose.signal) failure ||= new Error(\'worker signal \' + childClose.signal);', "    if (child.registrationError) failure = new Error('worker registration: ' + child.registrationError);\n    if (childClose.signal) failure ||= new Error('worker signal ' + childClose.signal);");
  once("          if (signal) launcherError ||= `worker signal ${signal}`;", "          if (child.registrationError) launcherError ||= 'worker registration: ' + child.registrationError;\n          if (signal) launcherError ||= `worker signal ${signal}`;");
  return source;
}
function installEntry({root = ROOT, entry = path.join(root, 'scratch/usage-watch/start-worker.cjs'), processRows} = {}) {
  const source = fs.readFileSync(entry, 'utf8');
  if (sha(source) === PATCHED_SHA) return {changed: false, sha256: PATCHED_SHA};
  const active = processRows || fs.readdirSync('/proc').filter(x => /^\d+$/.test(x)).map(registry.identity).filter(Boolean);
  a(!active.some(x => x.args.includes(entry) || x.args.includes('scratch/usage-watch/start-worker.cjs')), 'legacy launchers must close before entry update');
  const next = patchSource(source);
  const st = fs.lstatSync(entry); a(st.isFile() && st.nlink === 1 && st.uid === process.getuid());
  const tmp = entry + '.registration-' + process.pid;
  const fd = fs.openSync(tmp, 'wx', st.mode & 0o777);
  try { fs.writeFileSync(fd, next); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, entry);
  const directory = fs.openSync(path.dirname(entry), 'r');
  try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  return {changed: true, sha256: sha(next)};
}
async function launch(taskFile, outputDirectory, logDirectory, {root = ROOT, rowsFile, label, priority = 3, observeMs = 45000} = {}) {
  taskFile = path.resolve(taskFile); outputDirectory = path.resolve(outputDirectory); logDirectory = path.resolve(logDirectory);
  a(taskFile.startsWith(root + '/scratch/usage-watch/') && outputDirectory.startsWith(root + '/scratch/usage-watch/'));
  a(logDirectory.startsWith(root + '/scratch/'), 'owned scratch log directory required');
  a(fs.lstatSync(taskFile).isFile()); a(!fs.existsSync(outputDirectory), 'fresh output required');
  a(rowsFile && path.resolve(rowsFile) === rowsFile && rowsFile.startsWith(root + '/scratch/'));
  const entry = path.join(root, 'scratch/usage-watch/start-worker.cjs');
  installEntry({root, entry});
  fs.mkdirSync(logDirectory, {recursive: true});
  const base = path.basename(outputDirectory), grantPath = path.join(logDirectory, base + '.grant.json');
  a(!fs.existsSync(grantPath), 'fresh grant required');
  const grant = {version: 1, taskFile, outputDirectory, rowsFile, label: label || base, priority,
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 120000).toISOString()};
  const fd = fs.openSync(grantPath, 'wx', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(grant, null, 2) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  const stdout = fs.openSync(path.join(logDirectory, base + '.stdout'), 'wx', 0o600);
  const stderr = fs.openSync(path.join(logDirectory, base + '.stderr'), 'wx', 0o600);
  const env = {...process.env, WINE_WORKER_EVENT_COMPRESSION: 'gzip', WINE_WORKER_REGISTRATION_GRANT: grantPath};
  delete env.NODE_OPTIONS;
  env.PATH = path.dirname(process.execPath) + path.delimiter + (env.PATH || '');
  const child = cp.spawn(process.execPath, [entry, taskFile, outputDirectory], {cwd: root, detached: true, stdio: ['ignore', stdout, stderr], env});
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  fs.closeSync(stdout); fs.closeSync(stderr); child.unref();
  const parent = registry.identity(child.pid); a(parent);
  const record = {at: new Date().toISOString(), launcher: child.pid, launcherStart: parent.start, taskFile, outputDirectory, grantPath, state: 'registration-pending'};
  const recordPath = path.join(logDirectory, base + '.launch.json'); registry.atomicJSON(recordPath, record);
  const deadline = Date.now() + observeMs;
  do {
    const registration = path.join(outputDirectory, 'worker-registration.json');
    if (fs.existsSync(registration)) {
      const row = JSON.parse(fs.readFileSync(registration, 'utf8')), model = registry.identity(row.child);
      if (model && model.start === row.childStart && registry.worker(model)) {
        const approved = JSON.parse(fs.readFileSync(rowsFile)).find(x => x.child === row.child && x.childStart === row.childStart);
        a(approved && row.approvedBeforeExec);
        Object.assign(record, {state: 'registered-worker-live', child: row.child, childStart: row.childStart}); break;
      }
    }
    const result = path.join(outputDirectory, 'result.json');
    if (fs.existsSync(result)) { record.state = 'launcher-terminal'; record.result = JSON.parse(fs.readFileSync(result)); break; }
    if (!registry.identity(child.pid)) { record.state = 'launcher-absent-result-unknown'; break; }
    await new Promise(resolve => setTimeout(resolve, 50));
  } while (Date.now() < deadline);
  registry.atomicJSON(recordPath, record);
  return record; // Observation expiry leaves the same launcher alive; never restart it.
}
module.exports = {LEGACY_SHA, PATCHED_SHA, MARKER, patchSource, installEntry, launch};
if (require.main === module) {
  const [task, out, logs, rows, priority] = process.argv.slice(2);
  if (!task || !out || !logs || !rows || process.argv.length > 7) {
    console.error('usage: ops/launch-worker.cjs TASK OUT LOG_DIRECTORY REGISTRY_JSON [PRIORITY]');
    process.exitCode = 2;
  } else {
    launch(task, out, logs, {rowsFile: rows, priority: priority === undefined ? 3 : Number(priority)})
      .then(record => console.log(JSON.stringify(record)), error => { console.error(error.stack || error); process.exitCode = 1; });
  }
}

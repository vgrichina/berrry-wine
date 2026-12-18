'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const SOURCE = path.join(__dirname, 'launcher-signal-audit.c');
const BINARY = path.join(__dirname, '../build/launcher-signal-audit.node');
const hash = () => crypto.createHash('sha256').update(fs.readFileSync(SOURCE)).digest('hex');

// Explicit provisioning only: launching a worker never runs a compiler.
function build(binary = BINARY) {
  const headers = path.resolve(path.dirname(process.execPath), '../include/node');
  const include = fs.existsSync(path.join(headers, 'node_api.h')) ? headers : '/usr/include/node';
  fs.mkdirSync(path.dirname(binary), {recursive: true});
  const temporary = binary + '.' + process.pid + '.tmp';
  try {
    cp.execFileSync('cc', ['-std=c11', '-O2', '-Wall', '-Wextra', '-Werror', '-shared', '-fPIC', '-I' + include, SOURCE, '-o', temporary], {stdio: 'pipe', timeout: 30000});
    fs.renameSync(temporary, binary);
    fs.writeFileSync(binary + '.sha256', hash() + '\n');
  } finally { fs.rmSync(temporary, {force: true}); }
  return binary;
}
function startAudit({file, binary = BINARY} = {}) {
  let native, installed = false, disposed = false;
  const summary = {status: 'UNKNOWN', source: 'Linux SA_SIGINFO', receiverPID: process.pid, receiverStartTicks: null, records: 0};
  const emit = row => fs.appendFileSync(file, JSON.stringify(row) + '\n', {mode: 0o600});
  const unknown = error => {
    summary.status = 'UNKNOWN'; summary.reason = String(error.message || error);
    try { emit({...summary, event: 'unknown', time: new Date().toISOString()}); } catch {}
  };
  try {
    if (process.platform !== 'linux') throw new Error('Linux audit unavailable');
    if (!require('node:worker_threads').isMainThread) throw new Error('audit requires main thread');
    if (require('node:os').endianness() !== 'LE') throw new Error('audit requires little endian');
    const stat = fs.readFileSync('/proc/self/stat', 'utf8');
    summary.receiverStartTicks = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
    if (fs.readFileSync(binary + '.sha256', 'utf8').trim() !== hash()) throw new Error('audit binary source hash mismatch');
    native = require(binary); native.install(); installed = true;
    summary.status = 'READY';
    emit({...summary, event: 'ready', time: new Date().toISOString()});
  } catch (error) { unknown(error); try { if (installed) native.dispose(); } catch {} native = null; }
  function consume({data, lost}) {
      for (let offset = 0; offset < data.length; offset += 56) {
        const values = Array.from({length: 7}, (_, i) => Number(data.readBigInt64LE(offset + i * 8)));
        const [signalNumber, signalCode, senderPID, senderUID, receiverPID, seconds, nanoseconds] = values;
        emit({event: 'signal', source: summary.source, status: senderPID < 0 ? 'UNKNOWN' : 'OBSERVED',
          signalNumber, signalCode, senderPID: senderPID < 0 ? null : senderPID, senderUID: senderUID < 0 ? null : senderUID,
          receiverPID, receiverStartTicks: summary.receiverStartTicks, seconds, nanoseconds});
        summary.records++;
      }
      if (lost) unknown(new Error('audit records lost'));
  }
  function flush() {
    if (!native || disposed) return;
    try {
      consume(native.drain());
    } catch (error) { unknown(error); }
  }
  return {summary, flush, dispose() {
    if (disposed) return;
    try { if (native) consume(native.dispose()); } catch (error) { unknown(error); }
    disposed = true;
  }};
}
module.exports = {build, startAudit};
if (require.main === module) {
  if (process.argv[2] !== '--build') throw new Error('usage: node tools/launcher-signal-audit.cjs --build');
  console.log(build());
}

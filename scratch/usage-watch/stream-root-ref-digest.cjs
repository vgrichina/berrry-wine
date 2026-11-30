#!/usr/bin/env node
'use strict';
const cp = require('node:child_process');
const crypto = require('node:crypto');
const path = require('node:path');

function digestRefs(command = ['git', '-C', path.resolve(__dirname, '../..'), 'show-ref'], {timeoutMs = 15000, streamLimit = 2097152} = {}) {
  return new Promise((resolve, reject) => {
    const child = cp.spawn(command[0], command.slice(1), {detached: true, stdio: ['ignore', 'pipe', 'pipe']});
    const hash = crypto.createHash('sha256');
    let bytes = 0, errors = 0, failure, maxChunkBytes = 0;
    const fail = error => {
      failure ||= error;
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') failure ||= e; }
      }
    };
    const timer = setTimeout(() => fail(new Error('ref read wall deadline')), timeoutMs);
    child.once('error', fail);
    child.stdout.on('readable', () => {
      let chunk;
      while ((chunk = child.stdout.read(8192)) !== null) {
        bytes += chunk.length;
        maxChunkBytes = Math.max(maxChunkBytes, chunk.length);
        if (bytes > streamLimit) { fail(new Error('ref stream limit')); continue; }
        hash.update(chunk);
      }
    });
    child.stderr.on('data', chunk => { errors += chunk.length; if (errors > 8192) fail(new Error('ref stderr limit')); });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      if (failure || code !== 0 || errors || signal) return reject(failure || new Error(`git ref read failed: ${code}/${signal}; stderr bytes ${errors}`));
      resolve({command: 'git show-ref', sha256: hash.digest('hex'), streamedBytes: bytes, capturedListingBytes: 0, maxChunkBytes, exitCode: code});
    });
  });
}
module.exports = {digestRefs};
if (require.main === module) digestRefs().then(value => console.log(JSON.stringify(value)), error => { console.error(error.message); process.exitCode = 1; });

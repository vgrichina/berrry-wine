'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');
const {publishJSON, createPacketReader} = require('../tools/atomic-json-packet.cjs');

if (process.argv[2] === '--writer') {
  const [directory, mode] = process.argv.slice(3);
  const write = fs.writeFileSync;
  const writeBytes = fs.writeSync;
  // Stop the actual writer halfway through its bytes; the actual reader below
  // examines precisely the interval that caused the Cave caller failure.
  fs.writeFileSync = function(file, data, ...rest) {
    const fd = typeof file === 'number' ? file : fs.openSync(file, 'wx');
    const bytes = Buffer.from(data);
    writeBytes(fd, bytes.subarray(0, 3));
    write(path.join(directory, 'partial'), 'ready');
    const stop = Date.now() + 10000;
    while (!fs.existsSync(path.join(directory, 'release'))) {
      assert(Date.now() < stop, 'test writer deadline');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
    writeBytes(fd, bytes.subarray(3));
    if (typeof file !== 'number') fs.closeSync(fd);
  };
  const final = path.join(directory, '0.json');
  if (mode === 'baseline') fs.writeFileSync(final, JSON.stringify({value: 'complete'}));
  else {
    let first = true;
    fs.writeSync = function(fd, bytes, offset, length) {
      if (!first) return writeBytes(fd, bytes, offset, length);
      first = false;
      const written = writeBytes(fd, bytes, offset, Math.min(3, length));
      write(path.join(directory, 'partial'), 'ready');
      const stop = Date.now() + 10000;
      while (!fs.existsSync(path.join(directory, 'release'))) {
        assert(Date.now() < stop, 'test writer deadline');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
      }
      return written;
    };
    publishJSON(final, {value: 'complete'});
  }
} else if (process.argv[2] === '--contender') {
  try { publishJSON(process.argv[3], {writer: process.pid}); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    process.exitCode = 17;
  }
} else {
  (async () => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'atomic-packet-'));
    try {
      for (const role of ['request', 'response']) for (const mode of ['baseline', 'atomic']) {
        const directory = path.join(temporary, role + '-' + mode);
        fs.mkdirSync(directory);
        const child = spawn(process.execPath, [__filename, '--writer', directory, mode], {stdio: ['ignore', 'pipe', 'pipe']});
        let stderr = '';
        child.stderr.on('data', b => { stderr += b; });
        const joined = new Promise((resolve, reject) => {
          child.once('error', reject);
          child.once('exit', (code, signal) => resolve({code, signal}));
        });
        const deadline = Date.now() + 10000;
        try {
          while (!fs.existsSync(path.join(directory, 'partial'))) {
            assert(Date.now() < deadline, 'writer readiness deadline: ' + stderr);
            await delay(5);
          }
          const final = path.join(directory, '0.json');
          if (mode === 'baseline') {
            assert(fs.existsSync(final));
            assert.throws(() => createPacketReader(directory)(0), SyntaxError);
          } else {
            assert(!fs.existsSync(final), 'partial bytes must remain private');
          }
          fs.writeFileSync(path.join(directory, 'release'), 'go');
          assert.deepEqual(await joined, {code: 0, signal: null}, stderr);
          const read = createPacketReader(directory);
          assert.deepEqual(read(0), {value: 'complete'});
          assert.throws(() => read(0), /duplicate packet ID/);
          assert.throws(() => read(1), /permanently closed/);
          assert.throws(() => publishJSON(final, {replacement: true}), {code: 'EEXIST'});
          assert.deepEqual(JSON.parse(fs.readFileSync(final)), {value: 'complete'});
          assert(!fs.readdirSync(directory).some(n => n.endsWith('.pending')));
        } finally {
          if (child.exitCode === null) child.kill('SIGKILL');
          await joined;
        }
      }
      const directory = path.join(temporary, 'malformed');
      fs.mkdirSync(directory);
      // Already committed corruption remains a terminal error, even if replaced.
      fs.writeFileSync(path.join(directory, '0.json'), '{');
      const read = createPacketReader(directory);
      assert.throws(() => read(0), SyntaxError);
      fs.writeFileSync(path.join(directory, '0.json'), '{}');
      assert.throws(() => read(0), /permanently closed/);
      assert.throws(() => publishJSON(path.join(directory, '1.json'), undefined), /JSON value required/);
      const final = path.join(temporary, 'contended.json');
      const contenders = [0, 1].map(() => new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [__filename, '--contender', final], {stdio: 'ignore'});
        child.once('error', reject);
        child.once('exit', (code, signal) => resolve({pid: child.pid, code, signal}));
      }));
      const results = await Promise.all(contenders);
      assert.deepEqual(results.map(r => r.code).sort((a, b) => a - b), [0, 17]);
      assert(results.every(r => r.signal === null));
      assert.equal(JSON.parse(fs.readFileSync(final)).writer, results.find(r => r.code === 0).pid);
      console.log('PASS atomic immutable request/response publication; forced-partial baselines fail; committed malformed/duplicate packets refuse');
    } finally { fs.rmSync(temporary, {recursive: true, force: true}); }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}

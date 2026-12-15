'use strict';

// Real FIFOs reproduce short reads without needing PMU privileges or a game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

if (process.argv[2] === '--client') {
  const window = require(process.argv[3]);
  assert.equal(window.active(), true);
  for (let i = 0; i < 4; i++) {
    assert.equal(i % 2 ? window.disable() : window.enable(), true);
    assert.ok(fs.existsSync(path.join(process.env.ACK_TEST_DIR, String(i))),
      'window returned before the complete ACK frame');
  }
} else if (process.platform !== 'linux') {
  console.log('SKIP perf-window FIFO test (Linux only)');
} else {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function check(modulePath, invalid) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-perf-ack-'));
    const ctl = path.join(dir, 'ctl'), ack = path.join(dir, 'ack');
    let ctlFd, ackFd, child, timer;
    try {
      execFileSync('mkfifo', [ctl, ack]);
      ctlFd = fs.openSync(ctl, fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
      ackFd = fs.openSync(ack, fs.constants.O_RDWR);
      child = spawn(process.execPath, [__filename, '--client', modulePath], {
        env: { ...process.env, PERF_SUITE_CTL: ctl, PERF_SUITE_ACK: ack, ACK_TEST_DIR: dir },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let stderr = '', settled = false;
      child.stderr.on('data', b => { stderr += b; });
      const closed = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => { settled = true; resolve({ code, signal }); });
      });
      timer = setTimeout(() => child.kill('SIGKILL'), 5000);
      let pending = '', commands = 0;
      const buf = Buffer.alloc(64);
      while (!settled && commands < (invalid ? 1 : 4)) {
        try {
          const n = fs.readSync(ctlFd, buf, 0, buf.length, null);
          pending += buf.toString('utf8', 0, n);
        } catch (e) { if (e.code !== 'EAGAIN') throw e; }
        if (!pending.includes('\n')) { await sleep(2); continue; }
        const end = pending.indexOf('\n');
        assert.equal(pending.slice(0, end), commands % 2 ? 'disable' : 'enable');
        pending = pending.slice(end + 1);
        if (invalid) {
          fs.writeSync(ackFd, Buffer.from('bad\n\0'));
        } else {
          fs.writeSync(ackFd, Buffer.from('a'));
          await sleep(15);
          fs.writeSync(ackFd, Buffer.from('ck\n'));
          await sleep(15);
          fs.writeFileSync(path.join(dir, String(commands)), 'complete');
          fs.writeSync(ackFd, Buffer.from([0]));
        }
        commands++;
      }
      const result = await closed;
      assert.equal(result.signal, null, 'client must finish without the deadline kill');
      if (invalid) {
        assert.notEqual(result.code, 0);
        assert.match(stderr, /invalid control acknowledgement/);
      } else {
        assert.equal(result.code, 0, stderr);
        assert.equal(commands, 4);
      }
    } finally {
      clearTimeout(timer);
      if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      if (ctlFd !== undefined) fs.closeSync(ctlFd);
      if (ackFd !== undefined) fs.closeSync(ackFd);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  (async () => {
    const modulePath = process.env.PERF_ACK_TEST_MODULE || path.resolve(__dirname, '../tools/perf-window.cjs');
    await check(modulePath, false);
    await check(modulePath, true);
    const noEnv = execFileSync(process.execPath, ['-e',
      'const w=require(process.argv[1]);require("node:assert/strict").deepEqual([w.active(),w.enable(),w.disable()],[false,false,false]);', modulePath],
    { env: { ...process.env, PERF_SUITE_CTL: '', PERF_SUITE_ACK: '' } });
    assert.equal(noEnv.length, 0);
    console.log('PASS perf-window: fragmented/repeated ACKs, invalid ACK, inactive mode');
  })().catch(e => { console.error(e); process.exitCode = 1; });
}

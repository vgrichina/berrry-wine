'use strict';
// A real maintained queue and authored controller, without an emulator/game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const {setTimeout: delay} = require('node:timers/promises');
const {createQueueClient, runQueuedControlled} = require('../tools/bounded-control-queue.cjs');
async function main() {
  if (process.argv[2] === '--guest') {
    const directory = process.argv[3];
    const lines = require('node:readline').createInterface({input: process.stdin});
    lines.on('line', line => {
      const q = JSON.parse(line);
      fs.appendFileSync(path.join(directory, 'accepted.jsonl'), line + '\n');
      process.stdout.write('[ctl] ' + JSON.stringify({id: q.id, ok: true,
        value: q.action === 'quit' ? {quitting: true} : {pong: true}}) + '\n');
      if (q.action === 'quit') { lines.close(); process.stdin.destroy(); }
    });
    return;
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'queue-quit-guard-'));
  try {
    for (const archive of [false, true]) {
      const directory = path.join(root, String(archive)); fs.mkdirSync(directory);
      const queueDirectory = path.join(directory, 'queue');
      const joined = runQueuedControlled({queueDirectory, completedExchangeArchive: archive,
        pollMs: 2, args: [__filename, '--guest', directory],
        directory: path.join(directory, 'output'), maxCommands: 5, timeoutMs: 5000,
        ackTimeoutMs: 1000, graceMs: 100, maxLogBytes: 65536, maxReplyBytes: 8192});
      // Attach rejection handling immediately, including readiness failures.
      let reportError; joined.catch(error => { reportError = error; });
      const until = async check => {
        const deadline = Date.now() + 4000;
        while (!check()) { if (reportError) throw reportError; assert(Date.now() < deadline); await delay(2); }
      };
      await until(() => fs.existsSync(path.join(queueDirectory, 'ready.json')));
      const client = createQueueClient(queueDirectory, {pollMs: 2, timeoutMs: 1000});
      await assert.rejects(client.send({action: 'quit'}), error =>
        error.code === 'CONTROL_QUIT_REQUIRES_FINISH' && /finish/.test(error.message));
      assert(!fs.existsSync(path.join(directory, 'accepted.jsonl')));
      assert(!fs.existsSync(path.join(queueDirectory, 'command-0.json')));
      assert(!fs.existsSync(path.join(queueDirectory, 'cancel.json')));
      assert(!fs.existsSync(path.join(queueDirectory, 'archive-client.json')));
      assert.deepEqual(await client.send({action: 'ping'}), {pong: true});
      await assert.rejects(client.send({action: 'quit'}), {code: 'CONTROL_QUIT_REQUIRES_FINISH'});
      assert(!fs.existsSync(path.join(queueDirectory, 'command-1.json')));
      assert.equal(await client.finish(), undefined, 'finish has no success ACK');
      const report = await joined;
      assert(report.pass && report.quitAcknowledged, JSON.stringify(report));
      assert.equal(report.close.code, 0); assert.equal(report.close.signal, null);
      assert(report.pipes.every(p => p.eof && p.gzipFinished && p.fsynced));
      for (const p of report.pipes) zlib.gunzipSync(fs.readFileSync(path.join(directory, 'output', p.name + '.gz')));
      const accepted = fs.readFileSync(path.join(directory, 'accepted.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
      assert.deepEqual(accepted.map(q => q.action), ['ping', 'quit']);
      assert.equal(JSON.parse(fs.readFileSync(path.join(queueDirectory, 'command-1.json'))).finish, true);
      assert(!fs.existsSync(path.join(queueDirectory, '1.json')));
      if (archive) assert.equal(fs.readFileSync(path.join(queueDirectory, 'completed-exchanges.jsonl'), 'utf8').trim().split('\n').length, 1);
    }
    console.log('PASS premature Quit rejected locally; same client ping/finish, one driver Quit, actual joins/BOTH EOF/whole gzip/fsync (archive off/on)');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

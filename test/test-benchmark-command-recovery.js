'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const R = require('../tools/benchmark-command-recovery.cjs');

if (process.argv[2] === 'publisher') {
  (async () => {
    const root = process.argv[3];
    process.stdout.write('started\n'); process.stderr.write('owned child\n');
    const deadline = Date.now() + 3000;
    while (!fs.existsSync(path.dirname(root) + '/publish-release')) {
      assert(Date.now() < deadline, 'finite controlled publication gate');
      await delay(10);
    }
    fs.writeFileSync(root + '/unique.bin', Buffer.from([0, 255, 7, 0, 128]));
    cp.execFileSync('mkfifo', [root + '/endpoint']);
    const rows = await R.inventory(root);
    R.save(root + '/publication.json', { rows });
  })().catch(e => { console.error(e); process.exitCode = 1; });
} else if (process.argv[2] === 'waiter') {
  const command = new R.Command(process.argv[3], {
    status: async () => { process.stdout.write('waiting\n'); await delay(60000); }
  });
  command.wait(Date.now() + 60000).catch(() => { process.exitCode = 1; });
} else if (process.argv[2] === 'custodian') {
  const root = process.argv[3];
  R.custodian({ file: root + '/watch.json', deadline: Date.now() + 550, interval: 10,
    trigger: async () => true,
    attempt: async () => { throw Error('controlled recovery failure'); },
    cleaned: async () => fs.existsSync(root + '/cleaned')
  }).then(code => { process.exitCode = code; });
} else {
  (async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmark-recovery-'));
    const children = new Set(), joins = [];
    function spawn(args) {
      const child = cp.spawn(process.execPath, [__filename, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
      children.add(child); let stdout = '', stderr = '';
      child.stdout.on('data', b => { stdout += b; assert(stdout.length < 65536); });
      child.stderr.on('data', b => { stderr += b; assert(stderr.length < 65536); });
      const joined = new Promise(resolve => child.once('close', (code, signal) => {
        children.delete(child);
        const r = { code, signal, stdout, stderr, stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded };
        assert(r.stdoutEOF && r.stderrEOF); resolve(r);
      }));
      joins.push(joined); return { child, joined };
    }
    try {
      const source = root + '/remote'; fs.mkdirSync(source);
      let actual, disposition;
      const transport = {
        async start(command) {
          actual = spawn(['publisher', source]);
          const startedAt = new Date().toISOString();
          disposition = { success: true, known: true, command, processId: actual.child.pid, startedAt, status: 'running' };
          actual.joined.then(r => { disposition = { ...disposition, status: 'exited', exitCode: r.code, signal: r.signal,
            stdout: r.stdout, stderr: r.stderr, finishedAt: new Date().toISOString(), stdoutTruncated: false, stderrTruncated: false }; });
          return { ...disposition, commandId: 'cmd_controlled' };
        },
        async history() { return [{ ...disposition, commandId: 'cmd_controlled' }]; },
        async status() { return { ...disposition }; }
      };
      const file = root + '/command.json', command = new R.Command(file, transport);
      await command.start('own delayed publisher', 2);
      assert.equal(R.read(file).started.processId, actual.child.pid);
      assert(!fs.existsSync(source + '/publication.json'), 'pin absent at start');
      // Kill the LOCAL waiter while the independently owned producer continues.
      const waiter = spawn(['waiter', file]);
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('waiter ready deadline')), 3000);
        waiter.child.stdout.on('data', b => {
          if (b.toString().includes('waiting')) { clearTimeout(timer); resolve(); }
        });
      });
      assert(!fs.existsSync(source + '/publication.json'), 'producer gated while waiter is cancelled');
      waiter.child.kill('SIGTERM');
      const stopped = await waiter.joined; assert.equal(stopped.signal, 'SIGTERM');
      fs.writeFileSync(root + '/publish-release', 'publish');
      const fresh = new R.Command(file, transport);
      const final = await fresh.wait(Date.now() + 3000, 10);
      assert.equal(final.exitCode, 0); assert(final.stdout.includes('started'));
      assert.equal(R.read(file).history.commandId, 'cmd_controlled');
      assert.equal(R.read(file).disposition.finishedAt, final.finishedAt);
      await assert.rejects(() => fresh.start('duplicate', 1), /spent command/);
      const rows = R.read(source + '/publication.json').rows;
      assert(rows.some(r => r.kind === 'fifo' && r.path === 'endpoint'));
      const bytes = fs.readFileSync(source + '/publication.json'), publication = R.pin(bytes);
      let polls = 0, archives = 0, copyCalls = 0;
      const local = root + '/copy'; fs.mkdirSync(local);
      const options = {
        journal: root + '/recovery.json', commands: [fresh], deadline: Date.now() + 3000, interval: 10,
        inspect: async () => ++polls < 4 ? null : publication,
        copy: async pin => {
          assert(polls >= 4, 'never backcopy before terminal publication'); assert.deepEqual(pin, publication); copyCalls++;
          const b = fs.readFileSync(source + '/unique.bin');
          fs.writeFileSync(local + '/unique.bin', copyCalls === 1 ? b.subarray(0, 2) : b);
          return rows;
        },
        verify: copied => R.verifyRecovery(copied, async row => local + '/' + row.path),
        archive: async () => { archives++; return { verifiedState: 'archived' }; }
      };
      await assert.rejects(() => R.recover(options), /recovery identity/);
      assert.equal(archives, 0); assert.equal(R.read(options.journal).cleaned, false);
      assert.equal(R.read(options.journal).custodianRequired, true);
      const recovered = await R.recover(options);
      assert(recovered.cleaned && recovered.pass); assert.equal(archives, 1);
      assert.deepEqual(fs.readFileSync(local + '/unique.bin'), fs.readFileSync(source + '/unique.bin'));
      assert.equal(recovered.verified.metadata[0].kind, 'fifo');
      assert.equal(recovered.verified.files.length, 1);
      const unknownFile = root + '/unknown.json';
      R.save(unknownFile, { ...R.read(file), state: 'started' });
      let unknownCalls = 0;
      const unknown = new R.Command(unknownFile, { ...transport, status: async () => { unknownCalls++; return { ...disposition, startedAt: 'foreign' }; } });
      await assert.rejects(() => unknown.wait(Date.now() + 1000), /identity UNKNOWN/);
      await assert.rejects(() => unknown.wait(Date.now() + 1000), /closed UNKNOWN/);
      assert.equal(unknownCalls, 1, 'closed endpoint never contacted again');
      const missing = { ...options, journal: root + '/missing.json', inspect: async () => null, deadline: Date.now() + 30 };
      await assert.rejects(() => R.recover(missing), /publication deadline/); assert.equal(archives, 1);
      const intent = root + '/intent.json'; R.save(intent, { command: disposition.command, requestedAt: disposition.startedAt });
      await new R.Command(intent, transport).wait(Date.now() + 1000, 10);
      assert.equal(R.read(intent).history.commandId, 'cmd_controlled');
      assert.throws(() => R.checkInventory([...rows, rows[0]]), /duplicate/);
      assert.throws(() => R.checkInventory([{ path: '../escape', kind: 'fifo', mode: 1 }]), /unsafe/);
      const guard = spawn(['custodian', root]);
      while (!fs.existsSync(root + '/watch.json')) await delay(10);
      assert.equal(R.read(root + '/watch.json').pass, false);
      assert.equal(guard.child.exitCode, null, 'failed recovery retains independent live finite custodian');
      const exited = await guard.joined; assert.equal(exited.code, 1);
      assert.equal(R.read(root + '/watch.json').cleaned, false);
      assert(R.read(root + '/watch.json').reason.includes('finite TTL'));
      // Even subsequent cleanup cannot turn an already failed watchdog green.
      const second = spawn(['custodian', root]);
      await delay(100); fs.writeFileSync(root + '/cleaned', 'verified');
      assert.equal((await second.joined).code, 1);
      assert.equal(R.read(root + '/watch.json').cleaned, true);
      assert.equal(R.read(root + '/watch.json').pass, false);
      console.log('PASS durable command/recovery: real children, cancelled observer, delayed publication, partial transfer, FIFO metadata, failure TTL, EOF/close joins');
    } finally {
      for (const child of children) child.kill('SIGKILL');
      await Promise.all(joins); fs.rmSync(root, { recursive: true, force: true });
    }
  })().catch(e => { console.error(e); process.exitCode = 1; });
}

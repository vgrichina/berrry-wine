'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {create, sha} = require('./pinball-queue-adapter.cjs');
const {withAdmission} = require('./emu-slot-runner.cjs');

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pinball-adapter-'));
  let checks = 0, children = 0;
  try {
    function fixture() {
      const dir = path.join(root, String(checks++)); fs.mkdirSync(dir);
      const files = Object.fromEntries(['own', 'historical', 'native', 'authority', 'client', 'guest']
        .map(name => [name, path.join(dir, name + '.cjs')]));
      for (const [name, file] of Object.entries(files)) fs.writeFileSync(file, `module.exports = '${name}';`);
      const sources = new Map(Object.values(files).map(file => [file, fs.readFileSync(file)]));
      const command = path.resolve(__dirname, 'control-input-command.cjs');
      const session = path.resolve(__dirname, '../test/control-session.js');
      for (const file of [command, session]) sources.set(file, fs.readFileSync(file));
      const own = {[files.own]: sha(sources.get(files.own))};
      const historical = Object.fromEntries(Object.values(files).filter(f => f !== files.own)
        .map(f => [f, sha(sources.get(f))]));
      historical[command] = sha(sources.get(command)); historical[session] = sha(sources.get(session));
      const pins = Object.fromEntries([...sources].map(([f, b]) => [f, sha(b)]));
      const roles = {guest: [files.guest, command, session], native: [files.native],
        authority: [files.authority], client: [files.client]};
      let reconstructions = 0, consumed = 0, acquisitions = 0, releases = 0, guards = 0;
      const reads = [];
      const options = {own, historical, roles, guard() {guards++;},
        read(file) {reads.push(file); return fs.readFileSync(file);},
        reconstruct() {reconstructions++; return {sources, pins};}};
      const queueOptions = {memoryMiB: 512, runtimeSeconds: 2, queueSeconds: 1, pollMs: 1,
        diskGuard() {}, acquire() {
          acquisitions++; assert.equal(reconstructions, 1, 'preparation must precede actual admission');
          return {slots: [1], fds: [], release() {releases++;}};
        }};
      return {files, options, queueOptions, sources, pins, roles, reads, command, session,
        consume(context) {consumed++; return context.load('guest', files.guest);},
        counts: () => ({reconstructions, consumed, acquisitions, releases, guards})};
    }
    // The production queue calls the adapter in this process. No real slots.
    const f = fixture(), adapter = create(f.options);
    let savedContext;
    const result = await adapter.run({queueOptions: f.queueOptions, async consume(context) {
      savedContext = context;
      assert.equal(adapter.state(), 'active');
      assert.equal(context.load('native', f.files.native), 'native');
      assert.equal(context.load('authority', f.files.authority), 'authority');
      assert.equal(context.load('client', f.files.client), 'client');
      const copy = context.bytes('guest'); copy.get(f.files.guest).fill(0);
      assert.equal(context.load('guest', f.files.guest), 'guest');
      assert.throws(() => context.load('guest', f.files.native), /UNPREPARED_IMPORT/);
      const {createInputCommandClient} = context.load('guest', f.command);
      const {startControlSession} = context.load('guest', f.session);
      // Real framing/client integration against a finite authored child, never a guest.
      const childCode = `const r=require('node:readline').createInterface({input:process.stdin});
        r.on('line',line=>{const x=JSON.parse(line);console.log('[ctl] '+JSON.stringify({id:x.id,ok:true,value:x.cmd||x.action}));
        if(x.action==='quit'){r.close();process.stdin.destroy();}});setTimeout(()=>process.exit(9),1500).unref();`;
      const session = startControlSession(['-e', childCode], {ackTimeoutMs: 1000, outputTailBytes: 4096, maxLineBytes: 4096});
      children++;
      const watchdog = setTimeout(() => session.child.kill('SIGKILL'), 2500);
      try {
        const client = createInputCommandClient(session, {timeoutMs: 1000});
        assert.deepEqual(await Promise.all([client.input({cmd: 'keydown:32'}), client.step(2)]), ['keydown:32', 'step']);
        assert.equal(await session.quit(), 0);
      } finally {
        if (session.child.exitCode === null && session.child.signalCode === null) session.child.kill('SIGKILL');
        await session.exited; clearTimeout(watchdog);
      }
      assert(session.child.stdout.readableEnded && session.child.stderr.readableEnded);
      assert.throws(() => process.kill(session.child.pid, 0), /ESRCH/);
      return 42;
    }});
    assert.equal(result, 42); assert.equal(adapter.state(), 'closed');
    assert.deepEqual(f.counts(), {reconstructions: 1, consumed: 0, acquisitions: 1, releases: 1, guards: f.counts().guards});
    assert.throws(() => savedContext.bytes('guest'), /SESSION_CLOSED/);
    assert.throws(() => savedContext.load('guest', f.command), /SESSION_CLOSED/);
    await assert.rejects(adapter.run({}), /RUN_ONCE/);
    // Each pinned input was read twice in preparation, once at admission.
    for (const file of [f.files.own, ...Object.keys(f.options.historical)])
      assert.equal(f.reads.filter(p => p === file).length, 3);

    for (const phase of ['before', 'queued']) for (const name of ['own', 'historical', 'native', 'authority', 'client', 'guest']) {
      for (const kind of ['missing', 'corrupt']) {
        const f = fixture();
        const change = () => kind === 'missing' ? fs.unlinkSync(f.files[name]) : fs.writeFileSync(f.files[name], 'corrupt');
        if (phase === 'before') change();
        else {const acquire = f.queueOptions.acquire; f.queueOptions.acquire = (...args) => {change(); return acquire(...args);};}
        // A stale successful receipt never authorizes missing/corrupt bytes.
        fs.writeFileSync(path.join(path.dirname(f.files.own), 'success.json'), '{"verified":true}');
        const adapter = create(f.options);
        await assert.rejects(adapter.run({queueOptions: f.queueOptions, consume: f.consume}), /ENOENT|INPUT_DRIFT/);
        assert.equal(adapter.state(), 'failed'); assert.equal(f.counts().consumed, 0);
        assert.equal(f.counts().releases, phase === 'queued' ? 1 : 0);
      }
    }
    // Callback closure revokes APIs even while the queue is still settling.
    {
      const f = fixture(), adapter = create(f.options); let context;
      await adapter.run({queueOptions: f.queueOptions, consume(value) {context = value; return 42;},
        admission: async (options, enter) => {
          const value = await withAdmission(options, enter);
          assert.throws(() => context.bytes('guest'), /SESSION_CLOSED/);
          assert.throws(() => context.load('authority', f.files.authority), /SESSION_CLOSED/);
          return value;
        }});
      assert.equal(f.counts().releases, 1);
    }
    for (const phase of ['consumer', 'postqueue-storage']) {
      const f = fixture(); let context;
      let refuse = false;
      const options = {...f.options, guard() {if (refuse) throw Error('SYNTHETIC_STORAGE_REFUSED');}};
      const tested = create(options);
      if (phase === 'postqueue-storage') {
        const acquire = f.queueOptions.acquire;
        f.queueOptions.acquire = (...args) => {refuse = true; return acquire(...args);};
      }
      await assert.rejects(tested.run({queueOptions: f.queueOptions, consume(value) {
        context = value; throw Error('CONSUMER_FAILURE');
      }}), /CONSUMER_FAILURE|SYNTHETIC_STORAGE_REFUSED/);
      assert.equal(tested.state(), 'failed'); assert.equal(f.counts().releases, 1);
      if (context) assert.throws(() => context.bytes('guest'), /SESSION_CLOSED/);
    }
    for (const defect of ['preparation', 'source', 'missing-role', 'storage', 'admission']) {
      const f = fixture();
      if (defect === 'preparation') f.options.reconstruct = () => {throw Error('PREPARATION_ERROR');};
      if (defect === 'source') f.sources.get(f.files.native).fill(0);
      if (defect === 'missing-role') f.roles.native = [path.join(root, 'absent')];
      if (defect === 'storage') f.options.guard = () => {throw Error('STORAGE_REFUSED');};
      if (defect === 'admission') f.queueOptions.diskGuard = () => {throw Error('ADMISSION_REFUSED');};
      const adapter = create(f.options);
      await assert.rejects(adapter.run({queueOptions: f.queueOptions, consume: f.consume}),
        /PREPARATION_ERROR|RECOVERY_DRIFT|ROLE_INPUT_MISSING|STORAGE_REFUSED|ADMISSION_REFUSED/);
      assert.equal(f.counts().consumed, 0); assert.equal(adapter.state(), 'failed');
    }
    // Verify read-only admission: no process/reconstruction/publication helpers.
    {
      const f = fixture(); let before;
      const acquire = f.queueOptions.acquire;
      f.queueOptions.acquire = (...args) => {before = f.counts().reconstructions; return acquire(...args);};
      const write = fs.writeFileSync, exec = cp.execFileSync;
      const adapter = create(f.options);
      await adapter.run({queueOptions: f.queueOptions, admission: async (opts, enter) => withAdmission(opts, async allocation => {
        fs.writeFileSync = cp.execFileSync = () => {throw Error('POSTQUEUE_EFFECT');};
        try {return await enter(allocation);} finally {fs.writeFileSync = write; cp.execFileSync = exec;}
      }), consume: f.consume});
      assert.equal(f.counts().reconstructions, before);
    }
    for (const mode of ['repeat', 'swallowed', 'no-entry', 'cancelled', 'timeout']) {
      const f = fixture(), adapter = create(f.options);
      const admission = async (options, enter) => {
        if (mode === 'cancelled') return {status: 'cancelled', exit: 130};
        if (mode === 'timeout') return {status: 'queue-timeout', exit: 75};
        if (mode === 'no-entry') return 42;
        await withAdmission(options, enter);
        if (mode === 'swallowed') {try {await enter({});} catch {return 42;}}
        return enter({});
      };
      const promise = adapter.run({queueOptions: f.queueOptions, admission, consume: f.consume});
      if (['cancelled', 'timeout'].includes(mode)) {await promise; assert.equal(f.counts().consumed, 0);}
      else {await assert.rejects(promise, /QUEUE_ENTRY_ONCE|ADMISSION_PROTOCOL/); assert(f.counts().consumed <= 1);}
    }
    console.log(JSON.stringify({fixtures: checks, finiteChildren: children, allChildrenClosed: true, emulatorLocks: 0, passed: true}));
  } finally {fs.rmSync(root, {recursive: true, force: true});}
}
main().catch(error => {console.error(error); process.exitCode = 1;});

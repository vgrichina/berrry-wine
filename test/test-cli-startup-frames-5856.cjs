'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { PNG } = require('pngjs');
const { startControlSession } = require('./control-session.js');
const { createStartupFrames } = require('../tools/cli-startup-frames.cjs');

// Finite authored controller peer, with real framed replies and changing PNGs.
// No original executable, emulator or retained run dependency.
const peer = `
const fs=require('fs'),{PNG}=require('pngjs'),rl=require('readline');
let active=0,sequence=0;
rl.createInterface({input:process.stdin}).on('line',async line=>{
 const cmd=JSON.parse(line);if(cmd.action!=='png')throw Error('unexpected action');
 if(++active!==1)throw Error('overlapping capture requests');
 const n=sequence++; await new Promise(r=>setTimeout(r,Number(process.argv[1])));
 const png=new PNG({width:8,height:8});for(let i=0;i<png.data.length;i+=4){png.data[i]=n*31;png.data[i+1]=255-n*17;png.data[i+3]=255;}
 const bytes=PNG.sync.write(png);fs.writeFileSync(cmd.path,bytes);active--;
 console.log('[ctl] '+JSON.stringify({id:cmd.id,ok:true,value:{batch:10+n*7,frozen:false,path:cmd.path,bytes:bytes.length}}));
});
`;

async function main() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-startup-5856-'));
  let cases = 0;
  try {
    async function runPeer(name, latency, configure, verify) {
      const session = startControlSession(['-e', peer, String(latency)], {
        ackTimeoutMs: 2000, outputTailBytes: 8192, maxLineBytes: 8192,
      });
      const closed = once(session.child, 'close');
      const requests = [];
      const options = { directory: path.join(base, name), deadline: Date.now() + 3000,
        count: 4, intervalMs: 80, durationMs: 800, maxFrameBytes: 1024,
        send: command => { requests.push(command); return session.send(command); } };
      const extra = configure?.(options, requests) || {};
      const sampler = createStartupFrames(options);
      let result;
      try {
        result = await sampler.run();
        // Join delayed replies before ending the authored writer's stdin.
        await delay(latency + 30);
        session.child.stdin.end();
        const [code, signal] = await closed;
        assert.equal(code, 0); assert.equal(signal, null);
        assert(session.child.stdout.readableEnded && session.child.stderr.readableEnded);
        await verify(result, requests, sampler, extra);
        await assert.rejects(sampler.run(), /already started/);
        sampler.cleanup();
        cases++;
      } finally {
        if (session.child.exitCode === null) { session.child.kill('SIGTERM'); await closed; }
      }
    }
    await runPeer('changing', 2, null, (r, requests) => {
      assert(r.pass, r.error); assert.equal(requests.length, 4);
      assert.deepEqual(r.rows.map(x => x.captureBatch), [10,17,24,31]);
      assert.deepEqual(r.rows.map(x => PNG.sync.read(fs.readFileSync(x.path)).data[0]), [0,31,62,93]);
      for (const row of r.rows) {
        assert(row.receiveMs >= row.requestMs && row.fileMtimeNs && row.receivedAt && row.requestedAt);
        assert.equal(row.late, false);
      }
    });
    await runPeer('slow', 190, null, (r, requests) => {
      assert(r.pass, r.error); assert(requests.length < 4);
      assert(r.rows.some(x => x.status === 'missed'));
      assert.deepEqual(r.rows.filter(x => x.status === 'captured').map(x => x.captureBatch), [10,17,24]);
      assert.equal(fs.readdirSync(path.join(base, 'slow')).length, requests.length);
    });
    await runPeer('cancel', 150, options => {
      const controller = new AbortController(); options.signal = controller.signal;
      const send = options.send;
      options.send = command => { const p = send(command); setTimeout(() => controller.abort(), 20); return p; };
    }, (r, requests, sampler) => {
      assert(!r.pass); assert.match(r.error, /cancelled/); assert.equal(requests.length, 1);
      assert.equal(r.rows[0].late, true); assert.equal(sampler.inFlight, false);
      assert.equal(fs.readdirSync(path.join(base, 'cancel')).length, 1);
    });
    await runPeer('deadline', 180, options => { options.durationMs = 100; options.count = 2; }, (r, requests) => {
      assert(!r.pass); assert.match(r.error, /fixed deadline/); assert.equal(requests.length, 1);
      assert.equal(r.rows[0].late, true);
    });
    await runPeer('io-failure', 1, options => {
      const send = options.send;
      options.send = async command => { const reply = await send(command); fs.unlinkSync(command.path); return reply; };
    }, (r, requests) => {
      assert(!r.pass); assert.match(r.error, /ENOENT/); assert.equal(requests.length, 1);
    });
    await runPeer('scope-terminal', 1, options => {
      let terminal = null; options.scopeError = () => terminal;
      const send = options.send;
      options.send = async command => { const r = await send(command); terminal = Error('guest terminal'); return r; };
    }, (r, requests) => { assert(!r.pass); assert.match(r.error, /guest terminal/); assert.equal(requests.length, 1); });
    await runPeer('frame-stop', 1, options => {
      let callbacks = 0;
      options.onFrame = async row => {
        assert(Object.isFrozen(row)); assert.equal(row.status, 'captured');
        assert.equal(PNG.sync.read(fs.readFileSync(row.path)).data[0], callbacks * 31);
        callbacks++; await delay(10); return callbacks === 2;
      };
    }, (r, requests) => {
      assert(r.pass, r.error); assert.equal(r.stopped, true); assert.equal(requests.length, 2);
      assert.equal(fs.readdirSync(path.join(base, 'frame-stop')).length, 2);
    });
    await runPeer('frame-cancel', 1, options => {
      const controller = new AbortController(); options.signal = controller.signal;
      options.onFrame = () => { controller.abort(); return true; };
    }, (r, requests) => { assert(!r.pass); assert.match(r.error, /cancelled/); assert.equal(requests.length, 1); });
    await runPeer('frame-reject', 1, options => {
      options.onFrame = () => { throw Error('mismatched frame'); };
    }, (r, requests) => { assert(!r.pass); assert.match(r.error, /mismatched frame/); assert.equal(requests.length, 1); });
    const sentinel = path.join(base, 'occupied'); fs.mkdirSync(sentinel); fs.writeFileSync(path.join(sentinel, 'keep'), 'foreign');
    assert.throws(() => createStartupFrames({ send() { throw Error('contact'); }, directory: sentinel, deadline: Date.now()+1000 }), /EEXIST/);
    assert.equal(fs.readFileSync(path.join(sentinel, 'keep'), 'utf8'), 'foreign'); cases++;
    const aborted = new AbortController(); aborted.abort(); let calls = 0;
    const sampler = createStartupFrames({ directory: path.join(base, 'pre-cancel'), deadline: Date.now()+1000,
      signal: aborted.signal, send() { calls++; } });
    assert.equal((await sampler.run()).pass, false); assert.equal(calls, 0);
    assert.deepEqual(fs.readdirSync(path.join(base, 'pre-cancel')), []); cases++;
    assert.throws(() => createStartupFrames({send(){}, directory:path.join(base,'oversize'),deadline:Date.now()+1000,maxFrameBytes:2000000}), /envelope/);
    assert(!fs.existsSync(path.join(base,'oversize'))); cases++;
    console.log('PASS startup frames: ' + cases + ' finite cases; changing PNG/order, missed cadence, no overlap, late replies, deadline, I/O, cancellation, owned cleanup');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

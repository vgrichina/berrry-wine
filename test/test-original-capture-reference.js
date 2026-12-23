'use strict';
// Authored lossless fixtures, no guest/game or retained run dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const {PNG} = require('pngjs');
const {setTimeout: delay} = require('node:timers/promises');
const {createOriginalCaptureStore, MAX_BYTES} = require('../tools/original-capture-reference.cjs');
const {runControlled} = require('../tools/bounded-control-driver.cjs');
const {runQueuedControlled, createQueueClient} = require('../tools/bounded-control-queue.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const url = b => 'data:image/png;base64,' + b.toString('base64');
function fixture(seed = 12345678) {
  const data = Buffer.alloc(640 * 480 * 4); let s = seed;
  for (let i = 0; i < data.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; data[i] = s & 255; }
  return PNG.sync.write({width:640, height:480, data});
}
if (process.argv[2] === 'fixture') {
  const directory = process.argv[3];
  const store = createOriginalCaptureStore({directory, maxTotalBytes:16 * 1024 ** 2, reserve() {}});
  require('node:readline').createInterface({input:process.stdin}).on('line', line => {
    const q = JSON.parse(line);
    if (q.action === 'quit') { console.log('[ctl] ' + JSON.stringify({id:q.id, ok:true, value:{quitting:true}})); return; }
    try { console.log('[ctl] ' + JSON.stringify({id:q.id, ok:true, value:store.persist({name:q.name, dataURL:url(fixture(12345678 + (q.index || 0)))})})); }
    catch (e) { console.log('[ctl] ' + JSON.stringify({id:q.id, ok:false, error:String(e)})); }
  });
} else (async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'original-capture-reference-'));
  try {
    const bytes = fixture(); assert(bytes.length * 8 > 8388608);
    let index = 0;
    function store(options = {}) {
      return createOriginalCaptureStore({directory:path.join(root, 'unit-' + index++),
        maxTotalBytes:16 * 1024 ** 2, reserve() {}, ...options});
    }
    const events = [], originalOpen = fs.openSync, originalSync = fs.fsyncSync;
    const opened = new Map();
    fs.openSync = function(file, ...args) { const fd = originalOpen.call(fs, file, ...args); opened.set(fd, file); return fd; };
    fs.fsyncSync = function(fd) { originalSync.call(fs, fd); events.push(opened.get(fd)); };
    let ref;
    try { ref = store().persist({name:'one.png', dataURL:url(bytes)}); }
    finally { fs.openSync = originalOpen; fs.fsyncSync = originalSync; }
    assert(events.includes(ref.file));
    assert(events.lastIndexOf(path.dirname(ref.file)) > events.indexOf(ref.file), 'PNG then directory durable before return');
    assert.deepEqual(fs.readFileSync(ref.file), bytes);
    assert.equal(ref.sha256, sha(bytes));
    assert.equal(ref.width,640); assert.equal(ref.height,480);
    for (const bad of ['', '../escape.png', '/escape.png', 'a/b.png', 'a\\b.png', 'a\0.png', 'a'.repeat(100)+'.png']) {
      const s = store(); assert.throws(() => s.persist({name:bad,dataURL:url(bytes)}), /basename/);
      assert.throws(() => s.persist({name:'later.png',dataURL:url(bytes)}), /basename/, 'failure latches');
    }
    for (const bad of ['bad', url(Buffer.alloc(10)), url(bytes.subarray(0,-1)), url(Buffer.concat([bytes,Buffer.from('x')])),
      url(Buffer.alloc(MAX_BYTES+1)), url(bytes)+' ', url(bytes).slice(0,-1)+'!']) {
      const s = store(); assert.throws(() => s.persist({name:'bad.png',dataURL:bad}));
    }
    const crc = Buffer.from(bytes); crc[29] ^= 1;
    assert.throws(() => store().persist({name:'bad.png',dataURL:url(crc)}));
    const dimensions = Buffer.from(bytes); dimensions.writeUInt32BE(801,16);
    assert.throws(() => store().persist({name:'bad.png',dataURL:url(dimensions)}), /dimensions/);
    for (const n of [NaN, Infinity, 0, -1, 1.5]) assert.throws(() => store({maxTotalBytes:n}));
    assert.throws(() => store({maxTotalBytes:bytes.length-1}).persist({name:'cap.png',dataURL:url(bytes)}), /total byte limit/);
    const cumulative = store({maxTotalBytes:bytes.length}); cumulative.persist({name:'one.png',dataURL:url(bytes)});
    assert.throws(() => cumulative.persist({name:'two.png',dataURL:url(bytes)}), /total byte limit/);
    const collision = store(); const first = collision.persist({name:'one.png',dataURL:url(bytes)});
    assert.throws(() => collision.persist({name:'one.png',dataURL:url(bytes)}), /EEXIST/);
    assert.deepEqual(fs.readFileSync(first.file),bytes);
    assert.throws(() => createOriginalCaptureStore({directory:path.dirname(first.file),maxTotalBytes:1,reserve(){}}), /EEXIST/);
    const alias = path.join(root,'alias'); fs.symlinkSync(path.dirname(first.file),alias);
    assert.throws(() => store({directory:path.join(alias,'child')}), /real absolute/);
    const replacedPath = path.join(root,'replace'), replaced = store({directory:replacedPath});
    fs.renameSync(replacedPath,replacedPath+'-old'); fs.symlinkSync(path.dirname(first.file),replacedPath);
    assert.throws(() => replaced.persist({name:'escape.png',dataURL:url(bytes)}), /directory changed/);
    assert(!fs.existsSync(path.join(path.dirname(first.file),'escape.png')));
    const reserveFailure = store({reserve(n) { if(n>4096) throw Error('output cap'); }});
    assert.throws(() => reserveFailure.persist({name:'cap.png',dataURL:url(bytes)}), /output cap/);
    const failurePath=path.join(root,'fsync-failure'), syncFailure=store({directory:failurePath});
    fs.fsyncSync = () => { throw Error('fsync fault'); };
    try { assert.throws(() => syncFailure.persist({name:'bad.png',dataURL:url(bytes)}), /fsync fault/); }
    finally { fs.fsyncSync = originalSync; }
    assert.throws(() => syncFailure.persist({name:'later.png',dataURL:url(bytes)}), /fsync fault/);

    // Real bounded controller, exact queue archive and durable separate originals.
    const queueDirectory=path.join(root,'queue'), logDirectory=path.join(root,'logs');
    const running=runQueuedControlled({queueDirectory,directory:logDirectory,
      args:[__filename,'fixture',path.join(root,'captures')], timeoutMs:30000,
      ackTimeoutMs:5000,graceMs:100,maxReplyBytes:8192,maxLogBytes:8388608,
      completedExchangeArchive:true,pollMs:5});
    while(!fs.existsSync(path.join(queueDirectory,'ready.json'))) await delay(5);
    const client=createQueueClient(queueDirectory,{timeoutMs:5000,pollMs:5});
    const refs=[];
    for(let n=0;n<8;n++) refs.push(await client.send({action:'canvas',name:'capture-'+n+'.png',index:n}));
    await client.finish(); const report=await running; assert(report.pass,report.error);
    const raw=zlib.gunzipSync(fs.readFileSync(path.join(logDirectory,'stdout.gz')));
    assert(raw.length<8192); assert.equal(report.pipes.find(p=>p.name==='stdout').bytes,raw.length);
    assert(!raw.includes(Buffer.from('data:image')));
    const history=fs.readFileSync(path.join(queueDirectory,'completed-exchanges.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(history.length,8);
    for(let n=0;n<8;n++) {
      const r=refs[n], expected=fixture(12345678+n); assert.deepEqual(JSON.parse(history[n].responseJSON).value,r);
      assert.equal(JSON.parse(history[n].requestJSON).command.name,'capture-'+n+'.png');
      assert.deepEqual(fs.readFileSync(r.file),expected); assert.equal(r.bytes,expected.length); assert.equal(r.sha256,sha(expected));
    }
    // Failure is a negative ACK, never a partial successful reference.
    const negative=await runControlled({args:[__filename,'fixture',path.join(root,'negative')],
      directory:path.join(root,'negative-logs'),timeoutMs:10000,ackTimeoutMs:2000,graceMs:100,
      maxReplyBytes:8192,maxLogBytes:8388608},async ({send}) => send({name:'../escape.png'}));
    assert(!negative.pass); assert(!negative.quitAcknowledged);
    assert(!fs.existsSync(path.join(root,'escape.png')));
    // The production stdout guard still rejects crossing exactly the OLD cap.
    const flood=await runControlled({args:['-e',"process.stdout.write('x'.repeat(8388609));setInterval(()=>{},1000)"],
      directory:path.join(root,'flood'),timeoutMs:10000,graceMs:100,
      maxReplyBytes:16777216,maxLogBytes:8388608},()=>new Promise(()=>{}));
    assert(!flood.pass); assert.match(flood.error,/stdout log input limit/);
    const aggregateOriginalBytes=refs.reduce((sum,r)=>sum+r.bytes,0);
    assert(aggregateOriginalBytes>8388608); assert.equal(new Set(refs.map(r=>r.sha256)).size,8);
    console.log(JSON.stringify({pass:true,aggregateOriginalBytes,stdoutBytes:raw.length,
      captures:refs.length,oldStdoutCap:8388608,guardStillEnforced:true}));
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
})().catch(error => {console.error(error);process.exitCode=1;});

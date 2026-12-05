'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {fork} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');
const {publishResponse, createResponseClient} = require('../tools/control-file-channel.cjs');

if (process.argv[2] === 'legacy') {
  const file = path.join(process.argv[3], '118.json');
  fs.writeFileSync(file, '{"ok":true,"id":"118",');
  process.send('partial');
  process.once('message', () => {
    fs.appendFileSync(file, '"value":{"queued":true,"batch":22331}}');
    process.disconnect();
  });
} else if (process.argv[2] === 'session') {
  const original = fs.writeSync, sleeper = new Int32Array(new SharedArrayBuffer(4));
  fs.writeSync = (fd, bytes, offset, length) => {
    const n = original(fd, bytes, offset, Math.min(17, length));
    Atomics.wait(sleeper, 0, 0, 2);
    return n;
  };
  const {startControlSession} = require('./control-session.js');
  // Ordinary child process only: deliberately split the JSON line across writes.
  const fixture = `process.stdin.once('data', b => {
    const id=JSON.parse(b).id, s='[ctl] '+JSON.stringify({id,ok:true,value:'x'.repeat(2048)})+'\\n';
    process.stdout.write(s.slice(0,25));
    setTimeout(()=>process.stdout.write(s.slice(25),()=>process.exit(0)),40);
  });`;
  const expected = process.argv[4];
  const session = startControlSession(['-e', fixture], {responseDirectory:process.argv[3], ackTimeoutMs:expected === 'deadline' ? 100 : 2000});
  session.send({action:'fixture'}).then(async value => {
    assert(!expected, 'expected terminal failure');
    assert.equal(value.length,2048); await session.exited;
    process.send('complete'); process.disconnect();
  }).catch(async e => {
    if (expected) {
      assert.equal(e.code, expected === 'deadline' ? 'CONTROL_ACK_TIMEOUT' : 'EEXIST');
      await assert.rejects(session.send({action:'must-not-replay'}), error => error === e);
      await session.exited; process.send('terminal'); process.disconnect();
    } else { console.error(e); session.child.kill(); process.exitCode=1; process.disconnect(); }
  });
} else {
  (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'control-file-'));
    const children = [];
    function child(role, subdir, scenario) {
      const c = fork(__filename, [role, subdir, ...(scenario ? [scenario] : [])], {stdio:['ignore','inherit','inherit','ipc']});
      c.done = new Promise((resolve,reject) => {
        c.once('error',reject); c.once('exit',(code,signal)=>code===0?resolve():reject(Error(`${role} exit ${code}/${signal}`)));
      });
      children.push(c); return c;
    }
    function folder(name) { const p=path.join(dir,name); fs.mkdirSync(p); return p; }
    const client = (p, options={}) => createResponseClient(p,{timeoutMs:1000,pollMs:2,...options});
    try {
      const old = folder('legacy'), writer = child('legacy',old);
      await new Promise(resolve=>writer.once('message',resolve));
      // Exact former exists-then-parse behavior fails at the forced partial point.
      assert(fs.existsSync(path.join(old,'118.json')));
      assert.throws(()=>JSON.parse(fs.readFileSync(path.join(old,'118.json'))),SyntaxError);
      writer.send('finish'); await writer.done;
      assert.equal(JSON.parse(fs.readFileSync(path.join(old,'118.json'))).value.batch,22331);
      console.log('PASS deterministic old partial ACK failure reproduced; later final valid');

      const fixed = folder('fixed'), session = child('session',fixed);
      let sawPending=false;
      const watch=setInterval(()=>{sawPending ||= fs.readdirSync(fixed).some(n=>n.endsWith('.pending'));},2);
      try {
        const ack=await client(fixed,{timeoutMs:2000}).wait('ctl-1');
        assert.equal(ack.value,'x'.repeat(2048)); await session.done; assert(sawPending);
      } finally {clearInterval(watch);}
      assert.throws(()=>publishResponse(fixed,{id:'ctl-1',ok:true}),{code:'EEXIST'});
      assert(!fs.readdirSync(fixed).some(n=>n.endsWith('.pending')));
      console.log('PASS maintained control session fragmented stdout + delayed 17-byte atomic writes / polling reader');
      const duplicate=folder('session-duplicate');publishResponse(duplicate,{id:'ctl-1',ok:true,value:'prior'});
      await child('session',duplicate,'duplicate').done;
      assert.equal(JSON.parse(fs.readFileSync(path.join(duplicate,'ctl-1.json'))).value,'prior');
      await child('session',folder('session-deadline'),'deadline').done;
      console.log('PASS maintained session publication failure and ACK deadline remain terminal; no resend');

      const bad=folder('malformed'), malformed=client(bad);
      fs.writeFileSync(path.join(bad,'bad.json'),'{');
      await assert.rejects(malformed.wait('bad'),SyntaxError);
      publishResponse(bad,{id:'later',ok:true});
      await assert.rejects(malformed.wait('later'),SyntaxError); assert(malformed.closed);
      const wrong=folder('wrong');fs.writeFileSync(path.join(wrong,'id.json'),'{"id":"other","ok":true}');
      await assert.rejects(client(wrong).wait('id'),/ID mismatch/);
      const invalid=folder('invalid');fs.writeFileSync(path.join(invalid,'id.json'),'{"id":"id"}');
      await assert.rejects(client(invalid).wait('id'),/invalid control response/);
      const failed=folder('guest-failure');publishResponse(failed,{id:'id',ok:false,error:'real guest failure'});
      const guest=client(failed);await assert.rejects(guest.wait('id'),/real guest failure/);assert(guest.closed);
      const absent=folder('timeout'), timeout=client(absent,{timeoutMs:20});
      await assert.rejects(timeout.wait('id'),{code:'CONTROL_ACK_TIMEOUT'});
      publishResponse(absent,{id:'id',ok:true});await assert.rejects(timeout.wait('id'),{code:'CONTROL_ACK_TIMEOUT'});
      const cancel=new AbortController(), cancelled=client(folder('cancel'),{signal:cancel.signal});
      const waiting=cancelled.wait('id');cancel.abort('owner stop');
      await assert.rejects(waiting,{code:'CONTROL_CANCELLED'});assert(cancelled.closed);
      const pre=new AbortController();pre.abort();
      await assert.rejects(client(fixed,{signal:pre.signal}).wait('ctl-1'),{code:'CONTROL_CANCELLED'});
      let scope=null;const scoped=client(folder('scope'),{scopeError:()=>scope});
      const scopedWait=scoped.wait('id');scope=Error('guest scope closed');
      await assert.rejects(scopedWait,/guest scope closed/);
      assert.throws(()=>createResponseClient(fixed),/finite positive/);
      console.log('PASS malformed-complete sticky; wrong ID/schema; guest failure; absolute timeout/late ACK; cancellation; scope closure');
    } finally {
      for(const c of children)if(c.exitCode===null)c.kill();
      await Promise.allSettled(children.map(c=>c.done));fs.rmSync(dir,{recursive:true,force:true});
    }
  })().catch(e=>{console.error(e);process.exitCode=1;});
}

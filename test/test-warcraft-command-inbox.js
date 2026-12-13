'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const atomic = require('../tools/atomic-command-publication.js');

if (process.argv[2] === 'fixture') {
  const [role, run, mode] = process.argv.slice(3);
  if (role === 'sender') {
    if (mode === 'legacy') atomic.publishJSONByRename = (file, value) => fs.writeFileSync(file, JSON.stringify(value), {flag:'wx'});
    const write = fs.writeFileSync;
    fs.writeFileSync = function(file, data, ...rest) {
      if (typeof file === 'number' || String(file).endsWith('/inbox/001.json')) {
        const fd = typeof file === 'number' ? file : fs.openSync(file, 'wx');
        const bytes = Buffer.from(data), middle = Math.floor(bytes.length / 2);
        fs.writeSync(fd, bytes.subarray(0, middle));
        process.send({partial:true});
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 350);
        fs.writeSync(fd, bytes.subarray(middle));
        if (typeof file !== 'number') fs.closeSync(fd);
        return;
      }
      return write.call(this, file, data, ...rest);
    };
    require('../tools/warcraft-command-inbox.cjs').sendCommand(run, '001', {action:'shot', name:'split-command'}, {timeoutMs:1500,pollMs:5})
      .then(reply => {process.send({reply}); process.disconnect();})
      .catch(error => {process.send({error:String(error)});process.disconnect();});
  } else {
    const {createReceiver} = require('../tools/warcraft-command-inbox.cjs');
    const receiver = createReceiver(run, {deadline:Date.now()+5000});
    let done = false, calls = 0, temporaryPolls = 0;
    process.on('message', () => {done=true;});
    (async()=>{
      process.send({ready:true});
      try {
        while (!done) {
          if (fs.readdirSync(run+'/inbox').some(n=>n.endsWith('.tmp'))) temporaryPolls++;
          await receiver.poll(async cmd => {calls++;return {action:cmd.action};});
          await new Promise(resolve=>setTimeout(resolve,5));
        }
        process.send({calls,temporaryPolls});
      } catch(error) {process.send({error:String(error),calls,temporaryPolls});}
      process.disconnect();
    })();
  }
} else {
  const {test} = require('node:test');
  const {sendCommand, createReceiver} = require('../tools/warcraft-command-inbox.cjs');
  function directory(t) {
    const run=fs.mkdtempSync(path.join(os.tmpdir(),'warcraft-inbox-'));
    fs.mkdirSync(run+'/inbox');fs.writeFileSync(run+'/limits.json',JSON.stringify({deadline:Date.now()/1000+120}));
    t.after(()=>fs.rmSync(run,{recursive:true,force:true}));return run;
  }
  function child(t,role,run,mode) {
    const p=fork(__filename,['fixture',role,run,mode],{stdio:['ignore','inherit','inherit','ipc']});
    const messages=[];p.on('message',m=>messages.push(m));
    t.after(()=>{if(p.exitCode===null)p.kill();});
    return {p,messages,exit:once(p,'exit')};
  }
  async function waitFor(child, predicate) {
    const end=Date.now()+5000;
    while(!child.messages.some(predicate)) {
      if(Date.now()>end)throw Error('finite fixture timeout '+JSON.stringify(child.messages));
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    return child.messages.find(predicate);
  }
  for (const mode of ['legacy','rename']) test('actual exported sender/receiver split filesystem publication '+mode, {timeout:10000}, async t=>{
    const run=directory(t),receiver=child(t,'receiver',run,mode);
    await waitFor(receiver,m=>m.ready);
    const sender=child(t,'sender',run,mode);await waitFor(sender,m=>m.partial);
    if(mode==='legacy') {
      const failure=await waitFor(receiver,m=>m.error);
      assert.match(failure.error,/JSON|Unexpected/);assert.equal(failure.calls,0);
      await sender.exit;
      assert.deepEqual(JSON.parse(fs.readFileSync(run+'/inbox/001.json')), {action:'shot',name:'split-command'});
      assert(!fs.existsSync(run+'/reply-001.json'));
      const evidence=JSON.parse(fs.readFileSync(run+'/inbox/001.json.read-failure.json'));
      assert(evidence.length < fs.statSync(run+'/inbox/001.json').size);
      console.log('OLD RACE RED: partial JSON read before acceptance; final later valid; no reply');
    } else {
      await waitFor(sender,m=>m.reply);await sender.exit;
      await new Promise(resolve=>setTimeout(resolve,100));receiver.p.send('stop');
      const result=await waitFor(receiver,m=>m.calls!==undefined);await receiver.exit;
      assert.equal(result.calls,1);assert(result.temporaryPolls>0);
      assert.equal(fs.readFileSync(run+'/commands.jsonl','utf8').trim().split('\n').length,1);
      let replay=0;await createReceiver(run,{deadline:Date.now()+1000}).poll(()=>replay++);assert.equal(replay,0);
      await assert.rejects(sendCommand(run,'001',{action:'other'}),/already completed/);
      assert(!fs.readdirSync(run+'/inbox').some(n=>n.endsWith('.tmp')||n.endsWith('.publishing')));
      console.log('NEW GREEN: split temporary ignored while polling; rename accepted exactly once; reply preserved');
    }
  });
  test('order, duplicate publication, malformed completed command and sticky failure',async t=>{
    const run=directory(t),publish=atomic.publishJSONByRename;
    publish(run+'/inbox/002.json',{n:2});publish(run+'/inbox/001.json',{n:1});
    assert.throws(()=>publish(run+'/inbox/001.json',{n:9}),/already published/);
    fs.writeFileSync(run+'/inbox/.003.json.partial.tmp','{');fs.writeFileSync(run+'/inbox/not-a-command.json','{');
    const receiver=createReceiver(run,{deadline:Date.now()+1000}),order=[];
    await receiver.poll(cmd=>order.push(cmd.n));await receiver.poll(cmd=>order.push(cmd.n));assert.deepEqual(order,[1,2]);
    fs.writeFileSync(run+'/inbox/003.json','{"invalid":');
    await assert.rejects(receiver.poll(()=>assert.fail()),SyntaxError);
    const evidence=JSON.parse(fs.readFileSync(run+'/inbox/003.json.read-failure.json'));
    assert.equal(Buffer.from(evidence.base64,'base64').toString(),'{"invalid":');
    fs.writeFileSync(run+'/inbox/003.json','{}');await assert.rejects(receiver.poll(()=>assert.fail()),SyntaxError);
  });
  test('cancellation and deadlines never replay an accepted command',async t=>{
    const run=directory(t),abort=new AbortController();abort.abort();
    await assert.rejects(sendCommand(run,'001',{}, {signal:abort.signal}),/cancelled/);assert.deepEqual(fs.readdirSync(run+'/inbox'),[]);
    const waiting=sendCommand(run,'001',{action:'pending'},{timeoutMs:500,pollMs:5});
    const receiver=createReceiver(run,{deadline:Date.now()+1000});
    await assert.rejects(receiver.poll(()=>{throw Error('action failed after acceptance');}),/action failed/);
    fs.writeFileSync(run+'/cancel-inbox','cancel');await assert.rejects(waiting,/cancelled/);
    fs.unlinkSync(run+'/cancel-inbox');
    assert.throws(()=>createReceiver(run,{deadline:Date.now()+1000}),/already accepted without reply/);
    await assert.rejects(sendCommand(run,'001',{}),/already published/);
    await assert.rejects(sendCommand(run,'002',{}, {timeoutMs:30,pollMs:5}),/deadline/);
    fs.writeFileSync(run+'/error.json','{}');await assert.rejects(sendCommand(run,'003',{}),/terminal/);
    const expired=directory(t);await assert.rejects(createReceiver(expired,{deadline:Date.now()-1}).poll(()=>assert.fail()),/deadline/);
    const cancelled=directory(t);fs.writeFileSync(cancelled+'/cancel-inbox','cancel');await assert.rejects(createReceiver(cancelled,{deadline:Date.now()+1000}).poll(()=>assert.fail()),/cancelled/);
  });
  test('ordinary quit reply remains observable after handler closes scope',async t=>{
    const run=directory(t),pending=sendCommand(run,'001',{action:'quit'},{pollMs:5});
    await createReceiver(run,{deadline:Date.now()+1000}).poll(()=>{
      fs.writeFileSync(run+'/closed.json','{}');return {ok:true};
    });
    assert.deepEqual((await pending).value,{ok:true});
  });
}

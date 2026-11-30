'use strict';
const assert = require('node:assert/strict');
const {deliver, prepareDelivery} = require('../tools/nfs3-current-browser-driving.cjs');

async function observerProtocol() {
  const {observedScope}=require('../tools/nfs3-current-browser-driving.cjs');
  const cp=require('node:child_process'),fs=require('node:fs');
  const stat=pid=>{try {const s=fs.readFileSync('/proc/'+pid+'/stat','utf8').split(') ').at(-1).split(' ');return {state:s[0],token:s[19]};}catch{return null;}};
  for(const fault of ['deadline','exit','identity','failure']) {
    const child=cp.spawn(process.execPath,['-e','process.stdin.resume()'],{stdio:['pipe','pipe','pipe']});
    child.stdout.resume();child.stderr.resume();
    const joined=new Promise(r=>child.once('close',(code,signal)=>r({code,signal,actualWait:true,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
    const token=stat(child.pid).token;
    let clock=0,external=null,cancels=0,contacts=0,approvals=0,down=0;
    const row={pid:child.pid,startToken:token,deadline:60000};
    const scope=observedScope({now:()=>clock,failure:()=>external,observer:()=>row,
      alive:r=>{const s=stat(r.pid);return s&&s.token===r.startToken&&!['Z','X'].includes(s.state);},
      cancel:()=>{cancels++;child.stdin.end();}});
    let release;const lateACK=new Promise(r=>release=r);
    const pending=scope.run(async()=>{contacts++;return lateACK;});
    const outcome=pending.then(value=>({value}),error=>({error}));
    await Promise.resolve();
    if(fault==='deadline')clock=60000;
    if(fault==='exit'){child.stdin.end();await joined;}
    if(fault==='identity')row.startToken='wrong';
    if(fault==='failure')external=Error('primary observer exit1');
    const {error:first}=await outcome;
    assert(first);release('late ACK');
    external=Error('later cleanup failure');
    for(const action of [()=>approvals++,()=>down++,()=>contacts++])
      await assert.rejects(scope.run(action),e=>e===first);
    assert.equal(cancels,1);assert.equal(contacts,1);assert.equal(approvals,0);assert.equal(down,0);
    child.stdin.end();const wait=await joined;
    assert(wait.actualWait&&wait.stdoutEOF&&wait.stderrEOF);
  }
  console.log('PASS observer deadline/actual exit/wrong PID identity/first failure closes while ACK pending; late ACK cannot approve, DOWN or contact; all real children actual wait and both EOFs');
}

async function startupProtocol() {
  const {observeStartup,reviewedSequence}=require('../tools/nfs3-current-browser-driving.cjs');
  let clock=0, calls=[], reviews=0;
  const gate={deadline:30000,maxObservations:3,now:()=>clock,
    capture:async i=>{calls.push('observe:'+i);return {name:'startup-'+i};},
    inspect:async(scene,i)=>({scene:scene.name,state:i<2?'loading':'drivable',observation:i<2?'Corvette loading':'cockpit road and MPH HUD'}),
    wait:async()=>{clock+=8000;}};
  const sequence={steps:['accelerate'],prepare:async()=>{calls.push('prepare');return {preparedAt:clock,finish:async()=>{}};},
    capture:async()=>({name:'action',at:clock}),review:async scene=>{reviews++;assert(clock===16000,'loading must finish before review');return {review:scene.name,observation:'current drivable HUD'};},act:async()=>calls.push('down')};
  await assert.rejects(reviewedSequence(sequence),/loading must finish/);
  assert.equal(reviews,1);calls=[];reviews=0;
  await reviewedSequence({...sequence,startup:()=>observeStartup(gate)});
  assert.deepEqual(calls,['observe:0','observe:1','observe:2','prepare','down']);assert.equal(reviews,1);
  for(const state of ['unknown','loading','wrong-image','late']){
    clock=0;let captures=0;
    await assert.rejects(observeStartup({...gate,maxObservations:2,capture:async i=>{captures++;return {name:'s'+i};},
      inspect:async scene=>{if(state==='late')clock=30001;return {scene:state==='wrong-image'?'old':scene.name,state:state==='late'?'drivable':state,observation:'explicit observation'};}}));
    assert.equal(captures,state==='loading'?2:1);
  }
  console.log('PASS old backend-only sequence FAIL before race; read-only loading observations precede all preparation/review/DOWN; UNKNOWN, exhaustion, wrong image and deadline close');
}

async function prove(api){
 let clock=0,order=[],joins=[];
 const options={steps:['accelerate','brake'],prepareAhead:true,now:()=>clock,
  prepare:async s=>{order.push('prepare:'+s);clock+=3800;return {preparedAt:clock,passiveAt:clock,finish:async()=>{if(!joins.includes(s))joins.push(s);}};},
  capture:async s=>{order.push('capture:'+s);return {name:s,at:clock};},
  review:async s=>{order.push('review:'+s.name);clock+=1000;return {review:s.name,observation:'fresh HUD'};},
  act:async s=>{order.push('DOWN:'+s);clock+=1400;}};
 await api.reviewedSequence(options);
 assert(order.indexOf('prepare:brake')<order.indexOf('DOWN:accelerate'),'brake preparation must precede accelerator DOWN');
 assert.deepEqual(order,['prepare:accelerate','prepare:brake','capture:accelerate','review:accelerate','DOWN:accelerate','capture:brake','review:brake','DOWN:brake']);
 assert.deepEqual(joins,['accelerate','brake']);
 for(const fault of ['expired','wrong-review','UNKNOWN','capture','prepare']){
  clock=0;order=[];joins=[];
  await assert.rejects(api.reviewedSequence({...options,
   prepare:async s=>{if(fault==='prepare'&&s==='brake')throw Error('prepare failed');return options.prepare(s);},
   capture:async s=>{if(fault==='capture')throw Error('capture failed');return options.capture(s);},
   review:async s=>{const r=await options.review(s);if(fault==='expired')clock+=45000;if(fault==='wrong-review')r.review='stale';return r;},
   act:async s=>{if(fault==='UNKNOWN')throw Error('UNKNOWN');return options.act(s);}
  }));
  assert(!order.includes('DOWN:brake'));assert.deepEqual(joins,fault==='prepare'?['accelerate']:['accelerate','brake']);
 }
 return {passed:true,oldFAILnewPASS:true,lease45000:true,closedFailures:5};
}

async function sequenceProtocol() {
  const {reviewedSequence} = require('../tools/nfs3-current-browser-driving.cjs');
  const steps = ['accelerate','brake','pause','continue'];
  let clock = 1000, calls = [], released = [];
  const options = {
    steps,
    async prepare(step) { calls.push('prepare:'+step); clock+=600; return {
      preparedAt:clock, async finish(){if(!released.includes(step))released.push(step);}
    }; },
    async capture(step) { calls.push('capture:'+step); return {name:step,at:clock}; },
    async review(scene) { calls.push('review:'+scene.name); clock+=100; return {review:scene.name,observation:'current '+scene.name}; },
    async act(step, prepared, scene, review) {
      calls.push('act:'+step);assert.equal(scene.name,step);assert.equal(review.review,scene.name);
      assert(clock-scene.at<15000);clock+=6000;await prepared.finish();return step;
    }
  };
  assert.deepEqual(await reviewedSequence(options),steps);
  assert.deepEqual(calls,steps.flatMap(s=>['prepare:'+s,'capture:'+s,'review:'+s,'act:'+s]));
  assert.deepEqual(released,steps);
  for(const fault of ['review','reuse','capture','action']) {
    calls=[];released=[];clock=1000;
    let captures=0;
    await assert.rejects(reviewedSequence({...options,
      async capture(step){captures++;if(fault==='capture')throw Error('capture failed');return {name:fault==='reuse'?'same':step,at:clock};},
      async review(scene){if(fault==='review')return {review:'old',observation:'old intent'};return {review:scene.name,observation:'current'};},
      async act(step,prepared){await prepared.finish();if(fault==='action')throw Error('UNKNOWN');clock+=6000;}
    }));
    assert.deepEqual(released,steps.slice(0,captures),'every started child finished; later actions never prepared');
    assert(captures<steps.length,'first failure stops the sequence');
  }
}

async function lifetimeAndCleanup(api = require('../tools/nfs3-current-browser-driving.cjs')) {
  let clock=0, order=[];
  const steps=['accelerate','brake','pause','continue'];
  await api.reviewedSequence({steps,
    async prepare(step) { const born=clock;order.push('prepare:'+step);return {preparedAt:born,finish:async()=>{}}; },
    async capture(step) { order.push('capture:'+step);return {name:step,at:clock}; },
    async review(scene) { clock+=14000;return {review:scene.name,observation:'current HUD'}; },
    async act(step,p) { assert(clock-p.preparedAt<45000,'passive child expired at unchanged 45s');clock+=2000; }
  });
  assert.equal(clock,64000);
  assert.deepEqual(order,steps.flatMap(s=>['prepare:'+s,'capture:'+s]));

}

async function cleanupProtocol(api = require('../tools/nfs3-current-browser-driving.cjs')) {
  // Failure injection uses real processes and close (both pipe EOFs), even
  // when the first child's nonzero status makes its finish reject.
  const cp=require('node:child_process');
  const waits=[],children=[],joins=[],primary=Error('primary review failure');
  const make=async fail=>api.prepareDelivery({prepare:async()=>{
    const child=cp.spawn(process.execPath,['-e','process.stdin.resume();process.stdin.on("end",()=>process.exit('+Number(fail)+'));'],{stdio:['pipe','pipe','pipe']});children.push(child);
    child.stdout.resume();child.stderr.resume();
    const joined=new Promise(r=>child.once('close',(code,signal)=>r({code,signal,actualWait:true,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
    joins.push(joined);
    return {arm:async()=>{throw Error('must not arm');},async finish(){child.stdin.end();const w=await joined;waits.push(w);assert.equal(w.code,0,'injected finish failure');return w;}};
  }});
  const timer=setTimeout(()=>children.forEach(c=>c.kill('SIGKILL')),5000);
  let error;
  try {
    await api.reviewedSequence({steps:[0,1],prepare:step=>make(step===0),
      capture:async step=>({name:String(step),at:Date.now()}),
      review:async scene=>{if(scene.name==='1')throw primary;return {review:scene.name,observation:'current'};},act:async()=>{}});
  } catch(e) {error=e;}
  finally {for(const c of children)c.stdin.end();}
  // Ensure the failing implementation's abandoned child is also reaped by
  // this test harness, without claiming it was joined by reviewedSequence.
  const harnessWaits=await Promise.all(joins);clearTimeout(timer);
  assert(harnessWaits.every(w=>w.stdoutEOF&&w.stderrEOF));
  assert.equal(error,primary,'cleanup preserves primary review error');
  assert.equal(waits.length,2,'every started release joined despite earlier failure');
  assert(waits.every(w=>w.actualWait&&w.stdoutEOF&&w.stderrEOF));
  assert.equal(error.cleanupErrors.length,1);
  const actionError=Error('primary UNKNOWN DOWN'),finishError=Error('release exit1');
  await assert.rejects(api.deliver({validate:async()=>{},
    arm:async()=>({fallback:Date.now()+5000,schedule:async()=>{},finish:async()=>{throw finishError;}}),
    down:async()=>{throw actionError;}}),e=>e===actionError&&e.cleanupErrors[0]===finishError);
  console.log('PASS unchanged 45s per-action passive lifetime across 64s sequence; injected finish failure preserves primary error and joins every real child with actual wait/EOF');
}

module.exports = {lifetimeAndCleanup, cleanupProtocol};

async function reviewedBoundary(oldOrder = false, fault = null, code = 38) {
  // Run the public graphics/native guard with a deterministic wall/monotonic
  // clock. The image is reviewed at age14800ms; passive connection costs600ms.
  const {createBrowserNativeInput} = require('../lib/browser-native-input.js');
  let clock = 1000, mono = 0, reviewedAt, down = 0, finished = 0, arms = 0;
  const instance = {}, memory = {buffer:new ArrayBuffer(4096)}, module = {};
  const win = {visible:true,wasm:instance,processId:7};
  const manager = {options:{memory,module},worker:{},ports:new Map()};
  const endpoint = {id:1,manager,options:{api:'glide'},closed:false}; manager.ports.set(1,endpoint);
  const bridge = {api:'glide',endpoint,device:{worker:true},workerEpoch:1,presenter:{win,layer:{canvas:{}}}};
  const renderer = {canvas:{},windows:{10:win},inputQueue:[],handleKeyDown(code) { this.inputQueue.push({hwnd:10,msg:0x100,wParam:code,lParam:1}); }};
  const wine = {instance,memory,_wasmModule:module,_processObject:{},running:true,guestWorker:{link:{}},renderer,processId:7,_renderWorkerManager:manager,hostCtx:{glideBridge:bridge}};
  const g = createBrowserNativeInput(wine,{now:()=>clock,monotonic:()=>mono,trusted:()=>true});
  const scene = [1,7,10,10,0,0,1,0,1,0];
  const observe = () => g.withActor(0,'check_input',()=>g.observe(scene)); observe();
  const owner = g.bind().owner;
  const finish = async () => { finished++; return {actualWait:true}; };
  const prepare = async () => { clock += 600; mono += 600; return {
    async arm() { arms++; return {fallback:clock+5000,schedule(){},finish}; }, finish
  }; };
  const options = {now:()=>clock,holdMs:1200,
    async validate() { assert(clock-reviewedAt<15000); },
    async down() {
      observe();
      if (fault==='owner') win.processId++;
      if (fault==='lease') bridge.workerEpoch++;
      if (fault==='stale') reviewedAt = clock-15001;
      if (fault==='producer') { clock+=251; mono+=251; }
      if (fault==='focus') g.withActor(0,'check_input',()=>g.observe([1,7,10,0,0,0,1,0,0,0]));
      const ticket = g.prepare({owner,nonce:'boundary',code,reviewed:true,reviewedAt,imageSHA256:'a'.repeat(64),mode:'game'});
      assert.equal(ticket.state,'PREPARED'); down++;
      renderer.handleKeyDown(code); const event=renderer.inputQueue.shift();
      const token=g.withActor(0,'check_input',()=>g.dequeued(event)); assert(token>0);
      const d=new DataView(memory.buffer); [10,0x100,code,1].forEach((n,i)=>d.setUint32(32+i*4,n,true));
      if (fault==='intent') { clock+=501; mono+=501; }
      assert.equal(g.withActor(0,'input_consumed',()=>g.consumed(token,1,32,2,1,[...scene,32])),1);
    }};
  let error;
  try {
    if (oldOrder) {
      reviewedAt=clock; clock+=14800; mono+=14800;
      await deliver({...options,arm:async()=> (await prepare()).arm()});
    } else {
      const delivery=await prepareDelivery({prepare,now:()=>clock});
      reviewedAt=clock; clock+=14800; mono+=14800;
      await delivery.deliver(options);
      await assert.rejects(delivery.deliver(options), /already used/);
    }
  } catch(e) { error=String(e); }
  return {oldOrder,fault,error,down,finished,arms};
}

async function releaseProtocol() {
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
  const http=require('node:http'),crypto=require('node:crypto');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'n3-release-'));
  const owner={name:'nfs3_demo'};
  for(const k of [...require('../tools/blood2-current-browser.cjs').CORE_FIELDS,'renderEndpoint','renderEndpointObject','renderWorkerObject','renderApi','renderBridgeObject','renderGeneration']) owner[k]='fixed-'+k;
  const server=http.createServer();server.listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  let up=0,liveOwner=owner,lastUp;
  const sockets=new Set();
  server.on('upgrade',(req,socket)=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));let buffer=Buffer.alloc(0);
    const accept=crypto.createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
    socket.on('data',chunk=>{buffer=Buffer.concat([buffer,chunk]);while(buffer.length>=2){
      const opcode=buffer[0]&15;let size=buffer[1]&127,offset=2;
      if(size===126){if(buffer.length<4)return;size=buffer.readUInt16BE(2);offset=4;}
      assert(size<65536);if(buffer.length<offset+4+size)return;
      const mask=buffer.subarray(offset,offset+4);offset+=4;const b=Buffer.from(buffer.subarray(offset,offset+size));
      for(let i=0;i<b.length;i++)b[i]^=mask[i%4];buffer=buffer.subarray(offset+size);
      if(opcode===8){socket.end(Buffer.from([0x88,0]));continue;}
      const v=JSON.parse(b);let result={};
    if(v.method==='Target.attachToTarget')result={sessionId:'fixed'};
    else if(v.method==='Runtime.evaluate')result={result:{value:v.params.expression.startsWith('runningApps[0].wine.renderer.peekKeyDownState(')?0:{apps:[{...liveOwner,running:true,stopped:false}]}}};
    else if(v.method==='Input.dispatchKeyEvent'){assert.equal(v.params.type,'keyUp');lastUp=v.params;up++;}
      const payload=Buffer.from(JSON.stringify({id:v.id,result})),head=Buffer.alloc(payload.length<126?2:4);head[0]=0x81;
      if(payload.length<126)head[1]=payload.length;else{head[1]=126;head.writeUInt16BE(payload.length,2);}
      socket.write(Buffer.concat([head,payload]));
    }});
  });
  try {
    for(const name of ['passive','scheduled','brake','controller-loss','wrong-owner','lease-change']) {
      const arm=name!=='passive',file=path.join(dir,name+'.json'),before=up;liveOwner=owner;
      const s=fs.readFileSync('/proc/'+process.pid+'/stat','utf8');
      fs.writeFileSync(file,JSON.stringify({name,pid:process.pid,startToken:s.slice(s.lastIndexOf(')')+2).split(' ')[19],url:'ws://127.0.0.1:'+server.address().port,targetId:'fixed',owner,keys:[name==='brake'?'ArrowDown':'ArrowUp']}));
      const child=cp.spawn(process.execPath,[path.resolve(__dirname,'../tools/nfs3-independent-release.cjs'),dir,file],{stdio:['pipe','pipe','pipe']});
      let stdout='',stderr='',lines=[],waiting,closed=false;
      child.stdout.on('data',b=>{stdout+=b;let i;while((i=stdout.indexOf('\n'))>=0){lines.push(JSON.parse(stdout.slice(0,i)));stdout=stdout.slice(i+1);waiting?.();}});
      child.stderr.on('data',b=>stderr+=b);
      const timer=setTimeout(()=>child.kill('SIGKILL'),6000);
      const wait=new Promise(r=>child.once('close',(code,signal)=>{closed=true;waiting?.();r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded});}));
      const next=async()=>{while(!lines.length){assert(!closed,'release child closed: '+stderr);await new Promise(r=>waiting=r);}waiting=null;return lines.shift();};
      assert((await next()).prepared); assert.equal(up,before,'passive preparation sends no input');
      if(arm){child.stdin.write('{"arm":true}\n');const receipt=await next();assert(receipt.armed);
        if(name==='wrong-owner')liveOwner={...owner,processObject:'replaced'};
        if(name==='lease-change')liveOwner={...owner,renderGeneration:'replaced'};
        if(name==='controller-loss')child.stdin.end();else child.stdin.write(JSON.stringify({at:receipt.at+100})+'\n');}
      else child.stdin.write('{"finish":true}\n');
      const refused=['wrong-owner','lease-change'].includes(name);
      const joined=await wait; clearTimeout(timer);assert.equal(joined.code,refused?1:0,stderr);assert(joined.stdoutEOF&&joined.stderrEOF);
      assert.equal(up-before,arm&&!refused?1:0);
      if(name==='brake')assert.deepEqual(lastUp,{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
      if(arm&&!refused)assert(JSON.parse(fs.readFileSync(path.join(dir,name+'-up.json'))).physicalUpObserved);
      if(refused)assert(fs.existsSync(path.join(dir,name+'-release-error.json')));
    }
  } finally { for(const s of sockets)s.destroy();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true}); }
}

(async () => {
  // The observed old ordering armed a 1750ms UP, then spent >1250ms reading
  // live owner identities, leaving no physical DOWN window. This is pre-effect.
  let oldClock = 0, oldDown = 0;
  const oldFallback = oldClock + 1750;
  oldClock += 1600;
  assert.throws(() => { assert(oldClock < oldFallback - 500); oldDown++; });
  assert.equal(oldDown, 0);

  let clock = 0, down = 0, finished = 0, scheduled, calls = [];
  const release = () => ({fallback: clock + 1750,
    schedule(at) { scheduled = at; calls.push('schedule'); },
    async finish() { finished++; calls.push('wait'); return {actualWait:true}; }});
  const result = await deliver({now: () => clock, holdMs: 700,
    async validate() { calls.push('validate'); clock += 1600; },
    async arm() { calls.push('arm'); return release(); },
    async down() { calls.push('down'); down++; clock += 20; }});
  assert.deepEqual(calls, ['validate', 'arm', 'schedule', 'down', 'wait']);
  assert.equal(result.downAt, 1600); assert.equal(scheduled, 2300);
  assert.equal(result.fallback, 3350); assert.equal(down, 1); assert.equal(finished, 1);

  let armed = 0;
  await assert.rejects(deliver({async validate() { throw Error('owner replaced'); },
    async arm() { armed++; }, async down() { down++; }}), /owner replaced/);
  assert.equal(armed, 0); assert.equal(down, 1);

  // Asynchronous deadline acceptance precedes all DOWN work. Capture failure
  // cannot skip scheduling, and a failed child join preserves that cause.
  const captureError = Error('capture failed'), joinError = Error('UP join failed');
  let accepted = false, joined = false;
  await assert.rejects(deliver({holdMs:1200,validate:async()=>{},
    arm:async()=>({fallback:Date.now()+5000,
      async schedule(at) { await new Promise(r=>setImmediate(r)); assert(at>Date.now()); accepted=true; },
      async finish() { joined=true; throw joinError; }}),
    async down() { assert(accepted); throw captureError; }}),
    e=>e===captureError&&e.cleanupErrors[0]===joinError);
  assert(joined);
  let refusedDown = false;
  await assert.rejects(deliver({validate:async()=>{},
    arm:async()=>({fallback:Date.now()+5000,schedule:async()=>{throw Error('schedule refused');},finish:async()=>{}}),
    down:async()=>{refusedDown=true;}}),/schedule refused/);
  assert.equal(refusedDown,false);

  await assert.rejects(deliver({now:()=>clock, validate:async()=>{}, arm:async()=>release(),
    down:async()=>{throw Error('UNKNOWN transport; caller closes scope');}}), /UNKNOWN transport/);
  assert.equal(finished, 2);

  await assert.rejects(deliver({now:()=>clock, validate:async()=>{},
    arm:async()=>({...release(),fallback:clock+100}), down:async()=>{down++;}}), /NOT_SENT/);
  assert.equal(down, 1); assert.equal(finished, 3);
  for (const holdMs of [0,49,1201,NaN,100.5]) await assert.rejects(deliver({holdMs}));
  const old=await reviewedBoundary(true),current=await reviewedBoundary();
  assert(old.error&&old.down===0&&old.finished===1,JSON.stringify(old));
  assert(!current.error&&current.down===1&&current.finished===1,JSON.stringify(current));
  const brake=await reviewedBoundary(false,null,40);
  assert(!brake.error&&brake.down===1&&brake.finished===1,JSON.stringify(brake));
  const negatives=[];
  for(const fault of ['stale','owner','lease','producer','focus','intent']) {
    const r=await reviewedBoundary(false,fault);negatives.push(r);
    assert(r.error&&r.finished===1,JSON.stringify(r));
    assert.equal(r.down,fault==='intent'?1:0,JSON.stringify(r));
  }
  let cancelled=0;
  const passive=await prepareDelivery({prepare:async()=>({arm(){throw Error('must not arm');},finish:async()=>cancelled++})});
  await assert.rejects(passive.deliver({validate:async()=>{throw Error('wrong owner');},down:async()=>{}}),/wrong owner/);
  assert.equal(cancelled,1);
  await releaseProtocol();
  await observerProtocol();
  await startupProtocol();
  await sequenceProtocol();
  await prove(require('../tools/nfs3-current-browser-driving.cjs'));
  await lifetimeAndCleanup();
  await cleanupProtocol();
  console.log('PASS independent current capture/review for all four gestures beyond one review lifetime; reused capture, wrong review, capture failure and UNKNOWN stop with all passive children finished');
  console.log(JSON.stringify({oldFAIL:old,newPASS:current,brakeNativePASS:brake,negatives,passiveCancelActualWait:true,independentChildProtocol:true}));
  console.log('PASS observed old no-DOWN failure; validation before independent arm preserves 700ms hold; owner replacement, UNKNOWN release wait and finite refusal');
})().catch(e=>{console.error(e);process.exitCode=1;});

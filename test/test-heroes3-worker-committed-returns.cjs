'use strict';
// Finite, authored emulator engineering fixtures. No game files or real input.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {createRequire} = require('node:module');
const {create} = require('../lib/heroes3-committed-returns');
const copy = x => JSON.parse(JSON.stringify(x));
let checks = 0;
async function test(label, fn) { await fn(); checks++; console.log('PASS ' + label); }
function mock() {
  let s = [0,0,0,0,0,0,0], rows = [], running = false;
  const calls = [];
  const e = {
    configure_committed_returns(token,a,b,on) {
      assert(!running); calls.push(['configure',token,a,b,on]);
      s = [0,0,0,0,s[4]+1,token>>>0,on?1:0]; rows=[];
    },
    committed_return_status(k) { assert(!running); calls.push(['status',k]); return s[k]; },
    committed_return_field(i,k) { assert(!running); calls.push(['field',i,k]); return rows[i][k]; },
    get_eip: () => 0x474850, get_yield_reason: () => 0,
    get_last_run_blocks: () => 2,
    run(steps) { running=true; calls.push(['run',steps]); running=false; event(); },
  };
  function event() {
    if (!s[6]) return;
    s[1]++;
    if (rows.length === 8) { s[2]++; s[3]|=4; return; }
    rows.push([s[1],s[4],s[5],9,1,0x480000,0x474850,0x510000-4,
      0x510000,0x10,0x20,0x30,0x40,0x50,0x88123400,2,3,50,0,0]); s[0]++;
  }
  return {e,calls,event,get s(){return s;},get rows(){return rows;}};
}
function local(endpoint=31) {
  const m=mock(); let ex=m.e;
  return {...m, m, o:create({getExports:()=>ex,endpoint,slot:0}), replace(e){ex=e;}};
}
// Evaluate the actual production Node Worker command queue with an inert
// parentPort and real library dependencies. Only bootstrap instance state is
// injected; commands, idle slice hook and retirement are authored production JS.
function workerRealm(e, endpoint=101) {
  const filename=path.resolve(__dirname,'../lib/guest-worker.js');
  const requireFromWorker=createRequire(filename), messages=[];
  let listener;
  const context={console,performance,setTimeout,clearTimeout,Atomics,SharedArrayBuffer,
    require(n) {
      if(n==='worker_threads') return {parentPort:{on(t,fn){listener=fn;},postMessage(m){messages.push(copy(m));}}};
      return requireFromWorker(n);
    }};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(filename,'utf8') + `
    globalThis.fixture = {
      install(ex,id) { instance={exports:ex}; endpointIdentity=id; workerSlot=0; },
      report() { return heroes3CommittedReturns?.report(); },
      replace(ex) { instance={exports:ex}; },
      pending(value) { threadSendWaits.rootSend=value; },
      barrier(p) { commandQueue=p; }
    };`, context, {filename});
  context.fixture.install(e,endpoint);
  let seq=0;
  return {fixture:context.fixture,messages,
    async send(msg) { const i=messages.length; await listener({...msg,seq:++seq}); return messages.slice(i).at(-1); },
    control(action, other={}) {return this.send({t:'heroes3CommittedReturns',endpointIdentity:endpoint,action,...other});}};
}
async function main() {
  await test('default off, fixed targets, ordered raw identity and repeated retained reads', () => {
    const f=local(); assert.equal(f.o.report().validity,'unarmed');assert.equal(f.calls.length,0);
    f.o.arm(); const arm=f.calls.find(c=>c[0]==='configure');assert.deepEqual(arm.slice(2),[0x474850,0x4748f7,1]);assert(arm[1]>0);
    f.m.event(); f.m.event(); f.m.rows[1][7]-=8;f.m.rows[1][8]-=8;f.m.rows[1][14]=0x88234500;
    const r=f.o.read(); assert.equal(r.records.length,2);assert.deepEqual(r.records,f.m.rows);
    assert.deepEqual(r.records[0].slice(3),[9,1,0x480000,0x474850,0x50fffc,0x510000,16,32,48,64,80,0x88123400,2,3,50,0,0]);
    assert.deepEqual(r.records.map(r=>r[0]),[1,2]); assert.deepEqual(r.statusBefore,r.statusAfter);
    assert.deepEqual(f.o.read().records,r.records); r.records[0][9]=99; assert.equal(f.o.report().records[0][9],16);
    assert.equal(f.calls.filter(c=>c[0]==='configure').length,1,'never drain/re-arm');
  });
  await test('overflow invalidates earlier records and never silently reconfigures', () => {
    const f=local();f.o.arm();f.m.event();assert.equal(f.o.read().records.length,1);
    for(let i=0;i<8;i++)f.m.event(); const r=f.o.read();assert.equal(r.validity,'invalid');assert.deepEqual(r.records,[]);
    assert.equal(r.statusAfter[2],1);assert.equal(r.statusAfter[3],4);assert.equal(f.calls.filter(c=>c[0]==='configure').length,1);
    assert.throws(()=>f.o.arm(),/already owned/);f.o.stop();assert.equal(f.m.s[6],0);
  });
  await test('all unsupported/invalid bits, loss, corrupt status and records fail closed', () => {
    for(const bit of [1,2,4,8,16,32,64]) {
      const f=local();f.o.arm();f.m.event();f.o.read();f.m.s[3]=bit;
      assert.equal(f.o.read().validity,'invalid');assert.deepEqual(f.o.report().records,[]);
    }
    for(const change of [m=>m.s[2]=1,m=>m.s[0]=9,m=>m.s[1]=2,
      m=>m.s[6]=0,m=>m.s[4]++,m=>m.s[5]++,m=>m.rows[0][0]=2,
      m=>m.rows[0][6]=0,m=>m.rows[0][19]=1,m=>m.rows[0][15]=NaN]) {
      const f=local();f.o.arm();f.m.event();change(f.m);assert.equal(f.o.read().validity,'invalid');
    }
  });
  await test('closing status required even on thrown field; mutation/replacement during read rejected', () => {
    for(const mode of ['throw','status','replace']) {
      const f=local();f.o.arm();f.m.event();const original=f.m.e.committed_return_field;
      f.m.e.committed_return_field=(i,k)=>{if(k===19){if(mode==='throw')throw Error('field-error');
        if(mode==='status')f.m.s[3]=32;else f.replace(mock().e);}return original(i,k);};
      f.calls.length=0;assert.equal(f.o.read().validity,'invalid');
      assert.equal(f.calls.filter(c=>c[0]==='status').length,14);
    }
  });
  await test('stop/dispose never disable foreign epoch or replacement; tokens survive consumer replacement', () => {
    for(const foreign of [false,true]) {
      const f=local();f.o.arm();const token=f.o.report().incarnation;
      const other=mock();other.e.configure_committed_returns(77,1,2,1);
      if(foreign)f.m.e.configure_committed_returns(77,1,2,1);else f.replace(other.e);
      const count=f.calls.length;f.o.dispose();assert.equal(f.calls.slice(count).filter(c=>c[0]==='configure').length,0);
      assert.equal((foreign?f.m:other).s[6],1);assert.throws(()=>f.o.arm(),/unavailable/);
      const n=mock(),o=create({getExports:()=>n.e,endpoint:31,slot:0});o.arm();assert.notEqual(o.report().incarnation,token);o.dispose();
    }
    const f=local();f.o.arm();f.m.event();f.o.stop();assert.equal(f.m.s[6],0);assert.equal(f.o.report().records.length,1);
    const token=f.o.report().incarnation;f.o.arm();assert.notEqual(f.o.report().incarnation,token);
    const g=local(32);g.o.arm();assert.notEqual(g.o.report().incarnation,f.o.report().incarnation);
  });
  await test('missing exports, occupied epoch, exhausted epoch and invalid endpoint refuse arming', () => {
    for(const name of ['configure_committed_returns','committed_return_status','committed_return_field']) {
      const f=local();delete f.m.e[name];assert.throws(()=>f.o.arm(),/unsupported/);assert.equal(f.calls.length,0);
    }
    const f=local();f.m.s[6]=1;assert.throws(()=>f.o.arm(),/already owned/);f.m.s[6]=0;f.m.s[4]=0xffffffff;assert.throws(()=>f.o.arm(),/exhausted/);
    for(const endpoint of [0,65536,NaN])assert.throws(()=>create({endpoint,slot:0}),/bounded/);
  });
  await test('actual Worker command path: default off, arm, unchanged budget, idle read and dedup', async () => {
    const m=mock(),w=workerRealm(m.e);
    await w.send({t:'slice',steps:17});assert.equal(m.calls.filter(c=>c[0]==='status').length,0);
    assert.match((await w.control('status')).message,/default off/);
    let reply=await w.control('arm');assert.equal(reply.t,'heroes3CommittedReturnsResult');assert.equal(reply.observation.active,true);
    m.calls.length=0;reply=await w.send({t:'slice',steps:19});assert.equal(reply.t,'sliceDone');assert.equal(reply.blocks,2);
    assert.deepEqual(m.calls[0],['run',19]);assert.equal(m.calls.filter(c=>c[0]==='status').length,14);
    assert.equal(w.fixture.report().records.length,1,'automatic idle hook reads without status command');
    reply=await w.control('status');assert.equal(reply.observation.records.length,1);
    assert.equal((await w.control('status')).observation.records.length,1);
    const n=m.calls.length;await w.control('status',{endpointIdentity:999});assert.equal(m.calls.length,n);
    w.fixture.pending({});assert.match((await w.control('status')).message,/unavailable/);w.fixture.pending(null);
    await w.control('stop');assert.equal(m.s[6],0);
  });
  await test('actual Worker replacement, arbitrary export/reset/load fences, and foreign ownership', async () => {
    for(const command of [{t:'callExport',name:'get_eip'},{t:'snapshotAdopt',snap:{globals:{},js:{}}},
      {t:'callExport',name:'load_pe',args:[0]},{t:'initGuestThread'}]) {
      const m=mock(),w=workerRealm(m.e);await w.control('arm');await w.send(command);
      assert.equal(w.fixture.report().validity,'invalid');assert.equal(m.s[6],0);
    }
    const m=mock(),w=workerRealm(m.e);await w.control('arm');const n=mock();n.e.configure_committed_returns(99,1,2,1);
    w.fixture.replace(n.e);await w.send({t:'slice',steps:2});assert.equal(w.fixture.report().validity,'invalid');
    await w.control('stop');assert.equal(n.s[6],1);
  });
  await test('retirement bypass invalidates immediately but waits for queue before export stop', async () => {
    const m=mock(),w=workerRealm(m.e);await w.control('arm');let release;
    w.fixture.barrier(new Promise(r=>release=r));const count=m.calls.length;
    const pending=w.send({t:'retireScopedLoaders',endpointIdentity:101});
    assert.equal(w.fixture.report().validity,'invalid');assert.equal(m.calls.length,count,'no unqueued exports');
    release();await pending;assert.equal(m.s[6],0);assert.match((await w.control('arm')).message,/unavailable/);
  });
  await production();
  console.log(checks+' committed-return Worker/readout groups PASS');
}

async function production() {
  await test('production module authored natural RET vs budget stop, overflow and reset/load', () => {
    const {MiniPe}=require('./helpers/mini-pe');
    const module=new WebAssembly.Module(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
    const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
    const host={memory};for(const i of WebAssembly.Module.imports(module))if(i.kind==='function')host[i.name]=()=>0;
    const e=new WebAssembly.Instance(module,{host}).exports;
    const pe=new MiniPe({imports:{}});pe.label('entry');pe.ret();const bytes=pe.build('entry');
    const mem=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer);
    mem.set(bytes,e.get_staging());assert.notEqual(e.load_pe(bytes.length),-1);
    const write=(a,b)=>{mem.set(b,e.guest_to_wasm(a));e.invalidate_code_range(a,b.length);};
    const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
    const target=0x474850,helper=0x480000,stack=0x510000;
    write(target-5,[0xe8,...le(helper-target)]);write(helper,[0xc3]);write(target,[0x40,0xeb,0xfe]);
    const seed=()=>{e.set_eip(target-5);e.set_esp(stack);e.set_eax(16);e.set_esi(0x88123400);e.set_edi(2);
      dv.setUint32(e.guest_to_wasm(stack+20),3,true);dv.setUint32(e.guest_to_wasm(stack+24),50,true);};
    const o=create({getExports:()=>e,endpoint:201,slot:0});
    seed();e.run(2);assert.equal(e.committed_return_status(0),0,'production disabled default');
    seed();o.arm();e.run(1);assert.equal(o.read().records.length,0,'CALL budget stop is not a return');
    e.run(1);let r=o.read();assert.equal(e.get_eip(),target);assert.equal(e.get_eax(),16,'target INC not executed');
    assert.equal(r.records.length,1);assert.deepEqual(r.records[0].slice(14,18),[0x88123400,2,3,50]);
    e.run(1);assert.equal(e.get_eax(),17);assert.equal(o.read().records.length,1,'target resume no duplicate transfer');
    for(let i=0;i<8;i++){seed();e.run(2);}r=o.read();assert.equal(r.validity,'invalid');assert.equal(r.statusAfter[2],1);assert.deepEqual(r.records,[]);
    o.stop();seed();o.arm();e.init_thread(0,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),0);
    assert.equal(o.read().validity,'invalid');o.stop();
    o.arm();mem.set(bytes,e.get_staging());checkLoadPeEntry(e.load_pe(bytes.length));assert.equal(o.read().validity,'invalid');o.dispose();
  });
}
main().catch(error=>{console.error(error);process.exitCode=1;});

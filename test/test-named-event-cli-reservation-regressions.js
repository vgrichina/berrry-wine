'use strict';
// Replay the historical scheduler fixtures with the new transport ABI and
// reservation expectation. The original diagnostic/evidence stays untouched.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Module = require('node:module');
// Historical old-ABI suite; not a standalone test (it slices the pre-e4cf85551
// wh.wait_single adapter), only the source this file rewrites and runs.
const file = path.join(__dirname, 'named-event-finite-single-suite.js');
let text = fs.readFileSync(file, 'utf8');
function replace(old, value) { assert(text.includes(old), old); text = text.replace(old, value); }
replace("cli.indexOf('    wh.wait_single = (handle, timeout) => {')", "cli.indexOf('    wh.wait_single = (handle, timeout, entry) => {')");
replace('broker.serveRpc(m.slot)', 'broker.serveRpc(m.slot,m.waitEntry)');
replace('const h=RPC.createWorkerImports', 'const built=RPC.createWorkerImports');
replace('{slot:0,getSyncMsgDepth:()=>0}).imports.host;', '{slot:0,getSyncMsgDepth:()=>0}); const h=built.imports.host;');
replace('waitHandle:d.handle,waitTimeout:d.timeout,', 'namedWaitSequence:built.getNamedWaitSequence(),waitHandle:d.handle,waitTimeout:d.timeout,');
replace("assert.equal(p.tm.checkMainYield(),true,'Reset before poll cancels manual signal');",
  "assert.equal(p.tm.checkMainYield(),false,'registered reservation survives Reset before poll');");
// Wait-any consumes validated ready objects in index order before it rejects
// an unsupported remote wait (2a3f3272b, Urban Chaos); wait-all with a named
// event still rejects without consuming anything.
replace(`  for(const timeout of [1,50,-1]){
    p.ctx.exports.get_sync_msg_depth=()=>1;
    assert.equal(p.h.wait_single(h,timeout),0xffffffff);
    p.ctx.exports.get_sync_msg_depth=()=>0;
    for(const all of [0,1])assert.equal(p.h.wait_multiple(2,70000,all,timeout),0xffffffff);
  }
  assert.equal(p.h.wait_single(h,-1),0xffffffff);
  assert.equal(p.h.wait_single(h,0),0);assert.equal(p.h.wait_single(local,0),0);`,
`  for(const timeout of [1,50,-1]){
    p.ctx.exports.get_sync_msg_depth=()=>1;
    assert.equal(p.h.wait_single(h,timeout),0xffffffff);
    p.ctx.exports.get_sync_msg_depth=()=>0;
    assert.equal(p.h.wait_multiple(2,70000,1,timeout),0xffffffff,'wait-all with a named event is unsupported');
  }
  // INFINITE from an ordinary frame acquires a set named event (msi.dll's
  // MsiFDIServer handshake); it no longer fails.
  assert.equal(p.h.wait_single(h,-1),0,'INFINITE acquires a set named event');
  p.h.set_event(h);
  assert.equal(p.h.wait_multiple(2,70000,0,50),0,'wait-any takes the ready local event first');
  assert.equal(p.h.wait_multiple(2,70000,0,50),1,'then the ready named event');
  assert.equal(p.h.wait_multiple(2,70000,0,50),0xffffffff,'nothing ready: remote wait-any is unsupported');
  assert.equal(p.h.wait_single(h,0),0x102);assert.equal(p.h.wait_single(local,0),0x102);
  // An unsignaled INFINITE wait parks main like a finite one, never times
  // out, and completes when another holder sets the event.
  {const w=beginMain(p,h,-1);await delay(30);
   assert.equal(p.tm.checkMainYield(),true,'INFINITE wait stays parked');
   assert.equal(await finishMain(p,w,()=>p.h.set_event(h)),0,'INFINITE wait wakes on Set');
   assert.equal(p.h.wait_single(h,0),0x102,'the wake consumed the auto-reset signal');}
  console.log('PASS INFINITE single named wait parks and wakes');`);
const replay = new Module(__filename, module);
// Child forks execute this NEW adapter, never change the historical suite.
replay.filename = __filename; replay.paths = Module._nodeModulePaths(__dirname);
replay._compile(text, __filename);

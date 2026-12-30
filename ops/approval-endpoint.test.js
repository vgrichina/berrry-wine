'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');

test('approval polling stays available while a full dashboard read is pending',async t=>{
  const filename=require.resolve('./server'),original=Module.createRequire(filename);
  let release,entered,reads=0,scans=0;
  const started=new Promise(resolve=>{entered=resolve;});
  const blocked=new Promise(resolve=>{release=resolve;});
  const approvals={items:[{id:'current-prompt',terminalId:'fixture',command:'printf fixture',sent:false}],warnings:[]};
  const mocks={
    './readers':{createReader:()=>({root:__dirname,emulatorRoot:__dirname,
      snapshot:()=>{reads++;entered();return blocked;}})},
    './analytics':{createAnalytics:()=>()=>({})},
    './task-store':{createTaskStore:()=>({})},
    './terminal-server':{createTerminalBridge:()=>({list:async()=>[],
      approvals:async()=>{scans++;return approvals;},close:()=>{}})},
    './emulator-server':{createEmulatorHandler:()=>async()=>false},
    './toyvm-server':{createToyvmHandler:()=>async()=>false},
    './performance-readiness.cjs':{apply:(_root,value)=>value},
    './fixture-readiness.cjs':{apply:(_root,value)=>value},
  };
  const mod=new Module(filename);mod.require=id=>mocks[id]||original(id);
  mod._compile(fs.readFileSync(filename,'utf8'),filename);
  const server=mod.exports.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  t.after(async()=>{release({generatedAt:'fixture'});server.closeTerminals();await new Promise(resolve=>server.close(resolve));});
  const full=fetch(base+'/api/state').then(r=>r.json());
  await started;
  const response=await fetch(base+'/api/approvals',{signal:AbortSignal.timeout(2000)});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{approvals});
  assert.equal(reads,1,'approval poll must not start another dashboard read');
  assert.equal(scans,1,'use the same live approval scanner');
  assert.equal((await fetch(base+'/api/approvals',{method:'POST'})).status,405);
  assert.equal((await fetch(base+'/api/approvals',{headers:{Origin:'http://foreign.invalid'}})).status,403);
  const head=await fetch(base+'/api/approvals',{method:'HEAD'});
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  release({generatedAt:'fixture'});
  assert.equal((await full).generatedAt,'fixture');
});

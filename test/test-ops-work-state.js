'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createReader,parseTasks}=require('../ops/readers');
const {createServer}=require('../ops/server');
const {readWorkState,decide,unassigned,eligible}=require('../ops/work-watchdog');
const fields=['id','owner','status','blocker','dependencies','next','evidence','notes'];
const row=(id,status='active',extra='')=>`- [ ] ${id}\n  id: ${id}\n  status: ${status}\n  owner: claude:worker\n  next: ordinary gameplay\n  evidence: retained proof\n  notes: progress 漢😀\n${extra}`;
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'ops-work-state-'));
  await fs.mkdir(path.join(root,'logs'));
  const file=path.join(root,'logs/worker.jsonl');
  const event=state=>JSON.stringify({type:'assistant',cwd:root,sessionId:'worker',timestamp:'2026-12-30T00:00:00Z',message:{stop_reason:state,content:[{type:'text',text:'not needed by coordination'}]}})+'\n';
  await fs.writeFile(file,event('end_turn'));
  const todo=row('CAVE')+row('DEP','done')+row('READY','ready','  depends-on: DEP\n')+row('BLOCK','active','  blocker: reference needed\n')+row('PAUSED','deferred');
  await fs.writeFile(path.join(root,'TODOS.md'),todo);
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  return {root,file,event,todo,options:{root,codexRoot:false,claudeRoot:path.join(root,'logs'),processes:false}};
}
test('coordination read skips dashboard inputs and preserves watchdog decisions and progress',async t=>{
  const f=await fixture(t),reader=createReader(f.options);
  const opened=[];const open=fs.open.bind(fs),readFile=fs.readFile.bind(fs),readdir=fs.readdir.bind(fs);
  t.mock.method(fs,'open',async(...args)=>{opened.push(String(args[0]));return open(...args);});
  t.mock.method(fs,'readFile',async(...args)=>{opened.push(String(args[0]));return readFile(...args);});
  t.mock.method(fs,'readdir',async(...args)=>{opened.push(String(args[0]));return readdir(...args);});
  const snapshot=await reader.workSnapshot();
  assert.ok(Number.isFinite(Date.parse(snapshot.generatedAt)));
  assert.deepEqual(snapshot.tasks,parseTasks(f.todo).map(task=>Object.fromEntries(fields.map(k=>[k,task[k]]))));
  assert.deepEqual(snapshot.agents,[{id:'claude:worker',state:'idle'}]);
  assert.ok(opened.every(p=>p===path.join(f.root,'TODOS.md')||p.startsWith(path.join(f.root,'logs'))),JSON.stringify(opened));
  const terminal={id:'w',agentId:'claude:worker',idle:true,screenHash:'stable'};
  const config={enabled:true,idleMs:1};
  const full=await reader.snapshot();
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<Buffer.byteLength(JSON.stringify(full)));
  let previous={};
  for(const now of [1,3,200000]){
    const expected=decide(full,terminal,config,previous,now),actual=decide(snapshot,terminal,config,previous,now);
    assert.deepEqual(actual.record,expected.record);assert.equal(actual.send,expected.send);
    assert.deepEqual(eligible(snapshot.tasks,terminal.agentId).map(t=>t.id),['CAVE','READY']);
    previous=actual.record;
  }
  assert.equal(unassigned(snapshot,terminal,config,{},1),null);
  for(const settings of [{...config,paused:true},{...config,enabled:false},{...config,pausedTerminals:['w']},{...config,excludedTasks:['CAVE','READY']}]){
    assert.deepEqual(decide(snapshot,terminal,settings,previous,250000).record,decide(full,terminal,settings,previous,250000).record);
  }
  assert.deepEqual(decide(snapshot,{...terminal,idle:false},config,previous,250000).record,decide(full,{...terminal,idle:false},config,previous,250000).record);
  await fs.appendFile(f.file,f.event('tool_use'));
  const busy=await reader.workSnapshot();
  assert.equal(decide(busy,terminal,config,previous,300000).record.reason,'session has not reported an idle turn');
  await fs.appendFile(f.file,f.event('end_turn'));
  await fs.writeFile(path.join(f.root,'TODOS.md'),f.todo.replace('progress 漢😀','changed progress'));
  const progressed=await reader.workSnapshot();
  assert.notEqual(decide(progressed,terminal,config,previous,400000).record.signature,previous.signature);
  await fs.unlink(path.join(f.root,'TODOS.md'));
  await assert.rejects(reader.workSnapshot(),{code:'ENOENT'});
});
test('actual HTTP coordination route drives watchdog poll without the dashboard or approval scans',async t=>{
  const f=await fixture(t),server=createServer(f.options);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{server.closeTerminals();await new Promise(resolve=>server.close(resolve));});
  const base='http://127.0.0.1:'+server.address().port;
  const requested=[];
  const request=async route=>{requested.push(route);const res=await fetch(base+route);assert.equal(res.status,200);return res.json();};
  const {snapshot,terminals}=await readWorkState(request);
  assert.deepEqual(requested.sort(),['/api/work-state','/api/work-status']);
  assert.ok(Array.isArray(terminals));assert.equal(snapshot.agents[0].state,'idle');
  assert.deepEqual(Object.keys(snapshot).sort(),['agents','generatedAt','tasks','warnings']);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<4096);
  assert.equal((await fetch(base+'/api/work-state',{headers:{Origin:'https://outside.invalid'}})).status,403);
  assert.equal((await fetch(base+'/api/work-state',{method:'POST'})).status,405);
  const head=await fetch(base+'/api/work-state',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  await fs.unlink(path.join(f.root,'TODOS.md'));
  assert.equal((await fetch(base+'/api/work-state')).status,500);
});
test('watchdog fails closed on unsupported, stale and malformed coordination responses',async()=>{
  for(const generatedAt of [null,'invalid','2000-01-01T00:00:00Z'])await assert.rejects(readWorkState(async route=>route==='/api/work-status'?[]:{generatedAt}),/Stale/);
  await assert.rejects(readWorkState(async()=>{throw Error('HTTP404');}),/HTTP404/);
});

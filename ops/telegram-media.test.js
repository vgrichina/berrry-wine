'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const media=require('./telegram-media'),notify=require('./telegram-evidence-notify');

function tmp(t){const d=fs.mkdtempSync(path.join(os.tmpdir(),'telegram-media-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;}
// A PNG signature + IHDR is all imageInfo reads; pad to the requested size.
function png(file,width,height,size=64){
 const b=Buffer.alloc(Math.max(size,33));
 Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52]).copy(b);
 b.writeUInt32BE(width,16);b.writeUInt32BE(height,20);fs.writeFileSync(file,b);return file;
}
const rejected=(msg,extra={})=>Object.assign(Error(msg),{definitelyRejected:true},extra);

test('preparePhoto: photo when within limits, downscaled JPEG or document otherwise',async t=>{
 const d=tmp(t);
 const ok=await media.preparePhoto(png(path.join(d,'a.png'),640,480));
 assert.equal(ok.method,'sendPhoto');assert.equal(ok.type,'image/png');
 const big=png(path.join(d,'big.png'),4000,3000,media.PHOTO_MAX+1);
 const jpeg=Buffer.from([0xff,0xd8,0xff,0xc0,0,17,8,0x01,0xe0,0x02,0x80,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0]);
 const scaled=await media.preparePhoto(big,{downscaleImpl:async(f,dir)=>{const out=path.join(dir,'big.jpg');fs.writeFileSync(out,jpeg);return out;}});
 assert.deepEqual([scaled.method,scaled.name,scaled.type],['sendPhoto','big.jpg','image/jpeg']);assert.match(scaled.note,/downscaled/);
 const wide=await media.preparePhoto(png(path.join(d,'wide.png'),4200,100),{downscaleImpl:async()=>null});
 assert.equal(wide.method,'sendDocument');assert.match(wide.note,/aspect ratio/);
 fs.writeFileSync(path.join(d,'notes.txt'),'hello world, not an image at all');
 assert.equal((await media.preparePhoto(path.join(d,'notes.txt'))).method,'sendDocument');
 fs.symlinkSync(path.join(d,'a.png'),path.join(d,'link.png'));
 await assert.rejects(media.preparePhoto(path.join(d,'link.png')),/not a regular file/);
});

test('long captions become a follow-up text; long text is split',()=>{
 const steps=media.expandSteps([{kind:'photo',file:'/x.png',caption:'c'.repeat(1025)},{kind:'text',text:'t'.repeat(4001)}]);
 assert.deepEqual(steps.map(s=>[s.kind,s.caption?.length,s.text?.length]),[['photo',undefined,undefined],['text',undefined,1025],['text',undefined,4000],['text',undefined,1]]);
 assert.equal(media.expandSteps([{kind:'photo',file:'/x.png',caption:'short'}])[0].caption,'short');
});

test('receipts: identical content is not resent, rejection resumes after acknowledged steps, ambiguity is never resent',async t=>{
 const d=tmp(t),dir=path.join(d,'telegram'),a=png(path.join(d,'a.png'),10,10),b=png(path.join(d,'b.png'),20,20);
 const steps=[{kind:'text',text:'hello'},{kind:'photo',file:a,caption:'A'},{kind:'photo',file:b}];
 let calls=0;
 await assert.rejects(media.deliverMedia({dir,key:'k1',steps,send:async()=>{if(++calls===2)throw rejected('flood');return {message_id:calls};}}),/flood/);
 const sent=[];
 const r=await media.deliverMedia({dir,key:'k1',steps,send:async s=>{sent.push(s.kind+(s.caption||''));return {message_id:100+sent.length};}});
 assert.equal(r.status,'delivered');assert.deepEqual(r.messageIds,[1,101,102]);assert.deepEqual(sent,['photoA','photo']);
 const again=await media.deliverMedia({dir,key:'k1',steps,send:async()=>assert.fail('must not resend')});
 assert.equal(again.duplicate,true);
 await assert.rejects(media.deliverMedia({dir,key:'k1',steps:[{kind:'text',text:'other'}],send:async()=>assert.fail()}),/different saved content/);
 // Default key is content-derived, so a repeat CLI send is a no-op.
 const first=await media.deliverMedia({dir,steps:[{kind:'photo',file:a}],send:async()=>({message_id:7})});
 assert.match(first.key,/^media-[a-f0-9]{32}$/);
 assert.equal((await media.deliverMedia({dir,steps:[{kind:'photo',file:a}],send:async()=>assert.fail()})).duplicate,true);
 for(const send of [async()=>{throw Error('timeout');},async()=>({})]){
  const key='u'+Math.random().toString(36).slice(2);
  await assert.rejects(media.deliverMedia({dir,key,steps,send}),e=>e.uncertain===true);
  await assert.rejects(media.deliverMedia({dir,key,steps,send:async()=>assert.fail('must not resend')}),/uncertain/);
 }
 // A photo edited after its receipt was written is refused rather than silently swapped.
 await assert.rejects(media.deliverMedia({dir,key:'k2',steps:[{kind:'text',text:'x'},{kind:'photo',file:b}],send:async s=>{if(s.kind==='text'){png(b,21,21);throw rejected('later');}return {message_id:1};}}),/later/);
 await assert.rejects(media.deliverMedia({dir,key:'k2',steps:[{kind:'text',text:'x'},{kind:'photo',file:b}],send:async()=>({message_id:2})}),/different saved content/);
});

test('sender: multipart upload, one wait-and-retry on 429, uncertain network error passes through',async t=>{
 const d=tmp(t),a=png(path.join(d,'a.png'),10,10),requests=[];let fail=1;
 const fetchImpl=async(url,o)=>{
  requests.push({method:url.split('/').pop(),body:o.body});
  if(fail-->0)return {status:429,json:async()=>({ok:false,parameters:{retry_after:2}})};
  return {status:200,json:async()=>({ok:true,result:{message_id:9}})};
 };
 const slept=[],send=media.sender({call:media.api({token:'1:x',fetchImpl}),chatId:42,sleep:async ms=>slept.push(ms)});
 assert.equal((await send({kind:'photo',file:a,caption:'cap'})).message_id,9);
 assert.deepEqual(slept,[2000]);assert.equal(requests.length,2);
 const form=requests[1].body;assert(form instanceof FormData);
 assert.equal(requests[1].method,'sendPhoto');assert.equal(form.get('chat_id'),'42');assert.equal(form.get('caption'),'cap');
 assert.equal(form.get('photo').name,'a.png');assert.equal(form.get('photo').size,64);
 fail=5;await assert.rejects(send({kind:'text',text:'x'}),e=>e.definitelyRejected);
 const offline=media.sender({call:media.api({token:'1:x',fetchImpl:async()=>{throw Error('ECONNRESET');}}),chatId:1});
 await assert.rejects(offline({kind:'text',text:'x'}),/uncertain/);
});

test('actual sender CLI: --photo uploads, long caption follows as text, repeat is deduplicated',t=>{
 const root=tmp(t),ops=path.join(root,'ops'),dir=path.join(root,'scratch/telegram');fs.mkdirSync(ops);fs.mkdirSync(dir,{recursive:true});
 for(const name of ['telegram-send.js','telegram-media.js','telegram-delivery.js','telegram-inbox.js','telegram-replies.js'])fs.copyFileSync(path.join(__dirname,name),path.join(ops,name));
 fs.writeFileSync(path.join(root,'scratch/telegram-token.txt'),'1:fixture');
 fs.writeFileSync(path.join(dir,'state.json'),JSON.stringify({owner:{chatId:1}}));
 const a=png(path.join(root,'shot.png'),800,600),calls=path.join(root,'calls.jsonl'),preload=path.join(root,'transport.cjs');
 fs.writeFileSync(preload,`let n=0;global.fetch=async(url,o)=>{const b=o.body,rec={method:url.split('/').pop()};
  if(b instanceof FormData){for(const [k,v] of b.entries())rec[k]=typeof v==='string'?v:{name:v.name,size:v.size};}else Object.assign(rec,JSON.parse(b));
  require('fs').appendFileSync(${JSON.stringify(calls)},JSON.stringify(rec)+'\\n');return {status:200,json:async()=>({ok:true,result:{message_id:++n}})};};`);
 const {spawnSync}=require('node:child_process');
 const run=args=>spawnSync(process.execPath,['--require',preload,path.join(ops,'telegram-send.js'),...args],{encoding:'utf8'});
 const lines=()=>fs.readFileSync(calls,'utf8').trim().split('\n').map(JSON.parse);
 let r=run(['--photo',a,'--caption','End frame']);assert.equal(r.status,0,r.stderr);
 assert.deepEqual(JSON.parse(r.stdout).status,'delivered');
 assert.deepEqual(lines(),[{method:'sendPhoto',chat_id:'1',caption:'End frame',photo:{name:'shot.png',size:64}}]);
 r=run(['--photo',a,'--caption','End frame']);assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).duplicate,true);assert.equal(lines().length,1);
 r=run(['--photo',a,'--caption','x'.repeat(1100)]);assert.equal(r.status,0,r.stderr);
 assert.deepEqual(lines().slice(1).map(c=>[c.method,c.caption,c.text?.length]),[['sendPhoto',undefined,undefined],['sendMessage',undefined,1100]]);
 assert.equal(fs.readdirSync(path.join(dir,'deliveries/media')).filter(f=>f.endsWith('.json')).length,2);
 r=run(['--photo',a,'--consumer','codex-x','--reply-to','1']);assert.notEqual(r.status,0);assert.match(r.stderr,/milestone/);
});

function runFixture(t){
 const root=tmp(t),runs=path.join(root,'scratch/runs');fs.mkdirSync(runs,{recursive:true});
 const add=(id,result,files={},ageMs=60000)=>{
  const d=path.join(runs,id);fs.mkdirSync(d,{recursive:true});
  for(const [name,[w,h]] of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(d,name)),{recursive:true});png(path.join(d,name),w,h);}
  const f=path.join(d,'result.json');fs.writeFileSync(f,typeof result==='string'?result:JSON.stringify(result));
  const at=(Date.now()-ageMs)/1000;fs.utimesSync(f,at,at);
 };
 return {root,add};
}

test('key numbers come from performance samples and perf-looking result leaves, not noise',()=>{
 const lines=notify.keyNumbers({performance:{metric:'guest-presents',renderer:'WebGL',samples:[{frames:300,durationMs:10000,p95FrameMs:40},{frames:300,durationMs:10000,p95FrameMs:50}]},
  results:{game:{fps:{on:20.5,off:10.1,delta:'+103%'},load1_before:[3,4],sha:'abc123'}},command:'node x --fps=30'});
 assert.equal(lines[0],'guest-presents: 30.0/s over 20 s, p95 50 ms (WebGL)');
 assert.deepEqual(lines.slice(1),['game.fps.delta: +103%','game.fps.on: 20.5','game.fps.off: 10.1']);
});

test('notifier: new settled runs only, opt-outs skipped, one digest per gap, dedup by run id',async t=>{
 const {root,add}=runFixture(t),o={...notify.DEFAULTS,root,label:'test',runs:null,dryRun:false};
 const now=Date.now(),state={version:1,since:new Date(now-3600000).toISOString(),seen:{},lastBatchAt:0};
 add('old-run',{candidateId:'x',outcome:'passed',startedAt:'2026-01-01T00:00:00Z',screenshot:'s.png'},{'s.png':[10,10]},2*3600000);
 add('shot',{candidateId:'sol',outcome:'passed',verification:'reviewed',build:{commit:'abcdef1234567'},route:'gameplay',summary:'Deals and plays.',screenshots:['before.png','after.png','extra.png']},{'before.png':[10,10],'after.png':[10,10],'extra.png':[10,10]});
 add('perf-only',{kind:'perf-experiment',results:{fps:{median:42}}});
 add('private',{candidateId:'x',private:true,screenshot:'s.png'},{'s.png':[10,10]});
 add('mine',{candidateId:'x',notify:false,screenshot:'s.png'},{'s.png':[10,10]});
 add('plain',{candidateId:'x',outcome:'passed',summary:'Nothing measured.'});
 add('escape',{candidateId:'x',screenshot:'../shot/after.png'});
 add('fresh',{candidateId:'x',screenshot:'s.png'},{'s.png':[10,10]},1000);
 add('broken','{not json',{},20*60000);
 const sends=[];const send=async({key,steps})=>{sends.push({key,steps});return {key,status:'delivered',messageIds:steps.map((_,i)=>i+1)};};
 let r=await notify.tick(o,state,{now,send,log:()=>{}});
 assert.equal(sends.length,1);assert.equal(r.sent,2);
 const [{steps}]=sends;
 assert.match(steps[0].text,/^New evidence on test: 2 runs/);
 assert.match(steps[0].text,/shot\nsol · passed · reviewed · commit abcdef123\nMeasured: gameplay\nDeals and plays\./);
 assert.match(steps[0].text,/perf-only\nfps · unreviewed\nMeasured: perf-experiment\n- fps\.median: 42/);
 assert.deepEqual(steps.slice(1).map(s=>path.basename(s.file)),['after.png','before.png']);
 for(const id of ['private','mine','plain','escape','broken'])assert.ok(['skipped','invalid'].includes(state.seen[id]?.status),id);
 assert.equal(state.seen.private.reason,'private');assert.equal(state.seen.mine.reason,'notify:false');
 assert.equal(state.seen['old-run'],undefined);assert.equal(state.seen.fresh,undefined);
 // Inside the gap the settled run waits; after the gap it goes out alone, and nothing is sent twice.
 r=await notify.tick(o,state,{now:now+60000,send,log:()=>{}});assert.deepEqual([r.pending,sends.length],[1,1]);
 r=await notify.tick(o,state,{now:now+o.minGapMs+1,send,log:()=>{}});assert.deepEqual([r.sent,sends.length],[1,2]);
 assert.match(sends[1].steps[0].text,/1 run\n\nfresh/);
 r=await notify.tick(o,state,{now:now+3*o.minGapMs,send,log:()=>{}});assert.equal(sends.length,2);
});

test('notifier: rejection retries after the gap, ambiguity is recorded and never resent, overflow is listed',async t=>{
 const {root,add}=runFixture(t),now=Date.now();
 const o={...notify.DEFAULTS,root,label:null,runs:null,dryRun:false,maxRuns:2};
 const state={version:1,since:new Date(now-3600000).toISOString(),seen:{},lastBatchAt:0};
 for(const id of ['a','b','c'])add(id,{candidateId:id,summary:'fps 30',screenshot:'s.png'},{'s.png':[10,10]});
 let r=await notify.tick(o,state,{now,send:async()=>{throw rejected('flood');},log:()=>{}});
 assert.equal(r.pending,3);assert.deepEqual(state.seen,{});
 const sends=[];
 r=await notify.tick(o,state,{now:now+o.minGapMs,send:async x=>{sends.push(x);throw Error('Telegram delivery uncertain: network request failed');},log:()=>{}});
 assert.equal(sends.length,1);assert.deepEqual(Object.values(state.seen).map(s=>s.status),['uncertain','uncertain','uncertain']);
 assert.match(sends[0].steps[0].text,/3 runs[\s\S]*\+1 more: c$/);
 r=await notify.tick(o,state,{now:now+3*o.minGapMs,send:async()=>assert.fail('resent'),log:()=>{}});assert.equal(r.sent,0);
});

test('records without samples or string routes: performance leaves are quoted, objects are never printed',async t=>{
 const {root,add}=runFixture(t);
 assert.deepEqual(notify.keyNumbers({performance:{fps:0.05,cpuScope:'loop top',guestCounter:{before:[1]},userCpuMsPerCompletedPresentation:36.4}}),['performance.fps: 0.05','performance.userCpuMsPerCompletedPresentation: 36.4']);
 add('obj',{task:'x',status:'complete',route:{stage:'Great Wall',batches:4},performance:{fps:1.5},summary:{nested:true}},{'end.png':[10,10]});
 const d=await notify.describe(root,'obj');
 assert.equal(d.text,'obj\ncomplete · unreviewed\nMeasured: Great Wall\n- performance.fps: 1.5');
});

'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-fine-pattern-delay-6144.cjs');
const {cell}=require('./test-it-renderer');
const seq=require('../lib/it-sequencer');
const S=(p,ch=0)=>cell(19,p,null,null,null,ch),cmd=(c,p,ch=0)=>cell(c,p,null,null,null,ch);
function moduleBytes(o={}){return base({...o,rows:o.rows||[[cell(null,null,60,1,32,0),S(0x62,1),S(0xe0,2)],[cmd(3,0)]]});}
function make(rows,speed=3,api=seq,options={}){const b=moduleBytes({rows,speed}),h=require('../lib/it-instrument-decoder').loadITInstrumentTable(b),p=require('../lib/it-pattern-decoder').loadITPatternTable(b);return api.createSequencer(h,p,{sampleRate:8000,...options});}
function oldRefusals(){for(const r of [[S(0x62),S(0xe0,1)],[S(0x62),S(0xe1,1),cmd(2,0,2)],[S(0x62),S(0xe1,1),cmd(3,0,2)],[S(0x62),S(0xe1,1),S(0xb1,2)]]){const s=make([r]);assert.throws(()=>s.advance({maxTicks:1}),e=>e.code==='UNSUPPORTED');}}
if(require.main===module&&process.argv.includes('--old-refusals')){oldRefusals();console.log('PASS exact old ordering refusals');}
module.exports={moduleBytes,make,S,cmd};
const fs=require('node:fs'),vm=require('node:vm');
const plain=x=>JSON.parse(JSON.stringify(x));
function take(s,n){const es=[];while(n){const e=s.advance({maxTicks:Math.min(n,4096)}).events;if(!e.length)break;es.push(...e);n-=e.length;}return es;}
function table(rows,speed=3,orders=[0,1,255],api=seq,options={}){const b=moduleBytes({rows,speed}),h=require('../lib/it-instrument-decoder').loadITInstrumentTable(b),p=require('../lib/it-pattern-decoder').loadITPatternTable(b);p.patterns[0].rows=p.patterns[0].rows.slice(0,32);p.patterns[0].rowCount=32;p.patterns.push({...p.patterns[0],index:1,rows:p.patterns[0].rows.map(()=>[])});p.orders=orders.map((value,index)=>({index,value,kind:value===255?'end':value===254?'skip':'pattern',pattern:value<254?value:null}));return api.createSequencer(h,p,{sampleRate:8000,...options});}
// Literal counter machine, independent from the implementation and compiled C.
// A target is a pair of writable counters, not a jump priority rank.
function target(flow,cycles,row=0,start=0,count=0){let order=0,process=row,br=0,looping=false;const loops=flow.map(()=>({start,count}));for(let cycle=0;cycle<cycles;cycle++)for(const [i,[c,p]]of flow.entries()){if(c===2){order=p-1;process=65534;}if(c===3&&!looping){br=p;process=65534;}if(c===19){let {start,count}=loops[i];const n=p%16;if(!n)start=row;else {if(count){count--;if(!count)start=row+1;}else count=n;if(count){process=(start+65535)%65536;looping=true;}}loops[i]={start,count};}}const nr=(process+1)%65536;return {order:nr>=32?order+1:0,row:nr>=32?br:nr,...loops[0]};}
function transport(api=seq,full=true){let vectors=0;
 for(const speed of full?[1,3,7,255]:[1,3])for(let n=0;n<16;n++)for(let de=0;de<16;de++)for(const reverse of [false,true]){
  const len=speed+n,cycles=de+1,row=[S(reverse?0xe0+de:0x60+n),S(reverse?0x60+n:0xe0+de,1),cmd(3,7,2)],s=table([row],speed,[0,1,255],api),e=take(s,len*cycles+1);
  assert.equal(e.length,len*cycles+1);for(let i=0;i<len*cycles;i++){assert.deepEqual([e[i].order,e[i].row,e[i].tick,e[i].rowCycle,e[i].rowStart,e[i].startFrame,e[i].endFrame],[0,0,i%len,Math.floor(i/len),i===0,i*160,(i+1)*160]);if(i)assert.equal(e[i].commands.length,0);}
  assert.deepEqual([e.at(-1).order,e.at(-1).row,e.at(-1).tick,e.at(-1).rowCycle],[1,7,0,0]);assert(e[0].commands.every(x=>x.applied));vectors++;
 }
 const flows=[[[19,0xb0]],[[19,0xb1]],[[19,0xb2]],[[2,1]],[[3,7]],[[2,1],[3,7]],[[3,7],[2,1]],[[2,1],[19,0xb1]],[[19,0xb1],[2,1]],[[3,7],[19,0xb1]],[[19,0xb1],[3,7]],[[2,1],[3,7],[19,0xb2]],[[19,0xb1],[19,0xb2]],[[19,0xb2],[19,0xb1]]];
 for(const flow of flows)for(let de=0;de<16;de++){const r=[S(0x62),S(0xe0+de,1),...flow.map(([c,p],i)=>cmd(c,p,i+2))],s=table([r],3,[0,1,255],api);const e=take(s,5*(de+1));const before=s.getState();const last=take(s,1)[0],expected=target(flow,de+1);assert.deepEqual([last.order,last.row,before.loops[2].start,before.loops[2].count],[expected.order,expected.row,flow[0][0]===19?expected.start:before.loops[2].start,flow[0][0]===19?expected.count:before.loops[2].count]);vectors++;}
 // First SE (including zero) wins; summed S6s survive A regardless of order.
 for(const row of [[S(0xe0),S(0x63,1),S(0xe4,2)],[S(0xe4),S(0x63,1),S(0xe0,2)]]){const e=take(table([row],1,[0,255],api),21);assert.equal(e.filter(t=>t.row===0).length,row[0][5]===0xe0?4:20);}
 for(const row of [[S(0xe0,0),S(0x62,1),cmd(1,1,2),S(0x65,3)],[S(0x65,0),cmd(1,1,1),S(0x62,2),S(0xe0,3)]]){const e=take(table([row],255,[0,255],api),9);assert.equal(e[7].tick,7);assert.equal(e[8].row,1);assert.equal(e[0].speed,1);}
 for(const row of [[S(0xe0,3),S(0xe2,3),S(0x62,0),cmd(3,0,5)],[S(0xe2,3),S(0xe0,3),S(0x62,0),cmd(3,0,5)]]){const s=table([row],1,[0,1,255],api),e=take(s,10);assert.equal(e.find(t=>t.order===1).startFrame,row[1][5]===0xe2?1440:480);}
 // Complete preflight reaches errors AFTER SE0, before any A/T/memory writes.
 for(const extra of [S(0x01,4),S(0x02,4),S(0xf1,4),cmd(31,0,4)]){const s=table([[cmd(1,7),S(0x62,1),S(0xe0,2),extra]],3,[0,255],api),before=plain(s.getState());assert.throws(()=>take(s,1),e=>e.code==='UNSUPPORTED');const after=plain(s.getState());after.status=before.status;assert.deepEqual(after,before);}
 // S00 recalls whole bytes on both sides of SE0; S60 overwrites fine memory.
 {const s=table([[S(0x63),S(0xe0,1)],[S(0),S(0,1)],[S(0x60),S(0xe0,1)],[S(0),S(0,1)]],1,[0,255],api),e=take(s,11);assert.deepEqual(e.filter(x=>x.rowStart).map(x=>[x.row,x.startFrame]),[[0,0],[1,640],[2,1280],[3,1440],[4,1600]]);}
 // A last wins, T absolute at tick0 and slides on every nonzero ordinal.
 for(const p of [1,15,0x10,0x12,177]){const s=table([[cmd(20,p),S(0xe2,1),S(0x62,2),cmd(1,1,3),cmd(3,0,4)]],3,[0,1,255],api),e=take(s,10);let bpm=125,frame=0;for(const t of e.slice(0,9)){if(!t.tick&&p>=32)bpm=p;else if(t.tick&&p<32)bpm=Math.max(32,Math.min(255,bpm+(p<16?-p:p%16)));const f=Math.floor(8000*5/(2*bpm));assert.equal(t.tempo,bpm);assert.equal(t.startFrame,frame);frame+=f;assert.equal(t.endFrame,frame);}}
 // Deferred C target persists after SB overrides its ProcessRow.
 {const s=table([[S(0x61),S(0xe0,1),cmd(3,7,2),S(0xb1,3)],...Array.from({length:31},()=>[])],1,[0,1,255],api),e=take(s,70);assert(e.some(x=>x.order===1&&x.row===7));}
 // A deferred B order also survives a later row's C (unchanged primary proof).
 {const s=table([[S(0x61),S(0xe2,1),cmd(2,3,2),S(0xb1,3)],[cmd(3,7)]],1,[0,1,1,1,255],api),e=take(s,8);assert.deepEqual([e[6].order,e[6].row,e[7].order,e[7].row],[0,1,3,7]);}
 // Last row, skipped order, empty destination and maximum additive cycle.
 for(const de of [0,2,15]){const rows=Array.from({length:32},(_,i)=>i===31?[S(0x62),S(0xe0+de,1),cmd(2,1,2),cmd(3,31,3)]:[]),e=take(table(rows,1,[0,254,1,255],api),31+3*(de+1)+2);assert.deepEqual([e.at(-1).order,e.at(-1).row],[2,31]);}
 {const row=[...Array.from({length:62},(_,i)=>S(0x6f,i)),S(0xef,62),cmd(3,0,63)],e=take(table([row],255,[0,1,255],api),18961);assert.equal(e[1184].tick,1184);assert.deepEqual([e[18959].tick,e[18959].rowCycle,e[18960].order],[1184,15,1]);}
 // Empty orders, terminal jump, ordinary repeat and all finite caps.
 for(const orders of [[],[255],[254,255]])assert.equal(take(table([[S(0x62),S(0xe0,1)]],1,orders,api,{loop:true}),1).length,0);
 {const s=table([[S(0x62),S(0xe1,1),cmd(2,255,2)]],1,[0,255],api),e=take(s,8);assert.equal(e.length,6);assert.equal(s.getState().status,'ended');}
 {const s=table([[S(0x62),S(0xe1,1),cmd(2,0,2)]],1,[0,255],api,{maxTicks:20});assert.throws(()=>take(s,21),e=>e.code==='LIMIT');s.reset();assert.equal(take(s,1)[0].startFrame,0);}
 {const s=table([[S(0x62),S(0xe0,1)]],1,[0,255],api),before=plain(s.getState());assert.equal(s.advance({maxCommands:0}).yieldReason,'command-budget');assert.deepEqual(plain(s.getState()),before);}
 return vectors;
}
const wave=require('./test-it-fine-pattern-delay-6144.cjs').wave;
function literalPCM(ramp=false,ticks=15,signal=wave){const frames=ticks*160,tail=ramp?8:0,out=Buffer.alloc((frames+tail)*4);let last;for(let f=0;f<frames;f++){const v=signal[f%1024]/256,g=ramp?Math.min(1,(f+1)/8):1;last=[v*.75*g,v*.25*g];for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c])*16384),f*4+c*2);}for(let f=0;f<tail;f++)for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]*(7-f)/8)*16384),(frames+f)*4+c*2);return out;}
function combined(){return moduleBytes({rows:[[cell(null,null,60,1,32,0),S(0x62,1),S(0xe2,2),cmd(3,0,3)]]});}
function suite(api=require('../lib/it-renderer')){
 for(const effect of [9,18,25,21,8])for(const nna of [0,1,2,3]){const rows=[[cell(null,null,60,1,32,0)],[cell(effect,0x42,67,1,32,0),S(0x62,1),S(0xe2,2),cmd(3,0,3)]];const o={rows,nna:[nna,nna],random:[13,0],swing:[25,0],vibrato:[[5,64,64,3]],envelopes:[[1,'volume',[[0,64],[60,8]],1],[1,'pitch',[[0,2],[60,-3]],1]]};const a=api.createRenderer(moduleBytes(o),8000),b=api.createRenderer(moduleBytes({...o,rows:[rows[0],rows[1].slice(0,3)]}),8000);const x=a.render(2880),y=b.render(2880);assert.deepEqual(Buffer.from(x.pcm.buffer),Buffer.from(y.pcm.buffer));assert.deepEqual(plain(x.events.map(t=>t.voices)),plain(y.events.map(t=>t.voices)));const av=plain(a.getState().voice),bv=plain(b.getState().voice);delete av.work;delete bv.work;assert.deepEqual(av,bv);assert.equal(x.events.filter(t=>t.rowStart).length,2);a.dispose();b.dispose();}
 // SE0 no longer suppresses higher-channel note allocation, once only.
 {const r=api.createRenderer(moduleBytes({rows:[[S(0xe0),S(0x62,1),cell(24,64,60,1,32,2),cmd(3,0,3)]]}),8000),o=r.render(801);assert.equal(o.events.length,5);assert(o.events.every(t=>t.voices.length===1&&t.voices[0].id===1));r.dispose();}
 // C+SE ticks are all submitted before drain, and reset/chunks are exact.
 const raw=combined(),a=api.createRenderer(raw,8000),b=api.createRenderer(raw,8000),x=a.render(2401),parts=[],events=[];for(const n of [0,1,159,321,800,1120]){const o=b.render(n);parts.push(Buffer.from(o.pcm.buffer));events.push(...o.events);}assert.deepEqual(Buffer.concat(parts),Buffer.from(x.pcm.buffer));assert.deepEqual(plain(events),plain(x.events));assert.equal(x.musicFrames,2400);assert.equal(x.events.length,15);assert.deepEqual(plain(x.events.map(t=>[t.tick,t.rowCycle,t.rowStart])),Array.from({length:15},(_,i)=>[i%5,Math.floor(i/5),i===0]));a.reset();assert.deepEqual(Buffer.from(a.render(2401).pcm.buffer),Buffer.from(x.pcm.buffer));a.stop();a.reset();assert.deepEqual(Buffer.from(a.render(2401).pcm.buffer),Buffer.from(x.pcm.buffer));a.dispose();b.dispose();
 // B0 overridden by SB must stay an internal pattern loop, not repeat-end.
 {const rows=[[cell(null,null,60,1,32,0),S(0x61,1),S(0xe0,2),cmd(2,0,3),S(0xb1,4)],[cmd(3,0)]],r=api.createRenderer(moduleBytes({rows,speed:1}),8000),o=r.render(1121);assert.equal(o.events.length,4);assert.deepEqual(plain(o.events.filter(t=>t.rowStart).map(t=>t.row)),[0,0]);r.dispose();}
 // Backward B traversal is finite at renderer repeat boundaries.
 for(const repeat of [0,1,3]){const r=api.createRenderer(moduleBytes({speed:1,rows:[[S(0x61),S(0xe1,1),cmd(2,0,2)]]}),8000,{repeat}),o=r.render(3000);assert.equal(o.events.length,4*(repeat+1));assert.equal(o.status,'ended');r.dispose();}
}
function playerSuite(){const p=require('../lib/it-bass-player'),raw=moduleBytes({nna:[1,1],rows:[[cell(null,null,60,1,32,0)],[cell(null,null,67,1,32,0),S(0x6f,1),S(0xef,2),cmd(3,0,3)]]});let cases=0;for(const flags of [0,0x200])for(const frame of [0,1,79,159,160,479,480,481,799,800,1023,2047,2048,2880,4095,8191]){const a=p.create(raw,8000,flags);for(let left=frame;left;){const n=Math.min(left,2048);p.pull(a,n);left-=n;}const b={...a,bytes:new Uint8Array(a.bytes)};assert.deepEqual(p.inspect(a),p.inspect(b));assert.deepEqual(Buffer.from(p.pull(a,513)),Buffer.from(p.pull(b,513)));assert.deepEqual(p.inspect(a),p.inspect(b));p.reset(a);const c=p.create(raw,8000,flags);assert.deepEqual(Buffer.from(p.pull(a,2048)),Buffer.from(p.pull(c,2048)));for(const r of [a,b,c])p.dispose(r);cases++;}return cases;}
async function publicSuite(module,flags=0){const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');const a=fixture(module),raw=combined();try{a.call('BASS_Init',[-1,8000,0,0,0]);const p=a.alloc(raw.length);a.put(p,raw);const h=a.call('BASS_MusicLoad',[1,p,0,0,raw.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(raw.length));let n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);a.tick(1000);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalPCM(!!(flags&0x200)));assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_MusicFree',[h]);
 const path=a.alloc(64);a.put(path,Buffer.from('C:\\delay-ordering.it\0'));a.vfs.files.set('c:\\delay-ordering.it',{data:Buffer.from(raw),attrs:32});const f=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);a.vfs.files.get('c:\\delay-ordering.it').data.fill(0);n=a.records.length;a.call('BASS_ChannelPlay',[f,1]);a.tick(1000);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalPCM(!!(flags&0x200)));a.call('BASS_MusicFree',[f]);
 // Independent literal combined-tick schedules for SE0 before/after note,
 // first-SE wins and deferred B to the end order. Every submitted byte checked.
 for(const [row,ticks,constant]of [
 [[S(0xe0,0),S(0x62,1),cell(24,64,60,1,32,2),cmd(3,0,3)],5],
 [[cell(null,null,60,1,32,0),S(0x62,1),S(0xe0,2),S(0xef,3),cmd(3,0,4)],5],
 [[cell(null,null,60,1,32,0),S(0x62,1),S(0xef,2),S(0xe0,3),cmd(3,0,4)],80,true],
 [[cell(null,null,60,1,32,0),S(0x62,1),S(0xe2,2),cmd(2,1,3)],15]
 ]){const signal=constant?Int8Array.from({length:1024},()=>64):wave,bytes=moduleBytes({rows:[row],samples:[{pcm:signal},{pcm:wave}]}),ptr=a.alloc(bytes.length);a.put(ptr,bytes);const handle=a.call('BASS_MusicLoad',[1,ptr,0,0,bytes.length,flags,8000]);assert.equal(handle>>>24,0xb3);a.put(ptr,Buffer.alloc(bytes.length));const offset=a.records.length;a.call('BASS_ChannelPlay',[handle,1]);for(let time=0;time<40;time++)a.tick(100);const got=Buffer.concat(a.records.slice(offset).map(r=>r.pcm)),want=literalPCM(!!(flags&0x200),ticks,signal);assert.equal(got.length,want.length,'literal public byte count');assert(got.equals(want),'literal public PCM bytes ticks='+ticks);a.call('BASS_MusicFree',[handle]);}
 const live=moduleBytes({nna:[1,1],rows:[[cell(null,null,60,1,32,0)],[cell(null,null,67,1,32,0),S(0x6f,1),S(0xef,2),cmd(3,0,3)]]}),lp=a.alloc(live.length);a.put(lp,live);const lh=a.call('BASS_MusicLoad',[1,lp,0,0,live.length,flags,8000]);a.call('BASS_ChannelPlay',[lh,1]);assert(player.inspect(a.music().records.get(lh)).voice.voices.filter(v=>v&&!v.ended).length>=2);const reg=createSnapshotRegistry();registerAudioPart(reg,a.ctx,{session:true});const snap=reg.save(),saved=a.ms;n=a.records.length;a.tick(91);const tail=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=reg.digests().audio;await reg.restore(snap);a.ms=saved;n=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(n).map(r=>r.pcm.toString('hex')),tail);assert.equal(reg.digests().audio,digest);const rec=a.music().records.get(lh);a.call('BASS_ChannelStop',[lh]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[lh,1]);a.call('BASS_MusicFree',[lh]);assert.equal(rec.bytes,null);a.call('BASS_Free');}finally{a.close();}console.log('PASS public BASS delay ordering ALL literal PCM/memory-file/C00drain/liveNNA snapshot/restart/stopfree ramp='+flags);}
if(require.main===module&&!process.argv.includes('--old-refusals')){const count=transport();suite();playerSuite();const {browser}=require('./test-it-renderer');suite(browser().renderer);const bridge=browser({'it-renderer':['next.flowBoundary === undefined ?','true ?']});assert.throws(()=>suite(bridge.renderer),undefined,'renderer false repeat boundary RED');const mutations=[
 ['SE0 suppression','const execute = s.delayOrdering ||','const execute = false ||'],
 ['early jump','if (s.delayRemaining) {\n          s.delayRemaining--;','if (false) {\n          s.delayRemaining--;'],
 ['double tick0','const rowStart = !s.entered && !s.rowDelaySet;','const rowStart = !s.entered;'],
 ['loop counter','l.count--; take = l.count !== 0;','l.count = 0; take = false;'],
 ['repeat count','s.delayRemaining = n;','s.delayRemaining = n + 1;'],
 ['target persistence','s.processRow = (l.start - 1) & 0xffff;','s.processRow = 0xfffe;'],
 ['deferred order','(deferredOrder === null ? s.order + 1 : deferredOrder + 1) : s.jump','s.order + 1 : s.jump'],
 ['B precedence','s.processOrder = p - 1; s.processRow = 0xfffe;','s.processOrder = p - 1;'],
 ['C precedence','if (!s.patternLooping) { deferredBreakRow','if (true) { deferredBreakRow'],
 ['S00 memory','specialMemory.get(c) || 0','0'],
 ['SE last wins','if (!s.rowDelaySet) { s.rowDelaySet','if (true) { s.rowDelaySet'],
 ['S6 last wins','(s.fineDelay || 0) + n','n'],
 ['repeat overflow','if (s.totalTicks >= cap.maxTicks)','if (s.totalTicks > cap.maxTicks)']
 ];for(const [name,from,to]of mutations){const src=fs.readFileSync(require.resolve('../lib/it-sequencer'),'utf8');assert(src.includes(from),name);const ctx={};vm.runInNewContext(src.replace(from,to),ctx);assert.throws(()=>transport(ctx.ITSequencer,false),undefined,name+' RED');}console.log('PASS delay ordering literal vectors='+count+' renderer/UMD/progression/lifecycle; '+mutations.length+' mutants RED');}
Object.assign(module.exports,{transport,suite,publicSuite,literalPCM,combined,table});

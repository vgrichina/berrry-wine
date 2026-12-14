'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,v=32)=>cell(null,null,n,i,v,ch);
const k=(p,n=null,i=null,ch=0,v=null)=>cell(11,p,n,i,v,ch);
const h=(p,n=null,i=null,ch=0,v=null)=>cell(8,p,n,i,v,ch);
const fg=(t,ch=0)=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
// CC0 authored nonperiodic integer markers; regenerated, never run-dependent.
const wave=Int8Array.from({length:1024},(_,i)=>((i*73 ^ i>>>2)&255)-128);
function moduleBytes(o={}) {return base({speed:3,c5:[8363,8363],samples:[{pcm:wave},{pcm:wave}],rows:[[h(0x48,60,1,0,32)],[k(2)],[k(0)]],...o});}
const near=(a,b,label='pitch')=>assert(Math.abs(a-b)<=Math.max(1,Math.abs(b))*2e-12,`${label}: ${a} != ${b}`);
// Independent literal D policy: ordinary both-nonzero selects UP; low F
// precedes high F; coarse magnitude15 also applies at tick0. Flags do not
// change D. This is the established libxmp-derived renderer policy.
function volumeAt(volume,byte,tick) {
  const up=Math.floor(byte/16),down=byte%16;
  const delta=up&&down===15?(tick===0?up:0):up===15&&down?(tick===0?-down:0):
    tick>0||up===15||down===15?(up||-down):0;
  return Math.max(0,Math.min(64,volume+delta));
}
function offsetAt(phase,speed,depth,waveform,old) {
  const wave=waveform===0?Math.trunc(255*Math.sin(phase*Math.PI/32)):
    waveform===1?255-phase*8:phase<32?255:0;
  const value=speed?Math.trunc(wave*depth*4/(old?512:1024)):0;
  return value===0?0:old?value:-value;
}
function direct(api=require('../lib/it-voice-effects'),exhaustive=true) {
  const event=(command,parameter,channel=0,applied=true)=>({channel,applied,command,parameter,note:null,instrument:null,volume:null});
  const cs=()=>Array.from({length:64},()=>({foreground:null,volume:64}));
  const voice=(channel=0,id=1)=>({id,channel,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:32,pitchEnvelopeCents:0});
  const step=(e,c,v,command,p,tick=0)=>{e.advance({rowStart:tick===0,tick,commands:tick?[]:[event(command,p)]},c,v);for(const x of v)e.finishVoice(x);};
  let count=0;
  const bytes=exhaustive?Array.from({length:256},(_,i)=>i):[0,1,2,15,16,18,31,32,63,240,241,255];
  for(const flags of [5,13,21,29,37,45,53,61])for(const waveform of [0,1,2])for(const byte of bytes)for(const start of [0,1,14,32,50,63,64]) {
    const e=api.createVoiceEffects(flags),c=cs(),v=voice();c[0].foreground=0;
    step(e,c,[v],19,0x30+waveform);step(e,c,[v],8,0x48);
    for(let tick=1;tick<3;tick++)step(e,c,[v],null,null,tick);
    let phase=flags&16?8:12,volume=start;v.volume=start;
    for(let row=0;row<2;row++)for(let tick=0;tick<4;tick++) {
      step(e,c,[v],11,row?0:byte,tick);volume=volumeAt(volume,byte,tick);
      assert.equal(v.volume,volume,'K slide once');assert.equal(c[0].noteVolume,volume);
      assert.equal(v.effects.phase,phase,'H phase continued');
      assert.equal(v.effects.vibratoPeriod,offsetAt(phase,4,8,waveform,!!(flags&16)));
      assert.equal(v.effects.period,flags&8?2880:428);assert.equal(v.effects.targetPeriod,v.effects.period);
      if(tick>0||!(flags&16))phase=(phase+4)%64;count++;
    }
    const s=e.getState();assert.equal(s.channels[0].volumeMemory,byte);assert.equal(s.channels[0].phase,phase);
    assert.equal(s.channels[0].speed,4);assert.equal(s.channels[0].depth,8);assert.equal(s.sampleVibratoRng.draws,0);
  }
  // Source D/K/L byte sharing, H nibble memory, no-H initial zero, scope,
  // stopped voices, suppression, copies, reset, and host memory without slave.
  for(const ch of [0,1,63]) {
    const e=api.createVoiceEffects(13),c=cs();
    const row=(cmd,p,channel=ch,applied=true,voices=[])=>e.advance({rowStart:true,tick:0,commands:[event(cmd,p,channel,applied)]},c,voices);
    row(4,0x31);row(11,0);assert.equal(e.getState().channels[ch].parameter,0x31);
    row(11,0xf2);row(4,0);assert.equal(e.getState().channels[ch].parameter,0xf2);
    row(12,0x2f);row(11,0);assert.equal(e.getState().channels[ch].parameter,0x2f);
    row(11,0x77,ch,false);row(11,0);assert.equal(e.getState().channels[ch].volumeMemory,0x2f);
    row(11,0,(ch+1)%64);assert.equal(e.getState().channels[(ch+1)%64].volumeMemory,0);
    row(8,0x48);row(8,0x02);row(8,0x70);row(11,0x91);
    assert.equal(e.getState().channels[ch].speed,7);assert.equal(e.getState().channels[ch].depth,2);
    const copy=e.getState();copy.channels[ch].volumeMemory=0;assert.equal(e.getState().channels[ch].volumeMemory,0x91);
    const v=voice(ch);v.ended=true;c[ch].foreground=0;const before=plain(v);row(11,0x02,ch,true,[v]);assert.deepEqual(plain(v),before);
    e.reset();row(11,0);assert.equal(e.getState().channels[ch].volumeMemory,0);assert.equal(e.getState().channels[ch].speed,0);
  }
  {const e=api.createVoiceEffects(13),c=cs(),v=voice();c[0].foreground=0;
    step(e,c,[v],11,0x48);step(e,c,[v],null,null,1);assert.equal(v.effects.vibratoPeriod,0);assert.equal(e.getState().channels[0].speed,0);
    step(e,c,[v],8,0x48);step(e,c,[v],null,null,1);
    const phase=e.getState().channels[0].phase,tail=plain(v);v.foreground=false;const w=voice(0,2);c[0].foreground=1;
    step(e,c,[v,w],11,2);assert.equal(w.effects.phase,phase);assert.equal(v.volume,tail.volume);assert.equal(v.effects.vibratoPeriod,0);
    step(e,c,[v,w],8,0,0);assert.equal(w.effects.phase,e.getState().channels[0].phase-4); // same voice continues H
    w.id=3;step(e,c,[v,w],8,0);assert.equal(w.effects.phase,0); // H key resets
  }
  for(const parameter of [-1,256,1.5,NaN])assert.throws(()=>api.validateCommands([event(11,parameter)]),x=>x.code==='INVALID');
  for(let volume=193;volume<=202;volume++)assert.throws(()=>api.validateCommands([{...event(11,2),volume}]),x=>x.code==='UNSUPPORTED');
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Literal known H48 offsets at phases0,4,8 and K continuation12,16,20.
  // Base linear period2880; volume32,32,32 then32,30,28. Exact nearest PCM
  // is checked before any signal hash, with an independent accumulated cursor.
  {const r=make(),out=r.render(960);
    // Frequencies below derive from literal period offsets, independently of
    // production H and finishVoice, using the established linear bend units.
    const offsets=[0,-3,-5,-7,-7,-7],volumes=[32,32,32,32,30,28];let cursor=0;
    for(let frame=0;frame<960;frame++) {
      const tick=Math.floor(frame/160),freq=8363*2**((-offsets[tick]*800/12800)/12);
      const expected=Math.fround(wave[Math.min(wave.length-1,Math.floor(cursor+0.5))]/256*volumes[tick]/64);
      assert.equal(out.pcm[frame*2],expected);assert.equal(out.pcm[frame*2+1],expected);
      cursor=(cursor+freq/8000)%wave.length;
    }
    assert.deepEqual(plain(out.events.map(t=>fg(t).effects.vibratoPeriod)),offsets);assert.deepEqual(plain(out.events.map(t=>fg(t).volume)),volumes);
    near(r.getState().mixer.voices.find(Boolean).cursor,cursor,'cursor');assert(out.events.every(t=>fg(t).id===1));
  }
  // K = H continuation pitch + D simultaneous volume, never twice either.
  // Nonstandard C5, prior G/E, Old/linear flags, all S3 waves, envelopes,
  // periodic/random automatic vibrato and RV use their existing paths once.
  for(const flags of [5,13,21,29,37,45,53,61])for(const c5 of [8363,13842,44100])for(const waveform of [0,1,2]) {
    const rows=[[key()],[cell(5,5)],[cell(7,4,72)],[cell(19,0x30+waveform)],[h(0x48)],[k(2)],[k(0)],[h(0x02)],[h(0x70)],[k(0x2f)],[k(0)]];
    const o={flags,c5:[c5,c5],rows,vibrato:[[5,64,64,3]],envelopes:[[1,'pitch',[[0,2],[50,-4]],1]]};
    const a=make(o),b=make({...o,rows:rows.map(row=>row.map(c=>c[4]===11?cell(8,0,c[1],c[2],c[3],c[0]):c))});
    const x=a.render(5280),y=b.render(5280);let volume=32;
    for(let t=0;t<x.events.length;t++) {
      const v=fg(x.events[t]),w=fg(y.events[t]);
      if(t>=15&&t<21)volume=volumeAt(volume,2,t%3);else if(t>=27)volume=volumeAt(volume,0x2f,t%3);
      assert.equal(v.volume,volume);assert.equal(v.effects.period,w.effects.period);assert.equal(v.effects.targetPeriod,w.effects.targetPeriod);
      assert.equal(v.effects.phase,w.effects.phase);assert.equal(v.effects.vibratoPeriod,w.effects.vibratoPeriod);near(v.effects.frequencyHz,w.effects.frequencyHz);
      assert.deepEqual(plain(v.sampleVibrato),plain(w.sampleVibrato));assert.deepEqual(plain(v.envelopes),plain(w.envelopes));assert.equal(v.id,w.id);
    }
    assert.deepEqual(plain(a.getState().voice.effects.sampleVibratoRng),plain(b.getState().voice.effects.sampleVibratoRng));
  }
  // New K key carries host phase (primary K does not do H's reset); ordinary
  // H key still resets. Backgrounds retain slid volume/base and lose H offset.
  for(const nna of [0,1,2,3])for(const speed of [1,3]) {
    const o={nna:[nna,nna],speed,fadeouts:[[1,1]],rows:[[h(0x48,60,1,0,32)],[k(2,67,1,0,32)],[k(0)],[h(0,69,1,0,32)]]};
    const a=make(o),b=make(o),q=a.render(speed*4*160);
    assert.equal(fg(q.events[speed]).effects.phase,4*speed);assert.equal(fg(q.events[speed*3]).effects.phase,0);
    for(const t of q.events.slice(speed))for(const v of t.voices.filter(v=>!v.foreground&&!v.ended)) {assert.equal(v.effects.vibratoPeriod,0);assert.equal(v.effects.period,v.effects.basePeriod);}
    const pieces=[],events=[];const total=speed*4*160;let used=0;for(const n of [0,1,159,7,total-167]){const z=b.render(n);used+=n;pieces.push(...z.pcm);events.push(...z.events);}assert.equal(used,total);
    assert.deepEqual(pieces,Array.from(q.pcm));assert.deepEqual(plain(events),plain(q.events));assert.deepEqual(plain(a.getState()),plain(b.getState()));
    for(const action of ['reset','stop']){a[action]();if(action==='stop')a.reset();assert.deepEqual(Array.from(a.render(total).pcm),Array.from(q.pcm));}
    const player=require('../lib/it-bass-player'),p=player.create(moduleBytes(o),8000,4);player.pull(p,Math.min(801,total-1));
    const saved={...p,bytes:new Uint8Array(p.bytes)},tail=player.pull(p,399);assert.deepEqual(player.pull(saved,399),tail);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(saved)));player.dispose(p);player.dispose(saved);
  }
  // All256 K bytes at speed1 (fine/coarse15 tick0 behavior), shared D/L
  // memory across repeat and no-H rows; fresh reset clears both memories.
  for(let byte=0;byte<256;byte++) {
    const a=make({speed:1,rows:[[cell(4,byte)],[k(0,60,1,0,32)],[k(byte)],[k(0)]]}),q=a.render(640);
    let volume=32;for(const t of q.events.slice(1)){volume=volumeAt(volume,byte,0);assert.equal(fg(t).volume,volume);assert.equal(fg(t).effects.vibratoPeriod,0);}
  }
  {const o={speed:2,rows:[[k(0,60,1,0,32)],[h(0x48)],[cell(4,2)],[cell(2,0)]]};const a=make(o,{repeat:1}),q=a.render(1920);
    assert.equal(fg(q.events[8]).volume,32);assert.equal(fg(q.events[9]).volume,30);assert(fg(q.events[8]).effects.phase>0);
    a.reset();const b=a.render(320);assert.equal(fg(b.events[1]).volume,32);assert.equal(fg(b.events[1]).effects.vibratoPeriod,0);}
  // RV gain applies exactly once, K changes raw note volume only; it draws no
  // extra sample/pan/volume randomness and never re-allocates a note-less row.
  {const o={random:[17,0],swing:[57,0],nna:[1,1],rows:[[h(0x48,60,1,0,32)],[k(2)],[k(0)]]};const a=make(o),b=make({...o,rows:o.rows.map(row=>row.map(c=>c[4]===11?cell(8,0):c))});const q=a.render(1440),z=b.render(1440);
    for(let i=0;i<q.events.length;i++){assert.deepEqual(plain(fg(q.events[i]).volumeSwing),plain(fg(z.events[i]).volumeSwing));assert.equal(fg(q.events[i]).id,1);}
    for(const field of ['rng','volumeSwingRng'])assert.deepEqual(plain(a.getState().voice[field]),plain(b.getState().voice[field]));}
  // Physical end never gets modified; logical silence keeps host memory.
  for(const samples of [[{pcm:[1],loop:null}],[{pcm:wave,globalVolume:0}]]){const a=make({samples,rows:[[key()],[k(2)],[k(0)],[k(0,60,1,0,32)]]});const q=a.render(1920);assert.equal(a.getState().voice.effects.channels[0].volumeMemory,2);assert(q.events.slice(3,9).every(t=>t.voices.every(v=>v.ended||v.id===1)));}
  // Whole-row atomic refusal before lower host allocations/RNG. Reuse all
  // prior G/DCT/PPS/RV/instrument-only boundaries, no lifecycle expansion.
  const {decode}=require('./test-it-voice-effects');
  for(const bad of [k(2,60,1,1,193),k(2,null,1,1),k(2,254,1,1)]) {
    const f=decode(moduleBytes({random:[13,0],rows:[[key(),bad]]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true});const seq=require('../lib/it-sequencer').createSequencer(f.header,f.patterns),before=plain(c.getState());
    assert.throws(()=>c.advance(seq.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const song={nna:[1,1],rows:[[h(0x48,60,1,0,32)],[key(64)],[k(2)],[k(0,67,1,0,32)],[k(0x2f)],[k(0)]]},raw=moduleBytes(song);
  const control=bytes=>{const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}};
  const a=fixture(module);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw));
    for(const command of [null,8,4]){const rows=song.rows.map(row=>row.map(c=>c[4]===11?cell(command,command===null?null:command===8?0:c[5],c[1],c[2],c[3],c[0]):c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows})));}
    const literal=song.rows.map((row,index)=>row.map(c=>c[4]===11&&c[5]===0?[...c.slice(0,5),index<4?2:0x2f]:c));assert.deepEqual(pcm,control(moduleBytes({...song,rows:literal})));
    const wrong=song.rows.map(row=>row.map(c=>c[4]===11&&c[5]===0?[...c.slice(0,5),0x30]:c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:wrong})));
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=2);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(91);const tail=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=saved;const m=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),tail);assert.equal(registry.digests().audio,digest);
    const rec=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(rec.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE public BASS K submitted PCM/OFF/H-only/D-only/memory/literal/restart/live-NNA-snapshot/stop/free');
}
if(require.main===module) {
  const count=direct();suite();const umd=browser();suite(umd.renderer,umd.voice);
  const mutations=[
    ['shared memory','c.parameter = c.volumeMemory;','c.parameter = e.command === 11 ? p : c.volumeMemory;'],
    ['H memory','c.command = e.command === 11 ? 11 : 4;','if (e.command === 11) { c.speed = p >> 4; c.depth = p & 15; } c.command = e.command === 11 ? 11 : 4;'],
    ['K dispatch','c.command = e.command === 11 ? 11 : 4;','c.command = 4;'],
    ['D tick','if (c.command === 4 || c.command === 11)','if (c.command === 4)'],
    ['double slide','clamp(v.volume + delta, 0, 64)','clamp(v.volume + delta * (c.command === 11 ? 2 : 1), 0, 64)'],
    ['double phase','e.phase = c.phase; e.waveform = c.waveform;\n            if (!first || !old) c.phase = (c.phase + c.speed) & 63;','e.phase = c.phase; e.waveform = c.waveform;\n            if (!first || !old) c.phase = (c.phase + c.speed * (c.command === 11 ? 2 : 1)) & 63;'],
    ['K note reset','if (c.command !== 11) c.phase = 0;','c.phase = 0;'],
    ['fine priority','if (lo === 15 && hi)','if (lo === 15 && hi && hi !== 15)'],
    ['tick0','else if (!first || hi === 15 || lo === 15)','else if (!first)'],
    ['nibble priority','delta = hi ? hi : -lo','delta = lo ? -lo : hi'],
    ['scope','if (!v.foreground) continue;','if (!v.foreground && c.command !== 11) continue;'],
    ['base overwrite','e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;','e.period += offset; e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;'],
    ['clamp','clamp(v.volume + delta, 0, 64)','v.volume + delta'],
    ['reset','channels = Array.from','channels = channels || Array.from'],
    ['admission','if (e.command === 11 && e.volume >= 193 && e.volume <= 202)','if (false)'],
  ];
  for(const [name,from,to]of mutations){const source=fs.readFileSync(require.resolve('../lib/it-voice-effects'),'utf8');assert(source.includes(from),name+' anchor');const e=require('./test-it-voice-effects').browser(source.replace(from,to)).effects,m=browser({'it-voice-effects':[from,to]});assert.throws(()=>{direct(e,false);suite(m.renderer,m.voice);},undefined,name+' must be RED');}
  console.log(`PASS IT Kxx ${count} independent tick vectors/UMD/marker PCM/composition/lifecycle; ${mutations.length} mutants RED`);
}
module.exports={moduleBytes,direct,suite,publicSuite,volumeAt,offsetAt};

'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer'),renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,v=32)=>cell(null,null,n,i,v,ch);
const u=(p,n=null,i=null,ch=0,v=null)=>cell(21,p,n,i,v,ch);
const h=(p,n=null,i=null,ch=0,v=null)=>cell(8,p,n,i,v,ch);
const fg=(t,ch=0)=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
// CC0 authored asymmetric nonperiodic marker, no original media.
const wave=Int8Array.from({length:1024},(_,i)=>((i*73 ^ i>>>2)&255)-128);
function moduleBytes(o={}) {return base({speed:3,c5:[8363,8363],channelPan:16,samples:[{pcm:wave},{pcm:wave}],rows:[[u(0x4f,60,1,0,32)],[u(0)],[h(0)],[u(0x02)],[cell(11,2)]],...o});}
const near=(a,b,label='pitch')=>assert(Math.abs(a-b)<=Math.max(1,Math.abs(b))*2e-12,`${label}: ${a} != ${b}`);
// Separate arithmetic reference in quarter-H depth units. Signed BigInt
// division explicitly truncates toward zero. No production table is read.
function offsetAt(phase,speed,quarterDepth,waveform,old) {
  const wave=waveform===0?Math.trunc(255*Math.sin(phase*Math.PI/32)):
    waveform===1?255-phase*8:phase<32?255:0;
  const magnitude=speed?Number(BigInt(wave)*BigInt(quarterDepth)/BigInt(old?512:1024)):0;
  return magnitude===0?0:old?magnitude:-magnitude;
}
function direct(api=require('../lib/it-voice-effects'),exhaustive=true) {
  const event=(command,parameter,channel=0,applied=true,note=null)=>({channel,applied,command,parameter,note,instrument:null,volume:null});
  const cs=()=>Array.from({length:64},()=>({foreground:null,volume:64}));
  const voice=(channel=0,id=1)=>({id,channel,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:32,pitchEnvelopeCents:0});
  const step=(e,c,v,cmd,p,tick=0,note=null)=>{e.advance({rowStart:tick===0,tick,commands:tick?[]:[event(cmd,p,0,true,note)]},c,v);for(const x of v)e.finishVoice(x);};
  let count=0;
  const bytes=exhaustive?Array.from({length:256},(_,i)=>i):[0,1,2,4,15,16,18,31,32,63,240,241,255];
  for(const flags of [5,13,21,29,37,45,53,61])for(const waveform of [0,1,2])for(const byte of bytes)for(const start of [0,15,16,31,32,47,63]) {
    const e=api.createVoiceEffects(flags),c=cs(),v=voice();c[0].foreground=0;
    step(e,c,[v],19,0x30+waveform);e.advance({rowStart:true,tick:0,commands:[]},c,[v]);
    // Reach each boundary using real H ticks, then start U without a key.
    step(e,c,[v],8,0x10);for(let n=0;n<start;n++)step(e,c,[v],null,null,1);
    let phase=e.getState().channels[0].phase,depth=0,speed=1;
    for(let row=0;row<2;row++)for(let tick=0;tick<4;tick++) {
      if(!row&&!tick){if(byte>>4)speed=byte>>4;if(byte&15)depth=byte&15;}
      step(e,c,[v],21,row?0:byte,tick);
      assert.equal(v.effects.phase,phase);assert.equal(v.effects.vibratoPeriod,offsetAt(phase,speed,depth,waveform,!!(flags&16)));
      assert.equal(v.effects.period,flags&8?2880:428);assert.equal(v.effects.basePeriod,v.effects.period);assert.equal(v.effects.targetPeriod,v.effects.period);
      assert.equal(v.volume,32);assert.equal(v.id,1);
      if(tick>0||!(flags&16))phase=(phase+speed)%64;count++;
    }
    const s=e.getState();assert.equal(s.channels[0].speed,speed);assert.equal(s.channels[0].depth,depth/4);assert.equal(s.channels[0].phase,phase);assert.equal(s.sampleVibratoRng.draws,0);
  }
  // All previous/current bytes, both direction changes. Memory stores an
  // effective depth, not a U nibble reinterpreted when dispatch changes.
  for(const previous of bytes)for(const current of bytes)for(const [a,b]of [[8,21],[21,8],[21,21]]) {
    const e=api.createVoiceEffects(13),c=cs();step(e,c,[],a,previous);step(e,c,[],b,current);
    const s=e.getState().channels[0];assert.equal(s.speed,current>>4||previous>>4);
    assert.equal(s.depth,(current&15)?(current&15)/(b===21?4:1):(previous&15)/(a===21?4:1));
    step(e,c,[],11,0xf2);assert.equal(e.getState().channels[0].depth,s.depth);
  }
  {const e=api.createVoiceEffects(13),c=cs(),v=voice();c[0].foreground=0;
    step(e,c,[v],21,0);step(e,c,[v],null,null,1);assert.equal(v.effects.vibratoPeriod,0);assert.equal(e.getState().channels[0].speed,0);
    for(const [cmd,p,expected]of [[8,0x48,8],[21,0,8],[21,2,.5],[8,0,.5],[11,0x72,.5],[8,0x03,3],[21,0x70,3]]){step(e,c,[v],cmd,p);assert.equal(e.getState().channels[0].depth,expected);}
    const before=e.getState().channels[0].phase;v.foreground=false;const w=voice(0,2);c[0].foreground=1;
    step(e,c,[v,w],21,0,0,67);assert.equal(w.effects.phase,0);assert.equal(v.effects.vibratoPeriod,0);assert.equal(v.effects.period,v.effects.basePeriod);
    const phase=e.getState().channels[0].phase;step(e,c,[v,w],null,null);assert.equal(e.getState().channels[0].phase,phase);assert.equal(w.effects.vibratoPeriod,0);
    step(e,c,[v,w],21,0);assert.equal(w.effects.phase,phase);assert(before>0);
    // A special key U resets the host oscillator too, unlike H's pitched-only reset.
    step(e,c,[v,w],21,0,0,255);assert.equal(w.effects.phase,0);
    const copy=e.getState();copy.channels[0].depth=99;assert.notEqual(e.getState().channels[0].depth,99);
    w.ended=true;const stopped=plain(w);step(e,c,[v,w],21,0xff);assert.deepEqual(plain(w),stopped);
    e.reset();step(e,c,[],21,0);assert.equal(e.getState().channels[0].depth,0);assert.equal(e.getState().channels[0].phase,0);
  }
  for(const ch of [0,1,63]){const e=api.createVoiceEffects(13),c=cs();e.advance({rowStart:true,tick:0,commands:[event(21,0xa7,ch)]},c,[]);e.advance({rowStart:true,tick:0,commands:[event(21,0xff,ch,false)]},c,[]);assert.equal(e.getState().channels[ch].depth,1.75);assert.equal(e.getState().channels[(ch+1)%64].depth,0);}
  for(const parameter of [-1,256,1.5,NaN])assert.throws(()=>api.validateCommands([event(21,parameter)]),x=>x.code==='INVALID');
  for(let volume=193;volume<=202;volume++)assert.throws(()=>api.validateCommands([{...event(21,2),volume}]),x=>x.code==='UNSUPPORTED');
  for(const [command,p]of [[26,1],[19,0x33],[19,0x72]])assert.throws(()=>api.validateCommands([event(command,p)]),x=>x.code==='UNSUPPORTED');
  return count;
}
function literalPCM(ramp=false) {
  const out=Buffer.alloc((1440+(ramp?8:0))*4),offsets=[0,-1,-2,-3,-3,-3,0,0,0];let cursor=0,last=[];
  for(let f=0;f<1440;f++){const sample=wave[Math.min(wave.length-1,Math.floor(cursor+.5))]/128*.5,fade=ramp?Math.min(1,(f+1)/8):1;
    last=[sample*.75*fade,sample*.25*fade];for(let ch=0;ch<2;ch++)out.writeInt16LE(Math.trunc(Math.fround(last[ch])*16384),f*4+ch*2);
    cursor=(cursor+8363*2**(-offsets[Math.floor(f/160)]/192)/8000)%wave.length;}
  if(ramp)for(let f=0;f<8;f++)for(let ch=0;ch<2;ch++)out.writeInt16LE(Math.trunc(Math.fround(last[ch]*(7-f)/8)*16384),(1440+f)*4+ch*2);
  return out;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Literal U4F phases0,4,8,12,16,20: offsets0,-1,-2,-3,-3,-3.
  // Asymmetric pan64 gives L/R3:1. Absolute nearest cursor/PCM precede hashes.
  {const a=make({rows:[[u(0x4f,60,1,0,32)],[u(0)]]}),q=a.render(960),offsets=[0,-1,-2,-3,-3,-3];let cursor=0;
    for(let f=0;f<960;f++){const tick=Math.floor(f/160),frequency=8363*2**(-offsets[tick]/192),s=wave[Math.min(wave.length-1,Math.floor(cursor+.5))]/128*.5;
      assert.equal(q.pcm[f*2],Math.fround(s*.75));assert.equal(q.pcm[f*2+1],Math.fround(s*.25));cursor=(cursor+frequency/8000)%wave.length;}
    assert.deepEqual(plain(q.events.map(t=>fg(t).effects.vibratoPeriod)),offsets);near(a.getState().mixer.voices.find(Boolean).cursor,cursor,'literal cursor');
    const coarse=make({rows:[[h(0x4f,60,1,0,32)],[h(0)]]}).render(960);assert.notDeepEqual(Array.from(q.pcm),Array.from(coarse.pcm));assert(Math.abs(fg(coarse.events[4]).effects.vibratoPeriod)>Math.abs(offsets[4])*3);
  }
  // Independent host clock across H->U->H00->U00->K, neutral, new keys,
  // SE repeated rows, waveforms, and all eight flags. Pitch calculation reads
  // current base slide/target, then adds envelope and sample modulation once.
  for(const flags of [5,13,21,29,37,45,53,61])for(const c5 of [8363,13842,44100])for(const waveform of [0,1,2]) {
    const rows=[[key()],[cell(5,5)],[cell(7,4,72)],[cell(19,0x30+waveform)],[h(0x48)],[u(0)],[u(0x02)],[h(0)],[u(0x70)],[cell(11,2)],[key(69)],[u(0)],[cell(19,0xe1)],[u(0)]];
    const o={flags,c5:[c5,c5],rows,vibrato:[[5,64,64,3]],envelopes:[[1,'pitch',[[0,2],[50,-4]],1]],random:[13,0],swing:[0,0]};
    const a=make(o),q=a.render(rows.length*3*160);let speed=0,depth=0,phase=0,id=null,command=null;
    for(const t of q.events){const v=fg(t);if(!v)continue;
      const row=t.row,tick=t.tick,entry=rows[row]?.[0],cmd=entry?.[4],p=entry?.[5]||0;
      if(tick===0){command=cmd;if(cmd===8||cmd===21){if(p>>4)speed=p>>4;if(p&15)depth=(p&15)*(cmd===8?4:1);if(cmd===21&&entry[1]!==null)phase=0;}}
      if(id!==v.id){id=v.id;if(command!==11)phase=0;}
      const active=[8,11,21].includes(command),offset=active?offsetAt(phase,speed,depth,waveform,!!(flags&16)):0;
      assert.equal(v.effects.vibratoPeriod,offset);if(active){assert.equal(v.effects.phase,phase);if(tick>0||!(flags&16))phase=(phase+speed)%64;}
      const e=v.effects,pitch=Math.max(.1,e.period)+offset;
      const bend=flags&8?Math.trunc(800*((240-e.tunedNote)*16-pitch)):(n=>n<0?-Math.round(-n):Math.round(n))(153600*Math.log2((13696/2**(e.tunedNote/12))/pitch));
      const total=bend+Math.trunc(v.pitchEnvelopeCents*128)+v.sampleVibrato.slide*200;
      near(e.frequencyHz,428*8363/(13696/2**((e.tunedNote+total/12800)/12)));assert.equal(e.pitchBend128,total);
      assert.equal(e.publicPeriod,Math.max(4096,Math.min(2147483647,Math.trunc(e.mixPeriod*4096))));
    }
    assert.equal(a.getState().voice.effects.channels[0].phase,phase);
    // U changes neither allocation/RNG nor base/target/envelope/sample history.
    const b=make({...o,rows:rows.map(r=>r.map(c=>c[4]===21?cell(8,c[5],c[1],c[2],c[3],c[0]):c))}),z=b.render(rows.length*3*160);
    for(let i=0;i<q.events.length;i++){const v=fg(q.events[i]),w=fg(z.events[i]);if(!v||!w)continue;for(const k of ['id','pitchBase','envelopes','sampleVibrato','mappedNote'])assert.deepEqual(plain(v[k]),plain(w[k]));assert.equal(v.effects.period,w.effects.period);assert.equal(v.effects.basePeriod,w.effects.basePeriod);assert.equal(v.effects.targetPeriod,w.effects.targetPeriod);}
    for(const f of ['rng','volumeSwingRng'])assert.deepEqual(plain(a.getState().voice[f]),plain(b.getState().voice[f]));assert.deepEqual(plain(a.getState().voice.effects.sampleVibratoRng),plain(b.getState().voice.effects.sampleVibratoRng));
  }
  for(const nna of [0,1,2,3])for(const speed of [1,3])for(const ramp of [false,true]) {
    const o={nna:[nna,nna],random:[13,0],swing:[27,0],speed,fadeouts:[[1,1]],rows:[[u(0x4f,60,1,0,32)],[u(0,67,1,0,32)],[u(0)],[cell(11,2,69,1,32)]]},total=speed*4*160;
    const a=make(o,{ramp}),b=make(o,{ramp}),q=a.render(total);
    assert.equal(fg(q.events[speed]).effects.phase,0);assert.equal(fg(q.events[speed*3]).effects.phase,8*speed);
    for(const t of q.events)for(const v of t.voices.filter(v=>!v.foreground&&!v.ended)){assert.equal(v.effects.vibratoPeriod,0);assert.equal(v.effects.period,v.effects.basePeriod);}
    const pcm=[],events=[];for(const n of [0,1,159,7,total-167]){const x=b.render(n);pcm.push(...x.pcm);events.push(...x.events);}assert.deepEqual(pcm,Array.from(q.pcm));assert.deepEqual(plain(events),plain(q.events));assert.deepEqual(plain(a.getState()),plain(b.getState()));
    for(const action of ['reset','stop']){a[action]();if(action==='stop')a.reset();assert.deepEqual(Array.from(a.render(total).pcm),Array.from(q.pcm));}
    const player=require('../lib/it-bass-player'),p=player.create(moduleBytes(o),8000,4);player.pull(p,Math.min(801,total-1));const saved={...p,bytes:new Uint8Array(p.bytes)},tail=player.pull(p,399);assert.deepEqual(player.pull(saved,399),tail);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(saved)));player.dispose(p);player.dispose(saved);
  }
  for(const samples of [[{pcm:[1],loop:null}],[{pcm:wave,globalVolume:0}]]){const a=make({samples,rows:[[key()],[u(0x4f)],[u(0)],[u(0,60,1,0,32)]]});a.render(1920);assert.equal(a.getState().voice.effects.channels[0].depth,3.75);}
  // An SE on a different host repeats the actual U row without a second key.
  for(const flags of [13,29]){const a=make({flags,rows:[[u(0x4f,60,1,0,32),cell(19,0xe1,null,null,null,1)]]}),q=a.render(960);let phase=0;for(const t of q.events){assert.equal(fg(t).effects.phase,phase);if(t.tick>0||!(flags&16))phase=(phase+4)%64;}assert(q.events.length===6);}
  // Zero speed remembers fine depth but cannot produce a square DC bend.
  {const e=require('../lib/it-voice-effects').createVoiceEffects(13);e.validateCommands([]);const a=make({rows:[[cell(19,0x32,60,1,32)],[u(0x0f)],[u(0)]]}),q=a.render(1440);for(const t of q.events)assert.equal(fg(t).effects.vibratoPeriod,0);}
  // Repeat preserves effective memory, reset clears it. SE cycles repeat tick0.
  {const a=make({speed:2,rows:[[u(0,60,1,0,32)],[h(0x48)],[u(0x02)],[cell(2,0)]]},{repeat:1}),q=a.render(2560);assert.equal(fg(q.events[8]).effects.vibratoPeriod,offsetAt(0,4,2,0,false));assert.equal(fg(q.events[9]).effects.vibratoPeriod,offsetAt(4,4,2,0,false));a.reset();assert.equal(fg(a.render(321).events[1]).effects.vibratoPeriod,0);}
  const {decode}=require('./test-it-voice-effects');
  for(const bad of [u(2,60,1,1,193),u(2,null,1,1),u(2,254,1,1),cell(19,0x33,60,1,32,1)]){const f=decode(moduleBytes({random:[13,0],rows:[[key(),bad]]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=require('../lib/it-sequencer').createSequencer(f.header,f.patterns),before=plain(c.getState());assert.throws(()=>c.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);}
}
async function publicSuite(module,ramp=0) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const song={nna:[1,1],rows:[[h(0x48,60,1,0,32)],[u(0x42)],[u(0,67,1,0,32)],[h(0)],[u(0x70)],[cell(11,2)]]},raw=moduleBytes(song),flags=ramp;
  const control=bytes=>{const p=player.create(bytes,8000,flags);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}};
  const a=fixture(module);try{
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const handle=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,flags,8000]);assert.equal(handle>>>24,0xb3);a.put(ptr,Buffer.alloc(raw.length));assert.equal(a.call('BASS_ChannelPlay',[handle,1]),1);
    const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw));
    for(const command of [null,8]){const rows=song.rows.map(row=>row.map(c=>c[4]===21?cell(command,command===null?null:c[5],c[1],c[2],c[3],c[0]):c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows})));}
    const literal=song.rows.map((row,index)=>row.map(c=>index===2?u(0x42,c[1],c[2],c[0],c[3]):index===4?u(0x72):c));assert.deepEqual(pcm,control(moduleBytes({...song,rows:literal})));
    const wrong=song.rows.map((row,index)=>row.map(c=>index===3?h(0x48):c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:wrong})));
    const n=a.records.length;a.call('BASS_ChannelPlay',[handle,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    assert(player.inspect(a.music().records.get(handle)).voice.voices.filter(v=>v&&!v.ended).length>=2);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(91);const tail=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=saved;const m=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),tail);assert.equal(registry.digests().audio,digest);
    const rec=a.music().records.get(handle);a.call('BASS_ChannelStop',[handle]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[handle,1]);assert.equal(a.call('BASS_MusicFree',[handle]),1);assert.equal(rec.bytes,null);const simple=moduleBytes({rows:[[u(0x4f,60,1,0,32)],[u(0)],[cell(3,0)]]}),expected=literalPCM(!!(flags&0x200));
    const sp=a.alloc(simple.length);a.put(sp,simple);const sh=a.call('BASS_MusicLoad',[1,sp,0,0,simple.length,flags,8000]),startSimple=a.records.length;a.call('BASS_ChannelPlay',[sh,1]);
    assert.deepEqual(Buffer.concat(a.records.slice(startSimple).map(r=>r.pcm)),expected,'ALL submitted independent literal fine PCM, including drain');a.tick(2000);assert.equal(a.call('BASS_ChannelIsActive',[sh]),0);a.call('BASS_MusicFree',[sh]);
    const path=a.alloc(64);a.put(path,Buffer.from('C:\\fine-vibrato.it\0'));a.vfs.files.set('c:\\fine-vibrato.it',{data:Buffer.from(simple),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]),startFile=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(startFile).map(r=>r.pcm)),expected);a.call('BASS_MusicFree',[fh]);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}console.log('PASS checked-PE public BASS U fine/memory/OFF/H/restart/live-NNA-snapshot/stop/free ramp='+ramp);
}
if(require.main===module) {
  const count=direct();suite();const umd=browser();suite(umd.renderer,umd.voice);
  const mutations=[
    ['U nibble memory','if (p & 15) c.depth = (p & 15) / 4;','c.depth = (p & 15) / 4;'],
    ['U speed memory','if (p >> 4) c.speed = p >> 4;\n              if (p & 15) c.depth = (p & 15) / 4;','c.speed = p >> 4;\n              if (p & 15) c.depth = (p & 15) / 4;'],
    ['fine amplitude','c.depth = (p & 15) / 4','c.depth = (p & 15)'],
    ['wrong shared memory','if (p & 15) c.depth = (p & 15) / 4;','if (p & 15) c.fineDepth = (p & 15) / 4;'],
    ['dispatch','c.command = 21;','c.command = null;'],
    ['double phase','e.phase = c.phase; e.waveform = c.waveform;\n            if (!first || !old) c.phase = (c.phase + c.speed) & 63;','e.phase = c.phase; e.waveform = c.waveform;\n            if (!first || !old) c.phase = (c.phase + c.speed * (c.command === 21 ? 2 : 1)) & 63;'],
    ['old tick0','e.phase = c.phase; e.waveform = c.waveform;\n            if (!first || !old) c.phase','e.phase = c.phase; e.waveform = c.waveform;\n            if (true) c.phase'],
    ['lookup order','\n            const wave = c.waveform === 0 ? sine[c.phase]','\n            const wave = c.waveform === 0 ? sine[(c.phase + c.speed) & 63]'],
    ['sign','e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;','e.vibratoPeriod = offset === 0 ? 0 : old ? -offset : offset;'],
    ['new key','if (e.note !== null) c.phase = 0;','if (false) c.phase = 0;'],
    ['base overwrite','e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;','e.period += offset; e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;'],
    ['scope','if (!v.foreground) continue;','if (!v.foreground && c.command !== 21) continue;'],
    ['reset','channels = Array.from','channels = channels || Array.from'],
    ['admission','if (e.command === 21 && e.volume >= 193 && e.volume <= 202)','if (false)'],
    ['clamp','clamp(Math.trunc(e.mixPeriod * 4096), 4096, 2147483647)','Math.trunc(e.mixPeriod * 4096)'],
  ];
  // Explicit extreme pitch rails make clamp corruption observable.
  function rails(api){for(const [note,c5,expected]of [[119,0xffffffff,4096],[1,1,2147483647]]){const e=api.createVoiceEffects(13),v={id:1,channel:0,foreground:true,mappedNote:note,pitchBase:{c5Speed:c5},volume:32,pitchEnvelopeCents:0},c=Array.from({length:64},()=>({foreground:null,volume:64}));c[0].foreground=0;e.advance({rowStart:true,tick:0,commands:[{channel:0,applied:true,command:21,parameter:0xff,note:null,instrument:null,volume:null}]},c,[v]);e.finishVoice(v);assert.equal(v.effects.publicPeriod,expected);}}
  rails(require('../lib/it-voice-effects'));
  for(const [name,from,to]of mutations){const source=fs.readFileSync(require.resolve('../lib/it-voice-effects'),'utf8');assert(source.includes(from),name+' anchor');const e=require('./test-it-voice-effects').browser(source.replace(from,to)).effects,m=browser({'it-voice-effects':[from,to]});assert.throws(()=>{direct(e,false);suite(m.renderer,m.voice);rails(e);},undefined,name+' must be RED');}
  console.log(`PASS IT Uxx ${count} independent ticks / shared effective nibble memory / literal PCM / UMD / composition / lifecycle; ${mutations.length} mutants RED`);
}
module.exports={moduleBytes,direct,suite,publicSuite,offsetAt,wave,literalPCM};

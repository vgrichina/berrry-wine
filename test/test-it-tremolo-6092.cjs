'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,v=32)=>cell(null,null,n,i,v,ch);
const r=(p,n=null,i=null,ch=0,v=null)=>cell(18,p,n,i,v,ch);
const fg=(t,ch=0)=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
// CC0 authored markers, no retained recording or original media dependency.
const wave=Int8Array.from({length:1024},(_,i)=>((i*73 ^ i>>>2)&255)-128);
function moduleBytes(o={}) {return base({speed:3,c5:[8363,8363],samples:[{pcm:wave},{pcm:wave}],rows:[[r(0x48,60,1,0,32)],[r(0x02)],[r(0)]],...o});}
const clamp=n=>Math.max(0,Math.min(64,n));
// Independent arithmetic: explicit signed sine rounding and BigInt floor.
function waveAt(phase,waveform) {
  if(waveform===1)return Math.floor((128-phase)/2);
  if(waveform===2)return phase<128?64:0;
  const x=64*Math.sin(phase*Math.PI/128);return (x<0?-1:1)*Math.floor(Math.abs(x)+.5)||0;
}
function audible(base,wave,depth) {const n=BigInt(wave)*BigInt(depth)*4n+128n;return clamp(base+Number(n>=0n?n/256n:-((-n+255n)/256n)));}
function direct(api=require('../lib/it-voice-effects'),exhaustive=true) {
  const event=(command,parameter,ch=0,applied=true)=>({channel:ch,applied,command,parameter,note:null,instrument:null,volume:null});
  const cs=()=>Array.from({length:64},()=>({foreground:null,volume:64}));
  const voice=(id=1,ch=0)=>({id,channel:ch,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:32,pitchEnvelopeCents:0});
  const step=(e,c,v,cmd,p,tick=0,ch=0,applied=true)=>{e.advance({rowStart:tick===0,tick,commands:tick?[]:[event(cmd,p,ch,applied)]},c,v);for(const x of v)e.finishVoice(x);};
  const bytes=exhaustive?Array.from({length:256},(_,i)=>i):[0,1,2,15,16,18,31,32,63,240,241,255];let count=0;
  for(const flags of [5,13,21,29,37,45,53,61])for(const waveform of [0,1,2])for(const byte of bytes)for(const start of [0,1,14,32,50,63,64]) {
    const e=api.createVoiceEffects(flags),c=cs(),v=voice();c[0].foreground=0;
    step(e,c,[v],19,0x40+waveform);step(e,c,[v],18,0x48);
    for(let t=1;t<3;t++)step(e,c,[v],null,null,t);
    let phase=flags&16?32:48,last=waveAt(phase,waveform),speed=(byte>>4||4)*4,depth=(byte&15||8)*2;v.volume=start;
    for(let row=0;row<2;row++)for(let tick=0;tick<4;tick++) {
      if(tick>0||!(flags&16)){phase=(phase+speed)%256;last=waveAt(phase,waveform);}
      step(e,c,[v],18,row?0:byte,tick);
      assert.equal(v.volume,start,'base volume');assert.equal(c[0].noteVolume,start);
      assert.equal(v.effects.tremoloVolume,audible(start,last,depth),'temporary volume');
      const s=e.getState().channels[0];assert.equal(s.tremoloPhase,phase);assert.equal(s.tremoloLastWave,last);assert.equal(s.tremoloSpeed,speed);assert.equal(s.tremoloDepth,depth);
      assert.equal(v.effects.period,flags&8?2880:428);assert.equal(v.effects.targetPeriod,v.effects.period);assert.equal(v.effects.vibratoPeriod,0);count++;
    }
    assert.equal(e.getState().sampleVibratoRng.draws,0);
  }
  for(const ch of [0,1,63]) {
    const e=api.createVoiceEffects(13),c=cs();step(e,c,[],18,0x48,0,ch);step(e,c,[],18,0x02,0,ch);step(e,c,[],18,0x70,0,ch);step(e,c,[],18,0,0,ch);
    let s=e.getState().channels[ch];assert.equal(s.tremoloSpeed,28);assert.equal(s.tremoloDepth,4);assert.equal(s.tremoloPhase,undefined);
    step(e,c,[],18,0xff,0,ch,false);assert.equal(e.getState().channels[ch].tremoloSpeed,28);
    const v=voice(1,ch);c[ch].foreground=0;step(e,c,[v],18,0,0,ch);assert.equal(v.effects.tremoloVolume,35);
    const phase=e.getState().channels[ch].tremoloPhase;v.foreground=false;const w=voice(2,ch);c[ch].foreground=1;step(e,c,[v,w],18,0,0,ch);
    assert.equal(e.getState().channels[ch].tremoloPhase,(phase+28)%256);assert.equal(v.effects.tremoloVolume,v.volume);assert.equal(v.id,1);assert.equal(w.id,2);
    step(e,c,[v,w],4,2,0,ch);step(e,c,[v,w],null,null,1,ch);assert.equal(w.volume,30);assert.equal(w.effects.tremoloVolume,30,'D after R has current base');
    step(e,c,[v,w],11,0,0,ch);step(e,c,[v,w],null,null,1,ch);assert.equal(w.volume,28);assert.equal(w.effects.tremoloVolume,28,'K after R');
    w.ended=true;const before=plain(w),oldPhase=e.getState().channels[ch].tremoloPhase;step(e,c,[w],18,0,0,ch);assert.deepEqual(plain(w),before);assert.equal(e.getState().channels[ch].tremoloPhase,oldPhase);
    e.reset();step(e,c,[],18,0,0,ch);s=e.getState().channels[ch];assert.equal(s.tremoloSpeed,0);assert.equal(s.tremoloDepth,0);
  }
  // All nibble-memory sequences, independent of voice allocation.
  for(const previous of bytes)for(const p of bytes){const e=api.createVoiceEffects(13),c=cs();step(e,c,[],18,previous);step(e,c,[],18,p);const s=e.getState().channels[0];assert.equal(s.tremoloSpeed,(p>>4||previous>>4)*4);assert.equal(s.tremoloDepth,(p&15||previous&15)*2);assert.equal(e.getState().channels[1].tremoloDepth,undefined);}
  // Zero speed does not disable a square's DC offset. S4 never retriggers.
  for(const flags of [13,29]){const e=api.createVoiceEffects(flags),c=cs(),v=voice();c[0].foreground=0;step(e,c,[v],19,0x42);step(e,c,[v],18,0x08);assert.equal(v.effects.tremoloVolume,flags&16?32:48);step(e,c,[v],null,null,1);assert.equal(v.effects.tremoloVolume,48);step(e,c,[v],19,0x40);step(e,c,[v],18,0);assert.equal(v.effects.tremoloVolume,flags&16?48:32);}
  for(const parameter of [-1,256,1.5,NaN])assert.throws(()=>api.validateCommands([event(18,parameter)]),x=>x.code==='INVALID');
  for(let p=0x43;p<=0x4f;p++)assert.throws(()=>api.validateCommands([event(19,p)]),x=>x.code==='UNSUPPORTED');
  for(let volume=193;volume<=202;volume++)assert.throws(()=>api.validateCommands([{...event(18,2),volume}]),x=>x.code==='UNSUPPORTED');
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Literal temporary volumes and marker PCM before any hashes. Constant
  // pitch, independent nearest cursor and pan; no effect-phase-derived PCM.
  {const a=make(),out=a.render(960),volumes=[38,43,47,36,36,35];let cursor=0;
    for(let frame=0;frame<960;frame++){const expected=Math.fround(wave[Math.min(wave.length-1,Math.floor(cursor+.5))]/256*volumes[Math.floor(frame/160)]/64);assert.equal(out.pcm[2*frame],expected);assert.equal(out.pcm[2*frame+1],expected);cursor=(cursor+8363/8000)%wave.length;}
    assert.deepEqual(plain(out.events.map(t=>fg(t).effects.tremoloVolume)),volumes);assert(out.events.every(t=>fg(t).volume===32&&fg(t).id===1));assert(Math.abs(a.getState().mixer.voices.find(Boolean).cursor-cursor)<1e-8);
  }
  // Replace R with literal per-tick note-volume writes: downstream envelopes,
  // gain/RV, pan, clipping and automatic sample vibrato must agree exactly.
  for(const flags of [5,13,21,29,37,45,53,61])for(const waveform of [0,1,2])for(const start of [0,1,32,63,64]) {
    const rows=[[cell(19,0x40+waveform,60,1,start)],[r(0xf7)],[r(0)],[cell(4,2)],[cell(11,0)]],o={flags,speed:3,nna:[1,1],random:[17,0],swing:[57,0],vibrato:[[1,64,64,3]],envelopes:[[1,'volume',[[0,64],[20,13]],1],[1,'pan',[[0,-16],[20,16]],1],[1,'pitch',[[0,2],[20,-2]],1]],rows};
    const q=make(o).render(2400),expanded=q.events.map(t=>[cell(null,null,t.rowStart&&t.row===0?60:null,t.rowStart&&t.row===0?1:null,fg(t).effects.tremoloVolume??fg(t).volume)]);
    const z=make({...o,speed:1,rows:expanded}).render(2400);assert.deepEqual(Array.from(q.pcm),Array.from(z.pcm));
    for(let i=0;i<q.events.length;i++){assert.deepEqual(plain(fg(q.events[i]).sampleVibrato),plain(fg(z.events[i]).sampleVibrato));assert.deepEqual(plain(fg(q.events[i]).volumeSwing),plain(fg(z.events[i]).volumeSwing));}
  }
  for(const nna of [0,1,2,3]){const o={nna:[nna,nna],fadeouts:[[1,1]],rows:[[r(0x48,60,1,0,32)],[r(0,67,1,0,32)],[r(0)]]},out=make(o).render(1440);
    assert.equal(fg(out.events[3]).id,2);assert.equal(fg(out.events[3]).effects.tremoloVolume,48);for(const t of out.events.slice(3))for(const v of t.voices.filter(v=>!v.foreground&&!v.ended))assert.equal(v.effects.tremoloVolume,v.volume);
  }
  for(const speed of [1,2,3])for(const flags of [13,29]){const a=make({flags,speed,rows:[[r(0x48,60,1,0,32),cell(19,0xe2,null,null,null,1)],[r(0)]]}),out=a.render(speed*4*160);let phase=0,last=0;for(const t of out.events){if(t.tick||!(flags&16)){phase=(phase+16)%256;last=waveAt(phase,0);}assert.equal(fg(t).effects.tremoloVolume,audible(32,last,16));}}
  for(const ramp of [false,true])for(const nna of [0,1,2,3]){const o={nna:[nna,nna],rows:[[r(0x48,60,1,0,32)],[key(64)],[r(0)],[r(0,67,1,0,32)],[r(0x02)],[r(0)]]},a=make(o,{ramp}),b=make(o,{ramp}),q=a.render(2880),pieces=[],events=[];
    for(const n of [0,3,157,641,1,1278,800]){const z=b.render(n);pieces.push(...z.pcm);events.push(...z.events);}assert.deepEqual(pieces,Array.from(q.pcm));assert.deepEqual(plain(events),plain(q.events));assert.deepEqual(plain(a.getState()),plain(b.getState()));
    for(const action of ['reset','stop']){a[action]();if(action==='stop')a.reset();assert.deepEqual(Array.from(a.render(2880).pcm),Array.from(q.pcm));}
    const player=require('../lib/it-bass-player'),p=player.create(moduleBytes(o),8000,4);player.pull(p,801);const saved={...p,bytes:new Uint8Array(p.bytes)},tail=player.pull(p,399);assert.deepEqual(player.pull(saved,399),tail);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(saved)));player.dispose(p);player.dispose(saved);
  }
  {const a=make({speed:2,rows:[[r(0x48,60,1,0,32)],[cell(2,0)]]},{repeat:1}),q=a.render(1280);assert.equal(fg(q.events[4]).effects.tremoloVolume,47);a.reset();assert.equal(fg(a.render(1).events[0]).effects.tremoloVolume,38);}
  for(const samples of [[{pcm:[1],loop:null}],[{pcm:wave,globalVolume:0}]]){const a=make({samples,rows:[[key()],[r(0x48)],[r(0)],[r(0,60,1,0,32)]]});a.render(1920);assert.equal(a.getState().voice.effects.channels[0].tremoloSpeed,16);}
  // Every byte at speed1, including virgin R00 and nibble-zero recall.
  for(const flags of [13,29])for(let byte=0;byte<256;byte++) {const a=make({flags,speed:1,rows:[[r(0,60,1,0,32)],[r(byte)],[r(0)]]}),q=a.render(480);let phase=0,last=0;assert.equal(fg(q.events[0]).effects.tremoloVolume,32);for(const t of q.events.slice(1)){if(!(flags&16)){phase=(phase+(byte>>4)*4)%256;last=waveAt(phase,0);}assert.equal(fg(t).effects.tremoloVolume,audible(32,last,(byte&15)*2));}}
  // S4 and S00 select a waveform without changing phase or the last wave.
  for(const flags of [13,29]){const a=make({flags,speed:2,rows:[[cell(19,0x42,60,1,32)],[r(0x48)],[cell(19,0x41)],[cell(19,0)],[r(0)]]}),q=a.render(1600);assert.equal(fg(q.events[8]).effects.tremoloVolume,flags&16?48:42);assert.equal(a.getState().voice.effects.channels[0].tremoloWaveform,1);}
  // Fractional independent gains, M/V transport and external renderer gain.
  for(const gain of [1,16]){const rows=[[cell(13,37,60,1,32)],[r(0x48),cell(22,73,null,null,null,1)],[r(0)],[cell(4,2)],[cell(11,0)]];const o={rows,globalVolume:81,channelPan:11,mixVolume:77,samples:[{pcm:wave,globalVolume:43}],envelopes:[[1,'volume',[[0,64],[20,19]],1]]};const q=make(o,{gain}).render(2400);let cursor=0;for(let frame=0;frame<2400;frame++){const t=q.events[Math.floor(frame/160)],v=fg(t),volume=(v.effects.tremoloVolume??v.volume)*v.envelopes.volume.value/4096*43/64*37/64*(frame<480?81:73)/128*77/48;const sample=wave[Math.min(wave.length-1,Math.floor(cursor+.5))]/128;for(const [ch,pan]of [[0,(256-v.pan256)/256],[1,v.pan256/256]])assert.equal(q.pcm[2*frame+ch],Math.fround(sample*volume*pan)*gain);cursor=(cursor+8363/8000)%wave.length;}}
  // Atomic rejection before normal allocation, RNG, S memory or envelopes.
  const {decode}=require('./test-it-voice-effects');
  for(const bad of [r(2,60,1,1,193),r(2,null,1,1),r(2,254,1,1),...Array.from({length:13},(_,i)=>cell(19,0x43+i,60,1,32,1))]){const f=decode(moduleBytes({random:[13,0],rows:[[key(),bad]]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=require('../lib/it-sequencer').createSequencer(f.header,f.patterns),before=plain(c.getState());assert.throws(()=>c.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);}
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const song={nna:[1,1],rows:[[r(0x48,60,1,0,32)],[key(64)],[r(2)],[r(0,67,1,0,32)],[r(0x2f)],[r(0)]]},raw=moduleBytes(song);
  const control=bytes=>{const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}};
  const a=fixture(module);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw));
    for(const command of [null]){const rows=song.rows.map(row=>row.map(c=>c[4]===18?cell(command,command===null?null:command===8?0:c[5],c[1],c[2],c[3],c[0]):c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows})));}
    const literal=song.rows.map((row,index)=>row.map(c=>c[4]===18&&c[5]===0?[...c.slice(0,5),index<4?0x42:0x2f]:c));assert.deepEqual(pcm,control(moduleBytes({...song,rows:literal})));
    const wrong=song.rows.map(row=>row.map(c=>c[4]===18&&c[5]===0?[...c.slice(0,5),0x90]:c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:wrong})));
    const literalRows=[38,43,47,36,36,35].map((v,index)=>[cell(null,null,index?null:60,index?null:1,v)]);
    const simple=moduleBytes({rows:[[r(0x48,60,1,0,32)],[r(0x02)]]}),literalVolume=moduleBytes({speed:1,rows:literalRows});assert.deepEqual(control(simple).subarray(0,960*4),control(literalVolume).subarray(0,960*4));
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=2);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(91);const tail=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=saved;const m=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),tail);assert.equal(registry.digests().audio,digest);
    const rec=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(rec.bytes,null);
    const literalPtr=a.alloc(simple.length);a.put(literalPtr,simple);const literalHandle=a.call('BASS_MusicLoad',[1,literalPtr,0,0,simple.length,0x204,8000]),literalStart=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[literalHandle,1]),1);assert.deepEqual(Buffer.concat(a.records.slice(literalStart).map(r=>r.pcm)).subarray(0,960*4),control(literalVolume).subarray(0,960*4));assert.equal(a.call('BASS_MusicFree',[literalHandle]),1);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE public BASS R submitted PCM/OFF/memory/literal/restart/live-NNA-snapshot/stop/free');
}
if(require.main===module) {
  const count=direct();suite();const umd=browser();suite(umd.renderer,umd.voice);
  const mutations=[
    ['speed memory','if (p >> 4 || c.tremoloSpeed === undefined)','if (true)'],
    ['depth memory','if (p & 15 || c.tremoloDepth === undefined)','if (true)'],
    ['tick0','if (t.tick > 0 || !old)','if (t.tick > 0)'],
    ['old tick0','if (t.tick > 0 || !old)','if (true)'],
    ['phase','c.tremoloPhase + c.tremoloSpeed','c.tremoloPhase + c.tremoloSpeed * 2'],
    ['new-key reset','if (c.command === 18) {','if (c.command === 18) { if (c.voiceId !== v.id) c.tremoloPhase = 0;'],
    ['sign','v.volume + Math.floor((c.tremoloLastWave','v.volume - Math.floor((c.tremoloLastWave'],
    ['rounding','c.tremoloDepth * 4 + 128','c.tremoloDepth * 4'],
    ['base accumulation','e.tremoloVolume = clamp(v.volume +','e.tremoloVolume = v.volume = clamp(v.volume +'],
    ['scope','if (!v.foreground) continue;','if (!v.foreground && c.command !== 18) continue;'],
    ['clamp','), 0, 64);\n          }\n          // Unlike InitCommandH', '), 1, 63);\n          }\n          // Unlike InitCommandH'],
    ['D restore','if (e.tremoloVolume !== undefined && c.command !== 18) e.tremoloVolume = v.volume;',''],
    ['reset','channels = Array.from','channels = channels || Array.from'],
    ['admission','if (e.command === 18 && e.volume >= 193 && e.volume <= 202)','if (false)'],
  ];
  for(const [name,from,to]of mutations){const source=fs.readFileSync(require.resolve('../lib/it-voice-effects'),'utf8');assert(source.includes(from),name+' anchor');const e=require('./test-it-voice-effects').browser(source.replace(from,to)).effects,m=browser({'it-voice-effects':[from,to]});assert.throws(()=>{direct(e,false);suite(m.renderer,m.voice);},undefined,name+' must be RED');}
  for(const [name,from,to]of [['transport','Math.trunc(audibleVolume * ve.value * v.fade / 64)','Math.trunc(v.volume * ve.value * v.fade / 64)'],['twice','Math.trunc(audibleVolume * ve.value * v.fade / 64)','Math.trunc(audibleVolume * audibleVolume / 64 * ve.value * v.fade / 64)'],['order','Math.trunc(audibleVolume * ve.value * v.fade / 64)','Math.trunc(v.volume * ve.value * v.fade / 64) + (audibleVolume - v.volume) * 65536']]){const source=fs.readFileSync(require.resolve('../lib/it-voice-state'),'utf8');assert(source.includes(from),name+' anchor');const m=browser({'it-voice-state':[from,to]});assert.throws(()=>suite(m.renderer,m.voice),undefined,name+' must be RED');}
  console.log(`PASS IT Rxx ${count} independent ticks/all256bytes/nibble memories/UMD/literal PCM/lifecycle; ${mutations.length+3} mutants RED`);
}
module.exports={moduleBytes,direct,suite,publicSuite,waveAt,audible};

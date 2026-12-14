'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {moduleBytes: base} = require('./test-it-pan-commands-5984.cjs');
const {cell,browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const key = (n=60,i=1,ch=0) => cell(null,null,n,i,64,ch);
const j = (p,n=null,i=null,ch=0,v=null) => cell(10,p,n,i,v,ch);
const fg = (t,ch=0) => t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
// CC0 authored nonperiodic integer markers. Tracked tests never read run files.
const wave = Int8Array.from({length:1024},(_,i)=>((i*73 ^ i>>>2)&255)-128);
function moduleBytes(o={}) {return base({speed:3,c5:[8363,8363],samples:[{pcm:wave},{pcm:wave}],rows:[[j(0x47,60,1,0,64)],[j(0)]],...o});}
const near=(a,b,label='pitch')=>assert(Math.abs(a-b)<=Math.max(1,Math.abs(b))*2e-12,`${label}: ${a} != ${b}`);
function direct(api=require('../lib/it-voice-effects')) {
  const owned=()=>Array.from({length:64},()=>({foreground:null,volume:64}));
  const event=(p,ch=0,applied=true)=>({channel:ch,applied,command:10,parameter:p,note:null,instrument:null,volume:null});
  const voice=(ch=0)=>({id:ch+1,channel:ch,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:64,pitchEnvelopeCents:0});
  let count=0;
  // Literal frequencies for J47 at C5, before aggregate/vector comparisons.
  const hz=[8363,10536.719740270824,12530.342083919688];
  {const e=api.createVoiceEffects(13),cs=owned(),v=voice();cs[0].foreground=0;
    for(let t=0;t<6;t++){e.advance({rowStart:t===0,tick:t,commands:t?[]:[event(0x47)]},cs,[v]);e.finishVoice(v);near(v.effects.frequencyHz,hz[t%3]);assert.equal(v.effects.period,2880);assert.equal(v.effects.targetPeriod,2880);}}
  for(const flags of [5,13,21,29,37,45,53,61])for(let byte=0;byte<256;byte++)for(const speed of [1,2,3,6]) {
    const e=api.createVoiceEffects(flags),cs=owned(),v=voice();cs[0].foreground=0;
    // Non-divisible preceding row catches a global-tick phase counter.
    e.advance({rowStart:true,tick:0,commands:[]},cs,[v]);e.finishVoice(v);
    for(let row=0;row<2;row++)for(let tick=0;tick<speed;tick++) {
      e.advance({rowStart:tick===0,tick,commands:tick?[]:[event(row?0:byte)]},cs,[v]);e.finishVoice(v);
      const semitone=[0,byte>>>4,byte&15][tick%3];
      assert.equal(v.effects.arpeggioSemitones,semitone);assert.equal(v.effects.period,flags&8?2880:428);
      near(v.effects.mixPeriod,428/2**(semitone/12));near(v.effects.frequencyHz,8363*2**(semitone/12));
      assert.equal(v.effects.publicPeriod,Math.max(4096,Math.min(2147483647,Math.trunc(v.effects.mixPeriod*4096))));
      assert.equal(e.getState().channels[0].arpeggioMemory,byte);assert.equal(e.getState().sampleVibratoRng.draws,0);count++;
    }
  }
  for(const ch of [0,1,63]) {
    const e=api.createVoiceEffects(13),cs=owned();
    const row=(p,c=ch,applied=true)=>e.advance({rowStart:true,tick:0,commands:[event(p,c,applied)]},cs,[]);
    row(0x47);row(0x90,ch,false);row(0);assert.equal(e.getState().channels[ch].arpeggioMemory,0x47);
    row(0x70);row(0);assert.equal(e.getState().channels[ch].arpeggioMemory,0x70);
    row(0,(ch+1)%64);assert.equal(e.getState().channels[(ch+1)%64].arpeggioMemory,0);
    const copy=e.getState();copy.channels[ch].arpeggioMemory=255;assert.equal(e.getState().channels[ch].arpeggioMemory,0x70);
    e.reset();row(0);assert.equal(e.getState().channels[ch].arpeggioMemory,0);
  }
  for(const byte of [-1,256,1.5,NaN])assert.throws(()=>api.validateCommands([event(byte)]),x=>x.code==='INVALID');
  for(let volume=193;volume<=202;volume++)assert.throws(()=>api.validateCommands([{...event(0),volume}]),x=>x.code==='UNSUPPORTED');
  // Public lower period clamp is independent from note119; no FT2 key clamp.
  for(const flags of [5,13])for(const c5 of [8363,0xffffffff]) {
    const e=api.createVoiceEffects(flags),cs=owned(),v={...voice(),mappedNote:119,pitchBase:{c5Speed:c5}};cs[0].foreground=0;
    for(let tick=0;tick<3;tick++){e.advance({rowStart:tick===0,tick,commands:tick?[]:[event(0xff)]},cs,[v]);e.finishVoice(v);}
    if(c5===8363) near(v.effects.frequencyHz,8363*2**((119-60+15)/12), 'high note');
    else assert(Number.isFinite(v.effects.frequencyHz));
    assert.equal(v.effects.publicPeriod,c5===8363?Math.trunc(v.effects.mixPeriod*4096):4096);
  }
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Exact marker PCM and cursor continuity over the three pitches. Independent
  // nearest-neighbor walk uses literal frequencies, not production effects.
  const rates=[8363,10536.719740270824,12530.342083919688],r=make({rows:[[j(0x47,60,1,0,64)],[]]});
  const out=r.render(481);let cursor=0;
  for(let frame=0;frame<481;frame++) {
    const rate=frame<480?rates[Math.floor(frame/160)%3]:8363;
    const sample=wave[Math.min(wave.length-1,Math.floor(cursor+0.5))]/256;
    assert.equal(out.pcm[frame*2],sample);assert.equal(out.pcm[frame*2+1],sample);
    cursor=(cursor+rate/8000)%wave.length;
  }
  near(r.getState().mixer.voices.find(Boolean).cursor,cursor,'continuous cursor');
  assert(out.events.every(t=>fg(t).id===1));assert.equal(r.getState().voice.rng.draws,0);
  // Row cycles restart at base even at speed1/2, including delayed cycles.
  for(const speed of [1,2,3,6]) {
    const x=make({speed,rows:[[j(0x47,60,1,0,64),cell(19,0xe2,null,null,null,1)],[j(0)]]});
    const q=x.render(speed*4*160);
    assert.equal(q.events.length,speed*4);
    q.events.forEach((t,index)=>{near(fg(t).effects.frequencyHz,rates[(index%speed)%3]);assert.equal(fg(t).id,1);});
  }
  for(const flags of [5,13]) {
    const x=make({flags,rows:[[j(0xff,119,1,0,64)]]}),q=x.render(321);
    near(fg(q.events[1]).effects.frequencyHz,8363*2**(74/12),'no key clamp');
  }
  // Whole byte J00 memory independent of H/G/O/SA and channel/voice identity.
  for(const byte of [0x47,0x70,0x07,0xf0,0x0f,0xff]) {
    const x=make({rows:[[j(byte)],[key(),j(0,60,1,1,64)],[j(0)],[j(0,67,1,0,64)]]});const q=x.render(1920);
    assert.equal(q.events[0].voices.length,0);near(fg(q.events[7]).effects.frequencyHz,8363*2**((byte>>>4)/12));
    near(fg(q.events[4],1).effects.frequencyHz,8363);near(fg(q.events[10]).effects.frequencyHz,8363*2**((7+(byte>>>4))/12));
  }
  // Preserve a period already bent by E/F and a retained G target, not a
  // recomputed original note. H is row-scoped; sample vibrato/envelope live on.
  for(const flags of [5,13,21,29,37,45,53,61])for(const c5 of [8363,13842,44100]) {
    const rows=[[key()],[cell(5,5)],[cell(7,4,72)],[cell(8,0x48)],[j(0x47)],[cell(8,0)],[j(0)]];
    const o={flags,c5:[c5,c5],rows,vibrato:[[5,64,64,0]],envelopes:[[1,'pitch',[[0,2],[30,-4]],1]]};
    const x=make(o),off=make({...o,rows:rows.map(row=>row.map(c=>c[4]===10?cell():c))});
    const a=x.render(3360),b=off.render(3360);
    for(let t=0;t<a.events.length;t++) {
      const v=fg(a.events[t]),w=fg(b.events[t]),arp=(t>=12&&t<15||t>=18)?[0,4,7][t%3]:0;
      assert.equal(v.effects.period,w.effects.period);assert.equal(v.effects.targetPeriod,w.effects.targetPeriod);
      assert.deepEqual(plain(v.sampleVibrato),plain(w.sampleVibrato));assert.deepEqual(plain(v.envelopes),plain(w.envelopes));
      near(v.effects.frequencyHz,w.effects.frequencyHz*2**(arp/12));near(v.effects.mixPeriod,w.effects.mixPeriod/2**(arp/12));
      const period=Math.max(0.1,v.effects.period)+v.effects.vibratoPeriod;
      const raw=flags&8 ? Math.trunc(800*((240-v.effects.tunedNote)*16-period)) : 153600*Math.log2(13696/2**(v.effects.tunedNote/12)/period);
      const bend=flags&8?raw:raw<0?-Math.round(-raw):Math.round(raw);
      const expected=8363*2**((v.effects.tunedNote-60+(bend+Math.trunc(v.pitchEnvelopeCents*128)+v.sampleVibrato.slide*200+arp*12800)/12800)/12);
      near(v.effects.frequencyHz,expected,'independent composed pitch');
      assert.equal(v.id,1);
    }
    assert.deepEqual(plain(x.getState().voice.effects.sampleVibratoRng),plain(off.getState().voice.effects.sampleVibratoRng));
  }
  // New foreground only; old NNA tails keep original base/sample modulation.
  for(const nna of [0,1,2,3]) {
    const o={nna:[nna,nna],fadeouts:[[1,1]],rows:[[j(0x47,60,1,0,64)],[j(0,67,1,0,64)],[j(0)]]};
    const x=make(o),q=x.render(1440);
    for(const t of q.events.slice(3))for(const v of t.voices.filter(v=>!v.ended&&!v.foreground)){
      assert.equal(v.id,1);assert.equal(v.effects.arpeggioSemitones,0);near(v.effects.frequencyHz,8363);
    }
    const y=make(o),pieces=[],events=[];for(const n of [0,1,159,321,7,111,841]){const z=y.render(n);pieces.push(...z.pcm);events.push(...z.events);}
    assert.deepEqual(pieces,Array.from(q.pcm));assert.deepEqual(plain(events),plain(q.events));assert.deepEqual(plain(x.getState()),plain(y.getState()));
    for(const action of ['reset','stop']){x[action]();if(action==='stop')x.reset();assert.deepEqual(Array.from(x.render(1440).pcm),Array.from(q.pcm));}
    const player=require('../lib/it-bass-player'),p=player.create(moduleBytes(o),8000,4);player.pull(p,801);const saved={...p,bytes:new Uint8Array(p.bytes)},tail=player.pull(p,399);
    assert.deepEqual(player.pull(saved,399),tail);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(saved)));player.dispose(p);player.dispose(saved);
  }
  // O/SA new notes and note-less commands retain offset memory but J never
  // seeks; the same voice/cursor continues after its offset-start trigger.
  {const x=make({rows:[[cell(19,0xa0)],[cell(15,1,60,1,64)],[j(0x47)],[j(0)],[key()],[j(0)]]});const q=x.render(2880);
    assert.equal(fg(q.events[3]).sampleOffset,256);assert(q.events.slice(3,12).every(t=>fg(t).id===1));assert.equal(fg(q.events[12]).id,2);
    assert.equal(x.getState().voice.effects.channels[0].sampleOffsetMemory,1);assert.equal(x.getState().voice.effects.channels[0].highSampleOffsetMemory,0);}
  // Silent logical foreground and physically ended sample remain distinct.
  for(const samples of [[{pcm:[1],loop:null}],[{pcm:wave,globalVolume:0}]]) {
    const x=make({rows:[[key()],[j(0x47)],[j(0)],[j(0,60,1,0,64)]],samples}),q=x.render(1920);
    assert(q.events.slice(3,9).every(t=>t.voices.every(v=>v.ended||v.id===1)));
    assert.equal(x.getState().voice.effects.channels[0].arpeggioMemory,0x47);
  }
  // Repeat retains channel memory, while explicit reset/stop starts empty.
  {const x=make({speed:2,rows:[[j(0,60,1,0,64)],[j(0x47)],[cell(2,0)]]},{repeat:1}),q=x.render(1600);
    near(fg(q.events[7]).effects.frequencyHz,rates[1]);x.reset();const a=x.render(320);near(fg(a.events[1]).effects.frequencyHz,8363);}
  // Version metadata does not change the renderer's explicit float contract.
  for(const version of [0x214,0x215]){const b=moduleBytes();b.writeUInt16LE(version,40);b.writeUInt16LE(version,42);const x=api.createRenderer(b,8000);near(fg(x.render(321).events[2]).effects.frequencyHz,rates[2]);}
  // Refuse J+volumeG before any lower host allocates/draws. Existing G/DCT/
  // PPS/RV and unsupported effect families keep their own negative coverage.
  const {decode}=require('./test-it-voice-effects');
  for(let v=193;v<=202;v++) {
    const f=decode(moduleBytes({random:[13,0],rows:[[key(),j(0x47,60,1,1,v)]]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true});
    const seq=require('../lib/it-sequencer').createSequencer(f.header,f.patterns),before=plain(c.getState());
    assert.throws(()=>c.advance(seq.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const command of [9,11,17,18,21,25,26])assert.throws(()=>make({rows:[[cell(command,1,60,1,64)]]}).render(1),e=>e.code==='UNSUPPORTED');
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const song={nna:[1,1],rows:[[j(0x47,60,1,0,64)],[key(64)],[j(0)],[j(0,67,1,0,64)],[j(0x70)],[j(0)]]},raw=moduleBytes(song);
  const control=bytes=>{const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}};
  const a=fixture(module);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw));
    const off=song.rows.map(row=>row.map(([ch,n,i,v,c,p])=>cell(c===10?null:c,c===10?null:p,n,i,v,ch)));
    assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:off})));
    assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:song.rows.map(row=>row.map(c=>c[4]===10&&c[5]===0?[...c.slice(0,5),0x12]:c))})));
    const literal=song.rows.map((row,index)=>row.map(c=>c[4]===10&&c[5]===0?[...c.slice(0,5),index<4?0x47:0x70]:c));assert.deepEqual(pcm,control(moduleBytes({...song,rows:literal})));
    const k=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(k).map(r=>r.pcm)),pcm);
    assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=2);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,n=a.records.length;a.tick(91);const tail=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=saved;const m=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),tail);assert.equal(registry.digests().audio,digest);
    const rec=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(rec.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE public BASS J cycle/memory/OFF/literal/restart/live-NNA-snapshot/stop/free');
}
if(require.main===module) {
  const count=direct();suite();const umd=browser();suite(umd.renderer,umd.voice);
  const mutations=[
    ['reset memory','channels = Array.from','channels = channels || Array.from'],
    ['channel scope','c.command = 10; c.parameter = c.arpeggioMemory;','c.command = 10; c.parameter = channels[0].arpeggioMemory || 0;'],
    ['wrong order','bend(p, e) + Math.trunc(v.pitchEnvelopeCents * 128)','bend(p - (e.arpeggioSemitones || 0) * 16, e) + Math.trunc(v.pitchEnvelopeCents * 128)'],
    ['zero memory','if (p || c.arpeggioMemory === undefined) c.arpeggioMemory = p;','c.arpeggioMemory = p;'],
    ['whole byte','c.arpeggioMemory = p;','c.arpeggioMemory = (p & 15) || c.arpeggioMemory;'],
    ['nibble order','[0, hi, lo][t.tick % 3]','[0, lo, hi][t.tick % 3]'],
    ['global phase','[0, hi, lo][t.tick % 3]','[0, hi, lo][ticks % 3]'],
    ['base note','bend(p, e) + Math.trunc(v.pitchEnvelopeCents * 128)','bend(e.basePeriod, e) + Math.trunc(v.pitchEnvelopeCents * 128)'],
    ['double tuning','(e.arpeggioSemitones || 0) * 12800','(e.arpeggioSemitones || 0) * 12800 + e.tuning128 * 100'],
    ['double ratio','(e.arpeggioSemitones || 0) * 12800','(e.arpeggioSemitones || 0) * 25600'],
    ['key clamp','(e.arpeggioSemitones || 0) * 12800','Math.min(e.arpeggioSemitones || 0, 119 - e.tunedNote) * 12800'],
    ['scope','if (!v.foreground) continue;','if (!v.foreground && c.command !== 10) continue;'],
    ['clear offset','if (e.arpeggioSemitones !== undefined) e.arpeggioSemitones = 0;','if (false) e.arpeggioSemitones = 0;'],
    ['J-G admission','if (e.command === 10 && e.volume >= 193 && e.volume <= 202)','if (false)'],
  ];
  for(const [name,from,to] of mutations){const m=browser({'it-voice-effects':[from,to]});const source=fs.readFileSync(require.resolve('../lib/it-voice-effects'),'utf8');
    const e=require('./test-it-voice-effects').browser(source.replace(from,to)).effects;
    assert.throws(()=>{direct(e);suite(m.renderer,m.voice);},undefined,name+' must be RED');}
  console.log(`PASS IT Jxx ${count} independent tick vectors/UMD/marker PCM/pitch/composition/lifecycle; ${mutations.length} mutants RED`);
}
module.exports={moduleBytes,direct,suite,publicSuite};

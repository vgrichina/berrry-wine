'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer'),renderer=require('../lib/it-renderer');
const plain=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,v=32)=>cell(null,null,n,i,v,ch);
const y=(p,n=null,i=null,ch=0,v=null)=>cell(25,p,n,i,v,ch);
const fg=(t,ch=0)=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
// CC0 authored integer markers, independent of recordings or retained runs.
const wave=Int8Array.from({length:1024},(_,i)=>((i*73 ^ i>>>2)&255)-128);
function moduleBytes(o={}) {return base({speed:3,c5:[8363,8363],samples:[{pcm:wave},{pcm:wave}],rows:[[y(0x48,60,1,0,32)],[y(0x02)],[y(0)]],...o});}
function waveAt(phase,waveform) {
  if(waveform===1)return Math.floor((128-phase)/2);
  if(waveform===2)return phase<128?64:0;
  const x=64*Math.sin(phase*Math.PI/128);return (x<0?-1:1)*Math.floor(Math.abs(x)+.5)||0;
}
// Separate signed BigInt floor and endpoint adapter; no production helpers.
function audible(base,wave,depth) {
  const n=BigInt(wave)*BigInt(depth)*4n+128n;
  const delta=Number(n>=0n?n/256n:-((-n+255n)/256n));
  return Math.min(255,Math.max(0,Math.min(64,(base===255?64:base/4)+delta))*4);
}
const event=(command,parameter,ch=0,applied=true)=>({channel:ch,applied,command,parameter,note:null,instrument:null,volume:null});
const cs=()=>Array.from({length:64},()=>({foreground:null,volume:64,pan:128,surround:false}));
const voice=(id=1,ch=0,pan=128)=>({id,channel:ch,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:32,pan,surround:false,pitchEnvelopeCents:0});
function step(e,c,v,cmd,p,tick=0,ch=0,applied=true) {e.advance({rowStart:!tick,tick,commands:tick?[]:[event(cmd,p,ch,applied)]},c,v);for(const x of v)e.finishVoice(x);}
function direct(api=require('../lib/it-voice-effects'),exhaustive=true) {
  const bytes=exhaustive?Array.from({length:256},(_,i)=>i):[0,1,2,15,16,18,31,32,63,240,241,255];let count=0;
  for(const flags of [5,13,21,29,37,45,53,61])for(const waveform of [0,1,2])for(const byte of bytes)for(const start of [0,1,64,128,192,255,256]) {
    const e=api.createVoiceEffects(flags),c=cs(),v=voice(1,0,start);c[0].foreground=0;
    step(e,c,[v],19,0x50+waveform);step(e,c,[v],25,0x48);
    for(let t=1;t<3;t++)step(e,c,[v],null,null,t);
    let phase=12,speed=byte>>4||4,depth=(byte&15||8)*2;
    for(let row=0;row<2;row++)for(let tick=0;tick<8;tick++) {
      phase=(phase+speed)%256;step(e,c,[v],25,row?0:byte,tick);
      assert.equal(v.pan,start,'base pan');assert.equal(c[0].pan,128,'channel default');
      assert.equal(v.effects.temporaryPan,audible(start,waveAt(phase,waveform),depth),'audible pan');
      const s=e.getState().channels[0];assert.equal(s.panbrelloPhase,phase);assert.equal(s.panbrelloSpeed,speed);assert.equal(s.panbrelloDepth,depth);
      assert.equal(v.effects.period,flags&8?2880:428);assert.equal(v.effects.targetPeriod,v.effects.period);assert.equal(v.volume,32);count++;
    }
    assert.equal(e.getState().sampleVibratoRng.draws,0);
  }
  for(const previous of bytes)for(const p of bytes){const e=api.createVoiceEffects(13),c=cs();step(e,c,[],25,previous);step(e,c,[],25,p);const s=e.getState().channels[0];assert.equal(s.panbrelloSpeed,p>>4||previous>>4);assert.equal(s.panbrelloDepth,(p&15||previous&15)*2);assert.equal(s.panbrelloPhase,undefined);assert.equal(e.getState().channels[1].panbrelloDepth,undefined);}
  // Every adapter base 0..256; fractional primary base remains unrounded.
  for(let pan=0;pan<=256;pan++)for(const waveform of [0,1,2]){const e=api.createVoiceEffects(13),c=cs(),v=voice(1,0,pan);c[0].foreground=0;step(e,c,[v],19,0x50+waveform);for(let t=0;t<40;t++){step(e,c,[v],25,0xff,t);assert.equal(v.effects.temporaryPan,audible(pan,waveAt((t+1)*15%256,waveform),30));assert.equal(v.pan,pan);}}
  for(const ch of [0,1,63]) {
    const e=api.createVoiceEffects(29),c=cs(),v=voice(1,ch);c[ch].foreground=0;
    step(e,c,[v],25,0,0,ch);assert.equal(v.effects.temporaryPan,128);step(e,c,[v],25,0x48,0,ch);const p=e.getState().channels[ch].panbrelloPhase;
    const held=v.effects.temporaryPan;step(e,c,[v],null,null,0,ch);assert.equal(v.effects.temporaryPan,held,'neutral holds Pan, not PanSet');assert.equal(e.getState().channels[ch].panbrelloPhase,p);
    v.foreground=false;const w=voice(2,ch);c[ch].foreground=1;step(e,c,[v,w],25,0,0,ch);assert.equal(v.effects.temporaryPan,held,'detached captured pan');assert.equal(e.getState().channels[ch].panbrelloPhase,p+4,'new key carries phase');
    step(e,c,[v,w],19,0x52,0,ch);assert.equal(e.getState().channels[ch].panbrelloPhase,0);assert.equal(w.effects.temporaryPan,audible(128,waveAt(p+4,0),16));step(e,c,[v,w],25,0,0,ch);assert.equal(w.effects.temporaryPan,192);
    w.surround=true;const frozen=w.effects.temporaryPan;step(e,c,[v,w],25,0,0,ch);assert.equal(w.effects.temporaryPan,frozen);assert.equal(e.getState().channels[ch].panbrelloPhase,8,'surround still advances');assert(w.surround);
    step(e,c,[v,w],25,0xff,0,ch,false);assert.equal(e.getState().channels[ch].panbrelloSpeed,4);
    w.ended=true;const before=plain(w),phase=e.getState().channels[ch].panbrelloPhase;step(e,c,[v,w],25,0,0,ch);assert.deepEqual(plain(w),before);assert.equal(e.getState().channels[ch].panbrelloPhase,phase);
    e.reset();step(e,c,[],25,0,0,ch);assert.equal(e.getState().channels[ch].panbrelloSpeed,0);assert.equal(e.getState().channels[ch].panbrelloDepth,0);
  }
  for(const p of [-1,256,1.5,NaN])assert.throws(()=>api.validateCommands([event(25,p)]),x=>x.code==='INVALID');
  for(let p=0x53;p<=0x5f;p++)assert.throws(()=>api.validateCommands([event(19,p)]),x=>x.code==='UNSUPPORTED');
  for(const cmd of [25,19])for(let volume=193;volume<=202;volume++)assert.throws(()=>api.validateCommands([{...event(cmd,cmd===25?2:0x50),volume}]),x=>x.code==='UNSUPPORTED');
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
 const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
 // Literal asymmetric L/R marker PCM and pan BEFORE signal hashes.
 {const a=make(),out=a.render(1440),pans=[136,140,148,136,136,136,140,140,140];let cursor=0;
  assert.deepEqual(plain(out.events.map(t=>fg(t).effects.temporaryPan)),pans);
  for(let frame=0;frame<1440;frame++){const pan=pans[Math.floor(frame/160)],sample=wave[Math.min(wave.length-1,Math.floor(cursor+.5))]/256;assert.equal(out.pcm[2*frame],Math.fround(sample*(256-pan)/256)||0);assert.equal(out.pcm[2*frame+1],Math.fround(sample*pan/256)||0);cursor=(cursor+8363/8000)%wave.length;}
  assert(out.events.every((t,i)=>fg(t).pan===128&&fg(t).pan256===pans[i]&&fg(t).id===1));assert(Math.abs(a.getState().mixer.voices.find(Boolean).cursor-cursor)<1e-8);
 }
 // Literal per-tick volume-column pan modules verify existing downstream
 // separation/mono, gains, clipping and ramps, independent of Y transport.
 for(const flags of [12,13,29])for(const separation of [0,64,128])for(const ramp of [false,true])for(const gain of [1,16]){
  const o={flags,separation,samples:[{pcm:Array(1024).fill(127),globalVolume:43}],channelVolume:37,globalVolume:81,mixVolume:77},rows=[136,140,148,136,136,136,140,140,140].map((p,i)=>[cell(null,null,i?null:60,i?null:1,128+p/4)]);
  const a=make(o,{ramp,gain}).render(1440),b=make({...o,speed:1,rows},{ramp,gain}).render(1440);assert.deepEqual(Array.from(a.pcm),Array.from(b.pcm));
 }
 // Source Y precedes envelope shaping; established RP remains AFTER it.
 for(const waveform of [0,1,2])for(const flags of [13,29])for(const basePan of [0,11,32,64]){
  const o={flags,channelPan:basePan,pps:[8,0],random:[17,0],swing:[57,0],vibrato:[[1,64,64,3]],envelopes:[[1,'volume',[[0,64],[20,13]],1],[1,'pan',[[0,-16],[20,16]],1],[1,'pitch',[[0,2],[20,-2]],1]],rows:[[cell(19,0x50+waveform,68,1,32)],[y(0xf7)],[y(0)],[cell(null,null)],[y(0,64,1,0,32)]]};
  const a=make(o),out=a.render(2400);let phase=0,held;
  for(const t of out.events){const v=fg(t);if(t.row===1||t.row===2||t.row===4){phase=(phase+15)%256;held=audible(v.pan,waveAt(phase,waveform),14);}const pan=held===undefined?v.pan:held;assert.equal(v.effects.temporaryPan??v.pan,pan);const env=v.envelopes.pan.value;assert.equal(v.pan256,Math.max(0,Math.min(255,pan+Math.trunc(env*(128-Math.abs(pan-128))/32)+v.randomPan*4)));}
  const off=make({...o,rows:o.rows.map(row=>row.map(c=>c[4]===25?cell(null,null,c[1],c[2],c[3],c[0]):c))});off.render(2400);assert.deepEqual(plain(a.getState().voice.rng),plain(off.getState().voice.rng));assert.deepEqual(plain(a.getState().voice.effects.sampleVibratoRng),plain(off.getState().voice.effects.sampleVibratoRng));assert.deepEqual(plain(a.getState().voice.volumeSwingRng),plain(off.getState().voice.volumeSwingRng));
 }
 // Explicit setters replace temporary Pan; P starts from PanSet, not Pan.
 {const rows=[[y(0x48,60,1,0,32)],[cell(null,null)],[cell(24,64)],[y(0)],[cell(16,0x2f)],[cell(19,0x8f)],[y(0)],[cell(19,0x91)],[y(0)],[cell(19,0x90)],[cell(24,128)],[y(0)]],a=make({speed:1,rows}),out=a.render(1920);assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),[128,128,64,64,56,255,255,128,128,128,128,128]);assert.deepEqual(plain(out.events.map(t=>fg(t).effects.temporaryPan)),[136,136,64,76,56,255,255,128,128,128,128,160]);assert.equal(a.getState().voice.effects.channels[0].panbrelloPhase,20);assert(fg(out.events[8]).surround);}
 {const a=make({speed:1,rows:[[y(0x48,60,1,0,32)],[cell(null,null,null,null,144)],[y(0)]]}),q=a.render(480);assert.equal(fg(q.events[1]).pan,64);assert.equal(fg(q.events[1]).effects.temporaryPan,64);assert.equal(fg(q.events[2]).effects.temporaryPan,76);}
 for(const nna of [0,1,2,3]){const o={speed:2,nna:[nna,nna],fadeouts:[[1,1]],rows:[[y(0x48,60,1,0,32)],[y(0,67,1,0,32)],[y(0)],[key(72)]]},out=make(o).render(1280);assert.equal(fg(out.events[2]).id,2);assert.equal(fg(out.events[2]).effects.temporaryPan,148);for(const t of out.events.slice(2))for(const v of t.voices.filter(v=>!v.foreground&&!v.ended))assert.equal(v.effects.temporaryPan,v.id===1?140:164,'detached NNA captured pan');}
 for(const flags of [13,29])for(const speed of [1,2,3]){const rows=[[y(0x48,60,1,0,32),cell(19,0xe2,null,null,null,1)],[cell(null,null)],[y(0)]];const q=make({flags,speed,rows}).render(speed*5*160);let phase=0,held=128;for(const t of q.events){if(t.row!==1){phase=(phase+4)%256;held=audible(128,waveAt(phase,0),16);}assert.equal(fg(t).effects.temporaryPan,held);}}
 for(const flags of [13,29])for(let byte=0;byte<256;byte++){const q=make({flags,speed:1,rows:[[y(0,60,1,0,32)],[y(byte)],[y(0)]]}).render(480);let phase=0;assert.equal(fg(q.events[0]).effects.temporaryPan,128);for(const t of q.events.slice(1)){phase=(phase+(byte>>4))%256;assert.equal(fg(t).effects.temporaryPan,audible(128,waveAt(phase,0),(byte&15)*2));}}
 for(const flags of [13,29]){const a=make({flags,speed:2,rows:[[y(0x48,60,1,0,32)],[cell(19,0x52)],[y(0)],[cell(19,0)],[y(0)]]}),q=a.render(1600);assert.equal(fg(q.events[4]).effects.temporaryPan,192);assert.equal(a.getState().voice.effects.channels[0].panbrelloPhase,8);}
 for(const ramp of [false,true])for(const nna of [0,1,2,3]){const o={nna:[nna,nna],rows:[[y(0x48,60,1,0,32)],[key(64)],[y(0)],[y(0,67,1,0,32)],[y(0x02)],[y(0)]]},a=make(o,{ramp}),b=make(o,{ramp}),q=a.render(2880),pieces=[],events=[];
  for(const n of [0,3,157,641,1,1278,800]){const z=b.render(n);pieces.push(...z.pcm);events.push(...z.events);}assert.deepEqual(pieces,Array.from(q.pcm));assert.deepEqual(plain(events),plain(q.events));assert.deepEqual(plain(a.getState()),plain(b.getState()));
  for(const action of ['reset','stop']){a[action]();if(action==='stop')a.reset();assert.deepEqual(Array.from(a.render(2880).pcm),Array.from(q.pcm));}
  const player=require('../lib/it-bass-player'),p=player.create(moduleBytes(o),8000,4);player.pull(p,801);const saved={...p,bytes:new Uint8Array(p.bytes)},tail=player.pull(p,399);assert.deepEqual(player.pull(saved,399),tail);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(saved)));const seeked={...saved,frame:801,bytes:new Uint8Array(saved.bytes)};assert.deepEqual(player.pull(seeked,399),tail);player.dispose(p);player.dispose(saved);player.dispose(seeked);
 }
 {const a=make({speed:2,rows:[[y(0x48,60,1,0,32)],[cell(2,0)]]},{repeat:1}),q=a.render(1280);assert.equal(fg(q.events[4]).effects.temporaryPan,148);a.reset();assert.equal(fg(a.render(1).events[0]).effects.temporaryPan,136);}
 {const q=make({speed:4,nna:[1,1],rows:[[y(0x48,60,1,0,32),y(0xf7,64,2,1,32)],[y(0,67,1,0,32),y(0,null,null,1)]]}).render(1280);for(let i=0;i<q.events.length;i++){assert.equal(fg(q.events[i]).effects.temporaryPan,audible(128,waveAt((i+1)*4%256,0),16));assert.equal(fg(q.events[i],1).effects.temporaryPan,audible(128,waveAt((i+1)*15%256,0),14));}}
 for(const samples of [[{pcm:[1],loop:null}],[{pcm:wave,globalVolume:0}]]){const a=make({samples,rows:[[key()],[y(0x48)],[y(0)],[y(0,60,1,0,32)]]});a.render(1920);assert.equal(a.getState().voice.effects.channels[0].panbrelloSpeed,4);}
 // Independent literal planar stereo samples at both widths, with unequal
 // L/R markers. No decoder or mixer change is needed for transient pan.
 for(const bits of [8,16])for(const ramp of [false,true]){
  const raw=require('./test-it-raw-stereo-6096.cjs'),rows=[[y(0x48,60,1,0,32)],[y(0x02)],[y(0)]],left=Array.from(wave),right=left.map((n,i)=>i%3?~n:17),o={speed:3,c5:[8000,8000],samples:[{left,right,loop:[0,1024]},{left,right,loop:[0,1024]}],rows};
  const literalRows=[136,140,148,136,136,136,140,140,140].map((p,i)=>[cell(null,null,i?null:60,i?null:1,128+p/4)]),a=api.createRenderer(raw.moduleBytes(o,bits),8000,{ramp}),b=api.createRenderer(raw.moduleBytes({...o,speed:1,rows:literalRows},bits),8000,{ramp}),q=a.render(1440),z=b.render(1440);assert.deepEqual(Array.from(q.pcm),Array.from(z.pcm));
  if(!ramp)for(let f=0;f<1440;f++){const pan=[136,140,148,136,136,136,140,140,140][Math.floor(f/160)];assert.equal(q.pcm[f*2],Math.fround(left[f%1024]/256*(256-pan)/256)||0);assert.equal(q.pcm[f*2+1],Math.fround(right[f%1024]/256*pan/256)||0);}
 }
 // Literal fractional gain/envelope ordering and physical-end progression.
 for(const gain of [1,16]){const o={speed:3,c5:[8000,8000],channelPan:11,channelVolume:37,globalVolume:81,mixVolume:77,samples:[{pcm:wave,globalVolume:43}],envelopes:[[1,'volume',[[0,64],[20,19]],1],[1,'pan',[[0,-16],[20,16]],1]]},out=make(o,{gain}).render(1440);let phase=0;for(let i=0;i<out.events.length;i++){phase=(phase+4)%256;const v=fg(out.events[i]),pan=audible(44,waveAt(phase,0),i<3?16:4),p=Math.max(0,Math.min(255,pan+Math.trunc(v.envelopes.pan.value*(128-Math.abs(pan-128))/32)));assert.equal(v.pan,44);assert.equal(v.pan256,p);for(let f=i*160;f<(i+1)*160;f++){const sample=wave[f%1024]/128,volume=32*v.envelopes.volume.value/4096*43/64*37/64*81/128*77/48;assert.equal(out.pcm[f*2],Math.fround(sample*volume*(256-p)/256)*gain||0);assert.equal(out.pcm[f*2+1],Math.fround(sample*volume*p/256)*gain||0);}}}
 {const a=make({speed:4,c5:[8000,8000],samples:[{pcm:Array(400).fill(64),loop:null}],envelopes:[[1,'volume',[[0,64],[20,1]],1]],rows:[[y(0x48,60,1,0,32)]]}),q=a.render(640);assert.equal(fg(q.events[1]).envelopes.volume.position,1);assert(a.getState().voice.voices.some(v=>v&&v.ended));}
 // Existing G/PPS/RV/DCT lifecycle boundaries still precede Y mutation.
 for(const extra of [{pps:[8,0]},{swing:[17,0]},{dct:[1,0]}]){const a=make({...extra,nna:[1,1],rows:[[key()],[y(2,67,1,0,193)]]});a.render(480);assert.throws(()=>a.render(1),e=>e.code==='UNSUPPORTED');}
 const {decode}=require('./test-it-voice-effects');
 for(const bad of [y(2,60,1,1,193),y(2,null,1,1),y(2,254,1,1),...Array.from({length:13},(_,i)=>cell(19,0x53+i,60,1,32,1))]){const f=decode(moduleBytes({random:[13,0],swing:[51,0],rows:[[key(),bad]]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=require('../lib/it-sequencer').createSequencer(f.header,f.patterns),before=plain(c.getState());assert.throws(()=>c.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);}
}
async function publicSuite(module,flags=0x204){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
 const song={nna:[1,1],rows:[[y(0x48,60,1,0,32)],[key(64)],[y(0x02)],[y(0,67,1,0,32)],[y(0x2f)],[y(0)]]},raw=moduleBytes(song);
 const control=bytes=>{const p=player.create(bytes,8000,flags);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}};
 const a=fixture(module);try{const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(ptr,Buffer.alloc(raw.length));assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw),'private memory input');
 const map=fn=>song.rows.map(row=>row.map(c=>c[4]===25?fn(c):c));assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:map(c=>cell(null,null,c[1],c[2],c[3],c[0]))})));let memory=0;const literalMemory=map(c=>{memory=((c[5]>>4||memory>>4)<<4)|(c[5]&15||memory&15);return cell(25,memory,c[1],c[2],c[3],c[0]);});assert.deepEqual(pcm,control(moduleBytes({...song,rows:literalMemory})),'Y00 nibble recall');assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:map(c=>c[5]===0?cell(25,0x32,c[1],c[2],c[3],c[0]):c)})));
 const simple=moduleBytes({rows:[[y(0x48,60,1,0,32)],[y(0x02)],[y(0)]]}),literal=moduleBytes({speed:1,rows:[136,140,148,136,136,136,140,140,140].map((v,i)=>[cell(null,null,i?null:60,i?null:1,128+v/4)])});assert.deepEqual(control(simple).subarray(0,1440*4),control(literal).subarray(0,1440*4));
 const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=2);
 const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(91);const tail=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=saved;const m=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),tail);assert.equal(registry.digests().audio,digest);
 const rec=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(rec.bytes,null);
 const lp=a.alloc(simple.length);a.put(lp,simple);const lh=a.call('BASS_MusicLoad',[1,lp,0,0,simple.length,flags,8000]),offset=a.records.length;a.call('BASS_ChannelPlay',[lh,1]);assert.deepEqual(Buffer.concat(a.records.slice(offset).map(r=>r.pcm)).subarray(0,1440*4),control(literal).subarray(0,1440*4));a.call('BASS_MusicFree',[lh]);
 const path=a.alloc(64);a.put(path,Buffer.from('C:\\panbrello.it\0'));a.vfs.files.set('c:\\panbrello.it',{data:Buffer.from(simple),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]),fstart=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(fstart).map(r=>r.pcm)),control(simple));a.call('BASS_MusicFree',[fh]);
 const ended=moduleBytes({speed:1,rows:[[y(0x11,60,1,0,32)],[cell(3,0)]]}),ep=a.alloc(ended.length);a.put(ep,ended);const eh=a.call('BASS_MusicLoad',[1,ep,0,0,ended.length,0x200,8000]);a.call('BASS_ChannelPlay',[eh,1]);a.tick(2000);assert.equal(a.call('BASS_ChannelIsActive',[eh]),0);a.call('BASS_MusicFree',[eh]);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}console.log('PASS checked-PE public BASS Y submitted PCM/OFF/literal/wrongmemory/file/private/C00/restart/liveNNA snapshot/stopfree');
}
function mutants(){
 const changes=[['speed memory','if (p >> 4 || c.panbrelloSpeed === undefined)','if (true)'],['depth memory','if (p & 15 || c.panbrelloDepth === undefined)','if (true)'],['phase width','c.panbrelloSpeed) & 255','c.panbrelloSpeed) & 63'],['speed scale','c.panbrelloSpeed = p >> 4','c.panbrelloSpeed = (p >> 4) * 4'],['tick0','if (c.command === 25) {\n            // CommandY','if (c.command === 25 && t.tick > 0) {\n            // CommandY'],['old tick0','if (c.command === 25) {\n            // CommandY','if (c.command === 25 && (!old || t.tick > 0)) {\n            // CommandY'],['lookup order','sampleSine[phase] :\n              waveform','sampleSine[(phase-c.panbrelloSpeed+256)%256] :\n              waveform'],['sign','base + delta, 0, 64','base - delta, 0, 64'],['clamp','base + delta, 0, 64','base + delta, 1, 63'],['base overwrite','e.temporaryPan = Math.min','e.temporaryPan = v.pan = Math.min'],['new key','c.panbrelloPhase = ((c.panbrelloPhase','if (c.voiceId !== v.id) c.panbrelloPhase = 0; c.panbrelloPhase = ((c.panbrelloPhase'],['scope','if (!v.foreground) continue;','if (!v.foreground && c.command !== 25) continue;'],['surround','if (!v.surround) {','if (true) {'],['S5 reset','c.panbrelloWaveform = p - 0x50; c.panbrelloPhase = 0;','c.panbrelloWaveform = p - 0x50;'],['reset','channels = Array.from','channels = channels || Array.from'],['neutral','if (!v.foreground) continue;','if (!v.foreground) continue; if (c.command !== 25 && e.temporaryPan !== undefined) e.temporaryPan = v.pan;']];
 for(const [name,from,to] of changes){const source=fs.readFileSync(require.resolve('../lib/it-voice-effects'),'utf8');assert(source.includes(from),name+' anchor');const a=require('./test-it-voice-effects').browser(source.replace(from,to)).effects,b=browser({'it-voice-effects':[from,to]});assert.throws(()=>{direct(a,false);suite(b.renderer,b.voice);},undefined,name+' must be RED');}
 for(const [name,from,to] of [['transport','v.effects.temporaryPan : v.pan','v.pan : v.pan'],['envelope base','128 - Math.abs(audiblePan - 128)','128 - Math.abs(v.pan - 128)'],['double pan','clamp(audiblePan + Math.trunc','clamp(audiblePan + audiblePan - v.pan + Math.trunc']]){const source=fs.readFileSync(require.resolve('../lib/it-voice-state'),'utf8');assert(source.includes(from),name+' anchor');const b=browser({'it-voice-state':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
 return changes.length+3;
}
if(require.main===module){const count=direct();suite();const b=browser();suite(b.renderer,b.voice);console.log(`PASS IT Yxx ${count} independent ticks/all256bytes/nibble memory/literalLR/lifecycle/UMD; ${mutants()} mutants RED`);}
module.exports={moduleBytes,direct,suite,mutants,waveAt,audible,publicSuite};

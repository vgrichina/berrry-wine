'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const fg=t=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===0);
const key=(n=60,i=1,ch=0,vol=64)=>cell(null,null,n,i,vol,ch);
// CC0 authored IT214 compressed samples, generated entirely in tracked code.
function moduleBytes(o={}) {return base({speed:3,rows:[[cell(16,2,60,1,64)],[cell(16,0)],[cell(16,0x2f)]],...o});}

// Independent classification: explicit hexadecimal command classes, with
// coarse F0/0F excluded from fine classes and FF explicitly fine LEFT.
function referenceDelta(p,tick) {
  const h=p.toString(16).padStart(2,'0');
  if (/^[0-9a-f]0$/.test(h)) return tick ? -parseInt(h[0],16) : null;
  if (/^0[1-9a-f]$/.test(h)) return tick ? parseInt(h[1],16) : null;
  if (/^[1-9a-f]f$/.test(h)) return tick ? null : -parseInt(h[0],16);
  if (/^f[1-9a-e]$/.test(h)) return tick ? null : parseInt(h[1],16);
  return null;
}
function matrix(api=require('../lib/it-voice-effects')) {
  let count=0;
  for(const flags of [5,13,21,29,37,45,53,61])for(const initial of [0,1,15,32,49,63,64])
    for(const speed of [1,3])for(const active of [false,true])for(let p=0;p<256;p++) {
      const e=api.createVoiceEffects(flags),channels=Array.from({length:64},()=>({pan:128,surround:false,foreground:null}));
      channels[0].pan=Math.min(255,initial*4);channels[0].foreground=active?0:null;
      const voices=active?[{id:1,channel:0,foreground:true,ended:false,volume:64,pan:channels[0].pan,surround:false,
        randomPan:3,mappedNote:60,pitchBase:{c5Speed:8000}}]:[];
      let expected=initial;
      for(let tick=0;tick<speed;tick++) {
        e.advance({rowStart:tick===0,tick,commands:tick?[]:[{channel:0,applied:true,volume:null,command:16,parameter:p,note:null}]},channels,voices);
        const d=referenceDelta(p,tick);if(d!==null)expected=Math.max(0,Math.min(64,expected+d));
        const pan=Math.min(255,expected*4);assert.equal(channels[0].pan,pan,`P${p.toString(16)} tick${tick} pan${initial} flags${flags}`);
        if(active){assert.equal(voices[0].pan,pan);assert.equal(voices[0].randomPan,d===null&&tick===0?3:referenceDelta(p,0)===null&&referenceDelta(p,1)===null?3:0);}
        count++;
      }
      assert.equal(e.getState().channels[0].panSlideMemory,p);
      assert.equal(e.getState().sampleVibratoRng.draws,0);
    }
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Literal pan/base/stereo pairs precede aggregate comparisons and hashes.
  for(const [p,expected] of [[0x02,[128,136,144]],[0x20,[128,120,112]],
    [0x2f,[120,120,120]],[0xf2,[136,136,136]],[0xff,[68,68,68]],
    [0x0f,[128,188,248]],[0xf0,[128,68,8]],[0x12,[128,128,128]],[0,[128,128,128]]]) {
    const r=make({rows:[[cell(16,p,60,1,64)]],samples:[{pcm:[64,64,64,64]}]}),out=r.render(480);
    assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),expected);
    for(let i=0;i<3;i++){assert.equal(fg(out.events[i]).pan256,expected[i]);assert.deepEqual(Array.from(out.pcm.slice(i*320,i*320+2)),[(256-expected[i])/512,expected[i]/512]);}
    assert.equal(r.getState().voice.channels[0].pan,expected[2]);assert.equal(r.getState().voice.rng.draws,0);
  }
  for(const [pan,p,expected] of [[0,0x20,[0,0,0]],[64,2,[255,255,255]],[64,0x20,[255,248,240]],
    [1,0x2f,[0,0,0]],[63,0xf2,[255,255,255]]]) {
    const out=make({channelPan:pan,rows:[[cell(16,p,60,1,64)]]}).render(480);
    assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),expected);
  }
  for(const p of [2,0x20,0x0f,0xf0,0x2f,0xf2,0xff,0x12]) {
    const out=make({speed:1,rows:[[cell(16,p,60,1,64)]]}).render(160);
    assert.equal(fg(out.events[0]).pan,({47:120,242:136,255:68})[p]??128);
  }
  // P memory is independent of every older effect and explicit pan command.
  const rows=[[cell(16,2,60,1,64)],[cell(16,0)],[],[cell(4,3)],[cell(5,4)],[cell(6,5)],
    [cell(7,6)],[cell(8,0x48)],[cell(24,64)],[cell(19,0x88)],[cell(19,0x90)],[cell(16,0)]];
  let r=make({speed:2,rows}),out=r.render(rows.length*320);
  assert.deepEqual(plain(out.events.slice(0,6).map(t=>fg(t).pan)),[128,136,136,144,144,144]);
  assert.deepEqual(plain(out.events.slice(-2).map(t=>fg(t).pan)),[136,144]);
  let st=r.getState().voice.effects.channels[0];assert.equal(st.panSlideMemory,2);assert.equal(st.volumeMemory,3);assert.equal(st.pitchMemory,6);assert.equal(st.portamentoMemory,6);assert.equal(st.speed,4);assert.equal(st.depth,8);
  r=make({speed:2,rows:[[cell(16,0x2f,60,1,64)],[cell(16,0)],[],[cell(16,0)]]});out=r.render(1280);
  assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),[120,120,112,112,112,112,104,104]);
  r=make({speed:2,rows:[[cell(16,0,60,1,64)],[cell(16,0x20)],[cell(2,0)]]},{repeat:1});out=r.render(1280);
  assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),[128,128,128,120,120,120,120,112]);
  r.stop();r.reset();assert.deepEqual(plain(r.render(320).events.map(t=>fg(t).pan)),[128,128]);
  r=make({speed:2,rows:[[cell(16,2),cell(16,0x20,null,null,null,1)],[cell(16,0),cell(16,0,null,null,null,1)],[key(),key(60,1,1)]]});out=r.render(960);
  assert.equal(out.events[0].voices.length,0);assert.equal(fg(out.events[4]).pan,144);assert.equal(out.events[4].voices.find(v=>v.channel===1).pan,112);
  st=r.getState().voice.effects.channels;assert.equal(st[0].panSlideMemory,2);assert.equal(st[1].panSlideMemory,0x20);assert(!('panSlideMemory' in st[2]));
  // An enabled note default wins on allocation, then P takes the active base
  // (including PPS). Main fine P follows volume pan, before envelope/RP.
  for(const defaults of [{defaultPan:[16]},{samples:[{pan:128|16}]}]) {
    r=make({...defaults,rows:[[cell(16,2)],[cell(16,0,60,1,64)]]});out=r.render(960);
    assert.deepEqual(plain(out.events.slice(3).map(t=>fg(t).pan)),[64,72,80]);
  }
  r=make({pps:[8,0],random:[13,0],swing:[100,0],envelopes:[[1,'pan',[[0,16]],1]],
    rows:[[cell(16,0x2f,68,1,152)]]});out=r.render(1);
  assert.equal(fg(out.events[0]).pan,88);assert.equal(fg(out.events[0]).pan256,132);assert.equal(fg(out.events[0]).randomPan,0);
  assert.deepEqual(Array.from(out.pcm),[.07000732421875,.07452392578125]);
  assert.equal(r.getState().voice.rng.draws,1);assert.equal(r.getState().voice.volumeSwingRng.draws,1);
  r=make({random:[13,0],rows:[[cell(16,2,60,1,64)]]});out=r.render(480);
  assert.deepEqual(plain(out.events.map(t=>[fg(t).pan,fg(t).randomPan])),[[128,-6],[136,0],[144,0]]);
  r=make({random:[13,0],rows:[[cell(16,0x12,60,1,64)]]});out=r.render(480);
  assert(out.events.every(t=>fg(t).randomPan===-6));
  r=make({random:[13,0],envelopes:[[1,'pan',[[0,0],[8,32]],1]],rows:[[cell(16,2,60,1,64)]]});out=r.render(480);
  assert.deepEqual(plain(out.events.map(t=>[fg(t).pan,fg(t).pan256,fg(t).envelopes.pan.position])),[[128,104,0],[136,151,1],[144,172,2]]);
  r=make({random:[13,0],rows:[[cell(16,0,60,1,64)]]});out=r.render(480);
  assert.deepEqual(plain(out.events.map(t=>[fg(t).pan,fg(t).randomPan])),[[128,-6],[128,0],[128,0]]);
  r=make({rows:[[cell(16,2,60,1,152)]]});out=r.render(480);
  assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),[96,104,112]);
  for(const flags of [13,45]) {
    r=make({flags,random:[13,0],rows:[[key()],[cell(16,0x2f,72,null,195)]]});out=r.render(960);
    assert(out.events.every(t=>fg(t).id===1));assert.equal(fg(out.events[3]).pan,120);
    assert.equal(r.getState().voice.rng.draws,1);assert.equal(r.getState().voice.effects.channels[0].panSlideMemory,0x2f);
  }
  // Surround is skipped but remembers P. S90 leaves it on; X/S8 clear it.
  for(const p of [0,2,0x20,0x2f,0xf2,0xff,0x12]) {
    r=make({channelPan:100,random:[13,0],rows:[[cell(16,p,60,1,64)],[cell(19,0x90)]]});out=r.render(960);
    assert(out.events.every(t=>fg(t).pan===128&&fg(t).surround&&fg(t).randomPan===-6));
    assert.equal(r.getState().voice.effects.channels[0].panSlideMemory,p);assert.deepEqual(Array.from(out.pcm.slice(0,2)),[.25,-.25]);
  }
  for(const override of [[24,64],[19,0x84]]) {
    r=make({channelPan:100,rows:[[cell(16,2,60,1,64)],[cell(...override)],[cell(16,0)]]});out=r.render(1440);
    assert.deepEqual(plain(out.events.slice(-3).map(t=>[fg(t).pan,fg(t).surround])),override[0]===19?[[68,false],[76,false],[84,false]]:[[64,false],[72,false],[80,false]]);
  }
  // Old NNA tails keep their own PPS base/envelope, never the slid/default
  // pan of a later foreground. Existing next-RP-copy and RV policies remain.
  for(const nna of [0,1,2,3]) {
    r=make({speed:2,nna:[nna,0],pps:[8,0],random:[13,0],swing:[50,0],envelopes:[[1,'pan',[[0,0],[8,16]],1]],rows:[[key(68)],[cell(16,2,52,1,64)],[cell(16,0x1f,76,1,64)]]},{rngState:4169137152});out=r.render(960);
    assert.deepEqual(plain(out.events.map(t=>fg(t).pan)),[160,160,96,104,164,164]);
    if(nna){const old=out.events[5].voices.find(v=>v.id===1),tail=out.events[5].voices.find(v=>v.id===2);assert.equal(old.pan,160);assert.equal(old.randomPan,-6);assert.equal(tail.pan,104);assert.equal(tail.randomPan,7);assert.equal(old.envelopes.pan.position,5);assert.equal(tail.envelopes.pan.position,3);assert.equal(old.volumeSwing.random,out.events[0].voices[0].volumeSwing.random);}
    assert.equal(r.getState().voice.rng.draws,3);assert.equal(r.getState().voice.volumeSwingRng.draws,3);
  }
  r=make({nna:[1,0],rows:[[cell(19,0x91,60,1,64)],[cell(24,64,60,1,64)],[cell(16,2)]]});out=r.render(1440);
  assert.equal(out.events[8].voices.find(v=>v.id===1).surround,true);assert.equal(fg(out.events[8]).pan,80);
  // Silent foregrounds still slide; physical sample end instead updates the
  // host default, without touching the old incarnation or consuming draws.
  r=make({rows:[[cell(16,2,60,1,0)]]});out=r.render(480);assert.equal(fg(out.events[2]).pan,144);
  r=make({speed:2,samples:[{pcm:[64,0],loop:null}],rows:[[key()],[cell(16,2)],[key()]]},{maxVoices:1});out=r.render(960);
  assert.equal(out.events[3].voices[0].pan,128);assert.equal(fg(out.events[4]).pan,136);assert.equal(fg(out.events[4]).id,2);
  r=make({speed:2,maps:[[1,61,61,0]],rows:[[key()],[cell(16,2,61,1)]]});out=r.render(640);assert.equal(fg(out.events[3]).id,1);assert.equal(fg(out.events[3]).pan,136);
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  function voice(o){const f=decode(moduleBytes(o));return {p:vapi.createVoiceState(f.header,f.samples,{effects:true}),s:createSequencer(f.header,f.patterns)};}
  for(const parameter of [-1,256,1.5,NaN]){const {p,s}=voice({random:[13,0],swing:[100,0]}),t=s.advance({maxTicks:1}).events,before=plain(p.getState());t[0].commands[0].parameter=parameter;assert.throws(()=>p.advance(t),e=>e.code==='INVALID');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);}
  for(const o of [{pps:[8,0]},{swing:[100,0]},{dct:[1,0],nna:[1,1]}]) {
    const {p,s}=voice({...o,speed:1,rows:[[key()],[cell(16,0x1f,72,null,195)]]});p.advance(s.advance({maxTicks:1}).events);
    const before=plain(p.getState());assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const o of [{dct:[1,0],nna:[0,0]},{dct:[1,0],nna:[1,0],pps:[8,0]},{dct:[1,0],nna:[1,0],swing:[100,0]}])assert.throws(()=>make({...o,rows:[[cell(16,2,60,1,64)]]}).render(1),e=>e.code==='UNSUPPORTED');
  for(const note of [null,254,255])assert.throws(()=>make({rows:[[key()],[cell(16,0x1f,note,2)]]}).render(960),e=>e.code==='UNSUPPORTED');
  {const {p,s}=voice({random:[13,0],swing:[100,0]}),t=s.advance({maxTicks:1}).events,before=plain(p.getState());assert.equal(p.advance(t,{maxWork:0}).consumed,0);assert.deepEqual(plain(p.getState()),before);t[0].commands[0].applied=false;p.advance(t);assert.equal(p.getState().rng.draws,0);assert(!('panSlideMemory' in p.getState().effects.channels[0]));}
  {const o={nna:[1,1],random:[13,13],swing:[50,50],pps:[8,-8],vibrato:[[1,64,64,3]],rows:[[cell(16,2,68,1,64)],[cell(16,0,52,1,64)],[cell(16,0x2f,76,2,64)],[cell(16,0x12)]]},p=make(o),q=make({...o,rows:o.rows.map(row=>row.map(([ch,n,i,v])=>cell(null,null,n,i,v,ch)))});p.render(1920);q.render(1920);const a=p.getState().voice,b=q.getState().voice;assert.deepEqual(plain(a.rng),plain(b.rng));assert.deepEqual(plain(a.volumeSwingRng),plain(b.volumeSwingRng));assert.deepEqual(plain(a.effects.sampleVibratoRng),plain(b.effects.sampleVibratoRng));}
  // Same authored waveform moves energy across several ticks versus P OFF.
  for(const parameter of [2,0x20]) {
    const on=make({rows:[[cell(16,parameter,60,1,64)]]}).render(480).pcm,off=make({rows:[[key()]]}).render(480).pcm;
    const energy=(pcm,ch,start)=>{let n=0;for(let i=start*320+ch;i<(start+1)*320;i+=2)n+=pcm[i]*pcm[i];return n;};
    assert.deepEqual(Array.from(on.slice(0,320)),Array.from(off.slice(0,320)));
    for(let t=1;t<3;t++){assert(parameter===2?energy(on,1,t)>energy(off,1,t):energy(on,0,t)>energy(off,0,t));}
  }
  const song={nna:[1,1],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],rows:[[cell(16,2,60,1,64)],[cell(16,0,62,1,64)],[cell(16,0x2f,64,1,64)],[cell(16,0xf2)],[cell(16,0)],[cell(2,0)]]};
  for(const ramp of [false,true]) {
    const bytes=moduleBytes(song),opts={ramp,repeat:3},p=api.createRenderer(bytes,8000,opts),q=api.createRenderer(bytes,8000,opts),whole=p.render(4300),pcm=[],events=[];
    for(const n of [0,1,159,3,477,0,320,1340,2000]){const z=q.render(n);pcm.push(...z.pcm);events.push(...plain(z.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(plain(q.getState()),plain(p.getState()));
    q.reset();assert.deepEqual(q.render(4300).pcm,whole.pcm);q.stop();q.reset();assert.deepEqual(q.render(4300).pcm,whole.pcm);assert(q.getState().repeats>0);
    const player=require('../lib/it-bass-player'),s=player.create(bytes,8000,ramp?0x204:4);player.pull(s,1001);assert(player.inspect(s).voice.voices.filter(v=>v&&!v.ended).length>1);
    const saved=plain(s),expected=player.pull(s,1777);saved.bytes=new Uint8Array(s.bytes);assert.deepEqual(player.pull(saved,1777),expected);for(const v of [s,saved])player.dispose(v);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),o={nna:[1,1],rows:[[cell(16,2,60,1,64)],[cell(16,0,60,1,64)],[cell(16,0x2f,60,1,64)],[cell(16,0xf2)],[cell(16,0)]]},raw=moduleBytes(o);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
    const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
    function control(bytes){const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
    assert.deepEqual(pcm,control(raw));
    for(const [cmd,param] of [[null,null],[16,0x20],[16,0x2f],[16,0xf2],[16,0]]){const rows=o.rows.map(row=>row.map(([ch,n,i,v])=>cell(cmd,param,n,i,v,ch)));assert.notDeepEqual(pcm,control(moduleBytes({...o,rows})));}
    assert(player.inspect(s).voice.voices.filter(v=>v&&!v.ended).length>1);assert.equal(player.inspect(s).voice.effects.channels[0].panSlideMemory,0xf2);
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;
    a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
    const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);assert.equal(player.inspect(restored).voice.rng.draws,0);assert(!('panSlideMemory' in player.inspect(restored).voice.effects.channels[0]));
    assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE public BASS P stereo PCM/OFF/direction/fine/memory/restart/live-NNA snapshot/stop/free');
}
function main(){
  suite();const b=browser();suite(b.renderer,b.voice);const vectors=matrix();
  const mutations=[
    ['direction','delta = lo === 0 ? -hi : lo;','delta = lo === 0 ? hi : -lo;'],
    ['scale','+ delta, 0, 64) * 4','+ delta / 4, 0, 64) * 4'],
    ['precedence','if (lo === 15) delta = -hi;','if (lo === 15) delta = hi === 15 ? lo : -hi;'],
    ['coarse tick','if (t.tick === 0) continue;','if (false) continue;'],
    ['fine tick','if (t.tick !== 0) continue;','if (false) continue;'],
    ['memory','c.parameter = c.panSlideMemory;','c.parameter = p;'],
    ['default scope','owned.pan = pan;\n          // Same positional','void pan;\n          // Same positional'],
    ['voice scope','if (v) {\n            v.pan = pan; v.randomPan = 0;','for (const v of voices) if (v && !v.ended) {\n            v.pan = pan; v.randomPan = 0;'],
    ['clamp','+ delta, 0, 64) * 4','+ delta, 1, 63) * 4'],
    ['endpoint','base === 255 ? 64 : base / 4','base / 4'],
    ['surround','if (v ? v.surround : owned.surround) continue;','if (false) continue;'],
    ['RP','if (v) {\n            v.pan = pan; v.randomPan = 0;','if (v) {\n            v.pan = pan;']
  ];
  for(const [name,from,to] of mutations){const b=browser({'it-voice-effects':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log(`PASS IT P literal stereo/state/RNG/scope/lifecycle/chunks; ${vectors} independent vectors; ${mutations.length} mutants RED`);
}
if(require.main===module)main();
module.exports={moduleBytes,suite,matrix,referenceDelta,publicSuite};

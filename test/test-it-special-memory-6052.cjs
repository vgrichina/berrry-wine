'use strict';
const assert = require('node:assert/strict');
const {moduleBytes: base, wave} = require('./test-it-high-sample-offset-6040.cjs');
const {cell, browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const special = (p,n=null,i=null,ch=0,v=null) => cell(19,p,n,i,v,ch);
const key = (n=60,i=1,ch=0) => cell(null,null,n,i,64,ch);
const fg = (t,ch=0) => t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
const supported = [0x30,0x31,0x32,...Array.from({length:16},(_,i)=>0x80+i),0x90,0x91,...Array.from({length:16},(_,i)=>0xa0+i),0xb0,0xb1,0xe0,0xe1,0xef];
function moduleBytes(o={}) {return base({samples:[{pcm:wave(131600),loop:[0,131600]}],rows:[[special(0x8f)],[special(0,60,1,0,64)]],...o});}
function direct(api=require('../lib/it-voice-effects')) {
  const owned=()=>Array.from({length:64},()=>({foreground:null,pan:128,surround:false,volume:64}));
  const event=(p,ch=0,extra={})=>({channel:ch,applied:true,command:19,parameter:p,note:null,instrument:null,volume:null,...extra});
  const tick=commands=>({rowStart:true,tick:0,commands});
  let count=0;
  for(const a of supported)for(const b of supported)for(const ch of [0,1,63]) {
    const e=api.createVoiceEffects(13),cs=owned(),row=x=>e.advance(tick(x),cs,[]);
    assert.equal(e.validateCommands([event(0,ch)])[0].parameter,0);
    row([event(a,ch)]);assert.equal(e.validateCommands([event(0,ch)])[0].parameter,a);
    row([event(b,ch)]);const input=Object.freeze([Object.freeze(event(0,ch))]);
    assert.equal(e.validateCommands(input)[0].parameter,b);assert.equal(input[0].parameter,0);
    assert.equal(e.validateCommands([event(0,(ch+1)%64)])[0].parameter,0);
    cs[ch].pan=7;cs[ch].surround=false;
    row([event(0,ch)]);assert.equal(e.validateCommands([event(0,ch)])[0].parameter,b);
    if(b>=0x80&&b<=0x8f)assert.equal(cs[ch].pan,Math.min(255,((((b&15)*17+2)>>2)*4)));
    if(b===0x91)assert.equal(cs[ch].surround,true);
    if(b>=0xa0&&b<=0xaf)assert.equal(e.getState().channels[ch].highSampleOffsetMemory,b&15);
    if(b>=0x30&&b<=0x32)assert.equal(e.getState().channels[ch].waveform,b&15);
    row([event(a,ch,{applied:false})]);assert.equal(e.validateCommands([event(0,ch)])[0].parameter,b);
    const snap=e.getState();snap.channels[ch].waveform=99;
    assert.equal(e.validateCommands([event(0,ch)])[0].parameter,b);
    for(const command of [7,8,14,15,16,23])row([{...event(7,ch),command}]);
    assert.equal(e.validateCommands([event(0,ch)])[0].parameter,b);
    e.reset();assert.equal(e.validateCommands([event(0,ch)])[0].parameter,0);count++;
  }
  // Validation is pure, including unsupported recalls from a hypothetical
  // external memory. An invalid row cannot seed memory or change earlier hosts.
  for(const p of [1,0x20,0x33,0x70,0x7f,0x92,0x9e,0x71,0x72,0xf0]) {
    const e=api.createVoiceEffects(13),cs=owned(),before=plain(e.getState());
    assert.throws(()=>e.advance(tick([event(0x8f),event(p,1)]),cs,[]),x=>x.code==='UNSUPPORTED');
    const after=plain(e.getState());after.status=before.status;assert.deepEqual(after,before);
    assert.equal(e.validateCommands([event(0)])[0].parameter,0);
    assert.throws(()=>api.validateCommands([event(0)],new Map([[0,p]])),x=>x.code==='UNSUPPORTED');
  }
  for(const p of [-1,256,1.5,NaN]) assert.throws(()=>api.validateCommands([event(p)]),x=>x.code==='INVALID');
  const e=api.createVoiceEffects(13),cs=owned();e.advance(tick([event(0x91)]),cs,[]);
  // S90 overwrites recall even though it deliberately leaves surround alone.
  e.advance(tick([event(0x90)]),cs,[]);cs[0].surround=false;
  e.advance(tick([event(0)]),cs,[]);assert.equal(cs[0].surround,false);
  const before=plain(e.getState());e.advance({rowStart:false,tick:1,commands:[]},cs,[]);
  assert.equal(e.validateCommands([event(0)])[0].parameter,0x90);
  assert.deepEqual(e.getState().sampleVibratoRng,before.sampleVibratoRng);
  {const e=api.createVoiceEffects(13),cs=owned();e.advance(tick([event(0xaf)]),cs,[]);
    assert.throws(()=>e.validateCommands([event(0,0,{note:60,instrument:1,volume:195})]),x=>x.code==='UNSUPPORTED');}
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Independent literal pan values and stereo PCM. A note-less X disturbs
  // pan between the remembered S command and its recall with a new note.
  const pans=[0,16,36,52,68,84,104,120,136,152,172,188,204,220,240,255];
  for(let n=0;n<16;n++) {
    const x=make({rows:[[special(0x80+n)],[cell(24,128)],[special(0,60,1,0,64)]]});
    x.render(320);const o=x.render(1),v=fg(o.events[0]);assert.equal(v.pan,pans[n]);assert.equal(v.surround,false);
    assert.deepEqual(Array.from(o.pcm),[-112/128*(256-pans[n])/256 || 0,-112/128*pans[n]/256 || 0]);
  }
  {const x=make({rows:[[special(0x91)],[cell(24,0)],[special(0,60,1,0,64)]]});x.render(320);const q=x.render(1);
    assert.equal(fg(q.events[0]).surround,true);assert.deepEqual(Array.from(q.pcm),[-112/256,112/256]);}
  // Literal zero nibble always replaces prior S memory across subcommands.
  for(const p of [0x30,0x80,0x90,0xa0]) {
    const rows=[[special(0x91)],[special(p)],[special(0,60,1,0,64)],[cell(15,0,60,1,64)]];
    const x=make({rows}),o=x.render(481);
    if(p===0x30)assert.equal(x.getState().voice.effects.channels[0].waveform,0);
    if(p===0x80)assert.equal(fg(o.events[2]).pan,0);
    if(p===0x90)assert.equal(fg(o.events[2]).surround,true);
    if(p===0xa0)assert.equal(fg(o.events[3]).sampleOffset,0);
  }
  // All high offsets, SA0 clearing, independent O00 and actual literal first
  // PCM. S00 does not itself seek even when it recalls SA.
  for(let h=0;h<16;h++) {
    const raw=base({rows:[[cell(15,1)],[special(0xa0+h)],[special(0,60,1,0,64)],[cell(15,0,60,1,64)]],samples:[{pcm:wave(),loop:null}]});
    const x=api.createRenderer(raw,8000);x.render(320);let q=x.render(1);assert(!('sampleOffset' in fg(q.events[0])));assert.deepEqual(Array.from(q.pcm),[-112/256,-112/256]);
    x.render(159);q=x.render(1);const offset=h*65536+256;assert.equal(fg(q.events[0]).sampleOffset,offset);assert.deepEqual(Array.from(q.pcm),[wave()[offset]/256,wave()[offset]/256]);
    assert.equal(x.getState().voice.effects.channels[0].sampleOffsetMemory,1);
  }
  // Recall SA0 after another high offset was deliberately installed only in
  // the high-offset store: a new O must use the cleared high bits.
  {const x=make({rows:[[special(0xa1)],[special(0xa0)],[special(0)],[cell(15,1,60,1,64)]]});const q=x.render(481);assert.equal(fg(q.events[3]).sampleOffset,256);assert.equal(q.pcm[960],wave()[256]/256);}
  // Waveform recall changes later H playback; it consumes no random draws.
  for(const p of [0x30,0x31,0x32]) {
    const a=make({speed:3,rows:[[special(p)],[special(0,60,1,0,64)],[cell(8,0x48)]]});
    const b=make({speed:3,rows:[[special(p)],[special(p,60,1,0,64)],[cell(8,0x48)]]});
    const x=a.render(1440),y=b.render(1440);assert.deepEqual(Array.from(x.pcm),Array.from(y.pcm));assert.deepEqual(plain(a.getState()),plain(b.getState()));
    assert.equal(fg(x.events[6]).effects.waveform,p&15);
    assert.equal(a.getState().voice.effects.sampleVibratoRng.draws,0);
  }
  const {decode}=require('./test-it-voice-effects');
  const tick=(commands,row=0)=>({type:'tick',rowStart:true,tick:0,order:0,pattern:0,row,commands:commands.map(([channel,note,instrument,volume,command,parameter])=>({channel,note,instrument,volume,command,parameter,applied:true,muted:false,timingApplied:false,disposition:'voice-pending'}))});
  function core(o={},mutate=()=>{}) {const f=decode(moduleBytes(o));mutate(f);return vapi.createVoiceState(f.header,f.samples,{effects:true});}
  {const c=core();c.advance([tick([special(0xaf)])]);const t=tick([special(0)]),before=plain(t),o=c.advance([t]).outputs[0];
    assert.equal(o.rawCommands[0].parameter,0xaf);assert.deepEqual(t,before);assert.equal(c.getState().effects.ticks,c.getState().totalTicks);}
  // Resolve before lifecycle validation. Reject the WHOLE row, including a
  // lower-channel allocating/randomized trigger, without changing its state.
  for(const last of [0xa0,0xaf,0x91,0x31]) for(const bad of [special(0,null,1,1),special(0,255,1,1),special(0,60,1,1,195)]) {
    if(last<0xa0&&bad[3]===195)continue;
    const c=core({random:[13,0],swing:[50,0]});c.advance([tick([special(last,null,null,1)])]);
    const before=plain(c.getState()),t=tick([key(),bad],1),input=plain(t);
    assert.throws(()=>c.advance([t]),x=>x.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);assert.deepEqual(t,input);
  }
  for(const opt of [{pps:[8,0]},{swing:[50,0]},{dct:[1,0],nna:[1,0]}]) {
    const c=core(opt);c.advance([tick([special(0x8f,60,1,0,64)])]);const before=plain(c.getState());
    assert.throws(()=>c.advance([tick([special(0,72,1,0,195)],1)]),x=>x.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // A special-note/instrument cell is a genuine preallocation gap. The new
  // validation pass checks it before an earlier host draws or allocates.
  {const c=core();const before=plain(c.getState());assert.throws(()=>c.advance([tick([key(),special(0,255,1,1)])]),x=>x.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);}
  {const c=core({random:[13,0],swing:[50,0]},f=>{f.header.instruments[1].initialFilterCutoff.enabled=true;});
    c.advance([tick([special(0x8f,null,null,1)])]);const before=plain(c.getState());
    assert.throws(()=>c.advance([tick([key(),special(0,60,2,1,64)],1)]),x=>x.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);}
  {const c=core({random:[13,0],swing:[50,0]},f=>{f.samples.samples[1].vibrato={speed:1,depth:1,rate:1,waveform:4};});
    const before=plain(c.getState());assert.throws(()=>c.advance([tick([key(),special(0,60,2,1,64)])]),x=>x.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);}
  // Suppressed never remembers; muted is descriptive, not an applied flag.
  for(const applied of [true,false]) {
    const c=core(),t=tick([special(0x8f)]);t.commands[0].applied=applied;t.commands[0].muted=true;
    c.advance([t]);const o=c.advance([tick([special(0,60,1,0,64)],1)]).outputs[0];assert.equal(fg(o).pan,applied?255:128);
  }
  for(const p of [0x33,0x70,0x7f,0x92,0x71,0x72]) {
    const c=core(),before=plain(c.getState());assert.throws(()=>c.advance([tick([special(0x8f),special(p,60,1,1,64)])]),x=>x.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Initial S00 plays an ordinary note normally; a different channel starts
  // with independent empty memory. Caller-owned bytes remain immutable.
  {const raw=moduleBytes({rows:[[special(0x8f)],[special(0,60,1,1,64)]]}),copy=Buffer.from(raw),x=api.createRenderer(raw,8000),q=x.render(161);assert.equal(fg(q.events[1],1).pan,128);assert.deepEqual(raw,copy);}
  {const x=make({rows:[[special(0,60,1,0,64)]]}),q=x.render(1);assert.deepEqual(Array.from(q.pcm),[-112/256,-112/256]);}
  // Primary/literal equivalence exercises all NNA scopes, immutable cursors,
  // zero extra RNG, uneven chunks, reset, stop/restart and seek reconstruction.
  for(const nna of [0,1,2,3]) {
    const rows=[[special(0x8f,60,1,0,64)],[cell(24,64,64,1,64)],[special(0,68,1,0,64)],[special(0x91)],[special(0,72,1,0,64)],[special(0xa1)],[cell(15,1,60,1,64)],[special(0xa0)],[special(0)],[cell(15,0,60,1,64)]];
    const song={nna:[nna,nna],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],rows};
    const a=make(song),b=make(song),literal=make({...song,rows:rows.map((r,j)=>r.map(c=>c[4]===19&&c[5]===0?[...c.slice(0,5),j===2?0x8f:j===4?0x91:0xa0]:c))});
    const all=a.render(1761),parts=[],events=[];for(const n of [0,1,159,321,7,111,1162]){const q=b.render(n);parts.push(...q.pcm);events.push(...q.events);}
    assert.deepEqual(parts,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(a.getState()),plain(b.getState()));
    assert.equal(a.getState().voice.effects.ticks,a.getState().voice.totalTicks);
    assert.deepEqual(Array.from(literal.render(1761).pcm),Array.from(all.pcm));assert.deepEqual(plain(literal.getState()),plain(a.getState()));
    for(const action of ['reset','stop']) {a[action]();if(action==='stop')a.reset();assert.deepEqual(Array.from(a.render(1761).pcm),Array.from(all.pcm));}
    const player=require('../lib/it-bass-player'),raw=moduleBytes(song),p=player.create(raw,8000,4);player.pull(p,801);const q={...p,bytes:new Uint8Array(p.bytes)},pcm=player.pull(p,399);
    assert.deepEqual(player.pull(q,399),pcm);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
  }
  // Repeat keeps whole-S memory; reset clears it. SB/SE recall reaches the
  // actual transport rather than being swallowed as a voice no-op.
  {const rows=[[special(0,60,1,0,64)],[special(0x8f)],[cell(2,0)]],x=make({rows},{repeat:1}),q=x.render(481);assert.equal(fg(q.events[0]).pan,128);assert.equal(fg(q.events[3]).pan,255);x.reset();assert.equal(fg(x.render(1).events[0]).pan,128);}
  {const x=make({rows:[[special(0xe1)],[special(0)],[key()]]}),q=x.render(641);assert.deepEqual(plain(q.events.slice(0,5).map(e=>[e.row,e.rowCycle])),[[0,0],[0,1],[1,0],[1,1],[2,0]]);}
  {const x=make({rows:[[special(0xb0)],[special(0xb1)],[special(0)],[key()]]}),q=x.render(801);assert.deepEqual(plain(q.events.slice(0,6).map(e=>e.row)),[0,1,0,1,2,2]);}
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const p of [0x8f,0x91,0xa0,0x31]) {
    const rows=p>=0xa0?[[special(0xa1,60,1,0,64)],[special(p,64,1,0,64)],[special(0,68,1,0,64)],[cell(15,1,60,1,64)]]:p===0x31?[[special(p,60,1,0,64)],[special(0,64,1,0,64)],[cell(8,0x48)]]:[[special(p,60,1,0,64)],[cell(24,128,64,1,64)],[special(0,68,1,0,64)]];
    const song={rows,nna:[1,1],speed:p===0x31?3:1},raw=moduleBytes(song),a=fixture(module);
    function control(bytes) {const r=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(r,2048)),Buffer.from(player.pull(r,2048))]);}finally{player.dispose(r);}}
    try {
      const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
      const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw));
      assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=2);
      const off=rows.map(r=>r.map(([ch,n,i,v,cmd,byte])=>cell(cmd===19&&byte===0?null:cmd,cmd===19&&byte===0?null:byte,n,i,v,ch)));
      // SA0 recall is idempotent after literal SA0: compare with high-clear
      // removed as well, preserving exactly the same ordinary triggers.
      const changed=p===0xa0?rows.map(r=>r.map(([ch,n,i,v,cmd,byte])=>cell(cmd===19&&byte!==0xa1?null:cmd,cmd===19&&byte!==0xa1?null:byte,n,i,v,ch))):off;
      if(p!==0x31)assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:changed})));
      else assert.notDeepEqual(pcm,control(moduleBytes({...song,rows:rows.map(r=>r.map(c=>c[4]===19?[...c.slice(0,5),0x30]:c))})));
      const literal=rows.map(r=>r.map(c=>c[4]===19&&c[5]===0?[...c.slice(0,5),p]:c));assert.deepEqual(pcm,control(moduleBytes({...song,rows:literal})));
      const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,k=a.records.length;a.tick(91);const expected=a.records.slice(k).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
      await registry.restore(snap);a.ms=saved;const j=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(j).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
      const record=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(record.frame,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(record.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    } finally {a.close();}
  }
  console.log('PASS checked-PE public BASS S00 submitted PCM/literal/OFF/restart/snapshot/stop/free');
}
function main() {
  const count=direct();suite();const b=browser();suite(b.renderer,b.voice);
  const mutations=[
    ['scope','it-voice-effects','specialMemory.get(e.channel) || 0','specialMemory.get(0) || 0'],
    ['zero nibble','it-voice-effects','e.parameter === 0)','(e.parameter & 15) === 0)'],
    ['missing dispatch','it-voice-effects','for (const e of commands) {','for (const e of t.commands) {'],
    ['reset','it-voice-effects','specialMemory = new Map();','specialMemory = specialMemory || new Map();'],
    ['copy','it-voice-effects','e = {...e, parameter: specialMemory.get(e.channel) || 0};','e.parameter = specialMemory.get(e.channel) || 0;'],
    ['S90 memory','it-voice-effects','e.command === 19 && p)','e.command === 19 && p && p !== 0x90)'],
    ['recalled SA G boundary','it-voice-effects','(e.command === 15 || highOffset) && e.volume >= 193','e.command === 15 && e.volume >= 193'],
    ['late resolve','it-voice-state','if (effects) commands = effects.validateCommands(commands);','if (effects) effects.validateCommands(commands);'],
    ['lifecycle preflight','it-voice-state','for (const e of commands) command(e, {...ctx, channel: e.channel, note: e.note,\n            instrument: e.instrument, command: e.command, parameter: e.parameter}, true);',';'],
    ['double apply','it-voice-state','effects.advance({...t, commands}, s.channels, s.voices, player, true);','effects.advance({...t, commands}, s.channels, s.voices, player, true); effects.advance({...t, commands}, s.channels, s.voices, player, true);'],
    ['transport recall','it-sequencer','specialMemory.get(c) || 0','0']
  ];
  for(const [name,file,from,to] of mutations) {
    if(file==='it-voice-effects') {
      const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync(require.resolve('../lib/'+file),'utf8'),c={};assert(source.includes(from));vm.runInNewContext(source.replace(from,to),c);assert.throws(()=>direct(c.ITVoiceEffects),undefined,name+' must be RED');
    } else {const b=browser({[file]:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  }
  console.log(`PASS IT S00 ${count} independent overwrite/channel vectors; literal PCM/lifecycle/chunks/reset/repeat/seek; ${mutations.length} mutants RED`);
}
if(require.main===module)main();
module.exports={moduleBytes,direct,suite,publicSuite};

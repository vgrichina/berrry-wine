'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const decoder=require('../lib/it-sample-decoder'),mixer=require('../lib/it-pcm-mixer'),renderer=require('../lib/it-renderer');
const old=require('./test-it-uncompressed-sample-6044.cjs'),{cell}=require('./test-it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const pcmBytes=r=>Buffer.from(r.pcm.buffer,r.pcm.byteOffset,r.pcm.byteLength);
function sameRender(a,b){assert.deepEqual(pcmBytes(a),pcmBytes(b));assert.deepEqual(plain(a),plain(b));}
const words=[-32768,32767,-1,1,0,256,-256,0x1234,-0x1234,128,-129,255,-257];
const bad=(f,c)=>assert.throws(f,e=>!c||e.code===c);
function literal(specs=[{pcm:words,bits:16}],o={}) {
  const end=192+84*specs.length,at=o.offset??end;
  const b=Buffer.alloc(at+specs.reduce((n,s)=>n+s.pcm.length*(s.bits===8?1:2),0)+(o.tail||0),0xa7);b.fill(0,0,at);
  b.write('IMPM');b.writeUInt16LE(specs.length,36);b.writeUInt16LE(0x214,42);let pos=at;
  specs.forEach((s,i)=>{const h=192+4*specs.length+80*i;b.writeUInt32LE(h,192+4*i);b.write('IMPS',h);
    b[h+17]=b[h+19]=64;b[h+18]=s.flags??(s.bits===8?1:3);b[h+46]=s.conversion??1;b[h+47]=160;
    b.writeUInt32LE(s.pcm.length,h+48);b.writeUInt32LE(8000,h+60);b.writeUInt32LE(pos,h+72);
    for(const n of s.pcm){if(s.bits===8)b.writeInt8(n,pos++);else{b.writeInt16LE(n,pos);pos+=2;}}
  });return b;
}
function moduleBytes(o={},formats=[16,16]) {
  const specs=o.samples||[{pcm:old.wave(),loop:[100,900,true],sustain:[200,700,true]},{pcm:old.wave(777),loop:[1,700]}];
  const b=old.moduleBytes({...o,samples:specs}),d=decoder.loadITSampleTable(b),start=Math.min(...d.samples.map(s=>s.dataOffset)),prefix=Buffer.from(b.subarray(0,start)),chunks=[];let at=start;
  d.samples.forEach((s,i)=>{const format=formats[i]??16,pcm=specs[i]?.pcm||old.wave(64),bytes=Buffer.alloc(pcm.length*(format===16?2:1));
    pcm.forEach((n,j)=>{if(format===16)bytes.writeInt16LE(o.literal16?n:n*256,j*2);else bytes.writeInt8(n,j);});
    prefix[s.headerOffset+18]=(s.flags&~2)|(format===16?2:0);prefix.writeUInt32LE(at,s.headerOffset+72);chunks.push(bytes);at+=bytes.length;
  });return Buffer.concat([prefix,...chunks]);
}
function browser(changes={}) {
  const c={Uint8Array,Int8Array,Int16Array,Float32Array,DataView,SharedArrayBuffer};
  for(const name of ['it-instrument-decoder','it-pattern-decoder','it-sample-decoder','it-sequencer','it-voice-effects','it-voice-state','it-pcm-mixer','it-renderer']) {
    let source=fs.readFileSync(require.resolve('../lib/'+name),'utf8');if(changes[name]){const[a,b]=changes[name];assert(source.includes(a),name+' anchor');source=source.replace(a,b);}vm.runInNewContext(source,c);
  }return {decoder:c.ITSampleDecoder,mixer:c.ITPCMMixer,renderer:c.ITRenderer};
}
function literalSuite(d=decoder) {
  const load=(b,o)=>d.loadITSampleTable(b,o);
  for(const pcm of [[],[0],[-32768],[32767],words,Array.from({length:65536},(_,i)=>i-32768)])for(const offset of [undefined,4095]) {
    const b=literal([{pcm}],{offset,tail:3}),r=load(b),s=r.samples[0],original=Buffer.from(b),bytes=pcm.length*2;
    assert(s.pcm instanceof Int16Array);assert.deepEqual(Array.from(s.pcm),pcm);assert.equal(s.length,pcm.length);assert.equal(s.frames,pcm.length);
    assert.equal(s.bits,16);assert.equal(s.channels,1);assert.equal(s.compressed,false);assert.equal(s.bytesRead,bytes);assert.equal(s.pcm.byteLength,bytes);assert.equal(s.endOffset,s.dataOffset+bytes);assert.deepEqual(plain(s.blocks),[]);
    assert.equal(r.totalFrames,pcm.length);assert.equal(r.work,276+bytes);assert.deepEqual(b,original);assert.notEqual(s.pcm.buffer,b.buffer);
    if(pcm.length){b[s.dataOffset]^=255;assert.equal(s.pcm[0],pcm[0]);s.pcm[0]^=123;assert.equal(b[s.dataOffset],original[s.dataOffset]^255);}
    const guard=Buffer.concat([Buffer.alloc(13,0x55),original,Buffer.alloc(7,0x66)]);assert.deepEqual(Array.from(load(guard.subarray(13,13+original.length)).samples[0].pcm),pcm);assert(guard.subarray(0,13).every(x=>x===0x55));assert(guard.subarray(-7).every(x=>x===0x66));
    assert.equal(load(original,{maxDecodedBytes:bytes,maxSampleBytes:bytes,maxWork:r.work}).work,r.work);
    if(bytes){for(const opts of [{maxDecodedBytes:bytes-1},{maxSampleBytes:bytes-1},{maxFrames:pcm.length-1},{maxTotalFrames:pcm.length-1},{maxWork:r.work-1}])bad(()=>load(original,opts),'LIMIT');
      const exact=literal([{pcm}]);bad(()=>load(exact.subarray(0,exact.length-1)),'TRUNCATED');}
  }
  const edit=fn=>{const b=literal();fn(b,276,196);return load(b);};
  for(const flags of [13,15])bad(()=>edit((b,p,h)=>(b[h+18]=flags,b[h+46]=0)),'UNSUPPORTED');
  for(const cvt of [6,4,8,16,255])bad(()=>edit((b,p,h)=>b[h+46]=cvt),'UNSUPPORTED');
  for(const ptr of [0,192,196,275])bad(()=>edit((b,p,h)=>b.writeUInt32LE(ptr,h+72)),'INVALID');
  for(const ptr of [303,0xffffffff])bad(()=>edit((b,p,h)=>b.writeUInt32LE(ptr,h+72)),'TRUNCATED');
  bad(()=>edit((b,p,h)=>b.writeUInt32LE(0xffffffff,h+48)),'LIMIT');
  for(const flags of [2,0]){const b=literal([{pcm:[],flags,conversion:255}]);b.writeUInt32LE(0xffffffff,268);assert.equal(load(b).samples[0].pcm.length,0);}
  const shared=new Uint8Array(new SharedArrayBuffer(literal().length));shared.set(literal());bad(()=>load(shared),'UNSUPPORTED');
  const mix=literal([{pcm:words},{bits:8,pcm:[-128,0,127]},{pcm:[123,-456]}]),r=load(mix),bytes=words.length*2+3+4;
  assert.deepEqual(plain(r.samples.map(s=>Array.from(s.pcm))),[words,[-128,0,127],[123,-456]]);assert(r.samples[1].pcm instanceof Int8Array);
  bad(()=>load(mix,{maxDecodedBytes:bytes-1}),'LIMIT');bad(()=>load(mix,{maxTotalFrames:words.length+4}),'LIMIT');assert.equal(load(mix,{maxDecodedBytes:bytes}).totalFrames,words.length+5);
  // Interior alias can start on an odd byte; independent signed-LE words.
  const alias=literal([{pcm:[0x1234,0x5678,-1]},{pcm:[0,0]}]);alias.writeUInt32LE(361,352);
  const a=load(alias);assert.deepEqual(Array.from(a.samples[1].pcm),[0x7812,-170]);a.samples[0].pcm.fill(0);assert.equal(a.samples[1].pcm[0],0x7812);
  // Structural exclusion uses byte extent, including a partial final word.
  for(const overlap of [false,true]){const b=literal([{pcm:[1,2]}],{tail:80});b.writeUInt16LE(1,46);b.writeUInt16LE(80,54);b.writeUInt32LE(280-(overlap?1:0),56);if(overlap)bad(()=>load(b),'INVALID');else assert.equal(load(b).samples[0].bytesRead,4);}
  // Check every sample's bounds and aggregate limits before ANY PCM allocation.
  let alloc=0;class Count16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])alloc++;}}
  class Count8 extends Int8Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])alloc++;}}
  const c={Uint8Array,Int8Array:Count8,Int16Array:Count16,DataView,SharedArrayBuffer};vm.runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),c);
  const invalid=literal([{pcm:[1,2]},{pcm:[3,4]}]);invalid.writeUInt32LE(invalid.length-1,352);
  for(const [b,o,code]of [[invalid,{},'TRUNCATED'],[mix,{maxDecodedBytes:bytes-1},'LIMIT'],[mix,{maxWork:1},'LIMIT']]){bad(()=>c.ITSampleDecoder.loadITSampleTable(b,o),code);assert.equal(alloc,0);}
}
function mixerSuite(api=mixer) {
  const table=(pcm=words,bits=16)=>decoder.loadITSampleTable(literal([{pcm,bits}])).samples[0];
  const voice={id:1,sample:1,note:60,pitchCents:0,volume:1,pan:0};
  const make=(s=table(),o={})=>api.createMixer({samples:[s]},{sampleRate:8000,...o});
  let s=table(),m=make(s);m.startVoice(voice);s.pcm.fill(0);assert.deepEqual(Array.from(m.render(words.length).pcm),words.flatMap(n=>[n/32768,0]));assert.equal(m.getState().voices[0].cursor,words.length);
  for(const change of [s=>s.bits=8,s=>s.channels=2,s=>s.flags&=~2,s=>s.flags|=4,s=>s.flags|=8,s=>s.pcm=new Int8Array(words.length),s=>s.pcm=new Uint16Array(words.length),s=>s.conversion=0,s=>s.compressed=true]){const s=table();change(s);bad(()=>make(s));}
  s=table();s.pcm=new Int16Array(new SharedArrayBuffer(words.length*2));bad(()=>make(s),'UNSUPPORTED');
  bad(()=>make(table(),{maxSampleBytes:words.length*2-1}),'LIMIT');bad(()=>make(table(),{maxTotalSampleBytes:words.length*2-1}),'LIMIT');
  for(const bits of [8,16]) {
    const empty=decoder.loadITSampleTable(literal([{pcm:[],bits,flags:bits===16?2:0,conversion:255}])).samples[0];
    const m=make(empty);assert.deepEqual(Array.from(m.render(1).pcm),[0,0]);
    assert.equal(m.getSamples()[0].length,0);
  }
  const a=table([123]),b={...table([-128,127],8),index:2};bad(()=>api.createMixer({samples:[a,b]},{maxTotalSampleBytes:3}),'LIMIT');
  // Independent ramp and last-gain release-tail literals, including low bits.
  m=make(table([-32768,32767,1,-1]),{ramp:true});m.startVoice(voice);
  assert.deepEqual(Array.from(m.render(4).pcm),[-1/8,0,32767/32768*2/8,0,1/32768*3/8,0,-1/32768*4/8,0]);
  const last=-1/32768*4/8;assert.deepEqual(Array.from(m.render(8).pcm),Array.from({length:8},(_,i)=>[last*(1-(i+1)/8)||0,0]).flat());
  // Same normalized waveform, exact state/events/Float32 for loops, release,
  // fractional and large steps, surround, gain ramp changes and stop tails.
  for(const ramp of [false,true])for(const loop of [null,[1,5],[1,5,true]])for(const sustain of [null,[2,4,true]])for(const pitchCents of [-1200,0,700,3900]) {
    const p8=old.wave(7),s8=table(p8,8),s16=table(p8.map(n=>n*256));
    for(const s of [s8,s16])for(const [kind,l,bit,ping]of [['loop',loop,16,64],['sustainLoop',sustain,32,128]])if(l){s.flags|=bit|(l[2]?ping:0);s[kind]={enabled:true,pingPong:!!l[2],start:l[0],end:l[1]};}
    const x=make(s8,{ramp}),y=make(s16,{ramp});x.startVoice({...voice,pitchCents});y.startVoice({...voice,pitchCents});
    for(const n of [0,1,3,7]){sameRender(y.render(n),x.render(n));assert.deepEqual(plain(y.getState()),plain(x.getState()));}
    if(!x.getState().voices[0].ended){for(const p of [{volume:.3,pan:173,surround:true},{released:true,note:72},{volume:.7,pan:64,surround:false}]){x.updateVoice(1,p);y.updateVoice(1,p);sameRender(y.render(2),x.render(2));if(x.getState().voices[0].ended)break;}}
    assert.deepEqual(plain(y.stopVoice(1)),plain(x.stopVoice(1)));sameRender(y.render(11),x.render(11));
  }
}
function encodingSuite(api=renderer) {
  const key=(n=60,i=1)=>cell(null,null,n,i,64),songs=[
    {samples:[{pcm:old.wave(5),loop:null},{pcm:old.wave(3),loop:null}],rows:[[key()],[key(72,2)],[cell(3,0)]]},
    ...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key()],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
    {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],rows:[[key()],[key(64)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[key(62)],[cell(2,0)]]},
    {vibrato:[[1,64,64,3]],rows:[[cell(15,1,60,1,64)],[cell(15,2)],[cell(15,0,67,1,64)],[cell(null,null,255)],[key()],[cell(2,0)]]},
    {samples:[{pcm:old.wave(66000),loop:null},{pcm:old.wave(777),loop:[1,700]}],rows:[[cell(19,0xa1)],[cell(15,1,60,1,64)],[cell(19,0xa0)],[cell(15,0,67,1,64)],[cell(3,0)]]}
  ];
  for(const o of songs)for(const ramp of [false,true])for(const formats of [[16,16],[8,16],[16,8]]) {
    const bytes=moduleBytes(o,formats),x=api.createRenderer(bytes,8000,{repeat:1,ramp}),y=api.createRenderer(moduleBytes(o,[8,8]),8000,{repeat:1,ramp});
    for(const n of [0,1,158,1,321,7,93,480,640,1234]){sameRender(x.render(n),y.render(n));assert.deepEqual(plain(x.getState()),plain(y.getState()));}
    const one=api.createRenderer(bytes,8000,{repeat:1,ramp}),parts=api.createRenderer(bytes,8000,{repeat:1,ramp}),all=one.render(1701),pcm=[],events=[],ends=[];
    for(const n of [0,1,159,321,0,7,93,480,640]){const q=parts.render(n);pcm.push(...q.pcm);events.push(...q.events);ends.push(...q.ended);}assert.deepEqual(pcm,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ends),plain(all.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));
    x.reset();const replay=x.render(1701);x.stop();x.reset();assert.deepEqual(plain(x.render(1701).pcm),plain(replay.pcm));
    const player=require('../lib/it-bass-player'),p=player.create(bytes,8000,4);player.pull(p,961);const q={...p,bytes:new Uint8Array(p.bytes)},expected=player.pull(p,700);assert.deepEqual(player.pull(q,700),expected);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
    x.dispose();y.dispose();one.dispose();parts.dispose();
  }
  const o={literal16:true,channelPan:0,samples:[{pcm:words,loop:null},{pcm:[0],loop:null}],rows:[[key()]]},b=moduleBytes(o),r=api.createRenderer(b,8000);
  assert.deepEqual(Array.from(r.render(words.length).pcm),words.flatMap(n=>[n/32768,0]));r.dispose();
  const table=decoder.loadITSampleTable(b),peak=table.samples.reduce((n,s)=>n+s.pcm.byteLength,0)*2;
  bad(()=>api.createRenderer(b,8000,{maxDecodedBytes:peak-1}),'LIMIT');api.createRenderer(b,8000,{maxDecodedBytes:peak}).dispose();
}
function mutants() {
  const mutations=[
    ['it-sample-decoder','admission','s.bits !== 8 && s.bits !== 16','true'],
    ['it-sample-decoder','endian','v.getInt16(s.dataOffset + i * 2, true)','v.getInt16(s.dataOffset + i * 2, false)'],
    ['it-sample-decoder','sign','v.getInt16(s.dataOffset + i * 2, true)','v.getUint16(s.dataOffset + i * 2, true) >>> 1'],
    ['it-sample-decoder','byte cursor','v.getInt16(s.dataOffset + i * 2, true)','v.getInt16(s.dataOffset + i, true)'],
    ['it-sample-decoder','extent','if (s.bits === 16) range(s.dataOffset, bytes, v.byteLength);','if (s.bits === 16) range(s.dataOffset, s.length, v.byteLength);'],
    ['it-sample-decoder','byte budget','decodedBytes += bytes;','decodedBytes += s.length;'],
    ['it-sample-decoder','work','charge(work, s.length);\n          // File offsets','/* missing word work */\n          // File offsets'],
    ['it-pcm-mixer','denominator',': s.pcm[index] / (s.bits === 16 ? 32768 : 128)',': s.pcm[index] / (s.bits === 16 ? 32767 : 128)'],
    ['it-pcm-mixer','last gain','v.lastL = unit * v.gainL;','v.lastL = s.pcm[index] / 128 * v.gainL;'],
    ['it-pcm-mixer','tail','tails[k] += v.lastL * a;','tails[k] += v.lastL * a / 256;'],
    ['it-pcm-mixer','private copy','new Int16Array(s.pcm) : new Int8Array(s.pcm)','s.pcm : new Int8Array(s.pcm)'],
    ['it-pcm-mixer','type','!(pcm instanceof PCM)','!(pcm instanceof Int16Array || pcm instanceof Int8Array)'],
    ['it-renderer','peak byte budget','maxDecodedBytes: Math.floor(cap.maxDecodedBytes / 2)','maxTotalFrames: Math.floor(cap.maxDecodedBytes / 2)']
  ];
  for(const [file,name,from,to]of mutations){const a=browser({[file]:[from,to]});assert.throws(()=>file==='it-sample-decoder'?literalSuite(a.decoder):file==='it-pcm-mixer'?mixerSuite(a.mixer):encodingSuite(a.renderer),undefined,name+' must be RED');console.log('RED expected '+name);}
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const o={nna:[1,1],random:[13,13],swing:[50,50],pps:[8,0],rows:[[cell(15,1,60,1,64)],[cell(24,255,64,1,64)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[cell(2,0)]]};
  for(const flags of [4,0x204]){const a=fixture(module),raw=moduleBytes(o),compressed=old.moduleBytes(o,[true,true]);try {
    a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(raw.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7,0xa7),raw,Buffer.alloc(9,0x66)]));a.put(path,Buffer.from('C:\\raw6056.it\0'));
    a.vfs.files.set('c:\\raw6056.it',{data:Buffer.concat([Buffer.alloc(7),raw,Buffer.alloc(9)]),attrs:32});
    const h=a.call('BASS_MusicLoad',[1,data,7,0,raw.length,flags,8000]),fh=a.call('BASS_MusicLoad',[0,path,7,0,raw.length,flags,8000]);assert.equal(h>>>24,0xb3);assert.equal(fh>>>24,0xb3);
    function control(bytes){const p=player.create(bytes,8000,flags);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
    const expected=control(compressed);assert.deepEqual(control(raw),expected);let at=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);
    const state=plain(player.inspect(a.music().records.get(h)));at=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);assert.deepEqual(plain(player.inspect(a.music().records.get(fh))),state);a.call('BASS_MusicFree',[fh]);
    a.put(data,Buffer.alloc(raw.length+16)); // input is privately retained by BASS
    at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms,n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=ms;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);
    const s=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(s.frame,0);assert.equal(s.voice,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(s.bytes,null);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}}
  console.log('PASS checked-PE public BASS signed16 memory/file submitted PCM, private input, restart, snapshot, stop/free (ramp OFF/ON)');
}

function main(){literalSuite();mixerSuite();encodingSuite();const b=browser();literalSuite(b.decoder);mixerSuite(b.mixer);encodingSuite(b.renderer);mutants();console.log('PASS signed16 raw mono literals/all65536 words/private copies/bytes/frame limits/mixer/renderer/lifecycle/UMD');}
if(require.main===module)main();
module.exports={literal,moduleBytes,literalSuite,mixerSuite,encodingSuite,words,browser,publicSuite};

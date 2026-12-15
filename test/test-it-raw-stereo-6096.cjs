'use strict';
// CC0 authored synthetic IT data. Literal planar samples are the oracle;
// mono comparisons additionally exercise existing state, effects and transport.
const assert=require('node:assert/strict'),fs=require('node:fs');
const decoder=require('../lib/it-sample-decoder'),mixer=require('../lib/it-pcm-mixer'),renderer=require('../lib/it-renderer');
const raw8=require('./test-it-uncompressed-sample-6044.cjs'),raw16=require('./test-it-raw16-mono-6056.cjs'),{cell}=require('./test-it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x)),bad=(f,c)=>assert.throws(f,e=>!c||e.code===c),f32=x=>Math.fround(x)||0;
const L8=[-128,127,-1,1,0,64,-32],R8=[17,-63,0,127,-128,1,-1];
const L16=[-32768,32767,-1,1,0,4660,-257],R16=[259,-12345,0,32767,-32768,1,-1];
function literal(specs=[{left:L8,right:R8,bits:8}],o={}) {
  const end=192+84*specs.length,at=o.offset??end;
  const b=Buffer.alloc(at+specs.reduce((n,s)=>n+(s.left.length+s.right.length)*(s.bits/8),0)+(o.tail||0),0xa7);b.fill(0,0,at);
  b.write('IMPM');b.writeUInt16LE(specs.length,36);b.writeUInt16LE(0x214,42);let pos=at;
  specs.forEach((s,i)=>{const h=192+4*specs.length+80*i;b.writeUInt32LE(h,192+4*i);b.write('IMPS',h);
    b[h+17]=b[h+19]=64;b[h+18]=5|(s.bits===16?2:0);b[h+46]=1;b[h+47]=160;
    b.writeUInt32LE(s.left.length,h+48);b.writeUInt32LE(8000,h+60);b.writeUInt32LE(pos,h+72);
    for(const plane of [s.left,s.right])for(const n of plane){if(s.bits===8)b.writeInt8(n,pos++);else{b.writeInt16LE(n,pos);pos+=2;}}
  });return b;
}
function moduleBytes(o={},bits=8,plane=null) {
  const specs=o.samples||[{left:raw8.wave(1024),right:raw8.wave(1024).map((n,i)=>i%3?~n:17),loop:[100,900,true],sustain:[200,700,true]},
    {left:raw8.wave(777),right:raw8.wave(777).map(n=>n>>1),loop:[1,700]}];
  const pcm=s=>s.left.map(n=>bits===16&&!o.literal16?n*256:n);
  const mono=raw8.moduleBytes({...o,samples:specs.map(s=>({...s,pcm:s.left}))}),d=decoder.loadITSampleTable(mono);
  const start=Math.min(...d.samples.map(s=>s.dataOffset)),prefix=Buffer.from(mono.subarray(0,start)),chunks=[];let at=start;
  d.samples.forEach((s,i)=>{const spec=specs[i],planes=plane===null?[pcm(spec),pcm({left:spec.right})]:[pcm({left:plane===0?spec.left:spec.right})];
    prefix[s.headerOffset+18]=(s.flags&~6)|(bits===16?2:0)|(plane===null?4:0);prefix.writeUInt32LE(at,s.headerOffset+72);
    for(const p of planes){const b=Buffer.alloc(p.length*bits/8);p.forEach((n,j)=>bits===16?b.writeInt16LE(n,j*2):b.writeInt8(n,j));chunks.push(b);at+=b.length;}
  });return Buffer.concat([prefix,...chunks]);
}
function literalSuite(d=decoder) {
  for(const bits of [8,16]) {
    const left=bits===8?L8:L16,right=bits===8?R8:R16;
    for(const n of [0,1,7,bits===8?256:65536])for(const offset of [276,4095]) {
      const a=n===7?left:Array.from({length:n},(_,i)=>bits===8?i-128:i-32768),z=n===7?right:Array.from({length:n},(_,i)=>bits===8?127-i:32767-i);
      const b=literal([{bits,left:a,right:z}],{offset}),original=Buffer.from(b),r=d.loadITSampleTable(b),s=r.samples[0],bytes=n*bits/8*2;
      assert.equal(s.pcm,undefined);assert.equal(s.channels,2);assert.equal(s.frames,n);assert.equal(s.length,n);assert.equal(s.bytesRead,bytes);assert.equal(s.endOffset,offset+bytes);assert.equal(r.totalFrames,n);assert.equal(r.work,276+bytes);assert.deepEqual(plain(s.blocks),[]);
      assert.deepEqual(Array.from(s.pcmChannels[0]),a);assert.deepEqual(Array.from(s.pcmChannels[1]),z);assert(s.pcmChannels.every(p=>p instanceof (bits===16?Int16Array:Int8Array)));assert.notEqual(s.pcmChannels[0].buffer,s.pcmChannels[1].buffer);assert.notEqual(s.pcmChannels[0].buffer,b.buffer);
      if(n){b.fill(0,offset);assert.deepEqual(Array.from(s.pcmChannels[0]),a);s.pcmChannels[0].fill(0);assert.deepEqual(Array.from(s.pcmChannels[1]),z);bad(()=>d.loadITSampleTable(original.subarray(0,original.length-1)),'TRUNCATED');}
      const guard=Buffer.concat([Buffer.alloc(13,0x55),original,Buffer.alloc(3,0x66)]);assert.deepEqual(plain(d.loadITSampleTable(guard.subarray(13,13+original.length))),plain(d.loadITSampleTable(original)));
      assert.equal(d.loadITSampleTable(original,{maxDecodedBytes:bytes,maxSampleBytes:bytes,maxWork:r.work}).work,r.work);
      if(n)for(const opts of [{maxDecodedBytes:bytes-1},{maxSampleBytes:bytes-1},{maxFrames:n-1},{maxTotalFrames:n-1},{maxWork:r.work-1}])bad(()=>d.loadITSampleTable(original,opts),'LIMIT');
    }
    const edit=fn=>{const b=literal([{bits,left,right}]);fn(b,196);return d.loadITSampleTable(b);};
    for(const flags of [13,15])bad(()=>edit((b,h)=>(b[h+18]=flags,b[h+46]=0)),'UNSUPPORTED');
    for(const cvt of [6,2,3,4,8,9,16,255].filter(c=>bits===8||c!==2&&c!==3))bad(()=>edit((b,h)=>b[h+46]=cvt),'UNSUPPORTED');
    for(const len of [0xffffffff,0x80000000])bad(()=>edit((b,h)=>b.writeUInt32LE(len,h+48)),'LIMIT');
    bad(()=>edit((b,h)=>b.writeUInt32LE(0xffffffff,h+72)),'TRUNCATED');
    bad(()=>edit((b,h)=>b.writeUInt32LE(275,h+72)),'INVALID');
    const b=literal([{bits,left,right}],{tail:80}),end=276+left.length*bits/8*2;b.writeUInt16LE(1,46);b.writeUInt16LE(80,54);b.writeUInt32LE(end,56);assert.equal(d.loadITSampleTable(b).samples[0].bytesRead,end-276);b.writeUInt32LE(end-1,56);bad(()=>d.loadITSampleTable(b),'INVALID');
    const shared=new Uint8Array(new SharedArrayBuffer(b.length));shared.set(b);bad(()=>d.loadITSampleTable(shared),'UNSUPPORTED');
  }
  const mixed=literal([{bits:8,left:L8,right:R8},{bits:16,left:L16,right:R16}]),r=d.loadITSampleTable(mixed),bytes=42;
  assert.equal(r.totalFrames,14);bad(()=>d.loadITSampleTable(mixed,{maxDecodedBytes:bytes-1}),'LIMIT');assert.equal(d.loadITSampleTable(mixed,{maxDecodedBytes:bytes}).totalFrames,14);
  // Aliased file pointers remain legal; each output and each plane is private.
  const alias=literal([{bits:8,left:L8,right:R8},{bits:8,left:L8,right:R8}]);alias.writeUInt32LE(360,352);const a=d.loadITSampleTable(alias);assert.deepEqual(Array.from(a.samples[1].pcmChannels[1]),R8);a.samples[0].pcmChannels[1].fill(0);assert.deepEqual(Array.from(a.samples[1].pcmChannels[1]),R8);
  // A truncated later right plane must fail before any nonempty PCM allocation.
  let allocations=0;class C8 extends Int8Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}class C16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}
  const vm=require('vm'),c={Uint8Array,Int8Array:C8,Int16Array:C16,DataView,SharedArrayBuffer};vm.runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),c);
  bad(()=>c.ITSampleDecoder.loadITSampleTable(mixed.subarray(0,mixed.length-1)),'TRUNCATED');assert.equal(allocations,0);
}
function mixerSuite(api=mixer) {
  const voice={id:1,sample:1,note:60,pitchCents:0,volume:1,pan:128};
  for(const bits of [8,16])for(const ramp of [false,true])for(const pan of [0,64,128,256])for(const surround of [false,true]) {
    const left=bits===8?L8:L16,right=bits===8?R8:R16,div=bits===8?128:32768;
    const s=decoder.loadITSampleTable(literal([{bits,left,right}])).samples[0],m=api.createMixer({samples:[s]},{sampleRate:8000,ramp});m.startVoice({...voice,pan,surround});
    s.pcmChannels.forEach(p=>p.fill(0));const l=surround?.5:(256-pan)/256,r=surround?-.5:pan/256;
    const expected=left.flatMap((n,i)=>[f32(n/div*l*(ramp?(i+1)/8:1)),f32(right[i]/div*r*(ramp?(i+1)/8:1))]);assert.deepEqual(Array.from(m.render(7).pcm),expected);
    const lastL=left[6]/div*l*(ramp?7/8:1),lastR=right[6]/div*r*(ramp?7/8:1);
    assert.deepEqual(Array.from(m.render(8).pcm),Array.from({length:8},(_,i)=>ramp?[f32(lastL*(1-(i+1)/8)),f32(lastR*(1-(i+1)/8))]:[0,0]).flat());
  }
  for(const bits of [8,16]) {
    const make=()=>decoder.loadITSampleTable(literal([{bits,left:bits===8?L8:L16,right:bits===8?R8:R16}])).samples[0];
    for(const change of [s=>s.pcmChannels[1]=s.pcmChannels[0],s=>s.pcmChannels.pop(),s=>s.pcmChannels.push(s.pcmChannels[0]),s=>s.pcmChannels[1]=new Int8Array(1),s=>s.pcm=s.pcmChannels[0],s=>s.flags^=4,s=>s.channels=1,s=>s.flags|=8,s=>s.conversion=5,s=>s.pcmChannels[1]=bits===8?new Int8Array(new SharedArrayBuffer(7)):new Int16Array(new SharedArrayBuffer(14))]){const s=make();change(s);bad(()=>api.createMixer({samples:[s]}));}
    for(const opt of ['maxSampleBytes','maxTotalSampleBytes'])bad(()=>api.createMixer({samples:[make()]},{[opt]:7*bits/8*2-1}),'LIMIT');
    // Antiphase must not cancel; a single plane never leaks to the other side.
    for(const [left,right]of [[[64],[0]],[[0],[-64]],[[64],[-64]]]){const s=decoder.loadITSampleTable(literal([{bits,left,right}])).samples[0],m=api.createMixer({samples:[s]},{sampleRate:8000,gain:2,clip:'hard'});m.startVoice({...voice,volume:.5});assert.deepEqual(Array.from(m.render(1).pcm),[f32(left[0]/(bits===8?128:32768)/2),f32(right[0]/(bits===8?128:32768)/2)]);}
  }
  // Independent channel projections through all frame-domain addressing modes.
  for(const bits of [8,16])for(const ramp of [false,true])for(const loop of [null,[1,6],[1,6,true]])for(const sustain of [null,[2,5,true]])for(const pitchCents of [-1200,0,700,3900]) {
    const s=decoder.loadITSampleTable(literal([{bits,left:L8,right:R8}])).samples[0];
    for(const [kind,l,bit,ping]of [['loop',loop,16,64],['sustainLoop',sustain,32,128]])if(l){s.flags|=bit|(l[2]?ping:0);s[kind]={enabled:true,pingPong:!!l[2],start:l[0],end:l[1]};}
    const m=api.createMixer({samples:[s]},{sampleRate:8000,ramp}),mono=s.pcmChannels.map(p=>api.createMixer({samples:[{...s,channels:1,flags:s.flags&~4,pcm:p,pcmChannels:undefined}]},{sampleRate:8000,ramp}));
    for(const x of [m,...mono])x.startVoice({...voice,pitchCents,pan:173,cursor:.49});
    const check=n=>{const a=m.render(n),l=mono[0].render(n),r=mono[1].render(n);assert.deepEqual(Array.from(a.pcm),Array.from({length:n},(_,i)=>[l.pcm[i*2],r.pcm[i*2+1]]).flat());assert.deepEqual(plain(a.ended),plain(l.ended));assert.deepEqual(plain(a.ended),plain(r.ended));const v=m.getState().voices[0];for(const x of mono)assert.equal(v?.cursor,x.getState().voices[0]?.cursor);};
    for(const n of [0,1,3,7])check(n);
    for(const p of [{volume:.3,pan:64,surround:true},{released:true,note:72},{volume:.7,pan:256,surround:false}]){if(m.getState().voices[0].ended)break;for(const x of [m,...mono])x.updateVoice(1,p);check(2);}
    for(const x of [m,...mono])x.stopVoice(1);check(11);
  }
}
function encodingSuite(api=renderer) {
  const key=(n=60)=>cell(null,null,n,1,64),songs=[{},...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key()],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
    {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],rows:[[key()],[key(64)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[key(62)],[cell(2,0)]]},
    {vibrato:[[1,64,64,3]],rows:[[cell(15,1,60,1,64)],[cell(15,0,67,1,64)],[cell(19,0x91)],[cell(null,null,255)],[key()],[cell(2,0)]]}];
  for(const bits of [8,16])for(const o of songs)for(const ramp of [false,true]) {
    const b=moduleBytes(o,bits),m=api.createRenderer(b,8000,{repeat:1,ramp}),mono=[0,1].map(p=>api.createRenderer(moduleBytes(o,bits,p),8000,{repeat:1,ramp}));
    for(const n of [0,1,158,1,321,7,93,480,640,1234]){const a=m.render(n),l=mono[0].render(n),r=mono[1].render(n);assert.deepEqual(Array.from(a.pcm),Array.from({length:n},(_,i)=>[l.pcm[i*2],r.pcm[i*2+1]]).flat());assert.deepEqual(plain(a.events),plain(l.events));assert.deepEqual(plain(a.ended),plain(r.ended));const expected=plain(mono[0].getState()),rs=plain(mono[1].getState());if(ramp&&expected.mixer){expected.mixer.voices.forEach((v,i)=>{if(v)v.lastR=rs.mixer.voices[i].lastR;});expected.mixer.tails=expected.mixer.tails.map((v,i)=>i%2?rs.mixer.tails[i]:v);}assert.deepEqual(plain(m.getState()),expected);assert.deepEqual(plain(m.getState().voice),rs.voice);}
    const one=api.createRenderer(b,8000,{repeat:1,ramp}),parts=api.createRenderer(b,8000,{repeat:1,ramp}),all=one.render(1701),out=[],events=[],ended=[];
    for(const n of [0,1,159,321,0,7,93,480,640]){const r=parts.render(n);out.push(...r.pcm);events.push(...r.events);ended.push(...r.ended);}assert.deepEqual(out,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ended),plain(all.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));
    m.reset();const replay=m.render(1701);m.stop();m.reset();assert.deepEqual(plain(m.render(1701).pcm),plain(replay.pcm));
    const player=require('../lib/it-bass-player'),p=player.create(b,8000,ramp?0x204:4);player.pull(p,961);const q={...p,bytes:new Uint8Array(p.bytes)},expected=player.pull(p,700);assert.deepEqual(player.pull(q,700),expected);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
    for(const x of [m,...mono,one,parts])x.dispose();
  }
  for(const bits of [8,16]){const o={literal16:true,channelPan:32,c5:[8000,8000],samples:[{left:bits===8?L8:L16,right:bits===8?R8:R16,loop:null},{left:[0],right:[0],loop:null}],rows:[[key()],[cell(3,0)]]},b=moduleBytes(o,bits),r=api.createRenderer(b,8000),div=bits===8?256:65536;
    assert.deepEqual(Array.from(r.render(7).pcm),o.samples[0].left.flatMap((n,i)=>[f32(n/div),f32(o.samples[0].right[i]/div)]));r.dispose();
    const bytes=decoder.loadITSampleTable(b).samples.reduce((n,s)=>n+s.bytesRead,0)*2;bad(()=>api.createRenderer(b,8000,{maxDecodedBytes:bytes-1}),'LIMIT');api.createRenderer(b,8000,{maxDecodedBytes:bytes}).dispose();}
}
function mutants(){
  const mutations=[
    ['it-sample-decoder','swapped','channel * planeBytes','(1 - channel) * planeBytes'],
    ['it-sample-decoder','interleaved','v.getInt16(offset + i * 2, true)','v.getInt16(s.dataOffset + (i * 2 + channel) * 2, true)'],
    ['it-sample-decoder','half length','new PCM(s.length), new PCM(s.length)','new PCM(Math.floor(s.length / 2)), new PCM(Math.floor(s.length / 2))'],
    ['it-sample-decoder','8 sign','v.getInt8(offset + i)','v.getUint8(offset + i) >>> 1'],
    ['it-sample-decoder','16 sign','v.getInt16(offset + i * 2, true)','v.getUint16(offset + i * 2, true) >>> 1'],
    ['it-sample-decoder','extent','if (s.channels === 2) range(s.dataOffset, bytes, v.byteLength);','if (s.channels === 2) range(s.dataOffset, bytes / 2, v.byteLength);'],
    ['it-sample-decoder','cap','decodedBytes += bytes;','decodedBytes += bytes / s.channels;'],
    ['it-sample-decoder','plane alias','s.pcmChannels = [new PCM(s.length), new PCM(s.length)];','s.pcmChannels = [new PCM(s.length)]; s.pcmChannels[1] = s.pcmChannels[0];'],
    ['it-pcm-mixer','divisor',': s.pcm[index] / (s.bits === 16 ? 32768 : 128)',': s.pcm[index] / (s.bits === 16 ? 32767 : 127)'],
    ['it-pcm-mixer','crossfeed','s.pcmRight[index] /','s.pcm[index] /'],
    ['it-pcm-mixer','pan twice','unitR * v.volume : amplitude','unitR * v.volume * v.pan / 256 : amplitude'],
    ['it-pcm-mixer','ramp','v.lastR = unitR * v.gainR;','v.lastR = unit * v.gainR;'],
    ['it-pcm-mixer','right private','new Int16Array(s.pcmRight) : new Int8Array(s.pcmRight)','s.pcmRight : s.pcmRight'],
    ['it-pcm-mixer','byte cap','totalBytes += bytes;','totalBytes += bytes / 2;']
  ];
  for(const [file,name,a,b]of mutations){const x=raw16.browser({[file]:[a,b]});assert.throws(()=>file==='it-sample-decoder'?literalSuite(x.decoder):mixerSuite(x.mixer),undefined,name+' must be RED');console.log('RED expected '+name);}
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const bits of [8,16])for(const ramp of [false,true]) {
    const a=fixture(module),o={literal16:true,c5:[8000,8000],channelPan:32,samples:[{left:bits===8?L8:L16,right:bits===8?R8:R16,loop:null},{left:[0],right:[0],loop:null}],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]},b=moduleBytes(o,bits),flags=ramp?0x200:0;
    try{a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(b.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]));a.put(path,Buffer.from('C:\\stereo6096.it\0'));a.vfs.files.set('c:\\stereo6096.it',{data:Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]),attrs:32});
      for(const mem of [1,0]){const h=a.call('BASS_MusicLoad',[mem,mem?data:path,7,0,b.length,flags,8000]);assert.equal(h>>>24,0xb3);let n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));assert.equal(pcm.length,(320+(ramp?8:0))*4);
        const expected=o.samples[0].left.flatMap((x,i)=>[Math.trunc(x*(bits===8?64:.25)*(ramp?(i+1)/8:1))||0,Math.trunc(o.samples[0].right[i]*(bits===8?64:.25)*(ramp?(i+1)/8:1))||0]);assert.deepEqual(Array.from({length:14},(_,i)=>pcm.readInt16LE(i*2)),expected);
        const state=a.music().records.get(h);n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_ChannelStop',[h]);assert.equal(state.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(state.bytes,null);}
      const long=moduleBytes({nna:[1,1],rows:[[cell(null,null,60,1,64)],[cell(null,null,64,1,64)],[cell(2,0)]]},bits),p=a.alloc(long.length);a.put(p,long);const h=a.call('BASS_MusicLoad',[1,p,0,0,long.length,flags|4,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(long.length));let n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const control=player.create(long,8000,flags|4);const expected=Buffer.concat([Buffer.from(player.pull(control,2048)),Buffer.from(player.pull(control,2048))]);player.dispose(control);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected);assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>1);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms;n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=ms;n=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(n).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);
      a.call('BASS_ChannelStop',[h]);a.call('BASS_MusicFree',[h]);a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
    }finally{a.close();}
  }
  console.log('PASS checked PE raw stereo8/16 memory/file literal submitted PCM finiteC00/privateinput/restart/liveNNA snapshot/stopfree ramp OFF/ON');
}
function main(){literalSuite();mixerSuite();encodingSuite();const b=raw16.browser();literalSuite(b.decoder);mixerSuite(b.mixer);encodingSuite(b.renderer);mutants();console.log('PASS raw stereo8/16 planar literals/all256/all65536/privatecopies/caps/nearest/loops/ramps/renderer/lifecycle/UMD');}
if(require.main===module)main();module.exports={literal,moduleBytes,literalSuite,mixerSuite,encodingSuite,mutants,publicSuite,L8,R8,L16,R16};

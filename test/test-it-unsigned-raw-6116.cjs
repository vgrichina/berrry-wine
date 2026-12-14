'use strict';
// CC0 synthetic modules only. Offset-binary literals are independent of the
// signed fixture encoders; no game, listening or historical player oracle.
const assert = require('node:assert/strict'), fs = require('node:fs');
const decoder = require('../lib/it-sample-decoder'), mixer = require('../lib/it-pcm-mixer'), renderer = require('../lib/it-renderer');
const raw8 = require('./test-it-uncompressed-sample-6044.cjs'), raw16 = require('./test-it-raw16-mono-6056.cjs');
const stereo = require('./test-it-raw-stereo-6096.cjs'), {cell} = require('./test-it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const bad = (fn, code) => assert.throws(fn, e => !code || e.code === code);
const bytes = x => Buffer.from(x.pcm.buffer, x.pcm.byteOffset, x.pcm.byteLength);
const planes = s => s.channels === 2 ? s.pcmChannels : [s.pcm];
const values = bits => bits === 8 ? [0,255,128,127,129,64,192] : [0,65535,32768,32767,32769,4660,65279];

function literal(bits = 8, channels = 1, left = values(bits), right = [...values(bits)].reverse(), o = {}) {
  const at = o.offset ?? 277, b = Buffer.alloc(at + left.length * bits / 8 * channels + (o.tail || 0));
  b.write('IMPM'); b.writeUInt16LE(1,36); b.writeUInt16LE(0x214,42); b.writeUInt32LE(196,192); b.write('IMPS',196);
  b[213] = b[215] = 64; b[214] = 1 | (bits === 16 ? 2 : 0) | (channels === 2 ? 4 : 0); b[243] = 160;
  b.writeUInt32LE(left.length,244); b.writeUInt32LE(8000,256); b.writeUInt32LE(at,268);
  let pos = at;
  for (const p of channels === 2 ? [left,right] : [left]) for (const n of p) {
    if (bits === 16) { b.writeUInt16LE(n,pos); pos += 2; } else b[pos++] = n;
  }
  return b;
}
// Explicit raw-only transcode: original Cvt1 signed scalars become Cvt0
// offset binary. Module geometry and all non-sample bytes remain identical.
function unsigned(signed) {
  const b = Buffer.from(signed), table = decoder.loadITSampleTable(signed);
  for (const s of table.samples) {
    assert.equal(s.compressed,false); assert.equal(s.conversion,1); b[s.headerOffset + 46] = 0;
    const midpoint = s.bits === 16 ? 32768 : 128;
    planes(s).forEach((p,c) => p.forEach((v,i) => {
      const offset = s.dataOffset + (c * s.length + i) * s.bits / 8;
      if (s.bits === 16) b.writeUInt16LE(v + midpoint,offset); else b[offset] = v + midpoint;
    }));
  }
  return b;
}
function moduleBytes(o = {}, bits = 8, channels = 1) {
  return unsigned(channels === 2 ? stereo.moduleBytes(o,bits) : bits === 16 ? raw16.moduleBytes(o) : raw8.moduleBytes(o));
}
function signedEquivalent(input) {
  const b = Buffer.from(input), count = b.readUInt16LE(36), start = 192 + b.readUInt16LE(32) + 4 * b.readUInt16LE(34);
  for (let k = 0; k < count; k++) {
    const h = b.readUInt32LE(start + k * 4), bits = b[h+18] & 2 ? 16 : 8, channels = b[h+18] & 4 ? 2 : 1;
    assert.equal(b[h+46],0); b[h+46] = 1;
    for (let i=0, p=b.readUInt32LE(h+72); i<b.readUInt32LE(h+48)*channels; i++,p+=bits/8) {
      if (bits === 16) b.writeInt16LE(b.readUInt16LE(p)-32768,p); else b.writeInt8(b[p]-128,p);
    }
  }
  return b;
}
function literalSuite(d = decoder) {
  for (const bits of [8,16]) for (const channels of [1,2]) for (const offset of [277,4095]) {
    const midpoint = bits === 16 ? 32768 : 128;
    for (const count of [0,1,7,midpoint*2]) {
      const left = count === 7 ? values(bits) : Array.from({length:count},(_,i)=>i), right = left.map(x=>2*midpoint-1-x);
      const b = literal(bits,channels,left,right,{offset}), copy = Buffer.from(b), r = d.loadITSampleTable(b), s = r.samples[0], size = count*bits/8*channels;
      assert.equal(s.conversion,0); assert.equal(s.compressed,false); assert.equal(s.frames,count); assert.equal(s.bytesRead,size);
      assert.equal(s.endOffset,offset+size); assert.equal(r.totalFrames,count); assert.equal(r.work,276+size); assert.deepEqual(plain(s.blocks),[]);
      assert.deepEqual(Buffer.from(s.rawHeader),copy.subarray(196,276)); assert.deepEqual(b,copy);
      const normalized=plain(r);normalized.samples[0].conversion=1;normalized.samples[0].rawHeader[46]=1;
      assert.deepEqual(normalized,plain(d.loadITSampleTable(signedEquivalent(copy))));
      planes(s).forEach((p,c)=>{
        assert(p instanceof (bits===16?Int16Array:Int8Array)); assert.notEqual(p.buffer,b.buffer);
        assert.deepEqual(Array.from(p),(c?right:left).map(x=>x-midpoint));
        assert(!Array.from(p).some(x=>Object.is(x,-0)));
      });
      if(channels===2)assert.notEqual(s.pcmChannels[0].buffer,s.pcmChannels[1].buffer);
      const guard=Buffer.concat([Buffer.alloc(13,85),b,Buffer.alloc(7,102)]);
      assert.deepEqual(plain(d.loadITSampleTable(guard.subarray(13,13+b.length))),plain(r));
      assert.equal(d.loadITSampleTable(b,{maxDecodedBytes:size,maxSampleBytes:size,maxWork:r.work}).work,r.work);
      if(count){
        for(const opts of [{maxDecodedBytes:size-1},{maxSampleBytes:size-1},{maxFrames:count-1},{maxTotalFrames:count-1},{maxWork:r.work-1}])bad(()=>d.loadITSampleTable(b,opts),'LIMIT');
        bad(()=>d.loadITSampleTable(b.subarray(0,b.length-1)),'TRUNCATED');
        b.fill(0,offset); assert.deepEqual(Array.from(planes(s)[0]),left.map(x=>x-midpoint));
        if(channels===2){planes(s)[0].fill(0);assert.deepEqual(Array.from(planes(s)[1]),right.map(x=>x-midpoint));}
      }
    }
    for(const conversion of [2,3,4,6,7,8,9,16,32,64,128,255].filter(c=>(bits===8||c!==2&&c!==3)&&(c!==9||bits!==16||channels!==1))){const b=literal(bits,channels);b[242]=conversion;bad(()=>d.loadITSampleTable(b),'UNSUPPORTED');}
    for(const conversion of [0,2,4,8,16]){const b=literal(bits,channels);b[214]|=8;b[242]=conversion;bad(()=>d.loadITSampleTable(b),'UNSUPPORTED');}
    for(const ptr of [0,192,196,275]){const b=literal(bits,channels);b.writeUInt32LE(ptr,268);bad(()=>d.loadITSampleTable(b),'INVALID');}
    const missing=literal(bits,channels);missing.writeUInt32LE(0xffffffff,268);bad(()=>d.loadITSampleTable(missing),'TRUNCATED');
    const huge=literal(bits,channels);huge.writeUInt32LE(0xffffffff,244);bad(()=>d.loadITSampleTable(huge),'LIMIT');
    const header=literal(bits,channels);header[196]=0;bad(()=>d.loadITSampleTable(header),'INVALID');
    bad(()=>d.loadITSampleTable(header.subarray(0,275)),'TRUNCATED');
    const missingPattern=literal(bits,channels);missingPattern.writeUInt16LE(0,36);missingPattern.writeUInt16LE(1,38);missingPattern.writeUInt32LE(missingPattern.length,192);bad(()=>d.loadITSampleTable(missingPattern),'TRUNCATED');
    const structure=literal(bits,channels,values(bits),[...values(bits)].reverse(),{tail:80}),end=structure.length-80;
    structure.writeUInt16LE(1,46);structure.writeUInt16LE(80,54);structure.writeUInt32LE(end,56);d.loadITSampleTable(structure);
    structure.writeUInt32LE(end-1,56);bad(()=>d.loadITSampleTable(structure),'INVALID');
    const absent=literal(bits,1,[]);absent[214]&=~1;absent[242]=255;absent.writeUInt32LE(0xffffffff,268);assert.equal(d.loadITSampleTable(absent).samples[0].frames,0);
    const shared=new Uint8Array(new SharedArrayBuffer(missing.length));shared.set(missing);bad(()=>d.loadITSampleTable(shared),'UNSUPPORTED');
  }
  // Later right-plane failure and unsupported conversion must precede all PCM.
  let allocations=0;
  class C8 extends Int8Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}
  class C16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}
  const c={Uint8Array,Int8Array:C8,Int16Array:C16,DataView,SharedArrayBuffer};require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),c);
  const b=moduleBytes({},16,2),s=decoder.loadITSampleTable(b).samples[1];
  for(const [x,code] of [[b.subarray(0,b.length-1),'TRUNCATED'],[Buffer.from(b),'UNSUPPORTED']]){
    if(code==='UNSUPPORTED')x[s.headerOffset+46]=4;bad(()=>c.ITSampleDecoder.loadITSampleTable(x),code);assert.equal(allocations,0);
  }
  // Equal and unaligned interior file aliases yield independent signed planes.
  for(const bits of [8,16]){const b=moduleBytes({},bits,2),r=decoder.loadITSampleTable(b),[a,z]=r.samples;b.writeUInt32LE(a.dataOffset+1,z.headerOffset+72);
    const alias=d.loadITSampleTable(b),q=alias.samples[1];planes(q).forEach((p,c)=>p.forEach((v,i)=>{const at=a.dataOffset+1+(c*q.length+i)*bits/8;assert.equal(v,bits===8?b[at]-128:b.readUInt16LE(at)-32768);}));
    const saved=Array.from(planes(q)[0]);planes(alias.samples[0])[0].fill(0);assert.deepEqual(Array.from(planes(q)[0]),saved);
  }
}
function mixerSuite(api = mixer) {
  const voice={id:1,sample:1,note:60,pitchCents:0,volume:1,pan:128};
  for(const bits of [8,16])for(const channels of [1,2])for(const ramp of [false,true])for(const pan of [0,64,128,256])for(const surround of [false,true]){
    const b=literal(bits,channels),s=decoder.loadITSampleTable(b).samples[0],m=api.createMixer({samples:[s]},{sampleRate:8000,ramp}),signed=mixer.createMixer(decoder.loadITSampleTable(signedEquivalent(b)),{sampleRate:8000,ramp});
    m.startVoice({...voice,pan,surround});signed.startVoice({...voice,pan,surround});planes(s).forEach(p=>p.fill(0));
    const div=bits===16?32768:128,l=surround?.5:(256-pan)/256,r=surround?-.5:pan/256;
    const expected=values(bits).flatMap((x,i)=>[Math.fround((x-div)/div*l*(ramp?(i+1)/8:1))||0,Math.fround(((channels===2?values(bits).at(-1-i):x)-div)/div*r*(ramp?(i+1)/8:1))||0]);
    const a=m.render(7);assert.deepEqual(Array.from(a.pcm),expected);assert.deepEqual(bytes(a),bytes(signed.render(7)));
    assert.deepEqual(bytes(m.render(9)),bytes(signed.render(9)));assert.deepEqual(plain(m.getState()),plain(signed.getState()));
  }
  for(const bits of [8,16])for(const channels of [1,2]){
    const make=()=>decoder.loadITSampleTable(literal(bits,channels)).samples[0];
    for(const mutate of [s=>delete s.rawHeader,s=>s.rawHeader=new Uint8Array(80),s=>s.rawHeader[46]=1,s=>s.rawHeader[18]^=2,s=>s.rawHeader[48]^=1,s=>s.rawHeader[72]^=1,s=>s.frames++,s=>s.bytesRead--,s=>s.endOffset--,s=>s.blocks=[{}],s=>s.compressed=true,s=>s.flags|=8,s=>{if(channels===2)s.pcmChannels[1]=s.pcmChannels[0];else s.pcm=new Uint8Array(s.length);},s=>{const p=planes(s)[0];if(channels===2)s.pcmChannels[0]=new (bits===16?Int16Array:Int8Array)(new SharedArrayBuffer(p.byteLength));else s.pcm=new (bits===16?Int16Array:Int8Array)(new SharedArrayBuffer(p.byteLength));}]){
      const s=make();mutate(s);bad(()=>api.createMixer({samples:[s]}));
    }
    for(const key of ['maxSampleBytes','maxTotalSampleBytes'])bad(()=>api.createMixer({samples:[make()]},{[key]:7*bits/8*channels-1}),'LIMIT');
  }
  for(const bits of [8,16])for(const [left,right] of [[[64],[-64]],[[64],[0]],[[0],[-64]]]){
    const div=bits===8?128:32768,b=literal(bits,2,left.map(x=>x+div),right.map(x=>x+div));
    const m=api.createMixer(decoder.loadITSampleTable(b),{sampleRate:8000,gain:16,clip:'hard'});m.startVoice({...voice});
    assert.deepEqual(Array.from(m.render(1).pcm),[Math.fround(Math.max(-1,Math.min(1,left[0]/div*8)))||0,Math.fround(Math.max(-1,Math.min(1,right[0]/div*8)))||0]);
  }
}
function songs(){const key=n=>cell(null,null,n,1,64);return [
  {},...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key(60)],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
  {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],vibrato:[[1,64,64,3]],rows:[[key(60)],[key(64)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(9,0x12)],[cell(9,0)],[cell(18,0x34)],[cell(18,0)],[cell(null,null,255)],[cell(2,0)]]},
  ...[null,[1,31],[1,31,true]].flatMap(loop=>[null,[2,23],[2,23,true]].map(sustain=>({samples:[{pcm:raw8.wave(37),left:raw8.wave(37),right:raw8.wave(37).map(n=>~n),loop,sustain},{pcm:[0],left:[0],right:[0],loop:null}],c5:[11025,6000],rows:[[key(60)],[cell(null,null,255)],[key(72)],[cell(3,0)]]})))];}
function encodingSuite(api = renderer){
  let comparisons=0;
  for(const bits of [8,16])for(const channels of [1,2])for(const ramp of [false,true])for(const o of songs()){
    const u=moduleBytes(o,bits,channels),s=signedEquivalent(u),opts={repeat:1,ramp},x=api.createRenderer(u,8000,opts),y=renderer.createRenderer(s,8000,opts);
    for(const n of [0,1,158,1,321,7,93,480,640,1234]){const p=x.render(n),q=y.render(n);assert.deepEqual(bytes(p),bytes(q));assert.deepEqual(plain(p),plain(q));assert.deepEqual(plain(x.getState()),plain(y.getState()));comparisons++;}
    x.reset();const replay=x.render(1701);x.stop();x.reset();assert.deepEqual(bytes(x.render(1701)),bytes(replay));
    const one=api.createRenderer(u,8000,opts),parts=api.createRenderer(u,8000,opts),expected=one.render(1701),out=[],events=[],ended=[];
    for(const n of [0,1,159,321,0,7,93,480,640]){const p=parts.render(n);out.push(bytes(p));events.push(...p.events);ended.push(...p.ended);}
    assert.deepEqual(Buffer.concat(out),bytes(expected));assert.deepEqual(plain(events),plain(expected.events));assert.deepEqual(plain(ended),plain(expected.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));
    for(const r of [x,y,one,parts])r.dispose();
  }
  const player=require('../lib/it-bass-player');
  for(const bits of [8,16])for(const channels of [1,2])for(const ramp of [false,true]){
    const u=moduleBytes({nna:[1,1],rows:[[cell(9,0x12,60,1,64)],[cell(18,0x34,64,1,64)],[cell(2,0)]]},bits,channels),s=signedEquivalent(u),flags=4|(ramp?0x200:0),p=player.create(u,8000,flags),control=player.create(s,8000,flags);
    for(let i=0;i<2;i++){player.pull(p,2048);player.pull(control,2048);}assert(player.inspect(p).voice.voices.filter(v=>v&&!v.ended).length>1);
    const restored=player.create(u,8000,flags);restored.frame=p.frame;
    const next=Buffer.from(player.pull(p,997));assert.deepEqual(Buffer.from(player.pull(restored,997)),next);assert.deepEqual(Buffer.from(player.pull(control,997)),next);
    assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(control)));assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(restored)));
    [p,control,restored].forEach(player.dispose);
  }
  return comparisons;
}
function mutants(){
  const changes=[
    ['it-sample-decoder','admission','s.conversion !== 0 && s.conversion !== 1','s.conversion !== 1'],
    ['it-sample-decoder','8 midpoint','v.getUint8(s.dataOffset + i) - 128','v.getUint8(s.dataOffset + i) - 127'],
    ['it-sample-decoder','16 midpoint','v.getUint16(s.dataOffset + i * 2, true) - 32768','v.getUint16(s.dataOffset + i * 2, true) - 32767'],
    ['it-sample-decoder','XOR sign','v.getUint8(offset + i) - 128','(v.getUint8(offset + i) ^ 127)'],
    ['it-sample-decoder','endian','v.getUint16(offset + i * 2, true)','v.getUint16(offset + i * 2, false)'],
    ['it-sample-decoder','plane order','channel * planeBytes','(1-channel) * planeBytes'],
    ['it-sample-decoder','double bias','v.getUint8(s.dataOffset + i) - 128','v.getUint8(s.dataOffset + i) - 256'],
    ['it-sample-decoder','byte cap','decodedBytes += bytes;','decodedBytes += bytes / 2;'],
    ['it-sample-decoder','work','charge(work, bytes);\n        // IT raw stereo','charge(work, bytes / 2);\n        // IT raw stereo'],
    ['it-sample-decoder','plane alias','[new PCM(s.length), new PCM(s.length)]','[new PCM(s.length), new PCM(s.length)]; s.pcmChannels[1]=s.pcmChannels[0]'],
    ['it-pcm-mixer','metadata','if (present && s.conversion === 0)','if (false)'],
    ['it-pcm-mixer','mixer cap','totalBytes += bytes;','totalBytes += bytes / 2;']
  ];
  for(const [file,name,a,b] of changes){const x=raw16.browser({[file]:[a,b]});assert.throws(()=>file==='it-sample-decoder'?literalSuite(x.decoder):mixerSuite(x.mixer),undefined,name+' must be RED');console.log('RED expected '+name);}
}
async function publicSuite(module){
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const bits of [8,16])for(const channels of [1,2])for(const ramp of [false,true]){
    const a=fixture(module),v=values(bits).map(x=>x-(bits===8?128:32768)),o={literal16:true,c5:[8000,8000],channelPan:32,samples:[{pcm:v,left:v,right:[...v].reverse(),loop:null},{pcm:[0],left:[0],right:[0],loop:null}],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]},b=moduleBytes(o,bits,channels),flags=ramp?0x200:0;
    try{
      a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(b.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]));a.put(path,Buffer.from('C:\\unsigned6116.it\0'));a.vfs.files.set('c:\\unsigned6116.it',{data:Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]),attrs:32});
      for(const mem of [1,0]){
        const h=a.call('BASS_MusicLoad',[mem,mem?data:path,7,0,b.length,flags,8000]);assert.equal(h>>>24,0xb3);let n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));assert.equal(pcm.length,(320+(ramp?8:0))*4);
        const expected=v.flatMap((x,i)=>[Math.trunc(x*(bits===8?64:.25)*(ramp?(i+1)/8:1))||0,Math.trunc((channels===2?v.at(-1-i):x)*(bits===8?64:.25)*(ramp?(i+1)/8:1))||0]);
        assert.deepEqual(Array.from({length:14},(_,i)=>pcm.readInt16LE(i*2)),expected);const state=a.music().records.get(h);n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
        a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_ChannelStop',[h]);assert.equal(state.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(state.bytes,null);
      }
      const long=moduleBytes({nna:[1,1],rows:[[cell(9,0x12,60,1,64)],[cell(18,0x34,64,1,64)],[cell(2,0)]]},bits,channels),p=a.alloc(long.length);a.put(p,long);const h=a.call('BASS_MusicLoad',[1,p,0,0,long.length,flags|4,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(long.length));let n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);
      const control=player.create(signedEquivalent(long),8000,flags|4),expected=Buffer.concat([Buffer.from(player.pull(control,2048)),Buffer.from(player.pull(control,2048))]);player.dispose(control);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected);assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>1);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms;n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
      await registry.restore(snap);a.ms=ms;n=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(n).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);
      a.call('BASS_ChannelStop',[h]);a.call('BASS_MusicFree',[h]);a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
    }finally{a.close();}
  }
  console.log('PASS checked PE unsigned raw8/16 mono/stereo memory/file literalPCM C00/privateinput/restart/liveNNA snapshot/stopfree ramps');
}
function main(){literalSuite();mixerSuite();const n=encodingSuite();const b=raw16.browser();literalSuite(b.decoder);mixerSuite(b.mixer);encodingSuite(b.renderer);mutants();console.log('PASS unsigned RAW Cvt0 all256/all65536 '+n+' fullstate/events/RNG/bytePCM signed equivalences + frontier, UMD/literals/caps/metadata');}
if(require.main===module)main();
module.exports={literal,unsigned,signedEquivalent,moduleBytes,literalSuite,mixerSuite,encodingSuite,publicSuite,mutants,values,songs};

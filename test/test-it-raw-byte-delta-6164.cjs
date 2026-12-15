'use strict';
// CC0 synthetic inputs. Cvt9 mono only: pinned OpenMPT PTM8Dto16 routing.
const assert=require('node:assert/strict'),fs=require('node:fs');
const decoder=require('../lib/it-sample-decoder'),mixer=require('../lib/it-pcm-mixer'),renderer=require('../lib/it-renderer');
const raw8=require('./test-it-uncompressed-sample-6044.cjs'),raw16=require('./test-it-raw16-mono-6056.cjs'),{cell}=require('./test-it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x)),bytes=x=>Buffer.from(x.pcm.buffer,x.pcm.byteOffset,x.pcm.byteLength),bad=(fn,code)=>assert.throws(fn,e=>!code||e.code===code);
const words=[-32768,32767,-1,1,0,4660,-257];
function headers(b,fn){const n=b.readUInt16LE(36),at=192+b.readUInt16LE(32)+4*b.readUInt16LE(34);for(let i=0;i<n;i++)fn(b.readUInt32LE(at+4*i));return b;}
// Inverse encoding from known signed LE bytes, independent of production decoder.
function encode(input){const b=Buffer.from(input);return headers(b,h=>{assert.equal(b[h+46],1);assert.equal(b[h+18]&14,2);b[h+46]=9;let prior=0;for(let i=b.readUInt32LE(h+72),end=i+2*b.readUInt32LE(h+48);i<end;i++){const value=b[i];b[i]=(value-prior+256)%256;prior=value;}});}
function moduleBytes(o={},bits=16,channels=1){assert.equal(bits,16);assert.equal(channels,1);return encode(raw16.moduleBytes(o));}
function literal(input=[1,2,255,1,128,255,17,89],offset=277){assert.equal(input.length%2,0);const b=Buffer.alloc(offset+input.length);b.write('IMPM');b.writeUInt16LE(1,36);b.writeUInt16LE(0x214,42);b.writeUInt32LE(196,192);b.write('IMPS',196);b[213]=b[215]=64;b[214]=3;b[242]=9;b[243]=160;b.writeUInt32LE(input.length/2,244);b.writeUInt32LE(8000,256);b.writeUInt32LE(offset,268);Buffer.from(input).copy(b,offset);return b;}
// Literal reference: unsigned prefix sums modulo256, group consecutive bytes.
function expected(input){let sum=0;const p=Array.from(input,x=>{sum=(sum+x)%256;return sum;});return Array.from({length:p.length/2},(_,i)=>{const u=p[2*i]+256*p[2*i+1];return u<32768?u:u-65536;});}
function signedEquivalent(input){const b=Buffer.from(input);return headers(b,h=>{assert.equal(b[h+46],9);const at=b.readUInt32LE(h+72),n=b.readUInt32LE(h+48);const values=expected(b.subarray(at,at+2*n));b[h+46]=1;values.forEach((v,i)=>b.writeInt16LE(v,at+2*i));});}
function literalSuite(d=decoder){
 // Literal nonzero byte stream: carry crosses low/high, and high/next-low.
 assert.deepEqual(expected([1,2,255,1,128,255,17,89]),[769,770,-32125,-4973]);
 for(const input of [[],[255,1],[1,2,255,1,128,255,17,89],Array(130).fill(255),Array(2*(0x4000+19)).fill(1),Array.from({length:131072},(_,i)=>(i*31+(i>>8))%256)])for(const offset of [277,4095]){
  const b=literal(input,offset),r=d.loadITSampleTable(b),s=r.samples[0],want=expected(input);assert.deepEqual(Array.from(s.pcm),want);assert(s.pcm instanceof Int16Array);assert.notEqual(s.pcm.buffer,b.buffer);assert.equal(s.conversion,9);assert.equal(s.frames,input.length/2);assert.equal(s.bytesRead,input.length);assert.equal(s.endOffset,b.length);assert.equal(r.work,276+input.length);assert.deepEqual(plain(s.blocks),[]);assert.deepEqual(Buffer.from(s.rawHeader),b.subarray(196,276));
  const normalized=plain(r);normalized.samples[0].conversion=1;normalized.samples[0].rawHeader[46]=1;assert.deepEqual(normalized,plain(d.loadITSampleTable(signedEquivalent(b))));
  const sliced=Buffer.concat([Buffer.alloc(13),b]);assert.deepEqual(plain(d.loadITSampleTable(sliced.subarray(13))),plain(r));
  assert.equal(d.loadITSampleTable(b,{maxDecodedBytes:input.length,maxSampleBytes:input.length,maxWork:r.work}).work,r.work);
  if(input.length){for(const cap of [{maxDecodedBytes:input.length-1},{maxSampleBytes:input.length-1},{maxFrames:s.frames-1},{maxTotalFrames:s.frames-1},{maxWork:r.work-1}])bad(()=>d.loadITSampleTable(b,cap),'LIMIT');bad(()=>d.loadITSampleTable(b.subarray(0,b.length-1)),'TRUNCATED');b.fill(0,offset);assert.deepEqual(Array.from(s.pcm),want);}
 }
 for(const flags of [1,5,7,9,11,15]){const b=literal();b[214]=flags;bad(()=>d.loadITSampleTable(b),'UNSUPPORTED');}
 for(const cvt of [4,6,7,8,10,11,12,13,16,32,64,128,255]){const b=literal();b[242]=cvt;bad(()=>d.loadITSampleTable(b),'UNSUPPORTED');}
 for(const ptr of [0,192,196,275]){const b=literal();b.writeUInt32LE(ptr,268);bad(()=>d.loadITSampleTable(b),'INVALID');}
 const huge=literal();huge.writeUInt32LE(0xffffffff,244);bad(()=>d.loadITSampleTable(huge),'LIMIT');
 const shared=new Uint8Array(new SharedArrayBuffer(huge.length));shared.set(huge);bad(()=>d.loadITSampleTable(shared),'UNSUPPORTED');
 const b=moduleBytes(),r=d.loadITSampleTable(b);assert.deepEqual(plain(r.samples.map(s=>Array.from(s.pcm))),plain(d.loadITSampleTable(signedEquivalent(b)).samples.map(s=>Array.from(s.pcm))));
 const [a,z]=r.samples;b.writeUInt32LE(a.dataOffset+1,z.headerOffset+72);const q=d.loadITSampleTable(b).samples[1];assert.deepEqual(Array.from(q.pcm),expected(b.subarray(a.dataOffset+1,a.dataOffset+1+q.length*2)));assert.notEqual(q.pcm.buffer,r.samples[0].pcm.buffer);
 let allocations=0;class C16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}const ctx={Uint8Array,Int8Array,Int16Array:C16,DataView,SharedArrayBuffer};require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),ctx);bad(()=>ctx.ITSampleDecoder.loadITSampleTable(moduleBytes().subarray(0,moduleBytes().length-1)),'TRUNCATED');assert.equal(allocations,0);
}
function mixerSuite(api=mixer){
 for(const input of [[1,2,255,1,128,255,17,89],Array.from({length:131072},(_,i)=>i%256)])for(const ramp of [false,true])for(const pan of [0,64,128,256])for(const surround of [false,true]){
  const s=decoder.loadITSampleTable(literal(input)),m=api.createMixer(s,{sampleRate:8000,ramp}),control=mixer.createMixer(decoder.loadITSampleTable(signedEquivalent(literal(input))),{sampleRate:8000,ramp});const voice={id:1,sample:1,note:60,pitchCents:0,volume:1,pan,surround};m.startVoice(voice);control.startVoice(voice);s.samples[0].pcm.fill(0);const wanted=expected(input);for(let start=0;start<wanted.length;start+=16384){const n=Math.min(16384,wanted.length-start),p=m.render(n),q=control.render(n);const scalars=wanted.slice(start,start+n).flatMap((v,i)=>[surround?.5:(256-pan)/256,surround?-.5:pan/256].map(g=>Math.fround(v/32768*g*(ramp?Math.min(1,(start+i+1)/8):1))||0));assert.deepEqual(Array.from(p.pcm),scalars);assert.deepEqual(bytes(p),bytes(q));}m.stop();control.stop();
 }
 for(const edit of [s=>s.bits=8,s=>s.channels=2,s=>s.flags|=8,s=>s.compressed=true,s=>s.rawHeader[46]=1,s=>s.rawHeader[18]=1,s=>s.length++,s=>s.frames++,s=>s.dataOffset++,s=>s.bytesRead--,s=>s.endOffset--,s=>s.blocks=[{}],s=>s.rawHeader=new Uint8Array(new SharedArrayBuffer(80))]){const s=decoder.loadITSampleTable(literal()).samples[0];edit(s);bad(()=>api.createMixer({samples:[s]}));}
}
function songs(){const key=n=>cell(null,null,n,1,64);return [
  {},...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key(60)],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
  {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],vibrato:[[1,64,64,3]],rows:[[key(60)],[key(64)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(9,0x12)],[cell(9,0)],[cell(18,0x34)],[cell(18,0)],[cell(null,null,255)],[cell(2,0)]]},
  ...[null,[1,31],[1,31,true]].flatMap(loop=>[null,[2,23],[2,23,true]].map(sustain=>({samples:[{pcm:raw8.wave(37),left:raw8.wave(37),right:raw8.wave(37).map(n=>~n),loop,sustain},{pcm:[0],left:[0],right:[0],loop:null}],c5:[11025,6000],rows:[[key(60)],[cell(null,null,255)],[key(72)],[cell(3,0)]]})))];}
function encodingSuite(api = renderer){
  let comparisons=0;
  for(const bits of [16])for(const channels of [1])for(const ramp of [false,true])for(const o of songs()){
    const u=moduleBytes(o,bits,channels),s=signedEquivalent(u),opts={repeat:1,ramp},x=api.createRenderer(u,8000,opts),y=renderer.createRenderer(s,8000,opts);
    for(const n of [0,1,158,1,321,7,93,480,640,1234]){const p=x.render(n),q=y.render(n);assert.deepEqual(bytes(p),bytes(q));assert.deepEqual(plain(p),plain(q));assert.deepEqual(plain(x.getState()),plain(y.getState()));comparisons++;}
    x.reset();const replay=x.render(1701);x.stop();x.reset();assert.deepEqual(bytes(x.render(1701)),bytes(replay));
    const one=api.createRenderer(u,8000,opts),parts=api.createRenderer(u,8000,opts),expected=one.render(1701),out=[],events=[],ended=[];
    for(const n of [0,1,159,321,0,7,93,480,640]){const p=parts.render(n);out.push(bytes(p));events.push(...p.events);ended.push(...p.ended);}
    assert.deepEqual(Buffer.concat(out),bytes(expected));assert.deepEqual(plain(events),plain(expected.events));assert.deepEqual(plain(ended),plain(expected.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));
    for(const r of [x,y,one,parts])r.dispose();
  }
  const player=require('../lib/it-bass-player');
  for(const bits of [16])for(const channels of [1])for(const ramp of [false,true]){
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
 ['it-sample-decoder','admission','s.channels === 1 && s.conversion === 9','s.channels === 1 && s.conversion === 99'],
 ['it-sample-decoder','8-bit wrapping changed to clipping','(accumulator + v.getUint8(offset + i * 2)) & 255','Math.min(255, accumulator + v.getUint8(offset + i * 2))'],
 ['it-sample-decoder','high before low','v.getUint8(offset + i * 2))','v.getUint8(offset + i * 2 + 1))'],
 ['it-sample-decoder','low-high independent accumulators','const low = accumulator;','const low = accumulator; accumulator = 0;'],
 ['it-sample-decoder','wrong word assembly','low | (accumulator << 8)','accumulator | (low << 8)'],
 ['it-sample-decoder','word sum replaces byte sum','pcm[i] = low | (accumulator << 8);','pcm[i] = (i ? pcm[i-1] : 0) + v.getInt16(offset+i*2,true);'],
 ['it-sample-decoder','double integration','pcm[i] = low | (accumulator << 8);','pcm[i] = (i ? pcm[i-1] : 0) + (low | (accumulator << 8));'],
 ['it-sample-decoder','fake compressed block reset','const low = accumulator;','const low = accumulator; if(i===0x4000)accumulator=0;'],
 ['it-sample-decoder','mono route broadened to stereo','s.channels === 1 && s.conversion === 9','s.conversion === 9'],
 ['it-sample-decoder','compressed mode confused','s.compressed ? s.conversion !== 1 && s.conversion !== 5','s.compressed ? s.conversion !== 1 && s.conversion !== 5 && s.conversion !== 9'],
 ['it-sample-decoder','byte cap halved','decodedBytes += bytes;','decodedBytes += bytes/2;'],
 ['it-pcm-mixer','header relabel accepted','h[46] !== 9','false'],
 ];
 for(const [name,label,from,to]of changes){const source=fs.readFileSync(require.resolve('../lib/'+name),'utf8');assert(source.includes(from),label);const ctx={Uint8Array,Int8Array,Int16Array,Float32Array,DataView,SharedArrayBuffer};require('node:vm').runInNewContext(source.replace(from,to),ctx);assert.throws(()=>name==='it-pcm-mixer'?mixerSuite(ctx.ITPCMMixer):literalSuite(ctx.ITSampleDecoder),label);}
}
async function publicSuite(module){
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const bits of [16])for(const channels of [1])for(const ramp of [false,true]){
    const a=fixture(module),v=words,o={literal16:true,c5:[8000,8000],channelPan:32,samples:[{pcm:v,left:v,right:[...v].reverse(),loop:null},{pcm:[0],left:[0],right:[0],loop:null}],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]},b=moduleBytes(o,bits,channels),flags=ramp?0x200:0;
    try{
      a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(b.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]));a.put(path,Buffer.from('C:\\bytedelta6164.it\0'));a.vfs.files.set('c:\\bytedelta6164.it',{data:Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]),attrs:32});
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
  console.log('PASS checked PE byte-delta raw16 mono memory/file literalPCM C00/privateinput/restart/liveNNA snapshot/stopfree ramps');
}
function main(){literalSuite();mixerSuite();const n=encodingSuite();const b=raw16.browser();literalSuite(b.decoder);mixerSuite(b.mixer);encodingSuite(b.renderer);mutants();console.log('PASS signed RAW16 Cvt9 MONO literal byte carry/wrap/allwords/caps/privatecopies/'+n+' fullstate-events-RNG-bytePCM/frontiers/UMD/12mutants; stereo explicitly unsupported');}
if(require.main===module)main();module.exports={literal,encode,moduleBytes,signedEquivalent,expected,words,literalSuite,mixerSuite,encodingSuite,publicSuite,mutants,songs};

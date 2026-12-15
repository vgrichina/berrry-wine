'use strict';
// Synthetic Windows 98 HMUSIC API fixtures; no reference DLL or original game.
const assert=require('node:assert/strict'),player=require('../lib/it-bass-player'),renderer=require('../lib/it-renderer');
const eight=require('./test-bass-music-8bit-6224.cjs'),floats=require('./test-bass-music-float-6216.cjs'),noninter=require('./test-bass-music-noninter-6204.cjs');
const q=require('./test-it-retrigger-6172.cjs'),sd=require('./test-it-note-delay-6184.cjs'),{cell}=require('./test-it-renderer');
const clone=x=>structuredClone(x),load=eight.load,moduleBytes=eight.moduleBytes,fakeAudioContext=eight.fakeAudioContext;
// MONO x (default PCM16, unsigned8, FLOAT) x LOOP x RAMP x NONINTER.
const flags=[2,6,0x202,0x206,0x10002,0x10006,0x10202,0x10206,3,7,0x203,0x207,0x10003,0x10007,0x10203,0x10207,0x102,0x106,0x302,0x306,0x10102,0x10106,0x10302,0x10306];
const bad=[...noninter.unknown,0x103,0x107,0x303,0x307,0x10103,0x10107,0x10303,0x10307,0x1030f,0x10308];
const width=f=>f&1?1:f&0x100?4:2,bits=f=>width(f)*8;
// Output policy applied to authored normalized literals, never production PCM.
function encode(values,flag){const b=Buffer.alloc(values.length*width(flag));values.forEach((v,i)=>{if(flag&1)b[i]=128+Math.max(-128,Math.min(127,Math.trunc(v*128)));else if(flag&0x100)b.writeFloatLE(v,i*4);else b.writeInt16LE(Math.max(-32768,Math.min(32767,Math.trunc(v*32768))),i*2);});return b;}
function literal(n,flag,c5=8363){const wave=[.125,.0625,-.0625,-.125],attack=[.015625,.015625,-.0234375,-.0625,.078125,.046875,-.0546875,-.125],values=[];let cursor=0;for(let i=0;i<n;i++){values.push(flag&0x200&&i<8?attack[i]:wave[Math.min(3,Math.floor(cursor+.5))]);cursor=(cursor+c5/8000)%4;}return encode(values,flag);}
function stereoModule(){const b=moduleBytes({samples:[{pcm:[-128,0,64,127]},{pcm:[127,64,0,-128]}],rows:[Array.from({length:8},(_,i)=>cell(null,null,60,i<4?1:2,64,i))]});b.fill(0,64,68);b.fill(64,68,72);return b;}
function stereoLiteral(n,flag){const values=[-1/128,.5,.5,-1/128],out=[];let cursor=0;for(let f=0;f<n;f++){out.push(values[Math.min(3,Math.floor(cursor+.5))]);cursor=(cursor+8363/8000)%4;}return encode(out,flag);}
function admission(api=player){for(let n=0;n<64;n++){const f=[1,2,4,0x100,0x200,0x10000].reduce((v,b,i)=>v+(n&(1<<i)?b:0),0);if((f&0x101)===0x101)assert.throws(()=>api.create(moduleBytes(),8000,f),e=>e.bassError===20);else{const s=api.create(moduleBytes(),8000,f);assert.equal(!!s.mono,!!(f&2));api.dispose(s);}}for(const bit of [3,4,5,6,7,10,11,12,13,14,15,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31])assert.throws(()=>api.create(moduleBytes(),8000,(2+2**bit)>>>0),e=>e.bassError===20);for(const flag of flags){const s=api.create(moduleBytes(),8000,flag);assert.equal(s.mono,true);assert.equal(!!s.eightBit,!!(flag&1));assert.equal(!!s.float,!!(flag&0x100));assert.equal(s.loop,!!(flag&4));assert.equal(s.ramp,!!(flag&0x200));api.dispose(s);}for(const flag of [...bad,...noninter.invalid])assert.throws(()=>api.create(moduleBytes(),8000,flag),e=>e.bassError===20);for(const flag of [...noninter.flags.map(x=>x[0]),...floats.flags,...eight.flags]){const s=api.create(moduleBytes(),8000,flag);assert.equal(Object.hasOwn(s,'mono'),false);api.dispose(s);}}
function fake(pcm,change){const api=load('../lib/it-bass-player',change,{'./it-renderer':{createRenderer(){return {render(){return {pcm,musicFrames:pcm.length/2,endFrame:pcm.length/2,status:'ended'};},dispose(){},getState(){return {};}};}}});return api;}
function boundary(change){
 // Asymmetric, opposite signs, overrange, fractions and negative zero.
 const pcm=Float32Array.from([8,-4,4,-8,8,4,-8,-4,2,-2,2,-1,0,1,-1,0,-0,-0,2,-1.9999998807907104,1/16384,0,-1/16384,0,3/32768,0,-3/32768,0]);
 const api=fake(pcm,change),expected16=[32767,-32768,32767,-32768,0,8192,8192,-8192,0,0,0,0,0,0],expected8=[255,0,255,0,128,160,160,96,128,128,128,128,128,128],words=[0x3f800000,0xbf800000,0x40400000,0xc0400000,0,0x3e800000,0x3e800000,0xbe800000,0x80000000,0x33000000,0x37800000,0xb7800000,0x37c00000,0xb7c00000];
 for(const f of [2,3,0x102]){const s=api.create(new Uint8Array(1),8000,f),b=Buffer.from(api.pull(s,14));assert.equal(b.length,14*width(f));assert.deepEqual(f&1?[...b]:Array.from({length:14},(_,i)=>f&0x100?b.readUInt32LE(i*4):b.readInt16LE(i*2)),f&1?expected8:f&0x100?words:expected16,'independent mono literal boundaries');api.dispose(s);}
 const raw=Buffer.alloc(thresholdWords.length*4);thresholdWords.forEach((w,i)=>raw.writeUInt32LE(w,i*4));const all=new Float32Array(thresholdWords.length*2);for(let i=0;i<thresholdWords.length;i++)all[i*2]=raw.readFloatLE(i*4)*2;
 const p=fake(all,change),s=p.create(new Uint8Array(1),8000,3);assert.deepEqual(Buffer.from(p.pull(s,768)),Buffer.from(thresholdBytes),'all256 8bit thresholds/predecessor/exact/successor AFTER asymmetric downmix');p.dispose(s);
 // PCM16 exact boundary neighbors, independent binary32 words before downmix.
 const inputs=[0xb8800001,0xb8800000,0xb87fffff,0x80000001,0,1,0x387fffff,0x38800000,0x38800001,0xc0000001,0xc0000000,0xbfffffff,0x3fffffff,0x40000000,0x40000001],v=new DataView(new ArrayBuffer(inputs.length*4));inputs.forEach((w,i)=>v.setUint32(i*4,w,true));const pairs=new Float32Array(inputs.length*2);inputs.forEach((_,i)=>pairs[i*2]=v.getFloat32(i*4,true)*2);const a=fake(pairs,change),r=a.create(new Uint8Array(1),8000,2),b=Buffer.from(a.pull(r,15));assert.deepEqual(Array.from({length:15},(_,i)=>b.readInt16LE(i*2)),[-1,-1,0,0,0,0,0,1,1,-32768,-32768,-32767,32767,32767,32767]);a.dispose(r);
}
function literalFormat(kind,vector,flag){
 const {left,right,bits,channels}=vector.literal,total=kind==='q'?2880:1920,values=Array(total+(flag&0x200?8:0)).fill(0),vols=[63,63,42,42,28,28,29,30,31,32,33,34,34,34,34,34,34,34];let cursor=0,last=[0,0],tail=[0,0],since=0,vol=63;const ramp=!!(flag&0x200);
 for(let f=kind==='q'?0:320;f<total;f++){const tick=Math.floor(f/160),local=f%160,reset=kind==='q'?local===0&&(tick===2||tick===4||tick>=6&&tick<=11):f===640;if(reset){cursor=0;since=0;tail=last;if(kind==='sd')vol=31;}const gain=ramp?Math.min(1,(since+1)/8):1,index=Math.min(127,Math.floor(cursor+.5)),unit=bits===16?32768:128,v=kind==='q'?vols[tick]:vol;last=[left[index]/unit*v/64*.75*gain,(channels===2?right:left)[index]/unit*v/64*.25*gain];values[f]=(0+Math.fround(last[0]+(ramp?tail[0]*Math.max(0,(7-since)/8):0))+Math.fround(last[1]+(ramp?tail[1]*Math.max(0,(7-since)/8):0)))/4;cursor=(cursor+8363/8000)%128;since++;}
 if(ramp)for(let f=0;f<8;f++)values[total+f]=(0+Math.fround(last[0]*(7-f)/8)+Math.fround(last[1]*(7-f)/8))/4;return encode(values,flag);
}
function snapshotSong(){return sd.moduleBytes({speed:9,channelPan:0,nna:[1,1],random:[0,0],swing:[0,0],rows:[[sd.key()],[sd.key(64)],[sd.sd(15,60,2,31),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]});}
function snapshotLiteral(flag){const first=[1,2,3,4,5,6,7,8],second=[9,10,11,12,13,14,15,16],third=[15.515625,15.03125,14.546875,14.0625,13.578125,13.09375,12.609375,12.125],tail=[10.609375,9.09375,7.578125,6.0625,4.546875,3.03125,1.515625,0];return encode(Array.from({length:8168},(_,f)=>(f<8?first[f]:f<1440?8:f<1448?second[f-1440]:f<5280?16:f<5288?third[f-5280]:f<8160?12.125:tail[f-8160])/64),flag);}
function transport(api=player){
 for(const flag of flags){const raw=moduleBytes(),input=Buffer.from(raw),s=api.create(input,8000,flag);input.fill(0xcc);assert.deepEqual(Buffer.from(s.bytes),raw);assert.deepEqual(Buffer.from(api.pull(s,2048)),literal(2048,flag));const copy=clone(s),b=api.pull(s,31);assert.deepEqual(api.pull(copy,31),b);assert.deepEqual(api.inspect(copy),api.inspect(s));api.dispose(copy);api.reset(s);assert(s.mono);assert.deepEqual(Buffer.from(api.pull(s,2048)),literal(2048,flag));for(let i=0;i<4;i++)api.pull(s,2048);assert.equal(api.pull(s,2048).length,((flag&4)?2048:flag&0x200?8:0)*width(flag));assert.equal(s.ended,!(flag&4));api.dispose(s);assert(s.mono);assert.equal(s.bytes,null);}
 for(const f of [2,3,0x102]){const s=api.create(stereoModule(),8000,f);assert.deepEqual(Buffer.from(api.pull(s,2048)),stereoLiteral(2048,f));api.dispose(s);const t=api.create(snapshotSong(),8000,f|0x10200),out=[];for(let i=0;i<4;i++)out.push(Buffer.from(api.pull(t,2048)));assert.deepEqual(Buffer.concat(out),snapshotLiteral(f));api.dispose(t);}
 let cases=0;for(const source of [q,sd])for(const v of source.formatVectors())for(const flag of [2,0x202,3,0x203,0x102,0x302]){const s=api.create(v.bytes,8000,flag),r=renderer.createRenderer(v.bytes,8000,{ramp:!!(flag&0x200)}),expected=literalFormat(source===q?'q':'sd',v,flag);for(const n of [1,7,151,1,160,1,319,2,160,640,8,2048]){const b=Buffer.from(api.pull(s,n)),out=r.render(n);assert.equal(b.length,out.musicFrames*width(flag));assert.deepEqual(b,expected.subarray(out.startFrame*width(flag),(out.startFrame+out.musicFrames)*width(flag)));assert.deepEqual(clone(api.inspect(s)),clone(r.getState()),'whole state/events/RNG');const a=clone(s),bcopy=clone(s);assert.deepEqual(api.pull(a,17),api.pull(bcopy,17));api.dispose(a);api.dispose(bcopy);}api.dispose(s);r.dispose();cases++;}console.log('PASS mono '+cases+' format/ramp/state/rebuild cases');
}
function checkPlanes(b,data,flag){assert.equal(b.numberOfChannels,1);assert.equal(b.length,data.length/width(flag));for(let i=0;i<b.length;i++)assert.equal(b.getChannelData(0)[i],flag&1?(data[i]-128)/128:flag&0x100?data.readFloatLE(i*4):data.readInt16LE(i*2)/32768,'actual mono consumer single scaling');}
function consumer(createHostImports=require('../lib/host-imports').createHostImports){for(const flag of flags){const ac=fakeAudioContext(),memory=new ArrayBuffer(1<<20),ctx={getMemory:()=>memory,_audioCtx:ac,sharedAudio:{audioClockMs:()=>0}},h=createHostImports(ctx).host;try{const raw=moduleBytes();new Uint8Array(memory,32,raw.length).set(raw);const id=h.bass_music_load(32,raw.length,flag,8000)>>>0;assert.equal(id>>>24,0xb3);assert.equal(h.bass_music_control(id,0,1),1);const s=ctx._bassMusicSnapshot.capture().records.get(id),v=ctx._voices._map[s.voice];assert.equal(v.channels,1);assert.equal(v.bits,bits(flag));assert.equal(v.bytesWritten,4096*width(flag));assert.equal(s.frame,4096);assert.equal(ac.buffers.length,2);assert.equal(h.audio_mixer_get_peak(1),4096,'mono meter .125 normalized once');ac.buffers.forEach((b,j)=>checkPlanes(b,literal(4096,flag).subarray(j*2048*width(flag),(j+1)*2048*width(flag)),flag));h.bass_music_control(0,5,0);h.bass_music_control(id,3,0);assert.equal(s.frame,4096);h.bass_music_control(0,4,0);h.bass_music_control(id,2,0);assert(s.mono);h.bass_music_control(id,0,1);assert.equal(ctx._voices._map[s.voice].channels,1);h.bass_music_control(id,8,0);assert.equal(s.bytes,null);
 // Offset and partial frame through the production consumer/meter.
 const data=encode([-1,.5,0,1/32768,2,-2],flag),vId=ctx._voices.open(8000,1,bits(flag)),offset=Buffer.concat([Buffer.alloc(3,0xcc),data,Buffer.alloc(width(flag)-1,0xcc)]);ctx._voices.writeStream(vId,3,offset.length-3,offset);checkPlanes(ac.buffers.at(-1),data,flag);ctx._voices.close(vId);
 }finally{ctx.stopAudio();}}}
async function publicSuite(module){const {fixture}=require('./test-bass-it-music'),ac=fakeAudioContext(),a=fixture(module,ac),write=a.ctx._voices.writeStream;
 a.ctx._voices.writeStream=function(id,p,n,data){const before=ac.buffers.length,v=this._map[id],out=write.call(this,id,p,n,data);if(v?.channels===1){assert.equal(ac.buffers.length,before+1);checkPlanes(ac.buffers.at(-1),Buffer.from(data.subarray(p,p+n)),v.bits===8?3:v.bits===32?0x102:2);}return out;};
 try{const {call,alloc,put}=a,raw=moduleBytes(),p=alloc(raw.length),name=alloc(64);assert.equal(call('BASS_Init',[-1,8000,0,0,0]),1);for(let tid=1;tid<=16;tid++){const t=a.thread(tid);assert.equal(call('GetCurrentThreadId',[],t),tid);for(const flag of flags)for(const file of [false,true]){put(p,raw,t);put(name,Buffer.from('C:\\mono.it\0'),t);a.vfs.files.set('c:\\mono.it',{data:Buffer.from(raw),attrs:32});const n=a.records.length,h=call('BASS_MusicLoad',[file?0:1,file?name:p,0,0,file?0:raw.length,flag,8000],t);assert.equal(h>>>24,0xb3);assert.equal(call('BASS_ErrorGetCode',[],t),0);assert.equal(a.records.length,n);put(p,Buffer.alloc(raw.length,0xcc),t);a.vfs.files.get('c:\\mono.it').data.fill(0xcc);const s=a.music().records.get(h);assert.deepEqual(Buffer.from(s.bytes),raw);assert(s.mono);assert.equal(call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literal(4096,flag),'ALL submitted mono literal bytes');const v=a.ctx._voices._map[s.voice];assert.equal(v.channels,1);assert.equal(v.bits,bits(flag));assert.equal(v.bytesWritten,4096*width(flag));assert.equal(s.frame,4096);const live=clone(a.music()),outputs=a.records.length;for(const f of bad){assert.equal(call('BASS_MusicLoad',[1,p,0,0,raw.length,f,8000],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),20);}assert.deepEqual(a.music(),live);assert.equal(a.records.length,outputs);const at=a.records.length;assert.equal(call('BASS_ChannelPlay',[h,1],t),1);assert.equal(call('BASS_ErrorGetCode',[],t),0);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literal(4096,flag));call('BASS_Pause',[],t);a.tick(100);assert.equal(s.frame,4096);call('BASS_Start',[],t);assert(s.mono);call('BASS_ChannelStop',[h],t);assert.equal(s.frame,0);assert(s.mono);assert.equal(call('BASS_MusicFree',[h],t),1);assert.equal(s.bytes,null);assert.equal(call('BASS_ChannelPlay',[h,1],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),5);}}
 for(const flag of [2,0x202,3,0x203,0x102,0x302]){const raw=moduleBytes({c5:[8000,8000],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]});put(p,raw);const h=call('BASS_MusicLoad',[1,p,0,0,raw.length,flag,8000]),n=a.records.length;put(p,Buffer.alloc(raw.length,0xcc));call('BASS_ChannelPlay',[h,1]);const out=Buffer.concat(a.records.slice(n).map(r=>r.pcm));assert.deepEqual(out.subarray(0,320*width(flag)),literal(320,flag,8000));assert.equal(out.length,(320+(flag&0x200?8:0))*width(flag));if(flag&0x200)assert.deepEqual(out.subarray(320*width(flag)),encode([-7/64,-6/64,-5/64,-4/64,-3/64,-2/64,-1/64,0],flag));a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[h]),0);assert.equal(a.records.length,n+1);call('BASS_MusicFree',[h]);}
 for(const flag of [2,3,0x102]){const raw=stereoModule(),p=alloc(raw.length);put(p,raw);const h=call('BASS_MusicLoad',[1,p,0,0,raw.length,flag,8000]),n=a.records.length;put(p,Buffer.alloc(raw.length,0xcc));call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),stereoLiteral(4096,flag));call('BASS_MusicFree',[h]);}
 for(const source of [q,sd])for(const v of source.formatVectors())for(const flag of [2,0x202,3,0x203,0x102,0x302]){const p=alloc(v.bytes.length);put(p,v.bytes);const h=call('BASS_MusicLoad',[1,p,0,0,v.bytes.length,flag,8000]);assert.equal(h>>>24,0xb3);put(p,Buffer.alloc(v.bytes.length,0xcc));const n=a.records.length;call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalFormat(source===q?'q':'sd',v,flag));const m=a.records.length;a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[h]),0);assert.equal(a.records.length,m);call('BASS_MusicFree',[h]);}
 for(const flag of [0x202,0x203,0x302]){const raw=snapshotSong(),p=alloc(raw.length);put(p,raw);const h=call('BASS_MusicLoad',[1,p,0,0,raw.length,flag,8000]);put(p,Buffer.alloc(raw.length,0xcc));call('BASS_ChannelPlay',[h,1]);let s=a.music().records.get(h),state=player.inspect(s);assert(state.voice.delayedNotes.some(d=>!d.fired));assert(state.voice.voices.filter(v=>v&&!v.ended).length>=2);const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part'),registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});assert.deepEqual(Buffer.concat(a.records.slice(-2).map(r=>r.pcm)),snapshotLiteral(flag).subarray(0,4096*width(flag)));const saved=registry.save(),ms=a.ms,n=a.records.length;a.tick(500);const continuation=a.records.slice(n).map(r=>r.pcm),digest=registry.digests().audio;assert.deepEqual(Buffer.concat(continuation),snapshotLiteral(flag).subarray(4096*width(flag),8096*width(flag)));await registry.restore(saved);a.ms=ms;const m=a.records.length;a.tick(500);assert.deepEqual(a.records.slice(m).map(r=>r.pcm),continuation);assert.equal(registry.digests().audio,digest);s=a.music().records.get(h);assert(s.mono);assert.equal(a.ctx._voices._map[s.voice].channels,1);call('BASS_Stop');assert.equal(s.frame,0);assert(s.mono);call('BASS_Start');call('BASS_ChannelPlay',[h,1]);assert.equal(a.ctx._voices._map[s.voice].channels,1);call('BASS_MusicFree',[h]);}call('BASS_Free');assert.equal(a.music().records.size,0);assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}console.log('PASS actual checked PE/TIDs1..16/24flags/all submitted literal MONO+consumer planes/private sources/lifetime/C00/snapshot');}
function mutants(){const rows=[];for(const [name,from,to]of [
 ['bit','~0x10307','~0x10305'],['mask','~0x10307','~0x1ffff'],['conflict','(flags & 0x101) === 0x101','false'],['channels','if (flags & 2) s.mono = true','if (flags & 4) s.mono = true'],['absent schema','if (flags & 2) s.mono = true','s.mono = !!(flags & 2)'],['width','out.musicFrames * width','out.musicFrames * width * 2'],['left only','(out.pcm[i*2] + out.pcm[i*2+1]) / 2','out.pcm[i*2]'],['right only','(out.pcm[i*2] + out.pcm[i*2+1]) / 2','out.pcm[i*2+1]'],['sum','(out.pcm[i*2] + out.pcm[i*2+1]) / 2','(out.pcm[i*2] + out.pcm[i*2+1])'],['early clip','(out.pcm[i*2] + out.pcm[i*2+1]) / 2','(Math.max(-2,Math.min(2,out.pcm[i*2])) + Math.max(-2,Math.min(2,out.pcm[i*2+1]))) / 2'],['after quantized average','(out.pcm[i*2] + out.pcm[i*2+1]) / 2','(Math.trunc(out.pcm[i*2]*16384)/16384 + Math.trunc(out.pcm[i*2+1]*16384)/16384)/2'],['early quantize','mixed / 2','Math.trunc(mixed*16384)/32768'],['float scale','mixed / 2','mixed'],['8bit quantize','Math.trunc(mixed * 64)','Math.round(mixed * 64)'],['16bit quantize','Math.trunc(mixed * 16384)','Math.round(mixed * 16384)'],['lower clip','Math.max(-128, Math.min(127, Math.trunc(mixed','Math.max(-127, Math.min(127, Math.trunc(mixed'],['upper clip','Math.min(32767, Math.trunc(mixed','Math.min(32766, Math.trunc(mixed'],['rebuild','if (e) e.renderer.dispose();','if (s.frame) delete s.mono; if (e) e.renderer.dispose();'],['reset','s.frame = 0; s.ended = false','delete s.mono; s.frame = 0; s.ended = false'],['default','out.pcm[i] * 16384','out.pcm[i] * 32768']]){const change=[from,to],api=load('../lib/it-bass-player',change);let error;try{admission(api);boundary(change);transport(api);floats.boundary(change);}catch(e){error=e;}assert(error&&(error.code==='ERR_ASSERTION'||error.bassError===20),'semantic RED '+name);rows.push({name,message:error.message});}
 for(const [name,from,to]of [['consumer channels','s.mono ? 1 : 2','2'],['frame accounting','(s.mono ? 0.5 : 1)','1']]){const audio=load('../lib/host-audio',[from,to]),host=load('../lib/host-imports',null,{'./host-audio':audio});let error;try{consumer(host.createHostImports);}catch(e){error=e;}assert(error&&error.code==='ERR_ASSERTION','semantic RED '+name);rows.push({name,message:error.message});}return rows;}
function suite(){admission();boundary();transport();consumer();consumerCodes();const b=noninter.browser();admission(b.player);transport(b.player);const red=mutants();console.log('PASS MONO contract/literals/browser/consumer/'+red.length+' semantic mutants RED');}
module.exports={flags,bad,moduleBytes,literal,literalFormat,snapshotSong,snapshotLiteral,stereoModule,stereoLiteral,load,admission,boundary,transport,consumer,publicSuite,suite,fakeAudioContext,mutants,width};
// Literal tables pinned from the independently authored 6224 threshold oracle.
const thresholdWords=[
  0xc0000001,0xc0000000,0xbfffffff,0xbffe0001,0xbffe0000,0xbffdffff,0xbffc0001,0xbffc0000,0xbffbffff,0xbffa0001,0xbffa0000,0xbff9ffff,0xbff80001,0xbff80000,0xbff7ffff,0xbff60001,
  0xbff60000,0xbff5ffff,0xbff40001,0xbff40000,0xbff3ffff,0xbff20001,0xbff20000,0xbff1ffff,0xbff00001,0xbff00000,0xbfefffff,0xbfee0001,0xbfee0000,0xbfedffff,0xbfec0001,0xbfec0000,
  0xbfebffff,0xbfea0001,0xbfea0000,0xbfe9ffff,0xbfe80001,0xbfe80000,0xbfe7ffff,0xbfe60001,0xbfe60000,0xbfe5ffff,0xbfe40001,0xbfe40000,0xbfe3ffff,0xbfe20001,0xbfe20000,0xbfe1ffff,
  0xbfe00001,0xbfe00000,0xbfdfffff,0xbfde0001,0xbfde0000,0xbfddffff,0xbfdc0001,0xbfdc0000,0xbfdbffff,0xbfda0001,0xbfda0000,0xbfd9ffff,0xbfd80001,0xbfd80000,0xbfd7ffff,0xbfd60001,
  0xbfd60000,0xbfd5ffff,0xbfd40001,0xbfd40000,0xbfd3ffff,0xbfd20001,0xbfd20000,0xbfd1ffff,0xbfd00001,0xbfd00000,0xbfcfffff,0xbfce0001,0xbfce0000,0xbfcdffff,0xbfcc0001,0xbfcc0000,
  0xbfcbffff,0xbfca0001,0xbfca0000,0xbfc9ffff,0xbfc80001,0xbfc80000,0xbfc7ffff,0xbfc60001,0xbfc60000,0xbfc5ffff,0xbfc40001,0xbfc40000,0xbfc3ffff,0xbfc20001,0xbfc20000,0xbfc1ffff,
  0xbfc00001,0xbfc00000,0xbfbfffff,0xbfbe0001,0xbfbe0000,0xbfbdffff,0xbfbc0001,0xbfbc0000,0xbfbbffff,0xbfba0001,0xbfba0000,0xbfb9ffff,0xbfb80001,0xbfb80000,0xbfb7ffff,0xbfb60001,
  0xbfb60000,0xbfb5ffff,0xbfb40001,0xbfb40000,0xbfb3ffff,0xbfb20001,0xbfb20000,0xbfb1ffff,0xbfb00001,0xbfb00000,0xbfafffff,0xbfae0001,0xbfae0000,0xbfadffff,0xbfac0001,0xbfac0000,
  0xbfabffff,0xbfaa0001,0xbfaa0000,0xbfa9ffff,0xbfa80001,0xbfa80000,0xbfa7ffff,0xbfa60001,0xbfa60000,0xbfa5ffff,0xbfa40001,0xbfa40000,0xbfa3ffff,0xbfa20001,0xbfa20000,0xbfa1ffff,
  0xbfa00001,0xbfa00000,0xbf9fffff,0xbf9e0001,0xbf9e0000,0xbf9dffff,0xbf9c0001,0xbf9c0000,0xbf9bffff,0xbf9a0001,0xbf9a0000,0xbf99ffff,0xbf980001,0xbf980000,0xbf97ffff,0xbf960001,
  0xbf960000,0xbf95ffff,0xbf940001,0xbf940000,0xbf93ffff,0xbf920001,0xbf920000,0xbf91ffff,0xbf900001,0xbf900000,0xbf8fffff,0xbf8e0001,0xbf8e0000,0xbf8dffff,0xbf8c0001,0xbf8c0000,
  0xbf8bffff,0xbf8a0001,0xbf8a0000,0xbf89ffff,0xbf880001,0xbf880000,0xbf87ffff,0xbf860001,0xbf860000,0xbf85ffff,0xbf840001,0xbf840000,0xbf83ffff,0xbf820001,0xbf820000,0xbf81ffff,
  0xbf800001,0xbf800000,0xbf7fffff,0xbf7c0001,0xbf7c0000,0xbf7bffff,0xbf780001,0xbf780000,0xbf77ffff,0xbf740001,0xbf740000,0xbf73ffff,0xbf700001,0xbf700000,0xbf6fffff,0xbf6c0001,
  0xbf6c0000,0xbf6bffff,0xbf680001,0xbf680000,0xbf67ffff,0xbf640001,0xbf640000,0xbf63ffff,0xbf600001,0xbf600000,0xbf5fffff,0xbf5c0001,0xbf5c0000,0xbf5bffff,0xbf580001,0xbf580000,
  0xbf57ffff,0xbf540001,0xbf540000,0xbf53ffff,0xbf500001,0xbf500000,0xbf4fffff,0xbf4c0001,0xbf4c0000,0xbf4bffff,0xbf480001,0xbf480000,0xbf47ffff,0xbf440001,0xbf440000,0xbf43ffff,
  0xbf400001,0xbf400000,0xbf3fffff,0xbf3c0001,0xbf3c0000,0xbf3bffff,0xbf380001,0xbf380000,0xbf37ffff,0xbf340001,0xbf340000,0xbf33ffff,0xbf300001,0xbf300000,0xbf2fffff,0xbf2c0001,
  0xbf2c0000,0xbf2bffff,0xbf280001,0xbf280000,0xbf27ffff,0xbf240001,0xbf240000,0xbf23ffff,0xbf200001,0xbf200000,0xbf1fffff,0xbf1c0001,0xbf1c0000,0xbf1bffff,0xbf180001,0xbf180000,
  0xbf17ffff,0xbf140001,0xbf140000,0xbf13ffff,0xbf100001,0xbf100000,0xbf0fffff,0xbf0c0001,0xbf0c0000,0xbf0bffff,0xbf080001,0xbf080000,0xbf07ffff,0xbf040001,0xbf040000,0xbf03ffff,
  0xbf000001,0xbf000000,0xbeffffff,0xbef80001,0xbef80000,0xbef7ffff,0xbef00001,0xbef00000,0xbeefffff,0xbee80001,0xbee80000,0xbee7ffff,0xbee00001,0xbee00000,0xbedfffff,0xbed80001,
  0xbed80000,0xbed7ffff,0xbed00001,0xbed00000,0xbecfffff,0xbec80001,0xbec80000,0xbec7ffff,0xbec00001,0xbec00000,0xbebfffff,0xbeb80001,0xbeb80000,0xbeb7ffff,0xbeb00001,0xbeb00000,
  0xbeafffff,0xbea80001,0xbea80000,0xbea7ffff,0xbea00001,0xbea00000,0xbe9fffff,0xbe980001,0xbe980000,0xbe97ffff,0xbe900001,0xbe900000,0xbe8fffff,0xbe880001,0xbe880000,0xbe87ffff,
  0xbe800001,0xbe800000,0xbe7fffff,0xbe700001,0xbe700000,0xbe6fffff,0xbe600001,0xbe600000,0xbe5fffff,0xbe500001,0xbe500000,0xbe4fffff,0xbe400001,0xbe400000,0xbe3fffff,0xbe300001,
  0xbe300000,0xbe2fffff,0xbe200001,0xbe200000,0xbe1fffff,0xbe100001,0xbe100000,0xbe0fffff,0xbe000001,0xbe000000,0xbdffffff,0xbde00001,0xbde00000,0xbddfffff,0xbdc00001,0xbdc00000,
  0xbdbfffff,0xbda00001,0xbda00000,0xbd9fffff,0xbd800001,0xbd800000,0xbd7fffff,0xbd400001,0xbd400000,0xbd3fffff,0xbd000001,0xbd000000,0xbcffffff,0xbc800001,0xbc800000,0xbc7fffff,
  0x80000001,0x0,0x1,0x3c7fffff,0x3c800000,0x3c800001,0x3cffffff,0x3d000000,0x3d000001,0x3d3fffff,0x3d400000,0x3d400001,0x3d7fffff,0x3d800000,0x3d800001,0x3d9fffff,
  0x3da00000,0x3da00001,0x3dbfffff,0x3dc00000,0x3dc00001,0x3ddfffff,0x3de00000,0x3de00001,0x3dffffff,0x3e000000,0x3e000001,0x3e0fffff,0x3e100000,0x3e100001,0x3e1fffff,0x3e200000,
  0x3e200001,0x3e2fffff,0x3e300000,0x3e300001,0x3e3fffff,0x3e400000,0x3e400001,0x3e4fffff,0x3e500000,0x3e500001,0x3e5fffff,0x3e600000,0x3e600001,0x3e6fffff,0x3e700000,0x3e700001,
  0x3e7fffff,0x3e800000,0x3e800001,0x3e87ffff,0x3e880000,0x3e880001,0x3e8fffff,0x3e900000,0x3e900001,0x3e97ffff,0x3e980000,0x3e980001,0x3e9fffff,0x3ea00000,0x3ea00001,0x3ea7ffff,
  0x3ea80000,0x3ea80001,0x3eafffff,0x3eb00000,0x3eb00001,0x3eb7ffff,0x3eb80000,0x3eb80001,0x3ebfffff,0x3ec00000,0x3ec00001,0x3ec7ffff,0x3ec80000,0x3ec80001,0x3ecfffff,0x3ed00000,
  0x3ed00001,0x3ed7ffff,0x3ed80000,0x3ed80001,0x3edfffff,0x3ee00000,0x3ee00001,0x3ee7ffff,0x3ee80000,0x3ee80001,0x3eefffff,0x3ef00000,0x3ef00001,0x3ef7ffff,0x3ef80000,0x3ef80001,
  0x3effffff,0x3f000000,0x3f000001,0x3f03ffff,0x3f040000,0x3f040001,0x3f07ffff,0x3f080000,0x3f080001,0x3f0bffff,0x3f0c0000,0x3f0c0001,0x3f0fffff,0x3f100000,0x3f100001,0x3f13ffff,
  0x3f140000,0x3f140001,0x3f17ffff,0x3f180000,0x3f180001,0x3f1bffff,0x3f1c0000,0x3f1c0001,0x3f1fffff,0x3f200000,0x3f200001,0x3f23ffff,0x3f240000,0x3f240001,0x3f27ffff,0x3f280000,
  0x3f280001,0x3f2bffff,0x3f2c0000,0x3f2c0001,0x3f2fffff,0x3f300000,0x3f300001,0x3f33ffff,0x3f340000,0x3f340001,0x3f37ffff,0x3f380000,0x3f380001,0x3f3bffff,0x3f3c0000,0x3f3c0001,
  0x3f3fffff,0x3f400000,0x3f400001,0x3f43ffff,0x3f440000,0x3f440001,0x3f47ffff,0x3f480000,0x3f480001,0x3f4bffff,0x3f4c0000,0x3f4c0001,0x3f4fffff,0x3f500000,0x3f500001,0x3f53ffff,
  0x3f540000,0x3f540001,0x3f57ffff,0x3f580000,0x3f580001,0x3f5bffff,0x3f5c0000,0x3f5c0001,0x3f5fffff,0x3f600000,0x3f600001,0x3f63ffff,0x3f640000,0x3f640001,0x3f67ffff,0x3f680000,
  0x3f680001,0x3f6bffff,0x3f6c0000,0x3f6c0001,0x3f6fffff,0x3f700000,0x3f700001,0x3f73ffff,0x3f740000,0x3f740001,0x3f77ffff,0x3f780000,0x3f780001,0x3f7bffff,0x3f7c0000,0x3f7c0001,
  0x3f7fffff,0x3f800000,0x3f800001,0x3f81ffff,0x3f820000,0x3f820001,0x3f83ffff,0x3f840000,0x3f840001,0x3f85ffff,0x3f860000,0x3f860001,0x3f87ffff,0x3f880000,0x3f880001,0x3f89ffff,
  0x3f8a0000,0x3f8a0001,0x3f8bffff,0x3f8c0000,0x3f8c0001,0x3f8dffff,0x3f8e0000,0x3f8e0001,0x3f8fffff,0x3f900000,0x3f900001,0x3f91ffff,0x3f920000,0x3f920001,0x3f93ffff,0x3f940000,
  0x3f940001,0x3f95ffff,0x3f960000,0x3f960001,0x3f97ffff,0x3f980000,0x3f980001,0x3f99ffff,0x3f9a0000,0x3f9a0001,0x3f9bffff,0x3f9c0000,0x3f9c0001,0x3f9dffff,0x3f9e0000,0x3f9e0001,
  0x3f9fffff,0x3fa00000,0x3fa00001,0x3fa1ffff,0x3fa20000,0x3fa20001,0x3fa3ffff,0x3fa40000,0x3fa40001,0x3fa5ffff,0x3fa60000,0x3fa60001,0x3fa7ffff,0x3fa80000,0x3fa80001,0x3fa9ffff,
  0x3faa0000,0x3faa0001,0x3fabffff,0x3fac0000,0x3fac0001,0x3fadffff,0x3fae0000,0x3fae0001,0x3fafffff,0x3fb00000,0x3fb00001,0x3fb1ffff,0x3fb20000,0x3fb20001,0x3fb3ffff,0x3fb40000,
  0x3fb40001,0x3fb5ffff,0x3fb60000,0x3fb60001,0x3fb7ffff,0x3fb80000,0x3fb80001,0x3fb9ffff,0x3fba0000,0x3fba0001,0x3fbbffff,0x3fbc0000,0x3fbc0001,0x3fbdffff,0x3fbe0000,0x3fbe0001,
  0x3fbfffff,0x3fc00000,0x3fc00001,0x3fc1ffff,0x3fc20000,0x3fc20001,0x3fc3ffff,0x3fc40000,0x3fc40001,0x3fc5ffff,0x3fc60000,0x3fc60001,0x3fc7ffff,0x3fc80000,0x3fc80001,0x3fc9ffff,
  0x3fca0000,0x3fca0001,0x3fcbffff,0x3fcc0000,0x3fcc0001,0x3fcdffff,0x3fce0000,0x3fce0001,0x3fcfffff,0x3fd00000,0x3fd00001,0x3fd1ffff,0x3fd20000,0x3fd20001,0x3fd3ffff,0x3fd40000,
  0x3fd40001,0x3fd5ffff,0x3fd60000,0x3fd60001,0x3fd7ffff,0x3fd80000,0x3fd80001,0x3fd9ffff,0x3fda0000,0x3fda0001,0x3fdbffff,0x3fdc0000,0x3fdc0001,0x3fddffff,0x3fde0000,0x3fde0001,
  0x3fdfffff,0x3fe00000,0x3fe00001,0x3fe1ffff,0x3fe20000,0x3fe20001,0x3fe3ffff,0x3fe40000,0x3fe40001,0x3fe5ffff,0x3fe60000,0x3fe60001,0x3fe7ffff,0x3fe80000,0x3fe80001,0x3fe9ffff,
  0x3fea0000,0x3fea0001,0x3febffff,0x3fec0000,0x3fec0001,0x3fedffff,0x3fee0000,0x3fee0001,0x3fefffff,0x3ff00000,0x3ff00001,0x3ff1ffff,0x3ff20000,0x3ff20001,0x3ff3ffff,0x3ff40000,
  0x3ff40001,0x3ff5ffff,0x3ff60000,0x3ff60001,0x3ff7ffff,0x3ff80000,0x3ff80001,0x3ff9ffff,0x3ffa0000,0x3ffa0001,0x3ffbffff,0x3ffc0000,0x3ffc0001,0x3ffdffff,0x3ffe0000,0x3ffe0001
];
const thresholdBytes=[
  0,0,1,1,1,2,2,2,3,3,3,4,4,4,5,5,
  5,6,6,6,7,7,7,8,8,8,9,9,9,10,10,10,
  11,11,11,12,12,12,13,13,13,14,14,14,15,15,15,16,
  16,16,17,17,17,18,18,18,19,19,19,20,20,20,21,21,
  21,22,22,22,23,23,23,24,24,24,25,25,25,26,26,26,
  27,27,27,28,28,28,29,29,29,30,30,30,31,31,31,32,
  32,32,33,33,33,34,34,34,35,35,35,36,36,36,37,37,
  37,38,38,38,39,39,39,40,40,40,41,41,41,42,42,42,
  43,43,43,44,44,44,45,45,45,46,46,46,47,47,47,48,
  48,48,49,49,49,50,50,50,51,51,51,52,52,52,53,53,
  53,54,54,54,55,55,55,56,56,56,57,57,57,58,58,58,
  59,59,59,60,60,60,61,61,61,62,62,62,63,63,63,64,
  64,64,65,65,65,66,66,66,67,67,67,68,68,68,69,69,
  69,70,70,70,71,71,71,72,72,72,73,73,73,74,74,74,
  75,75,75,76,76,76,77,77,77,78,78,78,79,79,79,80,
  80,80,81,81,81,82,82,82,83,83,83,84,84,84,85,85,
  85,86,86,86,87,87,87,88,88,88,89,89,89,90,90,90,
  91,91,91,92,92,92,93,93,93,94,94,94,95,95,95,96,
  96,96,97,97,97,98,98,98,99,99,99,100,100,100,101,101,
  101,102,102,102,103,103,103,104,104,104,105,105,105,106,106,106,
  107,107,107,108,108,108,109,109,109,110,110,110,111,111,111,112,
  112,112,113,113,113,114,114,114,115,115,115,116,116,116,117,117,
  117,118,118,118,119,119,119,120,120,120,121,121,121,122,122,122,
  123,123,123,124,124,124,125,125,125,126,126,126,127,127,127,128,
  128,128,128,128,129,129,129,130,130,130,131,131,131,132,132,132,
  133,133,133,134,134,134,135,135,135,136,136,136,137,137,137,138,
  138,138,139,139,139,140,140,140,141,141,141,142,142,142,143,143,
  143,144,144,144,145,145,145,146,146,146,147,147,147,148,148,148,
  149,149,149,150,150,150,151,151,151,152,152,152,153,153,153,154,
  154,154,155,155,155,156,156,156,157,157,157,158,158,158,159,159,
  159,160,160,160,161,161,161,162,162,162,163,163,163,164,164,164,
  165,165,165,166,166,166,167,167,167,168,168,168,169,169,169,170,
  170,170,171,171,171,172,172,172,173,173,173,174,174,174,175,175,
  175,176,176,176,177,177,177,178,178,178,179,179,179,180,180,180,
  181,181,181,182,182,182,183,183,183,184,184,184,185,185,185,186,
  186,186,187,187,187,188,188,188,189,189,189,190,190,190,191,191,
  191,192,192,192,193,193,193,194,194,194,195,195,195,196,196,196,
  197,197,197,198,198,198,199,199,199,200,200,200,201,201,201,202,
  202,202,203,203,203,204,204,204,205,205,205,206,206,206,207,207,
  207,208,208,208,209,209,209,210,210,210,211,211,211,212,212,212,
  213,213,213,214,214,214,215,215,215,216,216,216,217,217,217,218,
  218,218,219,219,219,220,220,220,221,221,221,222,222,222,223,223,
  223,224,224,224,225,225,225,226,226,226,227,227,227,228,228,228,
  229,229,229,230,230,230,231,231,231,232,232,232,233,233,233,234,
  234,234,235,235,235,236,236,236,237,237,237,238,238,238,239,239,
  239,240,240,240,241,241,241,242,242,242,243,243,243,244,244,244,
  245,245,245,246,246,246,247,247,247,248,248,248,249,249,249,250,
  250,250,251,251,251,252,252,252,253,253,253,254,254,254,255,255
];

const unsignedBytes=Buffer.from('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f404142434445464748494a4b4c4d4e4f505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f707172737475767778797a7b7c7d7e7f808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9fa0a1a2a3a4a5a6a7a8a9aaabacadaeafb0b1b2b3b4b5b6b7b8b9babbbcbdbebfc0c1c2c3c4c5c6c7c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d9dadbdcdddedfe0e1e2e3e4e5e6e7e8e9eaebecedeeeff0f1f2f3f4f5f6f7f8f9fafbfcfdfeff','hex');
const unsignedPlanes=[
  -1,-0.9921875,-0.984375,-0.9765625,-0.96875,-0.9609375,-0.953125,-0.9453125,-0.9375,-0.9296875,-0.921875,-0.9140625,-0.90625,-0.8984375,-0.890625,-0.8828125,
  -0.875,-0.8671875,-0.859375,-0.8515625,-0.84375,-0.8359375,-0.828125,-0.8203125,-0.8125,-0.8046875,-0.796875,-0.7890625,-0.78125,-0.7734375,-0.765625,-0.7578125,
  -0.75,-0.7421875,-0.734375,-0.7265625,-0.71875,-0.7109375,-0.703125,-0.6953125,-0.6875,-0.6796875,-0.671875,-0.6640625,-0.65625,-0.6484375,-0.640625,-0.6328125,
  -0.625,-0.6171875,-0.609375,-0.6015625,-0.59375,-0.5859375,-0.578125,-0.5703125,-0.5625,-0.5546875,-0.546875,-0.5390625,-0.53125,-0.5234375,-0.515625,-0.5078125,
  -0.5,-0.4921875,-0.484375,-0.4765625,-0.46875,-0.4609375,-0.453125,-0.4453125,-0.4375,-0.4296875,-0.421875,-0.4140625,-0.40625,-0.3984375,-0.390625,-0.3828125,
  -0.375,-0.3671875,-0.359375,-0.3515625,-0.34375,-0.3359375,-0.328125,-0.3203125,-0.3125,-0.3046875,-0.296875,-0.2890625,-0.28125,-0.2734375,-0.265625,-0.2578125,
  -0.25,-0.2421875,-0.234375,-0.2265625,-0.21875,-0.2109375,-0.203125,-0.1953125,-0.1875,-0.1796875,-0.171875,-0.1640625,-0.15625,-0.1484375,-0.140625,-0.1328125,
  -0.125,-0.1171875,-0.109375,-0.1015625,-0.09375,-0.0859375,-0.078125,-0.0703125,-0.0625,-0.0546875,-0.046875,-0.0390625,-0.03125,-0.0234375,-0.015625,-0.0078125,
  0,0.0078125,0.015625,0.0234375,0.03125,0.0390625,0.046875,0.0546875,0.0625,0.0703125,0.078125,0.0859375,0.09375,0.1015625,0.109375,0.1171875,
  0.125,0.1328125,0.140625,0.1484375,0.15625,0.1640625,0.171875,0.1796875,0.1875,0.1953125,0.203125,0.2109375,0.21875,0.2265625,0.234375,0.2421875,
  0.25,0.2578125,0.265625,0.2734375,0.28125,0.2890625,0.296875,0.3046875,0.3125,0.3203125,0.328125,0.3359375,0.34375,0.3515625,0.359375,0.3671875,
  0.375,0.3828125,0.390625,0.3984375,0.40625,0.4140625,0.421875,0.4296875,0.4375,0.4453125,0.453125,0.4609375,0.46875,0.4765625,0.484375,0.4921875,
  0.5,0.5078125,0.515625,0.5234375,0.53125,0.5390625,0.546875,0.5546875,0.5625,0.5703125,0.578125,0.5859375,0.59375,0.6015625,0.609375,0.6171875,
  0.625,0.6328125,0.640625,0.6484375,0.65625,0.6640625,0.671875,0.6796875,0.6875,0.6953125,0.703125,0.7109375,0.71875,0.7265625,0.734375,0.7421875,
  0.75,0.7578125,0.765625,0.7734375,0.78125,0.7890625,0.796875,0.8046875,0.8125,0.8203125,0.828125,0.8359375,0.84375,0.8515625,0.859375,0.8671875,
  0.875,0.8828125,0.890625,0.8984375,0.90625,0.9140625,0.921875,0.9296875,0.9375,0.9453125,0.953125,0.9609375,0.96875,0.9765625,0.984375,0.9921875
];

function consumerCodes(){const ac=fakeAudioContext(),memory=new ArrayBuffer(1<<20),ctx={getMemory:()=>memory,_audioCtx:ac,sharedAudio:{audioClockMs:()=>0}},h=require('../lib/host-imports').createHostImports(ctx).host;try{const id=ctx._voices.open(8000,1,8),data=Buffer.concat([Buffer.alloc(3,0xcc),unsignedBytes]);ctx._voices.writeStream(id,3,256,data);const b=ac.buffers.at(-1);assert.equal(b.numberOfChannels,1);assert.equal(b.length,256);assert.deepEqual([...b.getChannelData(0)],unsignedPlanes);assert.equal(h.audio_mixer_get_peak(1),32767);ctx._voices.close(id);}finally{ctx.stopAudio();}}
if(require.main===module)suite();


'use strict';
// CC0 authored synthetic IT data. No game inputs or retained-run dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const decoder=require('../lib/it-sample-decoder'),renderer=require('../lib/it-renderer');
const raw=require('./test-it-raw16-mono-6056.cjs'),old=require('./test-it-uncompressed-sample-6044.cjs'),{cell}=require('./test-it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const bad=(fn,code)=>assert.throws(fn,e=>!code||e.code===code);
const pcmBytes=x=>Buffer.from(x.pcm.buffer,x.pcm.byteOffset,x.pcm.byteLength);
function equalPCM(actual,expected){assert.equal(actual.length,expected.length);for(let i=0;i<expected.length;i++)assert.equal(actual[i],expected[i],'PCM frame '+i);}
function same(a,b){assert.deepEqual(pcmBytes(a),pcmBytes(b));assert.deepEqual(plain(a),plain(b));}
// Token packer knows only literal bit counts/values; no width parser or delta math.
function block(tokens,pad=0){const bits=tokens.reduce((n,[v,w])=>n+w,0),b=Buffer.alloc(2+Math.ceil(bits/8)+pad,0);b.writeUInt16LE(b.length-2);let p=0;for(const [v,w]of tokens)for(let k=0;k<w;k++,p++)if(v&2**k)b[2+(p>>>3)]|=1<<(p&7);return b;}
function compressed(pcm){const out=[];for(let i=0;i<pcm.length;i+=16384){let last=0;const t=[];for(const value of pcm.slice(i,i+16384)){t.push([(value-last+65536)&65535,17]);last=value;}out.push(block(t));}return Buffer.concat(out);}
function literal(pcm=raw.words,o={}){const base=raw.literal([{pcm}],o),h=196,p=base.readUInt32LE(h+72),payload=o.payload??compressed(pcm),b=Buffer.concat([base.subarray(0,p),payload]);b[h+18]|=8;return b;}
function wave(n=1024){return Array.from({length:n},(_,i)=>((i*1777+(i%7)*7919+32768)&65535)-32768);}
function moduleBytes(o={},compress=true){const specs=o.samples||[{pcm:wave(),loop:[100,900,true],sustain:[200,700,true]},{pcm:wave(777),loop:[1,700]}],b=raw.moduleBytes({...o,literal16:true,samples:specs}),d=decoder.loadITSampleTable(b),start=Math.min(...d.samples.map(s=>s.dataOffset)),prefix=Buffer.from(b.subarray(0,start)),chunks=[];let pos=start;
 d.samples.forEach(s=>{const bytes=compress?compressed(Array.from(s.pcm)):Buffer.from(b.subarray(s.dataOffset,s.endOffset));prefix[s.headerOffset+18]=(s.flags&~8)|(compress?8:0);prefix.writeUInt32LE(pos,s.headerOffset+72);chunks.push(bytes);pos+=bytes.length;});return Buffer.concat([prefix,...chunks]);}
// Control bytes are independent literal tables. All from/to width combinations,
// plus both boundaries around each reserved interval, detect threshold errors.
const lower=[0,0,0,0,0,0,0,56,120,248,504,1016,2040,4088,8184,16376,32760];
function change(from,to){const sel=to-(to>from?1:0);if(from<7)return [[2**(from-1),from],[sel-1,4]];if(from<17)return [[lower[from]+sel-1,from]];return [[65536+to-1,17]];}
function widthVectors(){const out=[];
 for(let from=1;from<=17;from++)for(let to=1;to<=17;to++)if(from!==to){const tokens=[...change(17,from),[0,from],...change(from,to),[0,to]];out.push({name:`width ${from}->${to}`,bytes:block(tokens),pcm:[0,0]});}
 for(let w=2;w<=17;w++){const t=[...change(17,w)],steps=w<=6?[2**(w-1)-1,-(2**(w-1)-1)]:w<=16?[lower[w]-1,-lower[w]]:[32767,-32768];let sum=0;const pcm=[];for(const step of steps){t.push([step<0?2**Math.min(w,16)+step:step,w]);sum=(sum+step+65536)&65535;pcm.push(sum>=32768?sum-65536:sum);}out.push({name:'signed boundary '+w,bytes:block(t,3),pcm});}
 // High control bits above low byte must be ignored, as in itsex/it2play.
 out.push({name:'17-bit low byte control',bytes:block([[0x1ff00,17],[0,1]]),pcm:[0]});
 return out;}
function resetVector(){return Buffer.concat([block([[123,17],...change(17,1),...Array.from({length:16383},()=>[0,1])],5),block([[65535,17],[2,17]],4)]);}
function decodeSuite(d=decoder){const dec=(b,n,o={})=>d.decodeIT214(b,n,{bits:16,...o});
 for(const f of widthVectors()){const r=dec(f.bytes,f.pcm.length);assert.deepEqual(Array.from(r.pcm),f.pcm,f.name);assert(r.pcm instanceof Int16Array);assert.equal(r.endOffset,f.bytes.length);}
 for(const pcm of [[],[0],[1],raw.words,Array.from({length:65536},(_,i)=>i-32768),wave(16383),wave(16384),wave(16385)]){
  const b=compressed(pcm),r=dec(b,pcm.length);equalPCM(r.pcm,pcm);assert.equal(r.frames,pcm.length);assert.equal(r.pcm.byteLength,2*pcm.length);assert.equal(r.bytesRead,b.length);assert.equal(r.blocks.length,Math.ceil(pcm.length/16384));assert.equal(r.work,pcm.length*19+16*r.blocks.length);
  assert.equal(dec(b,pcm.length,{maxWork:r.work,maxSampleBytes:pcm.length*2,maxDecodedBytes:pcm.length*2}).work,r.work);
  if(pcm.length){bad(()=>dec(b,pcm.length,{maxWork:r.work-1}),'LIMIT');bad(()=>dec(b,pcm.length,{maxSampleBytes:pcm.length*2-1}),'LIMIT');bad(()=>dec(b.subarray(0,-1),pcm.length),'TRUNCATED');}
  const guard=Buffer.concat([Buffer.alloc(3,0xa7),b,Buffer.alloc(5,0x66)]);assert.deepEqual(Array.from(dec(guard.subarray(3,-5),pcm.length).pcm),pcm);assert.deepEqual(Array.from(dec(guard,pcm.length,{offset:3,endOffset:guard.length-5}).pcm),pcm);
 }
 const r=dec(resetVector(),16386);assert(r.pcm.subarray(0,16384).every(x=>x===123));assert.deepEqual(Array.from(r.pcm.subarray(16384)),[-1,1]);assert.equal(r.blocks[0].frames,16384);assert.equal(r.blocks[1].firstFrame,16384);assert.equal(r.endOffset,resetVector().length);
 for(const [b,n,c]of [[Buffer.alloc(0),1,'TRUNCATED'],[Buffer.from([1]),1,'TRUNCATED'],[Buffer.alloc(2),1,'INVALID'],[Buffer.from([1,0,0,0,0,0]),1,'TRUNCATED'],[block([[65553,17]]),1,'INVALID'],[block([[0x100ff,17]]),1,'INVALID'],[block([[65541,17],[32,6]]),1,'TRUNCATED']])bad(()=>dec(b,n),c);
 const full=compressed(raw.words);for(let n=0;n<full.length;n++)bad(()=>dec(full.subarray(0,n),raw.words.length),'TRUNCATED');
 const control=block(Array.from({length:10000},()=>[65552,17]));bad(()=>dec(control,1,{maxWork:100}),'LIMIT');bad(()=>dec(control,1),'TRUNCATED');
 const padded=block([[1,17]],65530);assert.equal(dec(padded,1).bytesRead,padded.length);bad(()=>dec(padded.subarray(0,-1),1),'TRUNCATED');
 bad(()=>dec(full,raw.words.length,{maxInputBytes:full.length-1}),'LIMIT');bad(()=>dec(full,raw.words.length,{maxFrames:raw.words.length-1}),'LIMIT');bad(()=>dec(full,1,{endOffset:full.length+1}),'TRUNCATED');bad(()=>dec(full,1,{bits:24}),'UNSUPPORTED');
 bad(()=>dec(new Uint8Array(new SharedArrayBuffer(full.length)),1),'UNSUPPORTED');for(const n of [-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])bad(()=>dec(full,n),'INVALID');bad(()=>dec(full,0xffffffff),'LIMIT');
}
function tableSuite(d=decoder){const load=(b,o)=>d.loadITSampleTable(b,o);
 for(const pcm of [[],[0],raw.words,Array.from({length:65536},(_,i)=>i-32768),wave(16385)])for(const offset of [undefined,4095]){
  const b=literal(pcm,{offset}),r=load(b),s=r.samples[0],orig=Buffer.from(b);assert(s.pcm instanceof Int16Array);equalPCM(s.pcm,pcm);assert.equal(s.frames,pcm.length);assert.equal(s.length,pcm.length);assert.equal(s.bits,16);assert.equal(s.compressed,true);assert.equal(s.bytesRead,compressed(pcm).length);assert.equal(s.endOffset,b.length);assert.equal(r.work,276+pcm.length*19+16*s.blocks.length);
  const g=Buffer.concat([Buffer.alloc(7,0x55),b,Buffer.alloc(5,0x66)]);assert.deepEqual(Array.from(load(g.subarray(7,-5)).samples[0].pcm),pcm);
  if(pcm.length){b[s.dataOffset+2]^=255;equalPCM(s.pcm,pcm);s.pcm.fill(0);assert.notDeepEqual(b,orig);bad(()=>load(orig,{maxDecodedBytes:2*pcm.length-1}),'LIMIT');bad(()=>load(orig,{maxTotalFrames:pcm.length-1}),'LIMIT');bad(()=>load(orig,{maxWork:r.work-1}),'LIMIT');}
 }
 const edit=fn=>{const b=literal();fn(b,196);return load(b);};
 for(const f of [13,15])bad(()=>edit((b,h)=>(b[h+18]=f,b[h+46]=0)),'UNSUPPORTED');for(const c of [0,2,3,4,8,9,16,255])bad(()=>edit((b,h)=>b[h+46]=c),'UNSUPPORTED');
 assert.equal(edit(b=>b.writeUInt16LE(0x215,42)).totalFrames,raw.words.length);
 for(const p of [0,192,196,275])bad(()=>edit((b,h)=>b.writeUInt32LE(p,h+72)),'INVALID');bad(()=>edit((b,h)=>b.writeUInt32LE(0xffffffff,h+72)),'TRUNCATED');bad(()=>edit((b,h)=>b.writeUInt32LE(0xffffffff,h+48)),'LIMIT');
 const b=raw.literal([{pcm:[1,2]},{pcm:[3,4]}]),p=360,pay=compressed(raw.words),alias=Buffer.concat([b.subarray(0,p),pay]);for(const h of [200,280]){alias[h+18]=11;alias.writeUInt32LE(raw.words.length,h+48);alias.writeUInt32LE(p,h+72);}let r=load(alias);assert.deepEqual(Array.from(r.samples[0].pcm),raw.words);assert.deepEqual(Array.from(r.samples[1].pcm),raw.words);r.samples[0].pcm.fill(0);assert.deepEqual(Array.from(r.samples[1].pcm),raw.words);
 bad(()=>load(alias,{maxDecodedBytes:raw.words.length*4-1}),'LIMIT');bad(()=>load(alias,{maxTotalFrames:raw.words.length*2-1}),'LIMIT');
 const interior=Buffer.from(alias);interior.writeUInt32LE(p+2,352);bad(()=>load(interior),'TRUNCATED');
 // Preflight ALL compressed16 extents and caps before any output allocation.
 let allocations=0;class Count16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}
 const c={Uint8Array,Int8Array,Int16Array:Count16,DataView,SharedArrayBuffer};vm.runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),c);
 const malformed=Buffer.from(alias);malformed.writeUInt32LE(alias.length-1,352);
 for(const [bytes,opts,code]of [[malformed,{},'TRUNCATED'],[alias,{maxDecodedBytes:1},'LIMIT'],[alias,{maxWork:1},'LIMIT']]){bad(()=>c.ITSampleDecoder.loadITSampleTable(bytes,opts),code);assert.equal(allocations,0);}
 const shared=new Uint8Array(new SharedArrayBuffer(alias.length));shared.set(alias);bad(()=>load(shared),'UNSUPPORTED');
 const empty=literal([]);empty.writeUInt32LE(0xffffffff,268);assert.equal(load(empty).samples[0].pcm.byteLength,0);
 const n=4*1024*1024,zeroBlock=block([...change(17,1),...Array.from({length:16384},()=>[0,1])]),zeros=Buffer.concat(Array.from({length:256},()=>zeroBlock)),huge=literal([],{payload:zeros});huge.writeUInt32LE(n,244);const z=load(huge);assert.equal(z.samples[0].pcm.length,n);assert(z.samples[0].pcm.every(x=>x===0));bad(()=>load(huge,{maxSampleBytes:n*2-1}),'LIMIT');bad(()=>load(huge,{maxFrames:n-1}),'LIMIT');
}
function encodingSuite(api=renderer){const key=(n=60)=>cell(null,null,n,1,64),songs=[
 {c5:[8363,11025],samples:[{pcm:wave(1024),loop:[1,900],sustain:[20,700]},{pcm:wave(777),loop:[1,700,true]}],rows:[[key()],[key(72)],[cell(null,null,255)],[cell(3,0)]]},
 {samples:[{pcm:wave(13),loop:null},{pcm:wave(7),loop:null}],rows:[[key()],[key(72)],[cell(3,0)]]},
 ...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key()],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
 {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],rows:[[key()],[key(64)],[cell(24,255)],[cell(19,0)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[key(62)],[cell(2,0)]]},
 {vibrato:[[1,64,64,3]],rows:[[cell(15,1,60,1,64)],[cell(15,2)],[cell(15,0,67,1,64)],[cell(null,null,255)],[key()],[cell(2,0)]]},
 {samples:[{pcm:wave(66000),loop:null},{pcm:wave(777),loop:[1,700]}],rows:[[cell(19,0xa1)],[cell(15,1,60,1,64)],[cell(19,0xa0)],[cell(15,0,67,1,64)],[cell(3,0)]]}
 ];
 for(const o of songs)for(const ramp of [false,true]){const b=moduleBytes(o),x=api.createRenderer(b,8000,{repeat:1,ramp}),y=api.createRenderer(moduleBytes(o,false),8000,{repeat:1,ramp});for(const n of [0,1,158,1,321,7,93,480,640,1234]){same(x.render(n),y.render(n));assert.deepEqual(plain(x.getState()),plain(y.getState()));}
 const one=api.createRenderer(b,8000,{repeat:1,ramp}),parts=api.createRenderer(b,8000,{repeat:1,ramp}),all=one.render(1701),p=[],events=[],ended=[];for(const n of [0,1,159,321,0,7,93,480,640]){const r=parts.render(n);p.push(...r.pcm);events.push(...r.events);ended.push(...r.ended);}assert.deepEqual(p,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ended),plain(all.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));
 x.reset();y.reset();const replay=x.render(1701);same(replay,y.render(1701));x.stop();y.stop();x.reset();y.reset();const restart=x.render(1701);same(restart,y.render(1701));assert.deepEqual(pcmBytes(restart),pcmBytes(replay));
 const player=require('../lib/it-bass-player'),a=player.create(b,8000,4);player.pull(a,961);const q={...a,bytes:new Uint8Array(a.bytes)};assert.deepEqual(player.pull(a,997),player.pull(q,997));assert.deepEqual(plain(player.inspect(a)),plain(player.inspect(q)));player.dispose(a);player.dispose(q);for(const r of [x,y,one,parts])r.dispose();
 }
 const b=moduleBytes({channelPan:0,samples:[{pcm:raw.words,loop:null},{pcm:[0],loop:null}],rows:[[key()]]}),r=api.createRenderer(b,8000);assert.deepEqual(Array.from(r.render(raw.words.length).pcm),raw.words.flatMap(x=>[x/32768,0]));r.dispose();
}
function mutants(){const source=fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),list=[
 ['admission','(s.bits !== 8 && s.bits !== 16)','(s.bits !== 8 && (s.bits !== 16 || s.compressed))'],
 ['sign','const signedWidth16 = Math.min(width16, 16);','const signedWidth16 = 17;'],
 ['threshold','- 8;\n          if (value >= lower16','- 7;\n          if (value >= lower16'],
 ['17 control','next16 = (value & 255) + 1;','next16 = (value & 255) + 2;'],
 ['wrap','delta16 = (delta16 + step16) << 16 >> 16;','delta16 = Math.max(-32768,Math.min(32767,delta16+step16));'],
 ['reset','width16 = 17, delta16 = 0','width16 = 17, delta16 = written16 ? pcm[written16-1] : 0'],
 ['double delta','pcm[written16++] = delta16;','pcm[written16] = delta16 + (written16 ? pcm[written16-1] : 0); written16++;'],
 ['cross block read','n > size * 8 - bit16','n > (end - payload) * 8 - bit16'],
 ['work','charge(work, bytes);\n    const pcm = new Int16Array','/* lost copy budget */\n    const pcm = new Int16Array'],
 ['byte cap','decodedBytes += bytes;','decodedBytes += s.length;'],
 ['block frames','written16 + 0x4000','written16 + 0x4001'],
 ['width selector','next16 = read16(4) + 1;','next16 = read16(3) + 1;']
 ];for(const [name,from,to]of list){assert(source.includes(from),name+' anchor');const c={Uint8Array,Int8Array,Int16Array,DataView,SharedArrayBuffer};vm.runInNewContext(source.replace(from,to),c);assert.throws(()=>{decodeSuite(c.ITSampleDecoder);tableSuite(c.ITSampleDecoder);},undefined,name+' RED');console.log('RED expected '+name);}}
async function publicSuite(module){const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
 const o={nna:[1,1],random:[13,13],swing:[50,50],pps:[8,0],rows:[[cell(15,1,60,1,64)],[cell(24,255,64,1,64)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[cell(2,0)]]};
 for(const flags of [4,0x204]){const a=fixture(module),b=moduleBytes(o),rawb=moduleBytes(o,false);try{a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(b.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7,0xa7),b,Buffer.alloc(9,0x66)]));a.put(path,Buffer.from('C:\\compressed6072.it\0'));a.vfs.files.set('c:\\compressed6072.it',{data:Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]),attrs:32});const h=a.call('BASS_MusicLoad',[1,data,7,0,b.length,flags,8000]),fh=a.call('BASS_MusicLoad',[0,path,7,0,b.length,flags,8000]);assert.equal(h>>>24,0xb3);assert.equal(fh>>>24,0xb3);
 const p=player.create(rawb,8000,flags);let expected;try{expected=Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}let at=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);const state=plain(player.inspect(a.music().records.get(h)));at=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);assert.deepEqual(plain(player.inspect(a.music().records.get(fh))),state);a.call('BASS_MusicFree',[fh]);a.put(data,Buffer.alloc(b.length+16));at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);
 const live=player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended);assert(live.some(v=>v.foreground));assert(live.some(v=>!v.foreground));
 const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms,n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=ms;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);const s=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(s.frame,0);assert.equal(s.voice,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(s.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}}
 // Literal non8 low bits/endpoints and finite C00 tick/drain, independent of raw renderer.
 const a=fixture(module),b=moduleBytes({channelPan:0,samples:[{pcm:raw.words,loop:null},{pcm:[0],loop:null}],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]});try{a.call('BASS_Init',[-1,8000,0,0,0]);const ptr=a.alloc(b.length);a.put(ptr,b);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,b.length,0,8000]);assert.equal(h>>>24,0xb3);a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(Array.from({length:raw.words.length},(_,i)=>[pcm.readInt16LE(i*4),pcm.readInt16LE(i*4+2)]),raw.words.map(x=>[Math.trunc(x/2)||0,0]));a.tick(2000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_MusicFree',[h]);a.call('BASS_Free');}finally{a.close();}
 console.log('PASS checked PE public compressed16 memory/file/privateinput/submittedPCM/snapshot/restart/stopfree/literal endpoints/C00 drain');}
function main(){decodeSuite();tableSuite();encodingSuite();const b=raw.browser();decodeSuite(b.decoder);tableSuite(b.decoder);encodingSuite(b.renderer);mutants();console.log('PASS IT214 signed16 mono all65536 words/widths/caps/UMD/renderer/lifecycle');}
if(require.main===module)main();module.exports={block,compressed,literal,moduleBytes,wave,widthVectors,resetVector,decodeSuite,tableSuite,encodingSuite,publicSuite};

'use strict';
// Optional physical storage of ORIGINAL gzip members. WARP and gzip transport
// identities remain unchanged. The dictionary is an authenticated raw WASNAP,
// used only as opaque bytes; it grants no state or synchronization authority.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib');
const {Readable}=require('node:stream');
// Ordinary gzip uses only the standalone magic/stream readers below.
// Load repository snapshot decoders only when a dictionary is actually used.
const phaseStorage=()=>require('../../lib/snapshot/phase-storage');
const snapshotFormat=()=>require('../../lib/snapshot/format');
const S=require('./byte-spans.cjs');
const {asOutputBudget}=require('./output-budget.cjs');
const MAGIC=Buffer.from('WGSP0001'),LIMIT=2*1024*1024,HEADER=16384;
const check=(v,m)=>{if(!v)throw Error('snapshot gzip store: '+m);};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const contexts=new WeakMap();
function descriptor(pin,tag,id){
 check(pin&&Number.isSafeInteger(pin.bytes)&&pin.bytes>=8&&pin.bytes<=2*S.MAX_DICTIONARY,'encoded dictionary bound');
 phaseStorage().verified(pin);const fd=fs.openSync(pin.path,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const b=Buffer.alloc(8);check(fs.readSync(fd,b,0,8,0)===8&&b.toString('latin1',0,4)==='WSNP'&&b.readUInt32LE(4)===1,'raw version1 dictionary required; no envelope chains');
  // Bound every allocation BEFORE the maintained decoder authenticates all
  // chunks. This is framing only; it never substitutes for its SHA checks.
  let at=8,total=0,chunks=0;
  for(;;){
   check(at<=pin.bytes-36,'dictionary framing');const prefix=readAt(fd,8,at);
   if(prefix.toString('latin1',0,4)==='WEND'){check(at+36===pin.bytes,'dictionary trailer');break;}
   check(++chunks<=256,'dictionary chunk count');const n=prefix.readUInt32LE(4);check(n<=4096&&at+60+n<=pin.bytes-36,'dictionary chunk header');
   const header=readAt(fd,20,at+8+n),raw=header.readUInt32LE(4)+header.readUInt32LE(8)*2**32,stored=header.readUInt32LE(12)+header.readUInt32LE(16)*2**32;
   check(Number.isSafeInteger(raw)&&raw<=S.MAX_DICTIONARY&&Number.isSafeInteger(stored)&&stored<=pin.bytes-at-60-n,'dictionary chunk bound');total+=raw;check(total<=2*S.MAX_DICTIONARY,'decoded dictionary total bound');at+=60+n+stored;
  }
 }finally{fs.closeSync(fd);}
 const rows=snapshotFormat().readSnapshot(pin.path).filter(c=>c.tag===tag&&c.id===id);check(rows.length===1,'unique dictionary chunk');phaseStorage().verified(pin);
 const bytes=rows[0].data;return{bytes,chunk:{tag,id,bytes:bytes.length,sha256:sha(bytes)}};
}
function dictionary(base,{tag='MEMM',id=''}={}){
 const pin=structuredClone(base),d=descriptor(pin,tag,id),token=Object.freeze({base:Object.freeze(pin),chunk:Object.freeze(d.chunk)});
 contexts.set(token,{bytes:d.bytes,index:S.indexDictionary(d.bytes)});return token;
}
function writeAll(fd,b,budget,file){
 const disk=fs.statfsSync(path.dirname(file));check(disk.bavail*disk.bsize-b.length-4096>=1500000000,'disk floor');
 if(budget)budget.reserve(b.length);let at=0;while(at<b.length){const n=fs.writeSync(fd,b,at,b.length-at);check(n>0,'short write');at+=n;}
}
class Writer{
 constructor(file,token,{outputBudget}={}){
  const context=contexts.get(token);check(context,'private dictionary context');phaseStorage().verified(token.base);
  this.file=file;this.token=token;this.context=context;this.budget=asOutputBudget(outputBudget);this.closed=false;
  this.members=0;this.rawBytes=0;this.gzipBytes=0;this.physicalBytes=0;this.raw=crypto.createHash('sha256');this.gzip=crypto.createHash('sha256');
  const header=Buffer.from(JSON.stringify({schema:1,kind:'exact-snapshot-gzip-members',base:token.base,chunk:token.chunk,gzip:{level:9,zlib:process.versions.zlib}}));
  check(header.length<=HEADER,'header bound');const prefix=Buffer.alloc(12);MAGIC.copy(prefix);prefix.writeUInt32LE(header.length,8);
  this.fd=fs.openSync(file,'wx',0o600);
  try{this.append(Buffer.concat([prefix,header]));}catch(e){this.abort();throw e;}
 }
 append(b){writeAll(this.fd,b,this.budget,this.file);this.physicalBytes+=b.length;}
 member(raw,gzip){
  check(!this.closed&&Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=S.MAX_TARGET,'open bounded member');
  check(Buffer.isBuffer(gzip)&&z.gzipSync(raw,{level:9}).equals(gzip),'original deterministic gzip member');
  const e=S.encode(raw,this.context.index),recovered=S.decode(e.manifest,e.packed,this.context.bytes);
  check(recovered.equals(raw)&&z.gzipSync(recovered,{level:9}).equals(gzip),'EVERY raw AND original gzip byte');
  const metadata=z.gzipSync(Buffer.from(JSON.stringify({manifest:e.manifest,originalGzip:{bytes:gzip.length,sha256:sha(gzip)}})),{level:9});
  check(metadata.length>0&&metadata.length<=LIMIT&&e.packed.length<=LIMIT,'frame bound');
  const prefix=Buffer.alloc(8);prefix.writeUInt32LE(metadata.length);prefix.writeUInt32LE(e.packed.length,4);
  this.append(Buffer.concat([prefix,metadata,e.packed]));this.members++;this.rawBytes+=raw.length;this.gzipBytes+=gzip.length;this.raw.update(raw);this.gzip.update(gzip);
 }
 close(){
  check(!this.closed&&this.members>0,'nonempty open store');phaseStorage().verified(this.token.base);
  const proof={members:this.members,rawBytes:this.rawBytes,gzipBytes:this.gzipBytes,rawSHA256:this.raw.digest('hex'),gzipSHA256:this.gzip.digest('hex')};
  const footer=Buffer.from(JSON.stringify(proof)),prefix=Buffer.alloc(12);prefix.writeUInt32LE(footer.length,8);
  this.append(Buffer.concat([prefix,footer]));fs.fsyncSync(this.fd);fs.closeSync(this.fd);this.closed=true;
  return{...proof,physicalBytes:this.physicalBytes,storage:'exact-snapshot-gzip-members'};
 }
 abort(){if(!this.closed){try{fs.closeSync(this.fd);}finally{this.closed=true;}}}
}
function readAt(fd,n,position){const b=Buffer.alloc(n);let at=0;while(at<n){const got=fs.readSync(fd,b,at,n-at,position+at);check(got>0,'truncated store');at+=got;}return b;}
function isStored(file){const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);try{check(fs.fstatSync(fd).isFile(),'regular store');const b=Buffer.alloc(8);return fs.readSync(fd,b,0,8,0)===8&&b.equals(MAGIC);}finally{fs.closeSync(fd);}}
function* members(file){
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const st=fs.fstatSync(fd);check(st.isFile(),'regular store');let at=0;
  const take=n=>{check(Number.isSafeInteger(n)&&n>=0&&n<=LIMIT&&n<=st.size-at,'bounded store read');const b=readAt(fd,n,at);at+=n;return b;};
  const prefix=take(12);check(prefix.subarray(0,8).equals(MAGIC),'store magic');const n=prefix.readUInt32LE(8);check(n>0&&n<=HEADER,'header bound');
  const header=JSON.parse(take(n));check(header.schema===1&&header.kind==='exact-snapshot-gzip-members'&&header.gzip?.level===9&&header.gzip.zlib===process.versions.zlib,'format or exact gzip compressor version');
  const d=descriptor(header.base,header.chunk?.tag,header.chunk?.id);check(JSON.stringify(d.chunk)===JSON.stringify(header.chunk),'decoded dictionary identity');
  let count=0,rawBytes=0,gzipBytes=0;const rawHash=crypto.createHash('sha256'),gzipHash=crypto.createHash('sha256');
  for(;;){
   const lengths=take(8),a=lengths.readUInt32LE(0),b=lengths.readUInt32LE(4);
   if(a===0&&b===0){const length=take(4).readUInt32LE(0);check(length>0&&length<=HEADER,'footer bound');const footer=JSON.parse(take(length));
    check(at===st.size&&JSON.stringify(footer)===JSON.stringify({members:count,rawBytes,gzipBytes,rawSHA256:rawHash.digest('hex'),gzipSHA256:gzipHash.digest('hex')}),'complete original transport identity');phaseStorage().verified(header.base);return;
   }
   check(a>0&&a<=LIMIT&&b>0&&b<=LIMIT,'frame bound');
   const meta=JSON.parse(z.gunzipSync(take(a),{maxOutputLength:LIMIT})),packed=take(b);
   const raw=S.decode(meta.manifest,packed,d.bytes),gzip=z.gzipSync(raw,{level:9});
   check(gzip.length===meta.originalGzip?.bytes&&sha(gzip)===meta.originalGzip.sha256,'complete original gzip member identity');
   count++;check(count<=100000,'member count');rawBytes+=raw.length;gzipBytes+=gzip.length;check(Number.isSafeInteger(rawBytes)&&Number.isSafeInteger(gzipBytes),'transport bound');rawHash.update(raw);gzipHash.update(gzip);yield gzip;
  }
 }finally{fs.closeSync(fd);}
}
function stream(file){return isStored(file)?Readable.from(members(file)):fs.createReadStream(file,{highWaterMark:1024*1024});}
function readPacked(file,bytes){
 check(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=512*1024*1024,'packed allocation bound');
 const chunks=[];let total=0;for(const b of members(file)){total+=b.length;check(total<=bytes,'packed size');chunks.push(b);}
 check(total===bytes,'packed size');return Buffer.concat(chunks,total);
}
module.exports={dictionary,Writer,members,isStored,stream,readPacked,MAGIC};

'use strict';
// Storage framing only. The decompressed JSON remains the complete proof;
// neither a digest nor a selected state vector replaces any original field.
const fs=require('node:fs'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {Transform}=require('node:stream'),{pipeline}=require('node:stream/promises');
const MAX_PLAIN=32*1024*1024,MAX_STORED=8*1024*1024,CHUNK=32768;
const check=(v,m)=>{if(!v)throw Error('perf proof storage: '+m);};
function limits(o={}){
 const plain=o.maxPlainBytes??MAX_PLAIN,stored=o.maxStoredBytes??MAX_STORED,floor=o.minimumFreeBytes??1500000000;
 check(Number.isSafeInteger(plain)&&plain>0&&plain<=MAX_PLAIN,'plain cap');
 check(Number.isSafeInteger(stored)&&stored>0&&stored<=MAX_STORED,'stored cap');
 check(Number.isSafeInteger(floor)&&floor>=1500000000,'disk floor');return {plain,stored,floor};
}
function free(file,n,floor){const s=fs.statfsSync(require('node:path').dirname(file));check(s.bavail*s.bsize-n>=floor,'disk floor');}
// JSON.stringify-compatible for the JSON data proofs accept. Refuse values
// that would disappear/change silently (undefined, functions, nonfinite, etc.).
function* tokens(v,seen=new Set()){
 if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'){
  check(typeof v!=='number'||Number.isFinite(v),'finite JSON number');yield JSON.stringify(v);return;
 }
 check(v&&typeof v==='object'&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype),'plain JSON value');
 check(!seen.has(v),'cyclic JSON');seen.add(v);
 const array=Array.isArray(v);yield array?'[':'{';let first=true;
 for(const k of array?v.keys():Object.keys(v)){
  if(!first)yield ',';first=false;if(!array){yield JSON.stringify(k);yield ':';}
  yield* tokens(v[k],seen);
 }yield array?']':'}';seen.delete(v);
}
function write(file,value,options){
 const l=limits(options),fd=fs.openSync(file,'wx');let plain=0,stored=0,pending=[],length=0;
 const hash=crypto.createHash('sha256');
 function flush(){if(!length)return;const b=Buffer.concat(pending,length);hash.update(b);
  const packed=zlib.gzipSync(b);check(stored+packed.length<=l.stored,'stored cap exceeded');free(file,packed.length,l.floor);
  fs.writeFileSync(fd,packed);stored+=packed.length;pending=[];length=0;}
 try{
  for(const token of tokens(value)){
   const b=Buffer.from(token);plain+=b.length;check(plain<=l.plain,'plain cap exceeded');
   for(let at=0;at<b.length;){const n=Math.min(CHUNK-length,b.length-at);pending.push(b.subarray(at,at+n));length+=n;at+=n;if(length===CHUNK)flush();}
  }plain++;check(plain<=l.plain,'plain cap exceeded');pending.push(Buffer.from('\n'));length++;flush();fs.fsyncSync(fd);
  return {plainBytes:plain,storedBytes:stored,plainSha256:hash.digest('hex')};
 }finally{fs.closeSync(fd);}
}
function read(file,options){
 const l=limits(options),s=fs.statSync(file);check(s.isFile()&&s.size<=(file.endsWith('.gz')?l.stored:l.plain),'stored/plain cap exceeded');
 const b=fs.readFileSync(file);
 return JSON.parse((file.endsWith('.gz')?zlib.gunzipSync(b,{maxOutputLength:l.plain}):b).toString('utf8'));
}
async function recover({source,destination,plainBytes,plainSha256,...options}){
 const l=limits(options);check(Number.isSafeInteger(plainBytes)&&plainBytes>0&&plainBytes<=l.plain&&/^[a-f0-9]{64}$/.test(plainSha256),'complete plain identity');
 check(fs.statSync(source).size<=l.stored,'stored cap exceeded');
 // Open NEW before starting any input; never truncate even on bad gzip/hash.
 const fd=fs.openSync(destination,'wx');let bytes=0;const hash=crypto.createHash('sha256');
 const guard=new Transform({transform(b,e,done){try{bytes+=b.length;check(bytes<=plainBytes,'recovery length cap');free(destination,b.length,l.floor);hash.update(b);done(null,b);}catch(err){done(err);}}});
 try{await pipeline(fs.createReadStream(source),zlib.createGunzip(),guard,fs.createWriteStream(destination,{fd,autoClose:false}));
  check(bytes===plainBytes&&hash.digest('hex')===plainSha256,'recovery identity');fs.fsyncSync(fd);
  return {bytes,sha256:plainSha256,eof:true,finish:true,fsync:true};
 }finally{try{fs.closeSync(fd);}catch(e){if(e.code!=='EBADF')throw e;}}
}
module.exports={write,read,recover,MAX_PLAIN,MAX_STORED};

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
function free(file,n,floor){const s=fs.statfsSync(require('node:path').dirname(file));check(s.bavail*s.bsize-Math.ceil(n/s.bsize)*s.bsize-s.bsize>=floor,'disk floor');}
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
 const l=limits(options);check(Number.isSafeInteger(plainBytes)&&plainBytes>=0&&plainBytes<=l.plain&&/^[a-f0-9]{64}$/.test(plainSha256),'complete plain identity');
 check(fs.statSync(source).size<=l.stored,'stored cap exceeded');
 // Open NEW before starting any input; never truncate even on bad gzip/hash.
 const fd=fs.openSync(destination,'wx');let bytes=0,complete=false;const hash=crypto.createHash('sha256');
 const guard=new Transform({transform(b,e,done){try{bytes+=b.length;check(bytes<=plainBytes,'recovery length cap');free(destination,b.length,l.floor);hash.update(b);done(null,b);}catch(err){done(err);}}});
 try{await pipeline(fs.createReadStream(source),zlib.createGunzip(),guard,fs.createWriteStream(destination,{fd,autoClose:false}));
  check(bytes===plainBytes&&hash.digest('hex')===plainSha256,'recovery identity');fs.fsyncSync(fd);
  complete=true;return {bytes,sha256:plainSha256,eof:true,finish:true,fsync:true};
 }finally{try{fs.closeSync(fd);}catch(e){if(e.code!=='EBADF')throw e;}if(!complete)fs.unlinkSync(destination);}
}
// Literal journals do not parse or reserialize their input. A complete receipt
// is returned only after close/fsync; abort never leaves an accepted artifact.
function journal(file,options={}){
 const l=limits(options);check(!fs.existsSync(file),'exclusive journal');
 const pending=file+'.partial',fd=fs.openSync(pending,'wx');
 const h=crypto.createHash('sha256'),packedHash=crypto.createHash('sha256');let plain=0,stored=0,state='open';
 function abort(){if(state!=='open')return;state='aborted';fs.closeSync(fd);fs.unlinkSync(pending);}
 return {
  append(bytes){check(state==='open','closed journal');try{
   check(typeof bytes==='string'||Buffer.isBuffer(bytes),'literal bytes');const b=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
   check(plain+b.length<=l.plain,'plain cap exceeded');
   for(let at=0;at<b.length;at+=CHUNK){const raw=b.subarray(at,at+CHUNK),packed=zlib.gzipSync(raw,{level:9});
    check(stored+packed.length<=l.stored,'stored cap exceeded');free(file,packed.length,l.floor);
    let n=0;while(n<packed.length){const count=fs.writeSync(fd,packed,n,packed.length-n);check(count>0,'short write');n+=count;}
    stored+=packed.length;packedHash.update(packed);h.update(raw);plain+=raw.length;
   }
  }catch(e){abort();throw e;}},
  close(){check(state==='open','closed journal');let linked=false;try{
   // An empty journal is a valid empty gzip stream.
   if(!plain){const b=zlib.gzipSync(Buffer.alloc(0));check(b.length<=l.stored,'stored cap exceeded');free(file,b.length,l.floor);fs.writeFileSync(fd,b);stored=b.length;packedHash.update(b);}
   fs.fsyncSync(fd);fs.closeSync(fd);state='closed';
   // link is exclusive even if another writer created the final name meanwhile.
   fs.linkSync(pending,file);linked=true;fs.unlinkSync(pending);
   const dir=fs.openSync(require('node:path').dirname(file),'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
   return {plainBytes:plain,storedBytes:stored,plainSha256:h.digest('hex'),storedSha256:packedHash.digest('hex'),finish:true,fsync:true};
  }catch(e){if(state==='open')abort();else if(fs.existsSync(pending))fs.unlinkSync(pending);if(linked)fs.unlinkSync(file);throw e;}},abort
 };
}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function context(c){check(c&&/^[a-f0-9]{40}$/.test(c.source)&&/^[a-f0-9]{64}$/.test(c.moduleSha256)&&Object.keys(c).length===2,'source/module identity');return c;}
function pin(p,max){check(p&&Number.isSafeInteger(p.bytes)&&p.bytes>=0&&p.bytes<=max&&/^[a-f0-9]{64}$/.test(p.sha256),'byte identity');return p;}
function baseBuffer(base,max){
 check(base&&require('node:path').isAbsolute(base.path)&&['raw','gzip'].includes(base.codec),'base reference');
 pin(base.encoded,base.codec==='raw'?max:MAX_PLAIN);pin(base.decoded,max);
 check(fs.lstatSync(base.path).isFile()&&fs.statSync(base.path).size===base.encoded.bytes,'base regular identity');
 const b=fs.readFileSync(base.path);check(sha(b)===base.encoded.sha256,'encoded base identity');
 const raw=base.codec==='gzip'?zlib.gunzipSync(b,{maxOutputLength:max}):b;
 check(raw.length===base.decoded.bytes&&sha(raw)===base.decoded.sha256,'decoded base identity');return raw;
}
// Opaque byte transport: equal fixed chunks refer to their exact retained base
// bytes; unequal chunks are stored verbatim in a gzip journal. No state field,
// trap text, global, FP bit or diagnostic is interpreted. One full recovery
// buffer is reused for verification and returned to the caller on restore.
function referencedBuffer(file,bytes,base,identity,options={}){
 context(identity);const max=options.maxBufferBytes??536870912;
 check(Number.isSafeInteger(max)&&max>0&&max<=536870912&&Buffer.isBuffer(bytes)&&bytes.length<=max,'buffer bound');
 const recovered=baseBuffer(base,max);check(recovered.length===bytes.length,'base length');
 const writer=journal(file,options),chunks=[];let receipt;
 try{
  for(let at=0;at<bytes.length;at+=CHUNK){const b=bytes.subarray(at,at+CHUNK);
   if(!b.equals(recovered.subarray(at,at+b.length))){writer.append(b);chunks.push({offset:at,bytes:b.length});}}
  receipt=writer.close();
  const manifest={schema:1,kind:'exact-buffer-reference',context:{...identity},base:structuredClone(base),
   original:{bytes:bytes.length,sha256:sha(bytes)},chunks,payload:{path:require('node:path').resolve(file),...receipt}};
  applyReference(manifest,recovered,identity,options);
  check(recovered.equals(bytes),'every original byte');return manifest;
 }catch(e){writer.abort();if(receipt)fs.unlinkSync(file);throw e;}
}
function applyReference(m,b,identity,options={}){
 context(identity);check(m?.schema===1&&m.kind==='exact-buffer-reference'&&
  m.context?.source===identity.source&&m.context?.moduleSha256===identity.moduleSha256,'source/module identity mismatch');
 pin(m.original,536870912);check(m.original.bytes===b.length,'original length');
 check(Array.isArray(m.chunks)&&m.chunks.length<=Math.ceil(b.length/CHUNK),'chunk count');
 const l=limits(options),p=m.payload;check(p&&p.finish===true&&p.fsync===true&&Number.isSafeInteger(p.plainBytes)&&p.plainBytes>=0&&p.plainBytes<=l.plain,'complete payload');
 check(fs.lstatSync(p.path).isFile()&&fs.statSync(p.path).size===p.storedBytes&&p.storedBytes<=l.stored,'payload bound');
 const packed=fs.readFileSync(p.path);check(sha(packed)===p.storedSha256,'packed payload identity');
 const raw=zlib.gunzipSync(packed,{maxOutputLength:Math.max(1,p.plainBytes)});
 check(raw.length===p.plainBytes&&sha(raw)===p.plainSha256,'payload identity');
 let at=0,last=-CHUNK;
 for(const r of m.chunks){check(Number.isSafeInteger(r.offset)&&r.offset>=0&&r.offset%CHUNK===0&&r.offset>last&&
   r.bytes===Math.min(CHUNK,b.length-r.offset)&&r.bytes>0&&at+r.bytes<=raw.length,'chunk order/bounds');
  raw.copy(b,r.offset,at,at+r.bytes);last=r.offset;at+=r.bytes;}
 check(at===raw.length&&sha(b)===m.original.sha256,'complete recovered identity');return b;
}
function restoreReference(m,identity,options={}){
 context(identity);check(m?.context?.source===identity.source&&m.context?.moduleSha256===identity.moduleSha256,'source/module identity mismatch');
 const max=options.maxBufferBytes??536870912;check(Number.isSafeInteger(max)&&max>0&&max<=536870912,'buffer bound');
 return applyReference(m,baseBuffer(m.base,max),identity,options);
}
module.exports={write,read,recover,journal,referencedBuffer,restoreReference,MAX_PLAIN,MAX_STORED};

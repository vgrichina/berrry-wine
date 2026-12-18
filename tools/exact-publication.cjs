'use strict';
// Exact literal publication. Gzip members are produced BEFORE admission or any
// destination open. Two passes bound disk by actual encoded bytes, even for
// irreducible input. No raw staging file and no field selection.
const fs=require('node:fs'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict'),path=require('node:path');
const CHUNK=16384,PLAIN=16777216,STORED=524288;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function* chunks(value){
 if(typeof value==='string'){
  for(let at=0;at<value.length;){let end=Math.min(value.length,at+4096);if(end<value.length&&/[\uD800-\uDBFF]/.test(value[end-1]))end--;yield Buffer.from(value.slice(at,end));at=end;}
 }else{assert(ArrayBuffer.isView(value));const b=Buffer.from(value.buffer,value.byteOffset,value.byteLength);for(let at=0;at<b.length;at+=CHUNK)yield b.subarray(at,at+CHUNK);}
}
function* packed(value){let any=false;for(const b of chunks(value)){any=true;yield{raw:b,encoded:z.gzipSync(b)};}if(!any)yield{raw:Buffer.alloc(0),encoded:z.gzipSync(Buffer.alloc(0))};}
function measure(value,{maxPlainBytes=PLAIN,maxStoredBytes=STORED}={}){
 assert(Number.isSafeInteger(maxPlainBytes)&&maxPlainBytes>0&&maxPlainBytes<=PLAIN);assert(Number.isSafeInteger(maxStoredBytes)&&maxStoredBytes>0&&maxStoredBytes<=STORED);
 const raw=crypto.createHash('sha256'),encoded=crypto.createHash('sha256');let plainBytes=0,storedBytes=0,members=0;
 for(const p of packed(value)){plainBytes+=p.raw.length;storedBytes+=p.encoded.length;assert(plainBytes<=maxPlainBytes,'complete plain publication bound');assert(storedBytes<=maxStoredBytes,'complete encoded publication bound before allocation');raw.update(p.raw);encoded.update(p.encoded);members++;}
 return{codec:'gzip-members',plainBytes,plainSha256:raw.digest('hex'),storedBytes,storedSha256:encoded.digest('hex'),members};
}
function writeAll(fd,b){for(let at=0;at<b.length;){const n=fs.writeSync(fd,b,at,b.length-at);assert(n>0,'short publication write');at+=n;}}
function verify(file,m){assert(Number.isSafeInteger(m.plainBytes)&&m.plainBytes>=0&&m.plainBytes<=PLAIN);assert(Number.isSafeInteger(m.storedBytes)&&m.storedBytes>0&&m.storedBytes<=STORED);assert.equal(fs.statSync(file).size,m.storedBytes,'bounded retained size before read');const b=fs.readFileSync(file);assert.equal(b.length,m.storedBytes);assert.equal(sha(b),m.storedSha256);const raw=z.gunzipSync(b,{maxOutputLength:Math.max(1,m.plainBytes)});assert.equal(raw.length,m.plainBytes);assert.equal(sha(raw),m.plainSha256);return raw;}
function publish(file,value,{admit,...limits}){
 assert.equal(typeof admit,'function','fresh complete-peak admission required');const m=measure(value,limits);admit(m.storedBytes+8192,{...m,phase:'before-open',rawStagingBytes:0});
 const fd=fs.openSync(file,'wx',0o600);let bytes=0;const h=crypto.createHash('sha256');
 try{for(const p of packed(value)){admit(p.encoded.length,{...m,phase:'before-write',written:bytes,rawStagingBytes:0});writeAll(fd,p.encoded);h.update(p.encoded);bytes+=p.encoded.length;}assert.equal(bytes,m.storedBytes);assert.equal(h.digest('hex'),m.storedSha256,'input stable through encoding');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const parent=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
 verify(file,m);return{...m,file,fsync:true,everyByteIdentityVerified:true,rawStagingBytes:0};
}
// Encode own property descriptors without invoking getters or toJSON. The
// graph retains cycles, symbol identity, undefined, bigint, special numbers,
// nonenumerable keys and accessor metadata; functions are source descriptors.
function describe(value){const seen=new Map(),symbols=new Map(),nodes=[];
 function symbol(v){if(!symbols.has(v))symbols.set(v,symbols.size);return{symbol:symbols.get(v),global:Symbol.keyFor(v)??null,description:v.description??null};}
 function ref(v){
  if(v===null||typeof v==='string'||typeof v==='boolean')return v;
  if(typeof v==='number')return Number.isFinite(v)&&!Object.is(v,-0)?v:{number:String(v),negativeZero:Object.is(v,-0)};
  if(typeof v==='undefined')return{undefined:true};if(typeof v==='bigint')return{bigint:String(v)};if(typeof v==='symbol')return symbol(v);
  if(seen.has(v))return{ref:seen.get(v)};const id=nodes.length;seen.set(v,id);const proto=Object.getPrototypeOf(v),ctor=proto&&Object.getOwnPropertyDescriptor(proto,'constructor')?.value,n={id,type:typeof v,prototype:typeof ctor==='function'?Object.getOwnPropertyDescriptor(ctor,'name')?.value??null:null,properties:[]};nodes.push(n);
  if(typeof v==='function')n.source=Function.prototype.toString.call(v);
  if(v instanceof Error){const stack=Object.getOwnPropertyDescriptor(v,'stack');if(stack?.get&&Function.prototype.toString.call(stack.get).includes('[native code]'))n.nativeStack=Reflect.apply(stack.get,v,[]);}
  if(v instanceof Map)n.entries=Array.from(Map.prototype.entries.call(v),([k,value])=>[ref(k),ref(value)]);
  if(v instanceof Set)n.entries=Array.from(Set.prototype.values.call(v),ref);
  if(v instanceof Date)n.date=ref(Date.prototype.getTime.call(v));
  if(v instanceof RegExp){n.regexp=v.source;n.flags=v.flags;}
  if(v instanceof ArrayBuffer||typeof SharedArrayBuffer!=='undefined'&&v instanceof SharedArrayBuffer)n.bytes=Buffer.from(v).toString('base64');
  for(const key of Reflect.ownKeys(v)){const d=Object.getOwnPropertyDescriptor(v,key),p={key:typeof key==='symbol'?symbol(key):key,enumerable:d.enumerable,configurable:d.configurable};if(Object.hasOwn(d,'value')){p.writable=d.writable;p.value=ref(d.value);}else{p.get=ref(d.get);p.set=ref(d.set);}n.properties.push(p);}
  return{ref:id};
 }return{schema:'own-descriptor-graph-v1',root:ref(value),nodes};
}
// Every physical pipe write remains < PIPE_BUF and every protocol event stays
// below 32 KiB. Large events never accumulate in the metadata journal.
function send(fd,id,text){const m=measure(text);const frame=v=>{const b=Buffer.from(JSON.stringify(v)+'\n');assert(b.length<=4096);assert.equal(fs.writeSync(fd,b),b.length,'atomic publication frame');};if(m.plainBytes<=2048&&JSON.parse(text).kind!=='failure'){frame({type:'event',id,event:JSON.parse(text)});return m;}frame({type:'begin',id,manifest:m});let index=0;for(const p of packed(text))for(let at=0;at<p.encoded.length;at+=2048)frame({type:'chunk',id,index:index++,data:p.encoded.subarray(at,at+2048).toString('base64')});frame({type:'end',id,chunks:index});return m;}
function receiver({directory,admit,onEvent,maxActive=16}){
 const active=new Map();let count=0,future=0,peakActive=0;
 function accept(frame){assert(typeof frame.id==='string'&&/^[0-9]+:[0-9]+:[0-9]+$/.test(frame.id));
  if(frame.type==='event'){assert(Buffer.byteLength(JSON.stringify(frame))<=4096,'bounded inline event');onEvent(frame.event,null);return;}
  if(frame.type==='begin'){
   assert(!active.has(frame.id)&&active.size<maxActive);const m=frame.manifest;assert.equal(m.codec,'gzip-members');for(const [k,max] of [['plainBytes',PLAIN],['storedBytes',STORED],['members',PLAIN]])assert(Number.isSafeInteger(m[k])&&m[k]>=0&&m[k]<=max);assert(/^[a-f0-9]{64}$/.test(m.plainSha256)&&/^[a-f0-9]{64}$/.test(m.storedSha256));
   const reserve=Math.ceil(m.storedBytes/4096)*4096+8192;admit(future+reserve,{phase:'stream-before-open',manifest:m});
   const file=path.join(directory,'event-'+(++count)+'.json.gz'),fd=fs.openSync(file,'wx',0o600);active.set(frame.id,{fd,file,m,bytes:0,index:0,reserve,hash:crypto.createHash('sha256')});future+=reserve;peakActive=Math.max(peakActive,active.size);return;
  }
  const row=active.get(frame.id);assert(row,'stream begin required');
  if(frame.type==='chunk'){assert.equal(frame.index,row.index++);assert(typeof frame.data==='string'&&frame.data.length<=2732);const b=Buffer.from(frame.data,'base64');assert(b.length<=2048&&row.bytes+b.length<=row.m.storedBytes);admit(future,{phase:'stream-before-write',written:row.bytes});writeAll(row.fd,b);row.bytes+=b.length;row.hash.update(b);const previous=row.reserve;row.reserve=Math.max(0,Math.ceil((row.m.storedBytes-row.bytes)/4096)*4096)+8192;future-=previous-row.reserve;return;}
  assert.equal(frame.type,'end');assert.equal(frame.chunks,row.index);assert.equal(row.bytes,row.m.storedBytes);assert.equal(row.hash.digest('hex'),row.m.storedSha256);fs.fsyncSync(row.fd);fs.closeSync(row.fd);row.fd=null;
  const parent=fs.openSync(directory,'r');try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
  const raw=verify(row.file,row.m);const event=JSON.parse(raw);active.delete(frame.id);future-=row.reserve;onEvent(event,{file:row.file,...row.m,fsync:true});
 }
 function close(){for(const r of active.values())if(r.fd!==null)fs.closeSync(r.fd);assert.equal(active.size,0,'all independent publication streams complete');}
 return{accept,close,get active(){return active.size;},get peakActive(){return peakActive;}};
}
module.exports={measure,packed,publish,verify,writeAll,describe,sha,send,receiver,PLAIN,STORED};

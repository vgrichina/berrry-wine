'use strict';
// Authored byte-transport controls. They do not qualify a game or CPU result.
const a=require('node:assert/strict'),c=require('node:crypto'),vm=require('node:vm');
const R=require('../tools/wasm-replay/native-reference-pipe.cjs');
const sha=b=>c.createHash('sha256').update(b).digest('hex');
async function main(){
 const identity={source:'a'.repeat(40),moduleSha256:'b'.repeat(64)},make=rows=>R.create(rows,identity);
 const bytes=Buffer.from(Array.from({length:65545},(_,i)=>(i*31+17)&255)),pin={bytes:bytes.length,sha256:sha(bytes),identity};
 const reference=(data=bytes,expected=pin)=>({...expected,load:()=>data});
 const pipe=make([reference(),reference(Buffer.alloc(0),{bytes:0,sha256:sha(Buffer.alloc(0))})]),lines=[];
 a(!pipe.complete());await pipe.send(0,async text=>{lines.push(text.trimEnd());});a(!pipe.complete());
 const literal=Buffer.concat(lines.slice(1,-1).map(text=>Buffer.from(text,'hex')));a(literal.equals(bytes));a.equal(sha(literal),pin.sha256);
 const notices=[],native=vm.runInNewContext('('+R.shellReference.toString()+')',{Uint8Array,print:s=>notices.push(s),readline:()=>lines.shift()});
 const actual=native(0,new Uint8Array(bytes),pin);a.deepEqual(JSON.parse(JSON.stringify(actual)),{index:0,bytes:bytes.length,referenceSha256:pin.sha256,identity,everyByteCompared:true});a.deepEqual(notices,['WARP-GZIP-REF 0']);a.equal(lines.length,0);
 await pipe.send(1,async()=>{});a(pipe.complete());a.equal(pipe.receipts[0].bytesSent,bytes.length);a.equal(pipe.receipts[1].bytesSent,0);
 await a.rejects(pipe.send(1,async()=>{}),/order\/duplicate\/concurrent/);a(!pipe.complete());
 for(const bad of [null,{}, {bytes:-1,sha256:pin.sha256,load(){}},{bytes:R.MAX_BYTES+1,sha256:pin.sha256,load(){}},{bytes:1,sha256:'bad',load(){}},{bytes:1,sha256:pin.sha256,load:null}])a.throws(()=>make([bad]),/authenticated bounded/);
 a.throws(()=>make(Array(65).fill(reference())),/finite reference/);
 for(const [data,expected,error]of [[Buffer.from([1]),pin,/source length/],[Buffer.from(bytes).fill(0),pin,/source SHA-256/],['wrong',pin,/private byte/],[new Uint8Array(new SharedArrayBuffer(bytes.length)),pin,/private byte/],[Promise.resolve(bytes),pin,/synchronous byte/]]){
  const p=make([reference(data,expected)]),written=[];await a.rejects(p.send(0,async text=>written.push(text)),error);a(!p.complete());a.equal(written.length,0);a.equal(p.receipts[0].state,'failed');
 }
 const originalError=Error('unaltered source diagnostic'),source=make([{...pin,load(){throw originalError;}}]);await a.rejects(source.send(0,async()=>{}),e=>e===originalError);a.equal(source.receipts[0].error.message,originalError.message);
 const sink=make([reference()]),sinkError=Error('unaltered sink diagnostic');await a.rejects(sink.send(0,async()=>{throw sinkError;}),e=>e===sinkError);a(!sink.complete());a.equal(sink.receipts[0].bytesSent,0);
 const changing=Buffer.from(bytes),changed=make([reference(changing)]),partial=[];
 await a.rejects(changed.send(0,async text=>{partial.push(text);if(partial.length===2)changing[32768]^=1;}),/source changed/);a(!changed.complete());a(partial.every(s=>!s.startsWith('WARP-REF-END')));
 const cancelled=make([reference()]);let abort=false;await a.rejects(cancelled.send(0,async()=>{abort=true;},()=>abort),/interrupted/);a(!cancelled.complete());a.equal(cancelled.receipts[0].bytesSent,0);
 const concurrent=make([reference(),reference()]);let release;const first=concurrent.send(0,()=>new Promise(resolve=>{release=resolve;}));await a.rejects(concurrent.send(1,async()=>{}),/concurrent/);release();await a.rejects(first,/interrupted/);a(!concurrent.complete());
 for(const bad of [{source:'bad',moduleSha256:identity.moduleSha256},{source:identity.source,moduleSha256:'bad'},{...identity,extra:true}])a.throws(()=>R.create([reference()],bad),/source\/module identity/);
 for(const kind of ['mismatch','header','source','module','short','footer']){
  const p=make([reference()]),rows=[];await p.send(0,async text=>rows.push(text.trimEnd()));
  if(kind==='mismatch')rows[1]=(rows[1][0]==='0'?'1':'0')+rows[1].slice(1);
  if(kind==='header')rows[0]=rows[0].replace(pin.sha256,'0'.repeat(64));
  if(kind==='source')rows[0]=rows[0].replace(identity.source,'0'.repeat(40));
  if(kind==='module')rows[0]=rows[0].replace(identity.moduleSha256,'0'.repeat(64));
  if(kind==='short')rows[1]=rows[1].slice(0,-2);
  if(kind==='footer')rows[rows.length-1]='WARP-REF-END 2';
  const read=vm.runInNewContext('('+R.shellReference.toString()+')',{Uint8Array,print(){},readline:()=>rows.shift()});
  a.throws(()=>read(0,new Uint8Array(bytes),pin),kind==='mismatch'?/actual byte mismatch/:['header','source','module'].includes(kind)?/header identity/:kind==='short'?/chunk\/EOF/:/incomplete transfer/);
 }
 a(R.create().complete());
 console.log('PASS exact native references: every byte/SHA, portable native comparator, bounded private source, order/duplicate/concurrency, mutation, interruption/source/sink/partial lifecycle refusal; authored transport only');
}
main().catch(e=>{console.error(e);process.exitCode=1;});

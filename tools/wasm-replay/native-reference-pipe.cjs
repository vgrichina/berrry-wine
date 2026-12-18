'use strict';

// Optional read-only proof data on the replay's private stdin. One authenticated
// recovery buffer is live at a time; no decoded file or guest write is needed.
const crypto=require('node:crypto');
const CHUNK=16384,MAX_BYTES=536870912;
const check=(v,m)=>{if(!v)throw Error('native exact reference: '+m);};
function create(references=[],identity) {
  check(Array.isArray(references)&&references.length<=64,'finite reference list');
  if(references.length||identity!==undefined){
    check(identity&&Object.keys(identity).length===2&&typeof identity.source==='string'&&
      /^[a-f0-9]{40}$/.test(identity.source)&&typeof identity.moduleSha256==='string'&&
      /^[a-f0-9]{64}$/.test(identity.moduleSha256),'complete source/module identity');
    identity=Object.freeze({...identity});
  }
  const rows=references.map((r,index)=>{
    check(r&&Number.isSafeInteger(r.bytes)&&r.bytes>=0&&r.bytes<=MAX_BYTES&&
      typeof r.sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sha256)&&typeof r.load==='function','authenticated bounded synchronous source');
    return{index,bytes:r.bytes,sha256:r.sha256,load:r.load};
  });
  const receipts=[];let next=0,failed=false,busy=false;
  async function send(index,write,aborted=()=>false) {
    if(failed||busy||index!==next||index>=rows.length){failed=true;throw Error('native exact reference: reference order/duplicate/concurrent');}
    busy=true;
    const r=rows[index],receipt={index,bytes:r.bytes,sha256:r.sha256,identity,state:'requested',bytesSent:0};
    receipts.push(receipt);next++;
    const alive=()=>check(!failed&&!aborted(),'interrupted reference');
    try{
      alive();const value=r.load(identity);
      if(value&&typeof value.then==='function'){
        Promise.resolve(value).catch(()=>{});throw Error('native exact reference: synchronous byte source required');
      }
      check(ArrayBuffer.isView(value)&&value.BYTES_PER_ELEMENT===1&&
        !(typeof SharedArrayBuffer!=='undefined'&&value.buffer instanceof SharedArrayBuffer),'private byte source');
      const bytes=Buffer.from(value.buffer,value.byteOffset,value.byteLength);
      check(bytes.length===r.bytes,'source length');
      check(crypto.createHash('sha256').update(bytes).digest('hex')===r.sha256,'source SHA-256');
      receipt.state='authenticated';alive();
      await write('WARP-REF '+index+' '+r.bytes+' '+r.sha256+' '+identity.source+' '+identity.moduleSha256+'\n');
      const sent=crypto.createHash('sha256');
      for(let at=0;at<bytes.length;at+=CHUNK){
        alive();const chunk=Buffer.from(bytes.subarray(at,at+CHUNK));sent.update(chunk);
        await write(chunk.toString('hex')+'\n');receipt.bytesSent+=chunk.length;
      }
      alive();check(sent.digest('hex')===r.sha256,'source changed during transfer');
      await write('WARP-REF-END '+index+'\n');receipt.state='complete';
    }catch(error){failed=true;receipt.state='failed';receipt.error={name:error.name,message:error.message};throw error;}
    finally{busy=false;}
  }
  return{length:rows.length,send,receipts,complete:()=>!failed&&!busy&&next===rows.length&&receipts.every(r=>r.state==='complete')};
}

// Serialized unchanged into d8/SpiderMonkey. Equality checks EVERY actual byte;
// the reference SHA is authenticated by Node before any reference is sent.
function shellReference(index,actual,pin) {
  if(!(actual instanceof Uint8Array)||!pin||actual.length!==pin.bytes)
    throw Error('native exact reference: actual byte bounds');
  print('WARP-GZIP-REF '+index);
  const match=/^WARP-REF ([0-9]+) ([0-9]+) ([a-f0-9]{64}) ([a-f0-9]{40}) ([a-f0-9]{64})$/.exec(readline());
  if(!match||+match[1]!==index||+match[2]!==actual.length||match[3]!==pin.sha256||
    !pin.identity||match[4]!==pin.identity.source||match[5]!==pin.identity.moduleSha256)
    throw Error('native exact reference: header identity');
  for(let at=0;at<actual.length;at+=16384){
    const text=readline(),count=Math.min(16384,actual.length-at);
    if(typeof text!=='string'||text.length!==count*2||!/^[a-f0-9]+$/.test(text))
      throw Error('native exact reference: chunk/EOF');
    for(let i=0;i<count;i++)if(actual[at+i]!==parseInt(text.slice(i*2,i*2+2),16))
      throw Error('native exact reference: actual byte mismatch at '+(at+i));
  }
  if(readline()!=='WARP-REF-END '+index)throw Error('native exact reference: incomplete transfer');
  return{index,bytes:actual.length,referenceSha256:pin.sha256,identity:pin.identity,everyByteCompared:true};
}
module.exports={create,shellReference,CHUNK,MAX_BYTES};

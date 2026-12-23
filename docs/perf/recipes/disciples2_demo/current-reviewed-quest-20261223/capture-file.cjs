'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
async function captureNative({evaluate,directory,name}){
 assert.match(name,/^[a-z0-9-]+$/);
 const v=await evaluate(`(()=>{const c=document.querySelector('#screen');if(!c||!c.width||!c.height)throw Error('native canvas unavailable');return {width:c.width,height:c.height,png:c.toDataURL('image/png')};})()`);
 assert(Number.isSafeInteger(v.width)&&v.width>0&&Number.isSafeInteger(v.height)&&v.height>0);
 assert(typeof v.png==='string'&&v.png.startsWith('data:image/png;base64,'));
 const bytes=Buffer.from(v.png.slice('data:image/png;base64,'.length),'base64');
 assert(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));assert.equal(bytes.toString('ascii',12,16),'IHDR');assert.equal(bytes.readUInt32BE(16),v.width);assert.equal(bytes.readUInt32BE(20),v.height);
 const file=name+'.png',fd=fs.openSync(directory+'/'+file,'wx',0o600);try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 return {file,width:v.width,height:v.height,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),completeNativeCanvas:true,inlinePNG:false};
}
module.exports={captureNative};

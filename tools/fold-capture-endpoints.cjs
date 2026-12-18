'use strict';
// Read authentic native capture observations into the maintained collector's
// exact schema. No guest allocation, globals write, inferred field or mask.
const fs=require('fs'),path=require('path'),z=require('zlib'),crypto=require('crypto'),assert=require('assert/strict');
const P=require('../lib/snapshot/phase-storage'),S=require('./wasm-replay/wasm-sigs');
const Publication=require('./fold-proof-publication.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
// MEMM is a bitmap followed by its present 4-KiB pages, in address order.
// Hash the logical memory, including absent zero pages, without restoring a
// second 512-MiB memory. Keep this finalizer dependency in maintained source.
function hashMemory(data){
 assert(Buffer.isBuffer(data)&&data.length>=8,'complete MEMM header');
 const pages=data.readUInt32LE(0),count=data.readUInt32LE(4),pageBytes=4096;
 assert(pages>0&&pages<=536870912/pageBytes,'bounded MEMM logical extent');
 assert(count<=pages,'MEMM stored page count');
 const bitmapBytes=Math.ceil(pages/8),body=8+bitmapBytes;
 assert.equal(data.length,body+count*pageBytes,'complete MEMM payload without trailing bytes');
 if(pages%8)assert.equal(data[body-1]>>>(pages%8),0,'MEMM bitmap padding');
 let present=0;
 for(let page=0;page<pages;page++)if(data[8+(page>>3)]&(1<<(page&7)))present++;
 assert.equal(present,count,'MEMM bitmap population');
 const h=crypto.createHash('sha256'),zero=Buffer.alloc(pageBytes);let at=body;
 for(let page=0;page<pages;page++){
  if(data[8+(page>>3)]&(1<<(page&7))){h.update(data.subarray(at,at+pageBytes));at+=pageBytes;}
  else h.update(zero);
 }
 assert.equal(at,data.length);
 return{bytes:pages*pageBytes,pages,sha256:h.digest('hex'),allLogicalBytesIncludingUnlistedZeroPagesHashed:true,noRangeMasks:true,noFullSizeDuplicateAllocation:true};
}
function endpoint(directory,name,moduleBytes){
 assert(['START','actualEND'].includes(name));const store=Publication.create({directory,admit:()=>assert.fail('read only')}),workFile=path.resolve(directory,name+'-work.json'),workPin=store.identity(workFile),rawPin=P.identity(path.resolve(directory,name+'-all-raw-globals.json.gz'));
 assert(workPin.bytes<=1048576&&rawPin.bytes<=4194304,'bounded source observations');const work=store.readReport(workFile),raw=z.gunzipSync(fs.readFileSync(rawPin.path),{maxOutputLength:33554432});
 assert.equal(work.moduleSHA256,sha(moduleBytes));assert.equal(sha(raw),work.rawGlobalsSHA256);const rows=JSON.parse(raw),sigs=S.parse(moduleBytes);assert.equal(work.memoryBytes,536870912);assert.equal(work.observerPure,true);assert.equal(rows.length,work.instances);assert.equal(work.allActualGlobalsPerInstance,sigs.globals.length);
 assert(Array.isArray(work.memoryHash)&&work.memoryHash.length===2&&work.memoryHash.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=0xffffffff),'actual full512 native hash required');assert(/^[a-f0-9]{64}$/.test(work.memorySHA256));
 const counts=work.emittedEventCounts;assert(counts&&JSON.stringify(Object.keys(counts).sort())===JSON.stringify(['icalls','insts','mem','memBytes','xcalls']));for(const value of Object.values(counts))assert(Number.isSafeInteger(value)&&value>=0);assert.equal(counts.insts,rows.length);
 const globals=rows.map((row,instance)=>{assert.equal(row.instance,instance);assert.equal(row.globals.length,sigs.globals.length);return row.globals.map((g,index)=>{const actual=sigs.globals[index];assert.equal(g.index,actual.index);assert.equal(g.type,actual.type);assert.equal(g.mutable,actual.mutable);assert([0x7f,0x7e,0x7d,0x7c].includes(g.type));assert.equal(g.words.length,[0x7e,0x7c].includes(g.type)?2:1);assert(g.words.every(x=>Number.isInteger(x)&&x>=-2147483648&&x<=2147483647));return{index:g.index,type:g.type,words:g.words};}).filter(g=>sigs.globals[g.index].mutable);});
 P.verified(workPin);P.verified(rawPin);return{expected:{memory:{bytes:work.memoryBytes,hash:work.memoryHash},globals,counts},source:{workObservation:workPin,workLiteralObservation:store.observation(workFile),allActualRawGlobals:rawPin,moduleSHA256:work.moduleSHA256,full512SHA256:work.memorySHA256,batch:work.batch,instances:work.instances,allActualGlobalsPerInstance:work.allActualGlobalsPerInstance,threadWork:work.work}};
}
function endpoints(directory,moduleBytes){return['START','actualEND'].map(name=>endpoint(directory,name,moduleBytes));}
module.exports={endpoint,endpoints,hashMemory};

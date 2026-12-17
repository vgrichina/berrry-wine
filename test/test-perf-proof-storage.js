'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const P=require('../tools/perf-proof-storage.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-proof-storage-'));
async function main(){
 const value={all:Array.from({length:7003},(_,index)=>({index,type:index%4,words:[index>>>0,0xffffffff]})),rawFP:[0x7ff00000,1,0x80000000],unicode:'é😀',nested:[true,null,{a:'\\\n"'}]};
 const file=path.join(root,'proof.json.gz'),receipt=P.write(file,value),expected=Buffer.from(JSON.stringify(value)+'\n');
 assert.deepEqual(P.read(file),value);assert.deepEqual(zlib.gunzipSync(fs.readFileSync(file)),expected);
 assert.equal(receipt.plainBytes,expected.length);assert.equal(receipt.plainSha256,crypto.createHash('sha256').update(expected).digest('hex'));
 assert(receipt.storedBytes<receipt.plainBytes/2);
 assert.throws(()=>P.write(file,value),/EEXIST/);
 const recovered=path.join(root,'NEW.json');const close=await P.recover({source:file,destination:recovered,...receipt});
 assert(close.eof&&close.finish&&close.fsync);assert.deepEqual(fs.readFileSync(recovered),expected);
 assert.deepEqual(P.read(recovered),value);
 await assert.rejects(P.recover({source:file,destination:recovered,...receipt}),/EEXIST/);assert.deepEqual(fs.readFileSync(recovered),expected);
 await assert.rejects(P.recover({source:file,destination:path.join(root,'bad-hash'),...receipt,plainSha256:'0'.repeat(64)}),/identity/);
 await assert.rejects(P.recover({source:file,destination:path.join(root,'bad-length'),...receipt,plainBytes:3}),/length/);
 const corrupt=path.join(root,'corrupt.gz');const b=fs.readFileSync(file);b[b.length-5]^=1;fs.writeFileSync(corrupt,b);
 assert.throws(()=>P.read(corrupt));await assert.rejects(P.recover({source:corrupt,destination:path.join(root,'bad-crc'),...receipt}));
 assert.throws(()=>P.write(path.join(root,'plain-cap'),value,{maxPlainBytes:100}),/plain cap/);
 assert.throws(()=>P.write(path.join(root,'stored-cap'),value,{maxStoredBytes:1}),/stored cap/);
 assert.throws(()=>P.read(file,{maxPlainBytes:100}));assert.throws(()=>P.read(file,{maxStoredBytes:1}),/cap/);
 assert.throws(()=>P.write(path.join(root,'floor'),value,{minimumFreeBytes:Number.MAX_SAFE_INTEGER}),/disk floor/);
 const cycle={};cycle.self=cycle;
 for(const [i,v] of [NaN,Infinity,undefined,()=>{},1n,cycle,{bad:undefined}].entries())assert.throws(()=>P.write(path.join(root,'invalid-'+i),v),/JSON/);
 const T=require('../tools/test-tiers.js');assert(T.discoverTests().includes('test/test-perf-proof-storage.js'));assert.equal(T.conventionTier('test-perf-proof-storage.js'),'unit');
 console.log('PASS compact full7003/rawFP JSON, concatenated gzip, exact NEW recovery, overwrite/cap/floor/CRC/identity controls, UNIT discovery');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));

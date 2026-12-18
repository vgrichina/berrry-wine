'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const {createRequire}=require('module');
const file=path.resolve(__dirname,'../tools/fetch-candidate-corpus.js');
const source=fs.readFileSync(file,'utf8').split('\n(async () => {')[0];
let extracted;
const context=vm.createContext({require:createRequire(file),__dirname:path.dirname(file),process:{argv:['node',file]},console,Buffer});
vm.runInContext(source+'\nextractArchive=(p)=>capture(p); globalThis.convert=extractRawCd;',context);
context.capture=p=>{extracted=fs.readFileSync(p);};
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mode2-test-'));
function sector(mode,value){const b=Buffer.alloc(2352);b.fill(255,1,11);b[15]=mode;if(mode===2){b[16]=b[20]=1;b[18]=b[22]=8;}b.fill(value,mode===2?24:16,(mode===2?24:16)+2048);return b;}
function run(b,mode=2){const f=path.join(dir,'disc.bin');fs.writeFileSync(f,b);extracted=null;context.convert(f,dir,mode);return extracted;}
try {
 // A mixed-mode image ends with non-data sectors outside the ISO volume.
 const image = path.join(dir, 'mixed.bin');
 const output = path.join(dir, 'play.iso');
 for (const mode of [1, 2]) {
   const raw = Buffer.concat(Array.from({length: 19}, () => sector(mode, 1)));
   const pvd = 16 * 2352 + (mode === 1 ? 16 : 24);
   raw.write('CD001', pvd + 1);
   raw.writeUInt32LE(18, pvd + 80);
   raw.writeUInt32BE(18, pvd + 84);
   raw.writeUInt16LE(2048, pvd + 128);
   raw.writeUInt16BE(2048, pvd + 130);
   raw.fill(0xff, 18 * 2352);
   fs.writeFileSync(image, raw);
   context.convert(image, output, mode, true);
   assert.equal(fs.statSync(output).size, 18 * 2048);
   raw.fill(0, 17 * 2352, 18 * 2352);
   fs.writeFileSync(image, raw);
   assert.throws(() => context.convert(image, output, mode, true), /non-MODE/);
   assert.throws(() => context.convert(image, output, mode, true, 2), /blank sector count/);
   context.convert(image, output, mode, true, 1);
   assert(fs.readFileSync(output).subarray(17 * 2048).equals(Buffer.alloc(2048)));
   raw.writeUInt32LE(20, pvd + 80);
   fs.writeFileSync(image, raw);
   assert.throws(() => context.convert(image, output, mode, true), /volume descriptor/);
 }
 const data=Buffer.concat(Array.from({length:130},(_,i)=>sector(2,i)));
 const actual=run(data);assert.equal(actual.length,130*2048);for(let i=0;i<130;i++)assert(actual.subarray(i*2048,(i+1)*2048).equals(Buffer.alloc(2048,i)));
 assert(run(sector(1,91),1).equals(Buffer.alloc(2048,91)));
 for(const [name,mutate] of [['form2',b=>{b[18]|=32;b[22]|=32;}],['mismatched subheader',b=>b[20]++],['bad sync',b=>b[3]=0],['mixed mode',b=>b[15]=1]]) {const b=sector(2,42);mutate(b);assert.throws(()=>run(b),/MODE2/,name);assert.equal(extracted,null);}
 assert.throws(()=>run(Buffer.alloc(2351)),/whole-sector/);assert.throws(()=>run(Buffer.alloc(0)),/whole-sector/);
 console.log('PASS MODE2 Form1 offsets across chunks, MODE1 compatibility, malformed/XA Form2/mixed-sector rejection before extraction');
} finally {fs.rmSync(dir,{recursive:true,force:true});}

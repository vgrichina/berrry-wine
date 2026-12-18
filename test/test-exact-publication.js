'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),crypto=require('node:crypto'),z=require('node:zlib'),X=require('../tools/exact-publication.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exact-publication-'));let cases=0;
function test(name,fn){fn();cases++;console.log('PASS '+name);for(const file of fs.readdirSync(dir))fs.rmSync(path.join(dir,file),{recursive:true,force:true});}
try{
 test('literal whitespace, unknown fields and unicode survive every byte',()=>{
  const text=' \n'+JSON.stringify({unknown:{future:'🪨'.repeat(4095)+'x🪨\ud800',empty:[],null:null},large:'large'.repeat(100000)},null,2)+'\t\n',file=path.join(dir,'literal.gz'),seen=[];
  const result=X.publish(file,text,{admit:(n,m)=>{seen.push({n,...m});if(m.phase==='before-open')assert(!fs.existsSync(file));}});
  assert(X.verify(file,result).equals(Buffer.from(text)));assert(!fs.existsSync(file+'.partial'));assert.equal(result.rawStagingBytes,0);assert(seen[0].n>=result.storedBytes+8192);assert(result.plainBytes>32768);
 });
 test('irreducible bytes are admitted by complete encoded size before open',()=>{
  const b=crypto.randomBytes(96000),file=path.join(dir,'irreducible.gz');let admitted;const m=X.publish(file,b,{admit:(n,p)=>{if(p.phase==='before-open'){admitted=n;assert(!fs.existsSync(file));}}});assert(m.storedBytes>32768);assert(admitted>=m.storedBytes+8192);assert(X.verify(file,m).equals(b));
 });
 test('encoded cap refusal creates no destination',()=>{const f=path.join(dir,'cap.gz');assert.throws(()=>X.publish(f,crypto.randomBytes(60000),{admit:()=>assert.fail('must refuse before admission'),maxStoredBytes:1024}),/encoded publication bound/);assert(!fs.existsSync(f));});
 test('whole-peak refusal creates no destination',()=>{const f=path.join(dir,'whole.gz'),cause=Error('whole retained TOTAL');assert.throws(()=>X.publish(f,'a'.repeat(100000),{admit:()=>{throw cause;}}),e=>e===cause);assert(!fs.existsSync(f));});
 test('exclusive publication retains the earlier exact bytes',()=>{const f=path.join(dir,'exclusive.gz'),m=X.publish(f,'earlier',{admit:()=>{}});assert.throws(()=>X.publish(f,'later',{admit:()=>{}}),{code:'EEXIST'});assert.equal(X.verify(f,m).toString(),'earlier');});
 test('empty literal is a valid bounded gzip stream',()=>{const f=path.join(dir,'empty.gz'),m=X.publish(f,'',{admit:()=>{}});assert.equal(X.verify(f,m).length,0);});
 test('nonstandard Error own descriptors, symbols and cycles survive',()=>{
  let invoked=false;const e=new assert.AssertionError({message:'first',actual:7916n,expected:undefined,operator:'authored'}),s=Symbol('private');Object.defineProperty(e,'hidden',{value:{n:-0,nan:NaN,big:7916n},enumerable:false,writable:false});e.hidden.cycle=e;Object.defineProperty(e,s,{value:new Map([['unknown',new Set([1,2])]]),enumerable:false});Object.defineProperty(e,'accessor',{get(){invoked=true;throw Error('getter');},configurable:true});
  const g=X.describe(e),root=g.nodes[g.root.ref],keys=root.properties.map(p=>p.key);assert(!invoked);for(const key of Reflect.ownKeys(e))assert(keys.some(k=>typeof key==='symbol'?k.description===key.description:k===key));const p=root.properties.find(p=>p.key==='hidden');assert.equal(p.enumerable,false);assert.equal(p.writable,false);const value=g.nodes[p.value.ref];assert.deepEqual(value.properties.find(p=>p.key==='cycle').value,g.root);assert(JSON.stringify(g).includes('7916'));assert(root.nativeStack||root.properties.find(p=>p.key==='stack').value);
 });
 test('independent transport keeps every frame bounded and retains whole event',()=>{
  const event={kind:'report',literalJSON:JSON.stringify({unknown:crypto.randomBytes(72000).toString('hex')})},text=JSON.stringify(event),frames=[],prior=fs.writeSync;
  try{fs.writeSync=(fd,b,...rest)=>{if(fd!==9876)return prior(fd,b,...rest);assert(b.length<=4096);frames.push(JSON.parse(b));return b.length;};X.send(9876,'1:0:1',text);}finally{fs.writeSync=prior;}
  let got,manifest;const receive=X.receiver({directory:dir,admit:()=>{},onEvent:(v,m)=>{got=v;manifest=m;}});for(const f of frames)receive.accept(f);receive.close();assert.deepEqual(got,event);assert(X.verify(manifest.file,manifest).equals(Buffer.from(text)));assert(manifest.storedBytes>32768);fs.unlinkSync(manifest.file);
 });
 test('incomplete and reordered independent streams cannot pass',()=>{
  const m=X.measure('incomplete'),r=X.receiver({directory:dir,admit:()=>{},onEvent:()=>assert.fail('incomplete')});r.accept({type:'begin',id:'2:0:1',manifest:m});assert.throws(()=>r.accept({type:'chunk',id:'2:0:1',index:9,data:''}),/9 !== 0/);assert.throws(()=>r.close(),/all independent publication streams complete/);
 });
 test('corrupted retained payload never recovers as accepted bytes',()=>{const f=path.join(dir,'corrupt.gz'),m=X.publish(f,'known',{admit:()=>{}}),b=fs.readFileSync(f);b[0]^=1;fs.writeFileSync(f,b);assert.throws(()=>X.verify(f,m));});
 test('oversized recovery manifest is refused before a file read',()=>{assert.throws(()=>X.verify(path.join(dir,'absent.gz'),{plainBytes:X.PLAIN+1,storedBytes:1}),e=>e.code==='ERR_ASSERTION');});
 console.log('PASS exact publication '+cases+' controls');
}finally{fs.rmSync(dir,{recursive:true,force:true});}

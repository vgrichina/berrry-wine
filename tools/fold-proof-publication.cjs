'use strict';
// Storage for the genuine fold capture's logical work and recorder reports.
// The caller supplies whole-phase admission; this module never grants a run.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const X=require('./exact-publication.cjs');
const NAMES=['START-work.json','MARK-work.json','actualEND-work.json','scanner-joins.json','window.warp.gz.json'];
function create({directory,admit,diagnostic}){
 assert(path.isAbsolute(directory));assert.equal(typeof admit,'function');
 const allowed=new Set(NAMES.map(n=>path.join(directory,n)));
 function logical(file){file=path.resolve(file);assert(allowed.has(file),'explicit capture logical file');return file;}
 function manifest(file){
  file=logical(file);const receipt=file+'.recovery.json';assert(fs.statSync(receipt).size<=8192,'bounded recovery receipt');
  const m=JSON.parse(fs.readFileSync(receipt));assert.equal(m.schema,'fold-proof-literal-v1');assert.equal(m.logical,file);assert.equal(m.file,file+'.literal.gz');return m;
 }
 function read(file){
  file=logical(file);const raw=fs.existsSync(file),encoded=fs.existsSync(file+'.recovery.json');assert(!(raw&&encoded),'ambiguous raw and encoded observation');
  if(encoded){const m=manifest(file);return X.verify(m.file,m);}
  assert(fs.statSync(file).size<=X.PLAIN,'bounded legacy observation');return fs.readFileSync(file);
 }
 function identity(file){
  file=logical(file);const encoded=fs.existsSync(file+'.recovery.json');read(file);const physical=encoded?file+'.recovery.json':file,b=fs.readFileSync(physical);
  return{path:physical,bytes:b.length,sha256:X.sha(b)};
 }
 function observation(file){
  file=logical(file);const physical=identity(file);
  if(!fs.existsSync(file+'.recovery.json'))return{physical,logical:physical};
  const payload=manifest(file);return{physical,logical:{path:file,bytes:payload.plainBytes,sha256:payload.plainSha256},payload};
 }
 function write(file,data,options){
  file=logical(file);const opts=typeof options==='string'?{encoding:options}:options||{};
  assert(!opts.encoding||opts.encoding==='utf8');assert(['w','wx'].includes(opts.flag||'w'),'literal write or exclusive create only');
  if(fs.existsSync(file)||fs.existsSync(file+'.recovery.json')||fs.existsSync(file+'.literal.gz')){
   if(opts.flag==='wx')throw Object.assign(Error('literal capture already exists'),{code:'EEXIST'});
   assert(read(file).equals(Buffer.from(data)),'earlier literal bytes must remain unchanged');return;
  }
  const m=X.publish(file+'.literal.gz',data,{admit:(n,phase)=>admit(n,{...phase,logical:file})});
  // Keep the existing phase-report reader's authenticated literal recipe.
  // Its payload decoder accepts concatenated gzip members without changes.
  const receipt=Buffer.from(JSON.stringify({schema:'fold-proof-literal-v1',logical:file,...m,
   kind:'exact-gzip-literal-proof',original:{path:file,bytes:m.plainBytes,sha256:m.plainSha256},
   stored:{path:m.file,bytes:m.storedBytes,sha256:m.storedSha256},everyOriginalByteCompared:true,
   originalNeverWritten:true,sourceBytesFromActualWriter:true})+'\n');assert(receipt.length<=8192);
  admit(receipt.length,{phase:'before-receipt',logical:file,manifest:m});
  const fd=fs.openSync(file+'.recovery.json','wx',0o600);try{X.writeAll(fd,receipt);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  const parent=fs.openSync(directory,'r');try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
  assert(read(file).equals(Buffer.from(data)),'complete supplied literal recovery');return m;
 }
 function install(){
  const prior=fs.writeFileSync;
  function wrapped(file,data,options){if(typeof file==='string'&&allowed.has(path.resolve(file)))return write(file,data,options);return prior.apply(this,arguments);}
  fs.writeFileSync=wrapped;
  return()=>{assert.equal(fs.writeFileSync,wrapped,'restore in reverse preload order');fs.writeFileSync=prior;};
 }
 function attach(r,file,restore=()=>{}){
  logical(file);assert(diagnostic&&typeof diagnostic.failure==='function'&&typeof diagnostic.emit==='function');
  const close=r.close;let closing;
  r.close=function(){
   // Keep the original awaited close/joins and original first thrown object.
   if(closing)return closing;
   closing=(async()=>{
    let primary=diagnostic.primary,graph=diagnostic.primaryGraph||(primary?X.describe(primary):null),value,report=null,literal=null;
    function failure(stage,e){if(!primary){primary=e;graph=X.describe(e);}try{diagnostic.failure(stage,e);}catch(transport){if(transport!==e){/* primary still owns this close */}}}
    try{value=await close.call(r);}catch(e){failure('recorder-close',e);}
    try{restore();}catch(e){failure('recorder-restore',e);}
    try{literal=JSON.stringify(r.report());report=JSON.parse(literal);diagnostic.emit('scanner-report',{literalJSON:literal,allSuppliedFieldsRetained:true});}catch(e){failure('recorder-report',e);}
    try{write(file,JSON.stringify({error:primary?graph:null,report,reportLiteralJSON:literal},null,2)+'\n',{flag:'wx'});}catch(e){failure('scanner-publication',e);}
    if(primary)throw primary;return value;
   })();return closing;
  };return r;
 }
 return{read,readReport:file=>JSON.parse(read(file)),identity,observation,write,install,attach,manifest};
}
module.exports={create,NAMES};

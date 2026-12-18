'use strict';
// A task-local write guard, not a proof/admission capability. Install from the
// task's pinned preload in EVERY writing process. No peer path is intercepted.
const fs=require('node:fs'),path=require('node:path');
const check=(v,m)=>{if(!v)throw Error('perf capture storage: '+m);};
function census(root,frozen=new Map()){
 const seen=new Set();let bytes=0;
 const rows=[];
 function add(row){const key=row.dev+':'+row.ino;if(seen.has(key))return;seen.add(key);bytes+=row.blocks*512;rows.push(row);}
 function visit(file){const s=fs.lstatSync(file);check(!s.isSymbolicLink(),'symlink in owned root');
  if(frozen.has(file)){for(const row of frozen.get(file))add(row);return;}
  const key=s.dev+':'+s.ino;if(seen.has(key))return;add({dev:s.dev,ino:s.ino,blocks:s.blocks});
  if(s.isDirectory())for(const n of fs.readdirSync(file))visit(path.join(file,n));
  // Named pipes and Unix sockets hold no retained payload, but their inode's
  // actual allocated blocks still count. Never open or contact an endpoint.
  else check(s.isFile()||s.isFIFO()||s.isSocket(),'unsupported owned inode');}
 visit(root);return {bytes,rows};
}
const allocated=root=>census(root).bytes;
function budget({root,totalBytes,minimumFreeBytes=1500000000,reserveBytes=1048576,frozenDirectories=[]}){
 check(path.isAbsolute(root)&&fs.realpathSync(root)===root,'real absolute owned root');
 check(Number.isSafeInteger(totalBytes)&&totalBytes>reserveBytes&&Number.isSafeInteger(reserveBytes)&&reserveBytes>=65536,'finite TOTAL/reserve');
 check(Number.isSafeInteger(minimumFreeBytes)&&minimumFreeBytes>=1500000000,'owner floor');
 const frozen=new Map(),frozenInodes=new Set();
 for(const dir of frozenDirectories){check(path.isAbsolute(dir)&&dir.startsWith(root+path.sep)&&fs.realpathSync(dir)===dir&&fs.statSync(dir).isDirectory(),'closed owned frozen directory');
  const rows=census(dir).rows;frozen.set(dir,rows);for(const r of rows)frozenInodes.add(r.dev+':'+r.ino);}
 const contains=file=>typeof file==='string'&&(file===root||file.startsWith(root+path.sep));
 function writable(file){check(![...frozen.keys()].some(d=>file===d||file.startsWith(d+path.sep)||d.startsWith(file+path.sep)),'frozen closed directory');
  try{const s=fs.statSync(file);check(!frozenInodes.has(s.dev+':'+s.ino),'alias of frozen inode');}catch(e){if(e.code!=='ENOENT')throw e;}}
 function admit(n=0){check(Number.isSafeInteger(n)&&n>=0,'bounded write');
  const actual=census(root,frozen).bytes,rounded=Math.ceil(n/4096)*4096,s=fs.statfsSync(root),free=s.bavail*s.bsize;
  check(actual+rounded+reserveBytes<=totalBytes,'TOTAL retained+transient cap');
  check(free-rounded-reserveBytes>=minimumFreeBytes,'remaining reservation/disk floor');
  return {actualAllocated:actual,writeReservation:rounded,reserveBytes,totalBytes,freeDiskBytes:free,minimumFreeBytes};
 }
 return {root,contains,admit,writable};
}
function install(options){
 const b=budget(options),fds=new Map(),originals=new Map();let active=true;
 const save=(name,fn)=>{const prior=fs[name];originals.set(name,prior);fs[name]=fn(prior);};
 const owned=v=>typeof v==='number'?fds.has(v):b.contains(typeof v==='string'?path.resolve(v):'');
 const count=(data,encoding)=>typeof data==='string'?Buffer.byteLength(data,typeof encoding==='string'?encoding:encoding?.encoding):data.byteLength;
 const guard=(file,n)=>{if(active&&owned(file)){b.writable(typeof file==='number'?fds.get(file):path.resolve(file));b.admit(n);}};
 const writing=flags=>typeof flags==='number'?!!(flags&(fs.constants.O_WRONLY|fs.constants.O_RDWR|fs.constants.O_CREAT|fs.constants.O_TRUNC|fs.constants.O_APPEND)):/[wa+]/.test(flags);
 save('openSync',prior=>function(file,...args){const tracked=owned(file)&&writing(args[0]);if(tracked)guard(file,0);const fd=prior.call(this,file,...args);if(tracked)fds.set(fd,path.resolve(file));return fd;});
 save('open',prior=>function(file,...args){const cb=args.pop(),tracked=owned(file)&&writing(args[0]);try{if(tracked)guard(file,0);}catch(e){return process.nextTick(cb,e);}
  return prior.call(this,file,...args,(err,fd)=>{if(!err&&tracked)fds.set(fd,path.resolve(file));cb(err,fd);});});
 save('closeSync',prior=>function(fd){try{return prior.call(this,fd);}finally{fds.delete(fd);}});
 save('close',prior=>function(fd,cb){return prior.call(this,fd,e=>{fds.delete(fd);cb(e);});});
 for(const name of ['writeFileSync','appendFileSync'])save(name,prior=>function(file,data,options){guard(file,count(data,options));return prior.call(this,file,data,options);});
 save('writeSync',prior=>function(fd,data,...args){const n=typeof data==='string'?count(data,args[1]):typeof args[0]==='object'?args[0]?.length??data.byteLength:args[1]??data.byteLength;guard(fd,n);return prior.call(this,fd,data,...args);});
 save('write',prior=>function(fd,data,...args){const cb=args.at(-1),n=typeof data==='string'?count(data,args[1]):args[1]??data.byteLength;
  try{guard(fd,n);}catch(e){return process.nextTick(cb,e);}return prior.call(this,fd,data,...args);});
 save('writev',prior=>function(fd,buffers,...args){try{guard(fd,buffers.reduce((n,v)=>n+v.byteLength,0));}catch(e){return process.nextTick(args.at(-1),e);}return prior.call(this,fd,buffers,...args);});
 for(const name of ['unlinkSync','rmSync','rmdirSync'])save(name,prior=>function(file,...args){if(owned(file))b.writable(path.resolve(file));return prior.call(this,file,...args);});
 save('renameSync',prior=>function(from,to){if(owned(from))b.writable(path.resolve(from));if(owned(to))b.writable(path.resolve(to));return prior.call(this,from,to);});
 b.admit();
 return {budget:b,uninstall(){active=false;for(const [n,fn] of originals)fs[n]=fn;}};
}
module.exports={allocated,budget,install};

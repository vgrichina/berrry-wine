'use strict';
const assert = require('node:assert/strict');
const {prepareNegativeLookups} = require('./pinball-runner-imports.cjs');
let state = 'absent', calls = [];
const disk = {lstatSync(file) {
  calls.push(file);
  if (state === 'present') return {isSymbolicLink:()=>true};
  const error = Error(state); error.code = state === 'absent' ? 'ENOENT' : state;
  throw error;
}};
assert.throws(()=>prepareNegativeLookups('/a/../b',disk), /ROOT/);
const negative = prepareNegativeLookups('/fixture',disk);
assert.equal(negative.files.length,13);
assert.equal(new Set(calls).size,13);
assert(!negative.has('/fixture/test/binaries/dlls/comctl32.dll'));
const count = calls.length;
assert.throws(()=>negative.exists('/arbitrary'),/UNPREPARED_NEGATIVE/);
assert.equal(calls.length,count);
assert.equal(negative.exists(negative.files[0]),false);
assert.equal(negative.observations.length,1);
state = 'present';
assert.throws(()=>negative.exists(negative.files[0]),/NEGATIVE_LOOKUP_PRESENT/);
assert.throws(()=>negative.check(),/NEGATIVE_LOOKUP_PRESENT/);
assert.throws(()=>prepareNegativeLookups('/fixture',disk),/NEGATIVE_LOOKUP_PRESENT/);
state = 'EACCES';
assert.throws(()=>prepareNegativeLookups('/fixture',disk),e=>e.code==='EACCES');
state = 'ENOTDIR';
assert.throws(()=>negative.exists(negative.files[0]),e=>e.code==='ENOTDIR');
state = 'absent'; negative.check();
console.log('PASS exact13 negative inputs, no unknown fallback, revalidation, symlink/present and non-ENOENT rejection');

// Run against caller-supplied authenticated original runner bytes. Synthetic
// filesystem/VFS fixtures exercise the maintained closure without a game or
// any dependency on retained run directories.
function exerciseRuntime(runnerBytes) {
  const crypto=require('node:crypto'),path=require('node:path').posix;
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const {prepareRuntimeCompanions}=require('./pinball-runner-imports.cjs');
  const root='/fixture',exePath=root+'/binaries/pinball/pinball.exe';
  const dirs=[root+'/test/binaries/dlls',path.dirname(exePath),path.dirname(exePath)+'/dlls',path.dirname(exePath)+'/plugins'];
  const dll=Buffer.from('MZ\0second.dll\0'),positive=dirs[0]+'/FIRST.DLL';
  const nodes=new Map([[positive,Buffer.from(dll)]]),entries=new Map(dirs.map(d=>[d,d===dirs[0]?['FIRST.DLL']:[]]));
  let inode=1,error=null;
  const missing=()=>{const e=Error('absent');e.code='ENOENT';throw e;};
  const disk={lstatSync(f){if(error){const e=Error(error);e.code=error;throw e;}if(!nodes.has(f))missing();return {};},
    statSync(f){if(!nodes.has(f))missing();return {dev:1,ino:inode,size:nodes.get(f).length,isFile:()=>true};},
    realpathSync:f=>f,readFileSync(f){if(!nodes.has(f))missing();return Buffer.from(nodes.get(f));},
    readdirSync(d){if(!entries.has(d))missing();return [...entries.get(d)];}};
  class NeLoadError extends Error{constructor(){super('missing');this.guestCode=2;}}
  const load=f=>({'lib/process-boot.js':{findVfsDllBytes:()=>null},'lib/installed-dll-closure.js':{findInstalledDll:()=>null},
    'lib/ne-sources.js':{prepareNeSources(){throw new NeLoadError();}},'lib/ne-load-error.js':{NeLoadError}})[f];
  const opts={root,runnerBytes,vfs:{files:new Map([['c:\\app.exe',{data:Buffer.from('first.dll\0')} ]])},
    exePath,guestPath:'c:\\pinball.exe',load,expectedFiles:new Map([[positive,hash(dll)]]),disk};
  assert.throws(()=>prepareRuntimeCompanions({...opts,runnerBytes:Buffer.from('forged')}),/INPUT/);
  const prepared=prepareRuntimeCompanions(opts);
  assert(prepared.resolutions.some(x=>x.name==='first.dll'&&x.found));
  assert(prepared.resolutions.some(x=>x.name==='second.dll'&&!x.found));
  assert.equal(prepared.exists(dirs[0]+'/second.dll'),false);
  assert.equal(prepared.read(positive).toString(),dll.toString());
  assert.throws(()=>prepared.exists(root+'/arbitrary.dll'),/UNPREPARED/);
  assert.throws(()=>prepared.readdir(root+'/arbitrary'),/UNPREPARED/);
  nodes.set(dirs[0]+'/second.dll',Buffer.from('new'));assert.throws(()=>prepared.check(),/UNPINNED/);nodes.delete(dirs[0]+'/second.dll');
  inode=2;assert.throws(()=>prepared.check(),/CHANGED/);inode=1;
  nodes.set(positive,Buffer.from('changed'));assert.throws(()=>prepared.check(),/IDENTITY/);nodes.set(positive,Buffer.from(dll));
  entries.get(dirs[0]).push('new.dll');assert.throws(()=>prepared.check(),/DIRECTORY_CHANGED/);entries.get(dirs[0]).pop();
  error='EACCES';assert.throws(()=>prepared.check(),e=>e.code==='EACCES');error=null;
  prepared.check();
  assert.throws(()=>prepareRuntimeCompanions({...opts,expectedFiles:new Map()}),/UNPINNED/);
  const {neLifecycleImage}=require('../test/helpers/ne-lifecycle-image');
  const neBytes=neLifecycleImage({dependencies:['HELPER']}),helper=neLifecycleImage();
  const helperPath=dirs[0]+'/helper.dll';nodes.set(positive,neBytes);nodes.set(helperPath,helper);entries.get(dirs[0]).push('helper.dll');
  const neLoad=f=>f==='lib/ne-sources.js'?require('../lib/ne-sources'):
    f==='lib/ne-load-error.js'?require('../lib/ne-load-error'):load(f);
  const nePrepared=prepareRuntimeCompanions({...opts,load:neLoad,expectedFiles:new Map([[positive,hash(neBytes)],[helperPath,hash(helper)]])});
  assert(nePrepared.resolutions.some(x=>x.name==='helper.dll'&&x.found));
  assert(nePrepared.observations.some(x=>x.file===helperPath&&x.sha256===hash(helper)));
  nePrepared.check();
  return {checks:14,realNeDependencyInspection:true,originalResolver:true,caseInsensitive:true,transitiveLiteral:true,
    revalidatesFileBytesInodeAndDirectories:true,noUnknownFallback:true};
}
module.exports.exerciseRuntime=exerciseRuntime;

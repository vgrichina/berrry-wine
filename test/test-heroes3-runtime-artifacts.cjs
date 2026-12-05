'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const {installArtifacts} = require('../tools/heroes3-runtime-artifacts.cjs');
const {globalsSidecar} = require('../tools/heroes3-runtime-artifacts.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'h3-artifacts-'));
try {
  const E = require('../tools/heroes3-runtime-entry.cjs');
  const media = root + '/harmless.exe';fs.writeFileSync(media,'harmless fixture');
  const app = {exe:media,dlls:[],files:[],requiredFiles:[]};
  const manifest = {app:'heroes3_demo',...app};
  const source = Buffer.from('module.exports={APPS:{heroes3_demo:'+JSON.stringify(app)+'}};');
  const sources = new Map([[path.resolve(__dirname,'../lib/apps.js'),{source,sha256:E.sha(source)}]]);
  const game = {manifestSha256:E.sha(JSON.stringify(manifest)),media:[{path:media,bytes:16,sha256:E.sha(fs.readFileSync(media))}]};
  const args = ['--app=heroes3_demo','--wasm='+path.resolve(E.identities.module.path),'--no-build','--snapshot-save=7:'+root+'/checkpoint.wasnap'];
  assert.throws(() => E.resolveGame(sources,game,args), /DECLARED_SNAPSHOT_OUTPUT_REQUIRED/);
  assert.throws(() => E.resolveGame(sources,game,args,{snapshotOutputs:[root+'/foreign.wasnap']}), /DECLARED_SNAPSHOT_OUTPUT_REQUIRED/);
  E.resolveGame(sources,game,args,{snapshotOutputs:[root+'/checkpoint.wasnap']});
  assert.throws(() => E.resolveGame(sources,game,[...args,'--snapshot-save=8:'+root+'/second.wasnap'],
    {snapshotOutputs:[root+'/checkpoint.wasnap',root+'/second.wasnap']}), /GAME_ARGUMENT snapshot-save/);
  const multi = args.slice(0,-1).concat('--snapshot-save=7:'+root+'/checkpoint.wasnap,8:'+root+'/second.wasnap');
  E.resolveGame(sources,game,multi,{snapshotOutputs:[root+'/checkpoint.wasnap',root+'/second.wasnap']});
  assert.deepEqual(require('../lib/snapshot/session.js').parseSaves(multi.at(-1).slice(16))
    .map(s=>({batch:s.batch,path:s.path})),[{batch:7,path:root+'/checkpoint.wasnap'},
      {batch:8,path:root+'/second.wasnap'}]);
  const negatives = [root+'/D:',path.resolve(__dirname,'binaries/help/D:')];
  assert.deepEqual(E.resolveGame(sources,{...game,absentFiles:negatives},args,
    {snapshotOutputs:[root+'/checkpoint.wasnap']}).absentFiles, negatives);
  assert.throws(() => E.resolveGame(sources,{...game,absentFiles:[root+'/unknown']},args,
    {snapshotOutputs:[root+'/checkpoint.wasnap']}), /ABSENT_FILE_PATH/);
  fs.writeFileSync(negatives[0],'present');
  assert.throws(() => E.resolveGame(sources,{...game,absentFiles:negatives},args,
    {snapshotOutputs:[root+'/checkpoint.wasnap']}), /ABSENT_FILE_PRESENT/);
  fs.unlinkSync(negatives[0]);
  assert.equal(globalsSidecar(root+'/globals.jsonl',{instances:12,globalsPerInstance:4411}).maxBytes,16777216);
  assert.throws(() => globalsSidecar('x',{instances:24,globalsPerInstance:4411}), /DIMENSION_CAP/);
  assert.throws(() => globalsSidecar('x',{instances:Infinity,globalsPerInstance:4411}), /DIMENSION_CAP/);
  const view = fs; // Exercise Node's dynamic fs calls, as in the actual host.
  const snap = root + '/checkpoint.wasnap', warp = root + '/play.warp', globals = warp + '.globals.jsonl';
  const narrow = root+'/narrow.jsonl', sufficient = root+'/sufficient.jsonl';
  installArtifacts(view, [...[snap,warp,globals].map(path => ({path,maxBytes:32})),
    {path:narrow,maxBytes:2000000},{path:sufficient,maxBytes:16*1024*1024}], m => {throw Error(m);}).attach();
  const tmp = snap + '.tmp-01234567-0123-0123-0123-0123456789ab';
  const fd = view.openSync(tmp,'wx');
  view.writeFileSync(fd,Buffer.from('header'));
  view.writeFileSync(fd,Buffer.from('body'));
  assert.throws(() => view.renameSync(tmp,snap), /RENAME_REFUSED/);
  view.closeSync(fd); view.renameSync(tmp,snap);
  assert.equal(view.readFileSync(snap,'utf8'),'headerbody');
  assert.equal(view.statSync(snap).size,10);
  assert.throws(() => view.writeFileSync(snap,Buffer.from('overwrite')), /ALREADY_USED/);
  const wf = view.openSync(warp,'w');
  view.writeSync(wf,Buffer.alloc(24));
  assert.throws(() => view.writeSync(wf,Buffer.alloc(1),0,-20), /WRITE_LENGTH/);
  assert.throws(() => view.writeSync(wf,Buffer.alloc(9)), /BYTE_CAP/);
  assert.equal(fs.statSync(warp).size,24);
  view.closeSync(wf);
  view.writeFileSync(globals,'');view.appendFileSync(globals,'first\n');view.appendFileSync(globals,'last\n');
  assert.equal(view.readFileSync(globals,'utf8'),'first\nlast\n');
  assert.throws(() => view.appendFileSync(warp,'x'), /APPEND_REFUSED/);
  assert.throws(() => view.renameSync(snap,root+'/foreign'), /RENAME_REFUSED/);
  // Twelve retained/live instances can exceed a PNG-sized endpoint budget.
  // Refusal must preserve the first complete line; a finite 16 MiB plan fits
  // both original endpoints without truncation or a partial second record.
  const row = JSON.stringify({rows:Array.from({length:12},(_,instance)=>({instance,
    globals:Array.from({length:4411},(_,i)=>({name:'__wrg'+i,words:[0]}))}))})+'\n';
  assert(row.length < 2000000 && 2*row.length > 2000000);
  for (const file of [narrow,sufficient]) {view.writeFileSync(file,'');view.appendFileSync(file,row);}
  assert.throws(() => view.appendFileSync(narrow,row), /BYTE_CAP/);
  assert.equal(view.readFileSync(narrow,'utf8'),row);
  view.appendFileSync(sufficient,row);
  assert.equal(view.readFileSync(sufficient,'utf8'),row+row);
  console.log('HeroesIII bounded atomic snapshot, streaming WARP and endpoint sidecar PASS');
} finally {fs.rmSync(root,{recursive:true,force:true});}

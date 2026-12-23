'use strict';
// Actual maintained CLI, authored PE only. No retained runs or game media.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'perf-reader-parallel-cli-'));
const root=path.resolve(__dirname,'..');
try{
 const {makePe}=require('../tools/snapshot-harness-fixtures.js');
 const exe=path.join(dir,'authored.exe');
 const pe=makePe({'kernel32.dll':['GetTickCount','Sleep','ExitProcess'],
  'user32.dll':['GetDC','ReleaseDC'],'gdi32.dll':['SetPixel']},Buffer.from([
  0x6a,0,0xff,0x15,0x10,0x19,0x40,0x00,0x89,0xc3,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,
  0x68,0xff,0,0,0,0x6a,1,0x6a,1,0x53,
  0xff,0x15,0x1c,0x19,0x40,0x00,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,
  0x6a,0,0xff,0x15,0x08,0x19,0x40,0x00,0xeb,0xfe]),[]);
 pe.writeUInt32LE(80,0x80+24+108);
 fs.writeFileSync(exe,pe);
 const config={directory:path.join(dir,'authored_reader_parallel'),startBatch:1,endBatch:2,timeoutMs:30000,
  app:'authored_reader_parallel',commit:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
  reviewedBy:'authored exact reader CLI regression',authoredFixture:true,originalReaderBackend:'node-parallel-full',
  presentation:'gdi',windowPolicy:'active-100-presentations-v1'};
 const file=path.join(dir,'config.json');fs.writeFileSync(file,JSON.stringify(config));
 const env={...process.env};for(const k of ['WINE_PROCESS_DESKTOP','WINE_PROCESS_DESKTOP_CLAIM','WINE_PROCESS_DESKTOP_OBSERVE'])delete env[k];
 const child=cp.spawnSync(process.execPath,['test/run.js','--exe='+exe,'--no-build',
  '--wasm='+path.resolve(process.env.PERF_TEST_WASM||path.join(root,'build/wine-assembly.wasm')),
  '--screen=8x8','--batch-size=1000','--clock=batch','--tick-ms-per-batch=20','--live-present',
  '--quiet-api','--quiet-blocks','--max-batches=5','--max-seconds=30','--perf-original='+file],
  {cwd:root,env,encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
 assert.equal(child.signal,null);assert.equal(child.status,1,child.stdout+'\n'+child.stderr);
 assert.match(child.stdout+child.stderr,/ACTIVE window requires >=100 authentic presentations/);
 const read=f=>JSON.parse(fs.readFileSync(path.join(config.directory,f)));
 const identity=read('original/reader-authority.json');
 assert.deepEqual(identity,read('original/reader-selection.json'));
 assert.equal(identity.mode,'node-parallel-full');assert.equal(identity.memoryBytes,536870912);
 assert.deepEqual(read('input.json').originalReader,identity);
 assert.equal(read('invocation.json').config.originalReaderBackend,'node-parallel-full');
 assert(read('source-state.json').files.some(f=>f.path.endsWith('/tools/perf-full-state-blocks.cjs')));
 for(const name of ['start.wasnap','end.wasnap'])assert(fs.statSync(path.join(config.directory,'original',name)).size>0);
 const life=read('original/reader-lifecycle.json');assert.equal(life.threads.length,2);assert(life.threads.every(r=>r.joined&&r.threadId>0&&r.code===0));
 assert(!fs.existsSync(path.join(config.directory,'record')),'refused window cannot start independent record');
 console.log('PASS actual CLI full512 bank reader binding/END/expected active100 refusal and child join');
}finally{fs.rmSync(dir,{recursive:true});}

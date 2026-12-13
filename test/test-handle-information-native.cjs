'use strict';
// Caller owns emulator-slot admission; every child is finite and joined at EOF.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const fixture=require('./helpers/handle-information-pe.cjs');
const output=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'handleflags-native-'));
const wasm=path.resolve(process.env.WINE_ASSEMBLY_WASM||'build/wine-assembly.wasm');
const selected=process.argv.find(a=>a.startsWith('--kind='))?.slice(7),snapshot=process.argv.includes('--snapshot-aliases')?'aliases':process.argv.includes('--snapshot'),red=process.argv.includes('--expect-red');
const rows=[];
async function run(kind,off,stage){
 const id=kind+'-'+(off?'off':'on')+(stage?'-'+stage:''),dir=path.join(output,id);fs.mkdirSync(dir,{recursive:true});
 const pe=kind==='threadmatrix'?require('./helpers/handle-information-thread-matrix.cjs')():fixture({kind,extended:true,snapshot,native:true});const exe=path.join(output,kind+'-fixture.exe');fs.writeFileSync(exe,pe);
 const pair=kind==='childprocess',vfs=path.join(output,'vfs');if(pair){fs.mkdirSync(vfs,{recursive:true});fs.writeFileSync(path.join(vfs,'CHILD5376.EXE'),fixture({kind,extended:true,child:true,native:true}));}
 const args=['test/run.js','--no-build','--wasm='+wasm,'--exe='+exe,'--threads','--threads-serial',...(pair?['--vfs-tree='+vfs,'--spawn-processes','--pipe-child-args=--threads --threads-serial']:[]),'--max-batches='+ (pair?10000000:500),'--max-seconds=15',...(off?['--quiet-api','--quiet-blocks']:['--trace-api=CreateEventA,GetHandleInformation,SetHandleInformation,CloseHandle,DuplicateHandle']),...(stage==='save'?['--snapshot-save=1+80:'+path.join(output,kind+'.wasnap'),'--snapshot-save-exit']:stage==='load'?['--snapshot-load='+path.join(output,kind+'.wasnap')]:[])];
 const child=spawn(process.execPath,args,{cwd:path.resolve(__dirname,'..'),env:{...process.env,WINE_COM_PROTOCOL_DIR:dir},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
 const terminal=await new Promise(r=>child.once('close',(code,signal)=>r({code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded})));
 fs.writeFileSync(path.join(dir,'stdout.log'),stdout);fs.writeFileSync(path.join(dir,'stderr.log'),stderr);
 const row={id,terminal,peSHA256:crypto.createHash('sha256').update(pe).digest('hex'),args,guestExits:[...stdout.matchAll(/\[Exit\] code=(\d+)/g)].map(m=>Number(m[1]))};rows.push(row);
 fs.writeFileSync(path.join(output,'outcomes.json'),JSON.stringify(rows,null,2));
 assert.equal(terminal.code,0,stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);assert(!/CRASH|fatal:|Unhandled/.test(stdout+stderr),stdout+stderr);
 if(stage==='save')assert(fs.existsSync(path.join(output,kind+'.wasnap')));else assert.deepEqual([...row.guestExits].sort((a,b)=>a-b),pair?[0,37]:[red?254:0],stdout+stderr);
 console.log('PASS',id,red?'expected RED':'GREEN');return row;
}
(async()=>{for(const kind of (selected?[selected]:['file','pipe','process','thread','event','mutex','semaphore'])){
 if(snapshot){await run(kind,false,'save');await run(kind,false,'load');}
 else{const a=await run(kind,false),b=await run(kind,true);assert.equal(a.peSHA256,b.peSHA256);assert.deepEqual(a.guestExits,b.guestExits);}
}})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(output,{recursive:true,force:true});});

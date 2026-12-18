'use strict';
// Authored guests: a real child probes an absent optional executable, then
// writes a receipt. The parent must receive its normal exit and VFS delta.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { makePe, assemble, iatOf } = require('../tools/snapshot-harness-fixtures');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-missing-child-'));
const le = n => { const b=Buffer.alloc(4); b.writeUInt32LE(n>>>0); return [...b]; };
const push = n => [0x68,...le(n)];
function guest(apis, parts, data) {
 const call = name => [0xff,0x15,...le(iatOf({'kernel32.dll':apis},'kernel32.dll',name))];
 return makePe(apis,assemble(parts(call)),data.map(([address,bytes])=>[address-0x400000,bytes]));
}
const spawn = (call,cmd,si,pi) => [push(pi),push(si),push(0),push(0),push(0),push(0),push(0),push(0),push(cmd),push(0),call('CreateProcessA')];
(async()=>{
 try {
  const cmd=0x401000, si=0x401100, pi=0x401180, receipt=0x401200, payload=0x401240, done=0x401250;
  const childApi=['CreateProcessA','GetLastError','CreateFileA','WriteFile','CloseHandle','ExitProcess'];
  fs.writeFileSync(path.join(tmp,'probe.exe'),guest(childApi,call=>[
   ...spawn(call,cmd,si,pi),[0x85,0xc0],['jne8','fail'],call('GetLastError'),[0x83,0xf8,2],['jne8','fail'],
   push(0),push(0),push(2),push(0),push(1),push(0x40000000),push(receipt),call('CreateFileA'),
   [0x83,0xf8,0xff],['je8','fail'],[0x89,0xc3],
   push(0),push(done),push(4),push(payload),[0x53],call('WriteFile'),[0x85,0xc0],['je8','fail'],
   [0x53],call('CloseHandle'),push(0),call('ExitProcess'),
   'fail',push(91),call('ExitProcess')
  ],[[cmd,'"C:\\absent-optional-reader.exe"'],[si,Buffer.from([68,0,0,0])],[receipt,'C:\\continued.ok'],[payload,Buffer.from('DONE')]]));
  const parentApi=['CreateProcessA','WaitForSingleObject','GetExitCodeProcess','ExitProcess'];
  fs.writeFileSync(path.join(tmp,'parent.exe'),guest(parentApi,call=>[
   ...spawn(call,cmd,si,pi),[0x85,0xc0],['je8','fail'],push(0xffffffff),[0xff,0x35,...le(pi)],call('WaitForSingleObject'),
   [0x85,0xc0],['jne8','fail'],push(done),[0xff,0x35,...le(pi)],call('GetExitCodeProcess'),
   [0x85,0xc0],['je8','fail'],[0x83,0x3d,...le(done),0],['jne8','fail'],push(0),call('ExitProcess'),
   'fail',push(92),call('ExitProcess')
  ],[[cmd,'"C:\\probe.exe"'],[si,Buffer.from([68,0,0,0])]]));
  for(const transport of ['memory','disk']) {
   const out=path.join(tmp,'out-'+transport),args=['test/run.js','--exe='+path.join(tmp,'parent.exe'),'--vfs-include=probe.exe',
    '--exe-guest-path=C:\\parent.exe','--cwd=C:\\','--spawn-processes','--child-transport='+transport,'--no-build','--no-renderer',
    '--quiet-api','--quiet-blocks','--stuck-after=0','--max-seconds=20','--max-batches=1000000','--save-vfs='+out,
    ...(process.env.WINE_TEST_WASM?['--wasm='+process.env.WINE_TEST_WASM]:[])];
   const result=cp.spawnSync(process.execPath,args,{cwd:path.resolve(__dirname,'..'),encoding:'utf8',timeout:30000,maxBuffer:2<<20});
   if(process.env.WINE_TEST_EVIDENCE){fs.mkdirSync(process.env.WINE_TEST_EVIDENCE,{recursive:true});fs.writeFileSync(path.join(process.env.WINE_TEST_EVIDENCE,transport+'.json'),JSON.stringify({args,status:result.status,signal:result.signal,stdout:result.stdout,stderr:result.stderr},null,2));}
   assert.equal(result.status,0,result.stdout+result.stderr);
   assert.match(result.stdout,/\[Exit\] code=0/);
   assert.doesNotMatch(result.stdout,/\[Exit\] code=9[12]|memory child executable not found/);
   assert.equal(fs.readFileSync(path.join(out,'continued.ok'),'utf8'),'DONE','real child delta survives absent optional launch');
   if(transport==='memory')assert.match(result.stdout,/"merged":true/);
   console.log('PASS '+transport+': missing CreateProcess returns FALSE/error 2; child continues and merges receipt');
  }
 } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
})().catch(error=>{console.error(error);process.exitCode=1;});

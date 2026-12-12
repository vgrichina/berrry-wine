#!/usr/bin/env node
'use strict';
// Authored Win98 ABI reference, no CRT, game input or emulator dependency.
// Recovery: node tools/gen-thread-return-reference.js CHOSEN_EMPTY_DIRECTORY
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {MiniPe} = require('../test/helpers/mini-pe');
const CASES = Object.freeze(['r4', 'ret', 'exit']);
// Trace4080's supplied scalar, used ONLY as opaque data, never dereferenced.
const PARAMETER = 0x00b2dd44, VALUE = 0xffffffff, SENTINEL = 0x6a35c971;
const COMMON = ['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess'];
const CHILD = [...COMMON,'CreateThread','ResumeThread','WaitForSingleObject','GetExitCodeThread','ExitThread'];
const RUNNER = [...COMMON,'CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'];
const sha = b => createHash('sha256').update(b).digest('hex');

function program(imports, filename) {
  const p = new MiniPe({imports:{'KERNEL32.dll':imports}});
  const file=p.data('filename',filename);p.data('file',4);
  const hex=p.data('hex','0123456789ABCDEF');
  let serial=0, maximumTextBytes=0;
  const movEdx = n => {p._b(0xba);p._d(n);};
  const storeEsp = a => {p._b(0x89,0x25);p._d(a);};
  function api(name,args=[]) {
    for(const a of [...args].reverse()) {
      if(typeof a==='string')p.pushMem(a); else p.push(a);
    }
    p.callImport(name);
  }
  // Every line has its own fixed buffer. The program writes each at most once.
  function log(key, source) {
    const text=key+'=00000000\r\n', addr=p.data('line'+serial++,Buffer.from(text));
    const written=p.data('written'+serial,4);
    maximumTextBytes+=text.length;
    if(typeof source==='string')p.loadEax(source);else p.movEax(source);
    movEdx(addr+key.length+1);p.call('hex32');
    api('WriteFile',['file',addr,text.length,written,0]);p.testEax();p.jz('ioFail');
    p.loadEax(written);p.cmpEax(text.length);p.jnz('ioFail');
  }
  function open() {
    api('CreateFileA',[file,0x40000000,0,0,2,0x80,0]);p.storeEax('file');
    p.cmpEax(0xffffffff);p.jz('ioFail');
  }
  function end() {
    p.label('ioFail');api('ExitProcess',[90]);p.jmp('ioFail');
    p.label('hex32');
    p._b(0x60); // PUSHAD: preserve caller's volatile and nonvolatile registers.
    p.movEcx(8);p.label('digit');p._b(0xc1,0xc0,4,0x89,0xc3,0x83,0xe3,15);
    p._b(0x8a,0x9b);p._d(hex); // MOV BL,[EBX+hex]
    p._b(0x88,0x1a,0x42);p.decEcx();p.jnz('digit');p._b(0x61);p.ret();
  }
  function sanity(key, savedEsp) {
    p._b(0x89,0xe0); // MOV EAX,ESP
    p._b(0x3b,0x05);p._d(savedEsp);p.jnz('sanityFail');
    p.cmpArg(0,SENTINEL);p.jnz('sanityFail');log(key,1);
  }
  function finish(code) {api('CloseHandle',['file']);api('ExitProcess',[code]);p.jmp('ioFail');}
  return {p,api,log,open,end,storeEsp,sanity,finish,get bound(){return maximumTextBytes;}};
}

function makeCase(name) {
  if(!CASES.includes(name))throw new Error('unknown case');
  const q=program(CHILD,name+'.txt'),{p,api,log,open,end,storeEsp,sanity,finish}=q;
  for(const n of ['thread','tid','createError','resume','resumeError','wait','waitError',
    'getExit','getExitError','exitCode','parameter','entryEsp','mainEsp','threadEsp'])p.data(n,4);
  p.label('entry');open();log('probe.version',1);log('probe.case',CASES.indexOf(name)+1);
  p.movEax(0xcccccccc);p.storeEax('parameter');p.storeEax('exitCode');
  p.push(SENTINEL);storeEsp(p.addr('mainEsp'));
  api('SetLastError',[0]);
  // CREATE_SUSPENDED makes create diagnostics durable before the entry runs.
  p.push(p.addr('tid'));p.push(4);p.push(PARAMETER);p.pushLabel('threadEntry');p.push(65536);p.push(0);
  p.callImport('CreateThread');p.storeEax('thread');api('GetLastError');p.storeEax('createError');
  log('create.handle','thread');log('create.lastError','createError');log('create.tid','tid');
  sanity('caller.afterCreate',p.addr('mainEsp'));
  p.loadEax('thread');p.testEax();p.jz('createFail');
  api('SetLastError',[0]);api('ResumeThread',['thread']);p.storeEax('resume');
  api('GetLastError');p.storeEax('resumeError');
  // No parent writes while the worker writes: log resume only after the wait.
  api('SetLastError',[0]);api('WaitForSingleObject',['thread',5000]);p.storeEax('wait');
  api('GetLastError');p.storeEax('waitError');
  log('resume.previous','resume');log('resume.lastError','resumeError');
  log('wait.result','wait');log('wait.lastError','waitError');
  api('SetLastError',[0]);api('GetExitCodeThread',['thread',p.addr('exitCode')]);p.storeEax('getExit');
  api('GetLastError');p.storeEax('getExitError');
  log('getExit.ok','getExit');log('getExit.lastError','getExitError');log('thread.exitCode','exitCode');
  sanity('caller.afterCompletion',p.addr('mainEsp'));
  api('CloseHandle',['thread']);
  p.loadEax('wait');p.testEax();p.jnz('completionFail');
  p.loadEax('getExit');p.cmpEax(1);p.jnz('completionFail');
  p.loadEax('parameter');p.cmpEax(PARAMETER);p.jnz('completionFail');
  p.loadEax('exitCode');p.cmpEax(VALUE);p.jnz('completionFail');
  log('process.result',0);finish(0);
  p.label('completionFail');log('process.result',21);finish(21);
  p.label('createFail');log('process.result',20);finish(20);
  p.label('sanityFail');log('process.result',22);finish(22);
  p.label('threadEntry');storeEsp(p.addr('entryEsp'));
  p._b(0x8b,0x44,0x24,4);p.storeEax('parameter'); // actual [entry ESP+4]
  p.push(SENTINEL);storeEsp(p.addr('threadEsp'));
  log('entry.parameter','parameter');log('entry.esp','entryEsp');
  sanity('entry.stackSanity',p.addr('threadEsp'));
  p._b(0x83,0xc4,4); // Remove ONLY our sentinel, leaving the OS frame intact.
  p.label('threadTerminal');p.movEax(VALUE);
  if(name==='exit'){p.pushEax();p.callImport('ExitThread');p.jmp('ioFail');}
  else p.ret(name==='r4'?4:0);
  end();
  const image=p.build('entry');
  return {image,pe:p,maximumTextBytes:q.bound,name};
}

function makeRunner() {
  const q=program(RUNNER,'runner.txt'),{p,api,log,open,end,finish}=q;
  const si=Buffer.alloc(68);si.writeUInt32LE(68);const startup=p.data('startup',si);
  const pi=p.data('pi',16);
  // pi's first two DWORDs are process and primary-thread handles.
  p.dataAddr.set('childProcess',pi);p.dataAddr.set('childThread',pi+4);
  for(const n of ['created','error','wait','exitOK','exitCode','terminated','cleanupWait','overall'])p.data(n,4);
  p.label('entry');open();log('runner.version',1);
  for(const name of CASES) {
    const exe=p.data('exe'+name,'.\\'+name+'.exe');
    api('SetLastError',[0]);api('CreateProcessA',[exe,0,0,0,0,0,0,0,startup,pi]);p.storeEax('created');
    api('GetLastError');p.storeEax('error');
    log(name+'.create.ok','created');log(name+'.create.lastError','error');
    p.loadEax('created');p.testEax();p.jz('launchFail');
    api('WaitForSingleObject',['childProcess',10000]);p.storeEax('wait');log(name+'.wait','wait');
    p.loadEax('wait');p.testEax();p.jz(name+'done');
    p.movEax(1);p.storeEax('overall');
    api('TerminateProcess',['childProcess',124]);p.storeEax('terminated');log(name+'.terminated','terminated');
    api('WaitForSingleObject',['childProcess',1000]);p.storeEax('cleanupWait');log(name+'.cleanupWait','cleanupWait');
    p.loadEax('cleanupWait');p.testEax();p.jnz('cleanupFail');
    p.label(name+'done');
    p.movEax(0xcccccccc);p.storeEax('exitCode');
    api('GetExitCodeProcess',['childProcess',p.addr('exitCode')]);p.storeEax('exitOK');
    log(name+'.exit.ok','exitOK');log(name+'.exit.code','exitCode');
    p.loadEax('exitOK');p.cmpEax(1);p.jnz(name+'bad');
    p.loadEax('exitCode');p.testEax();p.jz(name+'close');
    p.label(name+'bad');p.movEax(1);p.storeEax('overall');
    p.label(name+'close');api('CloseHandle',['childThread']);api('CloseHandle',['childProcess']);
  }
  log('runner.result','overall');api('CloseHandle',['file']);api('ExitProcess',['overall']);p.jmp('ioFail');
  p.label('launchFail');log('runner.result',30);finish(30);
  p.label('cleanupFail');log('runner.result',31);finish(31);
  end();return {image:p.build('entry'),pe:p,maximumTextBytes:q.bound,name:'runner'};
}

function generate(directory) {
  fs.mkdirSync(directory,{recursive:true});
  if(fs.readdirSync(directory).length)throw new Error('choose an empty output directory');
  const records=[];
  for(const item of [...CASES.map(makeCase),makeRunner()]) {
    const file=item.name+'.exe';fs.writeFileSync(path.join(directory,file),item.image,{flag:'wx'});
    records.push({file,bytes:item.image.length,sha256:sha(item.image),maximumTextBytes:item.maximumTextBytes});
  }
  fs.writeFileSync(path.join(directory,'SHA256SUMS'),records.map(r=>r.sha256+'  '+r.file).join('\r\n')+'\r\n',{flag:'wx'});
  fs.writeFileSync(path.join(directory,'probe-manifest.json'),JSON.stringify({version:1,parameter:PARAMETER,returnValue:VALUE,
    childWaitMs:5000,processDeadlineMs:10000,cleanupWaitMs:1000,records},null,2)+'\n',{flag:'wx'});
  return records;
}
if(require.main===module) {
  if(process.argv.length!==3)throw new Error('usage: node tools/gen-thread-return-reference.js CHOSEN_EMPTY_DIRECTORY');
  console.log(JSON.stringify(generate(path.resolve(process.argv[2])),null,2));
}
module.exports={CASES,PARAMETER,VALUE,SENTINEL,CHILD,RUNNER,makeCase,makeRunner,generate};

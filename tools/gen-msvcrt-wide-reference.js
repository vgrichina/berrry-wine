#!/usr/bin/env node
'use strict';
// Authored scalar CRT measurement program. No expected classification answers.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {MiniPe} = require('../test/helpers/mini-pe');
const EXTRA = [0x80,0x85,0x9f,0xa0,0xc0,0xe9,0xff,0x100,0x109,0x120,0x130,0x141,
  0x167f,0x1680,0x1681,0x180d,0x180e,0x180f,0x1fff,
  ...Array.from({length:13},(_,i)=>0x2000+i),0x2027,0x2028,0x2029,0x202a,0x202f,
  0x205e,0x205f,0x2060,0x2fff,0x3000,0x3001,0xfeff,0xd800,0xdc00,0xd820,0xdc09,0xffff];
const CASES = Object.freeze([...Array.from({length:128},(_,i)=>i),...EXTRA]);
const MASKS = Object.freeze([0,8,0x103,4,0x10f,0x40,0x20,0x28]);
const APIS = Object.freeze(['iswspace','iswctype','_iswctype']);
const IMPORTS = Object.freeze(['CreateDirectoryA','CreateFileA','WriteFile','CloseHandle','GetStdHandle',
  'ExitProcess','LoadLibraryA','GetProcAddress','GetModuleFileNameA','GetVersionExA',
  'GetACP','GetOEMCP','GetThreadLocale','GetUserDefaultLCID','GetFileSize','GetLastError','SetLastError']);
const hex = n => (n>>>0).toString(16).toUpperCase().padStart(8,'0');
const sha = b => createHash('sha256').update(b).digest('hex');
const SOURCES = [
  'https://learn.microsoft.com/en-us/cpp/c-runtime-library/is-isw-routines?view=msvc-170',
  'https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/isctype-iswctype-isctype-l-iswctype-l?view=msvc-170',
  'https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/setlocale-wsetlocale?view=msvc-170',
  'https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/ucrt/corecrt_wctype.h',
  'https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/ucrt/locale.h'];

function makeProgram() {
  const p = new MiniPe({imports:{'KERNEL32.dll':IMPORTS}});
  let serial=0, maximumTextBytes=0;
  const sites=[];
  const data=(name,value)=>p.data(name,value);
  for(const name of ['file','written','module','tmp','sizeHigh','sizeError','restoreNeeded','originalOK','status',
    ...APIS,'setlocale','versionModule','GetFileVersionInfoSizeA','GetFileVersionInfoA','VerQueryValueA',
    'versionPtr','versionLen'])data(name,4);
  const digits=data('digits','0123456789ABCDEF');
  data('runDir','RUN5432');data('outFile','RUN5432\\CW5432.TXT');
  data('dll','MSVCRT.DLL');data('versionDll','VERSION.DLL');data('root','\\');
  data('C','C');data('user','');data('original',256);data('localeCopy',256);
  data('modulePath',260);data('versionInfo',65536);
  const os=Buffer.alloc(148);os.writeUInt32LE(148);data('os',os);
  const ptr=name=>p.addr(name);
  function api(name,args=[]) {
    for(const a of [...args].reverse())typeof a==='string'?p.pushMem(a):p.push(a);
    p.callImport(name);
  }
  function indirect(name,args,cdecl=false) {
    const at=p.code.length;
    for(const a of [...args].reverse())typeof a==='string'?p.pushMem(a):p.push(a);
    p._b(0xff,0x15);p._d(ptr(name));
    if(cdecl){p._b(0x83,0xc4,args.length*4);}
    sites.push({name,args,cdecl,codeOffset:at});
  }
  function text(s) {
    const b=Buffer.from(s+'\r\n','ascii'),a=data('text'+serial++,b);
    p.movEax(a);p.movEcx(b.length);p.call('write');maximumTextBytes+=b.length;
  }
  function value(key,source) {
    const s=key+'=00000000\r\n',a=data('line'+serial++,Buffer.from(s));
    if(typeof source==='number')p.movEax(source);else p.loadEax(source);
    p._b(0xba);p._d(a+key.length+1);p.call('hex32');
    p.movEax(a);p.movEcx(s.length);p.call('write');maximumTextBytes+=s.length;
  }
  // Bounded zero-terminated byte copy. EAX source, EDX destination. NULL or
  // missing NUL within 256 bytes returns zero; no locale mutation then occurs.
  function copyLocale(destination) {
    p._b(0x50,0xbf);p._d(destination);p.movEcx(256);p._b(0x31,0xc0,0xfc,0xf3,0xaa,0x58);
    p._b(0xba);p._d(destination);p.call('copy256');
  }
  function stringHex(key,address,count) {
    const s=key+'.bytes='+('00'.repeat(count))+'\r\n',a=data('str'+serial++,Buffer.from(s));
    p._b(0xbe);p._d(address);p._b(0xbf);p._d(a+key.length+7);p.movEcx(count);
    const l='bytes'+serial++;p.label(l);
    // Two nibbles per source byte; preserves ECX/ESI/EDI except loop advance.
    p._b(0x0f,0xb6,0x06,0x89,0xc2,0xc1,0xe8,4,0x8a,0x80);p._d(digits);
    p._b(0x88,0x07,0x83,0xe2,15,0x8a,0x82);p._d(digits);
    p._b(0x88,0x47,1,0x46,0x83,0xc7,2);p.decEcx();p.jnz(l);
    p.movEax(a);p.movEcx(s.length);p.call('write');maximumTextBytes+=s.length;
  }
  function resolve(module,name) {
    const n=data('export'+serial++,name);api('GetProcAddress',[module,n]);p.storeEax(name);
    const missing='missing'+serial++,done='resolved'+serial++;
    p.testEax();p.jz(missing);text('API.'+name+'=PRESENT');p.jmp(done);
    p.label(missing);text('API.'+name+'=MISSING');p.label(done);
  }
  p.label('entry');
  api('CreateDirectoryA',[ptr('runDir'),0]);p.testEax();p.jz('directoryFail');
  api('CreateFileA',[ptr('outFile'),0x40000000,0,0,1,0x80,0]);p.storeEax('file');
  p.cmpEax(0xffffffff);p.jz('ioFail');
  text('CW5432 BEGIN schema=1 reference=OWNER_REAL_WINDOWS_ONLY');
  value('CASE.COUNT',CASES.length);value('MASK.COUNT',MASKS.length);
  value('MAX.CLASSIFICATION.CALLS',CASES.length*17*2);
  api('GetVersionExA',[ptr('os')]);p.storeEax('tmp');value('OS.GetVersionExA','tmp');
  for(const [name,off] of [['major',4],['minor',8],['build',12],['platform',16]]) {
    p.dataAddr.set('os.'+name,ptr('os')+off);value('OS.'+name,'os.'+name);
  }
  stringHex('OS.CSD',ptr('os')+20,128);
  for(const name of ['GetACP','GetOEMCP','GetThreadLocale','GetUserDefaultLCID']) {
    api(name);p.storeEax('tmp');value('OS.'+name,'tmp');
  }
  api('LoadLibraryA',[ptr('dll')]);p.storeEax('module');
  p.testEax();p.jnz('haveCRT');text('MODULE.MSVCRT=MISSING');
  for(const name of [...APIS,'setlocale'])text('API.'+name+'=MISSING');
  p.jmp('finish');
  p.label('haveCRT');text('MODULE.MSVCRT=PRESENT');
  api('GetModuleFileNameA',['module',ptr('modulePath'),260]);p.storeEax('tmp');value('MODULE.pathLength','tmp');
  p.loadEax('tmp');p.testEax();p.jz('identityUnavailable');
  p.cmpEax(260);p._b(0x0f,0x83);p._rel('identityUnavailable');
  stringHex('MODULE.path',ptr('modulePath'),260);
  // File identity only: open that loaded module path, query size, close.
  // No ReadFile, directory enumeration, DLL byte return, or hash of OS bytes.
  api('CreateFileA',[ptr('modulePath'),0,3,0,3,0x80,0]);p.storeEax('tmp');
  p.cmpEax(0xffffffff);p.jz('sizeUnavailable');
  api('SetLastError',[0]);api('GetFileSize',['tmp',ptr('sizeHigh')]);p.storeEax('status');
  api('GetLastError');p.storeEax('sizeError');
  value('MODULE.sizeLow','status');value('MODULE.sizeHigh','sizeHigh');value('MODULE.sizeLastError','sizeError');
  api('CloseHandle',['tmp']);p.jmp('sizeDone');
  p.label('sizeUnavailable');text('MODULE.size=UNAVAILABLE');p.label('sizeDone');
  api('LoadLibraryA',[ptr('versionDll')]);p.storeEax('versionModule');
  p.testEax();p.jz('versionUnavailable');
  for(const name of ['GetFileVersionInfoSizeA','GetFileVersionInfoA','VerQueryValueA'])resolve('versionModule',name);
  for(const name of ['GetFileVersionInfoSizeA','GetFileVersionInfoA','VerQueryValueA']){p.loadEax(name);p.testEax();p.jz('versionUnavailable');}
  indirect('GetFileVersionInfoSizeA',[ptr('modulePath'),ptr('tmp')]);p.storeEax('status');
  p.testEax();p.jz('versionUnavailable');p.cmpEax(65536);p._b(0x0f,0x87);p._rel('versionUnavailable');
  indirect('GetFileVersionInfoA',[ptr('modulePath'),0,'status',ptr('versionInfo')]);p.testEax();p.jz('versionUnavailable');
  indirect('VerQueryValueA',[ptr('versionInfo'),ptr('root'),ptr('versionPtr'),ptr('versionLen')]);
  p.testEax();p.jz('versionUnavailable');p.loadEax('versionLen');p.cmpEax(52);p._b(0x0f,0x82);p._rel('versionUnavailable');
  p.loadEax('versionPtr');p.testEax();p.jz('versionUnavailable');
  p._b(0x8b,0x00);p.cmpEax(0xfeef04bd);p.jnz('versionUnavailable');
  for(const [name,off] of [['fileMS',8],['fileLS',12],['productMS',16],['productLS',20]]) {
    p.loadEax('versionPtr');p._b(0x8b,0x40,off);p.storeEax('status');value('MODULE.version.'+name,'status');
  }
  p.jmp('identityDone');p.label('versionUnavailable');text('MODULE.version=UNAVAILABLE');p.jmp('identityDone');
  p.label('identityUnavailable');text('MODULE.path/size/version=UNAVAILABLE');p.label('identityDone');
  for(const name of [...APIS,'setlocale'])resolve('module',name);
  p.loadEax('setlocale');p.testEax();p.jz('localeUnavailable');
  indirect('setlocale',[2,0],true);copyLocale(ptr('original'));p.storeEax('originalOK');
  p.testEax();p.jz('localeUnavailable');stringHex('LOCALE.original',ptr('original'),256);
  for(const [phase,locale] of [['C','C'],['USER','user']]) {
    indirect('setlocale',[2,ptr(locale)],true);p.storeEax('tmp');
    p.movEax(1);p.storeEax('restoreNeeded');p.loadEax('tmp');p.testEax();p.jz('skip'+phase);
    copyLocale(ptr('localeCopy'));p.testEax();p.jz('skip'+phase);
    stringHex('LOCALE.'+phase,ptr('localeCopy'),256);p.call('measure'+phase);p.jmp('after'+phase);
    p.label('skip'+phase);text('LOCALE.'+phase+'=FAILED_OR_TOO_LONG;NO_ROWS');p.label('after'+phase);
  }
  p.call('restore');p.jmp('finish');
  p.label('localeUnavailable');text('LOCALE=MISSING_OR_QUERY_TOO_LONG;UNCHANGED;NO_ROWS');
  p.label('finish');text('CW5432 COMPLETE restore=OK_OR_NOT_NEEDED');
  api('CloseHandle',['file']);p.testEax();p.jz('ioFail');
  api('ExitProcess',[0]);p._b(0xcc);

  // One bounded table loop per phase/API. Each table row stores the exact
  // 32-bit cdecl scalar, mask, output-line address/length and raw-value field.
  const rows=[];
  for(const phase of ['C','USER']) {
    p.label('measure'+phase);
    for(const name of APIS) {
      const end='end'+phase+name,loop='loop'+phase+name;
      p.loadEax(name);p.testEax();p.jz(end);
      const records=[];
      for(const scalar of CASES)for(const mask of name==='iswspace'?[8]:MASKS) {
        const prefix=`L=${phase} API=${name} CH=${hex(scalar)} MASK=${hex(mask)} RAW=`;
        const line=prefix+'00000000\r\n',a=data('row'+serial++,Buffer.from(line));
        const r=Buffer.alloc(20);[scalar,mask,a,line.length,a+prefix.length].forEach((v,i)=>r.writeUInt32LE(v,i*4));records.push(r);
        rows.push({phase,api:name,scalar,mask,line});maximumTextBytes+=line.length;
      }
      const table=data('table'+phase+name,Buffer.concat(records));
      p._b(0xbb);p._d(table);p._b(0xbd);p._d(records.length);p.label(loop);
      if(name!=='iswspace')p._b(0xff,0x73,4); // push mask
      p._b(0xff,0x33); // push scalar
      p._b(0xff,0x15);p._d(ptr(name));p._b(0x83,0xc4,name==='iswspace'?4:8);
      p._b(0x8b,0x53,16);p.call('hex32');
      p._b(0x8b,0x43,8,0x8b,0x4b,12);p.call('write');
      p._b(0x83,0xc3,20,0x4d);p.jnz(loop);p.label(end);
    }
    p.ret();
  }
  p.label('restore');p.loadEax('restoreNeeded');p.testEax();p.jz('restored');
  indirect('setlocale',[2,ptr('original')],true);p.testEax();p.jz('restoreFail');
  p._b(0x56,0x57,0x89,0xc6,0xbf);p._d(ptr('original'));p.movEcx(256);
  p.label('restoreCompare');p._b(0x8a,0x06,0x3a,0x07);p.jnz('restoreFail');
  p._b(0x46,0x47,0x84,0xc0);p.jz('restoreEqual');p.decEcx();p.jnz('restoreCompare');p.jmp('restoreFail');
  p.label('restoreEqual');p._b(0x5f,0x5e);
  p.movEax(0);p.storeEax('restoreNeeded');p.label('restored');p.ret();
  p.label('write');p._b(0x60); // PUSHAD preserves table/counter and hex callers.
  p.push(0);p.push(ptr('written'));p._b(0x51,0x50);p.pushMem('file');p.callImport('WriteFile');
  p.testEax();p.jz('ioFail');p.loadEax('written');p._b(0x3b,0x44,0x24,24); // saved ECX in PUSHAD frame
  p.jnz('ioFail');p._b(0x61);p.ret();
  p.label('hex32');p._b(0x60);p.movEcx(8);p.label('digit');
  p._b(0xc1,0xc0,4,0x89,0xc3,0x83,0xe3,15,0x8a,0x9b);p._d(digits);
  p._b(0x88,0x1a,0x42);p.decEcx();p.jnz('digit');p._b(0x61);p.ret();
  p.label('copy256');p.testEax();p.jz('copyFailed');p._b(0x56,0x57,0x89,0xc6,0x89,0xd7);p.movEcx(256);
  p.label('copyByte');p._b(0x8a,0x06,0x88,0x07,0x46,0x47,0x84,0xc0);p.jz('copyGood');p.decEcx();p.jnz('copyByte');
  p._b(0x5f,0x5e);p.label('copyFailed');p.movEax(0);p.ret();
  p.label('copyGood');p._b(0x5f,0x5e);p.movEax(1);p.ret();
  p.label('directoryFail');p.movEax(80);p.jmp('reportFail');
  p.label('ioFail');p.movEax(90);p.storeEax('status');p.call('restore');p.loadEax('status');p.jmp('reportFail');
  p.label('restoreFail');p.movEax(91);
  p.label('reportFail');p.storeEax('status');
  const errorText='CW5432 ERROR: exit 80=new RUN5432 required; 90=I/O; 91=locale restore. Return partial TXT and exit code.\r\n';
  const err=data('error',errorText);
  api('GetStdHandle',[0xfffffff4]);p.storeEax('tmp');api('WriteFile',['tmp',err,errorText.length,ptr('written'),0]);
  api('ExitProcess',['status']);p._b(0xcc);
  const image=p.build('entry');image.writeUInt16LE(3,0x58+68); // console subsystem, Win32 4.0
  return {image,pe:p,rows,sites,maximumTextBytes,maximumClassificationCalls:CASES.length*17*2};
}

function readme(program) {
  return `CW5432 authored MSVCRT scalar reference, schema 1\r\n\r\n`+
    `OWNER: use a real Windows VM. Run ONCE in a NEW C:\\CW5432.\r\n`+
    `Copy only this packet there; do not supply MSVCRT.DLL or any other DLL.\r\n`+
    `No Node, compiler or PowerShell is needed on Windows. From COMMAND.COM:\r\n`+
    `  C:\r\n  CD \\CW5432\r\n  RUNONCE.BAT\r\n`+
    `The batch prints VER and the exact defined exit status; record both.\r\n`+
    `Use an owner outer bound of at most 45 seconds. No automated retry.\r\n`+
    `Normal execution is finite, without sleeps, child processes or termination.\r\n`+
    `Creates RUN5432 and RUN5432\\CW5432.TXT exclusively. Existing RUN5432\r\n`+
    `refuses exit 80. Write/open/close errors exit 90; restore failure exits 91.\r\n`+
    `Only exit 0 plus COMPLETE makes a complete packet; return partial failures too.\r\n`+
    `Return the TXT, provided SHA256SUMS + packet.json, actual OS/build from the\r\n`+
    `VM UI, and exit status. Non-Win98 answers are version-specific, not Win98 proof.\r\n\r\n`+
    `${CASES.length} distinct WCHAR code units: ASCII 0..127 plus inventory.json.\r\n`+
    `D800/DC00 are surrogate code units, not Unicode scalar values. FFFF is\r\n`+
    `the unsigned-short WEOF bit pattern; no out-of-domain signed-int tests.\r\n`+
    `Masks: ZERO=0 SPACE=8 ALPHA=103 DIGIT=4 ALPHA|DIGIT|SPACE=10F,\r\n`+
    `BLANK=40 CONTROL=20 SPACE|CONTROL=28 (all hex). iswspace has implicit 8.\r\n`+
    `At most ${program.maximumClassificationCalls} classification calls, ${program.maximumTextBytes} TXT bytes.\r\n`+
    `Each result records locale phase, API, input code unit, mask and raw EAX\r\n`+
    `as eight ASCII hex digits. No expected classification result is compiled in.\r\n`+
    `API availability is PRESENT/MISSING; missing optional exports cause no rows.\r\n`+
    `Only KERNEL32 baseline imports; MSVCRT and VERSION APIs resolve dynamically.\r\n`+
    `Process-only LC_CTYPE=2: copy query result (<=255 bytes plus NUL), try C\r\n`+
    `and current user locale empty string, log returned locale, restore copied\r\n`+
    `original before exit, also on I/O failure. Missing/query-too-long leaves\r\n`+
    `locale unchanged and emits NO_ROWS. Failure to select a locale skips its rows.\r\n`+
    `No OS regional settings, ACP or configuration changes. No registry/services/\r\n`+
    `network/install, directory scans or OS DLL contents read/returned.\r\n`+
    `MODULE.path.bytes and LOCALE.*.bytes encode bounded NUL-padded ANSI bytes\r\n`+
    `as hex. OS fields are raw GetVersionExA; compare actual VM build manually\r\n`+
    `because modern compatibility modes can report a substituted version.\r\n`+
    `Loaded module path, file size and optional fixed file/product version are\r\n`+
    `recorded; absent version metadata is UNAVAILABLE. No OS DLL hash is taken.\r\n`+
    `MSVCRT loads by standard Windows loader search: keep packet directory clean.\r\n`+
    `Primary interface/mask sources (modern docs, NOT historical result oracle):\r\n`+
    SOURCES.join('\r\n')+'\r\n\r\n'+
    `Recovery on author box: node tools/gen-msvcrt-wide-reference.js NEW_DIRECTORY\r\n`+
    `Generator and MiniPe source copies are supplied for review/recovery.\r\n`;
}
function generate(directory) {
  // mkdir without recursive/exist fallback intentionally refuses every existing
  // directory, including empty ones, and never overwrites a packet.
  const program=makeProgram();
  fs.mkdirSync(directory);
  const files={
    'CW5432.EXE':program.image,'README.TXT':readme(program),
    'RUNONCE.BAT':'@echo off\r\nver\r\nCW5432.EXE\r\nif errorlevel 92 goto unexpected\r\n'+
      'if errorlevel 91 goto restore\r\nif errorlevel 90 goto io\r\nif errorlevel 81 goto unexpected\r\n'+
      'if errorlevel 80 goto exists\r\nif errorlevel 1 goto unexpected\r\necho CW5432 exit=0\r\ngoto end\r\n'+
      ':exists\r\necho CW5432 exit=80 directory already exists\r\ngoto end\r\n'+
      ':io\r\necho CW5432 exit=90 I/O failure\r\ngoto end\r\n'+
      ':restore\r\necho CW5432 exit=91 locale restore failed\r\ngoto end\r\n'+
      ':unexpected\r\necho CW5432 unexpected exit or launch failure; record this screen\r\n:end\r\n',
    'inventory.json':JSON.stringify({schema:1,caseCount:CASES.length,cases:CASES.map(hex),masks:MASKS.map(hex),
      phases:['C','USER'],apis:APIS,maximumClassificationCalls:program.maximumClassificationCalls,
      maximumTextBytes:program.maximumTextBytes,expectedNativeAnswers:null},null,2)+'\n',
    'generator.js':fs.readFileSync(__filename),'mini-pe.js':fs.readFileSync(path.join(__dirname,'../test/helpers/mini-pe.js')),
    'RECOVER.TXT':'Place generator.js at tools/gen-msvcrt-wide-reference.js and mini-pe.js at test/helpers/mini-pe.js. Run Node 24 generator with a NEW nonexistent output directory. Packet files are deterministic.\r\n'};
  const records=Object.entries(files).map(([file,bytes])=>({file,bytes:Buffer.byteLength(bytes),sha256:sha(bytes)}));
  files['packet.json']=JSON.stringify({schema:1,id:'CW5432',classificationReferenceObtained:false,
    sources:SOURCES,records},null,2)+'\n';
  files.SHA256SUMS=Object.entries(files).map(([file,bytes])=>sha(bytes)+'  '+file).join('\r\n')+'\r\n';
  for(const [file,bytes] of Object.entries(files))fs.writeFileSync(path.join(directory,file),bytes,{flag:'wx'});
  return {directory,exeSHA256:sha(program.image),files:Object.keys(files)};
}
if(require.main===module) {
  if(process.argv.length!==3)throw Error('usage: node tools/gen-msvcrt-wide-reference.js NEW_NONEXISTENT_DIRECTORY');
  console.log(JSON.stringify(generate(path.resolve(process.argv[2])),null,2));
}
module.exports={makeProgram,generate,CASES,MASKS,APIS,IMPORTS};

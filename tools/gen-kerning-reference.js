#!/usr/bin/env node
'use strict';
// Original authored GDI compatibility reference preparation. No native answers.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {MiniPe}=require('../test/helpers/mini-pe');
const {makeFonts}=require('./kerning-reference-fonts.cjs');
const MAX_TOTAL=64,MAX_CAPACITY=65,GUARD_BYTES=16,BUFFER_BYTES=552,SENTINEL=0x5184abcd;
const KERNEL=['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess',
  'GetCommandLineA','lstrlenA','lstrcmpA','GetModuleHandleA','GetProcAddress','GetVersionExA','GetACP',
  'CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'];
const GDI=['AddFontResourceA','RemoveFontResourceA','CreateCompatibleDC','DeleteDC','CreateFontA',
  'SelectObject','DeleteObject','GetTextFaceA','GetTextMetricsA','SetMapMode','GetMapMode',
  'SetWindowExtEx','SetViewportExtEx','GetWindowExtEx','GetViewportExtEx'];
const FAMILIES=['Kerning5180Regular','Kerning5180Second','Kerning5180Symbol','Kerning5180NoTable'];
const FONT_FILES=['K5184R.TTF','K5184B.TTF','K5184S.TTF','K5184N.TTF'];
const MATRIX=[];
for(let face=0;face<4;face++)for(const charset of face===2?[2]:[0,128,136])
  for(const height of [-100,-200])MATRIX.push({face,charset,height,mapped:0});
MATRIX.push({face:0,charset:0,height:-100,mapped:1});
function capacities(total) {
  if(!Number.isInteger(total)||total<0||total>64)throw Error('native total outside finite bound');
  return [...new Set([0,1,...(total?[total-1]:[]),total,total+1])];
}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function makeProbe() {
  const p=new MiniPe({imports:{'KERNEL32.dll':KERNEL,'GDI32.dll':GDI}});
  let serial=0;
  const str=s=>p.data('s'+serial++,s);
  const alloc=(n,b)=>p.data(n,b);
  for(const n of ['file','written','result','error','status','dc','font','oldfont','gdi','fnA','fnW','fn',
    'api','face','height','charset','mapped','caseId','ret','lastError','total','capacity','output',
    'seenCount','seenIndex','pairIndex','scratch','command','childRole','childProcess','childThread','created','wait','exitOK','exitCode'])alloc(n,4);
  const filenames=FONT_FILES.map(str),faces=FAMILIES.map(str);
  const registered=FONT_FILES.map((_,i)=>alloc('registered'+i,4));
  const guarded=alloc('guarded',BUFFER_BYTES),pairOutput=guarded+16;
  const actualFace=alloc('actualFace',64),metrics=alloc('metrics',56);
  const windowExt=alloc('windowExt',8),viewportExt=alloc('viewportExt',8),seen=alloc('seen',20);
  const osbuf=Buffer.alloc(148);osbuf.writeUInt32LE(148);const os=alloc('os',osbuf);
  const siBuffer=Buffer.alloc(68);siBuffer.writeUInt32LE(68);const si=alloc('si',siBuffer),pi=alloc('pi',16);
  // Aliases into PROCESS_INFORMATION, never a hard-coded emulator region.
  p.dataAddr.set('childProcess',pi);p.dataAddr.set('childThread',pi+4);
  const hex=str('0123456789ABCDEF'),line=alloc('scalar',10),dump=alloc('dump',BUFFER_BYTES*2+2);
  const childCommand=str('KR5184.EXE /child'),executable=str('.\\KR5184.EXE');
  const hostOutput=str('K5184H.TXT'),childOutput=str('K5184D.TXT');
  function api(n,args=[]) {
    for(const a of [...args].reverse())typeof a==='string'?p.pushMem(a):p.push(a);
    p.callImport(n);
  }
  function set(n,v){p.movEax(v);p.storeEax(n);}
  function copy(to,from){p.loadEax(from);p.storeEax(to);}
  function callPtr(n,args){for(const a of [...args].reverse())typeof a==='string'?p.pushMem(a):p.push(a);p._b(0xff,0x15);p._d(p.addr(n));}
  function emitWrite(addr,bytes) {
    api('WriteFile',['file',addr,bytes,p.addr('written'),0]);p.testEax();p.jz('ioFailure');
    p.loadEax('written');p.cmpEax(bytes);p.jnz('ioFailure');
  }
  function text(s){const b=Buffer.from(s,'ascii');emitWrite(alloc('text'+serial++,b),b.length);}
  function log(key,value) {
    if(typeof value==='string')p.loadEax(value);else p.movEax(value);
    // PUSHAD in hex32 preserves the value and registers across formatting.
    p._b(0xba);p._d(line);p.call('hex32');text(key+'=');emitWrite(line,10);
  }
  function raw(key,addr,bytes) {
    text(key+'=');p._b(0xbe);p._d(addr);p._b(0xbf);p._d(dump);p.movEcx(bytes);p.call('hexBytes');emitWrite(dump,bytes*2+2);
  }
  function checked(name,args,target) {
    api('SetLastError',[SENTINEL]);api(name,args);p.storeEax('ret');
    if(target) {
      // Acquire custody before any fallible log write; HGDI_ERROR is no object.
      if(target==='oldfont') {const skip='noOldFont'+serial++;p.cmpEax(0xffffffff);p.jz(skip);p.storeEax(target);p.label(skip);}
      else p.storeEax(target);
    }
    api('GetLastError');p.storeEax('lastError');log(name+'.return','ret');log(name+'.lastError','lastError');
    p.loadEax('ret');p.testEax();p.jz('prerequisiteFailure');
  }
  function clear(addr,bytes,value=0) {p._b(0xbf);p._d(addr);p.movEax(value);p.movEcx(bytes);p._b(0xfc,0xf3,0xaa);}
  function open(addr) {
    api('CreateFileA',[addr,0x40000000,0,0,1,0x80,0]);p.storeEax('file'); // CREATE_NEW: never overwrite evidence
    p.cmpEax(0xffffffff);p.jz('noFile');
  }
  function removeFonts() {
    for(let i=3;i>=0;i--) {
      p.loadEax(registered[i]);p.testEax();p.jz('removeSkip'+i);
      checkedCleanup('RemoveFontResourceA',[filenames[i]]);set(registered[i],0);p.label('removeSkip'+i);
    }
  }
  function checkedCleanup(name,args) {
    api('SetLastError',[SENTINEL]);api(name,args);p.storeEax('ret');api('GetLastError');p.storeEax('lastError');
    log('cleanup.'+name+'.return','ret');log('cleanup.'+name+'.lastError','lastError');
    p.loadEax('ret');p.testEax();const ok='cleanupOK'+serial++;p.jnz(ok);set('status',36);p.label(ok);
  }
  p.label('entry');p._b(0xfc);api('GetCommandLineA');p.storeEax('command');api('lstrlenA',['command']);
  p.cmpEax(7);p._b(0x0f,0x82);p._rel('host'); // unsigned length < 7
  p._b(0x03,0x05);p._d(p.addr('command'));p._b(0x83,0xe8,7);
  p.push(str(' /child'));p.pushEax();p.callImport('lstrcmpA');p.testEax();p.jz('child');
  p.label('host');
  open(hostOutput);text('KerningReference5184 HOST; authored inputs; no expected Windows answers\r\n');
  log('deadline.ms',45000);
  // The host owns legacy session font registrations, so it can also remove
  // them after a child timeout on Win98. No Fonts registry writes or WM_FONTCHANGE.
  for(let i=0;i<4;i++) {
    log('font.index',i);checked('AddFontResourceA',[filenames[i]],registered[i]);
  }
  checked('CreateProcessA',[executable,childCommand,0,0,0,0,0,0,si,pi],'created');
  api('WaitForSingleObject',['childProcess',45000]);p.storeEax('wait');log('child.wait','wait');
  p.loadEax('wait');p.testEax();p.jz('childDone');
  set('status',124);checkedCleanup('TerminateProcess',['childProcess',124]);
  api('WaitForSingleObject',['childProcess',1000]);p.storeEax('wait');log('child.cleanupWait','wait');
  p.loadEax('wait');p.testEax();p.jz('childDone');set('status',37);
  p.label('childDone');set('exitCode',0xcccccccc);
  checkedCleanup('GetExitCodeProcess',['childProcess',p.addr('exitCode')]);log('child.exitCode','exitCode');
  p.loadEax('exitCode');p.testEax();p.jz('hostClose');p.loadEax('status');p.testEax();p.jnz('hostClose');copy('status','exitCode');
  p.label('hostClose');checkedCleanup('CloseHandle',['childThread']);checkedCleanup('CloseHandle',['childProcess']);
  set('created',0);p.jmp('cleanupHost');
  p.label('child');set('childRole',1);open(childOutput);
  text('KerningReference5184 DATA; real Windows only; hex scalars and byte-order-preserving raw hex\r\n');
  checked('GetVersionExA',[os]);raw('os.OSVERSIONINFOA',os,148);
  api('GetACP');p.storeEax('scratch');log('actual.ACP','scratch');
  checked('GetModuleHandleA',[str('GDI32.dll')]);copy('gdi','ret');
  for(const width of ['A','W']) {
    api('SetLastError',[SENTINEL]);api('GetProcAddress',['gdi',str('GetKerningPairs'+width)]);p.storeEax('fn'+width);
    api('GetLastError');p.storeEax('lastError');log('function.'+width+'.address','fn'+width);log('function.'+width+'.lookupError','lastError');
    p.loadEax('fn'+width);p.testEax();p.jz('unsupported');
  }
  checked('CreateCompatibleDC',[0],'dc');
  MATRIX.forEach((c,i)=> {
    set('caseId',i);set('face',faces[c.face]);set('height',c.height);set('charset',c.charset);set('mapped',c.mapped);p.call('case');
  });
  p.jmp('cleanupChild');
  p.label('case');log('case.id','caseId');log('requested.face.pointer','face');
  log('requested.height','height');log('requested.charset','charset');log('requested.mapped','mapped');
  checked('SetMapMode',['dc',1]);
  p.loadEax('mapped');p.testEax();p.jz('mapReady');
  checked('SetMapMode',['dc',8]);checked('SetWindowExtEx',['dc',100,100,0]);checked('SetViewportExtEx',['dc',200,100,0]);
  p.label('mapReady');
  checked('GetMapMode',['dc']);log('actual.mapMode','ret');
  checked('GetWindowExtEx',['dc',windowExt]);raw('actual.windowExt',windowExt,8);
  checked('GetViewportExtEx',['dc',viewportExt]);raw('actual.viewportExt',viewportExt,8);
  checked('CreateFontA',['height',0,0,0,400,0,0,0,'charset',0,0,0,0,'face'],'font');
  checked('SelectObject',['dc','font'],'oldfont');p.cmpEax(0xffffffff);p.jz('selectFailure');
  clear(actualFace,64);checked('GetTextFaceA',['dc',64,actualFace]);raw('actual.face.ascii64',actualFace,64);
  api('lstrcmpA',[actualFace,'face']);p.testEax();p.jnz('faceMismatch');
  clear(metrics,56);checked('GetTextMetricsA',['dc',metrics]);raw('actual.TEXTMETRICA',metrics,56);
  p.loadEax(metrics);p.storeEax('scratch');log('actual.height','scratch');
  p._b(0x0f,0xb6,0x05);p._d(metrics+52);p.storeEax('scratch');log('actual.charset','scratch');
  p._b(0x3b,0x05);p._d(p.addr('charset'));p._b(0x0f,0x95,0xc0,0x0f,0xb6,0xc0);p.storeEax('scratch');log('charset.fallback','scratch');
  copy('fn','fnA');set('api',0x41);p.call('enumerate');copy('fn','fnW');set('api',0x57);p.call('enumerate');
  p.call('disposeFont');p.ret();
  p.label('enumerate');log('API.ascii','api');set('capacity',0);set('output',0);p.call('invoke');copy('total','result');p.call('checkSizing');
  set('capacity',1);p.call('invoke');p.call('checkSizing'); // ordinary NULL output with nonzero capacity
  set('seenCount',0);
  // Five candidates, bounded and deduplicated against at most five prior entries.
  for(let i=0;i<5;i++) {
    if(i===0)set('capacity',0);
    if(i===1)set('capacity',1);
    if(i>=2){p.loadEax('total');if(i===2){p.testEax();p.jz('candidateNext'+i);p._b(0x48);}if(i===4)p._b(0x40);p.storeEax('capacity');}
    set('seenIndex',0);p.label('dedup'+i);p.loadEax('seenIndex');p._b(0x3b,0x05);p._d(p.addr('seenCount'));p.jz('unique'+i);
    p._b(0x8b,0x04,0x85);p._d(seen);p._b(0x3b,0x05);p._d(p.addr('capacity'));p.jz('candidateNext'+i);
    p.incMem('seenIndex');p.jmp('dedup'+i);p.label('unique'+i);
    p.loadEax('seenCount');p._b(0x89,0xc1);p.loadEax('capacity');p._b(0x89,0x04,0x8d);p._d(seen);p.incMem('seenCount');
    set('output',pairOutput);p.call('invoke');p.label('candidateNext'+i);
  }
  p.ret();
  p.label('checkSizing');p.loadEax('result');p.testEax();p.jnz('sizingOK');
  p.loadEax('error');p.testEax();p.jz('sizingOK');p.cmpEax(SENTINEL);p.jnz('sizingFailure');
  p.label('sizingOK');p.ret();
  p.label('invoke');clear(guarded,BUFFER_BYTES,0xa5);log('call.capacity','capacity');log('call.output','output');
  api('SetLastError',[SENTINEL]);callPtr('fn',['dc','capacity','output']);p.storeEax('result');
  api('GetLastError');p.storeEax('error');log('call.return','result');log('call.lastError','error');
  raw('call.guarded.rawHex',guarded,BUFFER_BYTES);
  // No loop depends on native count. Even unexpected results are dumped first.
  p.loadEax('result');p.cmpEax(64);p._b(0x0f,0x87);p._rel('countFailure');
  p.loadEax('error');p.cmpEax(120);p.jz('unsupported');
  p.loadEax('output');p.testEax();p.jz('invokeDone');
  p.loadEax('result');p._b(0x3b,0x05);p._d(p.addr('capacity'));p._b(0x0f,0x87);p._rel('countFailure');
  set('pairIndex',0);p.label('pairRecord');p.loadEax('pairIndex');p._b(0x3b,0x05);p._d(p.addr('result'));p.jz('invokeDone');
  log('pair.index','pairIndex');text('pair.raw8=');
  p.loadEax('pairIndex');p._b(0xc1,0xe0,3,0x03,0x05);p._d(p.addr('output'));p._b(0x89,0xc6,0xbf);p._d(dump);p.movEcx(8);p.call('hexBytes');emitWrite(dump,18);
  p.incMem('pairIndex');p.jmp('pairRecord');p.label('invokeDone');p.ret();
  p.label('disposeFont');
  p.loadEax('oldfont');p.testEax();p.jz('deleteFont');checkedCleanup('SelectObject',['dc','oldfont']);set('oldfont',0);
  p.label('deleteFont');p.loadEax('font');p.testEax();p.jz('fontDisposed');checkedCleanup('DeleteObject',['font']);set('font',0);
  p.label('fontDisposed');p.ret();
  p.label('unsupported');text('ERROR unsupported function (missing export or ERROR_CALL_NOT_IMPLEMENTED); no empty-kerning claim\r\n');set('status',32);p.jmp('cleanupChild');
  p.label('countFailure');text('ERROR native count exceeds 64 or output capacity; finite probe stopped\r\n');set('status',33);p.jmp('cleanupChild');
  p.label('faceMismatch');text('ERROR exact selected face mismatch; finite probe stopped\r\n');set('status',34);p.jmp('cleanupChild');
  p.label('selectFailure');set('oldfont',0);p.jmp('prerequisiteFailure');
  p.label('sizingFailure');text('ERROR NULL-output sizing failed with explicit LastError; finite probe stopped\r\n');set('status',38);p.jmp('cleanupChild');
  p.label('prerequisiteFailure');text('ERROR necessary native prerequisite failed; finite probe stopped\r\n');set('status',35);
  p.loadEax('dc');p.testEax();p.jnz('cleanupChild');p.jmp('cleanupHost');
  p.label('cleanupChild');p.call('disposeFont');p.loadEax('dc');p.testEax();p.jz('finish');checkedCleanup('DeleteDC',['dc']);set('dc',0);p.jmp('finish');
  p.label('cleanupHost');removeFonts();p.jmp('finish');
  p.label('finish');log('process.status','status');api('CloseHandle',['file']);api('ExitProcess',['status']);p.jmp('noFile');
  // Write failures still close resources. Suppress further writes by using a
  // host-only cleanup path (otherwise a failed logging disk could recurse).
  p.label('ioFailure');
  p.loadEax('childRole');p.testEax();p.jnz('ioChild');
  p.loadEax('created');p.testEax();p.jz('ioFonts');api('TerminateProcess',['childProcess',90]);api('WaitForSingleObject',['childProcess',1000]);api('CloseHandle',['childThread']);api('CloseHandle',['childProcess']);
  p.label('ioFonts');for(let i=3;i>=0;i--){p.loadEax(registered[i]);p.testEax();p.jz('ioSkip'+i);api('RemoveFontResourceA',[filenames[i]]);p.label('ioSkip'+i);}p.jmp('ioExit');
  p.label('ioChild');p.loadEax('oldfont');p.testEax();p.jz('ioDelete');api('SelectObject',['dc','oldfont']);
  p.label('ioDelete');p.loadEax('font');p.testEax();p.jz('ioDC');api('DeleteObject',['font']);
  p.label('ioDC');p.loadEax('dc');p.testEax();p.jz('ioExit');api('DeleteDC',['dc']);
  p.label('ioExit');api('CloseHandle',['file']);p.label('noFile');api('ExitProcess',[90]);p.jmp('noFile');
  p.label('hex32');p._b(0x60);p.movEcx(8);p.label('digit');p._b(0xc1,0xc0,4,0x89,0xc3,0x83,0xe3,15,0x8a,0x9b);p._d(hex);
  p._b(0x88,0x1a,0x42);p.decEcx();p.jnz('digit');p._b(0x66,0xc7,0x02,13,10,0x61);p.ret();
  p.label('hexBytes');p._b(0x60);p.label('byte');p._b(0x0f,0xb6,0x06,0x89,0xc3,0xc1,0xeb,4,0x8a,0x93);p._d(hex);
  p._b(0x88,0x17,0x47,0x83,0xe0,15,0x8a,0x90);p._d(hex);p._b(0x88,0x17,0x47,0x46);p.decEcx();p.jnz('byte');p._b(0x66,0xc7,0x07,13,10,0x61);p.ret();
  const image=p.build('entry');
  // Console subsystem: an ordinary command prompt invocation waits for the host.
  image.writeUInt16LE(3,image.readUInt32LE(60)+24+68);
  return {image,pe:p};
}
const REQUEST=`Please run the authored KerningReference5184 packet on your existing real Windows VM(s), ideally the relevant ACP1252, ACP932 and ACP950 environments. Do not change the system locale or ACP for this probe. Copy all five binary files into a fresh short ASCII directory (for example C:\\KR5184), open a command prompt there, and run exactly:\r\n\r\nKR5184.EXE\r\n\r\nReturn K5184H.TXT and K5184D.TXT unchanged, the VM Windows edition/build, and any visible launch error or missing output. Use a new directory for each run: CREATE_NEW deliberately refuses to overwrite output. The host waits at most 45 seconds for the child, then terminates it with a finite 1-second cleanup wait. The host temporarily registers only the four supplied CC0 TTFs using AddFontResourceA and removes its registrations at exit (also after child timeout); no registry, permanent font installation or privileged API. Do not interrupt the host while it is removing fonts. On a host crash/reboot, report that failure rather than treating partial output as a complete reference. A missing export, unsupported W function, failed font load or face mismatch is a useful explicit failure; please return the logs and stop. No Wine. Selected charset is logged independently of the actual system ACP; charset alone does not configure ACP. These observations will resolve alias membership/order, zero-valued pairs, ANSI DBCS WORD bytes and logical scaling; there are no expected native answers in this packet.\r\n`;
function generate(directory) {
  fs.mkdirSync(directory,{recursive:true});if(fs.readdirSync(directory).length)throw Error('choose a new empty packet directory');
  const {files,manifest}=makeFonts(),probe=makeProbe();
  const outputs=[['KR5184.EXE',probe.image],...files.map((f,i)=>[FONT_FILES[i],f.bytes])];
  const records=outputs.map(([file,b])=>{fs.writeFileSync(path.join(directory,file),b,{flag:'wx'});return {file,bytes:b.length,sha256:sha(b)};});
  const write=(n,s)=>fs.writeFileSync(path.join(directory,n),s,{flag:'wx'});
  write('REQUEST.TXT',REQUEST);write('FONTS.JSN',JSON.stringify(manifest,null,2)+'\n');
  write('PROTOCOL.JSN',JSON.stringify({version:1,maxTotal:64,maxCapacity:65,guardBytes:16,bufferBytes:552,
    sentinel:SENTINEL,hostWaitMs:45000,cleanupWaitMs:1000,maximumCalls:294,maximumOutputBytes:1048576,
    matrix:MATRIX,families:FAMILIES,fontFiles:FONT_FILES,records},null,2)+'\n');
  write('RECOVER.TXT','From the recorded main source commit, using Node 24: node tools/gen-kerning-reference.js CHOSEN_NEW_EMPTY_DIRECTORY\r\nDependencies: tracked test/helpers/mini-pe.js, tools/kerning-reference-fonts.cjs, test/fixtures/ttc-ebdt/bitmap.ttf. No scratch inputs. Compare HASHES.TXT before transfer.\r\n');
  const all=fs.readdirSync(directory).sort().map(file=>sha(fs.readFileSync(path.join(directory,file)))+'  '+file);
  write('HASHES.TXT',all.join('\r\n')+'\r\n');return records;
}
if(require.main===module){if(process.argv.length!==3)throw Error('usage: node tools/gen-kerning-reference.js NEW_EMPTY_DIRECTORY');console.log(JSON.stringify(generate(path.resolve(process.argv[2])),null,2));}
module.exports={makeProbe,generate,capacities,MATRIX,FAMILIES,FONT_FILES,REQUEST,KERNEL,GDI,MAX_TOTAL,MAX_CAPACITY,GUARD_BYTES,BUFFER_BYTES,SENTINEL};

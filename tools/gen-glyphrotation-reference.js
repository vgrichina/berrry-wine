#!/usr/bin/env node
'use strict';
// Original authored GDI compatibility reference preparation. No native answers.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {MiniPe}=require('../test/helpers/mini-pe');

const BUFFER_BYTES=4128, SENTINEL=0x76543210, MAX_PAYLOAD=4096;
const KERNEL=['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess','GetCommandLineA','lstrlenA','lstrcmpA','GetModuleHandleA','GetProcAddress','GetVersionExA','GetACP','CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'];
const GDI=['AddFontResourceA','RemoveFontResourceA','CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetTextFaceA','GetTextMetricsA','GetDeviceCaps'];
const FONT_FILES=['B5236.TTF'], FAMILIES=['Fixture Bitmap'];
const MATRICES=['00000100000000000000000000000100','00000000000001000000ffff00000000'];
const FONT_SHA='d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function makeProbe() {
  const p=new MiniPe({imports:{'KERNEL32.dll':KERNEL,'GDI32.dll':GDI}});
  let serial=0;
  const str=s=>p.data('s'+serial++,s);
  const alloc=(n,b)=>p.data(n,b);
  for(const n of ['file','written','result','error','status','dc','font','oldfont','gdi','fnA','fnW','fn',
    'api','face','height','charset','caseId','ret','lastError','capacity','output',
    'scratch','command','childRole','childProcess','childThread','created','wait','exitCode','matrix','format','needed','phase'])alloc(n,4);
  const filenames=FONT_FILES.map(str),faces=FAMILIES.map(str);
  const registered=FONT_FILES.map((_,i)=>alloc('registered'+i,4));
  const guarded=alloc('guarded',BUFFER_BYTES),payloadOutput=guarded+16;
  const gm=alloc('gm',20),matrices=MATRICES.map((h,i)=>alloc('mat'+i,Buffer.from(h,'hex')));
  const actualFace=alloc('actualFace',64),metrics=alloc('metrics',56);
  const osbuf=Buffer.alloc(148);osbuf.writeUInt32LE(148);const os=alloc('os',osbuf);
  const siBuffer=Buffer.alloc(68);siBuffer.writeUInt32LE(68);const si=alloc('si',siBuffer),pi=alloc('pi',16);
  // Aliases into PROCESS_INFORMATION, never a hard-coded emulator region.
  p.dataAddr.set('childProcess',pi);p.dataAddr.set('childThread',pi+4);
  const hex=str('0123456789ABCDEF'),line=alloc('scalar',10),dump=alloc('dump',BUFFER_BYTES*2+2);
  const childCommand=str('GR5236.EXE /child'),executable=str('.\\GR5236.EXE');
  const hostOutput=str('G5236H.TXT'),childOutput=str('G5236D.TXT');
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
    for(let i=0;i>=0;i--) {
      p.loadEax(registered[i]);p.testEax();p.jz('removeSkip'+i);
      checkedCleanup('RemoveFontResourceA',[filenames[i]],registered[i]);p.label('removeSkip'+i);
    }
  }
  function checkedCleanup(name,args,release) {
    api('SetLastError',[SENTINEL]);api(name,args);p.storeEax('ret');api('GetLastError');p.storeEax('lastError');
    // Drop custody before fallible logging: an I/O failure must not remove
    // another session registration or dispose the same handle twice.
    if(release)set(release,0);
    log('cleanup.'+name+'.return','ret');log('cleanup.'+name+'.lastError','lastError');
    p.loadEax('ret');const bad='cleanupBad'+serial++,ok='cleanupOK'+serial++;
    if(name==='SelectObject'){p.cmpEax(0xffffffff);p.jz(bad);}
    p.testEax();p.jnz(ok);p.label(bad);set('status',36);p.label(ok);
  }
  p.label('entry');p._b(0xfc);api('GetCommandLineA');p.storeEax('command');api('lstrlenA',['command']);
  p.cmpEax(7);p._b(0x0f,0x82);p._rel('host'); // unsigned length < 7
  p._b(0x03,0x05);p._d(p.addr('command'));p._b(0x83,0xe8,7);
  p.push(str(' /child'));p.pushEax();p.callImport('lstrcmpA');p.testEax();p.jz('child');
  p.label('host');
  open(hostOutput);text('GlyphRotationReference5236 HOST; authored inputs; no expected Windows answers\r\n');
  log('deadline.ms',45000);
  // The host owns legacy session font registrations, so it can also remove
  // them after a child timeout on Win98. No Fonts registry writes or WM_FONTCHANGE.
  for(let i=0;i<1;i++) {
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
  p.label('hostClose');checkedCleanup('CloseHandle',['childThread'],'childThread');checkedCleanup('CloseHandle',['childProcess'],'childProcess');
  set('created',0);p.jmp('cleanupHost');
  p.label('child');set('childRole',1);open(childOutput);
  text('GlyphRotationReference5236 DATA; real Windows only; hex scalars and byte-order-preserving raw hex\r\n');
  checked('GetVersionExA',[os]);raw('os.OSVERSIONINFOA',os,148);
  api('GetACP');p.storeEax('scratch');log('actual.ACP','scratch');
  checked('GetModuleHandleA',[str('GDI32.dll')]);copy('gdi','ret');
  for(const width of ['A','W']) {
    api('SetLastError',[SENTINEL]);api('GetProcAddress',['gdi',str('GetGlyphOutline'+width)]);p.storeEax('fn'+width);
    api('GetLastError');p.storeEax('lastError');log('function.'+width+'.address','fn'+width);log('function.'+width+'.lookupError','lastError');
    p.loadEax('fn'+width);p.testEax();p.jz('unsupported');
  }
  checked('CreateCompatibleDC',[0],'dc');
  api('GetDeviceCaps',['dc',12]);p.storeEax('scratch');log('display.BITSPIXEL','scratch');
  api('GetDeviceCaps',['dc',14]);p.storeEax('scratch');log('display.PLANES','scratch');
  set('face',faces[0]);set('height',-20);set('charset',0);
  log('requested.height','height');text('requested.face=Fixture Bitmap\r\n');
  checked('CreateFontA',['height',0,0,0,400,0,0,0,0,0,0,0,0,'face'],'font');
  checked('SelectObject',['dc','font'],'oldfont');p.cmpEax(0xffffffff);p.jz('selectFailure');
  clear(actualFace,64);checked('GetTextFaceA',['dc',64,actualFace]);raw('actual.face.ascii64',actualFace,64);
  api('lstrcmpA',[actualFace,'face']);p.testEax();p.jnz('faceMismatch');
  clear(metrics,56);checked('GetTextMetricsA',['dc',metrics]);raw('actual.TEXTMETRICA',metrics,56);
  for(const width of ['A','W']) for(let m=0;m<2;m++) for(let format=0;format<3;format++) {
    copy('fn','fn'+width);set('api',width.charCodeAt(0));set('matrix',matrices[m]);set('format',format);set('caseId',(width==='W'?6:0)+m*3+format);
    p.call('case');
  }
  p.jmp('cleanupChild');
  p.label('case');log('case.id','caseId');log('API.ascii','api');log('input.character',65);log('input.format','format');
  text('input.MAT2.rawHex=');p.loadEax('matrix');p._b(0x89,0xc6,0xbf);p._d(dump);p.movEcx(16);p.call('hexBytes');emitWrite(dump,34);
  set('phase',0);set('capacity',0);set('output',0);p.call('invoke');copy('needed','result');
  set('phase',1);copy('capacity','needed');set('output',payloadOutput);p.call('invoke');p.ret();
  p.label('invoke');clear(guarded,BUFFER_BYTES,0xa9);clear(gm,20,0xa7);
  log('call.phase','phase');log('call.capacity','capacity');log('call.output','output');
  api('SetLastError',[SENTINEL]);callPtr('fn',['dc',65,'format',gm,'capacity','output','matrix']);p.storeEax('result');
  api('GetLastError');p.storeEax('error');log('call.return','result');log('call.lastError','error');
  raw('call.GLYPHMETRICS.rawHex',gm,20);raw('call.guarded.rawHex',guarded,BUFFER_BYTES);
  text('after.MAT2.rawHex=');p.loadEax('matrix');p._b(0x89,0xc6,0xbf);p._d(dump);p.movEcx(16);p.call('hexBytes');emitWrite(dump,34);
  p.loadEax('error');p.cmpEax(120);p.jz('unsupported');
  p.loadEax('result');p.cmpEax(0xffffffff);p.jz('sizingFailure');p.cmpEax(MAX_PAYLOAD);p._b(0x0f,0x87);p._rel('countFailure');
  p.loadEax('phase');p.testEax();p.jz('invokeDone');p.loadEax('result');p._b(0x3b,0x05);p._d(p.addr('capacity'));p._b(0x0f,0x87);p._rel('countFailure');
  p.label('invokeDone');p.ret();
  p.label('disposeFont');
  p.loadEax('oldfont');p.testEax();p.jz('deleteFont');checkedCleanup('SelectObject',['dc','oldfont'],'oldfont');
  p.label('deleteFont');p.loadEax('font');p.testEax();p.jz('fontDisposed');checkedCleanup('DeleteObject',['font'],'font');
  p.label('fontDisposed');p.ret();
  p.label('unsupported');text('ERROR unsupported function (missing export or ERROR_CALL_NOT_IMPLEMENTED); no native answer\r\n');set('status',32);p.jmp('cleanupChild');
  p.label('countFailure');text('ERROR native count exceeds 4096 or output capacity; finite probe stopped\r\n');set('status',33);p.jmp('cleanupChild');
  p.label('faceMismatch');text('ERROR exact selected face mismatch; finite probe stopped\r\n');set('status',34);p.jmp('cleanupChild');
  p.label('selectFailure');set('oldfont',0);p.jmp('prerequisiteFailure');
  p.label('sizingFailure');text('ERROR GDI_ERROR; call failed; finite probe stopped\r\n');set('status',38);p.jmp('cleanupChild');
  p.label('prerequisiteFailure');text('ERROR necessary native prerequisite failed; finite probe stopped\r\n');set('status',35);
  p.loadEax('childRole');p.testEax();p.jnz('cleanupChild');p.jmp('cleanupHost');
  p.label('cleanupChild');p.call('disposeFont');p.loadEax('dc');p.testEax();p.jz('finish');checkedCleanup('DeleteDC',['dc'],'dc');p.jmp('finish');
  p.label('cleanupHost');removeFonts();p.jmp('finish');
  p.label('finish');log('process.status','status');api('CloseHandle',['file']);api('ExitProcess',['status']);p.jmp('noFile');
  // Write failures still attempt owned cleanup without further logging,
  // otherwise a failed logging disk could recurse.
  p.label('ioFailure');
  p.loadEax('childRole');p.testEax();p.jnz('ioChild');
  p.loadEax('childProcess');p.testEax();p.jz('ioThread');api('TerminateProcess',['childProcess',90]);api('WaitForSingleObject',['childProcess',1000]);api('CloseHandle',['childProcess']);
  p.label('ioThread');p.loadEax('childThread');p.testEax();p.jz('ioFonts');api('CloseHandle',['childThread']);
  p.label('ioFonts');for(let i=0;i>=0;i--){p.loadEax(registered[i]);p.testEax();p.jz('ioSkip'+i);api('RemoveFontResourceA',[filenames[i]]);p.label('ioSkip'+i);}p.jmp('ioExit');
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
const REQUEST=`Root review first. Owner manual request (not sent): copy GR5236.EXE and B5236.TTF unchanged into a fresh empty short ASCII directory C:\\GR5236 on a real Windows VM. Open a command prompt there and run exactly:\r\n\r\nGR5236.EXE\r\n\r\nReturn G5236H.TXT and G5236D.TXT unchanged, HASHES.TXT, and separately the actual VM Windows edition/build from the owner (not just GetVersionEx). Report missing outputs/launch errors and stop on failure. CREATE_NEW refuses existing logs. Host registers only its own supplied CC0 font temporarily; waits 45000ms then terminates child and joins for 1000ms before removing its own add. No permanent font registry/settings changes, WM broadcast, locale changes, admin or VM compiler/CRT/install required. Do not interrupt host cleanup. On crash/reboot report partial evidence as failure. W may be unsupported on Win98: retain explicit status and stop; do not infer an empty glyph. No expected Windows bitmap/rounding/stride answers are provided. Do not run through Wine.\r\n`;
function generate(directory) {
  if(fs.existsSync(directory))throw Error('choose a fresh nonexistent empty output directory');
  const font=fs.readFileSync(path.join(__dirname,'../test/fixtures/ttc-ebdt/bitmap.ttf'));
  if(sha(font)!==FONT_SHA)throw Error('unchanged CC0 font SHA mismatch');
  const probe=makeProbe();fs.mkdirSync(directory,{recursive:true});
  const write=(n,b)=>fs.writeFileSync(path.join(directory,n),b,{flag:'wx'});
  const records=[['GR5236.EXE',probe.image],['B5236.TTF',font]].map(([file,b])=>{write(file,b);return {file,bytes:b.length,sha256:sha(b)};});
  write('REQUEST.TXT',REQUEST);
  write('PROTOCOL.JSN',JSON.stringify({version:1,character:65,formats:[0,1,2],matrices:MATRICES,height:-20,face:'Fixture Bitmap',maxPayload:4096,bufferBytes:4128,guardBytes:16,gmBytes:20,hostWaitMs:45000,cleanupWaitMs:1000,maximumCalls:24,sentinel:SENTINEL,records,nativeAnswers:null},null,2)+'\n');
  write('RECOVER.TXT','From the recorded source commit: node tools/gen-glyphrotation-reference.js NEW_NONEXISTENT_DIRECTORY\r\nNode 24; tracked dependencies test/helpers/mini-pe.js and test/fixtures/ttc-ebdt/bitmap.ttf. No scratch inputs or C compiler. Compare all HASHES.TXT rows before transfer. Font is unchanged original authored CC0. Raw byte dumps only; no inferred stride/rounding.\r\n');
  write('HASHES.TXT',fs.readdirSync(directory).sort().map(n=>sha(fs.readFileSync(path.join(directory,n)))+'  '+n).join('\r\n')+'\r\n');return records;
}
if(require.main===module){if(process.argv.length!==3)throw Error('usage: node tools/gen-glyphrotation-reference.js NEW_NONEXISTENT_DIRECTORY');console.log(JSON.stringify(generate(path.resolve(process.argv[2])),null,2));}
module.exports={makeProbe,generate,MATRICES,FONT_SHA,REQUEST};

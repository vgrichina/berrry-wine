#!/usr/bin/env node
'use strict';
// Original authored public GDI compatibility probe. No native expected answers.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {MiniPe}=require('../test/helpers/mini-pe');
const {makeFonts}=require('./kerning-reference-fonts.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const CAPS=[0,1,28,59,60,61,91,92,93],OTHER_CAPS=[0,1,16,24,28,32,36,64,300];
const BUFFER_BYTES=332,SENTINEL=0x5228abcd;
const KERNEL=['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess',
  'GetCommandLineA','lstrlenA','lstrcmpA','GetModuleHandleA','GetProcAddress','GetVersionExA','GetACP',
  'MultiByteToWideChar','CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'];
const GDI=['AddFontResourceA','RemoveFontResourceA','CreateCompatibleDC','DeleteDC','SelectObject',
  'DeleteObject','GetTextFaceA','GetTextMetricsA','GetDeviceCaps','GetStockObject','GetObjectType',
  'CreateFontIndirectA','ExtCreatePen','CreateBitmap','CreatePatternBrush','CreateDIBPatternBrushPt'];
const OPTIONAL=['CreateFontIndirectW','GetObjectA','GetObjectW'];
// Rename the tracked CC0 sfnt, preserving its original authored geometry.
function makeFont() {
  const source=makeFonts().files[0].bytes,tables=new Map();
  for(let i=0;i<source.readUInt16BE(4);i++){const d=12+16*i,start=source.readUInt32BE(d+8);tables.set(source.toString('ascii',d,d+4),Buffer.from(source.subarray(start,start+source.readUInt32BE(d+12))));}
  const values=[[0,'CC0-1.0; authored compatibility test geometry'],[1,'Authored5220'],[2,'Regular'],[3,'Authored5220-5228'],[4,'Authored5220'],[6,'Authored5220']];
  const strings=values.map(([,s])=>Buffer.from(s,'utf16le').swap16()),off=6+values.length*12;
  const names=Buffer.alloc(off+strings.reduce((n,b)=>n+b.length,0));names.writeUInt16BE(values.length,2);names.writeUInt16BE(off,4);let cursor=0;
  values.forEach(([id],i)=>{const d=6+12*i;names.writeUInt16BE(3,d);names.writeUInt16BE(1,d+2);names.writeUInt16BE(0x409,d+4);names.writeUInt16BE(id,d+6);names.writeUInt16BE(strings[i].length,d+8);names.writeUInt16BE(cursor,d+10);strings[i].copy(names,off+cursor);cursor+=strings[i].length;});
  tables.set('name',names);tables.get('head').writeUInt32BE(0,8);
  const tags=[...tables.keys()].sort(),n=tags.length,pow=2**Math.floor(Math.log2(n));cursor=12+n*16;
  const b=Buffer.alloc(cursor+tags.reduce((s,t)=>s+((tables.get(t).length+3)&~3),0));
  const sum=b=>{let s=0;for(let i=0;i<b.length;i+=4){let w=0;for(let j=0;j<4;j++)w=(w*256+(b[i+j]||0))>>>0;s=(s+w)>>>0;}return s;};
  b.writeUInt32BE(0x10000);b.writeUInt16BE(n,4);b.writeUInt16BE(pow*16,6);b.writeUInt16BE(Math.log2(pow),8);b.writeUInt16BE(n*16-pow*16,10);let head;
  tags.forEach((tag,i)=>{const t=tables.get(tag),d=12+i*16;b.write(tag,d);b.writeUInt32BE(sum(t),d+4);b.writeUInt32BE(cursor,d+8);b.writeUInt32BE(t.length,d+12);t.copy(b,cursor);if(tag==='head')head=cursor;cursor+=(t.length+3)&~3;});
  b.writeUInt32BE((0xb1b0afba-sum(b))>>>0,head+8);return b;
}
function logfont(wide=false) {
  const b=Buffer.alloc(wide?92:60);[-19,7,123,321,700].forEach((v,i)=>b.writeInt32LE(v,i*4));
  Buffer.from([1,1,1,2,4,16,3,0x22]).copy(b,20);return b;
}
function makeProbe() {
  const p=new MiniPe({imports:{'KERNEL32.dll':KERNEL,'GDI32.dll':GDI}});let serial=0;
  const alloc=(n,b)=>p.data(n,b),str=s=>alloc('s'+serial++,s);
  for(const n of ['file','written','status','dc','object','owned','old','bitmap','ret','lastError','fn',
    'gdi','capacity','output','api','caseId','command','childRole','created','wait','exitCode','registered',
    ...OPTIONAL])alloc(n,4);
  const guarded=alloc('guarded',BUFFER_BYTES),dump=alloc('dump',BUFFER_BYTES*2+2),line=alloc('line',10),hex=str('0123456789ABCDEF');
  const face=alloc('face',64),installed=alloc('installed',64),metrics=alloc('metrics',56);
  const lfA=alloc('lfA',logfont()),lfW=alloc('lfW',logfont(true));
  const osBuffer=Buffer.alloc(148);osBuffer.writeUInt32LE(148);const os=alloc('os',osBuffer);
  const siBuffer=Buffer.alloc(68);siBuffer.writeUInt32LE(68);const si=alloc('si',siBuffer),pi=alloc('pi',16);
  p.dataAddr.set('childProcess',pi);p.dataAddr.set('childThread',pi+4);
  const authoredBuffer=Buffer.alloc(64);authoredBuffer.write('Authored5220');
  const fontfile=str('G5228.TTF'),authored=alloc('authored',authoredBuffer),command=str('GO5228.EXE /child'),executable=str('.\\GO5228.EXE');
  const hostfile=str('G5228H.TXT'),childfile=str('G5228D.TXT');
  const lb=Buffer.alloc(12);lb.writeUInt32LE(0x00336699,4);const brush=alloc('brush',lb),styles=alloc('styles',Buffer.from('0300000005000000','hex'));
  const bitmapBits=alloc('bitmapBits',Buffer.from('55aa0000aa550000','hex'));
  const dib=Buffer.alloc(56);dib.writeUInt32LE(40);dib.writeInt32LE(2,4);dib.writeInt32LE(2,8);dib.writeUInt16LE(1,12);dib.writeUInt16LE(1,14);dib.writeUInt32LE(8,20);dib.writeUInt32LE(0xffffff,44);Buffer.from('8000000040000000','hex').copy(dib,48);const dibaddr=alloc('dib',dib);
  function api(n,args=[]) {for(const a of [...args].reverse())typeof a==='string'?p.pushMem(a):p.push(a);p.callImport(n);}
  function ptr(n,args){for(const a of [...args].reverse())typeof a==='string'?p.pushMem(a):p.push(a);p._b(0xff,0x15);p._d(p.addr(n));}
  function set(n,v){p.movEax(v);p.storeEax(n);}
  function copy(to,from){p.loadEax(from);p.storeEax(to);}
  function write(a,n){api('WriteFile',['file',a,n,p.addr('written'),0]);p.testEax();p.jz('ioFailure');p.loadEax('written');p.cmpEax(n);p.jnz('ioFailure');}
  function text(s){const b=Buffer.from(s,'ascii');write(alloc('text'+serial++,b),b.length);}
  function log(k,v){typeof v==='string'?p.loadEax(v):p.movEax(v);p._b(0xba);p._d(line);p.call('hex32');text(k+'=');write(line,10);}
  function raw(k,a,n){text(k+'=');p._b(0xbe);p._d(a);p._b(0xbf);p._d(dump);p.movEcx(n);p.call('hexBytes');write(dump,n*2+2);}
  function clear(a,n,v=0){p._b(0xbf);p._d(a);p.movEax(v);p.movEcx(n);p._b(0xfc,0xf3,0xaa);}
  function call(n,args=[],target,optional=false){api('SetLastError',[SENTINEL]);optional?ptr(n,args):api(n,args);p.storeEax('ret');if(target)p.storeEax(target);api('GetLastError');p.storeEax('lastError');log(n+'.return','ret');log(n+'.lastError','lastError');}
  function requireOK(){p.loadEax('ret');p.testEax();p.jz('prerequisiteFailure');}
  function checked(n,args,target){call(n,args,target);requireOK();}
  function cleanup(n,args){call(n,args);const ok='cleanupOK'+serial++,bad=ok+'bad';p.loadEax('ret');if(n==='SelectObject'){p.cmpEax(0xffffffff);p.jz(bad);}p.testEax();p.jnz(ok);p.label(bad);set('status',36);p.label(ok);}
  function open(a){api('CreateFileA',[a,0x40000000,0,0,1,0x80,0]);p.storeEax('file');p.cmpEax(0xffffffff);p.jz('noFile');}
  function copyBytes(to,from,n){p._b(0xbe);p._d(from);p._b(0xbf);p._d(to);p.movEcx(n);p._b(0xfc,0xf3,0xa4);}
  function caseStart(id){set('caseId',id);log('case.id',id);}
  function query(){p.call('query');}
  function selected(){checked('SelectObject',['dc','object'],'old');p.cmpEax(0xffffffff);p.jz('selectFailure');clear(face,64);checked('GetTextFaceA',['dc',64,face]);raw('actual.face.A64',face,64);clear(metrics,56);checked('GetTextMetricsA',['dc',metrics]);raw('actual.TEXTMETRICA',metrics,56);}
  p.label('entry');p._b(0xfc);api('GetCommandLineA');p.storeEax('command');api('lstrlenA',['command']);p.cmpEax(7);p._b(0x0f,0x82);p._rel('host');p._b(0x03,0x05);p._d(p.addr('command'));p._b(0x83,0xe8,7);p.push(str(' /child'));p.pushEax();p.callImport('lstrcmpA');p.testEax();p.jz('child');
  p.label('host');open(hostfile);text('GetObjectReference5228 HOST; authored inputs, no Windows oracle\r\n');log('deadline.ms',45000);
  checked('AddFontResourceA',[fontfile],'registered');checked('CreateProcessA',[executable,command,0,0,0,0,0,0,si,pi],'created');
  api('WaitForSingleObject',['childProcess',45000]);p.storeEax('wait');log('child.wait','wait');p.loadEax('wait');p.testEax();p.jz('childDone');
  p.cmpEax(258);p.jz('childTimeout');text('STATUS FAILED_PREREQUISITE child wait; termination attempted\r\n');set('status',35);p.jmp('terminateChild');p.label('childTimeout');set('status',124);p.label('terminateChild');cleanup('TerminateProcess',['childProcess',124]);api('WaitForSingleObject',['childProcess',1000]);p.storeEax('wait');log('child.cleanupWait','wait');p.loadEax('wait');p.testEax();p.jz('childDone');set('status',37);
  p.label('childDone');set('exitCode',0xcccccccc);cleanup('GetExitCodeProcess',['childProcess',p.addr('exitCode')]);log('child.exitCode','exitCode');p.loadEax('status');p.testEax();p.jnz('hostClose');copy('status','exitCode');
  p.label('hostClose');cleanup('CloseHandle',['childThread']);cleanup('CloseHandle',['childProcess']);set('created',0);p.jmp('cleanupHost');
  p.label('child');set('childRole',1);open(childfile);text('GetObjectReference5228 DATA; scalars hex32, raw hex in memory byte order; native acceptance UNVERIFIED\r\n');
  checked('GetVersionExA',[os]);raw('actual.OSVERSIONINFOA',os,148);call('GetACP');log('actual.ACP','ret');
  checked('CreateCompatibleDC',[0],'dc');call('GetDeviceCaps',['dc',12]);log('actual.BITSPIXEL','ret');call('GetDeviceCaps',['dc',14]);log('actual.PLANES','ret');
  checked('GetModuleHandleA',[str('GDI32.dll')],'gdi');
  for(const n of OPTIONAL){call('GetProcAddress',['gdi',str(n)],n);log('export.'+n,n);}
  // Capture an actually selected installed face before constructing requests.
  caseStart(0);checked('GetStockObject',[17],'object');selected();copyBytes(installed,face,64);p.call('dispose');raw('verified.installed.face.A64',installed,64);
  for(const [index,requested]of [[0,authored],[1,installed]]) {
    copyBytes(lfA+28,requested,32);clear(lfW+28,64);checked('MultiByteToWideChar',[0,0,requested,-1,lfW+28,32]);
    for(const wide of [false,true]) {
      caseStart(10+index*2+Number(wide));log('creation.width',wide?87:65);raw('request.LOGFONT'+(wide?'W':'A'),wide?lfW:lfA,wide?92:60);
      const skip='fontSkip'+serial++;
      if(wide){p.loadEax('CreateFontIndirectW');p.testEax();p.jnz(skip+'export');text('STATUS MISSING_EXPORT CreateFontIndirectW; case skipped\r\n');set('status',32);p.jmp(skip+'end');p.label(skip+'export');call('CreateFontIndirectW',[lfW],'object',true);}else call('CreateFontIndirectA',[lfA],'object');
      p.loadEax('object');p.testEax();p.jnz(skip);p.loadEax('lastError');p.cmpEax(120);p.jnz(skip+'failed');text('STATUS ERROR_CALL_NOT_IMPLEMENTED CreateFontIndirect'+(wide?'W':'A')+'; case skipped\r\n');set('status',32);p.jmp(skip+'end');p.label(skip+'failed');text('STATUS CREATION_FAILED font; no metadata answer\r\n');log('case.status',35);set('status',35);p.jmp(skip+'end');p.label(skip);set('owned',1);selected();
      api('lstrcmpA',[face,requested]);p.testEax();p.jz(skip+'match');text('STATUS FONT_FALLBACK; retention and mapper substitution are separate\r\n');set('status',34);p.label(skip+'match');
      query();p.call('dispose');p.label(skip+'end');
    }
  }
  for(const stock of [10,11,12,13,14,16,17]){caseStart(100+stock);log('stock.id',stock);checked('GetStockObject',[stock],'object');selected();query();p.call('dispose');}
  for(const [i,style,width,count]of [[0,0,1,0],[1,0x10000,3,0],[2,7,1,2],[3,0x10007,3,2]]) {
    caseStart(200+i);log('pen.style',style);log('pen.width',width);log('pen.styleCount',count);raw('pen.LOGBRUSH',brush,12);raw('pen.styleEntries',styles,count?8:0);
    call('ExtCreatePen',[style,width,brush,count,count?styles:0],'object');const skip='penSkip'+i;p.loadEax('object');p.testEax();p.jz(skip);set('owned',1);query();p.call('dispose');p.jmp(skip+'end');p.label(skip);text('STATUS CREATION_FAILED; no metadata answer\r\n');set('status',35);p.label(skip+'end');
  }
  caseStart(300);raw('pattern.bitmap.bits',bitmapBits,8);checked('CreateBitmap',[2,2,1,1,bitmapBits],'bitmap');log('pattern.bitmap.identity','bitmap');checked('CreatePatternBrush',['bitmap'],'object');set('owned',1);query();p.call('dispose');cleanup('DeleteObject',['bitmap']);set('bitmap',0);
  caseStart(301);raw('pattern.DIB.input',dibaddr,56);log('pattern.DIB.usage',0);checked('CreateDIBPatternBrushPt',[dibaddr,0],'object');set('owned',1);query();p.call('dispose');
  text('DEFERRED mapped BI_RGB/BI_BITFIELDS DIBSECTION mapping metadata; no answer inferred\r\n');p.jmp('cleanupChild');
  p.label('query');call('GetObjectType',['object']);log('actual.object.type','ret');log('actual.object.identity','object');requireOK();
  for(const wide of [false,true]){const n='GetObject'+(wide?'W':'A'),skip='querySkip'+n;p.loadEax(n);p.testEax();p.jnz(skip+'export');text('STATUS MISSING_EXPORT '+n+'; API lane skipped\r\n');set('status',32);p.jmp(skip);p.label(skip+'export');copy('fn',n);set('api',wide?87:65);set('capacity',0);set('output',0);p.call('invoke');set('capacity',300);p.call('invoke');
    // Both matrices are intentionally finite and independent of native counts.
    const all=[...new Set([...CAPS,...OTHER_CAPS])];for(const c of all){set('capacity',c);set('output',guarded+16);p.call('invoke');}p.label(skip);
  }p.ret();
  p.label('invoke');clear(guarded,BUFFER_BYTES,0xa5);log('call.api','api');log('call.capacity','capacity');log('call.output.identity','output');api('SetLastError',[SENTINEL]);ptr('fn',['object','capacity','output']);p.storeEax('ret');api('GetLastError');p.storeEax('lastError');log('call.return','ret');log('call.lastError','lastError');raw('call.guarded.rawHex',guarded,BUFFER_BYTES);
  // The entire accessible 300-byte payload plus guards/tail is logged first.
  p.loadEax('lastError');p.cmpEax(120);p.jnz('invokeDone');text('STATUS ERROR_CALL_NOT_IMPLEMENTED; raw call retained\r\n');set('status',32);p.label('invokeDone');p.ret();
  p.label('dispose');p.loadEax('old');p.testEax();p.jz('disposeObject');cleanup('SelectObject',['dc','old']);set('old',0);
  p.label('disposeObject');p.loadEax('owned');p.testEax();p.jz('disposed');cleanup('DeleteObject',['object']);set('owned',0);p.label('disposed');set('object',0);p.ret();
  p.label('selectFailure');set('old',0);p.jmp('prerequisiteFailure');
  p.label('prerequisiteFailure');text('STATUS FAILED_PREREQUISITE; no native answer\r\n');set('status',35);p.loadEax('childRole');p.testEax();p.jnz('cleanupChild');p.jmp('cleanupHost');
  p.label('cleanupChild');p.call('dispose');p.loadEax('bitmap');p.testEax();p.jz('cleanupDC');cleanup('DeleteObject',['bitmap']);set('bitmap',0);p.label('cleanupDC');p.loadEax('dc');p.testEax();p.jz('finish');cleanup('DeleteDC',['dc']);set('dc',0);p.jmp('finish');
  p.label('cleanupHost');p.loadEax('registered');p.testEax();p.jz('finish');cleanup('RemoveFontResourceA',[fontfile]);set('registered',0);
  p.label('finish');log('process.status','status');api('CloseHandle',['file']);api('ExitProcess',['status']);p.jmp('noFile');
  // Disk failure cleanup does not write again (no recursive logger failure).
  p.label('ioFailure');p.loadEax('childRole');p.testEax();p.jnz('ioChild');p.loadEax('created');p.testEax();p.jz('ioFont');api('TerminateProcess',['childProcess',90]);api('WaitForSingleObject',['childProcess',1000]);api('CloseHandle',['childThread']);api('CloseHandle',['childProcess']);
  p.label('ioFont');p.loadEax('registered');p.testEax();p.jz('ioExit');api('RemoveFontResourceA',[fontfile]);p.jmp('ioExit');
  p.label('ioChild');p.loadEax('old');p.testEax();p.jz('ioObject');api('SelectObject',['dc','old']);p.label('ioObject');p.loadEax('owned');p.testEax();p.jz('ioBitmap');api('DeleteObject',['object']);p.label('ioBitmap');p.loadEax('bitmap');p.testEax();p.jz('ioDC');api('DeleteObject',['bitmap']);p.label('ioDC');p.loadEax('dc');p.testEax();p.jz('ioExit');api('DeleteDC',['dc']);
  p.label('ioExit');api('CloseHandle',['file']);p.label('noFile');api('ExitProcess',[90]);p.jmp('noFile');
  p.label('hex32');p._b(0x60);p.movEcx(8);p.label('digit');p._b(0xc1,0xc0,4,0x89,0xc3,0x83,0xe3,15,0x8a,0x9b);p._d(hex);p._b(0x88,0x1a,0x42);p.decEcx();p.jnz('digit');p._b(0x66,0xc7,0x02,13,10,0x61);p.ret();
  p.label('hexBytes');p._b(0x60);p.testEax(); // ECX, not native return, bounds this loop.
  p._b(0x85,0xc9);p.jz('bytesDone');p.label('byte');p._b(0x0f,0xb6,0x06,0x89,0xc3,0xc1,0xeb,4,0x8a,0x93);p._d(hex);p._b(0x88,0x17,0x47,0x83,0xe0,15,0x8a,0x90);p._d(hex);p._b(0x88,0x17,0x47,0x46);p.decEcx();p.jnz('byte');p.label('bytesDone');p._b(0x66,0xc7,0x07,13,10,0x61);p.ret();
  const image=p.build('entry');image.writeUInt16LE(3,image.readUInt32LE(60)+24+68);return {image,pe:p};
}
const REQUEST=`Please review/run this authored public Win98 GDI packet on a real Windows 98 VM, never Wine. Copy GO5228.EXE and G5228.TTF into a fresh short ASCII directory, for example C:\\GO5228. Open a command prompt in that directory and run exactly:\r\n\r\nGO5228.EXE\r\n\r\nReturn G5228H.TXT and G5228D.TXT unchanged plus the actual VM Windows edition/build (independently of GetVersionEx), display depth, launch errors and missing output. Keep the existing ACP/locale/settings; ACP and display depth are logged. Use a fresh directory per run: CREATE_NEW logs refuse overwrite. The host adds only the supplied CC0 font temporarily, waits 45 seconds for its child, terminates on timeout then waits 1 second, and removes only its own font registration. No compiler, CRT, install, admin rights, registry edits or WM broadcasts. Do not interrupt host cleanup. Report crashes/reboots or cleanup failure and retain partial output; partial logs never qualify as complete. Status 0 means the protocol reached completion, not Windows parity. Font substitution (34), unsupported export/API (32), failed prerequisite/creation (35), cleanup failure (36), failed cleanup wait (37), I/O failure (90), timeout (124) are explicit nonacceptance outcomes. LOGFONT raw requests and responses, actual selected faces, stock IDs, types, return/LastError, and complete guards/tails precede any offline decoding. Charset 2 is the exact requested value and may cause substitution; distinguish that from arbitrary-field retention. Pens and pattern/DIB-pattern brushes are included; mapped BI_RGB/BI_BITFIELDS DIBSECTION metadata is explicitly DEFERRED. There are no expected native answers. Please do not run /child manually.\r\n`;
function generate(directory){fs.mkdirSync(directory,{recursive:true});if(fs.readdirSync(directory).length)throw Error('choose a fresh empty packet directory');
  const outputs=[['GO5228.EXE',makeProbe().image],['G5228.TTF',makeFont()],['REQUEST.TXT',Buffer.from(REQUEST)],
    ['RECOVER.TXT',Buffer.from('Node 24: node tools/gen-getobject-reference.js NEW_EMPTY_DIRECTORY\r\nTracked closure: tools/gen-getobject-reference.js, tools/kerning-reference-fonts.cjs, test/helpers/mini-pe.js, test/fixtures/ttc-ebdt/bitmap.ttf. Git is the source archive; no scratch inputs. Compare HASHES.TXT before transfer.\r\n')],
    ['PROTOCOL.JSN',Buffer.from(JSON.stringify({version:1,guardBytes:16,payloadBytes:300,bufferBytes:332,sentinel:SENTINEL,hostWaitMs:45000,cleanupWaitMs:1000,maximumCases:18,maximumCalls:578,maximumOutputBytes:1048576,capacities:[...new Set([...CAPS,...OTHER_CAPS])],nullCapacities:[0,300],font:'Authored5220',deferred:['mapped BI_RGB/BI_BITFIELDS DIBSECTION metadata'],statuses:{0:'protocol complete; no parity claim',32:'missing export or not implemented',34:'font fallback',35:'failed prerequisite/creation',36:'cleanup failure',37:'cleanup wait failed',90:'I/O failure',124:'timeout'}},null,2)+'\n')]];
  const records=outputs.map(([file,b])=>{fs.writeFileSync(path.join(directory,file),b,{flag:'wx'});return {file,bytes:b.length,sha256:sha(b)};});fs.writeFileSync(path.join(directory,'HASHES.TXT'),records.map(r=>r.sha256+'  '+r.file).join('\r\n')+'\r\n',{flag:'wx'});return records;
}
if(require.main===module){if(process.argv.length!==3)throw Error('usage: node tools/gen-getobject-reference.js NEW_EMPTY_DIRECTORY');console.log(JSON.stringify(generate(path.resolve(process.argv[2])),null,2));}
module.exports={makeProbe,makeFont,logfont,generate,KERNEL,GDI,OPTIONAL,CAPS,OTHER_CAPS,BUFFER_BYTES,SENTINEL,REQUEST};

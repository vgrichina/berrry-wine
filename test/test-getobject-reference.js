'use strict';
// Protocol/structure only. Every imported/dynamic native call is an authored seam.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {makeProbe,makeFont,logfont,generate}=require('../tools/gen-getobject-reference');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function sum(b){let s=0;for(let i=0;i<b.length;i+=4){let w=0;for(let j=0;j<4;j++)w=(w*256+(b[i+j]||0))>>>0;s=(s+w)>>>0;}return s;}
function inspect(image) {
  assert.equal(image.toString('ascii',0,2),'MZ');const nt=image.readUInt32LE(60),o=nt+24,s=o+image.readUInt16LE(nt+20);
  assert.equal(image.readUInt32LE(nt),0x4550);assert.equal(image.readUInt16LE(nt+4),0x14c);assert.equal(image.readUInt16LE(nt+6),1);assert.equal(image.readUInt32LE(nt+8),0);
  assert.equal(image.readUInt16LE(o),0x10b);assert.equal(image.readUInt16LE(o+68),3);assert.equal(image.readUInt16LE(o+48),4);assert.equal(image.readUInt16LE(o+50),0);
  assert.equal(image.readUInt32LE(o+28),0x400000);assert.equal(image.readUInt32LE(s+36),0xe0000060);assert(image.length<65536);
  const raw=image.readUInt32LE(s+20),rva=image.readUInt32LE(s+12),size=image.readUInt32LE(s+16);
  const offset=v=>{assert(v>=rva&&v<rva+size);return v-rva+raw;};const str=p=>image.toString('ascii',p,image.indexOf(0,p));
  // Independent literal allowlist; importing a W-only entry breaks Win98 launch.
  const wanted={
    'KERNEL32.dll':['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess','GetCommandLineA','lstrlenA','lstrcmpA','GetModuleHandleA','GetProcAddress','GetVersionExA','GetACP','MultiByteToWideChar','CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'],
    'GDI32.dll':['AddFontResourceA','RemoveFontResourceA','CreateCompatibleDC','DeleteDC','SelectObject','DeleteObject','GetTextFaceA','GetTextMetricsA','GetDeviceCaps','GetStockObject','GetObjectType','CreateFontIndirectA','ExtCreatePen','CreateBitmap','CreatePatternBrush','CreateDIBPatternBrushPt'],
  };
  const actual={},iat=new Map();let d=offset(image.readUInt32LE(o+104));
  for(let i=0;i<3;i++,d+=20){if(!image.readUInt32LE(d)){assert.equal(i,2);break;}const dll=str(offset(image.readUInt32LE(d+12))),names=[];let t=offset(image.readUInt32LE(d)),a=image.readUInt32LE(d+16)+0x400000;for(let n=0;n<40;n++,t+=4,a+=4){const x=image.readUInt32LE(t);if(!x)break;assert.equal(x>>>31,0);const name=str(offset(x)+2);names.push(name);iat.set(name,a);}actual[dll]=names;}
  assert.deepEqual(actual,wanted);for(const n of [0,2,5,9,13,14])assert.equal(image.readUInt32LE(o+96+8*n),0);
  assert(require('../lib/pe').readPE(image));return {entry:0x400000+image.readUInt32LE(o+16),iat};
}
function structural(){
  const f=makeProbe();assert.deepEqual(f.image,makeProbe().image);inspect(f.image);
  for(const wide of [false,true]){const b=logfont(wide);assert.equal(b.length,wide?92:60);assert.deepEqual(Array.from({length:5},(_,i)=>b.readInt32LE(i*4)),[-19,7,123,321,700]);assert.equal(b.subarray(20,28).toString('hex'),'0101010204100322');assert(b.subarray(28).equals(Buffer.alloc(wide?64:32)));}
  const b=makeFont();assert.deepEqual(b,makeFont());assert.equal(b.length,1440);assert.equal(hash(b),'5b02dc049efdbcd787b4972a8e9798e8eda1068ec660562c47ac9a4205112610');assert.equal(sum(b),0xb1b0afba);assert.equal(b.readUInt32BE(),0x10000);
  const tables=new Map();let previous='',end=12+b.readUInt16BE(4)*16;
  for(let i=0;i<b.readUInt16BE(4);i++){const d=12+i*16,tag=b.toString('ascii',d,d+4),start=b.readUInt32BE(d+8),n=b.readUInt32BE(d+12);assert(tag>previous);previous=tag;assert(start>=end);assert.equal(start%4,0);assert(start+n<=b.length);end=start+n;const t=Buffer.from(b.subarray(start,start+n));if(tag==='head')t.writeUInt32BE(0,8);assert.equal(sum(t),b.readUInt32BE(d+4));tables.set(tag,t);}
  assert.equal(tables.get('head').readUInt32BE(12),0x5f0f3cf5);assert.equal(tables.get('head').readUInt16BE(18),1000);assert.equal(tables.get('maxp').readUInt16BE(4),9);
  assert.equal(tables.get('head').readInt16BE(50),0);assert.equal(tables.get('loca').toString('hex'),'0000000d000d001a002700340041004e005b0068');assert.equal(tables.get('glyf').length,208);assert.equal(tables.get('hhea').readUInt16BE(34),1);assert.equal(tables.get('hmtx').toString('hex'),'0258006400640064006400640064006400640064');
  for(let i=0;i<9;i++){const start=tables.get('loca').readUInt16BE(i*2)*2,end=tables.get('loca').readUInt16BE(i*2+2)*2;assert(start<=end&&end<=208);if(start<end){assert.equal(end-start,26);assert.equal(tables.get('glyf').readInt16BE(start),1);}}
  const names=tables.get('name'),values=new Map();for(let i=0;i<names.readUInt16BE(2);i++){const d=6+i*12,start=names.readUInt16BE(4)+names.readUInt16BE(d+10),n=names.readUInt16BE(d+8);assert(start+n<=names.length);values.set(names.readUInt16BE(d+6),Buffer.from(names.subarray(start,start+n)).swap16().toString('utf16le'));}
  assert.equal(values.get(1),'Authored5220');assert.equal(values.get(4),'Authored5220');assert.equal(values.get(6),'Authored5220');assert(values.get(0).includes('CC0-1.0'));
  const cmap=tables.get('cmap'),c=cmap.subarray(cmap.readUInt32BE(8)),n=c.readUInt16BE(6)/2;assert.equal(cmap.readUInt16BE(4),3);assert.equal(cmap.readUInt16BE(6),1);assert.equal(c.readUInt16BE(),4);const pairs=[];
  for(let i=0;i<n;i++){const ch=c.readUInt16BE(14+2*i);assert.equal(ch,c.readUInt16BE(16+2*n+2*i));assert.equal(c.readUInt16BE(16+6*n+2*i),0);if(ch!==65535)pairs.push([ch,(ch+c.readUInt16BE(16+4*n+2*i))&65535]);}assert.deepEqual(pairs,[[32,1],[65,2],[66,3],[67,4],[8220,5],[20038,2]]);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'getobject-ref-'));
  try{generate(path.join(dir,'a'));generate(path.join(dir,'b'));assert.throws(()=>generate(path.join(dir,'a')),/empty/);const files=fs.readdirSync(path.join(dir,'a')).sort();assert.deepEqual(files,['G5228.TTF','GO5228.EXE','HASHES.TXT','PROTOCOL.JSN','RECOVER.TXT','REQUEST.TXT']);for(const file of files){assert(/^[A-Z0-9]{1,8}\.[A-Z0-9]{1,3}$/.test(file));assert.deepEqual(fs.readFileSync(path.join(dir,'a',file)),fs.readFileSync(path.join(dir,'b',file)));}
    for(const row of fs.readFileSync(path.join(dir,'a','HASHES.TXT'),'ascii').trim().split('\r\n')){const [h,file]=row.split('  ');assert.equal(hash(fs.readFileSync(path.join(dir,'a',file))),h);}
    const m=JSON.parse(fs.readFileSync(path.join(dir,'a','PROTOCOL.JSN')));assert.equal(m.bufferBytes,16+300+16);assert.equal(m.hostWaitMs,45000);assert.equal(m.cleanupWaitMs,1000);assert.equal(m.maximumCalls,578);assert.equal(m.maximumOutputBytes,1048576);assert.deepEqual(m.capacities,[0,1,28,59,60,61,91,92,93,16,24,32,36,64,300]);assert.deepEqual(m.nullCapacities,[0,300]);
  }finally{fs.rmSync(dir,{recursive:true});}
  console.log('PASS deterministic PE32, literal Win98 imports/layout, sfnt names/cmap/checksums, exact LOGFONT fields, bounded protocol, ASCII8.3 files/hashes/recovery');
}
async function synthetic(){
  const {createHostImports}=require('../lib/host-imports'),{checkLoadPeEntry}=require('../lib/process-boot'),{MiniPe}=require('./helpers/mini-pe');
  const module=await WebAssembly.compile(fs.readFileSync('build/wine-assembly.wasm')),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});const ctx={getMemory:()=>memory.buffer},imports=createHostImports(ctx);imports.host.memory=memory;const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  const f=makeProbe(),layout=inspect(f.image),put=(a,b)=>{for(let i=0;i<b.length;i++)e.guest_write8(a+i,b[i]);},read=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(a+i)));
  new Uint8Array(memory.buffer,e.get_staging(),f.image.length).set(f.image);assert(checkLoadPeEntry(e.load_pe(f.image.length)));e.set_api_log(0);
  const alloc=n=>{const a=e.guest_alloc(n)>>>0;assert(a);return a;};const stack=alloc(8192),out=alloc(1100000),state=alloc(256),seamArea=alloc(8192),events=alloc(4096);
  const addr=n=>f.pe.addr(n),get=n=>e.guest_read32(addr(n))>>>0,set=(n,v)=>e.guest_write32(addr(n),v);
  const find=s=>{const x=f.pe.blobs.find(x=>x.bytes.equals(Buffer.from(s+'\0')));assert(x,s);return 0x401000+x.at;};const commandAddress=find('GO5228.EXE /child');
  const seams=new MiniPe({imports:{}}),b=(...v)=>seams._b(...v),d=v=>seams._d(v),ret=n=>seams.ret(n),begin=n=>seams.label(n);
  const mov=(a,v)=>{b(0xc7,0x05);d(a);d(v);},counter=o=>{b(0xff,0x05);d(state+o);};
  const eventTags=['CloseHandle','AddFontResourceA','RemoveFontResourceA','CreateProcessA','WaitForSingleObject','TerminateProcess','DeleteDC','SelectObject','DeleteObject'];
  function event(n){b(0x60,0x8b,0x3d);d(state+156);b(0xc7,0x07);d(eventTags.indexOf(n));b(0x8b,0x44,0x24,36,0x89,0x47,4,0x8b,0x44,0x24,40,0x89,0x47,8,0x83,0xc7,12,0x89,0x3d);d(state+156);b(0x61);}
  begin('WriteFile');b(0x83,0x3d);d(state+100);b(0);seams.jnz('writeFail');b(0x60,0x8b,0x3d);d(state);b(0x8b,0x74,0x24,40,0x8b,0x4c,0x24,44,0xfc,0xf3,0xa4,0x89,0x3d);d(state);b(0x8b,0x44,0x24,48,0x8b,0x54,0x24,44,0x89,0x10,0x61);seams.movEax(1);ret(20);begin('writeFail');seams.movEax(0);ret(20);
  begin('SetLastError');b(0x8b,0x44,0x24,4,0xa3);d(state+4);ret(4);begin('GetLastError');b(0xa1);d(state+4);ret(0);
  begin('GetCommandLineA');b(0xa1);d(state+8);ret(0);
  begin('lstrlenA');b(0x8b,0x54,0x24,4);seams.movEax(0);begin('strlenLoop');b(0x80,0x3c,0x02,0);seams.jz('strlenDone');b(0x40);seams.cmpEax(128);seams.jnz('strlenLoop');begin('strlenDone');ret(4);
  begin('lstrcmpA');b(0x56,0x57,0x8b,0x74,0x24,12,0x8b,0x7c,0x24,16);seams.movEcx(64);begin('strcmpLoop');b(0x8a,0x06,0x3a,0x07);seams.jnz('strcmpBad');b(0x84,0xc0);seams.jz('strcmpGood');b(0x46,0x47);seams.decEcx();seams.jnz('strcmpLoop');begin('strcmpBad');seams.movEax(1);b(0x5f,0x5e);ret(8);begin('strcmpGood');seams.movEax(0);b(0x5f,0x5e);ret(8);
  begin('GetVersionExA');seams.movEax(1);ret(4);begin('GetACP');seams.movEax(999);ret(0);
  begin('GetModuleHandleA');seams.movEax(10);ret(4);
  begin('GetProcAddress');b(0xa1);d(state+12);seams.cmpEax(1);seams.jz('procMissing');
  for(const [mode,n]of [[2,'CreateFontIndirectW'],[3,'GetObjectW']]){seams.cmpEax(mode);seams.jnz('lookupMode'+mode);b(0x81,0x7c,0x24,8);d(find(n));seams.jz('procMissing');begin('lookupMode'+mode);}
  for(const n of ['CreateFontIndirectW','GetObjectA','GetObjectW']){b(0x81,0x7c,0x24,8);d(find(n));seams.jz('resolve'+n);}begin('procMissing');seams.movEax(0);ret(8);
  for(const n of ['CreateFontIndirectW','GetObjectA','GetObjectW']){begin('resolve'+n);seams.movEax(0);const at=seams.code.length-4;seams.fixups.push({at,label:n,kind:'seamAbs'});ret(8);}
  begin('CreateFileA');b(0xa1);d(state+104);seams.testEax();seams.jnz('fileExists');seams.movEax(11);ret(28);begin('fileExists');seams.movEax(0xffffffff);ret(28);
  begin('CloseHandle');event('CloseHandle');counter(16);seams.movEax(1);ret(4);
  begin('ExitProcess');b(0x8b,0x44,0x24,4,0xa3);d(state+20);b(0xbc);d(stack+4096);ret(0);
  begin('AddFontResourceA');event('AddFontResourceA');counter(24);b(0xa1);d(state+108);seams.testEax();seams.jnz('addFail');seams.movEax(1);ret(4);begin('addFail');seams.movEax(0);ret(4);
  begin('RemoveFontResourceA');event('RemoveFontResourceA');counter(28);b(0xa1);d(state+112);seams.testEax();seams.jnz('removeFail');seams.movEax(1);ret(4);begin('removeFail');seams.movEax(0);ret(4);
  begin('CreateProcessA');event('CreateProcessA');b(0xa1);d(state+116);seams.testEax();seams.jnz('spawnFail');mov(addr('childProcess'),21);mov(addr('childThread'),22);seams.movEax(1);ret(40);begin('spawnFail');seams.movEax(0);ret(40);
  begin('WaitForSingleObject');event('WaitForSingleObject');counter(32);b(0x8b,0x44,0x24,8,0xa3);d(state+152);b(0x83,0x3d);d(state+32);b(1);seams.jnz('waitDurationReady');b(0xa3);d(state+148);begin('waitDurationReady');b(0xa1);d(state+36);b(0x8b,0x15);d(state+120);b(0x89,0x15);d(state+36);ret(8);
  begin('GetExitCodeProcess');b(0xa1);d(state+124);b(0xa3);d(addr('exitCode'));seams.movEax(1);ret(8);
  begin('TerminateProcess');event('TerminateProcess');counter(40);seams.movEax(1);ret(8);
  begin('CreateCompatibleDC');b(0xa1);d(state+128);seams.testEax();seams.jnz('dcFail');seams.movEax(31);ret(4);begin('dcFail');seams.movEax(0);ret(4);
  begin('DeleteDC');event('DeleteDC');counter(44);seams.movEax(1);ret(4);
  begin('GetDeviceCaps');seams.movEax(9);ret(8); // deliberately synthetic depth
  begin('GetStockObject');seams.movEax(32);ret(4);begin('GetObjectType');seams.movEax(6);ret(4);
  begin('SelectObject');event('SelectObject');counter(48);b(0x83,0x3d);d(state+132);b(0);seams.jnz('selectFail');b(0x83,0x3d);d(state+160);b(0);seams.jz('selectReady');b(0x83,0x7c,0x24,8,33);seams.jz('selectFail');begin('selectReady');seams.movEax(33);ret(8);begin('selectFail');seams.movEax(0xffffffff);ret(8);
  begin('DeleteObject');event('DeleteObject');counter(52);seams.movEax(1);ret(4);
  begin('GetTextFaceA');b(0x60,0xbe);d(addr('lfA')+28);b(0x83,0x3d);d(state+136);b(0);seams.jnz('forcedFace');b(0x83,0x3d);d(addr('caseId'));b(0);seams.jnz('faceReady');b(0xbe);d(addr('authored'));seams.jmp('faceReady');begin('forcedFace');b(0xbe);d(find('GDI32.dll'));begin('faceReady');b(0xbf);d(addr('face'));seams.movEcx(32);b(0xfc,0xf3,0xa4,0x61);seams.movEax(12);ret(12);
  begin('GetTextMetricsA');seams.movEax(1);ret(8);
  begin('MultiByteToWideChar');b(0x60,0x8b,0x74,0x24,44,0x8b,0x7c,0x24,52);seams.movEcx(32);begin('wideLoop');b(0x0f,0xb6,0x06,0x66,0x89,0x07,0x46,0x83,0xc7,2);seams.decEcx();seams.jnz('wideLoop');b(0x61);seams.movEax(13);ret(24);
  for(const [n,bytes]of [['CreateFontIndirectA',4],['CreateFontIndirectW',4],['ExtCreatePen',20],['CreateBitmap',20],['CreatePatternBrush',4],['CreateDIBPatternBrushPt',8]]){begin(n);counter(140);if(n==='CreateFontIndirectW'){b(0x83,0x3d);d(state+144);b(0);seams.jz('fontWReady');mov(state+4,120);seams.movEax(0);ret(4);begin('fontWReady');}seams.movEax(n==='CreateBitmap'?43:42);ret(bytes);}
  for(const n of ['GetObjectA','GetObjectW']){begin(n);counter(56);b(0xa1);d(state+60);seams.testEax();seams.jz(n+'normal');b(0xa3);d(state+4);seams.movEax(0);ret(12);begin(n+'normal');
    b(0x8b,0x44,0x24,12,0x85,0xc0);seams.jz(n+'null');b(0x83,0x7c,0x24,8,0);seams.jz(n+'empty');
    // Exactly one byte, even for native-return contradictions: never a native oracle.
    b(0xc6,0x00,0x39);seams.movEax(1);ret(12);begin(n+'null');seams.movEax(0x12345678);ret(12);begin(n+'empty');seams.movEax(0);ret(12);
  }
  const code=Buffer.from(seams.code);for(const x of seams.fixups){if(x.kind==='seamAbs')code.writeUInt32LE(seamArea+seams.labels.get(x.label),x.at);else{assert.equal(x.kind,'rel32');code.writeInt32LE(seams.labels.get(x.label)-(x.at+4),x.at);}}assert(code.length<8192);put(seamArea,code);e.invalidate_code_range(seamArea,code.length);
  for(const [name,iat]of layout.iat){assert(seams.labels.has(name),name);e.guest_write32(iat,seamArea+seams.labels.get(name));}
  function reset(host=false){for(const x of f.pe.blobs)put(0x401000+x.at,x.bytes);put(state,Buffer.alloc(256));e.guest_write32(state,out);e.guest_write32(state+156,events);e.guest_write32(state+8,host?addr('guarded'):commandAddress);e.guest_write32(state+20,0xffffffff);put(stack,Buffer.alloc(8192,0xa7));e.guest_write32(stack+4096,0);}
  const codeAt=layout.entry-0x401000-f.pe.labels.get('entry'),body=n=>0x401000+codeAt+f.pe.labels.get(n);
  function run(n='entry'){e.clear_yield();e.set_esp(stack+4096);e.set_eip(body(n));for(let i=0;i<25000&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);assert.equal(e.get_eip(),0,'finite body '+n);assert.equal(e.get_yield_reason(),0);assert.equal(e.get_esp(),stack+4100);const length=(e.guest_read32(state)>>>0)-out;assert(length>=0&&length<1048576);return read(out,length).toString('ascii');}
  const value=o=>e.guest_read32(state+o)>>>0;
  const calls=()=>{const length=value(156)-events;assert(length>=0&&length<4096&&length%12===0);return Array.from({length:length/12},(_,i)=>[eventTags[e.guest_read32(events+i*12)],e.guest_read32(events+i*12+4)>>>0,e.guest_read32(events+i*12+8)>>>0]);};
  try{
    reset();const child=run();assert.equal(value(20),0);assert(child.includes('actual.ACP=000003E7'));assert.equal((child.match(/case.id=/g)||[]).length,18);assert.equal((child.match(/call.return=/g)||[]).length,578);assert.equal(value(56),578);assert.equal(value(44),1);assert.equal(value(52),11);assert.equal(value(48),24);
    assert.deepEqual([...child.matchAll(/case.id=([0-9A-F]{8})/g)].map(r=>parseInt(r[1],16)),[0,10,11,12,13,110,111,112,113,114,116,117,200,201,202,203,300,301]);
    const cc=calls();assert.deepEqual(cc.filter(x=>x[0]==='DeleteObject').map(x=>x[1]),[42,42,42,42,42,42,42,42,42,43,42]);assert(cc.filter(x=>x[0]==='SelectObject').every((x,i)=>x[1]===31&&(i%2?x[2]===33:[32,42].includes(x[2]))));
    for(const i of cc.map((x,i)=>x[0]==='DeleteObject'?i:-1).filter(i=>i>=0).slice(0,4))assert.deepEqual(cc[i-1],['SelectObject',31,33],'selected font restored before deletion');assert.deepEqual(cc.at(-2).slice(0,2),['DeleteDC',31]);
    const records=[...child.matchAll(/call.api=([0-9A-F]{8})\r\ncall.capacity=([0-9A-F]{8})\r\ncall.output.identity=([0-9A-F]{8})\r\ncall.return=([0-9A-F]{8})\r\ncall.lastError=([0-9A-F]{8})\r\ncall.guarded.rawHex=([0-9A-F]+)\r\n/g)];assert.equal(records.length,578,'literal ordering and complete records');
    const caps=[0,300,0,1,28,59,60,61,91,92,93,16,24,32,36,64,300];
    records.forEach((r,i)=>{assert.equal(parseInt(r[1],16),Math.floor(i/17)%2?87:65);assert.equal(parseInt(r[2],16),caps[i%17]);const pointer=parseInt(r[3],16);assert.equal(pointer,i%17<2?0:addr('guarded')+16);assert.equal(r[5],'5228ABCD');const expected=Buffer.alloc(332,0xa5);if(pointer&&caps[i%17])expected[16]=0x39;assert.deepEqual(Buffer.from(r[6],'hex'),expected,'ENTIRE prefix/payload/tail/suffix');});
    const rawA=[...child.matchAll(/request.LOGFONTA=([0-9A-F]+)/g)];const rawW=[...child.matchAll(/request.LOGFONTW=([0-9A-F]+)/g)];assert.equal(rawA.length,2);assert.equal(rawW.length,2);for(const r of [...rawA,...rawW]){const b=Buffer.from(r[1],'hex');assert.equal(b.subarray(0,28).toString('hex'),'edffffff070000007b00000041010000bc0200000101010204100322');assert([60,92].includes(b.length));}
    for(const [offset,v,status,message]of [[12,1,32,'MISSING_EXPORT'],[60,120,32,'ERROR_CALL_NOT_IMPLEMENTED'],[128,1,35,'FAILED_PREREQUISITE'],[132,1,35,'FAILED_PREREQUISITE']]){reset();e.guest_write32(state+offset,v);const t=run();assert.equal(value(20),status);assert(t.includes(message));assert.equal(value(44),offset===128?0:1);}
    for(const [mode,count]of [[2,510],[3,289]]){reset();e.guest_write32(state+12,mode);const t=run();assert.equal(value(20),32);assert.equal(value(56),count);assert(t.includes('case.id=0000012D'),'later DIB brush survives optional missing export');}
    reset();e.guest_write32(state+144,1);const optional=run();assert.equal(value(20),32);assert.equal(value(56),510);assert(optional.includes('ERROR_CALL_NOT_IMPLEMENTED CreateFontIndirectW'));assert(optional.includes('case.id=0000012D'));
    reset();e.guest_write32(state+136,1);const fallback=run();assert.equal(value(20),34);assert(fallback.includes('FONT_FALLBACK'));assert.equal(value(56),578);
    reset();e.guest_write32(state+160,1);run();assert.equal(value(20),36,'HGDI_ERROR during restoration is cleanup failure');assert.equal(value(44),1);
    for(const [mode,status]of [['normal',0],['timeout',124],['waitFail',37],['waitError',35],['childFailure',34],['spawnFailure',35],['addFailure',35],['removeFailure',36]]){reset(true);if(mode==='timeout'||mode==='waitFail')e.guest_write32(state+36,258);if(mode==='waitFail')e.guest_write32(state+120,258);if(mode==='waitError')e.guest_write32(state+36,0xffffffff);if(mode==='childFailure')e.guest_write32(state+124,34);if(mode==='spawnFailure')e.guest_write32(state+116,1);if(mode==='addFailure')e.guest_write32(state+108,1);if(mode==='removeFailure')e.guest_write32(state+112,1);const t=run();assert.equal(value(20),status,mode);assert.equal(value(24),1);assert.equal(value(28),mode==='addFailure'?0:1);const terminated=['timeout','waitFail','waitError'].includes(mode);assert.equal(value(40),terminated?1:0);assert.equal(value(16),['spawnFailure','addFailure'].includes(mode)?1:3);assert(t.includes('process.status='));if(!['spawnFailure','addFailure'].includes(mode)){assert.equal(value(148),45000);assert.equal(value(152),terminated?1000:45000);const hc=calls();assert.deepEqual(hc.filter(x=>x[0]==='CloseHandle').map(x=>x[1]),[22,21,11]);assert(hc.findIndex(x=>x[0]==='RemoveFontResourceA')>hc.findIndex(x=>x[0]==='WaitForSingleObject'));assert.equal(hc.find(x=>x[0]==='AddFontResourceA')[1],hc.find(x=>x[0]==='RemoveFontResourceA')[1],'remove only own font path');}}
    // Fresh-directory refusal and I/O paths do not recurse or invent records.
    for(const host of [false,true]){reset(host);e.guest_write32(state+104,1);assert.equal(run(),'');assert.equal(value(20),90);assert.equal(value(24),0);}
    reset();e.guest_write32(state+100,1);run();assert.equal(value(20),90);
    // Enter after acquiring resources to prove no-log error cleanup ownership.
    reset();set('file',11);set('childRole',1);set('dc',31);set('object',42);set('owned',1);set('old',33);set('bitmap',43);run('ioFailure');assert.equal(value(48),1);assert.equal(value(52),2);assert.equal(value(44),1);assert.equal(value(20),90);
    reset(true);set('file',11);set('registered',1);set('created',1);run('ioFailure');assert.equal(value(28),1);assert.equal(value(40),1);assert.equal(value(32),1);assert.equal(value(16),3);assert.equal(value(20),90);
    const expanded=alloc(128);put(expanded,Buffer.from('C:\\GO5228\\GO5228.EXE /child\0'));reset();e.guest_write32(state+8,expanded);assert.equal((run().match(/case.id=/g)||[]).length,18);assert.equal(value(24),0,'expanded child path never supervises recursively');
    const meta=[e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva()];
    for(let tid=1;tid<=16;tid++){e.init_thread(tid-1,...meta);assert.equal(e.get_current_thread_id(),tid);reset();set('file',11);set('object',42);set('fn',seamArea+seams.labels.get('GetObjectA'));set('capacity',300);set('output',addr('guarded')+16);const t=run('invoke');assert.equal(value(56),1);assert(t.includes('call.return=00000001'));}
    console.log('PASS SYNTHETIC ONLY: 18 cases/578 raw calls/full canaries/order, initialized actual TIDs1..16, missing/unsupported/fallback/prerequisite, normal/error/45s+1s timeout and owned cleanup; NO WINDOWS ORACLE');
  }finally{ctx.stopAudio?.();}
}
structural();if(process.argv.includes('--seam'))synthetic().catch(e=>{console.error(e);process.exitCode=1;});

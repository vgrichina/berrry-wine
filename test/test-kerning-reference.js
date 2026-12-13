'use strict';
// Literal structural checks and optional authored API seams. NEVER Windows results.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {makeProbe,generate,capacities,MATRIX}=require('../tools/gen-kerning-reference');
const {makeFonts}=require('../tools/kerning-reference-fonts.cjs');
const {readPE}=require('../lib/pe');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function sum(b){let n=0;for(let i=0;i<b.length;i+=4)n=(n+((b[i]||0)*0x1000000+(b[i+1]||0)*65536+(b[i+2]||0)*256+(b[i+3]||0)))>>>0;return n;}
function fonts() {
  const expected=[
    ['Kerning5180Regular',1500,'f51d7329e57db316b399c8f6d796e3603ee4fad6a4fc5f13c40a0c03e36f73ba',[[32,1],[65,2],[66,3],[67,4],[8220,5],[20038,2]]],
    ['Kerning5180Second',1492,'e8b2c062b0863b58c7b767db20ded23f08da3e4c5ec5897bc2d24e04d6634b56',[[32,1],[65,3],[66,2],[67,4],[8220,5],[20038,3]]],
    ['Kerning5180Symbol',1476,'ed005b98f52a4d888e610652c38247e98f7dbc34b30a4e77416b64da91fb6a81',[[61505,2],[61506,3],[61507,4],[61587,5]]],
    ['Kerning5180NoTable',1440,'83d2fd0047fa65a9b0c88315c54023d1c15f6a084f655e802c3f8b59bee53928',[[32,1],[65,2],[66,3],[67,4],[8220,5],[20038,2]]],
  ];
  const {files}=makeFonts();assert.equal(files.length,4);
  files.forEach(({family,bytes:b},index)=> {
    const [name,length,digest,pairs]=expected[index];assert.equal(family,name);assert.equal(b.length,length);assert.equal(hash(b),digest);assert.equal(sum(b),0xb1b0afba);
    assert.equal(b.readUInt32BE(),0x10000);const tables=new Map();let previous='';
    for(let i=0;i<b.readUInt16BE(4);i++) {
      const d=12+i*16,tag=b.toString('ascii',d,d+4),start=b.readUInt32BE(d+8),n=b.readUInt32BE(d+12);
      assert(tag>previous);previous=tag;assert.equal(start%4,0);assert(start+n<=b.length);
      const t=Buffer.from(b.subarray(start,start+n));if(tag==='head')t.writeUInt32BE(0,8);
      assert.equal(sum(t),b.readUInt32BE(d+4),'table checksum '+tag);tables.set(tag,b.subarray(start,start+n));
    }
    assert.equal(tables.get('head').readUInt16BE(18),1000);
    const cmap=tables.get('cmap');assert.equal(cmap.readUInt16BE(2),1);assert.equal(cmap.readUInt16BE(4),3);assert.equal(cmap.readUInt16BE(6),index===2?0:1);
    const c=cmap.subarray(cmap.readUInt32BE(8)),n=c.readUInt16BE(6)/2;assert.equal(c.readUInt16BE(),4);assert.equal(n,pairs.length+1);
    const actual=[];
    for(let i=0;i<n;i++) {
      const end=c.readUInt16BE(14+2*i),start=c.readUInt16BE(16+2*n+2*i),delta=c.readUInt16BE(16+4*n+2*i),range=c.readUInt16BE(16+6*n+2*i);
      assert.equal(start,end);assert.equal(range,0);if(end!==65535)actual.push([end,(end+delta)&65535]);
    }
    assert.deepEqual(actual,pairs);
    if(index===3)assert(!tables.has('kern'));
    else {
      const k=tables.get('kern');assert.equal(k.toString('hex'),'00000001000000260001000400180002000000020003ff9c00030002003200040005000000050002ffd8');
      assert.equal(k.length,42);assert.equal(k.readUInt16BE(6),38);assert.equal(k.readUInt16BE(8),1);assert.equal(k.readUInt16BE(10),4);
      const rows=[];for(let i=0;i<4;i++)rows.push([k.readUInt16BE(18+i*6),k.readUInt16BE(20+i*6),k.readInt16BE(22+i*6)]);
      assert.deepEqual(rows,[[2,3,-100],[3,2,50],[4,5,0],[5,2,-40]]);
    }
    const names=tables.get('name'),values=new Map();
    for(let i=0;i<names.readUInt16BE(2);i++){const d=6+i*12,start=names.readUInt16BE(4)+names.readUInt16BE(d+10),size=names.readUInt16BE(d+8);values.set(names.readUInt16BE(d+6),Buffer.from(names.subarray(start,start+size)).swap16().toString('utf16le'));}
    assert.equal(values.get(1),name);assert.equal(values.get(4),name);assert(values.get(0).includes('CC0'));
  });
}
function inspect(image) {
  assert.equal(image.toString('ascii',0,2),'MZ');const nt=image.readUInt32LE(60),o=nt+24,s=o+image.readUInt16LE(nt+20);
  assert.equal(image.readUInt32LE(nt),0x4550);assert.equal(image.readUInt16LE(nt+4),0x14c);assert.equal(image.readUInt16LE(nt+6),1);assert.equal(image.readUInt32LE(nt+8),0);
  assert.equal(image.readUInt16LE(o),0x10b);assert.equal(image.readUInt16LE(o+68),3);assert.equal(image.readUInt16LE(o+48),4);assert.equal(image.readUInt16LE(o+50),0);
  assert.equal(image.readUInt32LE(o+28),0x400000);assert.equal(image.readUInt32LE(s+36),0xe0000060);assert(image.length<32768);
  const raw=image.readUInt32LE(s+20),rva=image.readUInt32LE(s+12),size=image.readUInt32LE(s+16);
  function offset(v){assert(v>=rva&&v<rva+size);return v-rva+raw;}
  const str=p=>image.toString('ascii',p,image.indexOf(0,p));
  const wanted={
    'KERNEL32.dll':['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess','GetCommandLineA','lstrlenA','lstrcmpA','GetModuleHandleA','GetProcAddress','GetVersionExA','GetACP','CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'],
    'GDI32.dll':['AddFontResourceA','RemoveFontResourceA','CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetTextFaceA','GetTextMetricsA','SetMapMode','GetMapMode','SetWindowExtEx','SetViewportExtEx','GetWindowExtEx','GetViewportExtEx'],
  };
  const actual={},iat=new Map();let d=offset(image.readUInt32LE(o+104));
  for(let i=0;i<3;i++,d+=20) {
    if(!image.readUInt32LE(d)){assert.equal(i,2);break;}
    const dll=str(offset(image.readUInt32LE(d+12))),names=[];let t=offset(image.readUInt32LE(d)),address=image.readUInt32LE(d+16)+0x400000;
    for(let n=0;n<40;n++,t+=4,address+=4){const x=image.readUInt32LE(t);if(!x)break;assert.equal(x>>>31,0);const name=str(offset(x)+2);names.push(name);iat.set(name,address);}
    actual[dll]=names;
  }
  assert.deepEqual(actual,wanted);
  for(const n of [0,2,5,9,13,14])assert.equal(image.readUInt32LE(o+96+8*n),0,'no exports/resources/relocs/TLS/delay/CLR');
  // Cross-check with the existing authored PE reader, independently of MiniPe.
  const parsed=readPE(image);assert(parsed);
  return {offset,entry:0x400000+image.readUInt32LE(o+16),iat};
}
function structural() {
  fonts();const a=makeProbe(),b=makeProbe();assert.deepEqual(a.image,b.image);inspect(a.image);
  assert.deepEqual(capacities(0),[0,1]);assert.deepEqual(capacities(1),[0,1,2]);assert.deepEqual(capacities(2),[0,1,2,3]);assert.deepEqual(capacities(64),[0,1,63,64,65]);
  for(const n of [-1,65,0xffffffff,NaN,1.5])assert.throws(()=>capacities(n));
  assert.equal(MATRIX.length,21);for(const face of [0,1,3])for(const charset of [0,128,136])for(const height of [-100,-200])assert(MATRIX.some(x=>x.face===face&&x.charset===charset&&x.height===height&&!x.mapped));
  assert.deepEqual(MATRIX.filter(x=>x.face===2),[{face:2,charset:2,height:-100,mapped:0},{face:2,charset:2,height:-200,mapped:0}]);assert.equal(MATRIX.filter(x=>x.mapped).length,1);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kerning-reference-'));
  try {
    generate(path.join(dir,'a'));generate(path.join(dir,'b'));assert.throws(()=>generate(path.join(dir,'a')),/empty/);
    const files=fs.readdirSync(path.join(dir,'a')).sort();assert.deepEqual(files,['FONTS.JSN','HASHES.TXT','K5184B.TTF','K5184N.TTF','K5184R.TTF','K5184S.TTF','KR5184.EXE','PROTOCOL.JSN','RECOVER.TXT','REQUEST.TXT']);
    for(const f of files){assert(/^[A-Z0-9]{1,8}\.[A-Z0-9]{1,3}$/.test(f));assert.deepEqual(fs.readFileSync(path.join(dir,'a',f)),fs.readFileSync(path.join(dir,'b',f)));}
    for(const row of fs.readFileSync(path.join(dir,'a','HASHES.TXT'),'ascii').trim().split('\r\n')){const [h,n]=row.split('  ');assert.equal(hash(fs.readFileSync(path.join(dir,'a',n))),h);}
    const m=JSON.parse(fs.readFileSync(path.join(dir,'a','PROTOCOL.JSN')));assert.equal(m.maxTotal,64);assert.equal(m.maxCapacity,65);assert.equal(m.bufferBytes,16+65*8+16);assert.equal(m.hostWaitMs,45000);assert.equal(m.cleanupWaitMs,1000);assert.equal(m.maximumCalls,294);
  }finally{fs.rmSync(dir,{recursive:true});}
  console.log('PASS deterministic small PE32/imports/layout, tracked CC0 font literal maps/kern/checksums, 21-case finite protocol, short names and empty-packet recovery');
}
async function synthetic() {
  // All external calls are replaced by authored synthetic machine-code seams.
  // Real emulator GetKerningPairs is NEVER called or treated as a reference.
  const {createHostImports}=require('../lib/host-imports');const {checkLoadPeEntry}=require('../lib/process-boot');
  const {MiniPe}=require('./helpers/mini-pe');
  const module=await WebAssembly.compile(fs.readFileSync('build/wine-assembly.wasm'));
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});const ctx={getMemory:()=>memory.buffer};
  const imports=createHostImports(ctx);imports.host.memory=memory;const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  const f=makeProbe(),layout=inspect(f.image),put=(a,b)=>{for(let i=0;i<b.length;i++)e.guest_write8(a+i,b[i]);},read=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(a+i)));
  new Uint8Array(memory.buffer,e.get_staging(),f.image.length).set(f.image);assert(checkLoadPeEntry(e.load_pe(f.image.length)));e.set_api_log(0);
  const alloc=n=>{const a=e.guest_alloc(n)>>>0;assert(a);return a;};
  const stack=alloc(8192),out=alloc(1100000),state=alloc(96),seamArea=alloc(8192);
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0);return [...b];};
  const addr=n=>f.pe.addr(n),get=n=>e.guest_read32(addr(n))>>>0,set=(n,v)=>e.guest_write32(addr(n),v);
  const command=f.pe.blobs.find(x=>x.bytes.equals(Buffer.from('KR5184.EXE /child\0')));assert(command);
  const commandAddress=0x401000+command.at;
  let host=false,timeout=false;
  const seams=new MiniPe({imports:{}}); // only an assembler; no additional PE load
  const b=(...v)=>seams._b(...v),d=v=>seams._d(v),ret=n=>seams.ret(n);
  const mov=(a,v)=>{b(0xc7,0x05);d(a);d(v);};
  function begin(n){seams.label(n);}
  function counter(offset){b(0xff,0x05);d(state+offset);}
  begin('WriteFile');b(0x60,0x8b,0x3d);d(state);b(0x8b,0x74,0x24,40,0x8b,0x4c,0x24,44,0xfc,0xf3,0xa4,0x89,0x3d);d(state);
  b(0x8b,0x44,0x24,48,0x8b,0x54,0x24,44,0x89,0x10,0x61);seams.movEax(1);ret(20);
  begin('SetLastError');b(0x8b,0x44,0x24,4,0xa3);d(state+4);ret(4);
  begin('GetLastError');b(0xa1);d(state+4);ret(0);
  begin('GetCommandLineA');b(0xa1);d(state+8);ret(0);
  begin('lstrlenA');b(0x8b,0x54,0x24,4);seams.movEax(0);begin('strlenLoop');b(0x80,0x3c,0x02,0);seams.jz('strlenDone');b(0x40);seams.cmpEax(64);seams.jnz('strlenLoop');begin('strlenDone');ret(4);
  begin('lstrcmpA');b(0x56,0x57,0x8b,0x74,0x24,12,0x8b,0x7c,0x24,16);seams.movEcx(64);begin('strcmpLoop');b(0x8a,0x06,0x3a,0x07);seams.jnz('strcmpBad');b(0x84,0xc0);seams.jz('strcmpGood');b(0x46,0x47);seams.decEcx();seams.jnz('strcmpLoop');begin('strcmpBad');seams.movEax(1);b(0x5f,0x5e);ret(8);begin('strcmpGood');seams.movEax(0);b(0x5f,0x5e);ret(8);
  begin('GetVersionExA');seams.movEax(1);ret(4);
  begin('GetACP');seams.movEax(999);ret(0); // unmistakably SYNTHETIC, not a Windows ACP observation
  begin('GetModuleHandleA');seams.movEax(10);ret(4);
  begin('GetProcAddress');b(0xa1);d(state+12);ret(8);
  begin('CreateFileA');seams.movEax(11);ret(28);
  begin('CloseHandle');counter(16);seams.movEax(1);ret(4);
  begin('ExitProcess');b(0x8b,0x44,0x24,4,0xa3);d(state+20);b(0xbc);d(stack+4096);ret(0);
  begin('AddFontResourceA');counter(24);seams.movEax(1);ret(4);
  begin('RemoveFontResourceA');counter(28);seams.movEax(1);ret(4);
  begin('CreateProcessA');mov(addr('childProcess'),21);mov(addr('childThread'),22);seams.movEax(1);ret(40);
  begin('WaitForSingleObject');counter(32);b(0xa1);d(state+36);mov(state+36,0);ret(8);
  begin('GetExitCodeProcess');mov(addr('exitCode'),0);seams.movEax(1);ret(8);
  begin('TerminateProcess');counter(40);seams.movEax(1);ret(8);
  begin('CreateCompatibleDC');seams.movEax(31);ret(4);
  begin('DeleteDC');counter(44);seams.movEax(1);ret(4);
  begin('CreateFontA');seams.movEax(32);ret(56);
  begin('SelectObject');counter(48);seams.movEax(33);ret(8);
  begin('DeleteObject');counter(52);seams.movEax(1);ret(4);
  begin('GetTextFaceA');b(0x60,0x8b,0x35);d(addr('face'));b(0xbf);d(addr('actualFace'));seams.movEcx(32);b(0xfc,0xf3,0xa4,0x61);seams.movEax(20);ret(12);
  begin('GetTextMetricsA');b(0xa1);d(addr('height'));b(0xf7,0xd8,0xa3);d(addr('metrics'));b(0xa1);d(addr('charset'));b(0xa2);d(addr('metrics')+52);seams.movEax(1);ret(8);
  begin('SetMapMode');seams.movEax(1);ret(8);
  begin('GetMapMode');seams.movEax(1);ret(4);
  for(const n of ['SetWindowExtEx','SetViewportExtEx']){begin(n);seams.movEax(1);ret(16);}
  for(const n of ['GetWindowExtEx','GetViewportExtEx']){begin(n);seams.movEax(1);ret(8);}
  begin('pairAPI');counter(56);b(0xa1);d(state+60);seams.testEax();seams.jz('pairNormal');
  seams.cmpEax(65);seams.jz('pairForced');b(0xa3);d(state+4);seams.movEax(0);begin('pairForced');ret(12);
  begin('pairNormal');b(0x8b,0x44,0x24,12,0x85,0xc0);seams.jz('pairNull');b(0x83,0x7c,0x24,8,0);seams.jz('pairEmpty');
  b(0x60,0x8b,0x7c,0x24,44,0x8b,0x4c,0x24,40,0x3b,0x0d);d(state+68);b(0x0f,0x86);seams._rel('syntheticCountReady');b(0x8b,0x0d);d(state+68);
  begin('syntheticCountReady');b(0x89,0xc8,0xa3);d(state+72);seams.testEax();seams.jz('syntheticFilled');b(0xba);d(0x67419300);
  begin('syntheticFill');b(0x89,0x17,0xc7,0x47,4);d(0);b(0x83,0xc7,8,0x42);seams.decEcx();seams.jnz('syntheticFill');
  begin('syntheticFilled');b(0x61,0xa1);d(state+72);ret(12); // indexed synthetic WORDs + zero amounts, no Windows oracle
  begin('pairEmpty');seams.movEax(0);ret(12);begin('pairNull');b(0xa1);d(state+64);ret(12);
  const code=Buffer.from(seams.code);for(const x of seams.fixups){assert.equal(x.kind,'rel32');code.writeInt32LE(seams.labels.get(x.label)-(x.at+4),x.at);}
  put(seamArea,code);e.invalidate_code_range(seamArea,code.length);
  for(const [name,iat]of layout.iat)e.guest_write32(iat,seamArea+seams.labels.get(name));
  function reset() {
    for(const x of f.pe.blobs)put(0x401000+x.at,x.bytes);
    put(state,Buffer.alloc(96));e.guest_write32(state,out);e.guest_write32(state+8,host?addr('guarded'):commandAddress);e.guest_write32(state+64,2);e.guest_write32(state+68,1);
    e.guest_write32(state+12,seamArea+seams.labels.get('pairAPI'));e.guest_write32(state+36,timeout?258:0);e.guest_write32(state+20,0xffffffff);
    put(stack,Buffer.alloc(8192,0xa7));e.guest_write32(stack+4096,0);
  }
  const codeAt=layout.entry-0x401000-f.pe.labels.get('entry');
  function body(n){return 0x401000+codeAt+f.pe.labels.get(n);}
  function run(n) {
    e.clear_yield();e.set_esp(stack+4096);e.set_eip(body(n));
    for(let i=0;i<16000&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
    assert.equal(e.get_eip(),0,'finite synthetic body '+n);assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp(),stack+4100,'stdcall and authored subroutine stack balanced');
    const length=(e.guest_read32(state)>>>0)-out;assert(length>=0&&length<1048576);return read(out,length).toString('ascii');
  }
  try {
    // Both branches execute only synthetic API seams, including complete child matrix.
    reset();const child=run('entry');assert.equal(e.guest_read32(state+20),0);assert(child.includes('actual.ACP=000003E7'));
    assert.equal((child.match(/case.id=/g)||[]).length,21);assert.equal((child.match(/call.return=/g)||[]).length,252);
    assert.equal(e.guest_read32(state+56),252);assert.equal(e.guest_read32(state+44),1);assert.equal(e.guest_read32(state+52),21);assert.equal(e.guest_read32(state+48),42);
    const caps=[...child.matchAll(/call.capacity=([0-9A-F]{8})/g)].slice(0,6).map(x=>parseInt(x[1],16));assert.deepEqual(caps,[0,1,0,1,2,3]);
    const dumps=[...child.matchAll(/call.guarded.rawHex=([0-9A-F]+)/g)].map(x=>Buffer.from(x[1],'hex'));assert.equal(dumps.length,252);
    dumps.forEach((v,i)=>{assert.equal(v.length,552);const expected=Buffer.alloc(552,0xa5);if(i%6>=3)Buffer.from('0093416700000000','hex').copy(expected,16);assert.deepEqual(v,expected,'full prefix/pair/zero amount/unchanged tail/suffix');});
    assert.equal((child.match(/pair.raw8=0093416700000000/g)||[]).length,126);assert.equal((child.match(/pair.index=00000000/g)||[]).length,126);
    for(const [mode,status,message]of [[65,33,'native count exceeds 64'],[120,32,'unsupported function'],[5,38,'sizing failed']]) {
      reset();e.guest_write32(state+60,mode);const text=run('entry');assert.equal(e.guest_read32(state+20),status);assert(text.includes(message));
      assert.equal(e.guest_read32(state+56),1,'stop after first failed finite call');assert.equal(e.guest_read32(state+44),1);assert.equal(e.guest_read32(state+52),1);
    }
    reset();e.guest_write32(state+12,0);const unavailable=run('entry');assert(unavailable.includes('unsupported function'));assert.equal(e.guest_read32(state+20),32);assert.equal(e.guest_read32(state+56),0);
    for(const mode of [false,true]){host=true;timeout=mode;reset();const text=run('entry');assert.equal(e.guest_read32(state+24),4);assert.equal(e.guest_read32(state+28),4);assert.equal(e.guest_read32(state+16),3);assert.equal(e.guest_read32(state+40),mode?1:0);assert.equal(e.guest_read32(state+32),mode?2:1);assert.equal(e.guest_read32(state+20),mode?124:0);assert(text.includes('process.status='));}
    host=false;timeout=false;
    for(const [total,expected]of [[0,[0,1]],[1,[0,1,2]],[2,[0,1,2,3]],[64,[0,1,63,64,65]]]) {
      reset();set('file',11);set('fn',seamArea+seams.labels.get('pairAPI'));set('dc',31);e.guest_write32(state+64,total);
      const text=run('enumerate');assert.deepEqual([...text.matchAll(/call.capacity=([0-9A-F]{8})/g)].map(x=>parseInt(x[1],16)),[0,1,...expected]);
    }
    const expanded=alloc(64);put(expanded,Buffer.from('C:\\KR5184\\KR5184.EXE /child\0'));reset();e.guest_write32(state+8,expanded);
    const expandedText=run('entry');assert.equal((expandedText.match(/case.id=/g)||[]).length,21);assert.equal(e.guest_read32(state+24),0,'expanded child path never recurses into supervisor');
    reset();e.guest_write32(state+64,64);e.guest_write32(state+68,64);const maximum=run('entry');
    assert.equal(e.guest_read32(state+20),0);assert.equal((maximum.match(/call.return=/g)||[]).length,294);assert.equal((maximum.match(/pair.raw8=/g)||[]).length,8064);
    const records=[...maximum.matchAll(/pair.raw8=([0-9A-F]{16})/g)].map(x=>x[1]);
    for(let i=0;i<64;i++){const record=Buffer.alloc(8);record.writeUInt32LE(0x67419300+i);assert.equal(records[64+i],record.toString('hex').toUpperCase(),'raw records retain index order');}
    const meta=[e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva()];
    for(let tid=1;tid<=16;tid++) {
      e.init_thread(tid-1,...meta);assert.equal(e.get_current_thread_id(),tid);reset();set('file',11);set('fn',seamArea+seams.labels.get('pairAPI'));set('dc',31);set('oldfont',33);set('font',32);
      run('enumerate');assert.equal(e.guest_read32(state+56),6);run('disposeFont');assert.equal(get('font'),0);assert.equal(get('oldfont'),0);
    }
    console.log('PASS SYNTHETIC ONLY: full child logging/guards/zero raw pair/order/tail, host normal+45s timeout paths/font removal/handles, initialized TIDs1..16/ABI; NO WINDOWS REFERENCE');
  }finally{ctx.stopAudio?.();}
}
structural();if(process.argv.includes('--seam'))synthetic().catch(e=>{console.error(e);process.exitCode=1;});

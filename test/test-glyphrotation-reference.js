'use strict';
// Literal structural checks and optional authored API seams. NEVER Windows results.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {makeProbe,generate}=require('../tools/gen-glyphrotation-reference');
const {readPE}=require('../lib/pe');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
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
    'GDI32.dll':['AddFontResourceA','RemoveFontResourceA','CreateCompatibleDC','DeleteDC','CreateFontA','SelectObject','DeleteObject','GetTextFaceA','GetTextMetricsA','GetDeviceCaps'],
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
  const a=makeProbe(),b=makeProbe();assert.deepEqual(a.image,b.image);inspect(a.image);
  const font=fs.readFileSync(path.join(__dirname,'fixtures/ttc-ebdt/bitmap.ttf'));assert.equal(hash(font),'d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d');
  for(const [n,h]of [['mat0','00000100000000000000000000000100'],['mat1','00000000000001000000ffff00000000']])assert.equal(a.pe.blobs.find(x=>0x401000+x.at===a.pe.addr(n)).bytes.toString('hex'),h);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'glyphrotation-reference-'));
  try {generate(path.join(dir,'a'));generate(path.join(dir,'b'));assert.throws(()=>generate(path.join(dir,'a')),/fresh/);
    fs.mkdirSync(path.join(dir,'empty'));assert.throws(()=>generate(path.join(dir,'empty')),/fresh/);
    const files=fs.readdirSync(path.join(dir,'a')).sort();assert.deepEqual(files,['B5236.TTF','GR5236.EXE','HASHES.TXT','PROTOCOL.JSN','RECOVER.TXT','REQUEST.TXT']);
    for(const f of files){assert(/^[A-Z0-9]{1,8}\.[A-Z0-9]{1,3}$/.test(f));assert.deepEqual(fs.readFileSync(path.join(dir,'a',f)),fs.readFileSync(path.join(dir,'b',f)));}
    for(const row of fs.readFileSync(path.join(dir,'a','HASHES.TXT'),'ascii').trim().split('\r\n')){const [h,n]=row.split('  ');assert.equal(hash(fs.readFileSync(path.join(dir,'a',n))),h);}
    const p=JSON.parse(fs.readFileSync(path.join(dir,'a','PROTOCOL.JSN')));assert.equal(p.maximumCalls,24);assert.equal(p.maxPayload,4096);assert.equal(p.bufferBytes,4128);assert.equal(p.hostWaitMs,45000);assert.equal(p.cleanupWaitMs,1000);assert.equal(p.nativeAnswers,null);
    assert.equal(p.character,65);assert.equal(p.height,-20);assert.equal(p.face,'Fixture Bitmap');assert.deepEqual(p.formats,[0,1,2]);assert.equal(p.sentinel,0x76543210);
    assert.deepEqual(fs.readFileSync(path.join(dir,'a','B5236.TTF')),font);
  }finally{fs.rmSync(dir,{recursive:true});}
  console.log('PASS literal PE32/imports/layout/MAT2/font SHA, deterministic short-name fresh packet/support hashes; no Windows answers');
}
async function synthetic() {
  // All external calls are replaced by authored synthetic machine-code seams.
  // Real emulator GetGlyphOutline is NEVER called or treated as a reference.
  const {createHostImports}=require('../lib/host-imports');const {checkLoadPeEntry}=require('../lib/process-boot');
  const {MiniPe}=require('./helpers/mini-pe');
  const module=await WebAssembly.compile(fs.readFileSync('build/wine-assembly.wasm'));
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});const ctx={getMemory:()=>memory.buffer};
  const imports=createHostImports(ctx);imports.host.memory=memory;const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  const f=makeProbe(),layout=inspect(f.image),put=(a,b)=>{for(let i=0;i<b.length;i++)e.guest_write8(a+i,b[i]);},read=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(a+i)));
  new Uint8Array(memory.buffer,e.get_staging(),f.image.length).set(f.image);assert(checkLoadPeEntry(e.load_pe(f.image.length)));e.set_api_log(0);
  const alloc=n=>{const a=e.guest_alloc(n)>>>0;assert(a);return a;};
  const stack=alloc(8192),out=alloc(600000),state=alloc(112),seamArea=alloc(8192),literalFace=alloc(32);
  put(literalFace,Buffer.from('Fixture Bitmap\0'));
  const addr=n=>f.pe.addr(n);
  const command=f.pe.blobs.find(x=>x.bytes.equals(Buffer.from('GR5236.EXE /child\0')));assert(command);
  const commandAddress=0x401000+command.at;
  let host=false,timeout=false;
  const seams=new MiniPe({imports:{}}); // only an assembler; no additional PE load
  const b=(...v)=>seams._b(...v),d=v=>seams._d(v),ret=n=>seams.ret(n);
  const mov=(a,v)=>{b(0xc7,0x05);d(a);d(v);};
  function begin(n){seams.label(n);}
  function counter(offset){b(0xff,0x05);d(state+offset);}
  begin('WriteFile');counter(88);b(0xa1);d(state+88);b(0x3b,0x05);d(state+92);seams.jz('writeFail');
  mov(state+4,0xdeadbeef); // Logging clobbers LastError; probe must capture it first.
  b(0x60,0x8b,0x3d);d(state);b(0x8b,0x74,0x24,40,0x8b,0x4c,0x24,44,0xfc,0xf3,0xa4,0x89,0x3d);d(state);
  b(0x8b,0x44,0x24,48,0x8b,0x54,0x24,44,0x89,0x10,0x61);seams.movEax(1);ret(20);
  begin('writeFail');seams.movEax(0);ret(20);
  begin('SetLastError');b(0x8b,0x44,0x24,4,0xa3);d(state+4);ret(4);
  begin('GetLastError');b(0xa1);d(state+4);ret(0);
  begin('GetCommandLineA');b(0xa1);d(state+8);ret(0);
  begin('lstrlenA');b(0x8b,0x54,0x24,4);seams.movEax(0);begin('strlenLoop');b(0x80,0x3c,0x02,0);seams.jz('strlenDone');b(0x40);seams.cmpEax(64);seams.jnz('strlenLoop');begin('strlenDone');ret(4);
  begin('lstrcmpA');b(0x56,0x57,0x8b,0x74,0x24,12,0x8b,0x7c,0x24,16);seams.movEcx(64);begin('strcmpLoop');b(0x8a,0x06,0x3a,0x07);seams.jnz('strcmpBad');b(0x84,0xc0);seams.jz('strcmpGood');b(0x46,0x47);seams.decEcx();seams.jnz('strcmpLoop');begin('strcmpBad');seams.movEax(1);b(0x5f,0x5e);ret(8);begin('strcmpGood');seams.movEax(0);b(0x5f,0x5e);ret(8);
  begin('GetVersionExA');seams.movEax(1);ret(4);
  begin('GetACP');seams.movEax(999);ret(0); // unmistakably SYNTHETIC, not a Windows ACP observation
  begin('GetModuleHandleA');seams.movEax(10);ret(4);
  begin('GetProcAddress');b(0x8b,0x44,0x24,8,0x80,0x78,15,0x57);seams.jz('lookupW');b(0xa1);d(state+12);ret(8);
  begin('lookupW');b(0xa1);d(state+104);ret(8);
  begin('CreateFileA');seams.cmpArg(20,1);seams.jnz('badOpen');seams.movEax(11);ret(28);
  begin('badOpen');mov(state+84,1);seams.movEax(0xffffffff);ret(28);
  begin('CloseHandle');counter(16);seams.movEax(1);ret(4);
  begin('ExitProcess');b(0x8b,0x44,0x24,4,0xa3);d(state+20);b(0xbc);d(stack+4096);ret(0);
  begin('AddFontResourceA');counter(24);b(0xa1);d(state+80);seams.cmpEax(1);seams.jz('addFail');seams.movEax(1);ret(4);begin('addFail');seams.movEax(0);ret(4);
  begin('RemoveFontResourceA');counter(28);b(0xa1);d(state+80);seams.cmpEax(9);seams.jz('removeFail');seams.movEax(1);ret(4);
  begin('removeFail');seams.movEax(0);ret(4);
  begin('CreateProcessA');b(0xa1);d(state+80);seams.cmpEax(3);seams.jz('processFail');mov(addr('childProcess'),21);mov(addr('childThread'),22);seams.movEax(1);ret(40);
  begin('processFail');seams.movEax(0);ret(40);
  begin('WaitForSingleObject');counter(32);b(0xa1);d(state+36);b(0x50,0xa1);d(state+76);b(0xa3);d(state+36);b(0x58);ret(8);
  begin('GetExitCodeProcess');mov(addr('exitCode'),0);seams.movEax(1);ret(8);
  begin('TerminateProcess');counter(40);seams.movEax(1);ret(8);
  begin('CreateCompatibleDC');seams.movEax(31);ret(4);
  begin('DeleteDC');counter(44);seams.movEax(1);ret(4);
  begin('CreateFontA');seams.cmpArg(4,0xffffffec);seams.jnz('fontFail');b(0xa1);d(state+80);seams.cmpEax(5);seams.jz('fontFail');seams.movEax(32);ret(56);
  begin('fontFail');seams.movEax(0);ret(56);
  begin('SelectObject');counter(48);b(0xa1);d(state+80);seams.cmpEax(6);seams.jz('selectFail');seams.cmpEax(7);seams.jnz('selectOK');b(0xa1);d(state+48);seams.cmpEax(2);seams.jz('selectFail');
  begin('selectOK');seams.movEax(33);ret(8);
  begin('selectFail');seams.movEax(0xffffffff);ret(8);
  begin('DeleteObject');counter(52);seams.movEax(1);ret(4);
  begin('GetTextFaceA');b(0xa1);d(state+80);seams.cmpEax(2);seams.jz('badFace');b(0x60,0xbe);d(literalFace);b(0xbf);d(addr('actualFace'));seams.movEcx(32);b(0xfc,0xf3,0xa4,0x61);seams.movEax(14);ret(12);
  begin('badFace');seams.movEax(1);ret(12);
  begin('GetTextMetricsA');b(0xa1);d(addr('height'));b(0xf7,0xd8,0xa3);d(addr('metrics'));b(0xa1);d(addr('charset'));b(0xa2);d(addr('metrics')+52);seams.movEax(1);ret(8);
  begin('GetDeviceCaps');seams.movEax(24);ret(8);
  begin('glyphAPIA');mov(state+96,65);seams.jmp('glyphAPI');
  begin('glyphAPIW');mov(state+96,87);seams.jmp('glyphAPI');
  begin('glyphAPI');counter(56);
  b(0xa1);d(state+96);b(0x3b,0x05);d(addr('api'));seams.jnz('abiBad');
  for(const [offset,value]of [[4,31],[8,65],[16,addr('gm')]]){seams.cmpArg(offset,value);seams.jnz('abiBad');}
  b(0x60,0x8b,0x7c,0x24,48);seams.movEcx(20);seams.movEax(0x3c);b(0xfc,0xf3,0xaa,0x61);
  b(0xa1);d(state+60);seams.testEax();seams.jz('glyphNormal');seams.cmpEax(120);seams.jnz('glyphForced');mov(state+4,120);seams.movEax(0xffffffff);begin('glyphForced');ret(28);
  begin('glyphNormal');b(0x8b,0x44,0x24,24,0x85,0xc0);seams.jz('glyphSize');
  b(0x8b,0x44,0x24,20);seams.testEax();seams.jz('glyphSize');
  // Deliberately only three authored bytes in a larger capacity: tail must stay A9.
  b(0x8b,0x54,0x24,24,0xc6,0x02,0x19,0xc6,0x42,1,0x80,0xc6,0x42,2,0xfe);
  b(0xa1);d(state+68);ret(28);
  begin('glyphSize');b(0xa1);d(state+64);ret(28);
  begin('abiBad');mov(state+84,1);seams.movEax(0xffffffff);ret(28);
  const code=Buffer.from(seams.code);for(const x of seams.fixups){assert.equal(x.kind,'rel32');code.writeInt32LE(seams.labels.get(x.label)-(x.at+4),x.at);}
  put(seamArea,code);e.invalidate_code_range(seamArea,code.length);
  for(const [name,iat]of layout.iat)e.guest_write32(iat,seamArea+seams.labels.get(name));
  function reset() {
    for(const x of f.pe.blobs)put(0x401000+x.at,x.bytes);
    put(state,Buffer.alloc(112));e.guest_write32(state,out);e.guest_write32(state+8,host?addr('guarded'):commandAddress);e.guest_write32(state+64,8);e.guest_write32(state+68,3);
    e.guest_write32(state+12,seamArea+seams.labels.get('glyphAPIA'));e.guest_write32(state+104,seamArea+seams.labels.get('glyphAPIW'));e.guest_write32(state+36,timeout?258:0);e.guest_write32(state+20,0xffffffff);
    put(stack,Buffer.alloc(8192,0xa7));e.guest_write32(stack+4096,0);
  }
  const codeAt=layout.entry-0x401000-f.pe.labels.get('entry');
  function body(n){return 0x401000+codeAt+f.pe.labels.get(n);}
  function run(n) {
    e.clear_yield();e.set_esp(stack+4096);e.set_eip(body(n));
    for(let i=0;i<16000&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);
    assert.equal(e.get_eip(),0,'finite synthetic body '+n);assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp(),stack+4100,'stdcall and authored subroutine stack balanced');
    const length=(e.guest_read32(state)>>>0)-out;assert(length>=0&&length<600000);return read(out,length).toString('ascii');
  }
  try {
    reset();const child=run('entry');assert.equal(e.guest_read32(state+20),0);assert(child.includes('actual.ACP=000003E7'));assert(child.includes('display.BITSPIXEL=00000018'));
    assert.deepEqual([...child.matchAll(/case.id=([0-9A-F]{8})/g)].map(x=>parseInt(x[1],16)),Array.from({length:12},(_,i)=>i));
    assert.equal(e.guest_read32(state+56),24);assert.equal(e.guest_read32(state+84),0);assert.equal(e.guest_read32(state+44),1);assert.equal(e.guest_read32(state+52),1);assert.equal(e.guest_read32(state+48),2);
    assert.equal((child.match(/call.lastError=76543210/g)||[]).length,24,'captured before WriteFile changes LastError');
    assert.deepEqual([...child.matchAll(/cleanup\.(\w+)\.return=/g)].map(x=>x[1]),['SelectObject','DeleteObject','DeleteDC'],'restore before font delete before DC delete');
    const dumps=[...child.matchAll(/call.guarded.rawHex=([0-9A-F]+)/g)].map(x=>Buffer.from(x[1],'hex'));assert.equal(dumps.length,24);
    dumps.forEach((v,i)=>{const expected=Buffer.alloc(4128,0xa9);if(i%2)Buffer.from('1980fe','hex').copy(expected,16);assert.deepEqual(v,expected,'entire prefix/payload/unused capacity/tail/suffix');});
    const gm=[...child.matchAll(/call.GLYPHMETRICS.rawHex=([0-9A-F]+)/g)];assert.equal(gm.length,24);for(const x of gm)assert.equal(x[1],'3C'.repeat(20));
    const matrices=[...child.matchAll(/input.MAT2.rawHex=([0-9A-F]+)/g)].map(x=>x[1]);assert.equal(matrices.length,12);
    assert.deepEqual(matrices,Array.from({length:12},(_,i)=>(i%6<3?'00000100000000000000000000000100':'00000000000001000000FFFF00000000')));
    assert.deepEqual([...child.matchAll(/after.MAT2.rawHex=([0-9A-F]+)/g)].map(x=>x[1]),matrices.flatMap(x=>[x,x]));
    assert.deepEqual([...child.matchAll(/input.format=([0-9A-F]{8})/g)].map(x=>parseInt(x[1],16)),[0,1,2,0,1,2,0,1,2,0,1,2]);
    assert.deepEqual([...child.matchAll(/API.ascii=([0-9A-F]{8})/g)].map(x=>parseInt(x[1],16)),[65,65,65,65,65,65,87,87,87,87,87,87]);
    for(const [mode,status,message]of [[4097,33,'native count exceeds 4096'],[120,32,'unsupported function'],[0xffffffff,38,'GDI_ERROR']]) {
      reset();e.guest_write32(state+60,mode);const text=run('entry');assert.equal(e.guest_read32(state+20),status);assert(text.includes(message));assert.equal(e.guest_read32(state+56),1);assert.equal(e.guest_read32(state+44),1);assert.equal(e.guest_read32(state+52),1);
    }
    reset();e.guest_write32(state+12,0);run('entry');assert.equal(e.guest_read32(state+20),32);assert.equal(e.guest_read32(state+56),0);
    reset();e.guest_write32(state+64,0);e.guest_write32(state+68,0);const zero=run('entry');assert.equal(e.guest_read32(state+20),0);assert.equal(e.guest_read32(state+56),24);assert.equal((zero.match(/call.return=00000000/g)||[]).length,24);
    reset();e.guest_write32(state+64,4096);run('entry');assert.equal(e.guest_read32(state+20),0);
    reset();e.guest_write32(state+64,2);run('entry');assert.equal(e.guest_read32(state+20),33);assert.equal(e.guest_read32(state+56),2,'payload return above supplied capacity stops');
    reset();e.guest_write32(state+80,2);const fallback=run('entry');assert(fallback.includes('face mismatch'));assert.equal(e.guest_read32(state+20),34);assert.equal(e.guest_read32(state+56),0);assert.equal(e.guest_read32(state+44),1);assert.equal(e.guest_read32(state+52),1);
    for(const mode of [5,6]){reset();e.guest_write32(state+80,mode);run('entry');assert.equal(e.guest_read32(state+20),35);assert.equal(e.guest_read32(state+56),0);assert.equal(e.guest_read32(state+44),1);assert.equal(e.guest_read32(state+52),mode===6?1:0);}
    reset();e.guest_write32(state+80,7);run('entry');assert.equal(e.guest_read32(state+20),36,'HGDI_ERROR during restoration is cleanup failure');assert.equal(e.guest_read32(state+52),1);assert.equal(e.guest_read32(state+44),1);
    for(const mode of [false,true]){host=true;timeout=mode;reset();run('entry');assert.equal(e.guest_read32(state+24),1);assert.equal(e.guest_read32(state+28),1);assert.equal(e.guest_read32(state+16),3);assert.equal(e.guest_read32(state+40),mode?1:0);assert.equal(e.guest_read32(state+32),mode?2:1);assert.equal(e.guest_read32(state+20),mode?124:0);}
    reset();e.guest_write32(state+76,258);run('entry');assert.equal(e.guest_read32(state+20),37);assert.equal(e.guest_read32(state+28),1);assert.equal(e.guest_read32(state+16),3);
    timeout=false;reset();e.guest_write32(state+80,1);run('entry');assert.equal(e.guest_read32(state+20),35);assert.equal(e.guest_read32(state+28),0,'never remove failed add');
    reset();e.guest_write32(state+80,3);run('entry');assert.equal(e.guest_read32(state+20),35);assert.equal(e.guest_read32(state+28),1,'CreateProcess failure removes own successful add');
    reset();e.guest_write32(state+80,9);run('entry');assert.equal(e.guest_read32(state+20),36,'failed font removal never claims success');assert.equal(e.guest_read32(state+28),1);
    // Fail individual writes throughout both complete branches, including
    // cleanup logging after custody has been dropped. Never double-remove.
    for(const role of [true,false]) {
      host=role;reset();run('entry');const writes=e.guest_read32(state+88);
      for(let failAt=1;failAt<=writes;failAt++) {
        reset();e.guest_write32(state+92,failAt);run('entry');assert.equal(e.guest_read32(state+20),90);
        assert(e.guest_read32(state+28)<=1,'no duplicate font removal after log error');
        assert(e.guest_read32(state+52)<=1,'no duplicate font delete after log error');
        assert(e.guest_read32(state+44)<=1,'no duplicate DC delete after log error');
        if(role&&e.guest_read32(state+24))assert.equal(e.guest_read32(state+28),1);
      }
    }
    host=false;
    const meta=[e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva()];
    for(let tid=1;tid<=16;tid++){e.init_thread(tid-1,...meta);assert.equal(e.get_current_thread_id(),tid);reset();run('entry');assert.equal(e.guest_read32(state+56),24);assert.equal(e.guest_read32(state+20),0);}
    console.log('PASS SYNTHETIC ONLY: 12 ordered cases, 24 sizing/payload calls, full 20-byte GM and 4128-byte backing dumps/guards/tail/MAT2, zero/error/unsupported/bounds/fallback/font failure, normal+timeout cleanup, real TIDs1..16; NO Windows parity');
  }finally{ctx.stopAudio?.();}
}
structural();if(process.argv.includes('--seam'))synthetic().catch(e=>{console.error(e);process.exitCode=1;});

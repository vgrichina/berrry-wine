'use strict';
// Authored synthetic answers exercise ONLY packet ABI/schema/file writer.
// This test obtains no Windows reference and asserts no BMP classification.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {makeProgram,generate,CASES,MASKS,APIS,IMPORTS}=require('../tools/gen-msvcrt-wide-reference');
const {readPE}=require('../lib/pe');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {createHostImports}=require('../lib/host-imports');
const {VirtualFS}=require('../lib/filesystem');
const sha=b=>createHash('sha256').update(b).digest('hex');
const q=makeProgram(),pe=readPE(q.image);
assert.deepEqual(q.image,makeProgram().image,'deterministic PE');
assert.equal(CASES.length,177);assert.equal(new Set(CASES).size,177);
assert.deepEqual(CASES.slice(0,128),Array.from({length:128},(_,i)=>i));
for(const c of [0x85,0xa0,0x1680,0x180e,0x2028,0x2029,0x202f,0x205f,0x3000,0xfeff,0xd800,0xdc00,0xffff])assert(CASES.includes(c));
for(let c=0x2000;c<=0x200b;c++)assert(CASES.includes(c));
assert.deepEqual(MASKS,[0,8,0x103,4,0x10f,0x40,0x20,0x28]);
assert.equal(q.rows.length,6018);assert.equal(q.maximumClassificationCalls,6018);
for(const r of q.rows)assert.match(r.line,/^L=(C|USER) API=(iswspace|iswctype|_iswctype) CH=[0-9A-F]{8} MASK=[0-9A-F]{8} RAW=00000000\r\n$/);
assert.equal(new Set(q.rows.map(r=>r.line)).size,q.rows.length);
const nt=q.image.readUInt32LE(60),opt=nt+24;
assert.equal(q.image.readUInt32LE(nt+8),0);assert.equal(q.image.readUInt16LE(opt+68),3);
assert.equal(q.image.readUInt16LE(opt+40),4);assert.equal(q.image.readUInt16LE(opt+48),4);
const va=rva=>pe.va2off(pe.imageBase+rva),str=off=>q.image.toString('ascii',off,q.image.indexOf(0,off));
const desc=va(q.image.readUInt32LE(opt+104));
assert.equal(str(va(q.image.readUInt32LE(desc+12))),'KERNEL32.dll');
assert.deepEqual(q.image.subarray(desc+20,desc+40),Buffer.alloc(20));
const imported=[];
for(let t=va(q.image.readUInt32LE(desc));q.image.readUInt32LE(t);t+=4) {
  const r=q.image.readUInt32LE(t);assert.equal(r>>>31,0);imported.push(str(va(r)+2));
}
assert.deepEqual(imported,IMPORTS);
assert(!imported.some(n=>/ReadFile|FindFirst|FindNext|CreateProcess|Sleep|Terminate|Reg|Socket/.test(n)));
assert.equal(q.image.readUInt32LE(opt+96+9*8),0,'no TLS');
assert.equal(q.image.readUInt32LE(opt+96+14*8),0,'no CLR');
for(const site of q.sites.filter(s=>s.name==='setlocale')) {
  assert(site.cdecl);assert.equal(site.args[0],2);assert.equal(site.args.length,2);
}
for(const [name,count] of [['GetFileVersionInfoSizeA',2],['GetFileVersionInfoA',4],['VerQueryValueA',4]]) {
  const site=q.sites.find(s=>s.name===name);assert(site);assert(!site.cdecl);assert.equal(site.args.length,count);
}
assert(q.pe.labels.get('finish')<q.pe.labels.get('measureC'),'completion unreachable by fallthrough into measurements');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cw5432-'));
try {
  const a=path.join(tmp,'a'),b=path.join(tmp,'b');generate(a);generate(b);
  for(const name of fs.readdirSync(a))assert.deepEqual(fs.readFileSync(path.join(a,name)),fs.readFileSync(path.join(b,name)),name);
  assert.throws(()=>generate(a),/EEXIST/);
  const empty=path.join(tmp,'empty');fs.mkdirSync(empty);assert.throws(()=>generate(empty),/EEXIST/);
  for(const row of fs.readFileSync(path.join(a,'SHA256SUMS'),'ascii').trim().split('\r\n')) {
    const [sum,name]=row.split('  ');assert.equal(sha(fs.readFileSync(path.join(a,name))),sum,name);
  }
  assert.equal(JSON.parse(fs.readFileSync(path.join(a,'inventory.json'))).expectedNativeAnswers,null);
} finally {fs.rmSync(tmp,{recursive:true,force:true});}

const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0);return [...b];};
async function selfvalidate(module,mode) {
  const fixture=makeProgram(),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS();vfs.cwd='c:\\cw5432';vfs.dirs.add(vfs.cwd);
  let exit=null;
  const ctx={vfs,getMemory:()=>memory.buffer,onExit:c=>{exit=c>>>0;}};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),fixture.image.length).set(fixture.image);
  const entry=checkLoadPeEntry(e.load_pe(fixture.image.length));assert.equal(entry,pe.imageBase+q.image.readUInt32LE(opt+16));
  e.set_api_log(0);
  const alloc=bytes=>{const a=e.guest_alloc(bytes.length);bytes.forEach((v,i)=>e.guest_write8(a+i,v));return a;};
  const inject=(name,bytes)=>e.guest_write32(fixture.pe.iat.get(name),alloc(bytes));
  const namePtr=name=>{
    const blob=fixture.pe.blobs.find(b=>b.bytes.equals(Buffer.from(name+'\0')));assert(blob);
    return 0x401000+blob.at;
  };
  // Only test-local IAT pointers are changed. Production GetProcAddress and
  // frozen repair fixtures/helpers are neither edited nor exercised here.
  inject('LoadLibraryA',[0xb8,...u32(mode==='noCRT'?0:1),0xc2,4,0]);
  inject('GetModuleFileNameA',[0x31,0xc0,0xc2,12,0]);
  const targets={};
  for(const name of APIS)targets[name]=alloc(name==='iswspace'?
    [0x8b,0x44,0x24,4,0x35,...u32(0xa5432000),0xc3]:
    [0x8b,0x44,0x24,4,0xd1,0xe0,0x33,0x44,0x24,8,0x35,...u32(0xb5432000),0xc3]);
  // Synthetic setlocale writes into one reused return buffer, so successful
  // original restoration proves that the program copied the original bytes.
  const current=alloc(Buffer.from('ORIGINAL\0'+ '\0'.repeat(247)));
  const calls=alloc(Buffer.alloc(4));
  const original=fixture.pe.addr('original');
  const localeCode=[0xff,5,...u32(calls),0x8b,0x44,0x24,8,0x85,0xc0,0x74,24,
    0x8b,0x10,0x89,0x15,...u32(current),0x8b,0x50,4,0x89,0x15,...u32(current+4),
    0xc6,5,...u32(current+8),0,0xb8,...u32(current),0xc3];
  // Query jumps directly to MOV EAX,current (24 bytes after JZ).
  targets.setlocale=alloc(localeCode);
  if(mode==='longQuery')targets.setlocale=alloc([0xb8,...u32(alloc(Buffer.alloc(256,65))),0xc3]);
  if(mode==='identity') {
    const identityPath=Buffer.from('c:\\msvcrt.dll\0');
    const code=[0x8b,0x44,0x24,8];
    const padded=Buffer.alloc(16);identityPath.copy(padded);
    for(let i=0;i<16;i+=4)code.push(0xc7,0x40,i,...padded.subarray(i,i+4));
    code.push(0xb8,...u32(identityPath.length-1),0xc2,12,0);inject('GetModuleFileNameA',code);
    const file=vfs.createFileResult('c:\\msvcrt.dll',0x40000000,1);
    assert(file.handle);vfs.writeFile(file.handle,Buffer.alloc(64),64);vfs.closeHandle(file.handle);
    targets.GetFileVersionInfoSizeA=alloc([0xb8,...u32(52),0xc2,8,0]);
    const version=[0x8b,0x44,0x24,16];
    for(const [off,value] of [[0,0xfeef04bd],[8,0x00060001],[12,0x00120034],[16,0x00060002],[20,0x00560078]])
      version.push(0xc7,0x40,off,...u32(value));
    version.push(0xb8,...u32(1),0xc2,16,0);targets.GetFileVersionInfoA=alloc(version);
    targets.VerQueryValueA=alloc([0x8b,0x44,0x24,4,0x8b,0x4c,0x24,12,0x89,1,
      0x8b,0x4c,0x24,16,0xc7,1,...u32(52),0xb8,...u32(1),0xc2,16,0]);
  }
  if(mode==='restoreFail'||mode==='selectFail'||mode==='queryFail') {
    const when=mode==='restoreFail'?4:mode==='selectFail'?2:1;
    // Test-local wrapper increments the same call counter, returns NULL once,
    // and tail-enters the regular synthetic cdecl function otherwise.
    targets.setlocale=alloc([0x83,0x3d,...u32(calls),when-1,0x75,11,
      0xff,5,...u32(calls),0x31,0xc0,0xc3,0x90,0x90,
      0xb8,...u32(targets.setlocale),0xff,0xe0]);
  }
  const gpa=[0x8b,0x44,0x24,8];
  for(const name of [...APIS,'setlocale','GetFileVersionInfoSizeA','GetFileVersionInfoA','VerQueryValueA']) {
    const target=mode==='missing'||(mode==='noLocale'&&name==='setlocale')||
      (mode==='spaceMissing'&&name==='iswspace')?0:(targets[name]||0);
    gpa.push(0x3d,...u32(namePtr(name)),0x75,8,0xb8,...u32(target),0xc2,8,0);
  }
  gpa.push(0x31,0xc0,0xc2,8,0);inject('GetProcAddress',gpa);
  if(mode==='existingDir')vfs.dirs.add(vfs.cwd+'\\run5432');
  if(mode==='writeFail')inject('WriteFile',[0x31,0xc0,0xc2,20,0]);
  if(mode==='shortWrite')inject('WriteFile',[0x8b,0x44,0x24,16,0xc7,0,...u32(0),0xb8,...u32(1),0xc2,20,0]);
  if(mode==='lateWriteFail') {
    const count=alloc(Buffer.alloc(4)),real=e.guest_read32(fixture.pe.iat.get('WriteFile'))>>>0;
    inject('WriteFile',[0xff,5,...u32(count),0x83,0x3d,...u32(count),100,0x75,5,
      0x31,0xc0,0xc2,20,0,0xb8,...u32(real),0xff,0xe0]);
  }
  if(mode==='closeFail')inject('CloseHandle',[0x31,0xc0,0xc2,4,0]);
  try {
    for(let i=0;i<2048&&exit===null;i++){assert.equal(e.get_yield_reason(),0);e.run(4096);}
    assert.notEqual(exit,null,'finite authored execution');
    const output=vfs.files.get(vfs.cwd+'\\run5432\\cw5432.txt');
    if(mode==='existingDir'){assert.equal(exit,80);assert(!output);return;}
    if(['writeFail','shortWrite','lateWriteFail','closeFail'].includes(mode)) {
      assert.equal(exit,90);
      if(mode==='lateWriteFail'){assert.equal(e.guest_read32(calls),3);assert.equal(e.guest_read32(current)>>>0,0x4749524f);}
      console.log(JSON.stringify({selfValidationOnly:true,mode,exit}));return;
    }
    if(mode==='restoreFail'){assert.equal(exit,91);assert(!Buffer.from(output.data).toString('ascii').includes('COMPLETE'));return;}
    assert.equal(exit,0,mode);
    const text=Buffer.from(output.data).toString('ascii');assert(text.length<=fixture.maximumTextBytes);
    assert.match(text,/^CW5432 BEGIN/);assert(text.endsWith('CW5432 COMPLETE restore=OK_OR_NOT_NEEDED\r\n'));
    assert(!/[^\x09\x0a\x0d\x20-\x7e]/.test(text));
    const rows=text.split('\r\n').filter(l=>l.startsWith('L='));
    if(['full','identity','selectFail','spaceMissing'].includes(mode)) {
      const expected=fixture.rows.filter(r=>!(mode==='selectFail'&&r.phase==='C')&&!(mode==='spaceMissing'&&r.api==='iswspace'));
      assert.equal(rows.length,expected.length);assert.equal(e.guest_read32(calls),4,'query/C/user/restore');
      assert.equal(e.guest_read32(current)>>>0,0x4749524f,'copied ORIGINAL restored');
      assert.equal(e.guest_read32(original)>>>0,0x4749524f);
      for(let i=0;i<rows.length;i++) {
        const r=expected[i],raw=r.api==='iswspace'?(r.scalar^0xa5432000)>>>0:((r.scalar*2)^r.mask^0xb5432000)>>>0;
        assert.equal(rows[i],r.line.replace('RAW=00000000','RAW='+raw.toString(16).toUpperCase().padStart(8,'0')).trimEnd());
      }
    } else {assert.equal(rows.length,0);assert.match(text,/MISSING/);}
    if(mode==='identity') {
      assert.match(text,/MODULE.sizeLow=00000040\r\n/);assert.match(text,/MODULE.sizeHigh=00000000\r\n/);
      assert.match(text,/MODULE.version.fileMS=00060001\r\n/);assert.match(text,/MODULE.version.fileLS=00120034\r\n/);
      assert.match(text,/MODULE.version.productMS=00060002\r\n/);assert.match(text,/MODULE.version.productLS=00560078\r\n/);
    }
    assert.equal(vfs.files.size,mode==='identity'?2:1,'only bounded output plus optional synthetic module identity file');
    console.log(JSON.stringify({selfValidationOnly:true,mode,exit,rows:rows.length,bytes:text.length,sha256:sha(text)}));
  } finally {ctx.stopAudio?.();}
}
(async()=>{
  if(process.argv.includes('--static-only')){console.log('PASS CW5432 static generator/PE/inventory/manifest');return;}
  const module=new WebAssembly.Module(fs.readFileSync(path.join(__dirname,'../build/wine-assembly.wasm')));
  for(const mode of ['full','identity','missing','spaceMissing','noLocale','noCRT','existingDir','writeFail',
    'shortWrite','lateWriteFail','closeFail','restoreFail','selectFail','queryFail','longQuery'])await selfvalidate(module,mode);
  console.log('PASS CW5432 generator + synthetic ABI/filewriter selfvalidation; NO WINDOWS REFERENCE');
})().catch(err=>{console.error(err);process.exitCode=1;});

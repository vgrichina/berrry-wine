'use strict';
// Inspect the exact authored CLI fixture without loading WASM or game media.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {makeFixturePe,makeFixtureRoot,retainFixtureRun}=require('./test-perf-production-cli-quit.cjs');

function inspect(pe){
  assert.equal(pe.readUInt16LE(0),0x5a4d);
  const nt=pe.readUInt32LE(0x3c),opt=nt+24;
  assert.equal(pe.readUInt32LE(nt),0x4550);
  assert.equal(pe.readUInt16LE(nt+4),0x14c);
  assert.equal(pe.readUInt16LE(opt),0x10b);
  const base=pe.readUInt32LE(opt+28),imageSize=pe.readUInt32LE(opt+56);
  const table=opt+pe.readUInt16LE(nt+20),sections=[];
  for(let n=0;n<pe.readUInt16LE(nt+6);n++){
    const s=table+n*40;
    sections.push({rva:pe.readUInt32LE(s+12),size:pe.readUInt32LE(s+16),raw:pe.readUInt32LE(s+20)});
  }
  function offset(rva,size=4){
    assert.ok(rva>=0&&rva+size<=imageSize,'RVA outside image');
    const s=sections.find(s=>rva>=s.rva&&rva+size<=s.rva+s.size);
    assert.ok(s,'RVA not backed by a section');
    const at=s.raw+rva-s.rva;assert.ok(at+size<=pe.length);return at;
  }
  const u32=rva=>pe.readUInt32LE(offset(rva));
  function string(rva){
    const at=offset(rva,1),end=pe.indexOf(0,at);assert.ok(end>=at);
    offset(rva,end-at+1);return pe.toString('ascii',at,end);
  }
  const imports=new Map(),dlls=[];
  const start=pe.readUInt32LE(opt+104),size=pe.readUInt32LE(opt+108);
  assert.ok(size>=20&&start+size<=imageSize,'invalid import directory size');
  let descriptor=start;
  for(;;descriptor+=20){
    offset(descriptor,20);
    const iat=u32(descriptor+16);if(iat===0)break;
    assert.ok(descriptor+20<=start+size,'live import descriptor outside declared directory');
    const dll=string(u32(descriptor+12));dlls.push(dll);
    const lookup=u32(descriptor)||iat;
    for(let n=0;;n++){
      const name=u32(lookup+4*n);assert.equal(u32(iat+4*n),name);
      if(name===0)break;
      imports.set(base+iat+4*n,dll+'!'+string(name+2));
    }
  }
  assert.deepEqual(dlls,['kernel32.dll','user32.dll','gdi32.dll']);
  assert.deepEqual([...imports.values()],[
    'kernel32.dll!GetTickCount','kernel32.dll!Sleep','kernel32.dll!ExitProcess',
    'user32.dll!GetDC','user32.dll!ReleaseDC','gdi32.dll!SetPixel',
  ]);
  const entry=pe.readUInt32LE(opt+16),calls=[];
  // The straight-line fixture uses no other FF 15 byte pairs in its operands.
  let at=offset(entry,1);
  for(;at+6<=pe.length;at++)if(pe[at]===0xff&&pe[at+1]===0x15){
    const imported=imports.get(pe.readUInt32LE(at+2));
    assert.ok(imported,'authored call does not address an imported IAT slot');
    calls.push(imported);
  }
  return {calls,importSizeOffset:opt+108};
}

for(const exits of [false,true]){
  const pe=makeFixturePe(exits),info=inspect(pe);
  assert.deepEqual(info.calls,[
    'user32.dll!GetDC','kernel32.dll!Sleep','kernel32.dll!GetTickCount',
    'gdi32.dll!SetPixel','kernel32.dll!Sleep',
    exits?'kernel32.dll!ExitProcess':'kernel32.dll!Sleep',
  ]);
  const broken=Buffer.from(pe);broken.writeUInt32LE(40,info.importSizeOffset);
  assert.throws(()=>inspect(broken),/live import descriptor outside declared directory/);
}
console.log('PASS authored PE imports, actual call slots, guest-exit variant and undersized-directory negative');

if(process.platform!=='win32'){
  const prior=process.env.TMPDIR;
  let root;
  try{
    process.env.TMPDIR=path.join('/tmp','long-cli-evidence-'.repeat(8));
    root=makeFixtureRoot();
    // Same suffix used by ProcessDesktop. Linux sockaddr_un permits 107 path bytes.
    assert.ok(Buffer.byteLength(path.join(root,'wine-desktop-XXXXXX','socket'))<=107,
      'authored launcher must leave space for the desktop socket under a long inherited TMPDIR');
  }finally{
    if(prior===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=prior;
    if(root)fs.rmSync(root,{recursive:true,force:true});
  }
  console.log('PASS private desktop socket root under long inherited TMPDIR');
}

const retained=makeFixtureRoot();
try{
  const fixture=path.join(retained,'private'),evidence=path.join(retained,'evidence');
  fs.mkdirSync(path.join(fixture,'original'),{recursive:true});
  fs.writeFileSync(path.join(fixture,'original/closure.json'),'{"inputsReleased":true}');
  retainFixtureRun(evidence,'positive',{stdout:Buffer.from('last stdout\n'),stderr:Buffer.from('last stderr\n'),
    status:null,signal:'SIGTERM',error:{message:'timed out',code:'ETIMEDOUT'}},{elapsedMs:60000},fixture);
  fs.rmSync(fixture,{recursive:true});
  const out=path.join(evidence,'positive');
  assert.equal(fs.readFileSync(path.join(out,'stdout.log'),'utf8'),'last stdout\n');
  assert.equal(fs.readFileSync(path.join(out,'stderr.log'),'utf8'),'last stderr\n');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'original/closure.json'))),{inputsReleased:true});
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'spawn.json')));
  assert.equal(receipt.elapsedMs,60000);assert.equal(receipt.error.code,'ETIMEDOUT');
  assert.equal(receipt.signal,'SIGTERM');assert.equal(receipt.status,null);
  console.log('PASS failed child stdout/stderr/status and partial closure survive private-root cleanup');
}finally{fs.rmSync(retained,{recursive:true,force:true});}

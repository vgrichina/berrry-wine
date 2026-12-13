'use strict';
// Independently authored public Win32 PE; no original program or native oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { ThreadManager } = require('../lib/thread-manager');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE } = require('../lib/region-map.generated');

function fixture(mode = 'matrix') {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': [
    'GetFileType','SetLastError','GetLastError','CreateFileA','ReadFile','WriteFile',
    'SetFilePointer','GetFileSize','CloseHandle','DuplicateHandle','CreatePipe','PeekNamedPipe',
    'AllocConsole','FreeConsole','GetStdHandle','SetStdHandle','CreateConsoleScreenBuffer',
    'SetConsoleActiveScreenBuffer','SetConsoleCursorPosition','GetConsoleScreenBufferInfo',
    'WriteConsoleA','ReadConsoleOutputCharacterA','CreateEventA','SetEvent','WaitForSingleObject',
    'CreateThread','GetCurrentThreadId','ExitThread','ExitProcess','CreateProcessA'] } });
  const slots = p.data('slots', 256), out = p.data('out', 128), data = p.data('bytes', 'ABCD');
  const read = p.data('read', 64), info = p.data('info', 32), before = p.data('before', 32);
  const failures = [], tids = p.data('tids', 64), threads = p.data('threads', 60), observed = p.data('observed', 8);
  const m = ptr => ({ mem: ptr }), slot = n => slots + n * 4;
  const call = (name, args = []) => { for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.mem) : p.push(a); p.callImport(name); };
  const check = (v, label) => { p.storeEax(observed); p._b(0xc7,0x05);p._d(observed+4);p._d(v);p.cmpEax(v); const target = 'fail' + failures.length; failures.push(label); p.jnz(target); };
  const get = (ptr, v, label) => { p.loadEax(ptr); check(v, label); };
  const ok = (name, args, label = name) => { call(name, args); check(1, label); };
  const query = (h, type, label) => {
    for (const seed of [0, 0x76543210]) {
      call('SetLastError', [seed]); call('GetFileType', [h]); check(type, label + ':type');
      call('GetLastError'); check(type ? seed : 6, label + ':LastError');
    }
  };
  const close = n => ok('CloseHandle', [m(slot(n))]);
  const dup = (n, to, options = 2) => ok('DuplicateHandle', [0xffffffff, m(slot(n)), 0xffffffff, slot(to), 0, 0, options]);
  const create = (n, path, access, creation) => {
    call('CreateFileA', [p.data('path' + p.blobs.length, path), access, 3, 0, creation, 0x80, 0]); p.storeEax(slot(n));
    p.cmpEax(0xffffffff); const good = 'opened' + p.blobs.length; p.jnz(good);
    const f = 'fail' + failures.length; failures.push('independent CreateFileA'); p.jmp(f); p.label(good);
  };
  const count = v => get(out, v, 'independent transferred count');
  const write = n => { ok('WriteFile', [m(slot(n)), data, 4, out, 0]); count(4); };
  const readFour = n => { ok('ReadFile', [m(slot(n)), read, 4, out, 0]); count(4); get(read, 0x44434241, 'independent bytes'); };
  const seek = (n, distance, method, expect) => { call('SetFilePointer', [m(slot(n)), distance, 0, method]); check(expect, 'independent file position'); };
  const std = (which, n) => { call('GetStdHandle', [which]); p.storeEax(slot(n)); };
  const pipe = (r, w) => ok('CreatePipe', [slot(r), slot(w), 0, 0]);
  const finish = () => call('ExitProcess', [0]);
  p.label('entry'); call('GetCurrentThreadId'); check(1, 'main actual TID'); p.storeEax(tids);
  if(mode==='child') {
    std(-10,0);std(-11,1);std(-12,2);
    for(const n of [0,1,2])query(m(slot(n)),3,'inherited child pipe');
    dup(0,3);dup(1,4);query(m(slot(3)),3,'child input duplicate');query(m(slot(4)),3,'child output duplicate');
    close(0);close(1);query(m(slot(0)),0,'child closed input');query(m(slot(1)),0,'child closed output');
    ok('ReadFile',[m(slot(3)),out+16,4,out,0]);count(4);
    query(m(out+16),0,'foreign parent file handle');
    readFour(3);write(4);close(3);close(4);finish();
  }
  if(mode==='parent') {
    const saBytes=Buffer.alloc(12);saBytes.writeUInt32LE(12);saBytes.writeUInt32LE(1,8);
    const sa=p.data('sa',saBytes), si=p.data('startup',68),pi=p.data('process',16);
    ok('CreatePipe',[slot(0),slot(1),sa,0]);ok('CreatePipe',[slot(2),slot(3),sa,0]);
    create(4,'C:\\parent.dat',0xc0000000,2);query(m(slot(4)),1,'parent disk');
    p.movEax(68);p.storeEax(si);p.movEax(0x100);p.storeEax(si+44);
    p.loadEax(slot(0));p.storeEax(si+56);p.loadEax(slot(3));p.storeEax(si+60);p.storeEax(si+64);
    ok('CreateProcessA',[0,p.data('cmd','C:\\CHILD.EXE'),0,0,1,0,0,0,si,pi]);
    close(0);close(3);query(m(slot(1)),3,'parent child-input writer');query(m(slot(2)),3,'parent child-output reader');
    ok('WriteFile',[m(slot(1)),slot(4),4,out,0]);count(4);
    write(1);readFour(2);call('WaitForSingleObject',[m(pi),10000]);check(0,'real child completed');
    query(m(slot(2)),3,'parent pipe after child exit');query(m(slot(4)),1,'parent file remains live');
    close(1);close(2);close(4);finish();
  }
  if (mode === 'invalid') { query(0x12345678, 0, 'unknown'); finish(); }
  if (mode === 'closed') { create(0, 'C:\\closed.dat', 0xc0000000, 2); close(0); query(m(slot(0)), 0, 'closed disk'); finish(); }
  // Rejection controls deliberately precede production changes in the baseline.
  for (const h of [0, 0xffffffff, 0xfffffffe, 0x12345678]) query(h, 0, 'invalid ' + h);
  ok('AllocConsole', []);
  for (const [which, n] of [[-10,0],[-11,1],[-12,2]]) { std(which, n); query(m(slot(n)), 2, 'console stream'); }
  // Public console cursor and text controls, including an inactive buffer.
  ok('SetConsoleCursorPosition', [m(slot(1)), 0x00020003]);
  ok('GetConsoleScreenBufferInfo', [m(slot(1)), before]);
  call('CreateConsoleScreenBuffer', [0xc0000000, 3, 0, 1, 0]); p.storeEax(slot(3));
  ok('SetConsoleCursorPosition', [m(slot(3)), 0x00040005]);
  query(m(slot(3)), 2, 'inactive screen buffer');
  ok('GetConsoleScreenBufferInfo', [m(slot(1)), info]);
  get(info + 4, 0x00020003, 'stdout cursor unchanged');
  ok('GetConsoleScreenBufferInfo', [m(slot(3)), info]);
  get(info + 4, 0x00040005, 'inactive cursor unchanged');
  ok('SetConsoleActiveScreenBuffer', [m(slot(3))]); query(m(slot(1)), 2, 'inactive original stdout');
  ok('WriteConsoleA', [m(slot(3)), data, 4, out, 0]); count(4);
  query(m(slot(3)), 2, 'active screen buffer');
  ok('ReadConsoleOutputCharacterA', [m(slot(3)), read, 4, 0x00040005, out]); count(4); get(read, 0x44434241, 'console contents unchanged');
  ok('GetConsoleScreenBufferInfo', [m(slot(3)), info]); get(info + 4, 0x00040009, 'query does not move console cursor');
  dup(0,4); dup(1,5); query(m(slot(4)),2,'input alias'); query(m(slot(5)),2,'output alias');
  close(4); query(m(slot(4)),0,'closed input alias'); dup(0,6); query(m(slot(4)),0,'stale input generation'); query(m(slot(6)),2,'new input generation');
  dup(5,30);close(5); query(m(slot(5)),0,'closed output alias');
  query(m(slot(30)),2,'console duplicate survives original alias closure');close(30);
  query(m(slot(1)),2,'original console survives alias close');
  close(6); ok('SetConsoleActiveScreenBuffer',[m(slot(1))]); close(3); query(m(slot(3)),0,'closed screen buffer');
  // Independent public creation/open and byte/position controls for all access modes.
  create(7, 'C:\\type.dat', 0xc0000000, 2); write(7); seek(7,1,0,1);
  query(m(slot(7)),1,'read/write disk'); seek(7,0,1,1);
  call('GetFileSize',[m(slot(7)),0]); check(4,'file size unchanged');
  create(8,'C:\\type.dat',0x80000000,3); query(m(slot(8)),1,'read-only disk'); readFour(8);
  create(9,'C:\\type.dat',0x40000000,3); query(m(slot(9)),1,'write-only disk'); write(9);
  create(10,'C:\\type.dat',0,3); query(m(slot(10)),1,'zero data-access disk');
  dup(7,11); close(7); query(m(slot(7)),0,'closed disk original'); query(m(slot(11)),1,'surviving disk alias'); seek(11,0,1,1);
  seek(11,0,0,0); readFour(11);
  for(const [which,n]of[[-10,0],[-11,1],[-12,2]]) {
    ok('SetStdHandle',[which,m(slot(11))]);std(which,28);query(m(slot(28)),1,'redirected disk standard handle');
    dup(28,29);query(m(slot(29)),1,'redirected disk standard duplicate');close(29);
    ok('SetStdHandle',[which,m(slot(n))]);
  }
  ok('SetStdHandle',[-11,m(slot(11))]); std(-11,12); query(m(slot(12)),1,'redirected stdout disk');
  dup(12,13); close(11); query(m(slot(12)),0,'closed stdout disk binding');
  std(-11,14); p.loadEax(slot(12)); p._b(0x3b,0x05); p._d(slot(14));
  const same = 'fail'+failures.length; failures.push('query preserves closed standard binding'); p.jnz(same);
  query(m(slot(13)),1,'redirected disk duplicate survives');
  ok('SetStdHandle',[-11,m(slot(1))]); for(const n of [8,9,10,13])close(n);
  // Queued bytes and endpoint validity are independent of peer lifetime.
  pipe(15,16); write(16); dup(15,17); dup(16,18);
  for(const n of [15,16,17,18])query(m(slot(n)),3,'pipe end or duplicate');
  ok('PeekNamedPipe',[m(slot(15)),0,0,0,out,0]); count(4);
  ok('SetStdHandle',[-10,m(slot(15))]); ok('SetStdHandle',[-11,m(slot(16))]);
  std(-10,19);std(-11,20);query(m(slot(19)),3,'redirected stdin pipe');query(m(slot(20)),3,'redirected stdout pipe');
  ok('SetStdHandle',[-12,m(slot(18))]);std(-12,28);query(m(slot(28)),3,'redirected stderr pipe');
  dup(28,29);query(m(slot(29)),3,'redirected stderr duplicate');close(29);ok('SetStdHandle',[-12,m(slot(2))]);
  close(15);close(16);query(m(slot(15)),0,'closed pipe read');query(m(slot(16)),0,'closed pipe write');
  query(m(slot(17)),3,'pipe reader alias survives');query(m(slot(18)),3,'pipe writer alias survives');
  close(18);query(m(slot(17)),3,'reader with closed peer');readFour(17);close(17);
  pipe(21,22);close(21);query(m(slot(22)),3,'writer with closed peer');close(22);
  ok('SetStdHandle',[-10,m(slot(0))]);ok('SetStdHandle',[-11,m(slot(1))]);
  // Valid non-file object remains signalled and usable after rejection.
  call('CreateEventA',[0,1,0,0]);p.storeEax(slot(23)); query(m(slot(23)),0,'valid event is not a file');
  ok('SetEvent',[m(slot(23))]);call('WaitForSingleObject',[m(slot(23)),0]);check(0,'event unchanged');close(23);
  query(m(slot(23)),0,'closed event');
  create(24,'C:\\thread.dat',0xc0000000,2);write(24);seek(24,2,0,2);pipe(25,26);
  for(let i=0;i<15;i++) {
    p.push(out);p.push(0);p.push(0);p.pushLabel('thread'+i);p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(threads+i*4);
    get(out,i+2,'issued actual TID');
    query(m(threads+i*4),0,'valid thread is not a file');
  }
  for(let i=0;i<15;i++){call('WaitForSingleObject',[m(threads+i*4),10000]);check(0,'joined real thread');}
  seek(24,0,1,2);close(24);close(25);close(26);
  for(const [which,n] of [[-10,0],[-11,1],[-12,2]]) { std(which,27);p.loadEax(slot(n));p._b(0x3b,0x05);p._d(slot(27));const f='fail'+failures.length;failures.push('standard table unchanged');p.jnz(f); }
  ok('FreeConsole',[]);query(m(slot(0)),0,'detached input');query(m(slot(1)),0,'detached output');finish();
  for(let i=0;i<15;i++) {
    p.label('thread'+i);call('GetCurrentThreadId');check(i+2,'actual secondary TID');p.storeEax(tids+(i+1)*4);
    query(m(slot(24)),1,'cross-thread file');query(m(slot(25)),3,'cross-thread pipe');query(m(slot(0)),2,'cross-thread console');
    query(0,0,'cross-thread invalid');call('ExitThread',[0]);
  }
  for(let i=0;i<failures.length;i++){p.label('fail'+i);call('ExitProcess',[i+1]);}
  return {image:p.build('entry'),failures,tids,observed};
}

async function run(module, mode, pid) {
  const f=fixture(mode);let code=null,tm,apiName='',queryBefore=null,consoleReady=false,observations=0;
  // Secondary read-only audit. Public PE expectations and byte/position controls
  // above remain the primary proof; these bytes also expose display activation.
  const snapshot=ctx=>({
    console:Buffer.from(new Uint8Array(ctx.getMemory(),BASE.CONSOLE_INPUT,SIZE.CONSOLE_INPUT)),
    files:[...ctx.vfs.handles].map(([handle,r])=>[handle,r.path,r.pos,r.access,!!r.closed]),
  });
  const h=await bootRenderHarness({prebuiltModule:module,fonts:'none',beforeInstantiate(ctx,host){
    Object.assign(host,{
      create_thread:(...a)=>tm.createThread(...a),exit_thread:c=>tm.exitThread(c),
      create_event:(manual,initial)=>tm.createEvent(manual,initial),set_event:v=>tm.setEvent(v),reset_event:v=>tm.resetEvent(v),
      wait_single:(v,ms)=>tm.waitSingle(v,ms),
      log:(p,n)=>{
        apiName=Buffer.from(new Uint8Array(ctx.getMemory(),p,n)).toString('ascii');
        if(apiName==='FreeConsole')consoleReady=false;
        if(apiName==='GetFileType'&&consoleReady)queryBefore=snapshot(ctx);
      },
      log_api_exit:()=>{
        if(apiName==='AllocConsole')consoleReady=true;
        if(apiName==='GetFileType'&&queryBefore){assert.deepEqual(snapshot(ctx),queryBefore,'query leaves console state/active display/standard bindings and file handles/cursors immutable');observations++;queryBefore=null;}
      },
    });
    ctx.closeSyncHandle=v=>tm.closeSyncHandle(v);
  }});
  const {exports:e,memory,hostCtx:ctx,host}=h;
  Object.assign(ctx,{onExit:c=>{code=c>>>0;},processId:pid,instance:h.instance,wasmMemory:memory});
  new Uint8Array(memory.buffer,e.get_staging(),f.image.length).set(f.image);
  assert(checkLoadPeEntry(e.load_pe(f.image.length)),'checked public PE entry');e.set_api_log(1);e.set_process_id(pid);
  tm=new ThreadManager(module,memory,h.instance,()=>({host,gdi:h.gdi}));tm._log=()=>{};
  ctx.closeSyncHandle=v=>tm.closeSyncHandle(v);
  try {
    for(let n=0;n<2048&&code===null;n++){
      if(e.get_yield_reason()===1)tm.checkMainYield();
      else if(e.get_yield_reason()===10)e.clear_yield();
      if(!e.get_yield_reason())e.run(4096);
      await tm.spawnPending();tm.runSlice(4096);
    }
    const result={mode,pid,code,label:code?f.failures[code-1]:null,checks:f.failures.length,
      tids:Array.from({length:mode==='matrix'?16:1},(_,i)=>e.guest_read32(f.tids+i*4)>>>0),
      actual:e.guest_read32(f.observed)>>>0,expected:e.guest_read32(f.observed+4)>>>0,
      observations,
      imageSha256:crypto.createHash('sha256').update(f.image).digest('hex')};
    console.log(JSON.stringify(result));assert.equal(code,0,result.label||'bounded guest completion');
    if(mode==='matrix')assert.deepEqual(result.tids,Array.from({length:16},(_,i)=>i+1));
    return result;
  } finally {ctx.stopAudio?.();ctx.vfs.closeAllDiskHandles();}
}
module.exports={fixture,run};
if(require.main===module)(async()=>{
  const modulePath=path.resolve(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm');
  if(process.argv.includes('--child-host')) {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'getfiletype-public-'));
    try {
      for(const mode of ['parent','child'])fs.writeFileSync(path.join(dir,mode+'.exe'),fixture(mode).image);
      const r=spawnSync(process.execPath,[path.join(__dirname,'run.js'),'--no-build','--wasm='+modulePath,
        '--exe='+path.join(dir,'parent.exe'),'--vfs-mount='+path.join(dir,'child.exe')+'=C:\\CHILD.EXE',
        '--max-seconds=30','--max-batches=20000','--quiet-api','--no-audio','--spawn-processes'],
        {encoding:'utf8',timeout:45000,maxBuffer:4*1024*1024});
      process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');
      assert.equal(r.error,undefined);assert.equal(r.signal,null);assert.equal(r.status,0);
      assert.equal((r.stdout.match(/\[Exit\] code=0/g)||[]).length,2,'both public guest processes complete successfully');
      assert(!/\[Exit\] code=[1-9]/.test(r.stdout),'no failing parent or child');
      console.log('PASS real host child inheritance, pipe aliases and foreign file-handle rejection');
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
    return;
  }
  const bytes=fs.readFileSync(modulePath),module=new WebAssembly.Module(bytes);
  const mode=process.argv.find(s=>s.startsWith('--case='))?.slice(7);
  for(const [i,m]of(mode?[mode]:['invalid','closed','matrix']).entries())await run(module,m,0x5268+i);
  console.log('PASS public GetFileType handle lifetime/classification and immutable state controls');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});

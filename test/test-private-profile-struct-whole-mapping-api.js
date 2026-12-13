'use strict';
// Win98 emulator compatibility, authored guest VFS only. Literal current-policy
// expectations, not a claim about undocumented Windows behaviour.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE } = require('../lib/region-map.generated');
const { exportStore } = require('../lib/storage');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const enc = (s, w) => Buffer.from(s, w ? 'utf16le' : 'latin1');
const stats = { cases: 0, checks: 0, failures: 0, failed: {}, tids: [], labels: {} };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 12) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['GetPrivateProfileStructA', ...(process.argv.includes('--ansi') ? [] : ['GetPrivateProfileStructW']),
  'GetPrivateProfileStringA', 'GetPrivateProfileStringW',
   'SetLastError', 'GetLastError', 'GetCurrentThreadId',
  'GetCurrentProcessId', 'GetModuleHandleA', 'GetProcAddress', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'CreateFileA', 'CreateFileW', 'WriteFile', 'CloseHandle', 'DeleteFileA', 'DeleteFileW'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');


// Literal binary records and INI bytes: no implementation encoder or parser oracle.
const binary=Buffer.from([0x00,0x7f,0x80,0xff,0x12,0x34,0x56,0x78]);
const source=Buffer.from('; authored only\r\n[Save]\r\nRecord=007F80FF1234567812\r\nBadSum=007F80FF1234567813\r\nLower=007f80ff1234567812\r\nQuoted="007F80FF1234567812"\r\nShort=007F80FF12345678\r\nLong=007F80FF123456781200\r\nEmpty=\r\nByte=FFFF\r\nTwo=007F7F\r\nThree=0080FF7F\r\nFour=007F80FFFE\r\nZero=00\r\nZeroBad=01\r\nMalformed=G180FEFF7E\r\nBadMiddle=0180GEFF7E\r\nBadCheck=0180FEFFGE\r\nDup=00\r\nDup=007F80FF1234567812\r\n[Empty]\r\n[C:\\pp4636.ini]\r\nC:\\pp4636.ini=007F80FF1234567812\r\n[pp4636.ini]\r\nini=007F80FF1234567812\r\n');
const target='C:\\pp4636.ini';
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), contexts = [], allocations = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; ctx.host=imports.host; contexts.push(ctx); return t;
  }
  const e = instance(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored canonical PE'); e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const pc = alloc(256), stack = alloc(512), direct = alloc(4096);
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g=(p+i)>>>0;return g>>>24===0x80?systemOperation(10,g,1,0,0,memory.buffer).value:new Uint8Array(memory.buffer)[t.guest_to_wasm(g)>>>0];
  }));
  function api(t, name, args = [], allowPending = false) {
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 256); t.set_eip(pc);
    for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128);
    const finish = () => {
    eq('finite x86 return', t.get_eip(), 0); eq('synchronous public call', t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stack + 260); eq('whole call stack', read(t, stack, 512), frame);
    eq('whole call code', read(t, pc, 256), code);
    for (const [r, value] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, value);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() | 0;
    };
    if (allowPending && t.get_yield_reason() === 12) {
      eq('pending frame not popped', t.get_esp() >>> 0, stack + 252 - args.length * 4);
      eq('pending publishes no EAX', t.get_eax() >>> 0, 0x81234567);
      eq('pending complete stack guards', read(t, stack, 512), frame);
      return { finish() { t.clear_yield(); for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); return finish(); } };
    }
    return finish();
  }
  function file(name, data, wide = false) {
    put(e, direct, enc(name + '\0', wide)); put(e, direct + 512, data);
    const h = api(e, 'CreateFile' + (wide ? 'W' : 'A'), [direct, 0x40000000, 3, 0, 2, 0x80, 0]); assert.notEqual(h, -1);
    eq('ordinary public WriteFile', api(e, 'WriteFile', [h, direct + 512, data.length, direct + 400, 0]), 1);
    eq('written fixture bytes', e.guest_read32(direct + 400), data.length);
    eq('close authored file handle', api(e, 'CloseHandle', [h]), 1);
  }
    const original=source;
  file(target,source);
  const decoy='C:\\decoy4636.ini',decoyData=Buffer.from('[Save]\r\nRecord=FFFFFFFFFFFFFFFFF8\r\n');
  const decoyPaths=new Set([decoy]);
  const affineDecoy=(w,split)=>split<=(w?6:3)?decoy:target.slice(0,Math.ceil(split/(w?2:1)))+'decoy4636.ini';
  for(const w of [false,true])for(const split of [1,2,3,7,16])if(split<enc(target+'\0',w).length)decoyPaths.add(affineDecoy(w,split));
  for(const name of decoyPaths)file(name,decoyData);
  file('C:\\Windows\\win.ini',Buffer.from('[Save]\r\nRecord=007F80FF1234567812\r\n'));
  const longFile='C:\\'+'f'.repeat(253)+'.ini';
  file(longFile,Buffer.from('[Save]\r\nRecord=007F80FF1234567812\r\n['+'S'.repeat(260)+']\r\n'+'K'.repeat(260)+'=007F80FF1234567812\r\n'));
  const unicodeFile='C:\\wide\u0100-4636.ini';
  file(unicodeFile,Buffer.from('\ufeff[S\u0100]\r\nK\u0200=007F80FF1234567812\r\n','utf16le'),true);
  const heap=api(e,'HeapCreate',[0x04000000,4096,0]); assert(heap);
  const shared=[];
  function sharedAlloc(n){const p=api(e,'HeapAlloc',[heap,8,n])>>>0;assert.equal(p>>>24,0x80);shared.push(p);return p;}
  const s=sharedAlloc(128),next=sharedAlloc(128);assert.equal(next,s+128);
  const rounded=Array.from({length:32},()=>sharedAlloc(1));rounded.forEach((p,i)=>assert.equal(p,rounded[0]+i*8));
  eq('requested extent distinct from rounded',api(e,'HeapSize',[heap,0,rounded[0]]),1);
  const base=0x30000000,spacer=base+0x800000,ranges=[base,spacer,base+65536];
  for(const p of ranges)assert.equal(api(e,'VirtualAlloc',[p,65536,0x3000,4])>>>0,p);
  assert.notEqual(e.guest_to_wasm(base+65536),e.guest_to_wasm(base)+65536);
  // Authored mapping fixture aliases one allocated page; restore its PTE before
  // public VirtualFree. No game code or production translator is changed.
  const alias=base+0x200000;assert.equal(api(e,'VirtualAlloc',[alias,65536,0x3000,4])>>>0,alias);ranges.push(alias);
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4),prior=Atomics.load(pages,alias>>>12);
  Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
  const views=[base,alias];assert.equal(e.guest_to_wasm(views[0]),e.guest_to_wasm(views[1]));
  const guarded=[[base,4096],[direct,4096],[s,256],[rounded[0],256],[base+61440,8192],[spacer,4096]];
  const defaults=[direct+128,direct+768,direct+1536,direct+2304];
  const storeBefore=exportStore();

  const widths=process.argv.includes('--ansi')?[false]:[false,true];
  function query(t,w,label,section='Save',key='Record',filename=target,size=8,expected=binary,ok=1,layout={}){
    stats.current={pid,tid:api(t,'GetCurrentThreadId'),w,label,size,layout};stats.cases++;stats.labels[label]=(stats.labels[label]||0)+1;
    for(const[p,n]of guarded)put(t,p,Buffer.alloc(n,0x93));
    const ptrs=defaults.slice();
    if(layout.input!==undefined)ptrs[layout.input]=layout.address;
    if(layout.output!==undefined)ptrs[3]=layout.output;
    if(layout.alias){section=key=filename=target;ptrs[0]=ptrs[1]=ptrs[2];}
    if(layout.interior){section='pp4636.ini';key='ini';ptrs[0]=ptrs[2]+(w?6:3);ptrs[1]=ptrs[2]+(w?20:10);}
    if(layout.physical!==undefined){ptrs[layout.physical]=views[0]+128;ptrs[3]=views[1]+128;}
    if(layout.overlap!==undefined)ptrs[3]=ptrs[layout.overlap];
    for(const[i,v]of [[0,section],[1,key],[2,filename]]){
      if(v===null)ptrs[i]=0;else put(t,ptrs[i],enc(v+(layout.endOwned?'\0':'\0IGNORED'),w));
    }
    if(layout.decoy){
      const split=base+65536-ptrs[2];
      if(split<enc(target+'\0',w).length){
        const name=affineDecoy(w,split);assert(decoyPaths.has(name));
        put(t,spacer,enc(name+'\0',w).subarray(split));
        eq('affine trap points at actual owned decoy',Buffer.from(new Uint8Array(memory.buffer,t.guest_to_wasm(ptrs[2]),enc(name+'\0',w).length)),enc(name+'\0',w));
      }
    }
    if(layout.invalidInput!==undefined)ptrs[layout.invalidInput]=0xffffffff;
    if(layout.badSharedInput!==undefined)ptrs[layout.badSharedInput]=rounded.at(-1)+8;
    if(layout.invalidOutput)ptrs[3]=0xffffffff;
    if(layout.nullOutput)ptrs[3]=0;
    const before=guarded.map(([p,n])=>read(t,p,n)),expectedGuards=before.map(b=>Buffer.from(b));
    if(!layout.invalidOutput&&!layout.nullOutput)for(let k=0;k<expected.length;k++){
      let dest=ptrs[3]+k;
      if(layout.physical!==undefined)dest=views[0]+128+k;
      const idx=guarded.findIndex(([p,n])=>dest>=p&&dest<p+n);
      assert(idx>=0,'all output bytes independently guarded');expectedGuards[idx][dest-guarded[idx][0]]=expected[k];
    }
    api(t,'SetLastError',[0x76543210]);const sink=Buffer.from(new Uint8Array(memory.buffer,0xe0,80));
    eq('literal BOOL',api(t,'GetPrivateProfileStruct'+(w?'W':'A'),[ptrs[0],ptrs[1],ptrs[3],size,ptrs[2]]),ok);
    if(layout.invalidOutput){const wanted=Buffer.from(sink);if(expected.length)wanted[16]=expected.at(-1);eq('invalid output existing repeated sink-byte policy',Buffer.from(new Uint8Array(memory.buffer,0xe0,80)),wanted);}
    if(!layout.invalidOutput&&!layout.nullOutput)eq('literal binary bytes',read(t,ptrs[3],expected.length),expected);
    guarded.forEach(([p,n],i)=>eq('complete input/output/neighbour guards',read(t,p,n),expectedGuards[i]));
    eq('LastError preserved',api(t,'GetLastError')>>>0,0x76543210);
    eq('owned file immutable',Buffer.from(vfs.files.get(target.toLowerCase()).data),original);
    for(const name of decoyPaths)eq('owned affine decoy immutable',Buffer.from(vfs.files.get(name.toLowerCase()).data),decoyData);
    eq('no persistent override',exportStore(),storeBefore);
  }
  function audit(t,full){
    eq('process identity',api(t,'GetCurrentProcessId'),pid);
    for(const w of widths){
      query(t,w,'ordinary');
      if(full){
        for(const key of ['Lower','Quoted','Dup'])query(t,w,'hex-case-quotes-duplicate','sAvE',key);
        query(t,w,'checksum-failure-publishes-all-bytes','Save','BadSum',target,8,binary,0);
        query(t,w,'malformed-current-nibble-arithmetic','Save','Malformed',target,4,Buffer.from([1,128,254,255]),1);
        query(t,w,'malformed-middle-partial-publication','Save','BadMiddle',target,4,Buffer.from([1,128,14,255]),0);
        query(t,w,'malformed-checksum-all-bytes','Save','BadCheck',target,4,Buffer.from([1,128,254,255]),0);
        for(const key of ['Short','Long','Empty','Missing'])query(t,w,'length-or-missing-key','Save',key,target,8,Buffer.alloc(0),0);
        for(const sec of ['Empty','Missing','',null])query(t,w,'empty-missing-null-section',sec,'Record',target,8,Buffer.alloc(0),0);
        for(const key of ['',null])query(t,w,'empty-null-key','Save',key,target,8,Buffer.alloc(0),0);
        query(t,w,'missing-file','Save','Record','C:\\absent4636.ini',8,Buffer.alloc(0),0);
        for(const name of decoyPaths)query(t,w,'ordinary-owned-affine-decoy','Save','Record',name,8,Buffer.from([255,255,255,255,255,255,255,255]),1);
        for(const name of ['pp4636.ini','.\\pp4636.ini','C:\\PP4636.INI'])query(t,w,'path-lookup','Save','Record',name);
        for(const name of ['',null])query(t,w,'empty-null-file-default','Save','Record',name,8,Buffer.alloc(0),0);
        for(const[key,size,bytes]of [['Byte',1,[255]],['Two',2,[0,127]],['Three',3,[0,128,255]],['Four',4,[0,127,128,255]]])query(t,w,'literal-small-record-'+size,'Save',key,target,size,Buffer.from(bytes),1);
        query(t,w,'NULL-output-zero-size','Save','Zero',target,0,Buffer.alloc(0),0,{nullOutput:true});
        query(t,w,'invalid-output-zero-size','Save','Zero',target,0,Buffer.alloc(0),1,{invalidOutput:true});
        query(t,w,'zero-checksum','Save','Zero',target,0,Buffer.alloc(0),1);
        query(t,w,'zero-bad-checksum','Save','ZeroBad',target,0,Buffer.alloc(0),0);
        // Two hex WCHARs per output byte reach signed allocation arithmetic
        // near 2^29 bytes. These are size bounds, independent of region layout.
        const wideSizeBoundary = 2 ** 29;
        for(const size of [1,7,9,wideSizeBoundary-2,wideSizeBoundary-1,wideSizeBoundary,0x3ffffffc,0x3ffffffd,0x3ffffffe,0x7ffffffe,0xffffffff])query(t,w,'invalid-or-mismatched-size','Save','Record',target,size,Buffer.alloc(0),0);
        for(const badSharedInput of [1,2])query(t,w,'NULL-section-before-invalid-input',null,'Record',target,8,Buffer.alloc(0),0,{badSharedInput});
        for(const badSharedInput of [0,2])query(t,w,'NULL-key-before-invalid-input','Save',null,target,8,Buffer.alloc(0),0,{badSharedInput});
        for(const badSharedInput of [0,1,2]){
          query(t,w,'NULL-output-before-invalid-input','Save','Record',target,8,Buffer.alloc(0),0,{badSharedInput,nullOutput:true});
          query(t,w,'huge-size-before-invalid-input','Save','Record',target,0xffffffff,Buffer.alloc(0),0,{badSharedInput});
        }
        query(t,w,'NULL-output','Save','Record',target,8,Buffer.alloc(0),0,{nullOutput:true});
        query(t,w,'invalid-output-existing-sink-policy','Save','Record',target,8,binary,1,{invalidOutput:true});
        for(let input=0;input<3;input++)query(t,w,'invalid-input','Save','Record',target,8,Buffer.alloc(0),0,{invalidInput:input});
        query(t,w,'all-three-input-alias',target,target,target,8,binary,1,{alias:true});
        query(t,w,'interior-inputs','pp4636.ini','ini',target,8,binary,1,{interior:true});
        for(let field=0;field<3;field++){
          query(t,w,'physical-input-output-alias','Save','Record',target,8,binary,1,{physical:field});
          query(t,w,'input-output-overlap','Save','Record',target,8,binary,1,{overlap:field});
        }
        query(t,w,'260-unit-file-limit','Save','Record',longFile+'ignored');
        query(t,w,'260-unit-section-key-limit','S'.repeat(260)+'ignored','K'.repeat(260)+'ignored',longFile);
        if(w)query(t,w,'wide-non-ASCII-file-section-key','S\u0100','K\u0200',unicodeFile);
      }
      if(process.argv.includes('--ordinary'))continue;
      for(let input=0;input<3;input++)for(const split of [1,2,3,7,16]){
        query(t,w,'nonaffine-input-'+input,'Save','Record',target,8,binary,1,{input,address:base+65536-split,decoy:input===2});
      }
      for(const split of [1,2,3,7])query(t,w,'nonaffine-binary-output','Save','Record',target,8,binary,1,{output:base+65536-split});
      if(w)for(let input=0;input<3;input++)query(t,w,'nonaffine-WCHAR-high-bytes','S\u0100','K\u0200',unicodeFile,8,binary,1,{input,address:base+65535});
      if(process.argv.includes('--nonshared'))continue;
      for(let input=0;input<3;input++)for(const address of [s+127,rounded[0]+7])query(t,w,'shared-adjacent-rounded-input-'+input,'Save','Record',target,8,binary,1,{input,address});
      if(w)for(let input=0;input<3;input++)query(t,w,'shared-WCHAR-high-bytes','S\u0100','K\u0200',unicodeFile,8,binary,1,{input,address:s+127});
      for(const output of [s+127,rounded[0]+7])query(t,w,'shared-binary-output','Save','Record',target,8,binary,1,{output});
      for(let input=0;input<3;input++){
        const value=['Save','Record',target][input];
        query(t,w,'first-NUL-at-final-owned-byte','Save','Record',target,8,binary,1,{input,address:rounded.at(-1)+8-enc(value+'\0',w).length,endOwned:true});
      }
    }
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}

  function authority(t,rejoin=false){
    if(rejoin)init(t,16);
    for(const w of widths){
      stats.current={pid,label:rejoin?'authority-rejoin':'authority-other-instance',w};stats.cases++;
      put(e,s,Buffer.alloc(256,0x75));put(e,rounded[0],Buffer.alloc(256,0x67));
      put(e,s+127,enc('Save\0',w));put(e,direct+512,enc('Record\0',w));put(e,direct+1024,enc(target+'\0',w));
      const before=read(e,s,256),expected=read(e,rounded[0],256);binary.copy(expected,7);
      eq('other instance sees authoritative inputs',read(t,s,256),before);
      eq('other instance BOOL',api(t,'GetPrivateProfileStruct'+(w?'W':'A'),[s+127,direct+512,rounded[0]+7,8,direct+1024]),1);
      eq('other instance unchanged input',read(t,s,256),before);
      eq('other instance output',read(e,rounded[0],256),expected);
    }
  }
  async function provider(failure=false){
    const layouts=failure||process.argv.includes('--ordinary')?[{}]:[{},...Array.from({length:3},(_,input)=>({input,address:base+65535})),{output:base+65535},...(!process.argv.includes('--nonshared')?[...Array.from({length:3},(_,input)=>({input,address:s+127})),{output:rounded[0]+7}]:[])];
    for(const w of (failure?[process.argv.includes('--wide')]:widths))for(const layout of layouts){
      stats.current={pid,label:failure?'provider-failure':'provider-pending',w,layout};stats.cases++;
      let reads=0;const error=new Error('authored struct provider failure');
      vfs.setProviderFile(target,{provider:{size:source.length,tryRead:()=>null,fill:()=>{},readRange:async(off,n)=>{reads++;if(failure)throw error;return source.subarray(off,off+n);}}});
      for(const[p,n]of guarded)put(e,p,Buffer.alloc(n,0x93));
      const ptrs=defaults.slice();if(layout.input!==undefined)ptrs[layout.input]=layout.address;if(layout.output!==undefined)ptrs[3]=layout.output;
      for(const[i,v]of [[0,'Save'],[1,'Record'],[2,target]])put(e,ptrs[i],enc(v+'\0',w));
      const before=guarded.map(([p,n])=>read(e,p,n));api(e,'SetLastError',[0x76543210]);
      const parked=api(e,'GetPrivateProfileStruct'+(w?'W':'A'),[ptrs[0],ptrs[1],ptrs[3],8,ptrs[2]],true);
      assert(parked&&typeof parked.finish==='function','actual public path parks');
      guarded.forEach(([p,n],i)=>eq('park full guards',read(e,p,n),before[i]));
      const pending=vfs.getPendingRead(1);eq('selected owned provider',pending.path,target.toLowerCase());
      await vfs.fillPendingRead(pending);eq('actual provider read',reads,1);
      eq('materialize publishes no EAX',e.get_eax()>>>0,0x81234567);
      eq('materialize frame stays parked',e.get_esp()>>>0,stack+232);
      guarded.forEach(([p,n],i)=>eq('materialize full guards',read(e,p,n),before[i]));
      if(failure){
        assert.throws(()=>parked.finish(),value=>value===error);
        guarded.forEach(([p,n],i)=>eq('failed provider publishes no output',read(e,p,n),before[i]));
        eq('failed provider EAX unpublished',e.get_eax()>>>0,0x81234567);
        eq('failed provider stdcall not popped',e.get_esp()>>>0,stack+232);
        eq('failed provider LastError preserved',e.test_get_last_error()>>>0,0x76543210);
        stats.noGuestCallsAfterTerminal=true;return;
      }
      eq('resumed BOOL',parked.finish(),1);eq('resumed exact bytes',read(e,ptrs[3],8),binary);
      const expected=before.map(b=>Buffer.from(b));
      for(let k=0;k<8;k++)for(let i=0;i<guarded.length;i++){
        const[p,n]=guarded[i];if(ptrs[3]+k>=p&&ptrs[3]+k<p+n)expected[i][ptrs[3]+k-p]=binary[k];
      }
      guarded.forEach(([p,n],i)=>eq('resumed complete guards',read(e,p,n),expected[i]));
      eq('resumed LastError',api(e,'GetLastError')>>>0,0x76543210);
    }
  }
  function terminal(kind){
    const w=process.argv.includes('--wide'),field=Number(process.argv.find(a=>a.startsWith('--field='))?.split('=')[1]||0);
    const prefix=Number(process.argv.find(a=>a.startsWith('--prefix='))?.split('=')[1]||1);
    stats.current={pid,w,kind,field,prefix};stats.cases++;
    for(const[p,n]of guarded)put(e,p,Buffer.alloc(n,0x93));
    const ptrs=defaults.slice();for(const[i,v]of [[0,'Save'],[1,'Record'],[2,target]])put(e,ptrs[i],enc(v+'\0',w));
    if(kind==='read'){ptrs[field]=rounded.at(-1)+7;put(e,ptrs[field],Buffer.from([process.argv.includes('--low-nul')?0:65]));}else ptrs[3]=rounded.at(-1)+8-prefix;
    const before=guarded.map(([p,n])=>read(e,p,n));api(e,'SetLastError',[0x76543210]);
    const size=process.argv.includes('--zero-size')?0:8;
    assert.throws(()=>api(e,'GetPrivateProfileStruct'+(w?'W':'A'),[ptrs[0],ptrs[1],ptrs[3],size,ptrs[2]]),error=>process.argv.includes('--expect-linear')?error.message.includes('ESHAREDHEAP_LINEAR_ACCESS'):error.code==='ESHAREDHEAP_ACCESS');
    const expected=before.map(b=>Buffer.from(b));if(kind==='write')binary.subarray(0,prefix).copy(expected[3],256-prefix);
    guarded.forEach(([p,n],i)=>eq('terminal literal prefix and full guards',read(e,p,n),expected[i]));
    eq('terminal EAX unpublished',e.get_eax()>>>0,0x81234567);
    eq('terminal stdcall not popped',e.get_esp()>>>0,stack+232);eq('terminal LastError preserved',e.test_get_last_error()>>>0,0x76543210);stats.noGuestCallsAfterTerminal=true;
  }
  function wideContract(){
    put(e,direct,enc('Save\0',true));put(e,direct+128,enc('Record\0',true));put(e,direct+256,enc(target+'\0',true));
    const result=contexts[0].host.ini_get_string(e.guest_to_wasm(direct),e.guest_to_wasm(direct+128),0,direct+512,32,e.guest_to_wasm(direct+256),1);
    eq('existing wide host encoded count',result,18);eq('existing wide host encoded bytes',read(e,direct+512,38),enc('007F80FF1234567812\0',true));
    stats.wideHostOnly=true;
  }
  function exportCheck(){
    put(e,direct,enc('KERNEL32.dll\0',false));const h=api(e,'GetModuleHandleA',[direct]);assert(h);
    put(e,direct+128,enc('GetPrivateProfileStructW\0',false));const p=api(e,'GetProcAddress',[h,direct+128]);
    if(process.argv.includes('--expect-missing'))eq('baseline W native export absent',p,0);else assert(p,'W native export resolves');
  }
  return {e,api,audit,init,authority,provider,terminal,exportCheck,wideContract,hash:()=>sha(new Uint8Array(memory.buffer)),
    authorityBytes:()=>Buffer.concat([read(e,s,256),read(e,rounded[0],256)]),
    thread(tid){if(tid===1)return e;const t=instance();init(t,tid);return t;},
    close(){for(const p of shared.reverse())eq('free shared',api(e,'HeapFree',[heap,0,p]),1);eq('destroy shared heap',api(e,'HeapDestroy',[heap]),1);
      Atomics.store(pages,alias>>>12,prior);
      for(const p of ranges.reverse())eq('release reservation',api(e,'VirtualFree',[p,0,0x8000]),1);
      for(const p of allocations.reverse())eq('free authored allocation',e.guest_free(p),1);
      vfs.closeAllDiskHandles();for(const ctx of contexts){for(const[id]of vfs._threadIo)vfs.releaseIoState(id);ctx.stopAudio?.();}}
  };
}
const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');
Object.assign(stats,{moduleSHA256:sha(wasm),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
async function main(){try{
  const module=new WebAssembly.Module(wasm),a=fixture(module,4636);
  const terminal=process.argv.find(a=>a.startsWith('--terminal='));
  if(terminal){a.terminal(terminal.split('=')[1]);assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--wide-contract-only')){a.wideContract();a.close();assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--export-only')){a.exportCheck();a.close();assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--provider-failure')){await a.provider(true);assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--provider-only')){await a.provider();a.close();assert.equal(stats.failures,0);return;}
  let last;
  for(let tid=1;tid<=16;tid++){last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);if(!process.argv.includes('--nonshared')&&!process.argv.includes('--ordinary'))a.authority(last);}
  if(!process.argv.includes('--nonshared')&&!process.argv.includes('--ordinary'))a.authority(last,true);
  a.init(last,16);eq('TID after rejoin',a.api(last,'GetCurrentThreadId'),16);a.audit(last,false);
  const before=a.hash(),authorityBefore=a.authorityBytes(),b=fixture(module,4637);
  b.audit(b.e,true);b.close();eq('independent 512MiB process leaves A unchanged',a.hash(),before);
  eq('independent process leaves A authority unchanged',a.authorityBytes(),authorityBefore);
  a.audit(a.e,false);await a.provider();a.close();
}finally{console.log(JSON.stringify(stats));}
assert.equal(stats.failures,0,'whole struct mapping/current policy contract');
console.log('PASS whole GetPrivateProfileStruct '+(process.argv.includes('--ansi')?'A':'A/W')+' public checked PE/TIDs1..16/rejoin/two independent 512MiB processes');}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

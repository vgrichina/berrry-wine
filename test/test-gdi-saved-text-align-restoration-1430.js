#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator compatibility, public x86 thunks only. No private DC
// setters, queried metrics, production glyph extraction or reference rendering.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-settextalign
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap', width: 25, height: 17, prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: Object.fromEntries(['gdi_text_bind', 'gdi_text_mask', 'measure_text', 'get_text_metrics']
      .map(name => [name, () => { throw Error('unexpected host text import: ' + name); }])),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], inputs = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p,v) => e.guest_write32(p,v), r = p => e.guest_read32(p) >>> 0;
  const read = (p,n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const put = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  const guarded = b => {
    const base = alloc(b.length+16);
    put(base,Buffer.from(Array.from({length:b.length+16},(_,i)=>(0xa3+i*19)&255)));
    put(base+8,b); return {base,p:base+8,n:b.length+16};
  };
  const input = b => { const g=guarded(b); inputs.push({...g,expected:read(g.base,g.n)}); return g.p; };
  const string = s => input(Buffer.from(s+'\0','latin1'));
  const stackArea=alloc(256), stack=stackArea+16, entries={};
  let calls=0, dll=0, dc=0, bitmap=0, font=0, oldBitmap=0, oldFont=0, saved=0;
  let checkOutputs=()=>{};
  function guards() {
    for(const g of inputs) assert.deepEqual(read(g.base,g.n),g.expected,'whole input and 16 guard bytes');
    checkOutputs();
  }
  function call(entry,args) {
    put(stackArea,Buffer.alloc(256,0xa5)); w(stack,0);
    args.forEach((v,i)=>w(stack+4+i*4,v));
    const before=read(stackArea,256), code=read(entry,8);
    const registers={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [reg,v] of Object.entries(registers)) e['set_'+reg](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for(let i=0;i<64&&e.get_eip();i++) {
      e.run(64);
      if(e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(),5,'only DLL unload yield');
        const outcome=require('../lib/dll-loader').serviceDllUnload({exports:e,memoryBuffer:memory.buffer});
        assert(outcome&&!outcome.terminal);
      }
    }
    assert.equal(e.get_eip(),0,'bounded public thunk return');
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall cleanup');
    assert.deepEqual(read(stackArea,256),before,'whole stack arguments and guards');
    for(const [reg,v] of Object.entries(registers)) assert.equal(e['get_'+reg]()>>>0,v,reg);
    assert.deepEqual(read(entry,8),code,'public thunk code unchanged');
    assert.equal(e.guest_span_cursor_bytes(),0,'released guest spans');
    guards(); calls++; return e.get_eax()>>>0;
  }
  function api(name,...args) {
    if(!entries[name]) {entries[name]=call(r(iat('GetProcAddress')),[dll,string(name)]);assert(entries[name],name);}
    return call(entries[name],args);
  }
  try {
    dll=call(r(iat('LoadLibraryA')),[string('gdi32.dll')]); assert(dll);
    dc=api('CreateCompatibleDC',0);assert(dc);
    const info=Buffer.alloc(40);info.writeUInt32LE(40,0);info.writeInt32LE(25,4);info.writeInt32LE(-17,8);info.writeUInt32LE(1|(32<<16),12);
    const bmi=input(info), out=guarded(Buffer.alloc(4,0xcc)), outExpected=read(out.base,out.n);
    bitmap=api('CreateDIBSection',dc,bmi,0,out.p,0,0);assert(bitmap);
    const bits=r(out.p);assert(bits);outExpected.writeUInt32LE(bits,8);
    oldBitmap=api('SelectObject',dc,bitmap);assert(oldBitmap);
    font=api('GetStockObject',10);assert(font); // OEM_FIXED_FONT, Terminal 8x12
    oldFont=api('SelectObject',dc,font);assert(oldFont);
    const text=string('A'), point=guarded(Buffer.alloc(8,0xcc)), pointExpected=read(point.base,point.n);
    checkOutputs=()=>{
      assert.deepEqual(read(out.base,out.n),outExpected,'exact ppvBits and all guards');
      assert.deepEqual(read(point.base,point.n),pointExpected,'exact POINT and all guards');
    };
    function position(hex,label) {
      // Resolve before changing the expected output: GetProcAddress must leave
      // the previous POINT intact, too.
      if(!entries.GetCurrentPositionEx) {
        entries.GetCurrentPositionEx=call(r(iat('GetProcAddress')),[dll,string('GetCurrentPositionEx')]);
        assert(entries.GetCurrentPositionEx);
      }
      put(point.p,Buffer.alloc(8,0xcc));
      Buffer.from(hex,'hex').copy(pointExpected,8);
      assert.equal(api('GetCurrentPositionEx',dc,point.p),1);
      console.log(JSON.stringify({label,point:read(point.p,8).toString('hex')}));
    }
    assert.equal(api('SetBkMode',dc,1),2);
    assert.equal(api('SetTextColor',dc,0x00563412),0);
    assert.equal(api('SetTextAlign',dc,1),0); // LEFT | TOP | UPDATECP
    assert.equal(api('MoveToEx',dc,2,2,0),1);
    saved=api('SaveDC',dc);assert.equal(saved,1);
    assert.equal(api('SetTextAlign',dc,2),1); // RIGHT | TOP | NOUPDATECP
    assert.equal(api('MoveToEx',dc,19,4,0),1);
    assert.equal(api('SaveDC',dc),2);saved=2;
    assert.equal(api('SetTextAlign',dc,0),2); // LEFT | TOP | NOUPDATECP
    assert.equal(api('MoveToEx',dc,5,3,0),1);

    // Independent spatial literals: ANAKRON v0.3.3 U+0041, DWIDTH 8,
    // BBX 6x7, rows 10 28 4C FC CC CC CC; Terminal cell 8x12, ascent10.
    // y=2 gives ink rows5..11. Origins x=6 (mutation),14 (22-8 right),
    // 2 (restored CP), then10 (successive CP). No measured values feed these.
    const blank='.........................';
    const mutated=[
      '..........#..............', '.........#.#.............',
      '........#..##............', '.......######............',
      '.......##..##............', '.......##..##............', '.......##..##............',
    ];
    const right=[
      '..................#......', '.................#.#.....',
      '................#..##....', '...............######....',
      '...............##..##....', '...............##..##....', '...............##..##....',
    ];
    const left=[
      '......#..................', '.....#.#.................',
      '....#..##................', '...######................',
      '...##..##................', '...##..##................', '...##..##................',
    ];
    const successive=[
      '......#.......#..........', '.....#.#.....#.#.........',
      '....#..##...#..##........', '...######..######........',
      '...##..##..##..##........', '...##..##..##..##........', '...##..##..##..##........',
    ];
    const background=Buffer.alloc(1700);
    for(let i=0;i<425;i++) background.writeUInt32LE(0x7b395173,i*4);
    function pixels(ink,label) {
      const mask=[...Array(5).fill(blank),...ink,...Array(5).fill(blank)];
      assert.equal(mask.length,17);
      const actual=read(bits,1700);
      for(let y=0;y<17;y++) {
        assert.equal(mask[y].length,25);
        for(let x=0;x<25;x++) {
          const offset=(y*25+x)*4;
          // BI_RGB ink high byte is unspecified. Every untouched byte and
          // all 1275 visible color bytes are checked, including border guards.
          const want=mask[y][x]==='#'?Buffer.from([0x56,0x34,0x12]):background.subarray(offset,offset+4);
          assert.deepEqual(actual.subarray(offset,offset+want.length),want,label+` (${x},${y})`);
        }
      }
      guards();console.log(JSON.stringify({label,pixels:425,sha256:crypto.createHash('sha256').update(actual).digest('hex')}));
    }
    put(bits,background);
    assert.equal(api('TextOutA',dc,6,2,text,1),1);pixels(mutated,'inner mutated LEFT NOUPDATECP');
    position('0500000003000000','inner CP remains (5,3)');
    let unchanged=read(bits,1700);
    assert.equal(api('RestoreDC',dc,-1),1);saved=1;
    assert.deepEqual(read(bits,1700),unchanged,'relative restore does not repaint');
    assert.equal(api('GetTextAlign',dc),2);
    position('1300000004000000','restored inner CP (19,4)');
    put(bits,background);
    assert.equal(api('TextOutA',dc,22,2,text,1),1);pixels(right,'restored RIGHT NOUPDATECP');
    position('1300000004000000','RIGHT explicit reference leaves CP (19,4)');
    unchanged=read(bits,1700);
    assert.equal(api('RestoreDC',dc,1),1);saved=0;
    assert.deepEqual(read(bits,1700),unchanged,'absolute restore does not repaint');
    assert.equal(api('GetTextAlign',dc),1);
    position('0200000002000000','restored outer CP (2,2)');
    put(bits,background);
    assert.equal(api('TextOutA',dc,99,99,text,1),1);pixels(left,'restored LEFT UPDATECP ignores explicit reference');
    position('0a00000002000000','first restored advance (10,2)');
    assert.equal(api('TextOutA',dc,-50,-50,text,1),1);pixels(successive,'successive restored LEFT UPDATECP');
    position('1200000002000000','second restored advance (18,2)');
    assert.equal(api('RestoreDC',dc,-1),0,'both saved states consumed');
    assert.equal(api('GetTextAlign',dc),1);pixels(successive,'failed restore preserves image');
    position('1200000002000000','failed restore preserves CP (18,2)');
  } finally {
    const errors=[],close=fn=>{try{fn();}catch(error){errors.push(error);}};
    while(saved>0) {close(()=>assert.equal(api('RestoreDC',dc,-1),1));saved--;}
    if(oldFont) close(()=>assert.equal(api('SelectObject',dc,oldFont),font));
    if(oldBitmap) close(()=>assert.equal(api('SelectObject',dc,oldBitmap),bitmap));
    if(bitmap) close(()=>assert.equal(api('DeleteObject',bitmap),1));
    if(dc) close(()=>assert.equal(api('DeleteDC',dc),1));
    if(dll) close(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    close(guards);
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));
    close(()=>assert.equal(e.guest_span_overflow_count(),0));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    if(errors.length) throw new AggregateError(errors,'resource cleanup failed');
    console.log(JSON.stringify({resourcesClosed:true,calls,stdcall:true,nonvolatileRegisters:true}));
  }
  console.log('PASS public nested saved alignment: literal OEM pixels and independent POINT, full guards ABI cleanup');
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

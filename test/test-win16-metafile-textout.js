'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const extraWat = `
  (func (export "mf_bits") (param $h i32) (result i32)
    (call $gdi_metafile_bits (call $win16_metafile_h32 (local.get $h)) (i32.const 6) (i32.const 4096) (call $g2w (i32.const 0x120000))))
  (func (export "mf_init")
    (global.set $is_win16 (i32.const 1))
    (global.set $code16 (i32.const 1))
    (global.set $WIN16_THUNK_SEL (i32.const 31))
    (call $win16_seg_set (i32.const 1) (i32.const 0x100000) (i32.const 65536) (i32.const 0) (i32.const 1))
    (call $win16_seg_set (i32.const 2) (i32.const 0x110000) (i32.const 65536) (i32.const 1) (i32.const 2))
    (call $win16_seg_set (i32.const 3) (i32.const 0x120000) (i32.const 65536) (i32.const 0) (i32.const 3))
    ;; Match loader ownership: slots 1..3 above are live, not free scratch.
    (call $win16_next_seg_set (i32.const 4))
    (call $win16_set_sreg (i32.const 1) (i32.const 15))
    (call $win16_set_sreg (i32.const 2) (i32.const 23))
    (call $win16_set_sreg (i32.const 3) (i32.const 23)))
  (func (export "mf_thunk") (param $ord i32) (result i32)
    (call $win16_thunk_for (i32.const 3) (local.get $ord) (i32.const 0)))
  (func (export "mf_raw") (param $h i32) (result i32)
    (i32.load (i32.add (call $win16_handle_table) (i32.shl (i32.sub (local.get $h) (global.get $WIN16_HANDLE_BASE)) (i32.const 2)))))
  (func (export "mf_bitmap") (param $h i32) (result i32)
    (local $meta i32)
    (local.set $meta (call $gdi_dc_meta_entry (local.get $h) (i32.const 0)))
    (if (result i32) (local.get $meta) (then (i32.load offset=44 (local.get $meta))) (else (i32.const 0))))
`;
const word = n => [n & 255, n >>> 8 & 255];
(async () => {
  const bytes = compileSrcWasm((f, s) => f === '13-exports.wat' ? s + extraWat : s);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'bitmap', prebuiltModule: await WebAssembly.compile(bytes) });
  e.mf_init();
  let slot = 0;
  const call = (ord, args) => {
    const off = 0x100 + slot++ * 64;
    const code = [...args.flatMap(n => [0x68, ...word(n)]), 0x9a, ...word(e.mf_thunk(ord)), 31, 0, 0xa3, 0, 9, 0x89, 0x16, 2, 9, 0xeb, 0xfe];
    new Uint8Array(memory.buffer).set(code, e.guest_to_wasm(0x100000 + off));
    e.set_esp(0x110800); e.set_eax(0xdeadbeef); e.set_eip(0x100000 + off); e.run(100);
    assert.deepEqual(Buffer.from(memory.buffer, e.guest_to_wasm(0x100000 + off), code.length),
      Buffer.from(code), 'API must preserve the live guest code segment ordinal ' + ord);
    assert.equal(e.get_eip(), 0x100000 + off + code.length - 2, 'guest x86 FAR continuation ordinal ' + ord);
    assert.equal(e.get_esp(), 0x110800, 'Pascal WORD/far-pointer frame ordinal ' + ord);
    const view = new DataView(memory.buffer), p = e.guest_to_wasm(0x110900);
    return { ax: view.getUint16(p, true), dx: view.getUint16(p + 2, true) };
  };
  const ax = (ord, args) => call(ord, args).ax;
  const create = () => ax(125, [0, 0]);

  const source = e.guest_to_wasm(0x110a00);
  new Uint8Array(memory.buffer).set([65, 0, 66, 0x7f], source);
  const dc = create();
  assert.equal(ax(33, [dc, -3, 7, 23, 0xa00, 3]), 1);
  assert.equal(ax(33, [dc, 2, -4, 23, 0xa00, 2]), 1);
  assert.equal(ax(33, [dc, 9, 10, 0, 0, 0]), 1);
  assert.equal(ax(33, [dc, 9, 10, 0, 0, -1]), 0, 'negative signed count fails');
  new Uint8Array(memory.buffer).fill(90, source, source + 4);
  const mf = ax(126, [dc]); assert(mf);
  const size = e.mf_bits(mf), data = Buffer.from(new Uint8Array(memory.buffer, e.guest_to_wasm(0x120000), size));
  assert.equal(data.readUInt32LE(6)*2, size, 'METAHEADER total size');
  assert.equal(data.readUInt32LE(12), 8, 'largest record size in WORDs');
  const records = []; for (let p = 18; p < size;) { const n = data.readUInt32LE(p)*2; assert(n >= 6); records.push(data.subarray(p,p+n)); p+=n; }
  assert.deepEqual(records.map(r=>r.readUInt16LE(4)), [0x521,0x521,0x521,0], 'three genuine text records and EOF');
  assert.deepEqual([...records[0]], [8,0,0,0,0x21,5,3,0,65,0,66,0,7,0,0xfd,0xff], 'counted ANSI bytes including NUL, odd pad, y then signed x');
  assert.deepEqual([...records[1]], [7,0,0,0,0x21,5,2,0,65,0,0xfc,0xff,2,0], 'even text has no extra padding');
  assert.deepEqual([...records[2]], [6,0,0,0,0x21,5,0,0,10,0,9,0], 'empty text retains coordinates');
  assert.equal(ax(127,[mf]),1);
  // Stock objects serialize ordinary creation records and table selections.
  const stocks=create();
  for(const id of [0,5,6,8]) assert.equal(ax(45,[stocks,ax(87,[id])]),1);
  const stockFile=ax(126,[stocks]), stockSize=e.mf_bits(stockFile);
  const stockData=Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(0x120000),stockSize));
  assert.equal(stockData.readUInt16LE(10),4);
  let pos=18;
  for(const [index,fn,params] of [[0,0x2fc,[0,0,255,255,255,0,0,0]], [1,0x2fc,[1,0,0,0,0,0,0,0]], [2,0x2fa,[0,0,1,0,0,0,255,255,255,0]], [3,0x2fa,[5,0,1,0,0,0,0,0,0,0]]]) {
    assert.equal(stockData.readUInt16LE(pos+4),fn);
    const bytes=stockData.readUInt32LE(pos)*2;
    assert.deepEqual([...stockData.subarray(pos+6,pos+bytes)],params); pos+=bytes;
    assert.deepEqual([...stockData.subarray(pos,pos+8)],[4,0,0,0,0x2d,1,index,0]);pos+=8;
  }
  assert.deepEqual([...stockData.subarray(pos)],[3,0,0,0,0,0]);
  assert.equal(ax(127,[stockFile]),1);
  // Public Win16 calls select a deterministic bitmap strike through the WMF.
  const target=ax(52,[0]), bitmap=ax(51,[target,16,18]); assert(target && bitmap);
  ax(45,[target,bitmap]);
  const text=create(); ax(9,[text,0x56,0x3412]); ax(2,[text,1]);
  assert.equal(ax(45,[text,ax(87,[10])]),1, 'stock font recorded as an ordinary WMF object');
  new Uint8Array(memory.buffer)[source]=65;
  assert.equal(ax(33,[text,4,3,23,0xa00,1]),1);
  const drawing=ax(126,[text]);
  const textSize=e.mf_bits(drawing), textData=Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(0x120000),textSize));
  assert.equal(textData.readUInt16LE(10),1);
  let fontPos=18; while(textData.readUInt16LE(fontPos+4)!==0x2fb) fontPos+=textData.readUInt32LE(fontPos)*2;
  assert.equal(textData.readUInt32LE(fontPos),28);
  assert.equal(textData.toString('ascii',fontPos+24,fontPos+32),'Terminal');
  assert.deepEqual([...textData.subarray(fontPos+56,fontPos+64)],[4,0,0,0,0x2d,1,0,0]);
  new Uint8Array(memory.buffer)[source]=90;
  assert.equal(ax(123,[target,drawing]),1, 'closed WMF text replays after source mutation');
  const mask=['................','................','................','................','................','................','........#.......','.......#.#......','......#..##.....','.....######.....','.....##..##.....','.....##..##.....','.....##..##.....','................','................','................','................','................'];
  let ink=0;
  for(let y=0;y<18;y++)for(let x=0;x<16;x++){
    const p=call(83,[target,x,y]); const rgb=p.ax | (p.dx<<16);
    assert.equal(rgb>>>0,mask[y][x]==='#'?0x563412:0,'literal Terminal A pixel '+x+','+y); if(mask[y][x]==='#')ink++;
  }
  assert.equal(ink,24); assert.equal(ax(127,[drawing]),1);
  console.log('PASS Win16 WMF TextOut real FAR ABI, copied counted ANSI, odd/even/empty/negative counts, signed coordinates, header/EOF, stock pen/brush/font records and 24 literal glyph pixels');
})().catch(error=>{console.error(error);process.exitCode=1;});

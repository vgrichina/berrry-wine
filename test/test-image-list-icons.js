#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createHostImports } = require('../lib/host-imports');
const { compileSrcWasm } = require('./compile-src');
const apiTable = require('../src/api_table.json');

const ROOT = path.join(__dirname, '..');
const extraWat = String.raw`
  (func (export "test_make_api_thunk") (param $api_id i32) (result i32)
    (local $addr i32)
    (local.set $addr (i32.add (global.get $THUNK_BASE)
      (i32.mul (global.get $num_thunks) (i32.const 8))))
    (i32.store (local.get $addr) (i32.const 0))
    (i32.store offset=4 (local.get $addr) (local.get $api_id))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
    (call $update_thunk_end)
    (i32.add (i32.sub (local.get $addr) (global.get $GUEST_BASE))
             (global.get $image_base)))
  (func (export "test_free_list_for_size") (param $size i32) (result i32)
    (if (result i32) (i32.le_u (local.get $size) (global.get $HEAP_BIN_MAX))
      (then (i32.wrap_i64 (call $heap_bin_get (call $heap_bin_index (local.get $size)))))
      (else (global.get $free_list))))
`;

const u32 = value => [value, value >>> 8, value >>> 16, value >>> 24].map(v => v & 0xff);

function makeBmp() {
  const bmp = new Uint8Array(86);
  const dv = new DataView(bmp.buffer);
  bmp[0] = 0x42;
  bmp[1] = 0x4d;
  dv.setUint32(2, bmp.length, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, 4, true);
  dv.setInt32(22, 2, true);
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 32, true);
  dv.setUint32(34, 32, true);
  for (let i = 54; i < bmp.length; i++) bmp[i] = (i * 17) & 0xff;
  return bmp;
}

async function main() {
  // Plain append: src fragments are self-balanced, so there is no trailing `)`
  // for the old splice to match — it silently dropped the fragment.
  const wasm = compileSrcWasm((file, source) =>
    file === '13-exports.wat' ? `${source}\n${extraWat}\n` : source);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const hostCtx = { getMemory: () => memory.buffer, renderer: null, resourceJson: {} };
  const imports = createHostImports(hostCtx);
  imports.host.memory = memory;
  Object.assign(imports.host, {
    create_thread: () => 0, exit_thread: () => 0, terminate_thread: () => 0,
    create_event: () => 0, set_event: () => 0, reset_event: () => 0,
    wait_single: () => 0, wait_multiple: () => 0,
    com_create_instance: () => 0x80004002,
  });

  const { instance } = await WebAssembly.instantiate(wasm, imports);
  const e = instance.exports;
  hostCtx.exports = e;
  const exe = fs.readFileSync(path.join(ROOT, 'test', 'binaries', 'calc.exe'));
  new Uint8Array(memory.buffer).set(exe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(exe.length)), 'fixture PE initializes API dispatch');

  const imageBase = e.get_image_base() >>> 0;
  const guestBase = e.get_guest_base() >>> 0;
  const wa = guest => (guest - imageBase + guestBase) >>> 0;
  const bytes = new Uint8Array(memory.buffer);
  const dv = new DataView(memory.buffer);
  const alloc = size => e.guest_alloc(size) >>> 0;
  const writeStringA = value => {
    const encoded = Buffer.from(`${value}\0`, 'latin1');
    const guest = alloc(encoded.length);
    bytes.set(encoded, wa(guest));
    return guest;
  };
  const writeStringW = value => {
    const guest = alloc((value.length + 1) * 2);
    for (let i = 0; i < value.length; i++) dv.setUint16(wa(guest) + i * 2, value.charCodeAt(i), true);
    dv.setUint16(wa(guest) + value.length * 2, 0, true);
    return guest;
  };
  const makeCaller = name => {
    const api = apiTable.find(entry => entry.name === name);
    assert(api, `${name} is registered`);
    const thunk = e.test_make_api_thunk(api.id) >>> 0;
    return args => {
      assert.strictEqual(args.length, api.nargs, `${name} argument count`);
      const code = [];
      for (const arg of [...args].reverse()) code.push(0x68, ...u32(arg >>> 0));
      code.push(0xb8, ...u32(thunk), 0xff, 0xd0, 0xc2, 0x10, 0x00);
      const wrapper = alloc(code.length);
      bytes.set(code, wa(wrapper));
      e.call_func(wrapper, 0, 0, 0, 0);
      for (let i = 0; i < 1000 && e.get_eip(); i++) e.run(5000);
      assert.strictEqual(e.get_eip(), 0, `${name} wrapper terminates`);
      return e.get_eax() >>> 0;
    };
  };

  const create = makeCaller('ImageList_Create');
  const destroy = makeCaller('ImageList_Destroy');
  const loadA = makeCaller('ImageList_LoadImageA');
  const loadW = makeCaller('ImageList_LoadImageW');
  const addMasked = makeCaller('ImageList_AddMasked');
  const remove = makeCaller('ImageList_Remove');
  const replace = makeCaller('ImageList_ReplaceIcon');
  const get = makeCaller('ImageList_GetIcon');
  const getIconInfo = makeCaller('GetIconInfo');
  const destroyIcon = makeCaller('DestroyIcon');
  const drawIcon = makeCaller('DrawIcon');
  const deleteObject = makeCaller('DeleteObject');
  const imageInfo = makeCaller('ImageList_GetImageInfo');
  const overlay = makeCaller('ImageList_SetOverlayImage');
  const draw = makeCaller('ImageList_Draw');

  assert.strictEqual(loadA([0xffffffff, 0, 15, 1, 0xffffffff, 1, 0]), 0,
    'ImageList_LoadImage rejects non-bitmap image types');
  assert.strictEqual(loadA([0xffffffff, 0, 0xffffffff, 1, 0xffffffff, 0, 0]), 0,
    'ImageList_LoadImage rejects a negative image width');
  assert.strictEqual(loadA([imageBase, 0xffff, 15, 1, 0xffffffff, 0, 0]), 0,
    'a missing bitmap resource returns NULL instead of an empty image list');

  const resourceListA = loadA([0xffffffff, 0, 15, 1, 0x00112233, 0, 0]);
  assert(resourceListA, 'ImageList_LoadImageA loads an integer bitmap resource');
  assert.strictEqual(e.guest_read32(resourceListA) >>> 0, 15, 'requested image width is retained');
  assert.strictEqual(e.guest_read32(resourceListA + 4) >>> 0, 15,
    'image height comes from the bitmap resource');
  assert.strictEqual(e.guest_read32(resourceListA + 12) >>> 0, 16,
    'initial image count is inferred from the strip width');
  assert.strictEqual(e.guest_read32(resourceListA + 20) >>> 0, 0x00112233,
    'mask color reaches the image-list record');
  const resourceStripA = e.guest_read32(resourceListA + 16) >>> 0;
  assert(resourceStripA, 'resource-backed image list owns a bitmap strip');
  assert.strictEqual(destroy([resourceListA]), 1);
  assert.strictEqual(deleteObject([resourceStripA]), 0,
    'destroying a loaded image list releases its owned bitmap strip');

  const resourceListW = loadW([0xffffffff, 0, 0, 1, 0xffffffff, 0, 0]);
  assert(resourceListW, 'ImageList_LoadImageW shares integer-resource behavior');
  assert.strictEqual(e.guest_read32(resourceListW) >>> 0, 240,
    'cx=0 uses the complete bitmap width instead of inventing a 16px cell');
  assert.strictEqual(e.guest_read32(resourceListW + 12) >>> 0, 1);
  assert.strictEqual(destroy([resourceListW]), 1);

  hostCtx.vfs.files.set('c:\\imagelist.bmp', { data: makeBmp(), attrs: 0x20 });
  const pathA = writeStringA('c:\\imagelist.bmp');
  const fileListA = loadA([0, pathA, 2, 1, 0xffffffff, 0, 0x10]);
  assert(fileListA, 'ImageList_LoadImageA honors LR_LOADFROMFILE');
  assert.strictEqual(e.guest_read32(fileListA) >>> 0, 2);
  assert.strictEqual(e.guest_read32(fileListA + 4) >>> 0, 2);
  assert.strictEqual(e.guest_read32(fileListA + 12) >>> 0, 2);
  assert.strictEqual(destroy([fileListA]), 1);

  const pathW = writeStringW('c:\\imagelist.bmp');
  const fileListW = loadW([0, pathW, 2, 1, 0xffffffff, 0, 0x10]);
  assert(fileListW, 'ImageList_LoadImageW converts its UTF-16 LR_LOADFROMFILE path');
  assert.strictEqual(e.guest_read32(fileListW + 4) >>> 0, 2);
  assert.strictEqual(e.guest_read32(fileListW + 12) >>> 0, 2);
  assert.strictEqual(destroy([fileListW]), 1);

  const missingPath = writeStringA('c:\\missing.bmp');
  assert.strictEqual(loadA([0, missingPath, 2, 1, 0xffffffff, 0, 0x10]), 0,
    'a missing LR_LOADFROMFILE bitmap returns NULL');

  const imageList = create([16, 16, 1, 0, 4]);
  assert(imageList, 'ImageList_Create returns a handle');

  assert.strictEqual(replace([imageList, 0xffffffff, 0x123451]), 0,
    'i=-1 appends the first icon');
  assert.strictEqual(replace([imageList, 0xffffffff, 0x123452]), 1,
    'i=-1 appends subsequent icons');
  const firstCopy = get([imageList, 0, 0]);
  const secondCopy = get([imageList, 1, 0]);
  assert(firstCopy && firstCopy !== 0x123451,
    'ImageList_GetIcon creates an owned copy of the retained first icon');
  assert(secondCopy && secondCopy !== 0x123452 && secondCopy !== firstCopy,
    'each retained entry gets independent icon identity');
  assert.strictEqual(destroyIcon([firstCopy]), 1, 'caller can destroy the first returned icon');
  assert.strictEqual(destroyIcon([firstCopy]), 0, 'returned icon lifetime ends exactly once');
  assert.strictEqual(destroyIcon([secondCopy]), 1, 'caller can destroy the second returned icon');
  assert.strictEqual(replace([imageList, 0, 0x123453]), 0,
    'an in-range index replaces its icon');
  const replacementCopy = get([imageList, 0, 0]);
  assert(replacementCopy && replacementCopy !== 0x123453,
    'replacement updates the requested slot but still returns an owned copy');
  assert.strictEqual(destroyIcon([replacementCopy]), 1);
  assert.strictEqual(replace([imageList, 9, 0x123454]), 0xffffffff,
    'an out-of-range replacement fails');
  assert.strictEqual(get([imageList, 9, 0]), 0,
    'an out-of-range lookup fails');

  const iconArray = e.guest_read32(imageList + 24) >>> 0;
  assert(iconArray, 'icon append should allocate an icon-handle array');
  const ownedReplacement = e.guest_read32(iconArray) >>> 0;
  const ownedSecond = e.guest_read32(iconArray + 4) >>> 0;
  // Small allocations live in size bins, not necessarily the large-block
  // free list. Check membership, without depending on adjacency or ordering.
  const isFreed = pointer => {
    const size = e.guest_read32(pointer - 4) >>> 0;
    let block = e.test_free_list_for_size(size) >>> 0;
    const seen = new Set();
    while (block) {
      assert(!seen.has(block), 'allocator free chain must not cycle');
      assert(seen.size < 4096, 'free-chain inspection stays bounded');
      if (block === pointer - 4) return true;
      seen.add(block);
      block = e.guest_read32(block + 4) >>> 0;
    }
    return false;
  };
  assert.strictEqual(isFreed(imageList), false, 'live list is not free');
  assert.strictEqual(isFreed(iconArray), false, 'live icon array is not free');
  assert(ownedReplacement && ownedReplacement !== 0x123453,
    'image list copies the replacement instead of saving the caller HICON');
  assert(ownedSecond && ownedSecond !== 0x123452,
    'image list owns an independent copy of every appended icon');
  assert.strictEqual(destroy([0]), 0, 'destroying a null image list fails');
  assert.strictEqual(destroy([imageList]), 1, 'destroying a live image list succeeds');
  assert.strictEqual(isFreed(imageList), true,
    'destroy should return the image-list block to the heap');
  assert.strictEqual(isFreed(iconArray), true,
    'destroy should return the icon-handle array to the heap');
  assert.strictEqual(destroyIcon([ownedReplacement]), 0,
    'destroying the image list releases its private replacement copy');
  assert.strictEqual(destroyIcon([ownedSecond]), 0,
    'destroying the image list releases its private appended copy');
  assert.strictEqual(destroy([imageList]), 0, 'destroying the same image list twice fails');

  // Resource-loaded lists begin as bitmap strips with no retained-icon array.
  // Replacing an early cell must reserve slots for the full logical count;
  // otherwise later GetIcon/Destroy operations walk beyond the allocation.
  const mixedList = create([4, 4, 1, 0, 4]);
  const mixedStrip = e.test_call_CreateBitmap(8, 4, 1, 32, 0) >>> 0;
  e.guest_write32(mixedList + 12, 2);
  e.guest_write32(mixedList + 16, mixedStrip);
  e.guest_write32(mixedList + 20, 0x00ff00ff);
  assert.strictEqual(replace([mixedList, 0, 0x123455]), 0,
    'a bitmap-backed image can be replaced');
  assert(e.guest_read32(mixedList + 28) >= 2,
    'replacement capacity covers every pre-existing bitmap cell');
  const mixedTail = get([mixedList, 1, 0]);
  assert(mixedTail, 'an unreplaced tail cell still resolves safely');
  assert.strictEqual(destroy([mixedList]), 1,
    'mixed retained/bitmap list destruction stays within its icon capacity');
  assert.strictEqual(destroyIcon([mixedTail]), 1);
  e.test_call_DeleteObject(mixedStrip);

  // Bitmap-backed lists have no retained HICON to borrow. GetIcon must crop
  // the requested cell and materialize the image-list colour key as an AND
  // mask, then keep both planes alive independently of the source list.
  const bitmapList = create([4, 4, 1, 0, 4]);
  const strip = e.test_call_CreateBitmap(8, 4, 1, 32, 0) >>> 0;
  const stripBits = e.test_gdi_bitmap_storage(strip) >>> 0;
  assert(bitmapList && strip && stripBits, 'bitmap-backed image-list fixture exists');
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 8; x++) {
      const within = x & 3;
      const border = within === 0 || within === 3 || y === 0 || y === 3;
      const color = x === 4 && y === 0
        ? 0x000000ff
        : border ? 0x00ff00ff : (x < 4 ? 0x000000ff : 0x0000ff00);
      dv.setUint32(stripBits + (y * 8 + x) * 4, color, true);
    }
  }
  assert.strictEqual(addMasked([bitmapList, strip, 0xff000000]), 0,
    'ImageList_AddMasked adds both cells and derives CLR_DEFAULT from pixel 0,0');
  assert.strictEqual(e.guest_read32(bitmapList + 12) >>> 0, 2,
    'bitmap strip exposes two image-list entries');
  assert.strictEqual(e.guest_read32(bitmapList + 16) >>> 0, 0,
    'ImageList_AddMasked copies pixels instead of retaining the source bitmap');
  assert(e.guest_read32(bitmapList + 24) >>> 0,
    'copied cells are retained in the private icon array');
  { const info = alloc(40);
  bytes.fill(0xa5, wa(info), wa(info) + 40);
  for (const args of [[0,0,info],[0xfffffff0,0,info],[bitmapList,2,info],
    [bitmapList,0,0],[bitmapList,0,0xfffffff0]]) {
    assert.strictEqual(imageInfo(args), 0, 'invalid IMAGEINFO request fails');
  }
  assert.strictEqual(dv.getUint32(wa(info),true),0xa5a5a5a5,'refusal does not write output');
  assert.strictEqual(imageInfo([bitmapList,1,info]),1);
  const colorPlane=e.guest_read32(info)>>>0, maskPlane=e.guest_read32(info+4)>>>0;
  assert(colorPlane && maskPlane,'IMAGEINFO borrows real image and mask bitmaps');
  assert.deepStrictEqual(Array.from({length:6},(_,i)=>e.guest_read32(info+8+i*4)>>>0),[0,0,0,0,4,4]);
  assert.strictEqual(dv.getUint32(wa(info)+32,true),0xa5a5a5a5,'IMAGEINFO writes exactly 32 bytes');
  assert.strictEqual(imageInfo([bitmapList,1,info]),1);
  assert.strictEqual(e.guest_read32(info)>>>0,colorPlane,'repeat query returns the same live bitmap');
  assert.strictEqual(overlay([bitmapList,1,15]),1,'last 4.71 overlay slot supported');
  for(const args of [[0,0,1],[0xfffffff0,0,1],[bitmapList,2,15],
    [bitmapList,0,0],[bitmapList,0,16],[bitmapList,0xffffffff,15]])assert.strictEqual(overlay(args),0);
  const dst=e.test_call_CreateBitmap(4,4,1,32,0)>>>0;
  const dstBits=e.test_gdi_bitmap_storage(dst)>>>0;
  const dc=e.test_call_CreateCompatibleDC(0)>>>0;e.test_call_SelectObject(dc,dst);
  const liveBits=e.test_gdi_bitmap_storage(colorPlane)>>>0;
  dv.setUint32(liveBits+(1*4+1)*4,0x0000ffff,true);
  assert.strictEqual(draw([bitmapList,0,dc,0,0,0x0f01]),1,'draw applies selected overlay');
  assert.strictEqual(dv.getUint32(dstBits+(1*4+1)*4,true),0x0000ffff,'drawing reads edits through borrowed IMAGEINFO bitmap');
  dv.setUint32(liveBits+(1*4+1)*4,0x0000ff00,true);
  e.test_call_DeleteDC(dc);e.test_call_DeleteObject(dst);
  }
  e.test_call_DeleteObject(strip);
  assert.strictEqual(remove([bitmapList, 2]), 0,
    'ImageList_Remove rejects an out-of-range index without changing the list');
  assert.strictEqual(e.guest_read32(bitmapList + 12) >>> 0, 2);
  assert.strictEqual(remove([bitmapList, 0]), 1,
    'ImageList_Remove removes a selected entry');
  assert.strictEqual(e.guest_read32(bitmapList+36+14*4)>>>0,1,'removal adjusts overlay index');
  assert.strictEqual(e.guest_read32(bitmapList + 12) >>> 0, 1,
    'removal closes the image-index gap');
  assert.strictEqual(get([bitmapList, 1, 0]), 0,
    'the old final index no longer resolves');
  const bitmapIcon = get([bitmapList, 0, 0]);
  assert(bitmapIcon, 'the old second cell shifts down and remains independently drawable');
  const info = alloc(20);
  assert.strictEqual(getIconInfo([bitmapIcon, info]), 1,
    'materialized image-list icon has real ICONINFO');
  assert.strictEqual(e.guest_read32(info) >>> 0, 1, 'materialized entry is an icon, not a cursor');
  const mask = e.guest_read32(info + 12) >>> 0;
  const color = e.guest_read32(info + 16) >>> 0;
  assert(mask && color, 'GetIconInfo returns independent mask and colour planes');
  assert.strictEqual(e.test_gdi_object_width(mask) >>> 0, 4);
  assert.strictEqual(e.test_gdi_object_height(mask) >>> 0, 4);
  assert.strictEqual(e.test_gdi_object_width(color) >>> 0, 4);
  assert.strictEqual(e.test_gdi_object_height(color) >>> 0, 4);
  e.test_call_DeleteObject(mask);
  e.test_call_DeleteObject(color);

  // ImageList_SetImageCount: same count keeps the images, growth appends blank
  // drawable cells, shrinking drops the tail and the overlays that named it.
  const setCount = makeCaller('ImageList_SetImageCount');
  const count = () => e.guest_read32(bitmapList + 12) >>> 0;
  const cell = () => e.guest_read32(e.guest_read32(bitmapList + 24) >>> 0) >>> 0;
  const kept = cell();
  assert.strictEqual(setCount([bitmapList, 1]), 1);
  assert.deepStrictEqual([count(), cell()], [1, kept], 'an unchanged count leaves the list alone');
  assert.strictEqual(setCount([bitmapList, 6]), 1, 'the list grows');
  assert.strictEqual(count(), 6);
  { const paper = e.test_call_CreateBitmap(4, 4, 1, 32, 0) >>> 0;
  const paperBits = e.test_gdi_bitmap_storage(paper) >>> 0;
  const dc = e.test_call_CreateCompatibleDC(0) >>> 0; e.test_call_SelectObject(dc, paper);
  const paint = (index) => {
    for (let i = 0; i < 16; i++) dv.setUint32(paperBits + i * 4, 0x00123456, true);
    const ok = draw([bitmapList, index, dc, 0, 0, 1]);
    return [ok, dv.getUint32(paperBits + (1 * 4 + 1) * 4, true) & 0xffffff];
  };
  assert.deepStrictEqual(paint(0), [1, 0x00ff00], 'growth keeps the existing image');
  assert.deepStrictEqual(paint(5), [1, 0], 'a new cell is blank and drawable');
  assert.strictEqual(overlay([bitmapList, 5, 2]), 1);
  assert.strictEqual(setCount([bitmapList, 1]), 1, 'the list shrinks');
  assert.deepStrictEqual([count(), e.guest_read32(bitmapList + 36 + 4) >>> 0], [1, 0],
    'shrinking clears an overlay whose image is gone');
  assert.deepStrictEqual([paint(0), paint(1)[0]], [[1, 0x00ff00], 0]);
  e.test_call_DeleteDC(dc); e.test_call_DeleteObject(paper); }
  for (const args of [[0, 1], [0xfffffff0, 1], [bitmapList, 0xffffffff]]) {
    assert.strictEqual(setCount(args), 0, 'a bad list or count fails');
  }
  assert.strictEqual(count(), 1);

  assert.strictEqual(remove([bitmapList, 0xffffffff]), 1,
    'ImageList_Remove(-1) removes every remaining image');
  assert.strictEqual(e.guest_read32(bitmapList + 12) >>> 0, 0);
  assert.strictEqual(get([bitmapList, 0, 0]), 0,
    'a cleared image list has no index zero');
  assert.strictEqual(destroy([bitmapList]), 1, 'the emptied source list can be destroyed first');
  const target = e.test_call_CreateBitmap(8, 8, 1, 32, 0) >>> 0;
  const targetBits = e.test_gdi_bitmap_storage(target) >>> 0;
  const background = 0x00123456;
  for (let i = 0; i < 64; i++) dv.setUint32(targetBits + i * 4, background, true);
  const targetDc = e.test_call_CreateCompatibleDC(0) >>> 0;
  e.test_call_SelectObject(targetDc, target);
  assert.strictEqual(drawIcon([targetDc, 2, 2, bitmapIcon]), 1,
    'DrawIcon accepts the materialized image-list HICON');
  assert.strictEqual(dv.getUint32(targetBits + (2 * 8 + 2) * 4, true), 0x000000ff,
    'CLR_DEFAULT comes from the whole strip pixel 0,0, not each cell origin');
  assert.strictEqual(dv.getUint32(targetBits + (2 * 8 + 5) * 4, true), background,
    'the image-list mask leaves matching border pixels untouched');
  assert.strictEqual(dv.getUint32(targetBits + (3 * 8 + 3) * 4, true), 0x0000ff00,
    'the requested second cell paints its green image pixels');
  assert.strictEqual(dv.getUint32(targetBits + (7 * 8 + 7) * 4, true), background,
    'natural 4px icon size does not overpaint the destination');
  assert.strictEqual(destroyIcon([bitmapIcon]), 1,
    'materialized mask and colour planes have caller-owned lifetime');
  assert.strictEqual(destroyIcon([bitmapIcon]), 0);
  e.test_call_DeleteDC(targetDc);
  e.test_call_DeleteObject(target);

  console.log('PASS image-list loading, owned add/remove, mask pixels, replacement, and destruction semantics');
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});

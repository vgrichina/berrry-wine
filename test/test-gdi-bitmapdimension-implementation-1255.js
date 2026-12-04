#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { main } = require('./test-gdi-bitmapdimension-shared');

// Reuse the authored public-x86 regression and its guards, ABI and cleanup.
// Add only the setter's optional old SIZE and bitmap lifetime/isolation cases.
main(({api, e, memory, bitmap, linear, shared, bytes, outputs}) => {
  let second = 0, replacement = 0, dib = 0;
  const signed = Buffer.from('c7cfffff32090100', 'hex');
  const zero = Buffer.alloc(8);
  function guarded(p, other, expectedSize, invoke, result = 1) {
    for (let i = 0; i < 40; i++) e.guest_write8(p+i, (0xb7+i*13)&255);
    const expected = bytes(p), otherBefore = bytes(other);
    if (expectedSize) expectedSize.copy(expected, 16);
    assert.equal(invoke(p+16), result, 'BOOL');
    assert.deepEqual(bytes(p), expected, 'SIZE and all 32 guard bytes');
    assert.deepEqual(bytes(other), otherBefore, 'other allocation unchanged');
  }
  try {
    second = api('CreateBitmap', 2, 3, 1, 1, 0); assert(second);
    guarded(linear, shared, zero, p => api('GetBitmapDimensionEx', second, p));
    guarded(linear, shared, signed, p => api('SetBitmapDimensionEx', bitmap, 17, -19, p));
    guarded(shared, linear, Buffer.from('11000000edffffff', 'hex'),
      p => api('SetBitmapDimensionEx', bitmap, -12345, 67890, p));
    outputs(signed, 'restored signed dimensions');
    guarded(shared, linear, zero, p => api('SetBitmapDimensionEx', second, 23, -29, p));
    outputs(signed, 'two bitmap isolation');
    guarded(linear, shared, Buffer.from('17000000e3ffffff', 'hex'),
      p => api('GetBitmapDimensionEx', second, p));
    const dc = api('CreateCompatibleDC', 0); assert(dc);
    let oldBitmap = 0;
    try {
      oldBitmap = api('SelectObject', dc, second); assert(oldBitmap);
      assert.equal(api('DeleteObject', second), 0, 'selected bitmap deletion refused');
      guarded(shared, linear, Buffer.from('17000000e3ffffff', 'hex'),
        p => api('GetBitmapDimensionEx', second, p));
    } finally {
      try {
        if (oldBitmap) assert.equal(api('SelectObject', dc, oldBitmap), second);
      } finally {
        assert.equal(api('DeleteDC', dc), 1);
      }
    }
    assert.equal(api('GetBitmapDimensionEx', bitmap, 0), 0, 'getter needs SIZE');
    guarded(shared, linear, null, p => api('SetBitmapDimensionEx', 0, 1, 2, p), 0);
    guarded(shared, linear, null, p => api('GetBitmapDimensionEx', 0, p), 0);
    const deleted = second;
    // Observe owned resource release without allocating another guest call body
    // after deletion. Behavior above is exercised exclusively through public APIs.
    const layout = require('../tools/layout-offsets.json').layouts.GdiBitmap;
    const sizeOffset = layout.fields.find(field => field.name === 'logical_size').offset;
    const record = e.test_gdi_object_record(second) >>> 0;
    const logicalStorage = new DataView(memory.buffer).getUint32(record+sizeOffset, true);
    assert(logicalStorage, 'setter owns logical SIZE storage');
    assert.equal(api('DeleteObject', second), 1); second = 0;
    assert.equal(new DataView(memory.buffer).getUint32(record+sizeOffset, true), 0,
      'deleted record clears logical SIZE ownership');
    let freeBlock = e.get_free_list() >>> 0, storageFreed = false;
    for (let i = 0; freeBlock && i < 4096; i++) {
      if (freeBlock === logicalStorage-4) { storageFreed = true; break; }
      freeBlock = e.guest_read32(freeBlock+4) >>> 0;
    }
    assert(storageFreed, 'DeleteObject returns logical SIZE storage to allocator');
    assert.equal(api('GetObjectType', deleted), 0, 'deleted bitmap retired');
    guarded(linear, shared, null, p => api('GetBitmapDimensionEx', deleted, p), 0);
    guarded(shared, linear, null, p => api('SetBitmapDimensionEx', deleted, 9, 8, p), 0);
    replacement = api('CreateBitmap', 2, 3, 1, 1, 0); assert(replacement);
    guarded(shared, linear, zero, p => api('GetBitmapDimensionEx', replacement, p));
    outputs(signed, 'survivor after deletion and slot reuse');
    // Documented rejection: preferred dimensions apply to DDBs, not DIB sections.
    for (let i = 0; i < 40; i++) e.guest_write8(linear+i, 0);
    e.guest_write32(linear, 40); e.guest_write32(linear+4, 1);
    e.guest_write32(linear+8, 1); e.guest_write32(linear+12, 0x200001);
    dib = api('CreateDIBSection', 0, linear, 0, shared+16, 0, 0); assert(dib);
    guarded(shared, linear, null, p => api('SetBitmapDimensionEx', dib, 1, 2, p), 0);
    guarded(shared, linear, null, p => api('GetBitmapDimensionEx', dib, p), 0);
    console.log(JSON.stringify({implementationCasesPassed:true, oldSizeLinearAndShared:true,
      twoBitmapIsolation:true, deletedHandleRejected:true, reusedSlotDefaultZero:true,
      logicalStorageFreed:true, selectedLogicalSizePreserved:true, dibSectionRejected:true}));
  } finally {
    const failures = [];
    for (const handle of [dib, replacement, second]) if (handle) {
      try { assert.equal(api('DeleteObject', handle), 1); } catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, 'additional bitmap cleanup failed');
  }
}).catch(error => { console.error(error.stack || error); process.exitCode = 1; });

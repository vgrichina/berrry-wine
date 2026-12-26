'use strict';
const assert = require('node:assert/strict');
const {inspectNeDll} = require('../lib/ne-image');
const {neLifecycleImage} = require('./helpers/ne-lifecycle-image');

function image(description, ordinal = 0) {
  const b = neLifecycleImage({dependencies:['KERNEL']});
  const text = Buffer.from(description, 'latin1'), pos = 0x380;
  const exportName = Buffer.from([5, 65, 76, 73, 65, 83, 2, 0, 0]); // ALIAS -> 2
  b[pos] = text.length; text.copy(b, pos + 1);
  b.writeUInt16LE(ordinal, pos + text.length + 1);
  exportName.copy(b, pos + text.length + 3);
  b.writeUInt32LE(pos, 0x80 + 0x2c);
  b.writeUInt16LE(text.length + 3 + exportName.length, 0x80 + 0x20);
  return b;
}

for (const description of ['Vendor tools\r\n\tModule description', 'Description with OEM \x82']) {
  const result = inspectNeDll(image(description));
  assert.deepEqual(result.dependencies, ['KERNEL']);
  assert.equal(result.names.get('ALIAS'), 2);
  assert.equal(result.names.get('WEP'), 3);
  assert.equal(result.names.has(description.toUpperCase()), false);
  assert.equal(result.entries.size, 3);
}
assert.throws(() => inspectNeDll(image('Bad\nExport', 2)), /Invalid NE name/);
assert.throws(() => inspectNeDll(image('AbsentExport', 99)), /absent entry/);
const short = image('Valid description'); short.writeUInt16LE(5, 0x80 + 0x20);
assert.throws(() => inspectNeDll(short), /Truncated NE name table/);
const outside = image('Valid description'); outside.writeUInt32LE(outside.length - 1, 0x80 + 0x2c);
assert.throws(() => inspectNeDll(outside), /range outside file/);
const resident = image('Valid description'); resident[0x80 + 0x71] = 10;
assert.throws(() => inspectNeDll(resident), /Invalid NE name/);
const dependency = image('Valid description'); dependency[0x80 + 0xb1] = 10;
assert.throws(() => inspectNeDll(dependency), /Invalid NE name/);
const later = image('Valid description'); later[0x380 + 1 + 'Valid description'.length + 3] = 10;
assert.throws(() => inspectNeDll(later), /Invalid NE name/);
console.log('PASS NE ordinal-zero module description text, export preservation and malformed-name/bounds controls');

'use strict';

// Independently authored PE32 loader carrier. The synchronization tests use
// public handler wrappers after mapping; this entry simply returns zero.
// No Windows bytes, files, imports, resources, TLS or relocations are needed.
const { MiniPe } = require('./mini-pe');

function carrier() {
  const pe = new MiniPe({ imports: {} });
  pe.label('entry'); pe.movEax(0); pe.ret();
  const bytes = pe.build('entry');
  // MiniPe emits an empty import descriptor even for {}. Publish no import
  // directory: this carrier has no IAT and creates no thunks.
  bytes.fill(0, 0xc0, 0xc8);
  return bytes;
}

module.exports = { carrier };

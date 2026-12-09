'use strict';
// A generation count of the code bitmap (isa.CODE_BITMAP): bumped by every
// path that SETS a bit (a compile, a watch, a µop program's covered bytes, a
// checkpoint restore). Clearing bits needs no bump -- a range proven free of
// code stays free. uop-wasm.js TOYVM_RANGE keys its window proofs on it.
module.exports = { gen: 0, bump() { this.gen++; } };

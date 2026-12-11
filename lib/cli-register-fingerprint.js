'use strict';

// Match the CLI stuck detector's ordered register fold without constructing
// an eight-element iterable every batch. Read live exports on every call:
// no register, facade, process or memory state is retained between batches.
function cliRegisterFingerprint(ex) {
  let fp = ex.get_eax() | 0;
  fp = (Math.imul(fp, 0x01000193) ^ (ex.get_ecx() | 0)) | 0;
  fp = (Math.imul(fp, 0x01000193) ^ (ex.get_edx() | 0)) | 0;
  fp = (Math.imul(fp, 0x01000193) ^ (ex.get_ebx() | 0)) | 0;
  fp = (Math.imul(fp, 0x01000193) ^ (ex.get_esi() | 0)) | 0;
  fp = (Math.imul(fp, 0x01000193) ^ (ex.get_edi() | 0)) | 0;
  fp = (Math.imul(fp, 0x01000193) ^ (ex.get_ebp() | 0)) | 0;
  return (Math.imul(fp, 0x01000193) ^ (ex.get_esp() | 0)) | 0;
}

module.exports = { cliRegisterFingerprint };

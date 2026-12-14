'use strict';
// tl;dr: the 07d µop program encoding as data: op -> name + operand kinds, and a
// decoder for an encoded program in a memory image. Used by the JIT study tools
// (uop-prog-dump-preload.cjs, uop-hot-review.js, uop-aot-jit.js).
//
// An encoded µop is its op word then one word per operand (07e $uc_encode_write).
// Operand kinds:
//   d  vreg written (absolute byte address)     a  vreg read (address)
//   m  vreg read AND written                    i  immediate
//   t  label (code address, a transfer)         x  deopt label (side exit stub)
//   w  window slot address                      e  guest EIP immediate
//   c  code immediate (x87/SSE sub-encoding)    p  site/program cache word
// Lengths match each $uop_fast arm's pc advance (07d); ops marked svc run in
// $uop_run. 81 JTBL is followed by n 62 GOTOs (its table).
const K = (name, kinds, extra) => Object.assign({ name, kinds }, extra || {});
const OPS = {
  0: K('EXIT', 'e', { exit: 1 }), 1: K('MOVI', 'di'), 2: K('MOV', 'da'),
  3: K('ADD', 'daa'), 4: K('SUB', 'daa'), 5: K('AND', 'daa'), 6: K('OR', 'daa'), 7: K('XOR', 'daa'),
  8: K('ADDI', 'dai'), 9: K('ANDI', 'dai'), 10: K('SHLI', 'dai'), 11: K('SHRI', 'dai'), 12: K('SARI', 'dai'),
  13: K('LD32', 'daiwx', { mem: 'ld', size: 4 }), 14: K('LD8U', 'daiwx', { mem: 'ld', size: 1 }),
  15: K('LD8UX', 'daaiwx', { mem: 'ld', size: 1 }), 16: K('LD16UX2', 'daaiwx', { mem: 'ld', size: 2 }),
  17: K('ST32', 'aaiwx', { mem: 'st', size: 4 }), 18: K('ST8', 'aaiwx', { mem: 'st', size: 1 }),
  19: K('ST16', 'aaiwx', { mem: 'st', size: 2 }), 20: K('MERGE8L', 'daa'),
  21: K('BNEZ', 'at', { br: 1 }), 22: K('BEQZ', 'at', { br: 1 }), 23: K('BNE', 'aat', { br: 1 }),
  24: K('BLTU', 'aat', { br: 1 }), 25: K('JMP', 't', { br: 1, jmp: 1 }),
  26: K('GUARD', 'waiiix', { svc: 1 }), 27: K('CLOCK', 'ix', { clock: 1 }), 28: K('REC', 'iaaai', { rec: 1 }),
  29: K('LD16U', 'daiwx', { mem: 'ld', size: 2 }), 30: K('BGEU', 'aat', { br: 1 }), 31: K('SAVECF', '', { svc: 1 }),
  32: K('LEA', 'daaii'),
  33: K('LDX32', 'daaiiwx', { mem: 'ld', size: 4 }), 34: K('LDX16U', 'daaiiwx', { mem: 'ld', size: 2 }),
  35: K('LDX16S', 'daaiiwx', { mem: 'ld', size: 2 }), 36: K('LDX8U', 'daaiiwx', { mem: 'ld', size: 1 }),
  37: K('LDX8S', 'daaiiwx', { mem: 'ld', size: 1 }),
  38: K('STX32', 'aaaiiwx', { mem: 'st', size: 4 }), 39: K('STX16', 'aaaiiwx', { mem: 'st', size: 2 }),
  40: K('STX8', 'aaaiiwx', { mem: 'st', size: 1 }),
  41: K('ORI', 'dai'), 42: K('XORI', 'dai'), 43: K('SHL', 'daa'), 44: K('SHR', 'daa'), 45: K('SAR', 'daa'),
  46: K('MUL', 'daa'), 47: K('SEXT8', 'da'), 48: K('SEXT16', 'da'), 49: K('MERGE16L', 'daa'), 50: K('MERGE8H', 'daa'),
  51: K('BEQ', 'aat', { br: 1 }), 52: K('BLT', 'aat', { br: 1 }), 53: K('BGE', 'aat', { br: 1 }), 54: K('SLTU', 'daa'),
  55: K('GETCF', 'd', {}), 56: K('RECF', 'iaaaia', { rec: 1 }), 57: K('BCC', 'it', { br: 1, svc: 1 }),
  58: K('CHK', 'x'), 59: K('MULOF', 'daa'), 60: K('EXTH', 'da'), 61: K('SLT', 'daa'), 62: K('GOTO', 't', { jmp: 1 }),
  63: K('EXITB', 'e', { exit: 1 }), 64: K('BNZL', 'at'), 65: K('SETSS', 'i', { rec: 1 }), 66: K('GETCC', 'di', { svc: 1 }),
  67: K('SPILL', 'aai', { svc: 1 }), 68: K('MULW', 'ddaai'), 69: K('SETMULF', 'iaa', { rec: 1 }), 70: K('DIVW', 'ddaaaix'),
  71: K('ICG', 'aiiex'),
  72: K('LDX64', 'daaiiwx', { mem: 'ld', size: 8, mmx: 1 }), 73: K('STX64', 'aaaiiwx', { mem: 'st', size: 8, mmx: 1 }),
  74: K('MXOP', 'idaa', { mmx: 1 }), 75: K('MXSHI', 'idai', { mmx: 1 }), 76: K('MXFROM32', 'da', { mmx: 1 }),
  77: K('MXTO32', 'da', { mmx: 1 }), 78: K('STRSTEP4', 'mm'),
  79: K('PPUSH', 'iia', { svc: 1 }), 80: K('PPOP', 'ia', { svc: 1 }), 81: K('JTBL', 'aix', { jtbl: 1 }),
  82: K('COPY', 'aaaiwwx', { bulk: 1 }), 83: K('FILL', 'aaaiwx', { bulk: 1 }), 84: K('WORK', 'i'),
  85: K('MCOPY', 'aaaiwwx', { bulk: 1 }), 86: K('EMMS', '', { mmx: 1 }), 87: K('PENTRY', 'ia', { svc: 1 }),
  88: K('X87M', 'caaiiwx', { x87: 1, svc: 1 }), 89: K('X87MS', 'caaiiwx', { x87: 1, svc: 1 }), 90: K('X87R', 'c', { x87: 1, svc: 1 }),
  91: K('XFLD32', 'caaiiwx', { x87: 1, mem: 'ld', size: 4 }), 92: K('XFLD64', 'caaiiwx', { x87: 1, mem: 'ld', size: 8 }),
  93: K('XFILD', 'caaiiwx', { x87: 1, mem: 'ld', size: 4 }), 94: K('XFST32', 'caaiiwx', { x87: 1, mem: 'st', size: 4 }),
  95: K('XFST64', 'caaiiwx', { x87: 1, mem: 'st', size: 8 }), 96: K('XFIST32', 'caaiiwx', { x87: 1, mem: 'st', size: 4 }),
  97: K('XFISTP64', 'caaiiwx', { x87: 1, mem: 'st', size: 8 }), 98: K('XARM32', 'caaiiwx', { x87: 1, mem: 'ld', size: 4 }),
  99: K('XARM64', 'caaiiwx', { x87: 1, mem: 'ld', size: 8 }), 100: K('XFLDCW', 'caaiiwx', { x87: 1, mem: 'ld', size: 2 }),
  101: K('XFNSTCW', 'caaiiwx', { x87: 1, mem: 'st', size: 2 }), 102: K('XFLDR', 'c', { x87: 1 }), 103: K('XFXCH', 'c', { x87: 1 }),
  104: K('XFSTR', 'c', { x87: 1 }), 105: K('XARR', 'ciiiiii', { x87: 1 }), 107: K('XFNSTSW', 'c', { x87: 1 }),
  108: K('SSER', 'ci', { sse: 1, svc: 1 }), 109: K('SSEM', 'caaiiwx', { sse: 1, svc: 1, mem: 'ld', size: 16 }),
  110: K('SSEMS', 'caaiiwx', { sse: 1, svc: 1, mem: 'st', size: 16 }), 111: K('SAHFI', '', { svc: 1 }),
  112: K('RETX', 'aixi', { ret: 1 }), 113: K('EXITR', 'a', { exit: 1, ret: 1 }),
  114: K('MXST32', 'aaaiiwx', { mem: 'st', size: 4, mmx: 1 }), 115: K('BSWAP', 'da'), 116: K('ROTF', 'aaa', { rec: 1 }),
  // 117/118 (--uop-opt 0x20000000 PPF): STX32 [ESP-4] / LDX32 [ESP] with the ESP step; ESP is the base
  117: K('PUSH32', 'amaiiwx', { mem: 'st', size: 4 }), 118: K('POP32', 'dmaiiwx', { mem: 'ld', size: 4 }),
  // 119 XPMEM: packed SSE1 memory loads, size (8 or 16) in the code word's top byte
  119: K('XPMEM', 'caaiiwx', { sse: 1, mem: 'ld', size: 16 }),
  120: K('XMOV', 'dd', { sse: 1 }), 121: K('XMOVSS', 'dd', { sse: 1 }), 122: K('XCVTSS2SD', 'dd', { sse: 1, svc: 1 }),
  123: K('XCVTPS2PD', 'dd', { sse: 1, svc: 1 }), 124: K('XCVTSD2SS', 'dd', { sse: 1, svc: 1 }), 125: K('XCVTPD2PS', 'dd', { sse: 1, svc: 1 }),
  126: K('XSDAR', 'ddi', { sse: 1, svc: 1 }), 127: K('XSSAR', 'ddi', { sse: 1 }), 128: K('XCOMISS', 'dd', { sse: 1, svc: 1 }),
  129: K('XCOMISD', 'dd', { sse: 1, svc: 1 }), 130: K('XCVTSI2SS', 'da', { sse: 1 }), 131: K('XCVTSI2SD', 'da', { sse: 1 }),
  132: K('XCVTTSS2SI', 'dd', { sse: 1, svc: 1 }), 133: K('XLOGIC', 'ddi', { sse: 1 }),
  134: K('XMOVSS_LD', 'caaiiwx', { sse: 1, mem: 'ld', size: 4 }), 135: K('XMOVSS_ST', 'caaiiwx', { sse: 1, mem: 'st', size: 4 }),
  136: K('XMOVSD_LD', 'caaiiwx', { sse: 1, mem: 'ld', size: 8 }), 137: K('XMOVSD_ST', 'caaiiwx', { sse: 1, mem: 'st', size: 8 }),
  138: K('XLD128', 'caaiiwx', { sse: 1, mem: 'ld', size: 16 }), 139: K('XST128', 'caaiiwx', { sse: 1, mem: 'st', size: 16 }),
  140: K('XSSARM', 'caaiiwx', { sse: 1, mem: 'ld', size: 4 }), 141: K('XCVTSS2SDM', 'caaiiwx', { sse: 1, svc: 1, mem: 'ld', size: 4 }),
  142: K('XMOVSD', 'dd', { sse: 1 }), 143: K('XSWSAHF', '', { x87: 1 }), 144: K('RECSUB', 'aaii', { rec: 1 }),
  145: K('RECADD', 'aaii', { rec: 1 }), 146: K('RECAND', 'aai', { rec: 1 }),
  147: K('XTAG', 'iia', { svc: 1 }), 148: K('EXITC', 'ep', { exit: 1, svc: 1 }), 149: K('ICHK', 'ax', { svc: 1 }),
  150: K('EXITI', 'aiepep', { exit: 1, svc: 1 }), 151: K('DFOLD', 'iiiax', { svc: 1 }),
  // 152-160 (--uop-opt2 0x1 CHKF): 58 CHK x fused into the charged branch after it, x last
  152: K('CJMP', 'tx', { br: 1, jmp: 1 }), 153: K('CBNEZ', 'atx', { br: 1 }), 154: K('CBEQZ', 'atx', { br: 1 }),
  155: K('CBNE', 'aatx', { br: 1 }), 156: K('CBLTU', 'aatx', { br: 1 }), 157: K('CBGEU', 'aatx', { br: 1 }),
  158: K('CBEQ', 'aatx', { br: 1 }), 159: K('CBLT', 'aatx', { br: 1 }), 160: K('CBGE', 'aatx', { br: 1 }),
};
for (const [k, v] of Object.entries(OPS)) { v.op = +k; v.len = 4 + 4 * v.kinds.length; }

// Decode the program whose code starts at `code` (header + 64) in DataView dv.
// Stops at the first constant / window word: the lowest address any operand of
// kind a/d/m points at inside [code, end) (constants follow the code), or `end`
// (the window slots), or an unknown op.
function decodeProgram(dv, code, end) {
  const out = [];
  let stop = end, pc = code;
  while (pc < stop) {
    const op = dv.getUint32(pc, true);
    const d = OPS[op];
    if (!d) { out.push({ pc, op, name: '?' + op, args: [], bad: 1 }); break; }
    const args = [];
    for (let j = 0; j < d.kinds.length; j++) {
      const v = dv.getUint32(pc + 4 + 4 * j, true);
      args.push(v);
      const k = d.kinds[j];
      if ((k === 'a' || k === 'd' || k === 'm') && v >= code && v < stop && v > pc) stop = v;
    }
    // 105 XARR: 07d advances 8 when code bit 24 is set, else 32
    const len = op === 105 && (args[0] & 0x1000000) ? 8 : d.len;
    out.push({ pc, op, name: d.name, args: len < d.len ? args.slice(0, (len - 4) >> 2) : args, d, len });
    pc += len;
  }
  return { uops: out, codeEnd: pc };
}

// Name a vreg address: guest reg, temp, constant (with its value) or other.
const REGS = ['EAX', 'ECX', 'EDX', 'EBX', 'ESP', 'EBP', 'ESI', 'EDI'];
function vregName(v, L, dv) {
  if (v >= L.regBase && v < L.regBase + 32 && !(v & 3)) return REGS[(v - L.regBase) >> 2];
  if (v >= L.temps && v < L.temps + 0x4000) return 't' + ((v - L.temps) >> 2);
  if (L.mmx && v >= L.mmx && v < L.mmx + 64) return 'mm' + ((v - L.mmx) >> 3);
  if (L.constLo !== undefined && v >= L.constLo && v < L.constHi && dv) return '#' + (dv.getInt32(v, true) >>> 0).toString(16);
  return '@' + v.toString(16);
}

function fmtUop(u, L, dv) {
  if (!u.d) return u.name;
  const parts = u.args.map((v, j) => {
    const k = u.d.kinds[j];
    if (k === 'a' || k === 'd' || k === 'm') return vregName(v, L, dv);
    if (k === 't' || k === 'x') return 'L' + ((v - L.code) >>> 0).toString(16);
    if (k === 'e') return 'eip=' + (v >>> 0).toString(16);
    if (k === 'w') return 'w' + (((v - L.wins) >> 4) | 0);
    return (v | 0) < 0 && (v | 0) > -65536 ? String(v | 0) : '0x' + (v >>> 0).toString(16);
  });
  return u.name + ' ' + parts.join(' ');
}

module.exports = { OPS, decodeProgram, vregName, fmtUop, REGS };

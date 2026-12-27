'use strict';

// Authored guest instructions test emulator dispatch compatibility. A DFOLD
// checkpoint can leave any executing program, even one containing no helper.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const f = require('./test-delphi-fold');

const at = f.DRV + 0x30000;
const cases = [
  {
    name: 'deferred carry across JMP',
    // mov eax,-1; add eax,1; jmp next; adc ebx,0; dec ecx; jnz head; ret
    bytes: [0xb8,255,255,255,255,0x83,0xc0,1,0xeb,0,0x83,0xd3,0,0x49,0x75,0xf0,0xc3],
    expected: { ebx: 1000 },
  },
  {
    name: 'overwritten flags at leader',
    // The XOR overwrites the incoming lazy record, which still belongs to
    // the guest if a quantum expires immediately before that instruction.
    bytes: [0xb8,255,255,255,255,0x83,0xc0,1,0xeb,0,0x31,0xc0,0x43,0x49,0x75,0xf0,0xc3],
    expected: { ebx: 1000 },
  },
];

function state(v) {
  const e = v.e;
  return {
    regs: f.REGS.map(r => e['get_' + r]()),
    eip: e.get_eip(), flags: e.uop_flags(),
    blocks: e.get_last_run_blocks(),
    stack: Buffer.from(v.mem.subarray(v.g2w(f.STACK - 128), v.g2w(f.STACK + 32))),
  };
}

async function main() {
  if (!fs.existsSync(f.EXE)) { console.log('SKIP: Spelunky original fixture absent'); process.exitCode = 77; return; }
  const image = f.peImage(f.EXE);
  let checks = 0;
  for (const c of cases) {
    for (const budget of [1, 2, 255, 256, 257, 511, 512, 513, 2001, 100000]) {
      const pair = await Promise.all([0, 1].map(() => f.delphiInstance(image, true, true)));
      for (const [i, v] of pair.entries()) {
        v.mem.set(c.bytes, v.g2w(at));
        v.e.set_uop(i);
        v.e.set_uop_opt(0x766ffdb7);
        if (i) {
          const pc = v.e.uop_compile(at);
          assert.ok(pc, c.name + ': compiles');
          v.e.uop_install(at, pc);
        }
        v.mem.fill(0xa7, v.g2w(f.STACK - 128), v.g2w(f.STACK + 32));
        for (const r of f.REGS) v.e['set_' + r](r === 'esp' ? f.STACK : 0);
        v.e.set_ecx(1000);
        new DataView(v.e.memory.buffer).setUint32(v.g2w(f.STACK), 0, true);
        v.e.set_eip(at);
        v.e.run(budget);
      }
      assert.deepEqual(state(pair[1]), state(pair[0]), `${c.name}: cut ${budget}`);
      if (pair[0].e.get_eip()) {
        for (const v of pair) v.e.run(100000);
        assert.deepEqual(state(pair[1]), state(pair[0]), `${c.name}: resume ${budget}`);
      }
      assert.equal(pair[1].e.get_eip(), 0, c.name + ': returns');
      for (const [r, value] of Object.entries(c.expected)) assert.equal(pair[1].e['get_' + r](), value);
      checks++;
    }
  }
  console.log(`PASS DFOLD dispatch checkpoints: ${checks} cuts/resumes, deferred and overwritten flag records`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });

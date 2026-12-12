'use strict';

// Cross-program links (compile.js `extern`, dos-loop.js CodeCache.externFor /
// dropProgs). A cached compile no longer decodes a block another live program
// of the same segment already holds: the edge is linked to that program's
// copy, and dropping that program zeroes the linked word again.
//
// The guest, generated per seed: a schedule of (address, byte) patches and
// calls through `call ax` to one of eight entry routines E0..E7. Each entry
// does a little of its own work and calls one or two of three shared routines
// S0..S2, so the first entry to run compiles a shared routine and every other
// entry links into it. The patches rewrite a shared routine's OPCODE byte
// (add/sub/xor/or/and of ax, which no operand repair absorbs), so the program
// holding it is dropped while other programs still link into it. A link left
// in place would run the old opcode and the sums would differ.
// Every configuration must write the same bytes: linking on (the default),
// off (TOYVM_LINK_PROGS=0) and --no-cache. The default must actually link and
// unlink.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RUN = path.join(__dirname, '..', 'tools', 'toyvm', 'run-dos.js');

function lcg(seed) {
  let s = seed >>> 0;
  return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) % n; };
}

const SUM = 0x5E0, FNAME = 0x5D0, SCHED = 0x800;
const OPS = [0x05, 0x2D, 0x35, 0x0D, 0x25];   // add/sub/xor/or/and ax, imm16

function build(seed, calls) {
  const b = Buffer.alloc(SCHED - 0x100 + calls * 8 + 64, 0x90);
  let pc = 0x100;
  const put = (...xs) => { for (const x of xs) b[pc++ - 0x100] = x & 0xFF; };
  const w = (x) => put(x, x >> 8);
  const at = (a) => { pc = a; };
  // --- main: run the schedule ------------------------------------------------
  at(0x100);
  put(0xBE); w(SCHED);                    // mov si, SCHED
  const loop = pc;
  put(0xAD);                              // lodsw
  put(0x3D); w(2);                        // cmp ax, 2
  put(0x72, 0x07);                        // jb special (+7)
  put(0x89, 0xC7);                        // mov di, ax
  put(0xAC);                              // lodsb
  put(0x88, 0x05);                        // mov [di], al
  put(0xEB, (loop - (pc + 2)) & 0xFF);    // jmp loop
  // special:
  put(0x85, 0xC0);                        // test ax, ax
  put(0x75, 0x17);                        // jnz done (+23)
  put(0xAD);                              // lodsw (entry)
  put(0x56);                              // push si
  put(0xFF, 0xD0);                        // call ax
  put(0x5E);                              // pop si
  put(0x01, 0x06); w(SUM);                // add [SUM], ax
  put(0x31, 0x1E); w(SUM + 2);            // xor [SUM+2], bx
  put(0x01, 0x16); w(SUM + 4);            // add [SUM+4], dx
  put(0x31, 0x2E); w(SUM + 6);            // xor [SUM+6], bp
  put(0xEB, (loop - (pc + 2)) & 0xFF);    // jmp loop
  // done:
  put(0xA3); w(SUM + 8);                  // mov [SUM+8], ax
  put(0x89, 0x1E); w(SUM + 10);           // mov [SUM+10], bx
  put(0xB4, 0x3C, 0x31, 0xC9, 0xBA); w(FNAME); put(0xCD, 0x21);   // create
  put(0x89, 0xC3);                                                // mov bx, ax
  put(0xB4, 0x40, 0xB9); w(0x20); put(0xBA); w(SUM); put(0xCD, 0x21);   // write
  put(0xB4, 0x3E, 0xCD, 0x21);                                    // close
  put(0xB8, 0x00, 0x4C, 0xCD, 0x21);                              // exit

  // --- S0..S2 at 0x300/0x340/0x380: patchable opcode, a loop, ret ------------
  const S = [0x300, 0x340, 0x380], sop = [];
  for (let k = 0; k < 3; k++) {
    at(S[k]);
    sop.push(pc); put(OPS[k]); w(0x1111 * (k + 1));       // op ax, imm16
    put(0xB9, 3, 0);                                      // mov cx, 3
    const top = pc;
    put(0x01, 0xC3);                                      // add bx, ax
    put(0xD1, 0xC2);                                      // rol dx, 1
    put(0x31, 0xDA);                                      // xor dx, bx
    put(0xE2, (top - (pc + 2)) & 0xFF);                   // loop top
    sop.push(pc); put(OPS[(k + 2) % 5]); w(0x0101 * (k + 3));   // op ax, imm16
    put(0xC3);                                            // ret
  }
  // --- E0..E7 at 0x400 + 0x20k: own work, call one or two shared routines ----
  const E = [];
  for (let k = 0; k < 8; k++) {
    at(0x400 + 0x20 * k); E.push(pc);
    put(0x05); w(k * 0x0123 + 1);                         // add ax, imm16
    const s1 = S[k % 3];
    put(0xE8); w(s1 - (pc + 2));                          // call s1
    put(0x01, 0xC5);                                      // add bp, ax
    if (k & 1) { const s2 = S[(k + 1) % 3]; put(0xE8); w(s2 - (pc + 2)); }   // call s2
    put(0x31, 0xD8);                                      // xor ax, bx
    put(0xC3);                                            // ret
  }
  at(FNAME); put(...Buffer.from('OUT.BIN\0'));
  at(SCHED);
  const r = lcg(seed);
  for (let i = 0; i < calls; i++) {
    // A patch now and then: rare enough that the shared routines stay cached
    // (VOLATILE_AFTER breaks promote a paragraph), often enough to drop them.
    if (r(6) === 0) { w(sop[r(sop.length)]); put(OPS[r(OPS.length)]); }
    w(0); w(E[r(E.length)]);
  }
  w(1);
  return b.subarray(0, pc - 0x100);
}

function run(dir, extra, env) {
  const saved = path.join(dir, `saved${extra.join('')}${env ? 'nolink' : ''}`);
  const report = execFileSync(process.execPath, [RUN, path.join(dir, 'LINK.COM'), `--file-root=${dir}`,
    '--guest-seconds=4', '--report', `--save-files=${saved}`, ...extra],
  { encoding: 'utf8', timeout: 120000, env: { ...process.env, ...(env || {}) } });
  const file = path.join(saved, 'out.bin');
  assert(fs.existsSync(file), `no OUT.BIN with ${extra.join(' ') || 'defaults'}:\n${report}`);
  return { out: fs.readFileSync(file), report };
}

const CONFIGS = [[[], null], [[], { TOYVM_LINK_PROGS: '0' }], [['--no-cache'], null], [['--no-volatile'], null]];
for (const seed of [1, 2, 3]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-link-'));
  try {
    fs.writeFileSync(path.join(dir, 'LINK.COM'), build(seed, 600));
    const res = CONFIGS.map(([extra, env]) => run(dir, extra, env));
    for (let i = 1; i < res.length; i++) {
      assert(res[i].out.equals(res[0].out),
        `seed ${seed}: ${CONFIGS[i][0].join(' ') || JSON.stringify(CONFIGS[i][1])} wrote different bytes than the default\n`
        + `default ${res[0].out.toString('hex')}\nother   ${res[i].out.toString('hex')}`);
    }
    const m = /, (\d+) cross-program links \((\d+) unlinked\)/.exec(res[0].report);
    assert(m, `seed ${seed}: the default linked nothing:\n${res[0].report}`);
    const [links, unlinks] = m.slice(1).map(Number);
    assert(unlinks > 0, `seed ${seed}: no link was ever undone (${links} links)`);
    assert(!/cross-program links/.test(res[1].report), `seed ${seed}: TOYVM_LINK_PROGS=0 still linked`);
    console.log(`PASS seed ${seed}: ${CONFIGS.length} configurations agree on ${res[0].out.length} bytes; `
      + `${links} cross-program links, ${unlinks} undone`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

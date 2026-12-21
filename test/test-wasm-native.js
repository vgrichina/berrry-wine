'use strict';
const assert = require('node:assert/strict');
const { parseV8Jitdump, disassemble, nameTable, COMBINED, DEFAULT_WASM } = require('../tools/wasm-native');
function dump(rows) {
  const header = Buffer.alloc(40); header.writeUInt32LE(0x4a695444); header.writeUInt32LE(40, 8);
  return Buffer.concat([header, ...rows.map(([name, code]) => {
    const text = Buffer.from(name + '\0'), b = Buffer.alloc(56);
    b.writeUInt32LE(b.length + text.length + code.length, 4);
    b.writeBigUInt64LE(BigInt(code.length), 40);
    return Buffer.concat([b, text, code]);
  })]);
}
const a = Buffer.from([0x90, 0xc3]), b = Buffer.from([0x55, 0x48, 0x89, 0xe5]);
const input = dump([['Builtin:RecordWriteSaveFP', a], ['JS:wasm-function[7]-7-turbofan', a], ['JS:uop_fast-1618-turbofan', b], ['JS:a-12-b-29-turbofan', a]]);
const got = parseV8Jitdump(input);
assert.deepEqual(got.segments, [[7, 0, 2], [1618, 2, 6], [29, 6, 8]]);
assert.deepEqual(got.code, Buffer.concat([a, b, a]));
assert.deepEqual(parseV8Jitdump(dump([['JS:wasm-function[4]', a]])).segments, [[4, 0, 2]]);
assert.throws(() => parseV8Jitdump(dump([['JS:wasm-function[7]-8-turbofan', a]])), /conflicting/);
assert.throws(() => parseV8Jitdump(dump([['JS:x-7-turbofan', a], ['JS:y-7-turbofan', b]])), /duplicate/);
for (const length of [0, 39, 41, input.length - 1]) assert.throws(() => parseV8Jitdump(input.subarray(0, length)), /header|record|extent/);
const bad = Buffer.from(input); bad.writeBigUInt64LE(999999n, 80);
assert.throws(() => parseV8Jitdump(bad), /extent/);
console.log('PASS wasm-native named/unnamed V8 code, exact index/byte extents, malformed and duplicate controls');

// Exercise the real CLI and child process boundary without compiling a module.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasm-native-test-'));
const failures = [];
try {
  fs.writeFileSync(path.join(dir, 'tiny.wasm'), Buffer.from('0061736d01000000010401600000030201000a040102000b', 'hex'));
  fs.writeFileSync(path.join(dir, 'tiny.wat'), '(module\n (func $tiny)\n)\n');
  const stub = path.join(dir, 'shell');
  fs.writeFileSync(stub, `#!${process.execPath}
const fs = require('node:fs');
if (process.env.ENGINE_MARKER) fs.writeFileSync(process.env.ENGINE_MARKER, 'called');
if (process.env.FAIL_CHILD) { console.error('authored child failure'); process.exit(7); }
if (process.env.SIGNAL_CHILD) process.kill(process.pid, 'SIGTERM');
if (process.argv.includes('--perf-prof')) {
  if (!process.env.NO_DUMP) fs.writeFileSync('jit-123.dump', Buffer.from(process.env.DUMP, 'base64'));
} else {
  const script = fs.readFileSync(process.argv.at(-1), 'utf8');
  const out = JSON.parse(script.match(/writeTypedArrayToFile\\(("(?:[^"\\\\]|\\\\.)*")/)[1]);
  fs.writeFileSync(out, process.env.NATIVE_CODE ? Buffer.from(process.env.NATIVE_CODE, 'base64') : Buffer.from([0x90, 0xc3]));
  console.log('JSON' + process.env.SEGMENTS);
}
`, { mode: 0o755 });
  const objdump = path.join(dir, 'objdump');
  fs.writeFileSync(objdump, `#!${process.execPath}
if (process.env.FAIL_OBJDUMP) process.exit(9);
console.log(process.env.DISASM);
`, { mode: 0o755 });
  function run(label, args, env, success, defaults = true, tool = 'wasm-native.js') {
    const r = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/' + tool),
      '--wasm=' + path.join(dir, 'tiny.wasm'),
      ...(defaults ? ['--wat=' + path.join(dir, 'tiny.wat'), '--index=0'] : []), ...args], {
      encoding: 'utf8', timeout: 5000,
      env: { ...process.env, TMPDIR: dir, SM: stub, D8: stub, OBJDUMP: objdump,
        SEGMENTS: '[[0,0,2]]', DUMP: dump([['JS:tiny-0-turbofan', a]]).toString('base64'),
        DISASM: '   0:\t90\tnop\n   1:\tc3\tret', ...env },
    });
    const passed = !r.error && (success ? r.status === 0 : r.status !== 0);
    console.log(JSON.stringify({ label, expectedSuccess: success, status: r.status, passed,
      stdout: r.stdout, stderr: r.stderr }));
    if (!passed) failures.push(label);
    return r;
  }
  // Help and an absent selector must not start a shell or keep a native image.
  // The authored shell records every invocation; these controls need no JIT.
  for (const engine of ['sm', 'v8']) {
    for (const help of ['--help', '-h', null]) {
      const label = `${engine}-${help || 'missing-selector'}`;
      const marker = path.join(dir, label + '.engine');
      const out = path.join(dir, label + '.bin');
      const r = run(label, ['--engine=' + engine, '--out=' + out,
        ...(help ? [help] : [])], { ENGINE_MARKER: marker }, !!help, false);
      assert.equal(fs.existsSync(marker), false, label + ': must not invoke an engine');
      assert.equal(fs.existsSync(out), false, label + ': must not write native code');
      if (help) {
        assert.equal(r.status, 0);
        assert.match(r.stdout, /^Usage:.*wasm-native\.js/m);
        assert.equal(r.stderr, '');
      } else {
        assert.notEqual(r.status, 0);
        assert.match(r.stderr, /give --func=.*--index=.*--top=/);
      }
    }
  }
  // Help also works without a build, valid engine options, or installed tools.
  const missing = path.join(dir, 'missing');
  const help = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/wasm-native.js'),
    '--help', '--engine=missing', '--tier=missing', '--wasm=' + missing,
    '--wat=' + missing, '--out=' + path.join(dir, 'help-output.bin')], {
    encoding: 'utf8', timeout: 5000,
    env: { ...process.env, SM: missing, D8: missing, OBJDUMP: missing },
  });
  assert.ifError(help.error);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^Usage:.*wasm-native\.js/m);
  assert.equal(help.stderr, '');
  assert.equal(fs.existsSync(path.join(dir, 'help-output.bin')), false);
  console.log('PASS help and missing-selector CLI controls without native extraction');

  // Observe the actual CLI after it exits: process.exit inside main's try
  // skips finally, whereas returning with exitCode set must retire its bin.
  // Both engines emit authored bytes; no JIT or process.exit override is used.
  for (const engine of ['sm', 'v8']) {
    for (const keep of [false, true]) {
      for (const [label, selector, env, error] of [
        ['unknown function', '--func=$missing', {}, /\$missing is not a function/],
        ['missing segment', '--index=99', {}, /#99 \(\?\) has no .* code/],
        ['success', '--index=0', {}, null],
        ['top', '--top=1', {}, null],
        ['objdump failure', '--index=0', { FAIL_OBJDUMP: '1' }, /Command failed/],
      ]) {
        const out = path.join(dir, `${engine}-${label.replaceAll(' ', '-')}.bin`);
        const r = run(`${engine} ${label} ${keep ? 'retained' : 'temporary'}`,
          ['--engine=' + engine, '--wat=' + path.join(dir, 'tiny.wat'), selector,
            ...(keep ? ['--out=' + out] : [])], env, !error, false);
        assert.equal(r.error, undefined, 'CLI must complete without a spawn error');
        assert.equal(r.signal, null, 'CLI must exit normally');
        assert.equal(r.status, error ? 1 : 0);
        assert.match(r.stdout, /1 functions,/, 'must reach successful extraction');
        if (error) assert.match(r.stderr, error);
        else assert.equal(r.stderr, '');
        const bin = keep ? out : path.join(dir, `wasm-native-${r.pid}.bin`);
        assert.equal(fs.existsSync(bin), keep, `${engine} ${label}: native bin lifetime`);
        if (keep) {
          assert.deepEqual(fs.readFileSync(bin), a, 'retain the requested native bytes');
          fs.unlinkSync(bin);
        }
      }
    }
  }
  console.log('PASS 20 native CLI temporary-cleanup and explicit-output controls');

  run('SM valid', [], {}, true);
  run('SM baseline valid', ['--tier=baseline'], {}, true);
  run('V8 valid', ['--engine=v8'], {}, true);
  run('V8 explicit TurboFan valid', ['--engine=v8', '--tier=turbofan'], {}, true);
  run('unknown engine', ['--engine=missing'], {}, false);
  run('invalid SM tier', ['--tier=typo'], {}, false);
  run('conflicting V8 tier', ['--engine=v8', '--tier=baseline'], {}, false);
  run('SM unavailable', [], { SM: path.join(dir, 'missing') }, false);
  run('V8 unavailable', ['--engine=v8'], { D8: path.join(dir, 'missing') }, false);
  for (const engine of ['sm', 'v8']) {
    run(engine + ' child nonzero', ['--engine=' + engine], { FAIL_CHILD: '1' }, false);
    run(engine + ' child signal', ['--engine=' + engine], { SIGNAL_CHILD: '1' }, false);
    run(engine + ' objdump nonzero', ['--engine=' + engine], { FAIL_OBJDUMP: '1' }, false);
    run(engine + ' objdump unavailable', ['--engine=' + engine], { OBJDUMP: path.join(dir, 'missing') }, false);
    run(engine + ' empty disassembly', ['--engine=' + engine], { DISASM: 'file format binary' }, false);
    run(engine + ' wrong-address disassembly', ['--engine=' + engine], { DISASM: '  ff:\t90\tnop' }, false);
  }
  run('V8 missing dump', ['--engine=v8'], { NO_DUMP: '1' }, false);
  run('V8 Liftoff mislabeled TurboFan', ['--engine=v8'], { DUMP: dump([['JS:tiny-0-liftoff', a]]).toString('base64') }, false);
  run('V8 empty top', ['--engine=v8', '--top=1'], { DUMP: dump([]).toString('base64') }, false);
  run('SM empty top', ['--top=1'], { SEGMENTS: '[]' }, false);
  run('SM out of bounds', [], { SEGMENTS: '[[0,10,20]]' }, false);
  run('SM zero extent', [], { SEGMENTS: '[[0,0,0]]' }, false);
  run('SM duplicate indices', [], { SEGMENTS: '[[0,0,1],[0,1,2]]' }, false);
  run('SM malformed JSON', [], { SEGMENTS: '{' }, false);

  // Authored alternate module: a function import shifts $tiny from #0 to #1.
  // Never borrow names from the checkout, even when the numeric index exists.
  fs.writeFileSync(path.join(dir, 'tiny.wasm'), Buffer.from(
    '0061736d01000000010401600000020c0104686f737403706164000003030200000a070202000b02000b', 'hex'));
  fs.writeFileSync(path.join(dir, 'tiny.wat'),
    '(module\n (import "host" "pad" (func $pad))\n (func $tiny)\n (func $other)\n)\n');
  assert.equal(nameTable(path.join(dir, 'tiny.wat'), path.join(dir, 'tiny.wasm')).byName.get('$tiny'), 1);
  assert.equal(nameTable(undefined, path.join(dir, 'tiny.wasm')).byIndex.size, 0);
  // Keep the existing default-build API and explicit-WAT API compatible.
  if (fs.existsSync(COMBINED)) {
    assert.deepEqual(nameTable(), nameTable(COMBINED, DEFAULT_WASM));
  }
  for (const engine of ['sm', 'v8']) {
    const env = { SEGMENTS: '[[1,0,1],[2,1,2]]',
      DUMP: dump([['JS:tiny-1-turbofan', Buffer.from([0x90])],
        ['JS:other-2-turbofan', Buffer.from([0xc3])]]).toString('base64'),
      DISASM: '   0:\t90\tcall 0x1\n   1:\tc3\tret' };
    const args = ['--engine=' + engine];
    const numeric = run(engine + ' alternate implicit numeric', [...args, '--index=1'], env, true, false);
    assert.match(numeric.stdout, /#1 \(unnamed\)/);
    assert.match(numeric.stdout, /; #2/);
    assert.doesNotMatch(numeric.stdout, /\$[a-z_]/i);
    const top = run(engine + ' alternate implicit top', [...args, '--top=2'], env, true, false);
    assert.match(top.stdout, /\(unnamed\)/);
    assert.doesNotMatch(top.stdout, /\$[a-z_]/i);
    const marker = path.join(dir, 'engine-marker-' + engine);
    const refused = run(engine + ' alternate implicit name rejects',
      [...args, '--func=$host_log_i32'], { ...env, ENGINE_MARKER: marker }, false, false);
    assert.match(refused.stderr, /requires explicit --wat/);
    assert.equal(fs.existsSync(marker), false, 'reject before calling an engine');
    const explicit = run(engine + ' alternate explicit WAT name',
      [...args, '--wat=' + path.join(dir, 'tiny.wat'), '--func=$tiny'], env, true, false);
    assert.match(explicit.stdout, /#1 \$tiny/);
    assert.match(explicit.stdout, /; \$other/);
    const indexed = run(engine + ' alternate explicit WAT index',
      [...args, '--wat=' + path.join(dir, 'tiny.wat'), '--index=1'], env, true, false);
    assert.match(indexed.stdout, /#1 \$tiny/);
  }
  // An older build named from its own WAT. The compiler generated #1, which
  // the text walk cannot see: the walk says $tiny is #1, the module (and the
  // build's watx-facts.json beside its combined.wat) say #2. Names must come
  // from that build's facts, never from the walk or this checkout's build/.
  // (Reported: $d3d_software_write_quad resolved to #9511, not #9940.)
  {
    const tinyBytes = fs.readFileSync(path.join(dir, 'tiny.wasm'));
    const old = path.join(dir, 'old-build');
    fs.mkdirSync(old);
    fs.writeFileSync(path.join(dir, 'tiny.wasm'), Buffer.from('0061736d01000000' + '010401600000' +
      '020c0104686f7374037061640000' + '030403000000' + '0708010474696e790002' +
      '0a0a03020' + '00b02000b02000b', 'hex'));
    assert.equal(WebAssembly.validate(fs.readFileSync(path.join(dir, 'tiny.wasm'))), true);
    fs.writeFileSync(path.join(old, 'combined.wat'),
      '(module\n (import "host" "pad" (func $pad))\n (gen)\n (func $tiny)\n (func $other)\n)\n');
    const factsJson = idx => JSON.stringify({ module: {
      imports: [{ kind: 'func', module: 'host', name: 'pad', target: '$pad', index: 0 }],
      functions: [{ name: '$__anonymous_0', index: 1 }, { name: '$tiny', index: 2 }, { name: '$other', index: 3 }],
      exports: [{ name: 'tiny', kind: 'func', index: idx, target: '$tiny' }] } });
    fs.writeFileSync(path.join(old, 'watx-facts.json'), factsJson(2));
    const oldWat = path.join(old, 'combined.wat');
    assert.equal(nameTable(oldWat, path.join(dir, 'tiny.wasm')).byName.get('$tiny'), 2);
    for (const engine of ['sm', 'v8']) {
      const env = { SEGMENTS: '[[2,0,1],[3,1,2]]',
        DUMP: dump([['JS:tiny-2-turbofan', Buffer.from([0x90])],
          ['JS:other-3-turbofan', Buffer.from([0xc3])]]).toString('base64'),
        DISASM: '   0:\t90\tcall 0x1\n   1:\tc3\tret' };
      const named = run(engine + ' older build named from its own facts',
        ['--engine=' + engine, '--wat=' + oldWat, '--func=$tiny'], env, true, false);
      assert.match(named.stdout, /#2 \$tiny/);
      assert.match(named.stdout, /; \$other/);
      // A WAT/facts that does not describe the module is refused, not guessed.
      const walked = run(engine + ' walk that cannot see generated functions refused',
        ['--engine=' + engine, '--wat=' + path.join(dir, 'tiny.wat'), '--func=$tiny'], env, false, false);
      assert.match(walked.stderr, /does not name/);
    }
    fs.writeFileSync(path.join(old, 'watx-facts.json'), factsJson(3));
    assert.throws(() => nameTable(oldWat, path.join(dir, 'tiny.wasm')), /export tiny is #3 there and #2/);
    if (fs.existsSync(COMBINED)) {
      assert.throws(() => nameTable(COMBINED, path.join(dir, 'tiny.wasm')), /does not name/);
    }
    fs.writeFileSync(path.join(dir, 'tiny.wasm'), tinyBytes);
    console.log('PASS older-build naming from its own facts; mismatched WAT/facts refused');
  }
  const census = run('census alternate implicit name rejects', ['--funcs=$tiny'], {}, false, false, 'indirect-census.js');
  assert.match(census.stderr, /requires explicit --wat/);
  const explicitCensus = run('census alternate explicit WAT',
    ['--wat=' + path.join(dir, 'tiny.wat'), '--funcs=$tiny'], { SEGMENTS: '[[1,0,2]]' }, true, false, 'indirect-census.js');
  assert.match(explicitCensus.stdout, /\$tiny/);
  // The disassembler may return a complete blob despite requested bounds.
  // Exercise the real census CLI: all attribution and lookback must use only
  // [16,32), including a branch at begin and excluding a branch at end.
  assert.equal(WebAssembly.validate(fs.readFileSync(path.join(dir, 'tiny.wasm'))), true);
  fs.writeFileSync(path.join(dir, 'tiny.wat'),
    '(module\n (import "host" "pad" (func $pad))\n (func $tiny)\n (func $get_reg)\n)\n');
  const extentEnv = { SEGMENTS: '[[1,16,32],[2,32,48]]',
    NATIVE_CODE: Buffer.alloc(48, 0x90).toString('base64') };
  function censusExtent(label, disasm, success = true, extra = {}) {
    return run('census extent ' + label,
      ['--wat=' + path.join(dir, 'tiny.wat'), '--funcs=$tiny', '--json'],
      { ...extentEnv, DISASM: disasm, ...extra }, success, false, 'indirect-census.js');
  }
  const line = (addr, text) => ` ${addr.toString(16)}:\t90\t${text}`;
  const inside = [line(16, 'jmp *%rax'), line(18, 'call *%rbx'),
    line(20, 'cmp $0x4,%ecx'), line(22, 'jmp *(%rax,%rcx,8)'),
    line(24, 'call 0x20'), line(31, 'ret')];
  const outside = [line(0, 'call 0x20'), line(2, 'call *%rdx'),
    line(4, 'jmp *%rdx'), line(32, 'jmp *%rdx'), line(34, 'call 0x20')];
  const mixed = JSON.parse(censusExtent('mixed x86',
    [...outside.slice(0, 3), ...inside, ...outside.slice(3)].join('\n')).stdout)[0];
  assert.deepEqual(mixed, { fn: '$tiny', index: 1, bytes: 16, instrs: 6,
    calls: ['$get_reg'], accessorCalls: ['$get_reg'], table: 1, tailrec: 0,
    icall: 1, itail: 1, sites: [{ off: 0, kind: 'itail' },
      { off: 2, kind: 'icall' }, { off: 6, kind: 'table', arms: null }] });
  assert.deepEqual(JSON.parse(censusExtent('inside only', inside.join('\n')).stdout)[0], mixed);
  const arm = JSON.parse(censusExtent('arm lookback isolation', [
    line(4, 'adr x17,0x0'), line(8, 'cmp w9,#0x7'),
    line(12, 'ldr x16,[x1,x2,lsl #3]'), line(16, 'br x8'),
    line(20, 'cmp w9,#0x3'), line(24, 'ldr x16,[x1,x2,lsl #3]'),
    line(28, 'br x16'), line(32, 'blr x0')].join('\n')).stdout)[0];
  assert.deepEqual(arm.sites, [{ off: 0, kind: 'itail' }, { off: 12, kind: 'table', arms: null }]);
  assert.equal(arm.instrs, 4);
  const noBounds = JSON.parse(censusExtent('outside bounds check cannot supply arms', [
    line(12, 'cmp $0x9,%ecx'), line(16, 'jmp *(%rax,%rcx,8)'),
    line(32, 'jmp *(%rax,%rcx,8)')].join('\n')).stdout)[0];
  assert.deepEqual(noBounds.sites, [{ off: 0, kind: 'table', arms: null }]);
  assert.equal(noBounds.instrs, 1);
  const trampoline = JSON.parse(censusExtent('inside static trampoline retained', [
    line(16, 'adr x17,0x0'), line(20, 'br x17'), line(32, 'br x17')].join('\n')).stdout)[0];
  assert.deepEqual(trampoline.sites, [{ off: 4, kind: 'tailrec' }]);
  assert.equal(trampoline.tailrec, 1);
  const malformedMixed = JSON.parse(censusExtent('malformed lines ignored beside valid extent',
    inside.join('\n') + '\n  gg:\t90\tjmp *%rax\n  10oops:\t90\tcall 0x20').stdout)[0];
  assert.deepEqual(malformedMixed, mixed);
  const zero = JSON.parse(censusExtent('valid zero indirect branches',
    [line(0, 'jmp *%rax'), line(16, 'nop'), line(31, 'ret'), line(32, 'call *%rax')].join('\n')).stdout)[0];
  assert.equal(zero.instrs, 2);
  assert.deepEqual(zero.sites, []);
  for (const key of ['table', 'tailrec', 'icall', 'itail']) assert.equal(zero[key], 0);
  assert.deepEqual(zero.calls, []);
  assert.deepEqual(zero.accessorCalls, []);
  for (const [label, text] of [
    ['outside only', outside.join('\n')], ['end boundary only', line(32, 'jmp *%rax')],
    ['empty', ''], ['malformed addresses', '  gg:\t90\tjmp *%rax\n  10oops:\t90\tcall *%rax'],
  ]) {
    const refused = censusExtent(label, text, false);
    assert.match(refused.stderr, /no instruction lines in the requested code extent/);
  }
  for (const segments of ['[[1,32,16]]', '[[1,16,16]]', '[[1,16,64]]', '[[1,16.5,32]]']) {
    const refused = censusExtent('malformed extent ' + segments, inside.join('\n'), false, { SEGMENTS: segments });
    assert.match(refused.stderr, /invalid\/duplicate native function segment or code extent/);
  }
  // Provenance controls run through extraction, objdump and the real census
  // CLI, using only authored text/bytes. No real engine is invoked.
  const provenanceCases = [
    ['direct adr', ['adr x17,0x100', 'br x17'], 'tailrec'],
    ['Ion patch trampoline', ['adr x17,0x100', 'ldur x16,[x17,#4]', 'add x17,x17,x16', 'br x17'], 'tailrec'],
    ['Ion hexadecimal offset', ['adr x17,0x100', 'ldur x16, [x17, #0x4]', 'add x17, x17, x16', 'br x17'], 'tailrec'],
    ['Ion unrelated writes', ['adr x17,0x100', 'mov x0,x1', 'ldur x16,[x17,#4]', 'add x2,x2,#8', 'add x17,x17,x16', 'mov w16,w0', 'br x17'], 'tailrec'],
    ['Ion machine word prefix', ['10000011 adr x17,0x100', 'f8404230 ldur x16,[x17,#4]', '8b100231 add x17,x17,x16', 'd61f0220 br x17'], 'tailrec'],
    ['unrelated adr', ['adr x17,0x100', 'br x8'], 'itail'],
    ['overwritten adr', ['adr x17,0x100', 'mov x17,x8', 'br x17'], 'itail'],
    ['32-bit adr clobber', ['adr x17,0x100', 'mov w17,w8', 'br x17'], 'itail'],
    ['unknown adr operation', ['adr x17,0x100', 'mystery x0,x1', 'br x17'], 'itail'],
    ['arbitrary adr arithmetic', ['adr x17,0x100', 'add x17,x17,x8', 'br x17'], 'itail'],
    ['wrong patch base', ['adr x17,0x100', 'ldur x16,[x8,#4]', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['wrong patch offset', ['adr x17,0x100', 'ldur x16,[x17,#8]', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['patch clobber', ['adr x17,0x100', 'ldur x16,[x17,#4]', 'mov w16,w8', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['base clobber', ['adr x17,0x100', 'ldur x16,[x17,#4]', 'mov x17,x8', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['computed target clobber', ['adr x17,0x100', 'ldur x16,[x17,#4]', 'add x17,x17,x16', 'mov w17,w8', 'br x17'], 'itail'],
    ['Ion transfer before patch load', ['adr x17,0x100', 'bl 0x20', 'ldur x16,[x17,#4]', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['Ion transfer before add', ['adr x17,0x100', 'ldur x16,[x17,#4]', 'b.eq 0x20', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['patch before base', ['ldur x16,[x17,#4]', 'adr x17,0x100', 'add x17,x17,x16', 'br x17'], 'itail'],
    ['matching table', ['cmp w9,#0x7', 'ldr x16,[x1,x9,lsl #3]', 'br x16'], 'table'],
    ['other table register', ['ldr x8,[x1,x9,lsl #3]', 'br x8'], 'table'],
    ['mismatched table', ['ldr x16,[x1,x9,lsl #3]', 'br x8'], 'itail'],
    ['table target clobber', ['ldr x16,[x1,x9,lsl #3]', 'mov x16,x8', 'br x16'], 'itail'],
    ['table target 32-bit clobber', ['ldr x16,[x1,x9,lsl #3]', 'add w16,w16,w8', 'br x16'], 'itail'],
    ['pair second destination clobber', ['ldr x16,[x1,x9,lsl #3]', 'ldp x0,x16,[sp]', 'br x16'], 'itail'],
    ['load writeback clobber', ['ldr x16,[x1,x9,lsl #3]', 'ldr x0,[x16],#8', 'br x16'], 'itail'],
    ['pre-index writeback clobber', ['adr x17,0x100', 'ldr x0,[x17,#8]!', 'br x17'], 'itail'],
    ['unrelated pair destinations', ['ldr x16,[x1,x9,lsl #3]', 'ldp x0,x1,[sp]', 'br x16'], 'table'],
    ['unknown table operation', ['ldr x16,[x1,x9,lsl #3]', 'mystery x0,x1', 'br x16'], 'itail'],
    ['wrong table stride', ['ldr x16,[x1,x9,lsl #2]', 'br x16'], 'itail'],
    ['unrelated load after adr', ['adr x17,0x100', 'ldr x16,[x1,x9,lsl #3]', 'br x17'], 'tailrec'],
    ['unrelated adr before table', ['adr x17,0x100', 'ldr x16,[x1,x9,lsl #3]', 'br x16'], 'table'],
    ['unrelated writes', ['ldr x16,[x1,x9,lsl #3]', 'mov w0,w1', 'add x2,x2,#8', 'nop', 'br x16'], 'table'],
    ['window boundary', ['adr x17,0x100', ...Array(7).fill('nop'), 'br x17'], 'tailrec'],
    ['outside window', ['adr x17,0x100', ...Array(8).fill('nop'), 'br x17'], 'itail'],
    ['indirect call', ['adr x17,0x100', 'blr x17'], 'icall'],
  ];
  for (const transfer of ['b 0x10', 'b.eq 0x10', 'cbz x0,0x10', 'tbnz w0,#1,0x10',
    'bl 0x10', 'blr x0', 'br x0', 'ret']) {
    provenanceCases.push(['adr across ' + transfer, ['adr x17,0x100', transfer, 'br x17'], 'itail']);
    provenanceCases.push(['table across ' + transfer, ['ldr x16,[x1,x9,lsl #3]', transfer, 'br x16'], 'itail']);
  }
  const provenanceFailures = [];
  for (const [label, instructions, kind] of provenanceCases) {
    const r = run('census provenance ' + label,
      ['--wat=' + path.join(dir, 'tiny.wat'), '--funcs=$tiny', '--json'],
      { SEGMENTS: '[[1,0,64]]', NATIVE_CODE: Buffer.alloc(64).toString('base64'),
        DISASM: instructions.map((text, i) => line(i * 4, text)).join('\n') },
      true, false, 'indirect-census.js');
    const row = JSON.parse(r.stdout)[0];
    const last = row.sites.at(-1);
    if (last?.kind !== kind || last?.off !== (instructions.length - 1) * 4) {
      provenanceFailures.push({ label, expected: kind, actual: last });
    }
    if (label === 'matching table') assert.equal(last.arms, null, 'no bounds branch');
    if (kind === 'itail') {
      // The final unsupported branch must remain in the data-dependent sum.
      if (row.table + row.icall + row.itail < 1) provenanceFailures.push({ label, lostDataDependent: true });
    }
  }
  assert.deepEqual(provenanceFailures, [], 'ARM64 provenance CLI controls');
  console.log(`PASS ${provenanceCases.length} ARM64 provenance CLI controls`);
  // Bounds metadata is separate from recognizing a table site. Exercise the
  // actual CLI with both architectures; unsupported proofs keep arms=null.
  const boundCases = [];
  const armTable = ['ldr x16,[x1,x9,lsl #3]', 'br x16'];
  const x86Table = ['jmp *(%rax,%rcx,8)'];
  const addBound = (label, instructions, arms) => boundCases.push([label, instructions, arms]);
  for (const [arch, table, cmp, guard, inclusive, other] of [
    ['ARM64', armTable, 'cmp x9,#0x7', 'b.hs 0x80', 'b.hi 0x80', 'cmp x2,#0x2'],
    ['x86', x86Table, 'cmp $0x7,%rcx', 'jae 0x80', 'ja 0x80', 'cmp $0x2,%rdx'],
  ]) {
    addBound(arch + ' exclusive', [cmp, guard, ...table], 7);
    addBound(arch + ' inclusive', [cmp, inclusive, ...table], 8);
    addBound(arch + ' missing compare', [guard, ...table], null);
    addBound(arch + ' missing guard', [cmp, ...table], null);
    addBound(arch + ' absent bound', table, null);
    addBound(arch + ' unrelated compare', [other, guard, ...table], null);
    addBound(arch + ' nearer unrelated compare', [cmp, guard, other, ...table], 7);
    addBound(arch + ' flags clobbered', [cmp, other, guard, ...table], null);
    addBound(arch + ' wrong guard condition', [cmp, arch === 'ARM64' ? 'b.eq 0x80' : 'je 0x80', ...table], null);
    addBound(arch + ' backwards guard', [cmp, arch === 'ARM64' ? 'b.hs 0x0' : 'jae 0x0', ...table], null);
    addBound(arch + ' guard enters table', [cmp, arch === 'ARM64' ? 'b.hs 0xc' : 'jae 0x8', ...table], null);
    addBound(arch + ' symbolic guard', [cmp, arch === 'ARM64' ? 'b.hs default' : 'jae default', ...table], null);
    addBound(arch + ' zero exclusive', [cmp.replace('0x7', '0x0'), guard, ...table], 0);
    addBound(arch + ' zero inclusive', [cmp.replace('0x7', '0x0'), inclusive, ...table], 1);
    addBound(arch + ' decimal bound', [cmp.replace('0x7', '11'), guard, ...table], 11);
    addBound(arch + ' unknown operation', [cmp, guard, 'mystery', ...table], null);
    addBound(arch + ' window edge', [cmp, guard, ...Array(arch === 'ARM64' ? 5 : 6).fill('nop'), ...table], 7);
    addBound(arch + ' outside window', [cmp, guard, ...Array(arch === 'ARM64' ? 6 : 7).fill('nop'), ...table], null);
    // Put these before the table load so the existing ARM target-provenance
    // classifier still recognizes the final site as a table.
    for (const text of arch === 'ARM64'
      ? ['mov x9,x0', 'mov w9,w0', 'ldp x0,x9,[sp]', 'ldr x0,[x9],#8',
        'b 0x80', 'b.eq 0x80', 'bl 0x80', 'blr x0', 'ret']
      : ['mov %rdx,%rcx', 'mov %edx,%ecx', 'mov %dx,%cx', 'mov %dl,%cl',
        'xchg %rcx,%rdx', 'add $1,%rcx', 'jmp 0x80', 'je 0x80', 'call 0x80', 'ret']) {
      addBound(arch + ' interrupted by ' + text, [cmp, guard, text, ...table], null);
    }
  }
  for (const [label, instructions, arms] of [
    ['ARM64 narrow unproved', ['cmp w9,#0x7', 'b.hs 0x80', ...armTable], null],
    ['ARM64 narrow zero extended', ['mov w9,w0', 'cmp w9,#0x7', 'b.hs 0x80', ...armTable], 7],
    ['ARM64 narrow signed branch', ['mov w9,w0', 'cmp w9,#0x7', 'b.ge 0x80', ...armTable], null],
    ['ARM64 narrow byte prefix', ['2a0003e9 mov w9,w0', '71001d3f cmp w9,#0x7', '54000062 b.hs 0x80', ...armTable], 7],
    ['ARM64 full width after narrow definition', ['mov w9,w0', 'cmp x9,#0x7', 'b.hi 0x80', ...armTable], 8],
    ['ARM64 post-load index write harmless', ['cmp x9,#0x7', 'b.hs 0x80', armTable[0], 'mov x9,x0', 'br x16'], 7],
    ['ARM64 post-load target equals index', ['cmp x9,#0x7', 'b.hs 0x80', 'ldr x9,[x1,x9,lsl #3]', 'br x9'], 7],
    ['ARM64 different base setup', ['cmp x9,#0x7', 'b.hs 0x80', 'adr x1,0x100', ...armTable], 7],
    ['ARM64 flags arithmetic', ['cmp x9,#0x7', 'adds x0,x0,#1', 'b.hs 0x80', ...armTable], null],
    ['ARM64 width mismatch', ['mov x9,x0', 'cmp w9,#0x7', 'b.hs 0x80', ...armTable], null],
    ['ARM64 huge bound', ['cmp x9,#0xffffffffffffffff', 'b.hi 0x80', ...armTable], null],
    ['x86 narrow unproved', ['cmp $0x7,%ecx', 'jae 0x80', ...x86Table], null],
    ['x86 narrow zero extended', ['mov %edx,%ecx', 'cmp $0x7,%ecx', 'jae 0x80', ...x86Table], 7],
    ['x86 narrow inclusive', ['movl %edx,%ecx', 'cmpl $0x7,%ecx', 'ja 0x80', ...x86Table], 8],
    ['x86 different base setup', ['cmpq $0x7,%rcx', 'jae 0x80', 'lea 0x10(%rip),%rax', ...x86Table], 7],
    ['x86 flags arithmetic', ['cmp $0x7,%rcx', 'add $1,%rdx', 'jae 0x80', ...x86Table], null],
    ['x86 partial compare', ['cmpw $0x7,%cx', 'jae 0x80', ...x86Table], null],
    ['x86 large register alias', ['mov %r8d,%r9d', 'cmp $0x7,%r9d', 'jae 0x80', 'jmp *(%rax,%r9,8)'], 7],
    ['x86 negative bound', ['cmp $-1,%rcx', 'jae 0x80', ...x86Table], null],
    ['x86 huge bound', ['cmp $0xffffffffffffffff,%rcx', 'ja 0x80', ...x86Table], null],
  ]) addBound(label, instructions, arms);
  const boundFailures = [];
  for (const [label, instructions, arms] of boundCases) {
    const r = run('census bound ' + label,
      ['--wat=' + path.join(dir, 'tiny.wat'), '--funcs=$tiny', '--json'],
      { SEGMENTS: '[[1,0,256]]', NATIVE_CODE: Buffer.alloc(256).toString('base64'),
        DISASM: instructions.map((text, i) => line(i * 4, text)).join('\n') },
      true, false, 'indirect-census.js');
    const row = JSON.parse(r.stdout)[0];
    const last = row.sites.at(-1);
    if (last?.kind !== 'table' || last?.arms !== arms || row.table !== 1
        || row.tailrec !== 0 || last?.off !== (instructions.length - 1) * 4) {
      boundFailures.push({ label, expectedArms: arms, actual: last });
    }
  }
  console.log(JSON.stringify({ boundCases: boundCases.length, boundFailures }));
  assert.deepEqual(boundFailures, [], 'table bound provenance CLI controls');
  console.log(`PASS ${boundCases.length} table bound provenance CLI controls`);
  for (const [label, instructions, arms] of [
    ['x86 absolute default', ['cmp $0x7,%rcx', 'jae 0x20', ...x86Table], 7],
    ['x86 absolute enters table', ['cmp $0x7,%rcx', 'jae 0x14', ...x86Table], null],
    ['ARM64 absolute default', ['cmp x9,#0x7', 'b.hs 0x20', ...armTable], 7],
    ['ARM64 absolute enters table', ['cmp x9,#0x7', 'b.hs 0x1c', ...armTable], null],
  ]) {
    const row = JSON.parse(censusExtent('bound ' + label,
      instructions.map((text, i) => line(16 + i * 4, text)).join('\n')).stdout)[0];
    assert.equal(row.sites.at(-1).arms, arms, label);
    assert.equal(row.table, 1);
  }
  const unknownText = run('census bound unknown text',
    ['--wat=' + path.join(dir, 'tiny.wat'), '--funcs=$tiny', '--sites'],
    { SEGMENTS: '[[1,0,16]]', NATIVE_CODE: Buffer.alloc(16).toString('base64'),
      DISASM: line(0, x86Table[0]) }, true, false, 'indirect-census.js');
  assert.match(unknownText.stdout, /table\s+arms=unknown/);
  assert.doesNotMatch(unknownText.stdout, /targets|arms=null/);
  console.log('PASS 5 absolute-address and unknown-text bound CLI controls');
  // Verify the accepted output format against the installed GNU tool, using
  // two authored machine instructions rather than an engine compilation.
  if (process.arch === 'x64' && fs.existsSync('/usr/bin/objdump')) {
    const bin = path.join(dir, 'native.bin'); fs.writeFileSync(bin, a);
    assert.match(disassemble('/usr/bin/objdump', bin, 0, a.length), /\bnop\b/);
    console.log('PASS actual GNU objdump on authored nop/ret bytes');
  }
  assert.deepEqual(failures, [], 'CLI evidence must fail closed');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');
const script = fs.readFileSync(path.join(__dirname, '../tools/concat-wat.js'), 'utf8');
const manifest = fs.readFileSync(path.join(__dirname, '../lib/wat-manifest.js'), 'utf8');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-concat-'));
const src = path.join(root, 'src');
const out = path.join(root, 'build/combined.wat');
let cases = 0;
(async () => {
try {
  fs.mkdirSync(src);
  fs.mkdirSync(path.dirname(out));
  const a = Buffer.alloc(65536 + 37, 97);
  a[65536] = 0xff; // Byte comparison, including non-UTF8 and a chunk boundary.
  const b = Buffer.from('second\n');
  fs.writeFileSync(path.join(src, 'a.wat'), a);
  fs.writeFileSync(path.join(src, 'b.wat'), b);
  function order(names) {
    fs.writeFileSync(path.join(src, 'main.watx'), names.map(n => `(include "${n}.wat")\n`).join(''));
  }
  order(['a', 'b']);
  const expected = () => Buffer.concat([Buffer.from('(module\n'), a, b, Buffer.from(')\n')]);
  async function run(bounded = false, env = {}) {
    const selected = path.resolve(root, env.WINE_COMBINED_WAT ?? 'build/combined.wat');
    let writes = 0, writeOpens = 0, outputOpens = 0;
    const messages = [];
    const io = new Proxy(fs, { get(target, key) {
      if (key === 'readFileSync' && bounded) return (file, ...args) => {
        assert(!String(file).endsWith('.wat'), 'no whole-source/output reads');
        return fs.readFileSync(file, ...args);
      };
      if (key === 'createReadStream' && bounded) return (file, options) => {
        assert(options.highWaterMark <= 65536, 'bounded source streams');
        return fs.createReadStream(file, options);
      };
      if (key === 'readSync' && bounded) return (fd, buffer, offset, length, position) => {
        assert(buffer.length <= 65536 && length <= 65536, 'bounded read buffers');
        return fs.readSync(fd, buffer, offset, Math.min(length, 7919), position);
      };
      if (key === 'openSync') return (file, flags, ...args) => {
        if (file === selected) outputOpens++;
        if (file === selected && (typeof flags === 'string' ? /[wa+]/.test(flags) : flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR))) writeOpens++;
        return fs.openSync(file, flags, ...args);
      };
      if (key === 'writeSync') return (fd, buffer, offset, length, ...args) => {
        writes++;
        if (bounded) {
          assert(Buffer.isBuffer(buffer) && buffer.length <= 65536, 'bounded writes');
          return fs.writeSync(fd, buffer, offset, Math.min(length, 7907), ...args);
        }
        return fs.writeSync(fd, buffer, offset, length, ...args);
      };
      return target[key];
    }});
    const load = (code, dirname) => {
      const module = { exports: {} };
      const result = vm.runInNewContext(code, { __dirname: dirname, module, exports: module.exports,
        Buffer, process: { env: { ...env } }, console: { log(message) { messages.push(message); } }, require(name) {
          if (name === 'fs') return io;
          if (name === '../lib/wat-manifest') return load(manifest, path.join(root, 'lib'));
          return require(name);
        } }, { timeout: 5000 });
      return dirname === path.join(root, 'tools') ? result : module.exports;
    };
    await load(script, path.join(root, 'tools'));
    if (env.WINE_SKIP_COMBINED_WAT === '1') {
      assert.strictEqual(outputOpens, 0, 'skipped output must never be opened, even for reading');
      assert.strictEqual(writes, 0, 'skipped output must never be written');
      assert(messages.some(message => /optional.*not refreshed/i.test(message)), 'explicit stale-text report');
      assert(!messages.some(message => /^(Wrote|Unchanged) /.test(message)), 'never label skipped text current');
    }
    return { writes, writeOpens };
  }
  await run();
  assert.deepStrictEqual(fs.readFileSync(out), expected()); cases++;
  const stamp = new Date('2001-02-03T04:05:06Z');
  fs.utimesSync(out, stamp, stamp);
  const before = fs.statSync(out, { bigint: true });
  assert.deepStrictEqual(await run(), { writes: 0, writeOpens: 0 }, 'identical output must never open for writing');
  const after = fs.statSync(out, { bigint: true });
  for (const key of ['ino', 'mtimeNs', 'size']) assert.strictEqual(after[key], before[key], key);
  assert.deepStrictEqual(fs.readFileSync(out), expected()); cases++;
  assert.deepStrictEqual(await run(true), { writes: 0, writeOpens: 0 }); cases++;

  // Same size and restored source mtime must not hide a changed byte.
  const source = path.join(src, 'a.wat');
  const sourceStat = fs.statSync(source);
  a[65536] = 0xfe;
  fs.writeFileSync(source, a);
  fs.utimesSync(source, sourceStat.atime, sourceStat.mtime);
  assert((await run(true)).writes > 0);
  assert.deepStrictEqual(fs.readFileSync(out), expected()); cases++;
  order(['b', 'a']);
  await run(true);
  assert.deepStrictEqual(fs.readFileSync(out), Buffer.concat([Buffer.from('(module\n'), b, a, Buffer.from(')\n')])); cases++;
  order(['a', 'b']);
  for (const damaged of [
    Buffer.concat([Buffer.from('(Module\n'), a, b, Buffer.from(')\n')]),
    Buffer.concat([Buffer.from('(module\n'), a, b, Buffer.from(') ')]),
    expected().subarray(0, -1), Buffer.concat([expected(), Buffer.from('extra')]),
  ]) {
    fs.writeFileSync(out, damaged);
    await run(true);
    assert.deepStrictEqual(fs.readFileSync(out), expected()); cases++;
  }
  fs.unlinkSync(out);
  await run(true); // Missing output, bounded writes and short writes.
  assert.deepStrictEqual(fs.readFileSync(out), expected()); cases++;
  fs.unlinkSync(out);
  fs.mkdirSync(out);
  await assert.rejects(() => run(), /regular file|EISDIR/);
  assert(fs.statSync(out).isDirectory()); cases++;
  fs.rmdirSync(out);
  // Old 'w' followed these links. Explicitly refuse them, without reading or
  // modifying a foreign target, including an otherwise identical target.
  const foreign = path.join(root, 'foreign');
  fs.writeFileSync(foreign, expected());
  const foreignStat = fs.statSync(foreign, { bigint: true });
  for (const target of [foreign, path.join(root, 'absent')]) {
    fs.symlinkSync(target, out);
    await assert.rejects(() => run(), /ELOOP/);
    assert(fs.lstatSync(out).isSymbolicLink());
    fs.unlinkSync(out); cases++;
  }
  assert.deepStrictEqual(fs.readFileSync(foreign), expected());
  assert.strictEqual(fs.statSync(foreign, { bigint: true }).mtimeNs, foreignStat.mtimeNs);
  assert(!fs.existsSync(path.join(root, 'absent')));
  if (process.platform === 'linux') {
    assert.strictEqual(spawnSync('mkfifo', [out], { timeout: 5000 }).status, 0);
    await assert.rejects(() => run(), /regular file/);
    assert(fs.lstatSync(out).isFIFO()); cases++;
  }
  assert.deepStrictEqual(fs.readdirSync(path.dirname(out)), ['combined.wat'], 'no temporary output siblings');

  // An explicit alternate path changes only the destination, with identical
  // bounded/short IO, source order and output-entry checks. Never inherit the
  // real environment: the default cases above must exercise the default path.
  fs.unlinkSync(out); // Retire the last default FIFO (regular file off Linux).
  const sentinel = Buffer.from('default output must stay untouched\n');
  fs.writeFileSync(out, sentinel);
  fs.utimesSync(out, stamp, stamp);
  const defaultStat = fs.statSync(out, { bigint: true });
  for (const setting of [path.join(root, 'absolute/combined.wat'), 'relative/combined.wat']) {
    const alternate = path.resolve(root, setting);
    const env = { WINE_COMBINED_WAT: setting };
    assert((await run(true, env)).writeOpens > 0);
    assert.deepStrictEqual(fs.readFileSync(alternate), expected()); cases++;
    fs.utimesSync(alternate, stamp, stamp);
    const prior = fs.statSync(alternate, { bigint: true });
    assert.deepStrictEqual(await run(true, env), { writes: 0, writeOpens: 0 });
    const current = fs.statSync(alternate, { bigint: true });
    for (const key of ['ino', 'mtimeNs', 'size']) assert.strictEqual(current[key], prior[key], key);
    cases++;
    order(['b', 'a']);
    await run(true, env);
    assert.deepStrictEqual(fs.readFileSync(alternate), Buffer.concat([Buffer.from('(module\n'), b, a, Buffer.from(')\n')]));
    order(['a', 'b']); cases++;
    fs.unlinkSync(alternate);
    for (const target of [foreign, path.join(root, 'absent')]) {
      fs.symlinkSync(target, alternate);
      await assert.rejects(() => run(true, env), /ELOOP/);
      assert(fs.lstatSync(alternate).isSymbolicLink());
      fs.unlinkSync(alternate); cases++;
    }
    fs.mkdirSync(alternate);
    await assert.rejects(() => run(true, env), /regular file|EISDIR/);
    assert(fs.statSync(alternate).isDirectory());
    fs.rmdirSync(alternate); cases++;
    if (process.platform === 'linux') {
      assert.strictEqual(spawnSync('mkfifo', [alternate], { timeout: 5000 }).status, 0);
      await assert.rejects(() => run(true, env), /regular file/);
      assert(fs.lstatSync(alternate).isFIFO());
      fs.unlinkSync(alternate); cases++;
    }
    assert.deepStrictEqual(fs.readdirSync(path.dirname(alternate)), []);
    assert.deepStrictEqual(fs.readFileSync(out), sentinel);
    const unchanged = fs.statSync(out, { bigint: true });
    for (const key of ['ino', 'mtimeNs', 'size']) assert.strictEqual(unchanged[key], defaultStat[key], key);
    assert.deepStrictEqual(fs.readFileSync(foreign), expected());
    assert.strictEqual(fs.statSync(foreign, { bigint: true }).mtimeNs, foreignStat.mtimeNs);
    assert(!fs.existsSync(path.join(root, 'absent'))); cases++;
  }
  for (const setting of ['', ' \t', 'bad\0path']) {
    await assert.rejects(() => run(false, { WINE_COMBINED_WAT: setting }), /WINE_COMBINED_WAT/);
    assert.deepStrictEqual(fs.readFileSync(out), sentinel); cases++;
  }
  // Independently exercise absent and existing destinations for both default
  // and explicit selection. Skipping must not even open the output or create
  // its parent; a stale sentinel retains its bytes and all observed metadata.
  for (const setting of [undefined, 'skipped/combined.wat']) {
    const selected = path.resolve(root, setting ?? 'build/combined.wat');
    const env = { WINE_SKIP_COMBINED_WAT: '1', ...(setting === undefined ? {} : { WINE_COMBINED_WAT: setting }) };
    if (fs.existsSync(selected)) fs.unlinkSync(selected);
    await run(true, env);
    assert(!fs.existsSync(selected));
    if (setting !== undefined) assert(!fs.existsSync(path.dirname(selected)));
    cases++;
    fs.mkdirSync(path.dirname(selected), { recursive: true });
    fs.writeFileSync(selected, sentinel);
    fs.utimesSync(selected, stamp, stamp);
    const prior = fs.statSync(selected, { bigint: true });
    await run(true, env);
    const current = fs.statSync(selected, { bigint: true });
    for (const key of ['ino', 'atimeNs', 'mtimeNs', 'ctimeNs', 'size', 'mode', 'nlink'])
      assert.strictEqual(current[key], prior[key], key);
    assert.deepStrictEqual(fs.readFileSync(selected), sentinel); cases++;
  }
  // Explicit zero retains normal generation. Configuration errors are still
  // errors when output is skipped, including invalid destination selection.
  assert((await run(true, { WINE_SKIP_COMBINED_WAT: '0' })).writeOpens > 0);
  assert.deepStrictEqual(fs.readFileSync(out), expected()); cases++;
  for (const setting of ['', ' ', 'true', '2']) {
    await assert.rejects(() => run(false, { WINE_SKIP_COMBINED_WAT: setting }), /WINE_SKIP_COMBINED_WAT/); cases++;
  }
  for (const setting of ['', ' \t', 'bad\0path']) {
    await assert.rejects(() => run(false, { WINE_SKIP_COMBINED_WAT: '1', WINE_COMBINED_WAT: setting }), /WINE_COMBINED_WAT/); cases++;
  }
  console.log(`PASS concat-wat: ${cases} cases (identity, bounded IO, source/order/wrapper changes, nonregular outputs)`);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

})().catch(error => { console.error(error); process.exitCode = 1; });

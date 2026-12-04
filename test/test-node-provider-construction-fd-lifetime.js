#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { NodeFileProvider } = require('../lib/byte-provider');

// Every intercepted descriptor comes from this fixture's real openSync. Never
// close a guessed descriptor, including when a baseline constructor leaks it.
const original = Object.fromEntries(['openSync', 'fstatSync', 'closeSync'].map(key => [key, fs[key]]));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'node-provider-construction-'));
const file = path.join(root, 'bytes');
const empty = path.join(root, 'empty');
fs.writeFileSync(file, Buffer.from([11, 22, 33, 44]));
fs.writeFileSync(empty, '');
let passed = 0, failed = 0;

async function fixture(control, check) {
  let fd, live = false, opens = 0, stats = 0, closes = 0;
  fs.openSync = (name, flags) => {
    assert.strictEqual(name, control.empty ? empty : file);
    assert.strictEqual(flags, 'r');
    opens++;
    if (control.openError) throw control.openError;
    fd = original.openSync(name, flags);
    live = true;
    return fd;
  };
  fs.fstatSync = value => {
    assert.strictEqual(value, fd);
    assert.strictEqual(live, true);
    stats++;
    if (control.statError) throw control.statError;
    return Object.hasOwn(control, 'size') ? { size: control.size } : original.fstatSync(value);
  };
  fs.closeSync = value => {
    assert.strictEqual(value, fd);
    assert.strictEqual(live, true, 'descriptor must only be closed once');
    closes++;
    if (control.closeError) throw control.closeError;
    original.closeSync(value);
    live = false;
  };
  try {
    await check({
      construct: opts => new NodeFileProvider(control.empty ? empty : file, opts),
      state: () => ({ opens, stats, closes, live }),
      assertClosed: () => {
        assert.strictEqual(live, false, 'acquired descriptor must be released');
        assert.throws(() => original.fstatSync(fd), { code: 'EBADF' });
      },
    });
  } finally {
    Object.assign(fs, original);
    if (live) original.closeSync(fd);
  }
}

async function test(name, control, check) {
  try {
    await fixture(control, check);
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${name}: ${error.stack}`);
  }
}

(async () => {
  try {
    for (const closeFails of [false, true]) {
      const closeError = closeFails ? new Error('authored close failure') : undefined;
      const statError = new Error('authored metadata failure');
      await test(`fstat failure / closeFails=${closeFails}`, { statError, closeError }, f => {
        assert.throws(() => f.construct(), error => error === statError);
        assert.deepStrictEqual(f.state(), { opens: 1, stats: 1, closes: 1, live: closeFails });
        if (!closeFails) f.assertClosed();
      });
      for (const size of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        await test(`invalid size ${size} / closeFails=${closeFails}`, { size, closeError }, f => {
          assert.throws(() => f.construct(), error => error instanceof RangeError && /Node file size/.test(error.message));
          assert.deepStrictEqual(f.state(), { opens: 1, stats: 1, closes: 1, live: closeFails });
          if (!closeFails) f.assertClosed();
        });
      }
      const validationError = new Error('authored size conversion failure');
      await test(`size conversion error identity / closeFails=${closeFails}`, {
        size: { valueOf() { throw validationError; } }, closeError,
      }, f => {
        assert.throws(() => f.construct(), error => error === validationError);
        assert.strictEqual(f.state().closes, 1);
        if (!closeFails) f.assertClosed();
      });
    }
    const openError = new Error('authored open failure');
    await test('open failure owns no descriptor', { openError }, f => {
      assert.throws(() => f.construct(), error => error === openError);
      assert.deepStrictEqual(f.state(), { opens: 1, stats: 0, closes: 0, live: false });
    });
    for (const isEmpty of [false, true]) {
      for (const sync of [false, true]) {
        await test(`successful reads / empty=${isEmpty} sync=${sync}`, { empty: isEmpty }, async f => {
          const provider = f.construct({ sync });
          assert.strictEqual(provider.size, isEmpty ? 0 : 4);
          assert.deepStrictEqual(f.state(), { opens: 1, stats: 1, closes: 0, live: true });
          const expected = isEmpty ? [] : [22, 33, 44];
          if (sync) assert.deepStrictEqual([...provider.readRangeSync(1, 99)], expected);
          else assert.strictEqual(provider.readRangeSync(1, 99), null);
          assert.deepStrictEqual([...await provider.readRange(1, 99)], expected);
          provider.close();
          provider.close();
          assert.strictEqual(provider.fd, null);
          assert.strictEqual(f.state().closes, 1);
          f.assertClosed();
        });
      }
    }
    await test('later option inspection failure releases descriptor', {}, f => {
      const error = new Error('authored option failure');
      assert.throws(() => f.construct({ get sync() { throw error; } }), actual => actual === error);
      assert.strictEqual(f.state().closes, 1);
      f.assertClosed();
    });
    // Loading the ordinary browser script must not eagerly require Node fs.
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/byte-provider.js'), 'utf8'), context);
    assert.strictEqual(typeof context.window.byteProvider.NodeFileProvider, 'function');
    passed++;
    console.log('PASS browser script loads without require');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ passed, failed }));
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });

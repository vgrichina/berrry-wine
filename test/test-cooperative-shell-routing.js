#!/usr/bin/env node
'use strict';

// Exercise the actual cooperative import bindings and CLI launch/transport
// closures. The shared shell fixture substitutes only the OS fork boundary;
// command parsing, startup tickets, VFS export, merge and cleanup remain real.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const fixturePath = path.join(__dirname, 'test-shell-cli-routing.js');
const fixtureSource = fs.readFileSync(fixturePath, 'utf8');
const boundary = fixtureSource.indexOf('async function main() {');
assert(boundary > 0);
const cli = fs.readFileSync(process.env.CLI_SOURCE || path.join(__dirname, 'run.js'), 'utf8');
const start = cli.indexOf('    // Child processes belong to the process, not to the thread that started');
const end = cli.indexOf('    for (const name of profileHostNames)', start);
assert(start > 0 && end > start);
const bindings = cli.slice(start, end);
const context = vm.createContext({ require: createRequire(fixturePath), __dirname,
  __filename: fixturePath, process, console, Buffer, WebAssembly });
vm.runInContext(fixtureSource.slice(0, boundary), context, { filename: fixturePath });
context.bindings = bindings;
try {
  vm.runInContext(`
    let cases = 0;
    for (const options of [{}, {fail:true}, {spawn:false}, {capture:true}]) {
      for (const operation of ['WinExec', 'open']) {
        const f = fixture(options), strings = new Map(); let nextPointer = 1;
        const put = text => text ? (strings.set(nextPointer, text), nextPointer++) : 0;
        f.context.readStr = p => strings.get(p) || '';
        const wh = {shell_execute: (...args) => f.context.baseShell(...args)};
        vm.runInNewContext(bindings, {wh, h:f.context.h});
        if (operation === 'WinExec') assert.strictEqual(wh.process_ctl(9,0x7404000,2),-1);
        const command = operation === 'WinExec' ? '"'+f.exe+'" /flag "two words"' : f.exe;
        const result = wh.shell_execute(0, put(operation), put(command),
          put(operation === 'WinExec' ? 'c:\\\\bin' : '/flag "two words"'), put('c:\\\\requested'), 0);
        const forks = options.fail || options.spawn === false || options.capture ? 0 : 1;
        assert.strictEqual(f.forks.length, forks,
          'cooperative '+operation+' must reach the process transport exactly once when enabled');
        if (forks) {
          const fork = f.forks[0];
          assert.strictEqual(arg(fork, 'exe-guest-path'), f.exe);
          assert.strictEqual(arg(fork, 'args'), '/flag "two words"');
          assert.strictEqual(arg(fork, 'cwd'), operation === 'WinExec' ? f.cwd : 'c:\\\\requested');
          assert(fork.args.includes('--startup-show=0'));
          if (operation === 'WinExec') {
            assert.strictEqual(result >>> 16, 0x5745, 'real startup ticket, never generic 33');
            assert.strictEqual(wh.process_ctl(10, 0x7404000, result), 0);
            for(let poll=0;poll<3;poll++) assert.strictEqual(wh.process_ctl(9,0x7404000,2),0);
            assert.strictEqual(f.forks.length,1,'startup polls never relaunch');
            fork.child.emit('message', {t:'process-input-ready'});
            assert.strictEqual(wh.process_ctl(9, 0x7404000, 2), 33);
          } else assert.strictEqual(result, 33);
          finish(f);
        } else {
          assert.strictEqual(result, options.fail ? 0 : 33);
          if (options.capture) assert.strictEqual(f.context.capture().guestExe, f.exe);
        }
        cases++;
      }
    }
    const f = fixture(), wh = {shell_execute:(...args)=>f.context.baseShell(...args)};
    vm.runInNewContext(bindings, {wh,h:f.context.h});
    f.context.readStr = p => p === 1 ? 'WinExec' : p === 2 ? 'c:\\\\missing.exe' : '';
    assert.strictEqual(wh.shell_execute(0,1,2,0,0,5),2);
    assert.strictEqual(f.forks.length,0);
    assert.strictEqual(tempDirs().length,0);
    console.log('PASS cooperative shell routing: '+(cases+1)+' launch, failure, missing, capture, disabled, startup and cleanup cases');
  `, context);
} finally {
  vm.runInContext(`
    for (const f of fixtures) {
      for (const {child} of f.forks) {
        if (f.context.ctx.hasLiveChildren()) child.emit('close',1);
        for (const emitter of [child,child.stdout,child.stderr]) emitter.removeAllListeners();
      }
      for (const [handle,record] of f.vfs.handles) if (!record.closed) f.vfs.closeHandle(handle);
    }
    fs.rmSync(root,{recursive:true,force:true});
  `, context);
}

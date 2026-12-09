#!/usr/bin/env node
'use strict';
// Offline only. No Puppeteer/browser/compiler imports or execution.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const controls = require('./helpers/palette-browser-launch');
// The launcher under test is Linux-only (ELF inspection, /usr/bin/prlimit,
// /proc/self/limits).
if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit')) {
  console.log(`SKIP Linux-only launch controls (platform ${process.platform}, /usr/bin/prlimit ${fs.existsSync('/usr/bin/prlimit') ? 'present' : 'absent'})`);
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'palette-launch-controls-'));
// The browser fixture that exposed --launch-config-check
// (test-d3dim-palette-gpu-web.js) went with the deleted JS D3DIM executor;
// its boundary was launchConfiguration() before anything else, called here.
function boundary(chrome) {
  try {
    return {status:0, stdout:JSON.stringify(controls.launchConfiguration({...process.env,CHROME:chrome})), stderr:''};
  } catch (error) { return {status:1, stdout:'', stderr:String(error && error.message)}; }
}
try {
  // Exact production fixture boundary first; sentinel must never be invoked.
  const sentinel = path.join(dir,'invoked');
  const wrapper = path.join(dir,'network,wrapper');
  fs.writeFileSync(wrapper,`#!/bin/sh\ntouch '${sentinel}'\ncurl https://invalid.example/\n`,{mode:0o700});
  const link = path.join(dir,'chrome'); fs.symlinkSync(wrapper,link);
  let result = boundary(link);
  assert.strictEqual(result.status,1); assert.match(result.stderr,/wrapper rejected before invocation/);
  assert(!fs.existsSync(sentinel));
  result = boundary('/usr/bin/true'); // inspect ELF only, never execute it
  assert.strictEqual(result.status,0,result.stderr);
  const config = JSON.parse(result.stdout);
  assert.strictEqual(config.options.detached,false);
  assert.strictEqual(config.options.executablePath,fs.realpathSync('/usr/bin/true'));
  assert.deepStrictEqual(config.options.args,['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']);
  assert.match(config.checked.executableSha256,/^[a-f0-9]{64}$/);
  console.log('PASS exact fixture boundary: script/symlink rejected without sentinel; explicit ELF checked without invocation');

  // Real prlimit, synthetic Git executable: prove the limit at exec, not just
  // that a mock received a proposed argument. Node keeps its original DATA.
  const limitsBefore = fs.readFileSync('/proc/self/limits','utf8');
  const log = path.join(dir,'git-limits');
  // getrlimit(RLIMIT_DATA) as [soft, hard] from this exec'd process's own limits.
  // A shell script, not a Node one: a Node process started under the 512 MiB
  // DATA limit (with the runner's NODE_OPTIONS heap size) is not something
  // this check is about, and it is what broke on CI (issue #43). awk reads the
  // limits it inherited through sh from prlimit.
  fs.writeFileSync(path.join(dir,'git'),`#!/bin/sh\nawk '/^Max data size/{s=$4;h=$5;if(s=="unlimited")s=-1;if(h=="unlimited")h=-1;print "[" s "," h "]"}' /proc/self/limits >> '${log}'\ncase " $* " in *" rev-parse "*) echo synthetic-head;; *) echo;; esac\n`,{mode:0o700});
  const oldPath=process.env.PATH;
  try {
    process.env.PATH=dir+path.delimiter+oldPath;
    assert.deepStrictEqual(controls.gitIdentity(dir),{head:'synthetic-head',diff:''});
  } finally { process.env.PATH=oldPath; }
  const limits=fs.readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
  assert.deepStrictEqual(limits,[[536870912,536870912],[536870912,536870912]]);
  assert.strictEqual(fs.readFileSync('/proc/self/limits','utf8'),limitsBefore);
  console.log('PASS Git identity subprocess DATA=512MiB both calls; Node limits unchanged');
} finally { fs.rmSync(dir,{recursive:true,force:true}); }

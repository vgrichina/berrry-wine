#!/usr/bin/env node
'use strict';

// Installation output is run state, never a replacement for the shared demo
// fixture. In particular uninst.j2 varies with installer choices and paths.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'test/binaries/candidates/jazz-jackrabbit-2-demo-installer/J2swc123.exe');
const SOURCE_SHA1 = '5dd6c6eabe0d8f809b47dd986fc20fe06d3f4125';

function prepareInstallRun(source, runParent) {
  fs.mkdirSync(runParent, { recursive: true });
  const run = fs.mkdtempSync(path.join(runParent, 'jazz2-install-'));
  const installer = path.join(run, 'J2swc123.exe');
  fs.copyFileSync(source, installer, fs.constants.COPYFILE_EXCL);
  const vfs = path.join(run, 'vfs');
  return {
    run, installer, vfs,
    args: [path.join(ROOT, 'test/run.js'), `--exe=${installer}`,
      '--no-build', '--control-stdin', '--frozen', '--max-seconds=570',
      '--quiet-api', '--quiet-blocks', `--save-vfs=${vfs}`,
      '--save-vfs-prefix=c:\\games\\jazz2sw'],
  };
}

function main() {
  if (process.argv.length > 2) throw new Error('usage: node tools/install-jazz2-demo.js (stdio controller; output is always a fresh run directory)');
  const original = fs.readFileSync(SOURCE);
  if (original.length !== 20069847 || crypto.createHash('sha1').update(original).digest('hex') !== SOURCE_SHA1) {
    throw new Error('Jazz2 installer differs from the pinned original');
  }
  const plan = prepareInstallRun(SOURCE, path.join(ROOT, 'scratch/runs'));
  fs.writeFileSync(path.join(plan.run, 'launch.json'), JSON.stringify({
    source: SOURCE, sourceSha1: SOURCE_SHA1, ...plan,
    note: 'Inspect this run only. Never copy generated uninst.j2 into test/binaries/candidates.',
  }, null, 2) + '\n');
  console.error(`Jazz2 installer temporary copy and output: ${plan.run}`);
  const child = spawn(process.execPath, plan.args, { cwd: ROOT, stdio: 'inherit' });
  child.once('error', error => { console.error(error.message); process.exitCode = 1; });
  child.once('exit', (code, signal) => {
    process.exitCode = code === null ? 1 : code;
    if (signal) console.error(`Jazz2 installer stopped by ${signal}; retained ${plan.run}`);
  });
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { prepareInstallRun };

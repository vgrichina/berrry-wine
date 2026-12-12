'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { prepareInstallRun } = require('../tools/install-jazz2-demo');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jazz2-isolation-'));
try {
  const fixture = path.join(tmp, 'candidates/jazz2');
  fs.mkdirSync(path.join(fixture, 'installed'), { recursive: true });
  const source = path.join(fixture, 'J2swc123.exe');
  const uninstall = path.join(fixture, 'installed/uninst.j2');
  fs.writeFileSync(source, 'original installer bytes');
  fs.writeFileSync(uninstall, 'pristine uninstall bytes');
  const first = prepareInstallRun(source, path.join(tmp, 'runs'));
  const second = prepareInstallRun(source, path.join(tmp, 'runs'));
  assert.notEqual(first.run, second.run);
  assert.notEqual(fs.statSync(source).ino, fs.statSync(first.installer).ino);
  assert(!first.args.some(arg => arg.includes(fixture)), 'source fixture is not mounted into the installer');
  // A child using the real launch arguments writes generated state exactly
  // where --save-vfs directs it, and can even rewrite its installer copy.
  const child = spawnSync(process.execPath, ['-e', `
    const fs=require('fs'),path=require('path');
    const args=process.argv.slice(1);
    const value=name=>args.find(a=>a.startsWith('--'+name+'=')).split('=').slice(1).join('=');
    fs.writeFileSync(value('exe'),'installer rewrite');
    const out=path.join(value('save-vfs'),'games/jazz2sw');
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(path.join(out,'uninst.j2'),'generated uninstall bytes');
  `, '--', ...first.args.slice(1)], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  assert.equal(fs.readFileSync(source, 'utf8'), 'original installer bytes');
  assert.equal(fs.readFileSync(uninstall, 'utf8'), 'pristine uninstall bytes');
  assert.equal(fs.readFileSync(path.join(first.vfs, 'games/jazz2sw/uninst.j2'), 'utf8'), 'generated uninstall bytes');
  assert.equal(fs.readFileSync(second.installer, 'utf8'), 'original installer bytes');
  assert(!fs.existsSync(second.vfs), 'later runs do not inherit generated state');
  console.log('PASS Jazz2 installer copies source and isolates generated output across runs');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

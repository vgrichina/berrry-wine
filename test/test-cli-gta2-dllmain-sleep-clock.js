#!/usr/bin/env node
'use strict';
// tl;dr: run the GTA2 demo headless at --batch-size=1000 --branch-clock up to
// just past d3ddll.dll's DllMain and check that the Sleep(500) it makes while
// calibrating RDTSC moves GetTickCount by 500 ms.
//
//   d3ddll DllMain:  t0 = GetTickCount; rdtsc; Sleep(500); t1 = GetTickCount;
//                    rdtsc; _alldiv(tsc delta, t1 - t0)
//
// callDllMain continues a Sleep inside an initializer in place and asks the
// host to advance guest time by the interval (lib/dll-loader.js). The CLI
// never passed that hook, so t1 - t0 was whatever the service clock's block
// count crossed in a few blocks -- 0 ms at this batch size under the branch
// clock, which is #DE (c0000094) in _alldiv and "DLL initializer did not
// return". Skips when the installed demo is not present.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DLL = path.join(ROOT, 'test/binaries/candidates/gta2-demo/installed/Program_Executable_Files/d3ddll.dll');
if (!fs.existsSync(DLL)) {
  console.log('SKIP gta2 demo is not installed under test/binaries/candidates/gta2-demo');
  process.exit(0);
}

const args = [path.join(ROOT, 'test/run.js'), '--no-build', '--app=gta2_demo',
  '--batch-size=1000', '--branch-clock', '--dx-slot=7', '--quiet-api',
  '--trace-api=GetTickCount,Sleep', '--stuck-after=0', '--max-batches=200'];
const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8',
  timeout: 240000, maxBuffer: 256 * 1024 * 1024 });
const out = `${r.stdout || ''}${r.stderr || ''}`;

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? '  ' + detail : ''}`); }
};

// The calibration's three calls, in order: GetTickCount, Sleep(0x1f4),
// GetTickCount -- each followed by its "=> 0x..." result line.
const lines = out.split('\n');
let t0 = null, t1 = null;
for (let i = 0; i < lines.length; i++) {
  if (!/Sleep\(0x000001f4\)/.test(lines[i])) continue;
  const before = lines.slice(Math.max(0, i - 2), i).join('\n').match(/GetTickCount\(\)[^\n]*\n\s*=> (0x[0-9a-f]+)/);
  const after = lines.slice(i + 2, i + 4).join('\n').match(/GetTickCount\(\)[^\n]*\n\s*=> (0x[0-9a-f]+)/);
  if (before && after) { t0 = parseInt(before[1], 16); t1 = parseInt(after[1], 16); break; }
}
check('the run found d3ddll\'s GetTickCount / Sleep(500) / GetTickCount calibration',
  t0 !== null && t1 !== null, `exit=${r.status} signal=${r.signal}`);
check('Sleep(500) inside DllMain advances GetTickCount by at least 500 ms',
  t0 !== null && ((t1 - t0) >>> 0) >= 500, `t0=${t0} t1=${t1}`);
check('no #DE in the initializer', !/0xc0000094/.test(out));
check('every DLL initializer returned', !/DLL initializer did not return/.test(out));
check('the run exits cleanly', r.status === 0, `exit=${r.status}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

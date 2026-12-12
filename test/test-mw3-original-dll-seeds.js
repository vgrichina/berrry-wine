'use strict';

// Original-source browser loading regression. No guest execution or host input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { APPS } = require('../lib/apps');
const boot = require('../lib/process-boot');
const loader = require('../lib/dll-loader');
const registry = require('../lib/dll-registry');
const root = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const original = 'binaries/shareware/mw3/ex/Shared_DLLs/MFC42.DLL';

async function main() {
  const required = [APPS.mw3.exe, original, ...APPS.mw3.dlls];
  if (required.some(f => !fs.existsSync(path.join(root, 'test', f)))) {
    assert(APPS.mw3.dlls.includes(original), 'MW3 must explicitly seed its original installer MFC42 DLL');
    console.log('SKIP original-source graph: restore registered MW3 fixtures; manifest assertion passed');
    return;
  }
  const exe = fs.readFileSync(path.join(root, 'test', APPS.mw3.exe));
  const mfc = fs.readFileSync(path.join(root, 'test', original));
  assert.equal(sha(exe), 'df457ee6973f6f9d557c57aa3fc14258303486ec8b8742fd37b4369c1f37dbdc');
  assert.equal(sha(mfc), '5f66a4d221e24c767aadd3f43a981df53d42f3d73bdf05b518120632099e2fc8');
  // Execute the actual browser fetch closure and shared graph walk, with the
  // observed absent global MFC file. No replacement DLL or fallback fixture.
  const shell = fs.readFileSync(path.join(root, 'lib/browser-shell.js'), 'utf8');
  const start = shell.indexOf('const fetchDll = async (spec) => {');
  const end = shell.indexOf('\n        // Imported private modules', start);
  assert(start >= 0 && end > start);
  const closure = shell.slice(start + 'const fetchDll = '.length, end).trim().replace(/;$/, '');
  async function resolve(seeds) {
    const requests = [], missing = [];
    const fetch = async url => {
      requests.push(url);
      if (url.toLowerCase() === 'binaries/dlls/mfc42.dll') throw Error('HTTP 404');
      const file = path.join(root, 'test', url);
      if (!fs.existsSync(file)) throw Error('HTTP 404');
      return fs.readFileSync(file);
    };
    const loadSpec = new Function('WineAssembly', 'app', 'appFileByName', 'availableDlls',
      'wine', 'mountedExeDir', 'besideExeGuestPath', 'ctx', 'location', 'console',
      'return (' + closure + ')')(
        { fetchAssetBytes: fetch }, APPS.mw3, new Map(), registry.DLL_PATHS,
        {}, null, () => undefined, {}, { href: 'http://127.0.0.1/index.html' }, { error() {} });
    const configs = await boot.resolveDllGraph({ exeBytes: exe, seeds, loadSpec,
      detectRequiredDlls: loader.detectRequiredDlls, isLoadable: registry.isLoadableDll,
      onMissing: (name, spec) => missing.push({ name, spec }) });
    return { configs, requests, missing };
  }
  const baseline = await resolve(APPS.mw3.dlls.filter(f => f !== original));
  assert(!baseline.configs.some(d => /^mfc42\.dll$/i.test(d.name)));
  assert(baseline.requests.includes('binaries/dlls/mfc42.dll'));
  assert(baseline.missing.some(d => /^mfc42\.dll$/i.test(d.name)));
  const current = await resolve(APPS.mw3.dlls);
  const modules = current.configs.filter(d => /^mfc42\.dll$/i.test(d.name));
  assert.equal(modules.length, 1);
  assert.equal(sha(modules[0].bytes), sha(mfc));
  assert(!current.requests.includes('binaries/dlls/mfc42.dll'));
  assert(!current.missing.some(d => /^mfc42\.dll$/i.test(d.name)));
  for (const name of ['MSVCP50.DLL', 'Mech3Msg.dll'])
    assert(current.configs.some(d => d.name.toLowerCase() === name.toLowerCase()));
  console.log('PASS MW3 exact original MFC browser graph; missing global reproduces baseline failure');
}
main().catch(e => { console.error(e); process.exitCode = 1; });

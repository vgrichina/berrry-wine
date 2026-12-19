'use strict';

const assert = require('assert');
const { VirtualFS } = require('../lib/filesystem');
const { createBrowserShell } = require('../lib/browser-shell');

// An exited installer leaves a lightweight VFS snapshot. Exercise its real
// path implementation: a mock _resolvePath misses dependencies on VFS helpers.
(async () => {
  const shell = createBrowserShell({ apps: {}, singleApp: () => false,
    screenCanvasSize: () => ({ w: 640, h: 480 }), appendDebugLog() {} });
  const launches = [];
  shell.launchApp = (key, options) => launches.push({ key, options });
  const vfs = new VirtualFS();
  vfs.cwd = 'c:\\FrogDemo\\';
  const exe = 'c:\\frogdemo\\frogdemo.exe';
  const handle = vfs.createFile(exe, 0x40000000, 2);
  assert(handle);
  assert(vfs.writeFile(handle, new Uint8Array([77, 90]), 2).ok);
  vfs.closeHandle(handle);

  function exitInstaller(filesystem) {
    const installer = { _helpCtx: { vfs: filesystem } };
    shell.runningApps.push({ name: 'installer', wine: installer });
    const oldWindow = global.window, oldDocument = global.document;
    try {
      global.window = {};
      global.document = { getElementById: () => null };
      shell.unregisterRunningApp(installer);
    } finally {
      if (oldWindow === undefined) delete global.window; else global.window = oldWindow;
      if (oldDocument === undefined) delete global.document; else global.document = oldDocument;
    }
    installer._helpCtx = null;
  }

  exitInstaller(vfs);
  for (const spelling of ['C:\\FrogDemo\\Frogdemo.exe',
    'C:/FrogDemo/../FrogDemo/Frogdemo.exe. ', 'C:Frogdemo.exe',
    '\\FrogDemo\\Frogdemo.exe', 'Frogdemo.exe']) {
    assert.strictEqual(shell.launchVfsExe(spelling, null, '', ''), true, spelling);
    assert.strictEqual(launches.at(-1).key, 'vfs:' + exe);
  }
  assert.strictEqual(shell.launchVfsExe('missing.exe', null, '', ''), false);

  // The next process adopts the snapshot, and may itself exit before a launch.
  const adopted = new VirtualFS();
  for (const mount of launches.at(-1).options._vfsAppEntry.mounts) await mount(adopted);
  assert(adopted.files.has(exe));
  exitInstaller(adopted);
  assert.strictEqual(shell.launchVfsExe('C:\\FrogDemo\\Frogdemo.exe. ', null, '', ''), true);
  console.log('ok: real exited-installer VFS resolves installed executables and adopted paths');
})().catch(error => { console.error(error); process.exitCode = 1; });

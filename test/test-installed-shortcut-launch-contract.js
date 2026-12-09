#!/usr/bin/env node
'use strict';

// One restored installed entry through the real shell and host.loadExe.
// The DOM and guest exports are stand-ins: this checks metadata transport,
// not PE execution, GetCommandLineA, or Windows argument parsing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBrowserShell } = require('../lib/browser-shell');
const shortcuts = require('../lib/installed-shortcuts');
const { VirtualFS } = require('../lib/filesystem');
const processBoot = require('../lib/process-boot');
const VfsSeed = require('../lib/vfs-seed');
const OverlayStore = require('../lib/overlay-store');
const VfsOverlay = require('../lib/vfs-overlay');

const globals = ['document', 'window', 'location', 'Win98Renderer', 'WineAssembly'];
const saved = globals.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
const elements = { 'app-select': { value: 'installed' }, screen: { focus() {} },
  log: { textContent: '' }, status: { textContent: '' } };
const bytes = Buffer.from('inert image token');
const observations = [];
let host;

(async () => {
  try {
    globalThis.document = { getElementById: id => elements[id] || null, querySelector: () => null };
    globalThis.window = { processBoot, OverlayStore, VfsOverlay,
      browserInput: { wireCanvasInput() {} } };
    globalThis.location = { search: '?debug', href: 'http://localhost/?debug' };
    globalThis.Win98Renderer = class { repaint() {} };
    const context = { window: globalThis.window, VfsSeed, console, TextEncoder };
    vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
      '\n;globalThis.Host = WineAssembly;', context, { filename: 'host.js' });
    class BoundaryHost {
      constructor() {
        host = this;
        this._helpCtx = { vfs: new VirtualFS() };
        this.memory = { buffer: new ArrayBuffer(2048) };
        const read = (at, length) => Buffer.from(this.memory.buffer, at, length).toString('utf8');
        this.instance = { exports: {
          get_staging: () => 64, get_staging_size: () => 1024,
          set_exe_drive: drive => observations.push(['drive', drive]),
          set_exe_name: (at, length) => observations.push(['name', read(at, length)]),
          set_extra_cmdline: (at, length) => observations.push(['args', read(at, length)]),
          load_pe: length => {
            assert.equal(read(64, length), 'inert image token');
            observations.push(['cwd', this._helpCtx.vfs.cwd]);
            return 0; // Decline the image; no DLL loading or guest run follows.
          },
        } };
      }
      hasGuestExport() { return false; }
      primeAudio() {}
      async init() {}
      async loadExe(file, options) {
        assert.equal(file, 'c:\\program files\\example game\\game run.exe');
        assert.equal(options.args, '-profile "Player One" -level "First Room"');
        assert.deepEqual(options.bytes, bytes);
        return context.Host.prototype.loadExe.call(this, file, options);
      }
      _applyExeCompatibilityPatches(...args) {
        return context.Host.prototype._applyExeCompatibilityPatches.apply(this, args);
      }
      async _loadWin16Dlls() {} // No executable is present to inspect.
      stop() { this._helpCtx.vfs.closeAllDiskHandles(); }
      run() { assert.fail('transport fixture must never run a guest'); }
    }
    globalThis.WineAssembly = BoundaryHost;
    const shortcut = shortcuts.restorable([{
      target: 'C:\\Program Files\\Example Game\\Game Run.EXE',
      cwd: 'C:\\Program Files\\Example Game\\Game Data',
      args: '-profile "Player One" -level "First Room"', label: 'Example Game',
    }], [{ path: 'c:\\program files\\example game\\game run.exe', kind: 'file' }], 'D:').keep[0];
    assert(shortcut);
    const app = shortcuts.entryFor({ id: 'm1', name: 'Example' }, shortcut, async vfs => {
      vfs.files.set('c:\\program files\\example game\\game run.exe', { data: bytes });
      vfs.dirs.add('c:\\program files\\example game\\game data');
      return { root: 'D:\\' };
    });
    const shell = createBrowserShell({ apps: { installed: app }, debugMode: true,
      screenCanvasSize: () => ({ w: 640, h: 480 }) });
    await shell.launchApp('installed');
    assert.deepEqual(observations, [
      ['drive', 67],
      ['name', 'program files\\example game\\game run.exe'],
      ['args', '-profile "Player One" -level "First Room"'],
      ['cwd', 'c:\\program files\\example game\\game data\\'],
    ]);
    assert.equal(host._extraArgs, '-profile "Player One" -level "First Room"');
    assert.equal(host._helpCtx.vfs.getCurrentDirectory(), 'c:\\program files\\example game\\game data');
    assert.equal(shell.bootsInFlight, 0);
    // A declined image is a named launch error, not a bare 'Failed to load' (issue #43).
    assert.match(elements.status.textContent, /PE loader rejected image \(load_pe 0\)/);
    console.log('PASS restored spaced installed path, distinct spaced CWD and exact quoted args reach production load_pe boundary');
    console.log('LIMIT guest exports are stand-ins; no GetCommandLine or argument parsing executed');
  } finally {
    if (host?._vfsOverlayTimer) clearInterval(host._vfsOverlayTimer);
    await host?._vfsOverlay?.detach();
    host?.stop();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

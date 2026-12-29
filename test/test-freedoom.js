'use strict';

const assert = require('node:assert/strict');
const { APPS, DESKTOP_APPS, appFileUrl } = require('../lib/apps');
const { VirtualFS } = require('../lib/filesystem');
const { attach } = require('../lib/vfs-persistence');
const { browserRendererArgs, joinLaunchArgs } = require('../lib/browser-shell');

const records = new Map();
const storage = {
  get length() { return records.size; },
  key(i) { return [...records.keys()][i]; },
  getItem(k) { return records.get(k) ?? null; },
  setItem(k, v) { records.set(k, v); },
  removeItem(k) { records.delete(k); },
};

function launch(id) {
  const app = APPS[id];
  const vfs = new VirtualFS();
  const journal = attach(vfs, { storage, appId: id, patterns: app.persistFiles });
  if (journal.restored) app.afterRestore(vfs);
  return { journal, vfs };
}

for (const id of ['freedoom2', 'freedm']) {
  const app = APPS[id];
  assert.ok(DESKTOP_APPS.some(([key]) => key === id));
  assert.deepEqual(app.files.map(appFileUrl).filter(f => f.endsWith('.wad')).map(f => f.split('/').pop()),
    ['legacy.wad', id + '.wad']);
  assert.ok(app.args.includes('-iwad ' + id + '.wad'));
  assert.ok(app.args.includes('+deathmatch 3'));
  assert.doesNotMatch(app.args, /-deathmatch/);
  assert.match(app.args, /-nomusic/);
  assert.doesNotMatch(app.args, /-nosfx|-nosound/);
  assert.equal(app.relativeMouse, true);
  assert.equal(browserRendererArgs(app, app.args, false, true), app.args + ' -opengl');
  assert.equal(browserRendererArgs(app, app.args, false, false), app.args + ' -bpp 8');
  assert.equal(browserRendererArgs(app, app.args + ' -opengl', true, false), app.args + ' -bpp 8');
  assert.equal(browserRendererArgs(app, app.args + ' -bpp 16', true, false), app.args + ' -bpp 16');
  assert.equal(browserRendererArgs(app, app.args + ' -bpp 8', true, true), app.args + ' -bpp 8');
  assert.equal(app.lan.exe, id);
  assert.equal(app.lan.room, 'auto');
  assert.equal(app.lan.join.launchArgs, '-connect {host}');
  assert.deepEqual(app.lan.join.dropArgs, ['+deathmatch', '3']);
  assert.equal(joinLaunchArgs(app, { role: 'member', owner: { address: '10.0.0.1' } }, app.args + ' -bpp 8'),
    '-iwad ' + id + '.wad -nomusic -width 640 -height 480 -bpp 8 -connect 10.0.0.1');
}

const { vfs, journal } = launch('freedoom2');
const slots = ['c:\\legacyhome\\doomsav0.dsg', 'c:\\legacyhometeam\\doomsav0.dsg'];
for (const [i, path] of slots.entries()) {
  vfs.createDirectory(vfs._parentDir(path));
  const handle = vfs.createFile(path, 0x40000000, 2);
  vfs.writeFile(handle, Uint8Array.of(i + 1), 1);
  vfs.closeHandle(handle);
}
journal.flush();
assert.equal(launch('freedm').journal.restored, 0);
const restored = launch('freedoom2').vfs;
assert.ok(restored.dirs.has('c:\\legacyhome\\team'));
assert.deepEqual(slots.map(path => restored.files.get(path).data[0]), [1, 2]);
console.log('PASS Freedoom desktop entries, IWAD selection and isolated save restore');

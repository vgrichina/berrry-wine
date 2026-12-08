#!/usr/bin/env node
'use strict';
// Win32 path normalization drops the trailing periods and spaces of a path's
// last segment unless the path ends in a separator. GTA III copies the IDE
// paths out of data\gta3.dat with a trailing blank and opens
// "DATA\MAPS\generic.IDE " -- on Windows that is generic.ide. With the blank
// kept every IDE was "missing", every streamed model failed its name lookup,
// and the fixed-size extra-objects directory overran into the game's heap.
const assert = require('assert/strict');
const { VirtualFS } = require('../lib/filesystem');

const vfs = new VirtualFS();
vfs.dirs.add('c:\\data');
vfs.dirs.add('c:\\data\\maps');
vfs.files.set('c:\\data\\maps\\generic.ide', { data: new TextEncoder().encode('objs\n'), attrs: 0x20 });
vfs.cwd = 'C:\\';

const r = p => vfs._resolvePath(p);
assert.equal(r('DATA\\MAPS\\generic.IDE '), 'c:\\data\\maps\\generic.ide', 'trailing space');
assert.equal(r('DATA\\MAPS\\generic.IDE . .'), 'c:\\data\\maps\\generic.ide', 'trailing dots and spaces');
assert.equal(r('C:\\DATA\\MAPS.'), 'c:\\data\\maps', 'a directory with a trailing period');
assert.equal(r('C:\\DATA\\MAPS\\ '), 'c:\\data\\maps', 'an all-blank last segment names its directory');
assert.equal(r('C:\\DATA\\..'), 'c:', 'relative components are not trimmed');
assert.equal(r('C:\\DATA\\.'), 'c:\\data', 'a single-dot segment is the directory itself');
assert.equal(r('C:\\DATA\\*.'), 'c:\\data\\*.', 'a wildcard pattern keeps its trailing dot');
assert.equal(r('C:\\DATA\\a b'), 'c:\\data\\a b', 'interior spaces are kept');
assert.equal(r('C:\\DATA\\name.ext'), 'c:\\data\\name.ext', 'an ordinary name is unchanged');

const h = vfs.createFile('DATA\\MAPS\\generic.IDE ', 0x80000000, 3) >>> 0;
assert.ok(h && h !== 0xFFFFFFFF, 'CreateFile opens the file the trailing-blank path names');
assert.equal(vfs.getFileAttributes('DATA\\MAPS\\generic.IDE ') >>> 0, 0x20,
  'GetFileAttributes agrees');

console.log('PASS  VFS drops trailing periods and spaces from the last path segment');

'use strict';
// Execute the registered CLI mount block with authored media, without booting
// an emulator, loading a snapshot or requiring an executable on the CD.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createRequire } = require('node:module');
const { VirtualFS } = require('../lib/filesystem');
const context = require('../lib/readonly-media-context');
const mediaCli = require('../lib/media-cli');

const payload = Buffer.from('authored readonly CD data\r\n'.repeat(320));
function tinyIso() {
  const sectors = Math.ceil(payload.length / 2048), empty = 19 + sectors;
  const b = Buffer.alloc((empty + 1) * 2048);
  const both16 = (p, v) => { b.writeUInt16LE(v, p); b.writeUInt16BE(v, p + 2); };
  const both32 = (p, v) => { b.writeUInt32LE(v, p); b.writeUInt32BE(v, p + 4); };
  function record(p, lba, size, flags, name) {
    const n = Buffer.from(name), len = 33 + n.length + ((33 + n.length) & 1);
    b[p] = len; both32(p + 2, lba); both32(p + 10, size);
    b.set([98, 8, 8, 12, 0, 0, 0], p + 18); b[p + 25] = flags;
    both16(p + 28, 1); b[p + 32] = n.length; n.copy(b, p + 33); return len;
  }
  let p = 16 * 2048;
  b[p] = 1; b.write('CD001', p + 1); b[p + 6] = 1;
  b.write('AUTHORED_CD'.padEnd(32), p + 40); both32(p + 80, empty + 1);
  both16(p + 128, 2048); record(p + 156, 18, 2048, 2, '\0');
  p = 17 * 2048; b[p] = 255; b.write('CD001', p + 1); b[p + 6] = 1;
  p = 18 * 2048; p += record(p, 18, 2048, 2, '\0');
  p += record(p, 18, 2048, 2, '\x01');
  p += record(p, 19, payload.length, 0, 'DATA.BIN;1');
  record(p, empty, 2048, 2, 'EMPTY'); payload.copy(b, 19 * 2048);
  p = empty * 2048; p += record(p, empty, 2048, 2, '\0'); record(p, 18, 2048, 2, '\x01');
  return b;
}
function rawMode1(iso) {
  const raw = Buffer.alloc(iso.length / 2048 * 2352);
  for (let s = 0; s < iso.length / 2048; s++) {
    raw.fill(255, s * 2352 + 1, s * 2352 + 11); raw[s * 2352 + 15] = 1;
    iso.copy(raw, s * 2352 + 16, s * 2048, (s + 1) * 2048);
  }
  return raw;
}
function registeredMount() {
  const cli = path.join(__dirname, 'run.js'), text = fs.readFileSync(cli, 'utf8');
  const marker = '    } else if (ASSET_ENTRY && ASSET_ENTRY.cdAudio) {';
  const start = text.indexOf(marker), end = text.indexOf('\n    if (MEDIA_MOUNTS.length)', start);
  assert(start >= 0 && end > start, 'registered CLI source boundary');
  const body = 'if (ASSET_ENTRY && ASSET_ENTRY.cdAudio) {' + text.slice(start + marker.length, end);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction('ASSET_ENTRY', 'appAsset', 'ctx', 'require', 'path', 'fs', 'console', 'process', body);
  return (config, vfs, lifetime) => run({ cdAudio: config }, p => p, { vfs }, createRequire(cli),
    path, fs, { log() {} }, lifetime);
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'registered-cue-'));
  // Observe actual OS descriptors so failures (including partial open) and
  // retirement must close real providers, rather than only clear VFS records.
  const open = fs.openSync, close = fs.closeSync, held = new Map();
  fs.openSync = function (file, ...args) {
    const fd = open.call(this, file, ...args);
    if (typeof file === 'string' && file.startsWith(tmp + path.sep)) held.set(fd, file);
    return fd;
  };
  fs.closeSync = function (fd) { const result = close.call(this, fd); held.delete(fd); return result; };
  const mount = registeredMount(), opened = [], lifetimes = [];
  try {
    for (const mixed of [false, true]) {
      const directory = path.join(tmp, mixed ? 'mixed' : 'data'); fs.mkdirSync(directory);
      const cue = path.join(directory, 'disc.cue'), track = path.join(directory, 'data.bin');
      const audio = Buffer.alloc(2352 * 3, 0x37);
      fs.writeFileSync(track, mixed ? rawMode1(tinyIso()) : tinyIso());
      fs.writeFileSync(path.join(directory, 'music.bin'), audio);
      fs.writeFileSync(cue, `FILE "data.bin" BINARY\n TRACK 01 MODE1/${mixed ? 2352 : 2048}\n INDEX 01 00:00:00\n` +
        (mixed ? 'FILE "music.bin" BINARY\n TRACK 02 AUDIO\n INDEX 01 00:00:00\n' : ''));
      const parent = new VirtualFS(), lifetime = new EventEmitter(); lifetimes.push(lifetime);
      const drive = mixed ? 'e' : 'd', root = drive + ':\\';
      await mount({ cue, drive: drive.toUpperCase(), volumeLabel: 'DO_NOT_OVERRIDE_ISO' }, parent, lifetime);
      const entry = parent.files.get(root + 'data.bin');
      assert(entry._provider, 'registered data stays backed by a lazy real source');
      assert(entry.attrs & 1, 'data file retains its readonly attribute');
      const transfer = JSON.parse(JSON.stringify(context.capture(parent)));
      assert.equal(transfer.length, 1);
      assert.equal(transfer[0].recipe.exePath, null, 'a data CD has no invented executable');
      assert.deepEqual(transfer[0].recipe.cueOptions, { drive: drive.toUpperCase() });
      assert.equal(transfer[0].sources.length, mixed ? 3 : 2);
      assert.equal(parent.volumeLabels.get(drive), 'AUTHORED_CD');
      assert.equal(parent.cdAudioDrives.get(drive).audioTracks.length, mixed ? 1 : 0);
      assert.equal(parent.readonlyMediaContexts[0].sourceOwners.every(p => Number.isInteger(p.fd)), true);
      const child = new VirtualFS(), media = await context.restore(child, transfer); opened.push(...media);
      assert.equal(media[0].plan.exeCandidates.length, 0, 'restore must not select a launch candidate');
      assert.deepEqual(context.capture(child), transfer);
      assert.deepEqual(context.tree(child, [drive]), context.tree(parent, [drive]));
      assert(child.setCurrentDirectory(root + 'empty'), 'empty readonly CD directory inherited');
      assert.deepEqual(Buffer.from(child.files.get(root + 'data.bin').data), payload);
      assert.deepEqual(Buffer.from(entry.data), payload);
      assert.equal(child.createFile(root + 'data.bin', 0x40000000, 3), 0);
      assert.equal(child.createFile(root + 'new.bin', 0x40000000, 2), 0);
      assert.equal(child.deleteFile(root + 'data.bin'), false);
      if (mixed) assert.deepEqual(Buffer.from(await child.cdAudioDrives.get(drive).audioTracks[0].load()), audio);
      const preparedChild = new VirtualFS();
      const prepared = await context.restore(preparedChild, transfer, context.prepareRestore(transfer));
      opened.push(...prepared);
      assert.deepEqual(context.capture(preparedChild), transfer, 'fresh digest Worker accepts the exact registered CUE recipe');
      for (const m of prepared) mediaCli.closeMedia(m);
      assert.throws(() => context.capture(preparedChild), /ownership revoked|replaced/);
      assert.deepEqual(context.capture(parent), transfer, 'child retirement leaves the parent source owners live');

      for (const change of [
        r => r.layout.metadata.volumeLabels[0][1] = 'OTHER',
        r => r.layout.discs[0][1].tracks[0].indexes[0][1] = 9,
        r => r.recipe.cueOptions.drive = 'F',
        r => r.recipe.cueOptions = {},
        r => r.sources[1].sha256 = '0'.repeat(64),
        r => r.layout.dirs.push(root + '..\\escape'),
        r => r.fileMetadata[0][1] = { lo: -1, hi: 0 },
      ]) {
        const bad = structuredClone(transfer), target = new VirtualFS(), before = held.size; change(bad[0]);
        await assert.rejects(context.restore(target, bad));
        assert.equal(target.files.size, 0); assert.equal(target.readOnlyDrives.size, 0);
        assert.equal(held.size, before, 'failed remount closes its actual providers');
      }
      const conflict = new VirtualFS(); conflict.createDirectory(root + 'foreign');
      const before = held.size;
      await assert.rejects(context.restore(conflict, transfer), /conflicts/);
      assert(conflict.dirs.has(root + 'foreign')); assert.equal(conflict.readOnlyDrives.size, 0);
      assert.equal(held.size, before);
      const original = parent.files.get(root + 'data.bin');
      parent.files.set(root + 'data.bin', { ...original });
      assert.throws(() => context.capture(parent), /replaced/); parent.files.set(root + 'data.bin', original);
      parent.setDriveReadOnly(drive, false); assert.throws(() => context.capture(parent), /writable/);
      parent.setDriveReadOnly(drive, true);
      original.lastWriteTime = { ...original.lastWriteTime, lo: (original.lastWriteTime.lo ^ 1) >>> 0 };
      assert.throws(() => context.capture(parent), /file metadata changed/);
      original.lastWriteTime = transfer[0].fileMetadata[0][3];
      fs.renameSync(track, track + '.old'); fs.writeFileSync(track, fs.readFileSync(track + '.old'));
      assert.throws(() => context.capture(parent), /source replaced|changed/);
      await assert.rejects(context.restore(new VirtualFS(), transfer), /pin mismatch/);
      const owners = parent.readonlyMediaContexts[0].sourceOwners;
      lifetime.emit('exit'); assert(owners.every(p => p.fd === null), 'CLI retirement closes all live owners');
      for (const m of media) mediaCli.closeMedia(m);
      assert.throws(() => context.capture(child), /ownership revoked|replaced/);
    }
    // Fail during analysis and after a previous part opened. Neither may leak.
    for (const missing of [false, true]) {
      const dir = path.join(tmp, missing ? 'missing' : 'invalid'); fs.mkdirSync(dir);
      const cue = path.join(dir, 'bad.cue');
      fs.writeFileSync(cue, 'FILE "bad.bin" BINARY\n TRACK 01 MODE1/2048\n INDEX 01 00:00:00\n');
      if (!missing) fs.writeFileSync(path.join(dir, 'bad.bin'), Buffer.alloc(2048));
      const before = held.size;
      await assert.rejects(mount({ cue }, new VirtualFS(), new EventEmitter()));
      assert.equal(held.size, before, 'registration failure closes all opened providers');
    }
    // The full pins precede parsing: changing even the same source inode while
    // analysis is in flight must fail ownership registration and close it.
    const changing = path.join(tmp, 'changing'); fs.mkdirSync(changing);
    const changingCue = path.join(changing, 'disc.cue'), changingTrack = path.join(changing, 'data.bin');
    fs.writeFileSync(changingCue, 'FILE "data.bin" BINARY\n TRACK 01 MODE1/2048\n INDEX 01 00:00:00\n');
    fs.writeFileSync(changingTrack, tinyIso());
    const importer = require('../lib/media-import'), analyze = importer.analyzeCueBundle;
    const before = held.size;
    importer.analyzeCueBundle = async (...args) => {
      const plan = await analyze(...args), changed = fs.readFileSync(changingTrack);
      changed[19 * 2048] ^= 1; fs.writeFileSync(changingTrack, changed);
      // Some filesystems coalesce timestamps for immediate same-sized writes.
      // Give this stat-identity control a definite, distinct source timestamp.
      fs.utimesSync(changingTrack, new Date('1998-08-08T12:00:00Z'), new Date('1998-08-08T12:00:00Z'));
      return plan;
    };
    try { await assert.rejects(mount({ cue: changingCue }, new VirtualFS(), new EventEmitter()), /source changed/); }
    finally { importer.analyzeCueBundle = analyze; }
    assert.equal(held.size, before, 'source change during analysis retires every acquired provider');
    // Registered pure audio keeps its existing path and registry volume label.
    const cue = path.join(tmp, 'audio.cue'); fs.writeFileSync(path.join(tmp, 'audio.bin'), Buffer.alloc(2352));
    fs.writeFileSync(cue, 'FILE "audio.bin" BINARY\n TRACK 01 AUDIO\n INDEX 01 00:00:00\n');
    const audioVfs = new VirtualFS();
    await mount({ cue, drive: 'G', volumeLabel: 'REGISTERED_AUDIO' }, audioVfs, new EventEmitter());
    assert.equal(audioVfs.cdAudioDrives.get('g').volumeLabel, 'REGISTERED_AUDIO');
    assert.equal(audioVfs.readonlyMediaContexts, undefined);
    assert.equal(held.size, 0, 'no fixture source descriptor survives retirement');
    console.log('PASS actual registered data/mixed CUE path, source-owned lazy child remount, bytes/label/audio/metadata/readonly, failure/replacement/retirement controls, pure audio unchanged');
  } finally {
    for (const lifetime of lifetimes) lifetime.emit('exit');
    for (const media of opened) mediaCli.closeMedia(media);
    for (const fd of held.keys()) close(fd);
    fs.openSync = open; fs.closeSync = close;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

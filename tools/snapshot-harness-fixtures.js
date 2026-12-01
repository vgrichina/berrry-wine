'use strict';
// tools/snapshot-harness-fixtures.js -- tiny generated guests for snapshot
// VERIFY rows whose host state no registered app reaches on a short route.
//
//   tl;dr
//   const { make } = require('./snapshot-harness-fixtures');
//   const args = make('mapping', dir);   // writes dir/maptest.exe + dir/stream.bin
//   node test/run.js ...args --lazy-ranges ...
//
//   mapping  CreateFileA a 4 MB file mounted with --vfs-stream (async range
//            reads, 1 MB chunks), CreateFileMappingA it, then four times:
//            MapViewOfFile a 64 KB view at i MB (each parks on IO_WAIT for a
//            chunk not yet read), Sleep(300) with the view mapped, sum its
//            dwords, UnmapViewOfFile. Then close both handles, idle 3 s, and
//            ExitProcess(sum). The sum folds in each view address and each
//            Unmap result, so a restore that lost the section handle, the
//            view or the parked operation ends with a different exit code
//            and memory. Save points: the loop top right after a fill
//            (operation ready, retry pending) and the Sleeps (view live).
//   namedwait  finite waits on a named event no other process holds (see
//            namedWaitFixture); needs no file.
//   sharedwait a parent and its --spawn-processes child waiting on two named
//            events they share (see sharedWaitFixture).
//
// Deterministic bytes; generating a fixture does not run the emulator.
const fs = require('fs');
const path = require('path');

const BASE = 0x400000;

// A one-section PE (.text RWX at RVA 0x1000) importing from kernel32.dll.
function makePe(api, code, data) {
  const b = Buffer.alloc(0x3200), p = 0x80, o = p + 24, s = o + 0xe0;
  const raw = rva => rva - 0x1000 + 0x200;
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(p, 0x3c);
  b.writeUInt32LE(0x4550, p); b.writeUInt16LE(0x14c, p + 4);
  b.writeUInt16LE(1, p + 6); b.writeUInt16LE(0xe0, p + 20); b.writeUInt16LE(0x010f, p + 22);
  b.writeUInt16LE(0x10b, o); b.writeUInt32LE(0x3000, o + 4); b.writeUInt32LE(0x2000, o + 16); b.writeUInt32LE(BASE, o + 28);
  b.writeUInt32LE(0x1000, o + 32); b.writeUInt32LE(0x200, o + 36);
  b.writeUInt16LE(4, o + 40); b.writeUInt16LE(4, o + 48);
  b.writeUInt32LE(0x4000, o + 56); b.writeUInt32LE(0x200, o + 60);
  b.writeUInt16LE(2, o + 68); b.writeUInt32LE(0x100000, o + 72); b.writeUInt32LE(0x1000, o + 76);
  b.writeUInt32LE(0x100000, o + 80); b.writeUInt32LE(0x1000, o + 84); b.writeUInt32LE(16, o + 92);
  b.write('.text', s); b.writeUInt32LE(0x3000, s + 8); b.writeUInt32LE(0x1000, s + 12);
  b.writeUInt32LE(0x3000, s + 16); b.writeUInt32LE(0x200, s + 20); b.writeUInt32LE(0xe0000060, s + 36);
  // Imports: descriptor @0x1800, INT @0x1840, IAT @0x1900, names @0x1a00.
  b.writeUInt32LE(0x1800, o + 104); b.writeUInt32LE(40, o + 108);
  b.writeUInt32LE(0x1900, o + 96 + 12 * 8); b.writeUInt32LE(api.length * 4 + 4, o + 96 + 12 * 8 + 4);
  b.writeUInt32LE(0x1840, raw(0x1800)); b.writeUInt32LE(0x19f0, raw(0x180c)); b.writeUInt32LE(0x1900, raw(0x1810));
  b.write('kernel32.dll\0', raw(0x19f0));
  let cursor = 0x1a00;
  api.forEach((name, i) => {
    b.writeUInt32LE(cursor, raw(0x1840 + i * 4)); b.writeUInt32LE(cursor, raw(0x1900 + i * 4));
    b.write(name + '\0', raw(cursor + 2)); cursor += (name.length + 4) & ~1;
  });
  code.copy(b, raw(0x2000));
  for (const [rva, bytes] of data) Buffer.from(bytes).copy(b, raw(rva));
  return b;
}

// Two-pass label assembler over byte arrays: ['jb8', 'label'] / ['jb32', 'label'].
function assemble(parts) {
  const out = [], labels = {}, fix = [];
  for (const x of parts) {
    if (typeof x === 'string') { labels[x] = out.length; continue; }
    if (Array.isArray(x) && typeof x[0] === 'string') {
      const [op, label] = x;
      if (op === 'jb8') { out.push(0x72, 0); fix.push([out.length - 1, label, 1]); }
      else if (op === 'jb32') { out.push(0x0f, 0x82, 0, 0, 0, 0); fix.push([out.length - 4, label, 4]); }
      else throw new Error(op);
      continue;
    }
    out.push(...x);
  }
  const buf = Buffer.from(out);
  for (const [at, label, n] of fix) {
    const rel = labels[label] - (at + n);
    if (n === 1) { if (rel < -128 || rel > 127) throw new Error('rel8 range'); buf.writeInt8(rel, at); }
    else buf.writeInt32LE(rel, at);
  }
  return buf;
}
const le = v => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

function mappingFixture(dir) {
  const API = ['CreateFileA', 'CreateFileMappingA', 'MapViewOfFile', 'UnmapViewOfFile', 'Sleep', 'CloseHandle', 'ExitProcess'];
  const iat = n => BASE + 0x1900 + API.indexOf(n) * 4;
  const call = n => [0xff, 0x15, ...le(iat(n))];
  const PATH = BASE + 0x2800, SUM = BASE + 0x2900;
  const code = assemble([
    [0x6a, 0x00, 0x68, ...le(0x80), 0x6a, 0x03, 0x6a, 0x00, 0x6a, 0x01, 0x68, ...le(0x80000000), 0x68, ...le(PATH)],
    call('CreateFileA'), [0x89, 0xc6],                                     // esi = hFile
    [0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x02, 0x6a, 0x00, 0x56],
    call('CreateFileMappingA'), [0x89, 0xc7],                              // edi = hMap
    [0x31, 0xdb, 0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],                     // ebx = 0; sum = 0
    'loop',
    [0x68, ...le(0x10000), 0x89, 0xd8, 0xc1, 0xe0, 0x14, 0x50, 0x6a, 0x00, 0x6a, 0x04, 0x57],
    call('MapViewOfFile'), [0x89, 0xc5, 0x01, 0x05, ...le(SUM)],          // ebp = view; sum += view
    [0x68, ...le(300)], call('Sleep'),
    [0x31, 0xc9, 0x31, 0xd2],
    'sum', [0x03, 0x54, 0x8d, 0x00, 0x41, 0x81, 0xf9, ...le(0x4000)], ['jb8', 'sum'],
    [0x01, 0x15, ...le(SUM), 0x55], call('UnmapViewOfFile'), [0x01, 0x05, ...le(SUM)],
    [0x43, 0x83, 0xfb, 0x04], ['jb32', 'loop'],
    [0x57], call('CloseHandle'), [0x01, 0x05, ...le(SUM), 0x56], call('CloseHandle'), [0x01, 0x05, ...le(SUM)],
    [0x68, ...le(3000)], call('Sleep'),
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const exe = makePe(API, code, [[PATH - BASE, Buffer.from('c:\\stream.bin\0')]]);
  const data = Buffer.alloc(4 << 20);
  for (let i = 0; i < data.length; i += 4) data.writeUInt32LE(Math.imul(i, 2654435761) >>> 0, i);
  fs.mkdirSync(dir, { recursive: true });
  const exePath = path.join(dir, 'maptest.exe'), dataPath = path.join(dir, 'stream.bin');
  fs.writeFileSync(exePath, exe); fs.writeFileSync(dataPath, data);
  return [`--exe=${exePath}`, `--vfs-stream=${dataPath}=c:\\stream.bin`];
}

// namedwait: CreateEventA(auto-reset, unsignaled, "snapref-harness-event")
// -- a named event, so the CLI routes it through the named-event authority
// although no other process holds it -- then four WaitForSingleObject(h,
// 300) that time out, SetEvent + one that is signaled, CloseHandle,
// ExitProcess(sum of the results). The timeouts are what a snapshot session
// times on the guest clock; a restore that lost the wait (or timed it on
// the wall) ends with a different sum or batch.
function namedWaitFixture(dir) {
  const API = ['CreateEventA', 'WaitForSingleObject', 'SetEvent', 'CloseHandle', 'ExitProcess'];
  const iat = n => BASE + 0x1900 + API.indexOf(n) * 4;
  const call = n => [0xff, 0x15, ...le(iat(n))];
  const NAME = BASE + 0x2800, SUM = BASE + 0x2900;
  const code = assemble([
    [0x68, ...le(NAME), 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00], call('CreateEventA'), [0x89, 0xc6],   // esi = hEvent
    [0x31, 0xdb, 0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    'loop', [0x68, ...le(300), 0x56], call('WaitForSingleObject'), [0x01, 0x05, ...le(SUM)],
    [0x43, 0x83, 0xfb, 0x04], ['jb8', 'loop'],
    [0x56], call('SetEvent'), [0x01, 0x05, ...le(SUM)],
    [0x68, ...le(300), 0x56], call('WaitForSingleObject'), [0x01, 0x05, ...le(SUM)],
    [0x68, ...le(300), 0x56], call('WaitForSingleObject'), [0x01, 0x05, ...le(SUM)],
    [0x56], call('CloseHandle'), [0x01, 0x05, ...le(SUM)],
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const exe = makePe(API, code, [[NAME - BASE, Buffer.from('snapref-harness-event\0')]]);
  fs.mkdirSync(dir, { recursive: true });
  const exePath = path.join(dir, 'namedwait.exe');
  fs.writeFileSync(exePath, exe);
  return [`--exe=${exePath}`];
}

// sharedwait: a process tree on two shared auto-reset events. The parent
// creates "snapref-ping" and "snapref-pong", starts c:\sharedchild.exe and
// waits on pong twice (300 ms, both time out: nobody has signaled it); then six times SetEvent(ping) + WaitForSingleObject(pong,
// 2000), one last wait on pong that times out (200), ExitProcess(sum). The
// child opens both events and loops WaitForSingleObject(ping, 100): a
// timeout (the parent is still in its first waits) adds 0x102 and waits again, a signal
// answers SetEvent(pong); after six it exits with its sum. Each side's waits
// are finite waits on an event the other process holds -- the authority
// waits a process tree times on the guest clock.
function sharedWaitFixture(dir) {
  const PAPI = ['CreateEventA', 'CreateProcessA', 'SetEvent', 'WaitForSingleObject', 'ExitProcess'];
  const CAPI = ['CreateEventA', 'WaitForSingleObject', 'SetEvent', 'ExitProcess'];
  const caller = api => n => [0xff, 0x15, ...le(BASE + 0x1900 + api.indexOf(n) * 4)];
  const PING = BASE + 0x2800, PONG = BASE + 0x2820, CMD = BASE + 0x2840, SUM = BASE + 0x2900;
  const SI = BASE + 0x2a00, PI = BASE + 0x2a80;
  const event = (name, call) => [[0x68, ...le(name), 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00], call('CreateEventA')];
  const wait = (h, ms, call) => [[0x68, ...le(ms), h], call('WaitForSingleObject'), [0x01, 0x05, ...le(SUM)]];
  let call = caller(PAPI);
  const parent = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    ...event(PING, call), [0x89, 0xc6], ...event(PONG, call), [0x89, 0xc7],   // esi = ping, edi = pong
    [0x68, ...le(PI), 0x68, ...le(SI), 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00,
      0x68, ...le(CMD), 0x6a, 0x00], call('CreateProcessA'), [0x01, 0x05, ...le(SUM)],
    ...wait(0x57, 300, call), ...wait(0x57, 300, call),
    [0x31, 0xdb],
    'loop', [0x56], call('SetEvent'), ...wait(0x57, 2000, call), [0x43, 0x83, 0xfb, 0x06], ['jb8', 'loop'],
    ...wait(0x57, 200, call),
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const si = Buffer.alloc(68); si.writeUInt32LE(68, 0);
  const names = [[PING - BASE, Buffer.from('snapref-ping\0')], [PONG - BASE, Buffer.from('snapref-pong\0')]];
  const parentExe = makePe(PAPI, parent, [...names, [CMD - BASE, Buffer.from('c:\\sharedchild.exe\0')], [SI - BASE, si]]);
  call = caller(CAPI);
  const child = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    ...event(PING, call), [0x89, 0xc6], ...event(PONG, call), [0x89, 0xc7],
    [0x31, 0xdb],
    'top', ...wait(0x56, 100, call),
    [0x83, 0xf8, 0x01], ['jb8', 'signaled'],          // eax == 0: signaled
    [0xf9], ['jb8', 'top'],                           // stc; jb = jmp
    'signaled', [0x57], call('SetEvent'), [0x43, 0x83, 0xfb, 0x06], ['jb8', 'top'],
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const childExe = makePe(CAPI, child, names);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, 'sharedwait.exe'), c = path.join(dir, 'sharedchild.exe');
  fs.writeFileSync(p, parentExe); fs.writeFileSync(c, childExe);
  return [`--exe=${p}`, `--vfs-mount=${c}=c:\\sharedchild.exe`, '--spawn-processes'];
}

const FIXTURES = { mapping: mappingFixture, namedwait: namedWaitFixture, sharedwait: sharedWaitFixture };
function make(name, dir) {
  if (!FIXTURES[name]) throw new Error(`no harness fixture ${name}`);
  return FIXTURES[name](dir);
}
module.exports = { make, makePe, assemble, FIXTURES };

if (require.main === module) {
  const [name, dir] = process.argv.slice(2);
  console.log(make(name, path.resolve(dir || '.')).join(' '));
}

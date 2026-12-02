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
//   comserver  cross-process COM through a local server the client launches.
//   comsibling the same client and server, both started by a launcher: the
//            server is the client's sibling, not its descendant.
//   xsend    a child process SendMessage's the parent's window.
//
// Deterministic bytes; generating a fixture does not run the emulator.
const fs = require('fs');
const path = require('path');

const BASE = 0x400000;

// A one-section PE (.text RWX at RVA 0x1000) importing from kernel32.dll
// (api: names), or from several DLLs (api: { 'dll': [names] }, in order;
// each DLL's IAT follows the previous one's null slot -- iatOf() below).
function makePe(api, code, data) {
  const dlls = Array.isArray(api) ? [['kernel32.dll', api]] : Object.entries(api);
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
  const slots = dlls.reduce((n, [, names]) => n + names.length + 1, 0);
  // INT after the descriptors: 0x1840 for up to two DLLs (the original
  // layout), 0x1860 for three.
  const int = dlls.length > 2 ? 0x1860 : 0x1840;
  if (dlls.length > 3 || slots > (0x1900 - int) / 4) throw new Error('makePe: import tables overflow');
  b.writeUInt32LE(0x1900, o + 96 + 12 * 8); b.writeUInt32LE(slots * 4, o + 96 + 12 * 8 + 4);
  let cursor = 0x1a00, slot = 0;
  dlls.forEach(([dll, names], d) => {
    const desc = 0x1800 + d * 20;
    // The first DLL's name sits at 0x19f0 (as it always has); others follow the hint names.
    const nameAt = d === 0 ? 0x19f0 : 0;
    b.writeUInt32LE(int + slot * 4, raw(desc)); b.writeUInt32LE(0x1900 + slot * 4, raw(desc + 16));
    if (nameAt) { b.writeUInt32LE(nameAt, raw(desc + 12)); b.write(dll + '\0', raw(nameAt)); }
    names.forEach(name => {
      b.writeUInt32LE(cursor, raw(int + slot * 4)); b.writeUInt32LE(cursor, raw(0x1900 + slot * 4));
      b.write(name + '\0', raw(cursor + 2)); cursor += (name.length + 4) & ~1; slot++;
    });
    slot++;
  });
  dlls.slice(1).forEach(([dll], i) => {
    b.writeUInt32LE(cursor, raw(0x1800 + (i + 1) * 20 + 12)); b.write(dll + '\0', raw(cursor)); cursor += (dll.length + 2) & ~1;
  });
  if (cursor > 0x2000) throw new Error('makePe: import names overflow');
  code.copy(b, raw(0x2000));
  for (const [rva, bytes] of data) Buffer.from(bytes).copy(b, raw(rva));
  return b;
}

// Two-pass label assembler over byte arrays: ['jb8' | 'jne8' | 'je8' | 'jmp8', 'label'] / ['jb32', 'label'].
function assemble(parts) {
  const out = [], labels = {}, fix = [];
  for (const x of parts) {
    if (typeof x === 'string') { labels[x] = out.length; continue; }
    if (Array.isArray(x) && typeof x[0] === 'string') {
      const [op, label] = x;
      const short = { jb8: 0x72, je8: 0x74, jne8: 0x75, jmp8: 0xeb }[op];
      if (short) { out.push(short, 0); fix.push([out.length - 1, label, 1]); }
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
// The IAT slot of dll!name in a makePe({ dll: [names] }) image.
function iatOf(dlls, dll, name) {
  let slot = 0;
  for (const [d, names] of Object.entries(dlls)) {
    if (d === dll) { const i = names.indexOf(name); if (i < 0) break; return BASE + 0x1900 + (slot + i) * 4; }
    slot += names.length + 1;
  }
  throw new Error(`no import ${dll}!${name}`);
}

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

// comserver: cross-process COM through a real local server. The client
// (advapi32 RegSetValueA, so the run needs no registry import) registers HKCR\CLSID\{5A17C0DE-...}\LocalServer32 = c:\comserver.exe,
// creates the named manual-reset event "snapref-com-done", and
// CoCreateInstance(CLSCTX_LOCAL_SERVER, IID_IUnknown): the COM runtime
// launches the server (a --spawn-processes child), which
// CoRegisterClassObject's a static factory and waits on the event in
// 100 ms slices; the client gets an owned proxy. Then six times: a remote
// QueryInterface(IID_IClassFactory) on the proxy (a request row the server
// drains, answered with the HRESULT its marshaler reaches) and a 300 ms
// wait with the proxy held. Release (the server's export retires), SetEvent,
// a 500 ms wait, CoUninitialize, ExitProcess(sum of every result). The
// server revokes its class and exits with its sum plus its live refcount.
// Save points in the waits hold a proxy lease, an export, a class
// registration and an OXID on both sides; a restore that lost any of them,
// or drew a different identity afterwards, ends in a different exit or memory.
function comServerFixture(dir) {
  const CLIENT = { 'kernel32.dll': ['CreateEventA', 'SetEvent', 'WaitForSingleObject', 'ExitProcess'],
    'ole32.dll': ['CoInitialize', 'CoCreateInstance', 'CoUninitialize'], 'advapi32.dll': ['RegSetValueA'] };
  const SERVER = { 'kernel32.dll': ['CreateEventA', 'WaitForSingleObject', 'ExitProcess'],
    'ole32.dll': ['CoInitialize', 'CoRegisterClassObject', 'CoRevokeClassObject'] };
  const at = n => BASE + n;
  // Shared data layout (both images).
  const CLSID = at(0x2c00), IID_UNK = at(0x2c10), IID_CF = at(0x2c20), DONE = at(0x2c40), KEY = at(0x2c60),
    CMD = at(0x2ca0), SUM = at(0x2d00), PROXY = at(0x2d04), OUT = at(0x2d08), COOKIE = at(0x2d0c), REFS = at(0x2d10),
    FACTORY = at(0x2d20), OBJ = at(0x2d24), FV = at(0x2d40), OV = at(0x2d60),
    QI = at(0x2800), ADDREF = at(0x2840), RELEASE = at(0x2860), CREATE = at(0x2880), LOCK = at(0x28c0);
  const clsid = Buffer.from([0xde, 0xc0, 0x17, 0x5a, 0, 0, 0, 0x40, 0x80, 0, 0, 0, 0, 0, 0xc0, 0xde]);
  const iid = d1 => Buffer.from([d1, 0, 0, 0, 0, 0, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0x46]);
  const common = [[CLSID - BASE, clsid], [IID_UNK - BASE, iid(0)], [IID_CF - BASE, iid(1)],
    [DONE - BASE, Buffer.from('snapref-com-done\0')]];
  const addSum = [0x01, 0x05, ...le(SUM)];
  // Client.
  let call = n => [0xff, 0x15, ...le(iatOf(CLIENT, Object.keys(CLIENT).find(d => CLIENT[d].includes(n)), n))];
  const cwait = ms => [[0x68, ...le(ms), 0x57], call('WaitForSingleObject'), addSum];
  const client = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    [0x6a, 0x00], call('CoInitialize'), addSum,
    // RegSetValueA(HKEY_CLASSES_ROOT, KEY, REG_SZ, "c:\\comserver.exe", 16)
    [0x6a, 0x10, 0x68, ...le(CMD), 0x6a, 0x01, 0x68, ...le(KEY), 0x68, ...le(0x80000000)], call('RegSetValueA'), addSum,
    [0x68, ...le(DONE), 0x6a, 0x00, 0x6a, 0x01, 0x6a, 0x00], call('CreateEventA'), [0x89, 0xc7],   // edi = done
    [0x68, ...le(PROXY), 0x68, ...le(IID_UNK), 0x6a, 0x04, 0x6a, 0x00, 0x68, ...le(CLSID)], call('CoCreateInstance'), addSum,
    [0x8b, 0x35, ...le(PROXY)],                                                                   // esi = proxy
    [0x31, 0xdb],
    'loop',
    [0x68, ...le(OUT), 0x68, ...le(IID_CF), 0x56, 0x8b, 0x06, 0xff, 0x10], addSum,                // proxy->QI(IID_IClassFactory)
    ...cwait(300),
    [0x43, 0x83, 0xfb, 0x06], ['jb8', 'loop'],
    [0x56, 0x8b, 0x06, 0xff, 0x50, 0x08], addSum,                                                 // proxy->Release()
    [0x57], call('SetEvent'), addSum,
    [0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x01, 0x6a, 0x00], call('CreateEventA'), [0x89, 0xc7],         // edi = private, never set
    ...cwait(500),
    call('CoUninitialize'),
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  // The registration the COM runtime reads for LocalServer32.
  const keyText = 'CLSID\\{5A17C0DE-0000-4000-8000-00000000C0DE}\\LocalServer32\0';
  // Server: QI accepts IUnknown (0) and IClassFactory (1) only, so the
  // marshaler's IMarshal probe takes the standard path.
  const fn = {
    [QI]: [0x8b, 0x44, 0x24, 0x08, 0x8b, 0x00, 0x83, 0xf8, 0x01, 0x77, 0x15,
      0x8b, 0x44, 0x24, 0x0c, 0x8b, 0x4c, 0x24, 0x04, 0x89, 0x08, 0xff, 0x05, ...le(REFS), 0x31, 0xc0, 0xc2, 0x0c, 0x00,
      0x8b, 0x44, 0x24, 0x0c, 0xc7, 0x00, 0, 0, 0, 0, 0xb8, ...le(0x80004002), 0xc2, 0x0c, 0x00],
    [ADDREF]: [0xff, 0x05, ...le(REFS), 0xa1, ...le(REFS), 0xc2, 0x04, 0x00],
    [RELEASE]: [0xff, 0x0d, ...le(REFS), 0xa1, ...le(REFS), 0xc2, 0x04, 0x00],
    [CREATE]: [0x8b, 0x44, 0x24, 0x10, 0xc7, 0x00, ...le(OBJ), 0xff, 0x05, ...le(REFS), 0x31, 0xc0, 0xc2, 0x10, 0x00],
    [LOCK]: [0x31, 0xc0, 0xc2, 0x08, 0x00],
  };
  call = n => [0xff, 0x15, ...le(iatOf(SERVER, Object.keys(SERVER).find(d => SERVER[d].includes(n)), n))];
  const server = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    [0x6a, 0x00], call('CoInitialize'), addSum,
    [0x68, ...le(DONE), 0x6a, 0x00, 0x6a, 0x01, 0x6a, 0x00], call('CreateEventA'), [0x89, 0xc7],
    [0x68, ...le(COOKIE), 0x6a, 0x01, 0x6a, 0x04, 0x68, ...le(FACTORY), 0x68, ...le(CLSID)], call('CoRegisterClassObject'), addSum,
    'top', [0x6a, 0x64, 0x57], call('WaitForSingleObject'),
    [0x83, 0xf8, 0x01], ['jb8', 'done'], [0xf9], ['jb8', 'top'],
    'done', [0xff, 0x35, ...le(COOKIE)], call('CoRevokeClassObject'), addSum,
    [0xa1, ...le(REFS), 0x01, 0x05, ...le(SUM)],
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const vt = (...f) => Buffer.from(f.flatMap(le));
  const serverData = [...common, ...Object.entries(fn).map(([a, bytes]) => [Number(a) - BASE, Buffer.from(bytes)]),
    [FACTORY - BASE, vt(FV)], [OBJ - BASE, vt(OV)], [FV - BASE, vt(QI, ADDREF, RELEASE, CREATE, LOCK)], [OV - BASE, vt(QI, ADDREF, RELEASE)]];
  fs.mkdirSync(dir, { recursive: true });
  const c = path.join(dir, 'comclient.exe'), srv = path.join(dir, 'comserver.exe');
  fs.writeFileSync(c, makePe(CLIENT, client, [...common, [KEY - BASE, Buffer.from(keyText)],
    [CMD - BASE, Buffer.from('c:\\comserver.exe\0')]]));
  fs.writeFileSync(srv, makePe(SERVER, server, serverData));
  return [`--exe=${c}`, `--vfs-mount=${srv}=c:\\comserver.exe`, '--spawn-processes'];
}

// comsibling: comserver's client and server, both started by a launcher --
// server first, then (after a 1 s guest-clock wait, in which the server has
// registered its class) the client -- so the server the client's
// CoCreateInstance finds is its SIBLING. Every wait of the client (the
// activation, the remote QueryInterfaces) is on a process its own children
// cannot step: in a session it takes tree turns (lib/snapshot/process-tree.js).
// The launcher waits for the client, then the server, and exits with the sum
// of its results.
function comSiblingFixture(dir) {
  const args = comServerFixture(dir);
  const API = ['CreateProcessA', 'CreateEventA', 'WaitForSingleObject', 'ExitProcess'];
  const call = n => [0xff, 0x15, ...le(BASE + 0x1900 + API.indexOf(n) * 4)];
  const SUM = BASE + 0x2900, SRV = BASE + 0x2800, CLI = BASE + 0x2840, SI = BASE + 0x2a00, PI1 = BASE + 0x2a80, PI2 = BASE + 0x2aa0;
  const addSum = [0x01, 0x05, ...le(SUM)];
  const spawn = (cmd, pi) => [[0x68, ...le(pi), 0x68, ...le(SI), 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00,
    0x68, ...le(cmd), 0x6a, 0x00], call('CreateProcessA'), addSum];
  const code = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    ...spawn(SRV, PI1),
    [0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x01, 0x6a, 0x00], call('CreateEventA'),
    [0x68, ...le(1000), 0x50], call('WaitForSingleObject'), addSum,
    ...spawn(CLI, PI2),
    [0x6a, 0xff, 0xff, 0x35, ...le(PI2)], call('WaitForSingleObject'), addSum,
    [0x6a, 0xff, 0xff, 0x35, ...le(PI1)], call('WaitForSingleObject'), addSum,
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const si = Buffer.alloc(68); si.writeUInt32LE(68, 0);
  const launcher = path.join(dir, 'comlauncher.exe');
  fs.writeFileSync(launcher, makePe(API, code, [[SRV - BASE, Buffer.from('c:\\comserver.exe\0')],
    [CLI - BASE, Buffer.from('c:\\comclient.exe\0')], [SI - BASE, si]]));
  const client = args[0].slice('--exe='.length);
  return [`--exe=${launcher}`, args[1], `--vfs-mount=${client}=c:\\comclient.exe`, '--spawn-processes'];
}

// xsend: cross-process SendMessage. The parent registers class
// "snaprefxsend", creates a visible top-level window of it, starts
// c:\xsendchild.exe and runs GetMessage/DispatchMessage/Sleep(150) until
// WM_QUIT -- the Sleep is not a message point, so a send waits queued in the
// desktop authority meanwhile. Its
// WndProc adds wParam of each WM_USER+1 to a sum and returns the sum;
// WM_USER+2 posts WM_QUIT; anything else goes to DefWindowProcA. The child
// FindWindowA's the class (retrying every 100 ms), then six times
// SendMessageA(WM_USER+1, i) with a 200 ms Sleep between, adding each reply;
// then SendMessageA(WM_USER+2) and ExitProcess(sum). Parent exit 21, child
// exit 1+3+6+10+15+21 = 56; a restore that lost a send in flight (the
// authority's send table, the receiver's parked delivery) ends otherwise.
function xsendFixture(dir) {
  const PAPI = { 'kernel32.dll': ['CreateProcessA', 'Sleep', 'ExitProcess'],
    'user32.dll': ['RegisterClassA', 'CreateWindowExA', 'GetMessageA', 'DispatchMessageA', 'DefWindowProcA', 'PostQuitMessage'] };
  const CAPI = { 'kernel32.dll': ['Sleep', 'ExitProcess'], 'user32.dll': ['FindWindowA', 'SendMessageA'] };
  const callOf = api => n => [0xff, 0x15, ...le(iatOf(api, Object.keys(api).find(d => api[d].includes(n)), n))];
  const SUM = BASE + 0x2900, CLASS = BASE + 0x2800, TITLE = BASE + 0x2820, CMD = BASE + 0x2840,
    WC = BASE + 0x2a00, MSG = BASE + 0x2a40, SI = BASE + 0x2b00, PI = BASE + 0x2b80, PROC = BASE + 0x2c00;
  let call = callOf(PAPI);
  const wndproc = assemble([
    [0x8b, 0x44, 0x24, 0x08],                                  // eax = msg
    [0x3d, ...le(0x401)], ['jne8', 'quit'],
    [0x8b, 0x44, 0x24, 0x0c, 0x01, 0x05, ...le(SUM), 0xa1, ...le(SUM), 0xc2, 0x10, 0x00],
    'quit', [0x3d, ...le(0x402)], ['jne8', 'def'],
    [0x6a, 0x00], call('PostQuitMessage'), [0x31, 0xc0, 0xc2, 0x10, 0x00],
    'def', [0xff, 0x25, ...le(iatOf(PAPI, 'user32.dll', 'DefWindowProcA'))],
  ]);
  const parent = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    [0x68, ...le(WC)], call('RegisterClassA'),
    [0x6a, 0x00, 0x68, ...le(BASE), 0x6a, 0x00, 0x6a, 0x00, 0x68, ...le(100), 0x68, ...le(200), 0x6a, 0x00, 0x6a, 0x00,
      0x68, ...le(0x10cf0000), 0x68, ...le(TITLE), 0x68, ...le(CLASS), 0x6a, 0x00], call('CreateWindowExA'),
    [0x68, ...le(PI), 0x68, ...le(SI), 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00,
      0x68, ...le(CMD), 0x6a, 0x00], call('CreateProcessA'),
    'loop', [0x6a, 0x00, 0x6a, 0x00, 0x6a, 0x00, 0x68, ...le(MSG)], call('GetMessageA'),
    [0x85, 0xc0], ['je8', 'done'],
    [0x68, ...le(MSG)], call('DispatchMessageA'), [0x68, ...le(150)], call('Sleep'), ['jmp8', 'loop'],
    'done', [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const wc = Buffer.alloc(40);
  wc.writeUInt32LE(PROC, 4); wc.writeUInt32LE(BASE, 16); wc.writeUInt32LE(6, 28); wc.writeUInt32LE(CLASS, 36);
  const si = Buffer.alloc(68); si.writeUInt32LE(68, 0);
  const names = [[CLASS - BASE, Buffer.from('snaprefxsend\0')], [TITLE - BASE, Buffer.from('xsend\0')]];
  const parentExe = makePe(PAPI, parent, [...names, [CMD - BASE, Buffer.from('c:\\xsendchild.exe\0')],
    [WC - BASE, wc], [SI - BASE, si], [PROC - BASE, wndproc]]);
  call = callOf(CAPI);
  const child = assemble([
    [0xc7, 0x05, ...le(SUM), 0, 0, 0, 0],
    'find', [0x6a, 0x00, 0x68, ...le(CLASS)], call('FindWindowA'),
    [0x85, 0xc0], ['jne8', 'found'],
    [0x6a, 0x64], call('Sleep'), ['jmp8', 'find'],
    'found', [0x89, 0xc6, 0x31, 0xdb],                         // esi = hwnd, ebx = 0
    'loop', [0x43, 0x6a, 0x00, 0x53, 0x68, ...le(0x401), 0x56], call('SendMessageA'), [0x01, 0x05, ...le(SUM)],
    [0x68, ...le(200)], call('Sleep'),
    [0x83, 0xfb, 0x06], ['jb8', 'loop'],
    [0x6a, 0x00, 0x6a, 0x00, 0x68, ...le(0x402), 0x56], call('SendMessageA'), [0x01, 0x05, ...le(SUM)],
    [0xff, 0x35, ...le(SUM)], call('ExitProcess'),
  ]);
  const childExe = makePe(CAPI, child, names);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, 'xsend.exe'), c = path.join(dir, 'xsendchild.exe');
  fs.writeFileSync(p, parentExe); fs.writeFileSync(c, childExe);
  return [`--exe=${p}`, `--vfs-mount=${c}=c:\\xsendchild.exe`, '--spawn-processes', '--process-sends'];
}

const FIXTURES = { mapping: mappingFixture, namedwait: namedWaitFixture, sharedwait: sharedWaitFixture, comserver: comServerFixture,
  comsibling: comSiblingFixture, xsend: xsendFixture };
function make(name, dir) {
  if (!FIXTURES[name]) throw new Error(`no harness fixture ${name}`);
  return FIXTURES[name](dir);
}
module.exports = { make, makePe, assemble, iatOf, FIXTURES };

if (require.main === module) {
  const [name, dir] = process.argv.slice(2);
  console.log(make(name, path.resolve(dir || '.')).join(' '));
}

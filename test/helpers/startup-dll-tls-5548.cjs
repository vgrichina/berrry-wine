'use strict';
// Independent authored PE32 modules; no external binary or Windows oracle.
const { MiniPe, IMAGE_BASE: B } = require('./mini-pe');
const file = va => va - B - 0x1000 + 0x200;
function library(name, ordinal, raw = 13, zero = 7) {
  const p = new MiniPe({ imports: {} });
  const source = p.data('source', Buffer.from([0x61, 0x62, 0x63, 0x64, ...Array.from({ length: raw }, (_, i) => ordinal * 32 + i), 0x71, 0x72, 0x73, 0x74]));
  const guards = p.data('guards', Buffer.from('78563412abababab21436587', 'hex')), index = guards + 4;
  const dir = p.data('tls', 24), exp = p.data('exports', 40), names = p.data('names', 4), ords = p.data('ordinals', 4);
  const funcs = p.data('functions', 4), moduleName = p.data('module', name), symbol = p.data('symbol', `Block${ordinal}`);
  const reloc = p.data('reloc', 16);
  p.label('entry'); p.movEax(1); p.ret(12);
  p.label('block'); p._b(0xe8); p._d(0); const pc = p.code.length;
  p._b(0x5a, 0x8b, 0x8a); const displacement = p.code.length; p._d(0);
  p._b(0x64, 0xa1); p._d(0x2c); p._b(0x8b, 0x04, 0x88); p.ret();
  const bytes = p.build('entry'), codeAt = (p.dataCursor + 15) & ~15;
  bytes.writeInt32LE(index - (B + 0x1000 + codeAt + pc), 0x200 + codeAt + displacement);
  bytes.writeUInt16LE(0x210f, 0x44 + 18);
  const optional = 0x58, directory = (n, va, size) => { bytes.writeUInt32LE(va - B, optional + 96 + n * 8); bytes.writeUInt32LE(size, optional + 100 + n * 8); };
  bytes.fill(0, optional + 104, optional + 112); // no imports
  directory(9, dir, 24); directory(0, exp, 40); directory(5, reloc, 16);
  [source + 4, source + 4 + raw, index, 0, zero, 0].forEach((v, i) => bytes.writeUInt32LE(v, file(dir) + i * 4));
  [[12, moduleName - B], [16, 1], [20, 1], [24, 1], [28, funcs - B], [32, names - B], [36, ords - B]].forEach(([o,v]) => bytes.writeUInt32LE(v, file(exp) + o));
  bytes.writeUInt32LE(symbol - B, file(names)); bytes.writeUInt32LE(0x1000 + codeAt + p.labels.get('block'), file(funcs));
  bytes.writeUInt32LE((dir - B) & ~4095, file(reloc)); bytes.writeUInt32LE(16, file(reloc) + 4);
  for (let i = 0; i < 3; i++) bytes.writeUInt16LE(0x3000 | ((dir - B + i * 4) & 4095), file(reloc) + 8 + i * 2);
  return { name, bytes, indexRva: index - B, sourceRva: source - B, raw, zero, ordinal };
}
module.exports = function fixture({ count = 15, modules = 1, exeTls = false, rounds = 2, layouts = [] } = {}) {
  const dlls = Array.from({ length: modules }, (_, i) => library(i ? 'BLUE.dll' : 'RED.dll', i + 1, ...(layouts[i] || [13 + i, 7 + i])));
  const imports = { 'KERNEL32.dll': ['CreateThread', 'WaitForSingleObject', 'GetCurrentThreadId', 'ExitThread', 'ExitProcess', 'OutputDebugStringA', 'Sleep', 'CloseHandle', 'GetExitCodeThread', 'TlsAlloc'] };
  for (const d of dlls) imports[d.name] = [`Block${d.ordinal}`];
  const p = new MiniPe({ imports }), rows = p.data('rows', 17 * 16), failure = p.data('failure', 4), done = p.data('done', 4);
  const gate = p.data('gate', 4), started = p.data('started', 4), handles = p.data('handles', count * 4), tids = p.data('tids', count * 4), code = p.data('code', 4), dynamic = p.data('dynamic', 4);
  const source = p.data('exe-source', Buffer.from('1122334455667788', 'hex')), idx = p.data('exe-index', 4), dir = p.data('tls', 24), array = p.data('callbacks', 8);
  const failures = [];
  const check = (v, label) => { p.cmpEax(v); const target = 'fail' + failures.length; failures.push([target, label]); p.jnz(target); };
  const nonzero = label => { p.testEax(); const target = 'fail' + failures.length; failures.push([target, label]); p.jz(target); };
  const tid = () => { p.callImport('GetCurrentThreadId'); p._b(0x89, 0xc3, 0xc1, 0xe3, 4, 0x81, 0xc3); p._d(rows); };
  const checkDll = (d, changed = false, primary = false) => {
    p.callImport(`Block${d.ordinal}`); nonzero('missing-DLL-block-' + d.ordinal); p._b(0x89, 0xc6);
    p._b(0x89, 0x73, d.ordinal * 4);
    for (let i = 0; i < d.raw + d.zero; i++) {
      p._b(0x0f, 0xb6, 0x86); p._d(i);
      if (i === 0 && changed && !primary) { p._b(0x89, 0xd9, 0x81, 0xe9); p._d(rows); p._b(0xc1, 0xe9, 4, 0x39, 0xc8); const t = 'fail' + failures.length; failures.push([t, 'sibling-mutation']); p.jnz(t); }
      else check(i === 0 && changed ? 0xf1 : i < d.raw ? d.ordinal * 32 + i : 0, 'DLL-template-zero-' + d.ordinal + '-' + i);
    }
    if (!changed) { p._b(0xc6, 0x06, primary ? 0xf1 : 0); if (!primary) { p._b(0x89, 0xd8, 0x2d); p._d(rows); p._b(0xc1, 0xe8, 4, 0x88, 0x06); } }
  };
  p.label('callback'); p._b(0x53, 0x56); tid();
  p._b(0x83, 0x7c, 0x24, 16, 3); p.jnz('callback-attach');
  for (const d of dlls) checkDll(d, true);
  p.jmp('callback-return'); p.label('callback-attach');
  p._b(0x83, 0x7c, 0x24, 16, 2); p.jnz('callback-return');
  for (const d of dlls) { p.callImport(`Block${d.ordinal}`); nonzero('callback-DLL-before-entry'); if (d.raw + d.zero) { p._b(0x0f, 0xb6, 0x00); check(d.raw ? d.ordinal * 32 : 0, 'callback-DLL-template'); } }
  p.label('callback-return'); p._b(0x5e, 0x5b); p.ret(12);
  p.label('thread'); p._b(0x53, 0x56); tid();
  for (const d of dlls) checkDll(d);
  // One writer per public TID: readiness must not be a shared INC RMW.
  p.label('ready-producer'); p._b(0xc7, 0x43, 12); p._d(1); p.label('wait-gate'); p.loadEax(gate); p.testEax(); p.jnz('after-gate'); p.push(1); p.callImport('Sleep'); p.jmp('wait-gate');
  p.label('after-gate'); for (const d of dlls) checkDll(d, true);
  p._b(0x5e, 0x5b); p.callImport('GetCurrentThreadId'); p._b(0xa8, 1); p.jz('returned');
  p.push(0xfedcba98); p.callImport('ExitThread'); p.label('returned'); p.movEax(0xfedcba98); p.ret(4);
  p.label('entry'); tid(); check(1,'primary actual TID 1'); for (const d of dlls) checkDll(d, false, true);
  p.callImport('TlsAlloc'); p.storeEax(dynamic);
  for (let round = 0; round < rounds; round++) {
    const activeCount = round ? 1 : count;
    p.movEax(0); p.storeEax(gate); p.storeEax(started);
    // A public wait completes before asynchronous Worker retirement. Reuse
    // may therefore choose any free TID, not necessarily public TID 2.
    for (let i = 0; i < (round ? 15 : activeCount); i++) p.storeEax(rows + (i + 2) * 16 + 12);
    for (let i = 0; i < activeCount; i++) {
      for (const v of [tids + i * 4, 0, 0]) p.push(v);
      p.pushLabel('thread'); p.push(0); p.push(0); p.callImport('CreateThread'); nonzero('CreateThread'); p.storeEax(handles + i * 4);
      p.loadEax(tids+i*4);
      if (!round) check(i+2,'actual TID 2..16');
      else { p._b(0x83,0xe8,2,0x83,0xf8,14,0x0f,0x96,0xc0,0x0f,0xb6,0xc0); check(1,'reused public TID 2..16'); }
    }
    for (let i = 0; i < activeCount; i++) {
      const ready = `ready${round}-${i}`, next = `ready-next${round}-${i}`;
      p.label(ready);
      if (!round) p.loadEax(rows + (i + 2) * 16 + 12);
      else { p.loadEax(tids + i * 4); p._b(0xc1,0xe0,4,0x8b,0x80); p._d(rows + 12); }
      p.cmpEax(1); p.jz(next); p.push(1); p.callImport('Sleep'); p.jmp(ready); p.label(next);
    }
    // Observational summary retained for cooperative snapshot tests. Only the
    // primary writes it, after checking every distinct worker slot exactly.
    p.movEax(activeCount); p.storeEax(started);
    p.label('release' + round); p.movEax(1); p.storeEax(gate);
    for (let i = 0; i < activeCount; i++) { p.push(0xffffffff); p.pushMem(handles + i * 4); p.callImport('WaitForSingleObject'); check(0, 'Wait'); p.push(code); p.pushMem(handles + i * 4); p.callImport('GetExitCodeThread'); check(1, 'GetExitCode'); p.loadEax(code); check(0xfedcba98, 'DWORD'); p.pushMem(handles + i * 4); p.callImport('CloseHandle'); }
    tid(); for (const d of dlls) checkDll(d, true, true);
  }
  p.movEax(0x55480001); p.storeEax(done); p.push(p.data('pass', '5548:PASS')); p.callImport('OutputDebugStringA'); p.push(37); p.callImport('ExitProcess');
  for (const [label, why] of failures) { p.label(label); p.movEax(failures.findIndex(x => x[0] === label) + 1); p.storeEax(failure); p.push(p.data(label, '5548:FAIL:' + why)); p.callImport('OutputDebugStringA'); p.push(254); p.callImport('ExitProcess'); }
  p.dataLabel('callbacks', 0, 'callback');
  const bytes = p.build('entry');
  if (exeTls) { bytes.writeUInt32LE(dir - B, 0x58 + 96 + 9 * 8); bytes.writeUInt32LE(24, 0x58 + 100 + 9 * 8); [source, source + 8, idx, array, 9, 0].forEach((v,i) => bytes.writeUInt32LE(v, file(dir) + i * 4)); }
  const codeAt = (p.dataCursor + 15) & ~15;
  const readiness = { producer: B + 0x1000 + codeAt + p.labels.get('ready-producer'), wait: B + 0x1000 + codeAt + p.labels.get('ready0-0'), release: B + 0x1000 + codeAt + p.labels.get('release0'), slots: Array.from({length: count}, (_, i) => rows + (i + 2) * 16 + 12) };
  return { bytes, dlls, rows, failure, done, started, gate, count, rounds, dynamic, readiness, failures: failures.map(x => x[1]) };
};

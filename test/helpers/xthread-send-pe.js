#!/usr/bin/env node
'use strict';
// xthread-send-pe.js -- the cross-thread SendMessage snapshot fixture
// (test/binaries/snapshot/xthread-send.exe; corpus row threads-xthread-send).
//
//   tl;dr
//   node test/helpers/xthread-send-pe.js [--workers] [OUT.exe]   writes the fixture
//   main  registers classes XB/XM, creates its own window M, starts thread
//         B, then forever: SendMessageA(hwndB, 0x401), pump its own queue,
//         Sleep(20).
//   B     creates window B, runs GetMessage/DispatchMessage.
//   B's WndProc(0x401), i.e. the receiver mid-dispatch: a 200000-iteration
//         loop, IDirectDraw::WaitForVerticalBlank (parks the frame until the
//         next 1/60 s of guest time), a NESTED SendMessageA(hwndM, 0x402)
//         back to main (A -> B -> A), another 100000-iteration loop, returns
//         0x1234.
//   After the nested send B's WndProc waits for a second vertical blank.
//   M's WndProc(0x402) counts and returns 0x5678. (It does not wait for a
//         vblank: on the cooperative backend a main thread whose nested
//         WndProc parks never resumes its own send -- a pre-existing hang
//         found while building this fixture, reported, not fixed here.)
//   The DirectDraw object is made once by main before B starts.
//   --workers (build({ threadSender: true }), xthread-send-workers.exe): a
//   third thread C owns window M and runs the send loop, and main only
//   sleeps, so on the Worker backend sender and receiver are both Workers.
//   Counters (absolute addresses, see layout()): sends, nested, mHandled,
//   bWork, lastResult. Deterministic bytes: the test compares the committed
//   exes with this generator's output
//   (test/test-xthread-send-fixture.js).
const { MiniPe } = require('./mini-pe');

function build({ threadSender = false } = {}) {
  const pe = new MiniPe({ imports: {
    'KERNEL32.dll': ['CreateThread', 'Sleep', 'ExitThread'],
    'DDRAW.dll': ['DirectDrawCreate'],
    'USER32.dll': ['RegisterClassA', 'CreateWindowExA', 'SendMessageA', 'PeekMessageA',
      'GetMessageA', 'DispatchMessageA', 'DefWindowProcA'],
  } });
  for (const n of ['pdd', 'hwndB', 'hwndM', 'sends', 'nested', 'mHandled', 'bWork', 'lastResult']) pe.data(n, 4);
  pe.data('msgM', 28); pe.data('msgB', 28);
  pe.data('classB', 'XB'); pe.data('classM', 'XM'); pe.data('title', 'x');
  const wndclass = (name, cls) => {
    const b = Buffer.alloc(40);
    b.writeUInt32LE(0x400000, 16);           // hInstance
    b.writeUInt32LE(pe.addr(cls), 36);       // lpszClassName
    pe.data(name, b);
  };
  wndclass('wcB', 'classB'); wndclass('wcM', 'classM');
  pe.dataLabel('wcB', 4, 'wndprocB'); pe.dataLabel('wcM', 4, 'wndprocM');

  const createWindow = cls => {
    // CreateWindowExA(0, cls, "x", 0, 0, 0, 10, 10, 0, 0, hInstance, 0)
    pe.push(0); pe.push(0x400000); pe.push(0); pe.push(0); pe.push(10); pe.push(10);
    pe.push(0); pe.push(0); pe.push(0); pe.pushData('title'); pe.pushData(cls); pe.push(0);
    pe.callImport('CreateWindowExA');
  };

  const waitVblank = () => {
    // IDirectDraw::WaitForVerticalBlank(pdd, DDWAITVB_BLOCKBEGIN, NULL)
    pe.push(0); pe.push(1); pe.loadEax('pdd'); pe.pushEax(); pe.movEcxFromEaxPtr(); pe.callEcxDisp8(0x58);
  };

  pe.label('main');
  pe.push(0); pe.pushData('pdd'); pe.push(0); pe.callImport('DirectDrawCreate');
  pe.pushData('wcB'); pe.callImport('RegisterClassA');
  pe.pushData('wcM'); pe.callImport('RegisterClassA');
  const startThread = label => {
    pe.push(0); pe.push(0); pe.push(0); pe.pushLabel(label); pe.push(0); pe.push(0);
    pe.callImport('CreateThread');
  };
  if (threadSender) {
    startThread('threadB');
    startThread('threadC');
    pe.label('mainIdle');
    pe.push(50); pe.callImport('Sleep'); pe.jmp('mainIdle');
    pe.label('threadC');
  }
  createWindow('classM'); pe.storeEax('hwndM');
  if (!threadSender) startThread('threadB');
  pe.label('waitB');
  pe.push(10); pe.callImport('Sleep');
  pe.loadEax('hwndB'); pe.testEax(); pe.jz('waitB');
  pe.label('sendLoop');
  pe.push(0); pe.push(0); pe.push(0x401); pe.pushMem('hwndB'); pe.callImport('SendMessageA');
  pe.storeEax('lastResult'); pe.incMem('sends');
  pe.label('peek');
  pe.push(1); pe.push(0); pe.push(0); pe.push(0); pe.pushData('msgM'); pe.callImport('PeekMessageA');
  pe.testEax(); pe.jz('afterPeek');
  pe.pushData('msgM'); pe.callImport('DispatchMessageA'); pe.jmp('peek');
  pe.label('afterPeek');
  pe.push(20); pe.callImport('Sleep');
  pe.jmp('sendLoop');

  pe.label('threadB');
  createWindow('classB'); pe.storeEax('hwndB');
  pe.label('loopB');
  pe.push(0); pe.push(0); pe.push(0); pe.pushData('msgB'); pe.callImport('GetMessageA');
  pe.testEax(); pe.jz('exitB');
  pe.pushData('msgB'); pe.callImport('DispatchMessageA'); pe.jmp('loopB');
  pe.label('exitB');
  pe.push(0); pe.callImport('ExitThread');

  pe.label('wndprocB');
  pe.cmpArg(8, 0x401); pe.jnz('defB');
  pe.movEcx(200000); pe.label('workB1'); pe.incMem('bWork'); pe.decEcx(); pe.jnz('workB1');
  waitVblank();
  pe.push(0); pe.push(0); pe.push(0x402); pe.pushMem('hwndM'); pe.callImport('SendMessageA');
  pe.incMem('nested'); waitVblank();
  pe.movEcx(100000); pe.label('workB2'); pe.incMem('bWork'); pe.decEcx(); pe.jnz('workB2');
  pe.movEax(0x1234); pe.ret(16);
  pe.label('defB'); pe.jmpImport('DefWindowProcA');

  pe.label('wndprocM');
  pe.cmpArg(8, 0x402); pe.jnz('defM');
  pe.incMem('mHandled'); pe.movEax(0x5678); pe.ret(16);
  pe.label('defM'); pe.jmpImport('DefWindowProcA');

  const layout = Object.fromEntries(['hwndB', 'hwndM', 'sends', 'nested', 'mHandled', 'bWork', 'lastResult']
    .map(n => [n, pe.addr(n)]));
  return { bytes: pe.build('main'), layout };
}

if (require.main === module) {
  const threadSender = process.argv.includes('--workers');
  const out = process.argv.slice(2).find(a => !a.startsWith('--')) || require('path').join(__dirname,
    `../binaries/snapshot/${threadSender ? 'xthread-send-workers' : 'xthread-send'}.exe`);
  require('fs').mkdirSync(require('path').dirname(out), { recursive: true });
  const { bytes, layout } = build({ threadSender });
  require('fs').writeFileSync(out, bytes);
  console.log(`wrote ${out} (${bytes.length} bytes)`, JSON.stringify(Object.fromEntries(
    Object.entries(layout).map(([k, v]) => [k, '0x' + v.toString(16)]))));
}

module.exports = { build };

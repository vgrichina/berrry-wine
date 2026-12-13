'use strict';
const { MiniPe } = require('./mini-pe');

// Independently authored public API shape: RGB555 bitmap WGL client arrays,
// three same-size SRCCOPY cache transfers, then a window GDI composition.
module.exports = () => {
  const p = new MiniPe({ imports: {
    USER32: ['ChangeDisplaySettingsA', 'RegisterClassA', 'CreateWindowExA',
      'GetDC', 'GetMessageA', 'DispatchMessageA'],
    GDI32: ['CreateCompatibleDC', 'CreateDIBSection', 'SelectObject',
      'ChoosePixelFormat', 'SetPixelFormat', 'BitBlt', 'StretchBlt',
      'SelectClipRgn', 'SetPixel'],
    OPENGL32: ['wglCreateContext', 'wglMakeCurrent', 'glViewport',
      'glEnableClientState', 'glVertexPointer', 'glColorPointer',
      'glBegin', 'glArrayElement', 'glEnd', 'glFlush', 'glGetError'],
  } });
  for (const [name, value] of Object.entries({ wc: 40,
    klass: 'ObservedTriangle4788', title: 'Authored RGB555 client triangle and cache chain',
    hwnd: 4, winDC: 4, msg: 32, done: 4, downs: 4, ups: 4, pfd: 40,
  })) p.data(name, value);
  p.dataLabel('wc', 4, 'proc');
  const blob = name => p.blobs.find(b => b.at === p.addr(name) - 0x401000).bytes;
  blob('wc').writeUInt32LE(0x400000, 16);
  blob('wc').writeUInt32LE(p.addr('klass'), 36);
  blob('pfd').writeUInt16LE(40);
  blob('pfd').writeUInt16LE(1, 2);
  blob('pfd').writeUInt32LE(0x38, 4);
  blob('pfd')[9] = 16;
  const positions = Buffer.alloc(36);
  [-1, -1, 0, 1, -1, 0, -1, 1, 0].forEach((v, i) => positions.writeFloatLE(v, i * 4));
  p.data('positions', positions);
  p.data('colors', Buffer.from([0, 255, 0, 0, 255, 0, 0, 255, 0]));
  for (let i = 0; i < 3; i++) {
    for (const name of ['bmp', 'dc', 'bits', 'ctx', 'bind', 'error', 'pfd']) p.data(name + i, 4);
    const bmi = Buffer.alloc(52);
    bmi.writeUInt32LE(40);
    bmi.writeInt32LE(800, 4);
    bmi.writeInt32LE(-600, 8);
    bmi.writeUInt16LE(1, 12);
    bmi.writeUInt16LE(16, 14);
    bmi.writeUInt32LE(3, 16);
    [0x7c00, 0x03e0, 0x001f].forEach((mask, j) => bmi.writeUInt32LE(mask, 40 + j * 4));
    p.data('bmi' + i, bmi);
  }
  const call = (name, args = []) => {
    for (const value of [...args].reverse())
      typeof value === 'string' ? p.pushMem(value) : p.push(value);
    p.callImport(name);
  };
  const dm = Buffer.alloc(156);
  dm.writeUInt16LE(156, 36);
  dm.writeUInt32LE(0x1c0000, 40);
  dm.writeUInt32LE(16, 104);
  dm.writeUInt32LE(800, 108);
  dm.writeUInt32LE(600, 112);
  p.data('dm', dm);
  p.data('modeResult', 4);
  p.label('entry');
  call('ChangeDisplaySettingsA', [p.addr('dm'), 0]); p.storeEax('modeResult');
  call('RegisterClassA', [p.addr('wc')]);
  call('CreateWindowExA', [0, p.addr('klass'), p.addr('title'), 0x90000000,
    0, 0, 800, 600, 0, 0, 0x400000, 0]); p.storeEax('hwnd');
  call('GetDC', ['hwnd']); p.storeEax('winDC');
  for (let i = 0; i < 3; i++) {
    call('CreateCompatibleDC', ['winDC']); p.storeEax('dc' + i);
    call('CreateDIBSection', ['winDC', p.addr('bmi' + i), 0, p.addr('bits' + i), 0, 0]);
    p.storeEax('bmp' + i);
    call('SelectObject', ['dc' + i, 'bmp' + i]);
    call('SelectClipRgn', ['dc' + i, 0]);
  }
  call('ChoosePixelFormat', ['dc0', p.addr('pfd')]); p.storeEax('pfd0');
  call('SetPixelFormat', ['dc0', 'pfd0', p.addr('pfd')]);
  call('wglCreateContext', ['dc0']); p.storeEax('ctx0');
  call('wglMakeCurrent', ['dc0', 'ctx0']); p.storeEax('bind0');
  call('glViewport', [0, 0, 800, 600]);
  call('glEnableClientState', [0x8074]);
  call('glVertexPointer', [3, 0x1406, 0, p.addr('positions')]);
  call('glEnableClientState', [0x8076]);
  call('glColorPointer', [3, 0x1401, 0, p.addr('colors')]);
  call('glBegin', [4]);
  for (const index of [0, 1, 2]) call('glArrayElement', [index]);
  call('glEnd'); call('glFlush'); call('glGetError'); p.storeEax('error0');
  for (const [dst, src] of [[1, 0], [0, 1], [2, 0]])
    call('StretchBlt', ['dc' + dst, 0, 0, 800, 600, 'dc' + src, 0, 0, 800, 600, 0xcc0020]);
  call('BitBlt', ['winDC', 0, 0, 800, 600, 'dc2', 0, 0, 0xcc0020]);
  call('SetPixel', ['winDC', 600, 50, 0xff0000]);
  p.movEax(1); p.storeEax('done');
  p.label('pump');
  call('GetMessageA', [p.addr('msg'), 0, 0, 0]);
  call('DispatchMessageA', [p.addr('msg')]); p.jmp('pump');
  p.label('proc');
  p.cmpArg(8, 0x201); p.jz('down');
  p.cmpArg(8, 0x202); p.jz('up');
  p.movEax(1); p.ret(16);
  for (const name of ['down', 'up']) {
    p.label(name); p.incMem(name === 'down' ? 'downs' : 'ups'); p.movEax(1); p.ret(16);
  }
  return { bytes: p.build('entry'), data: Object.fromEntries(p.dataAddr) };
};

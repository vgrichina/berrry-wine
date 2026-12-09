'use strict';
// dialog-witness-pe.js -- the "transition" UT GOTY wizard page as a MiniPe
// fixture, so the DialogBox transport test needs no clang/llvm-dlltool/ld.
//
//   tl;dr  buildDialogWitnessPe() -> Buffer (PE32, GUI, image base 0x400000)
//
// Same program as tools/ut-goty-listbox-wizard.cjs transitionSource with
// destroyTarget=false, instruction for instruction in intent:
//   start: DialogBoxIndirectParamA(GetModuleHandleA(0), &root, 0, proc, 0);
//          ExitProcess(0)
//   proc WM_INITDIALOG: remember the frame; create the STATIC "Welcome page"
//          (102), LISTBOX (1017) holding one string with selection 0, the
//          "Next" BUTTON (1) subclassed with `button`, the "Cancel" BUTTON
//          (2); ShowWindow(frame, SW_SHOWNORMAL); SetFocus(list); return 0.
//   proc WM_COMMAND id 1: destroy list and label, create the replacement
//          STATIC (103) and EDIT (104), SetFocus(edit); return 1.
//   proc WM_COMMAND id 2 or WM_CLOSE: EndDialog(frame, 0); return 1.
//   button: r = CallWindowProcA(old, ...); on WM_LBUTTONDOWN also
//          SendMessageA(frame, WM_COMMAND, 1, hwnd); return r.
const { MiniPe } = require('./mini-pe');

function buildDialogWitnessPe() {
  const pe = new MiniPe({ imports: {
    'KERNEL32.dll': ['ExitProcess', 'GetModuleHandleA'],
    'USER32.dll': ['DialogBoxIndirectParamA', 'EndDialog', 'CreateWindowExA', 'ShowWindow',
      'SetFocus', 'DestroyWindow', 'SetWindowLongA', 'CallWindowProcA', 'SendMessageA'],
  } });
  // DLGTEMPLATE: style, exStyle, cdit, x, y, cx, cy, then empty menu,
  // class and title (three zero words).
  const root = Buffer.alloc(24);
  root.writeUInt32LE(0x80c80000, 0);
  [10, 10, 349, 253].forEach((v, i) => root.writeInt16LE(v, 10 + i * 2));
  pe.data('root', root);
  for (const name of ['inst', 'frame', 'label', 'list', 'next', 'oldButton']) pe.data(name, 4);
  const strings = {
    STATIC: 'STATIC', LISTBOX: 'LISTBOX', BUTTON: 'BUTTON', EDIT: 'EDIT', empty: '',
    welcome: 'Welcome page', english: 'English (International)', nextText: 'Next',
    cancelText: 'Cancel', license: 'License page replaced welcome controls',
    terms: 'Authored license terms',
  };
  for (const [name, text] of Object.entries(strings)) pe.data('s_' + name, text);

  // ebp-framed stdcall callbacks: [ebp+8] hwnd, +12 msg, +16 wParam, +20 lParam.
  const prologue = () => pe._b(0x55, 0x89, 0xe5);              // push ebp; mov ebp, esp
  const pushArg = disp => pe._b(0xff, 0x75, disp);             // push dword [ebp+disp]
  const cmpArg = (disp, imm) => { pe._b(0x81, 0x7d, disp); pe._d(imm); }; // cmp dword [ebp+disp], imm32
  const leaveRet = () => { pe._b(0xc9); pe.ret(16); };         // leave; ret 16
  const create = (cls, text, style, x, y, w, h, id) => {
    pe.push(0); pe.pushMem('inst'); pe.push(id); pushArg(8);
    pe.push(h); pe.push(w); pe.push(y); pe.push(x); pe.push(style);
    pe.pushData('s_' + text); pe.pushData('s_' + cls); pe.push(0);
    pe.callImport('CreateWindowExA');
  };

  pe.label('start');
  pe.push(0); pe.pushLabel('proc'); pe.push(0); pe.pushData('root');
  pe.push(0); pe.callImport('GetModuleHandleA'); pe.pushEax();
  pe.callImport('DialogBoxIndirectParamA');
  pe.push(0); pe.callImport('ExitProcess');

  pe.label('button');
  prologue();
  pushArg(20); pushArg(16); pushArg(12); pushArg(8); pe.pushMem('oldButton');
  pe.callImport('CallWindowProcA');
  pe.pushEax();
  cmpArg(12, 0x201); pe.jnz('button_done');
  pushArg(8); pe.push(1); pe.push(0x111); pe.pushMem('frame');
  pe.callImport('SendMessageA');
  pe.label('button_done');
  pe._b(0x58);                                                  // pop eax
  leaveRet();

  pe.label('proc');
  prologue();
  pe.push(0); pe.callImport('GetModuleHandleA'); pe.storeEax('inst');
  cmpArg(12, 0x110); pe.jnz('not_init');
  pe._b(0x8b, 0x45, 8); pe.storeEax('frame');                   // frame = hwnd
  create('STATIC', 'welcome', 0x50000000, 15, 30, 350, 25, 102); pe.storeEax('label');
  create('LISTBOX', 'empty', 0x50810003, 15, 150, 220, 80, 1017); pe.storeEax('list');
  pe.pushData('s_english'); pe.push(0); pe.push(0x180); pe.pushMem('list'); pe.callImport('SendMessageA');
  pe.push(0); pe.push(0); pe.push(0x186); pe.pushMem('list'); pe.callImport('SendMessageA');
  create('BUTTON', 'nextText', 0x50010001, 250, 330, 90, 28, 1); pe.storeEax('next');
  pe.pushLabel('button'); pe.push(-4); pe.pushMem('next'); pe.callImport('SetWindowLongA');
  pe.storeEax('oldButton');
  create('BUTTON', 'cancelText', 0x50010000, 350, 330, 90, 28, 2);
  pe.push(1); pushArg(8); pe.callImport('ShowWindow');
  pe.pushMem('list'); pe.callImport('SetFocus');
  pe.jmp('ret0');

  pe.label('not_init');
  cmpArg(12, 0x111); pe.jnz('not_command');
  pe._b(0x8b, 0x45, 16);                                        // mov eax, [ebp+16]
  pe._b(0x25); pe._d(0xffff);                                   // and eax, 0xffff
  pe.cmpEax(2); pe.jz('end_dialog');
  pe.cmpEax(1); pe.jnz('ret0');
  pe.pushMem('list'); pe.callImport('DestroyWindow');
  pe.pushMem('label'); pe.callImport('DestroyWindow');
  create('STATIC', 'license', 0x50000000, 15, 30, 430, 25, 103); pe.storeEax('label');
  create('EDIT', 'terms', 0x50810004, 15, 90, 400, 150, 104);
  pe.pushEax(); pe.callImport('SetFocus');
  pe.jmp('ret1');

  pe.label('not_command');
  cmpArg(12, 0x10); pe.jnz('ret0');
  pe.label('end_dialog');
  pe.push(0); pushArg(8); pe.callImport('EndDialog');
  pe.label('ret1');
  pe.movEax(1); leaveRet();
  pe.label('ret0');
  pe.movEax(0); leaveRet();

  return pe.build('start');
}

module.exports = { buildDialogWitnessPe };

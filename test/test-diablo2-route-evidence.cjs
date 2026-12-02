'use strict';
const assert = require('node:assert/strict');
const { initializedDirect3D } = require('./test-diablo2-demo-gameplay.js');

// Current loader's actual import-binding / DllMain completion protocol.
const binding = 'Patching DLL imports: d2direct3d.dll→smackw32.dll -> DLL #8 (smackw32.dll)';
const init = 'Calling DllMain at 0x18b4e50...\nDllMain returned, EAX=0x1';
assert.equal(initializedDirect3D(`${binding}\n${init}\n[CreateWindow] hwnd=0x10001`), true);
assert.equal(initializedDirect3D(`${binding}\n${init}`.replaceAll('\n', '\r\n')), true);
assert.equal(initializedDirect3D(binding), false, 'mapping alone is insufficient');
assert.equal(initializedDirect3D(`${binding}\n${init.replace('EAX=0x1', 'EAX=0x0')}`), false);
assert.equal(initializedDirect3D(`${binding}\n${init.replace('EAX=0x1', 'EAX=0x10')}`), false);
assert.equal(initializedDirect3D(`${binding.replace('d2direct3d.dll', 'd2ddraw.dll')}\n${init}`), false);
assert.equal(initializedDirect3D(`${binding}\n[LoadLibrary] d2direct3d.dll: DLL initializer failed\n${init}`), false);
assert.equal(initializedDirect3D('[LoadLibrary] d2direct3d.dll loaded'), false,
  'obsolete success text cannot replace current initializer evidence');
console.log('PASS Diablo II route: initialized runtime Direct3D, CRLF, and six negative controls');

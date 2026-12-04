# DirectDraw explicit clipper fill pixels, 2026-12-04

Existing maintained assertions suffice for the requested rendering compatibility
case. Source review only: no fresh emulator execution, build, defect claim or
production/test change. Evidence: `scratch/runs/20261204-directdraw-clipper-fill-pixels/`.

At reviewed HEAD `766cdf9c861040737eae1dde29912783c8eb9b3c`:

- `test/test-directdraw-clipper-list.js:27–46` allocates guest pixel storage,
  initializes every word, and configures a real DxObject surface with 32bpp and
  width-times-four pitch. Lines 232–240 create and attach an ordinary explicit
  clipper containing `[1,1,4,4)` and `[5,0,7,2)` to an 8×5 destination.
- Lines 255–266 put literal `0x12345678` at DDBLTFX +80, call Blt with
  DDBLT_COLORFILL (`0x400`) and no source, require DD_OK, then read all forty
  destination words. Thirteen inside pixels must equal `0x12345678`; all
  twenty-seven outside pixels must retain `0x11111111`. The preceding copy
  (lines 243–252) also verifies every destination word before this fill.
- Wrappers at lines 47–54, 77–94 invoke production SetClipList, SetClipper and
  Blt public handlers. Blt supplies the sixth COM argument through the guest
  stack. This is actual handler pixel coverage, beyond a clipper-state oracle.
- `test/render-helper.js:51–71,128` compiles the production source closure with
  appended fixture exports and instantiates WebAssembly. Production
  `src/09a8-handlers-directx.wat:6042–6057` resolves the attached clip list;
  lines 6071–6155 select fill and gate pixel stores through
  `$dx_clipper_contains` (defined at 1157, rectangle union with exclusive right
  and bottom edges).
- `test/test-directdraw-surface-clipper.js` separately covers attachment,
  reference counts, replacement, detachment and HWND target selection. It has
  no pixel assertion and is not the basis for the fill conclusion.

Proof boundary: the existing fixture creates COM objects and initializes
surface fields directly, then calls public handlers through WAT wrappers.
It does not prove guest x86 vtable/thunk dispatch, public CreateSurface/Lock
allocation, browser presentation or native Windows behavior. No new runtime
PASS is claimed. The user's explicit existing-coverage stop condition applies;
no duplicate COM fixture or broader matrix was added. Foreign WIP, including
the separate D3D9 scissor-clear worker's test, was untouched. No processes for
emulation, slots, games, browser, workers or Boat boxes were created; box ID,
state, expiry and stop receipt are null.

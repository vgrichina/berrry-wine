# Saved clip and changed viewport, 2026-12-04

Bounded Windows 98 emulator GDI compatibility investigation. Production files
were read only. No defect was reproduced. The released fixture and independent
literal whole-image oracle were adopted unchanged, then verified with a fresh
mandatory locked build and fresh focused and adjacent tests in the completion
run described below. The earlier disk-stopped run remains recorded separately.

Inspected `test-gdi-dc-origin-pixels.js`, `test-gdi-complex-clip-box.js`,
`test-gdi-viewport-origin-previous-1335.js`,
`test-gdi-exclude-clip-mapped-origin-1327.js`,
`test-gdi-offsetclip-origin-pixels-1404.js`,
`test-gdi-path-clip-save-restore-1325.js`, `test-wat-gdi-state.js`,
`test-wat-gdi-bitmap-text-layout.js`, and origin/clip/mapping search results.
The adjacent public tests either keep the transform fixed while drawing a
saved clip, or change origins immediately before RestoreDC. They do not draw
with the changed viewport and the previously established clip before restore.
The internal saved-state suite tests clip copies and map-mode state separately.

The new public x86 test uses one 7×6 top-down 32-bit BI_RGB DIB in MM_TEXT:

1. Viewport (1,1), logical clip (0,0)-(4,3), excluding (2,1)-(3,2).
   SaveDC retains device clip (1,1)-(5,4) with device pixel (3,2) excluded.
2. Set viewport (-1,2). GetClipBox must report logical (2,-1)-(6,2).
   The same logical PatBlt (0,0,4,3) now touches only device pixels
   (1,2), (2,2), (1,3), (2,3).
3. IntersectClipRect (3,0)-(5,1) under the changed viewport leaves device
   pixel (2,2); the saved region must remain independent.
4. RestoreDC(-1) restores viewport (1,1) and the original complex clip/hole.

Four separately specified literal row arrays check every DIB pixel. Written
pixels compare RGB only because BI_RGB's fourth byte is unspecified; untouched
pixels compare all four bytes. Every draw checks the entire remaining DIB page,
bitmap header and pointer-output allocations. POINT/RECT outputs have full
allocation guards. Each public call checks all 4096 stack bytes, arguments,
return addresses, instruction bytes, stdcall ESP, EBX/ESI/EDI/EBP and span
closure. Cleanup restores selection, deletes bitmap/DC, unloads GDI32, frees
guest allocations, and checks the original DC count even on assertion failure.

Public contract sources inspected:

- [IntersectClipRect](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-intersectcliprect): input coordinates are logical.
- [SelectClipRgn](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-selectcliprgn): region coordinates are device units and selection uses a copy.
- [GetClipBox](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getclipbox): output bounds are logical under the current DC.
- [SetViewportOrgEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setviewportorgex): changes logical-to-device mapping and returns the previous device origin.
- [SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc) and [RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc): save region/mapping state and restore/pop the same DC's stack.

These contracts support the device clip versus current logical bounds distinction;
no Windows VM or Wine reference run was used. Modern Learn minimum-version
tables do not independently establish a historical Windows 98 reference result.
No unsupported mapping modes, RTL layout, scaling, or performance claims.

Evidence: `scratch/runs/20261204-refill-1450-gdi-saved-layout-viewport-transition/`.
Focused run: 45 public calls, four complete literal 42-pixel images, guards,
ABI and cleanup passed on preexisting module SHA-256
`23edcc998d0288eace07b2fecd913dd5bca3e1d0f73b3dd83389546615570b9d`.
The module was not copied; recovery requires a matching build artifact, whose
complete source-to-module identity was not independently established here.
The locked build scope produced no build output and tracked only flock before
the 100 ms sampled disk guard observed 5,999,525,888 bytes available, below
6,000,000,000. Lock acquisition was not instrumented and is unknown. The scope
terminated with SIGTERM and `leaked:false`. No build pass,
postbuild retest, commit, pull or push occurred. Later disk recovery does not
erase the floor violation. No emulator slots were held while awaiting the
build lock. No workers or Boat boxes were created; box ID/state/expiry/stop
receipt are all null. Foreign WIP remains untouched.

## Completion verification, 17:14 refill

Evidence: `scratch/runs/20261204-refill-1714-gdi-saved-layout-viewport-transition/`.
The original fixture is byte-identical to the released 14:50 patch; no duplicate
test, new matrix case, or production change was added. A fresh
`flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by:

- `node test/test-gdi-saved-layout-viewport-transition-1450.js`: 45 public
  calls, four literal 42-pixel images, full output/stack guards, ABI and cleanup.
- `node test/test-gdi-offsetclip-origin-pixels-1404.js`.
- `node test/test-gdi-path-clip-save-restore-1325.js`.
- `node test/test-gdi-viewport-origin-previous-1335.js`.

All four tests passed on module SHA-256
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
All 152 compiler-input hashes matched the working tree after testing. The run
records the Git identity and relevant binary diff for concurrent foreign WIP;
this is a shared-tree build, not a clean-HEAD build claim. The ordinary linear
guest outputs in this fixture do not exercise the separate uncommitted
GetClipBox shared-heap repair. No compatibility defect requiring production
edits was established.

Each finite native scope exited zero with `leaked:false`. Tests took one of
the three emulator slot locks, sequentially; no emulator slot was held while
waiting for the build lock. The 100 ms scope disk samples stayed above
6,000,000,000 bytes (minimum 6,561,583,104); sampling does not establish a
continuous free-space floor. No source, module, or media copies were made.
Recovery uses the recorded Git identity, diffs and compiler-input hashes;
the shared module path may subsequently be rebuilt by another worker.
No workers or Boat boxes were created: box ID/state/expiry/stop receipt are
null. These checks make no game-playability, browser GPU, Windows reference,
or performance claim. The original disk-stopped attempt is not relabeled PASS.

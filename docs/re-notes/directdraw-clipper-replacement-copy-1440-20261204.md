# DirectDraw clipper replacement copy, 2026-12-04

No defect reproduced. Production remained read-only; the change adds one
bounded public x86 COM regression test, not another clipper test matrix.

Inspected `test-directdraw-clipper-list.js` (RGNDATA ownership, filtered
intersections, constant-source Blt), `test-directdraw-clipper-hwnd.js` (live
window movement), `test-directdraw-surface-clipper.js` (replacement and
reference counts), `test-directdraw-blt-clipping.js` (surface bounds),
`test-directdraw-keyed-mirror-clip-1355.js`, and
`test-directdraw-colorfill-clipped-subrect-1430.js` (same clipper's list
replacement). None exercises distinct A/B/A attachments with the same
asymmetric source and literal complete destination images.

`test/test-directdraw-clipper-replacement-copy-1440.js` creates DirectDraw7,
two system-memory RGB32 surfaces with caller storage, and two clippers.
It uses the production module and published x86 vtables, checking dispatch
identities and stdcall behavior. The factory uses a temporarily selected
DirectDrawCreateEx import thunk, restored immediately in `finally`; no
surface, clipper or renderer private state is injected. `calc.exe` only
initializes the PE environment; its application code is not run.

The immutable 4×4 source has sixteen different colors and an eight-byte
row pad. It is copied without scaling or keying into destination RECT
`[1,1,5,5]` of a 7×6 surface with eight-byte row padding. RECTs are half-open.

| Attachment | Explicit disjoint region | Exact intersection with destination RECT |
|---|---|---|
| A | `[0,0,3,3]`, `[4,3,7,6]` | `[1,1,3,3]`, `[4,3,5,5]` |
| B | `[3,0,6,2]`, `[0,3,4,6]` | `[3,1,5,2]`, `[1,3,4,5]` |
| restored A | original A, unchanged | original A intersection |

Each destination image is compared against a literal 42-pixel oracle.
Only destination pixels are reset to the sentinel through public Lock
between copies: without that reset, the identical source could conceal a
failure to restore A. The clipper objects and lists remain unchanged.
Full source storage is frozen after initialization, including padding;
source images are also checked before and after the sequence. Every guest
allocation has guards, inputs and generated call code remain immutable,
unused stack space is guarded, and every Lock output checks all 124 bytes.
Every call checks bounded return, exact ESP cleanup, EBX/ESI/EDI/EBP and
temporary span release. Cleanup detaches A, releases both clippers and
surfaces and DirectDraw to zero, then frees test allocations.

Validation: new test passed before and after
`flock /tmp/wine-build.lock bash tools/build.sh`; locked build passed.
The adjacent keyed-mirror/clip test passed (14 public calls). New test:
36 calls, three full destination images, two full source images, ABI,
guards and cleanup passed. Four native scopes (including build) exited
zero with `leaked:false`. Runtime scopes took one global emulator slot
each; build held no emulator slot.

Evidence: `scratch/runs/20261204-refill-1440-directdraw-clipper-replacement-copy/`.
Module SHA-256:
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
The shared checkout contains foreign production WIP; relevant binary Git
diffs and owned new-file patches are retained, with commit identities.
The module is identified by its observed hash, not asserted to be an
atomic build of the final shared HEAD. No module/media/source copies.
The repository-wide evidence checker exceeded its bounded output buffer
(`ENOBUFS`); no global evidence-check pass is claimed. Task-local artifact
containment and hashes are recorded separately.

Limits: software system-memory RGB32, equal-size offscreen copy only;
no Windows reference, browser presentation, other formats, stretching,
or game acceptance claimed. Disk guard samples enforce the decimal
6,000,000,000-byte floor during native scopes; samples cannot establish
continuous free space between samples. Task artifacts remain below 8 MiB
within the 80 MiB fleet reservation. No Boat box was created: box ID,
state, expiry, creation and stop receipt are all null.

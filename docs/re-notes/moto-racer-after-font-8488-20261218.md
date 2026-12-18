# Moto Racer callback receiving AX (8488)

2026-12-18, MOTO-8488. Emulator compatibility engineering, no subworkers.
Evidence: `scratch/runs/moto-racer-after-font-8488-20261218/`.

The first original run on published final receiving-DS fix73d100d8359c still
exits on C0000094, block007300d2. The synchronous owning-CPU capture identifies
the callback's return as001f:ff94, the existing **GDI.70 EnumFonts** continuation,
rather than GDI.330's FFEC. CX is zero and DS is1. Installation, generated
shortcut, solo race, driving, lap progress and normal Quit remain UNREADY.

The stack's saved incoming DS is034f (847), and the callback prologue adopts
AX as DS. The old EnumFonts adapter internally calls GetTextMetrics, which
returns BOOL1 in AX, and then enters the callback without supplying its data
instance. This explains a different callback defect from8464's GDI.330 work.
No claim is made that the earlier exception was fixed by the final8464 patch.
The original bridge return itself was not traced; the exact public fixture
independently reproduces the AX clobber and consuming prologue.

`src/09e-win16-api.wat` now supplies the receiving DS in AX after that internal
bridge, before each GDI.70 callback. The helper is appended and the call stays
on an existing line so frozen review anchors do not move. A separate review
records the modified existing callback boundary. The existing font inventory,
metrics, arguments, continuation and return behavior are unchanged. This is
not a claim of complete EnumFonts conformance or nested-enumeration repair.

`test/test-win16-enumfonts-context.js` authors an NE executable with real
GDI.70 loader relocations, a MULTIPLEDATA exported callback, and public
GetDC/GlobalAlloc calls. The actual loader patches its prologue to preserve
incoming AX. It checks AX and adopted DS, independent receiving data, repeated
callbacks and stop-after-one, full lParam, Pascal SP and caller DS on actual
init_thread TIDs1..16 (64 cases). The public baseline fails `1 != 23` at the
incoming-AX assertion. Fixed64 cases pass, together with all eight focused
controls, including the144 GDI.330 cases. The test is discovered in the unit
tier and reads no retained run.

Main was pulled first and pinned at775904215822594b180fe66e08c2887f560af4ce.
The canonical build uses that Git source and excludes all foreign WIP. Its
module SHA256 isdd16363f227939db799c3de2427723fdc7b53d59b70a08641586849ba266c248.
The first locked build hit the RSS gate438.3MB; the retry with an8MB Node
nursery passed374.9MB. All seven initial controls pass, including144 GDI.330
cases on16 actual TIDs. The repair's locked build also passes401.8MB. Module
and compiler facts were retained inside the build lock. The initial queued
public-baseline repeat timed out without a guest; the direct baseline FAIL
is retained separately and is not mislabeled as that queued run.

All sixteen original members were recovered by8464's stage.cjs from retained
MOTORACE.rar SHA256
1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33.
They match8424's member lengths/hashes, including SETUP.PKG. No installation,
shortcut or registry seed, direct payload, fake font, guest patch or forced
success was used. The old generated installer is used only for static
correspondence with the captured callback code; its existing donor is untouched.

Original1 used visible `/opt/google/chrome/chrome`, normal Auto threading,
default clocks/quality,512MB guest, independent HTTP module/map hashes,
>=2.0GB disk admission,1.75GB running disk guard and2.5GB available RAM.
Admission sampled2209767424B and took the normal single slot. The running
minimum was2143735808B, below the2.2GB serialization threshold; the attempted
additional lock holder started only after this20-second scope had closed.
It therefore did not serialize this scope with all three locks. This admission
boundary limitation is disclosed; original2 conservatively takes all three.
Original1 closes native0/no leaks, all25 tracked/supervisor PIDs absent,
Chrome0/both EOFs, profile removed, guest retired and memory released.
Guest exception/process exit is a failure, not normal Quit. No external box
was created: ID/state/expiry/stopReceipt are all null.

## Original postfix and next blocker

Original2 serves fixed module SHA256
1873fe975bc513d47035086b1814e0681d67a0c3ef41de7b6f8eb5a5902aef7b,
from the same pinned Git plus only the owned AX helper. Independent HTTP
module/map checks pass. Both scopes'364 served asset records match the
recorded Git JS plus the named run-local diagnostic prepend. All162 WAT
inputs, module/facts and owned source/new-file patches are retained. The
foreign host/FPU/uop/allocator/GDI edits, reviews and live decoder work were
neither adopted nor overwritten.

This postfix records no C0000094 and advances to a different guard at
block00106d0c. Synchronous native diagnostics report owning TID2,
KERNEL.102 DOS3Call, markerCA16A9F3, handle72f8 and handle-table count114.
The worker trap names thread1 and reports AX4202, BX72f8, CX2, DX2,
ESP0078fc6a. These raw thread identities are preserved separately. The
`win16_h32` guard rejects an out-of-range Win16 handle while DOS3Call is
servicing AH42 seek. The handle's producer and underlying cause remain
UNKNOWN. The preceding SystemParametersInfo action16 refusal is a separate
diagnostic, not established as the cause. No guessed handle repair or third
original is attempted, and no failed endpoint is reused.

Original2 took all three existing slot locks at2147692544B free; the running
minimum was2097414144B, with no disk-triggered termination. It closes native0,
no leaks, all tracked/supervisor PIDs absent, Chrome0/both EOFs, profile removed,
guest retired and memory released. Cleanup was forced after the trap and is
not normal Quit. The two original scopes are exhausted. Installation,
generated shortcut, solo race, owned driving, lap progress and normal Quit
remain UNREADY. The perf entry is preparation only: zero runnable recipes,
no gameplay WASNAP/WARP and no timing claim.

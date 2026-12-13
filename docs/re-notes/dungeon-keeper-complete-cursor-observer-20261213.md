# Dungeon Keeper: bounded cursor observer qualification, 2026-12-13 (4660)

Run: `scratch/runs/dungeon-keeper-complete-cursor-observer-20261213T4660/`.
This continues the [4644 audit](dungeon-keeper-original-cursor-observer-20261213.md)
without changing its sealed artifacts. Guest disassembly, input and read-only
samples serve Windows 98 emulator compatibility; they do not capture host input
or investigate an external security target.

**All four observer preflight boundaries passed together. One fresh original
run was attempted, but the normal New Game route did not reach a verified green
owned room and Imp. Zero original causal traces were armed.** Exact original
ABI execution, hand/camera causality and the recenter-before-rejected-update
hypothesis therefore remain unproven. No core fix is justified.

The coordinator's dated 02:35:34 clarification identifies the extra
clip-width-derived secondary threshold as an inferred hypothesis, not an
additional contract. It is discarded. The independently audited original
inner-lock-failure rollback is the required secondary predicate; no missing
external reference remains. The literal byte facts and site hash did not change.

## Published source and actual browser path

The final qualification source is published commit
`e79b9c2db960aa6f04b225ac8ee432031c35f531`; retained module SHA-256 is
`48e38cb8d749db48767d425d957fbbfeea601012faf6351f06255818c509e6bc`.
The locked full build used Node 24.22.1 and verified all 160 compiler inputs
against that published commit. The server serves its Git source and retained
module. Earlier `3a3ecf0d6/0174c932` scopes keep their original pins and are
excluded from the final current-module set. An atomic manifest switch selects
the new uniquely named module for later scopes; already running servers retain
their immutable buffers. Focused cursor-warp, renderer/input,
semaphore and checked-load-PE tests passed. No production source changed.

The run-local PE uses the production checked `WineAssembly.loadExe` path,
public APIs, actual `CreateThread` TIDs 1–16 and actual browser DOM input.
Window ownership varies among TIDs 1, 2, 7, 8, 15 and 16. The observer never
writes guest RAM, registers or the emulator HIT bank. Authored fixture state
varies only in its controlled PE. This model is not a Windows behavior oracle;
synthetic warp-message parity with Windows remains unknown.

## ABI, executed publication and rollback

The original wrapper `0x4d1f50` copies four stack arguments, obtains ECX through
`0x51b5ec`, and calls vtable+8 (`0x4d6920`). The authored wrapper and method
reproduce the argument offsets and separate RET16 frames. The first wrapper's
registers and stack are retained before filtering, including a real non-mouse
message control. Method entry checks ECX, object, vtable target, copied arguments
and ESP. Method continuation checks preserved ESI/EDI and ESP+20; wrapper
continuation checks the actual guest caller and another ESP+20. Volatile EAX
is not the message predicate. A public API exit is never accepted as a RET.

Unsigned lParam words, strict inset-50 edges, equality, last-reference updates
and signed clip midpoint are exercised. `SetCursorPos` and the midpoint
reference precede enable/inhibit and the outer real five-millisecond wait.
The stack lock is addressed through ECX; raw wait results 0 and 258 execute
the unsigned-result-<1 normalization. Separate secondary object validity,
clamping and a real inner wait precede publication. A failing inner lock
executes both object-coordinate restores before its RET8=-1. Accepted and
rolled-back phases use independently coded literal hand/reference expectations.
Explicit center messages and both inset equalities are covered.

The post-store observation is a called site after both authored stores, with
the matched outer-call token, stack-lock address and acquired/release guard.
It is not the instruction entry of an unexecuted write. The original equivalent
is destructor entry `0x4d75d0` only with saved caller `0x4d02ee`, matching outer
token and acquired stack lock. Original stores remain `0x4d02d6/0x4d02df`.
The authored successful display path additionally calls the object virtual
method with five arguments and observes its actual RET20 continuations.

## Independent hand and camera evidence

Actual public GDI calls render a yellow hand cross, blue world marker and fixed
red landmark. Separate guest fields drive hand and camera. Three bounded ROIs
(at most 16×16 each) are sampled from the browser's real canvas after consumed
WM_MOUSEMOVE chains. A camera-only case moves the world while leaving the hand
fixed; ordinary hand motion leaves the world marker fixed. Wrong-target and
aliased-field controls must fail against those rendered pixels. The selected
PNG is supporting evidence, not proof of game playability. The presentation
resize clears the initial canvas; the blank baseline is retained and excluded
from completed-frame comparisons.

For the conditional original observation the static camera source is player
`0x59404c` plus active-camera pointer offset `0x38`, with word x/y at +0/+2,
kind byte +6, angle DWORD +7 and zoom DWORD +0x17. Fresh instruction evidence
includes position stores `0x46f8b2/0x46f8b5`. Pointer, kind and alias guards
must succeed dynamically. Neither these static addresses nor a renderer pointer
prove an original hand/camera frame. Only title/menu frames were sampled in the original; no dungeon hand/camera comparison qualified.

## Numeric limits and closure

One dedicated HOST SharedArrayBuffer supplies cross-Worker diagnostic ordinals,
total retention and callback counters. It is not an emulator counter bank.
Trace and combined API-entry/API-exit callbacks each have a finite limit of
20,000, including otherwise unretained APIs. Audits have a 512-callback bound;
host hooks 2,048; retention at most 256 records across all Workers and host hooks;
pending calls/API nesting at most eight. Counts never reset and records never
overwrite. The terminal detecting callback fits inside the declared bound.
Configuration rejects non-finite/out-of-range limits. Admission reserves 32
calls for the at-most-16 Workers' in-flight entry/exit closure callbacks, which
are counted too. The retained development overflow showing 21 callbacks against
a declared cap of 20 exposed the cross-Worker closing race; it is not accepted
as qualified evidence. Final lower-cap controls use 64, including that reserve.

Overflow freezes read-only diagnostics, disarms the observers, releases held
buttons and Stops the runtime. Local controller guards reject endpoint requests
after primary closure. Actual callback-cap and record-cap controls are separate
from the wall deadline. API overflow is exercised by actual idle public API
calls outside the retained mouse predicate, so filtering records cannot conceal
uncounted callback work. A normal fixture click can acquire production pointer
lock after the two neutral physical moves; it is recorded, with no later
physical movement, rather than misclassified as an emulator failure.

The run retains initial development/oracle failures, an early module-finalizer
syntax failure, a healthy-but-incomplete Worker startup scope, and one scope
whose button cleanup threw before Stop. That scope has browser/native closure
but unknown Stop memory ACK and is excluded from qualification. Final qualified
scopes require Stop memory release, browser exit and both pipe EOFs, server/temp
closure and absent recorded native PIDs. Individual renderer/audio ACKs remain
unknown. No Boat box was created.

## Qualified cases and original boundary

The final current-module matrix contains twelve positive actual browser paths
and ten targeted negative controls. It retains 156 actual RET16 frames
(including two first-message audit frames) and 42 actual display RET20 frames.
Wrong ABI, order, API-exit-as-RET, volatile-EAX filtering, ignored rollback,
camera/hand confusion, aliased fields and hidden callback/record overflows all
fail. Every final scope has Stop memory release and normal browser/native
closure. All 84 development/qualification native receipts report no tracked
leaks; their recorded PIDs were checked absent again after the original.

Original `0x4d2020` compares against clip.left/top+50 and clip.right/bottom−50;
width/height arithmetic computes the midpoint. `0x4d0440` clamps the hand
rectangle and rolls back coordinates at `0x4d05d4/0x4d05dc` following inner-lock
failure, before RET8=-1. No extra width-derived rejection rule is claimed.
`contract-resolution.json` records the coordinator clarification, superseding
initial unresolved-threshold metadata without rewriting literal byte evidence.

The single original used the same immutable published source/module, all 166
SHA/size/catalog-CRC-pinned assets, installer and manifest, and normal default
threads, audio, clock, CPU capacity, DD and optimizers. Title/menu presentation
was visible and the audio context was running; audio correctness and the actual
render backend remain unknown. No option was changed. Normal menu movement,
Escape from idle credits, and one balanced 60 ms New Game click were attempted.
A later short menu motion shifted the visible hand to a different menu row;
there was no stable New Game acceptance. This is a route observation, not an
ABI, consumed-message or Windows-parity proof. The controller stopped before
arming the observer, dungeon motion, neutral dungeon frames or any Imp action.
All original HOST diagnostic counters remained zero. A bounded read-only
auxiliary audit sampled the object/vtable, hand/reference and gates on the three
actual Workers; it is not evidence that the wrapper executed.

Stop acknowledged memory release and no held buttons. During final process
closure the outer tool returned 143; there is no primary-signal, native receipt,
browser exit or pipe-EOF receipt. Sender, exact recipient/cause, descendant-tree
closure and server/render/audio ACKs remain **unknown**. All three recorded
primary/supervisor/browser identities were subsequently absent. A file-backed
read-only process check found no reference to the task-owned temp directory,
which was removed. No closed endpoint was contacted and no original retry was
made. The initial inline cleanup guard refused a self-referencing shell argv;
it performed no cleanup. `original-closure-audit.json` separates these facts.

`literal-contract.json` binds the original executable and twenty predecessor
sites; `original-binding.json` binds predicates and observer configuration.
`qualification.json` and preflight `audit.json` describe observer admission,
not original success. `result.json` records the final one-launch/zero-trace
boundary. The sealed 4644/4640/4288/4292 evidence remains unchanged. No original
guest write, forced callback, extra event pump, private patch, snapshot, capture
record, WARP, performance run, deployment or game fix was made. No Boat box was
created; its ID/state/expiry/create/delete/stop receipt are all null.

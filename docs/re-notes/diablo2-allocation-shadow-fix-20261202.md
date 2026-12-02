# Diablo II: allocation-shadow recorder repair

2026-12-02. Evidence: `scratch/runs/20261202-diablo2-allocation-shadow-fix/`.
Source repair published as `0ca142f05`; final recorder SHA-256
`c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`.

This is Windows 98 emulator compatibility and replay engineering for the
original Diablo II demo. Guest input and shader inspection establish the
emulated Windows/DirectX contract. No real-user input capture, guest binary
patching, Wine reference run, historical rejected module execution, public
deployment or benchmark box is involved.

## Causal repair

The preceding [clean recording investigation](diablo2-clean-record-20261202.md)
proved the defect: an allocator zeroed an initially uncovered allocation,
leaving stale shadow bytes. The host restored a shader header equal to that
old shadow. A difference-only scan omitted the restoration, and strict replay
rejected the first shader compile at event 7994 (`0` instead of `0xa5a0e9c`).
Both endpoints of the 2,464-byte allocation had been observed. The allocator
changed IR header offset 4 from 1 to 0; the host restored 1 before consumption.

The maintained recorder now treats newly endpoint-proven allocation chunks as
having no valid shadow baseline. Its next emitted MEM covers their complete
contents, including bytes equal to the old shadow. This establishes the actual
state before the next Wasm entry or import return. Absorbing guest stores does
not clear that obligation; only emitting the complete chunk does. Pending host
writes between the two mapping endpoints are preserved. Coverage still requires
both actual endpoints and validated contiguous mapping; no range is guessed.

Ordinary FULL synchronization, replay argument/return comparisons, hashes,
global observations and pure-import probes are unchanged. No writer promotion,
loose return, setting, hash exclusion or light-export override is introduced.

The single tracked synthetic regression in
`test/test-wasm-replay-export-ranges.js` starts with uncovered nonzero snapshot
bytes, observes the allocator zero them, and restores the same bytes from the
host before the second mapping endpoint. It also retains a host write before
allocation. Strict FULL replay and the ordinary full-scan comparator require
identical complete memory and crossing counts. Removing baseline invalidation
reproduces the consuming-export rejection. The regression and adjacent retained
allocation, writer, segment and replay-setting tests pass: 54 checks in total.
The full locked build passes. Author commit/pull/push and reader coordination
are retained in `source-publication.json` and the board.

An initial unpublished alternative synchronized all memory around allocator
calls. Its finite calibration expired before END and closed without leaks;
its partial WARP is excluded and was never replayed. That implementation was
replaced only after all active readers confirmed closure. A later short
admission wait expired before any native guest started; its scope has no WARP
or endpoint. These scopes remain distinct from final qualification.

## Fresh admission and snapshot

The task independently compiled a new named module with before/actual-read/after
hash checks for all 152 compiler inputs and the compiler fingerprint. DirectX
source on disk and in HEAD is the admitted
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The named base is `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`;
its snapshot twin is `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
Names and the paired 302-region map are independently checked.

All 25 installed original media files were present and hash-checked before
execution; no fetch was needed. Only the preceding task's original admitted
town seed was reused, after validating its retained artifact hash, META/module,
all compiler inputs, ordinary host source contract, media, and prior actual
loaded-source audit. Rejected and historical derived modules/capsules were
never loaded. `seed-provenance.json` retains the checks.

A new S3475 and A/C/R continuation were produced in this task. A/C50 passes
full memory `52d26c8c:79fca865`, 202,621 guest crossings and their digest, all
19 complete host parts including run-loop state, and identical end PNGs.
The roundtrip requires all 22 non-META snapshot chunks to agree. Actual saved
clock states advance 695,685 to 705,685 guest milliseconds: 10,000 ms.
The recorder-only repair does not alter the ordinary serialized snapshot
contract or the guest module. Actual source/media reads and module construction
are guarded against independently saved prelaunch pins.

The Barbarian, NPCs, wagon, town terrain, life/mana HUD and camera displacement
after the two ordinary ground clicks were personally viewed. Inputs are
retained in `input.txt`; selected screenshots include
`calibration-without-gps-directory/calibration-end.png` and `acr4/C.png`.

## Calibration gate

The fresh final-recorder calibration has a complete END at 3477. Strict replay
passes all 25,184 export and 6,011 import crossings, including the formerly
failing shader compilation. Both endpoint comparisons of all 4,323 mutable
globals in all three instances pass. The ordinary FULL final-memory comparator
then rejects `2a5f4786:18eff613` against recorded `23b1db06:d0596a93`.
That replay process is closed with exit 1 and no leaks; this calibration is not
qualified and does not authorize a full recording or perf recipe.

A separate fresh ordinary continuation saved exact memory at the same batch.
Its complete memory hash matches the recording. The diagnostic retained the
FULL comparator and localized the rejection to four bytes on page
`0x7fcc000`: `GpsRing.done_seq` and `GpsRing.arena_tail` in the independently
paired `GPU_STREAM` region. `lib/gpu-stream.js` writes both after executing a
record, whose executor can call nested Wasm exports. The seed policy omitted
this host-written directory; a later full import absorb could hide these
pending updates from a bounded export scan.

The capture policy now includes the exact source-declared ring directory from
the paired region map. The generated `GpsRing` layout, directory entry count,
and actual saved S magic/version/D3DIM API validate this contract. Its outward
rounding adds one 64 KiB chunk. `gps-policy-proof.json` binds the four bytes to
their named fields and source hashes; this is a source contract correction,
not an address-based range guess or another recorder source change. The failed
calibration is preserved in `calibration-without-gps-directory/`.

A separate fresh calibration with the corrected policy passes strict FULL at
3475..3477: every 25,184 export/6,011 import crossing, complete memory
`23b1db06:d0596a93`, and all 4,323 mutable globals in each of three instances
at both endpoints. It has complete END, no writer promotion, loose return,
setting or flush. Both processes close with exit 0 and no leaks. The full
3475..3525 gameplay recording is gated on that successful calibration.

The first full recording reaches END at 3525 with 10,000 actual guest ms,
12 presentations, 650 run calls, and recorded full memory
`52d26c8c:79fca865` (exactly the ordinary C endpoint). Its strict replay passes
all 307,780 export/202,551 import crossings and both all-global endpoints, then
rejects final memory `d473aed0:dfe79675`. The replay process closes with exit 1
and no leaks. This full artifact is not qualified or queued. A separate fresh
ordinary exact-end snapshot and unchanged FULL byte diagnostic locate the
remaining discrepancy before any further recording.

That exact reference also matches `52d26c8c:79fca865`. The unchanged FULL
diagnostic finds precisely 36 differing bytes, all within the paired named
288-byte `DI_MOUSE_INPUT_STATE` region. `renderer-input.js:handleMouseMove`
writes its dx/dy accumulators; `_queueDirectInputMouseEvent` writes its event
ring and tail when injecting the two game clicks. The policy omitted this
host-written emulated DirectInput state. Its exact source-declared region now
adds one rounded chunk, with actual source hashes and each differing field
bound by `directinput-policy-proof.json`. No recorder, emulator input or guest
source changes are needed. The first full artifact is retained under
`full-without-directinput-policy/` and remains excluded.

A separate fresh calibration starts from S3475, runs an ordinary four-batch
prelude, then records 3479..3485 so the first complete move/press/release is
inside its window. It passes strict FULL with complete END, 51,976 export and
28,680 import crossings, full memory `10ac9be2:7c8c9eb5`, and all 4,323 mutable
globals in all three instances at both endpoints. Actual guest time advances
1,200 ms and the presentation counter advances twice. Both processes close
with exit 0 and no leaks; settings, loose returns and writer promotions remain
empty, with no flush. This input-bearing calibration gates a new recording of
the same complete 3475..3525 route with the source-derived policy.

## Qualified full gameplay window

The separately fresh final WARP passes complete strict FULL at 3475..3525:
307,780 export calls, 202,551 import calls, 650 run calls, 37,062 MEM records
covering 17,134,327 bytes, three instances, and 51 MARKs followed by END/EOF.
Recorded and replayed full memory both equal `52d26c8c:79fca865`, also exactly
the ordinary C endpoint. Both endpoint comparisons of all 4,323 mutable globals
in each of the three instances pass. The changed-global negative control
rejects. Settings, loose mismatches and writer promotions are empty, and no
flush is used. Recording and strict replay both close with exit 0 and no leaks.

The independent clock/presentation audit reconstructs 695,685 to 705,685 guest
milliseconds from the saved clock contract: exactly 10,000 ms. It follows the
actual named presentation getter through its wrappers to global 3998 and
cross-checks saved globals, both raw recorded global endpoints, actual export
returns, strict replay getters and the runtime ledger for every instance.
Main advances 162 to 174; T1 and T2 each remain zero: 12 actual presentations.
MARKs are not frames. The new completion PNG was personally viewed; its extra
CLI completion batch is outside END, while ordinary A/C screenshots represent
the exact endpoint. Qualification covers town movement, without a combat,
quest, browser FPS or audio claim.

The final WARP SHA-256 is
`266836951c3e7a6d13b2578e01b6a89d51e18e363a9da97fd96cd27af7986424`.
`scratch/perf-suite/diablo2_demo/recipe.json` points to the immutable
`allocation-shadow-fixed-20261202/` capsule, including the raw global values,
strict receipts and exact source/media/module/input pins. The maintained
`loadRecipe` and `projectCapture` validate its supported schema. The old
preparation files are preserved, with its recipe retained as superseded.
`quiet-batch-queue.json` queues this capsule for a later quiet batch. CPU is
unmeasured. The recipe SHA-256 is
`59cff340dabe88bc84e604ec5e05458398391dcb1f8bd85edd1467fc2cd8c990`;
benchmark box ID, state, expiry, creation/deletion times and stop
receipt are all null.

## Retention and recovery

Shared disk pressure required lossless compression of seven closed, unused
reference snapshots or failed/superseded WARPs. Both compression manifests
record original and gzip SHA-256/size pairs and independent decoded readback
before removing raw copies. They reclaim 579,651,923 bytes. Current S/ACR,
the successful input-bearing calibration, final WARP, modules and original
installed media remain intact. `RECOVERY.md` gives the decoding contract;
failed recordings remain excluded after decoding.

Later source edits by other workers do not change this task's admitted guest
module or already loaded host modules. Actual read hashes remain bound to the
prelaunch pins; postflight discloses subsequent disk-only drift. Analysis-tool
revisions used for supported recipe validation are captured separately. No
later module is silently substituted or labeled as the earlier admission.

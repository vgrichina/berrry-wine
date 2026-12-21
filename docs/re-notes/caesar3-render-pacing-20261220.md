# Caesar III original presentation admission, 2026-12-20

The original demo has a **separate 50 ms DirectDraw presentation gate**.
The 22/38 ms simulation/scroll admissions are not its presentation deadline.
The prior occupied-city observation of 18.644 canonical presentations/s is
therefore compatible with original pacing; it alone cannot establish that the
emulator is too slow. The precise dynamic result is recorded below.

This is read-only original-game analysis for Windows 98 emulator compatibility.
Evidence: `scratch/runs/P1-caesar3-render-pacing-20261220/`. The game index is
[caesar3-demo.md](caesar3-demo.md); the requested `caesar3.md` does not exist.
The [First Fire/population-10 sample](caesar3-first-fire-city-20261220.md)
and [snapshot/failed recorder](caesar3-performance-20261220.md) retain their
original outcomes. No failed endpoint or recorder is resumed.

## Exact original call path

All addresses are original PE VAs in installed `c3.exe`, image base 0x400000,
1,343,488 bytes, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
The retained aligned disassembly and exact-byte checks establish:

1. The empty-message branch calls `0x401c44 → 0x415aad`, which checks surface
   loss/exit guards, then `0x4021d5 → 0x4a9cb0`.
2. The frame entry reads timeGetTime, performs separately admitted simulation
   work, samples input, calls dirty-background redraw
   `0x401357(0) → 0x4a9e0b`, and calls foreground/UI drawing
   `0x401c8a → 0x4aa0ec`. Screen 1 takes the city drawing path.
3. Later in the same frame, `0x4a9d7e` pushes **0** and
   `0x4a9d80` calls `0x40110e → 0x4a881e`, the presentation wrapper.
   Drawing and presentation admission are distinct.
4. Subject to `[0x51b340] != 1` and the paired early-return condition
   `[0x528e0c] != 0 && [0x528784] != 0`, it calls
   `0x40256d → 0x4a86e4`. That routine reads timeGetTime through IAT
   `0x86a84c`, returns `now - [0x528768]`, and stores `now` at that address.
5. The wrapper adds that delta to DWORD `[0x528788]`. Argument 1 or nonzero
   byte `[0x58099c]` forces the accumulator to 50. At **0x4a8882** it compares
   against **50 ms**; below 50 it returns without a DirectDraw operation.
6. Admission at **0x4a8890 resets the accumulator to zero**, discarding
   overshoot, and clears the force byte. In the fullscreen branch
   (`[0x57eb24] == 0`), **0x4a8919** calls primary-surface vtable offset 0x14
   (**Blt**) with flags 0x01000000 (DDBLT_WAIT), sourcing `[0x580e08]`.
   The alternate branch calls offset 0x1c (BltFast) with flags 0x10.

Thus an ordinary unforced presentation is due only at the first wrapper poll
whose accumulated time reaches 50 ms. Its next deadline starts from that
poll, not from a fixed 20 Hz phase: residual milliseconds are lost. Polling,
drawing, simulation, messages and host scheduling can extend the interval.
Force calls/UI state can bypass the threshold, so this is not a universal
20-fps cap across every screen or input operation. The original drawing code
can also execute more often than primary presentation.

The 38 ms secondary admission is specifically reached from edge-direction
selection `0x4a7b37 → 0x4016e0 → 0x4acc1d`; its setting is scroll speed.
It does not wrap this primary-surface presentation path.

Published emulator source connects the denominator to that path: primary
Blt/BltFast calls `$dx_present`, which emits `dx_trace(kind=5, slot)`. The host import
emits the slot-bearing `onGuestFrame` callback. The outer host wrapper also
emits a slotless notification for the same trace; excluding that duplicate,
as the prior city sample did, is necessary. A non-primary Unlock alone is
not that canonical presentation. The code also has a temporary scroll-image
hold before the kind-5 trace; that is a separate state-dependent path, not
evidence that it activated in the stationary sample.

Caesar III has no registered `presentCap`; the CLI defaults to cap 0, and
the emulator's optional pacing function immediately returns at cap 0.
No additional 20/30/60 presentation cap is established by that code.

## Dynamic check and limits

The fresh bounded continuation **loaded successfully**, batch 4300 to 4420.
The personally inspected `end.png` shows the actual city at population 5,
Dn 1990, February 500 BC, without a modal. This is a genuine small-city
continuation, not another tutorial-only cadence sample.

In batches 4360–4420, 638 ordered EIP records and 174 value tuples show:

- 58 presentation-wrapper entries, argument 0, force byte 0, early guards 0;
- city screen 1 and settings 90/70 throughout;
- 58 threshold comparisons and 58 admissions;
- accumulator reset to 0 before every observed surface call;
- windowed flag 1: the **actual branch is BltFast at 0x4a893e**, returning
  at 0x4a8941 with EAX 0 on all 58 calls; the fullscreen Blt branch is unused;
- 58 foreground city dispatches; dirty-background flag 0 at the sampled site.

This connects the live city drawing/presentation path to the exact original
deadline/state. However, the maintained CLI snapshot uses its synthetic CPU
service clock (default 5,000 retired blocks/s), not browser wall time. Every
observed gate was already overdue: accumulator **40,306–46,312 guest ms**.
There are **zero below-50 observations** in this continuation. It proves the
executed admission/reset/BltFast path, not near-deadline efficiency, browser
53 ms polling intervals, or a new canonical presentations/s result. Tracing
also changes translation policy. No native Windows frame-rate measurement
is inferred from these diagnostic clock values.

The native scope exited 0 at its ordinary batch bound, with no leaks and all
four tracked processes absent. This is not a fresh natural guest Quit/audio
test; those earlier results remain in the First Fire note.

The observation uses the maintained exact restore of the genuine housing-city
snapshot at batch 4300, with its original input schedule retained. It does not
replay a duplicate tutorial route or use the former browser endpoint. The
previous VERIFY2 proved complete memory/globals/host-state restoration; the
previous WARP attempt stopped at batch 4326 and remains a failed experiment.
No recorder, full-memory transport or guest-memory write is added here.

The first new CLI scope failed before city restoration: frame-stats and
present-frames flags changed the saved execution fingerprint. This is a
correct refusal, preserved with native exit 1 and all three tracked processes
absent. A separate bounded scope removes those flags, without changing the
snapshot, module or saved input; tracing, value probes and CPU profiling are
explicitly excluded from the maintained execution fingerprint. No refused
restore or stale process endpoint is bypassed.

The original population-10 observation remains **187 / 10.029970 s =
18.644124 canonical presentations/s**. Its count/window implies about 53.64 ms,
3.64 ms beyond the original minimum. This small, stationary city is not a
busy-city release pass. A real Windows VM using the original demo and matching
settings/state is required to attribute that residual to emulator overhead
rather than original polling/display/scheduling behavior. No Wine reference
or invented native 20/30/60 measurement is used. The coordinator/owner was
asked on the board for that real Windows comparison if residual attribution
is required. It remains open.

## Demonstrated cost, without an optimization claim

The pre-trace V8 profile covers batches 4320–4360 after 20 warm-up batches.
Its 2,261 samples carry 498,659 microseconds of sample weights. Names use
the retained matching-module raw compiler facts, hash
`ffbc01830b8e666a6b2896d62396a43f2871a6eb319afc1b470d8018384ad0a4`.
An initial lookup correctly refused the unrelated default facts hash; the
matching retained producer was then used. No mismatched names are accepted.

| Self-sampled function | Share of raw profile |
| --- | ---: |
| `$uop_fast` | 18.78% |
| `node:inspector post` (measurement overhead) | 16.34% |
| `$th_copy32_ro_to_sib` | 13.94% |
| `_presentDxSurfaceToMainWindow` | 12.59% |
| CLI `raster-canvas.putImageData` | 8.50% |
| `$g2w_slow` | 5.29% |

The largest individual sampled emulator function is generic uop execution.
The specific copy handler performs a guest load/register update/SIB-addressed
store; it is a demonstrated guest-core cost, not a proved compatibility defect.
The two host scanout/canvas functions together account for 21.09% of raw
self weights, but the raster canvas is the CLI backend, not browser Canvas.
Neither its ranking nor the inspector-heavy short profile establishes the
cause of the browser's remaining spacing. No necessary game fix or >1%
genuine-game optimization gain is demonstrated. No optimization is made.

## Provenance and checks

The source view pins published `42f7878377a13018f5f18b188c4502d07f8f1fd8`
through the existing `tools/h3-scoped-git-source.cjs` reader. Its 7,691-entry
manifest excludes the fourteen foreign tracked runtime edits. Compiler
equivalence verifies 163 WAT inputs plus three closure inputs against the
retained published module, SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
The original installed-media check covers 114 files. The retained snapshot's
SHA-256 is `5056fa92569da94d834b70e72460efd9b1584f478d29efecbfce4876e2d4078e`.

The existing source-reader test and ten exact original-instruction checks
pass. Evidence includes aligned disassembly, state/clock addresses, pinned
source excerpts, source-read audit, original command lines and finite process
receipts. This is a documentation-only investigation: no implementation,
optimization, locked-build result, accepted fixed-work replay, quiet CPU
benchmark or new release-readiness claim. No benchmark box is created
(ID/state/expiry/stop receipt are all null).

# Heroes III walk clock dependencies, 2026-12-03

For owner task **T-44b9e20f-570d-4c4c-b6f4-10e49c062790**: the original
walk loop sets a **new guest-clock deadline for every animation substep**.
Reducing Worker RPC traffic need not shorten those substeps. It can reduce
deadline overshoot, clock-publication delay or work between substeps; source
alone cannot determine which currently dominates. No game, emulator, browser,
module, replay, build or timing experiment ran here. Disassembly serves only
Windows-emulator compatibility/performance diagnosis; the guest is unmodified.

Evidence: `scratch/runs/20261203-heroes3-walk-clock-dependency-diagnosis/`.
Authoritative source baseline is immutable Git commit
`fc0960688985cdc64a6da2fb41517c36e676e6df`; `source-identities.json` records
blobs/SHA-256 and separately identifies working changes. Initial exploratory
reads preceded these pins; relevant source was reread from Git. This is a
source diagnosis, not qualification of the concurrent working tree or a module.

The [game notes](heroes3-demo.md), [walking capsule](heroes3-walk-capsule-20261202.md),
[fixture recipe](heroes3-fixture-recipe-20261202.md), MIDI
[timing](midi-timing-corrections-20261020.md) and
[owning-Worker transport](midi-worker-callback-transport-20261107.md) already
cover gameplay, media history and callback semantics. A bounded search of
existing notes and retained text found the Dashboard's loop addresses but no
walk-loop listing. Only the local loop, directly called wait helper, setting
references and small tables were inspected here; no broad RE was repeated.

The registered installed `Program_Files/h3demo.exe` **exists**, 2,068,480 bytes,
SHA-256 `fd9e66162d6632abdcfa686188bde15a1fd2a0fba8324da92a25be6cbaf754e3`.
Its PE32/i386 header has image base `0x400000`, entry RVA `0x19b948`, and
timestamp 1999-03-06 10:27:33 UTC. This identifies the inspected installed
March demo, separately from the same-named distribution wrapper; it is not a
new distribution-authenticity certificate or complete media admission.
`walk-clock.asm` retains the bounded original bytes and disassembly;
`media-identity.json` records parsed PE imports/tables. The initial ignored-file
listing missed the EXE; direct path inspection corrected that, without a fixture search.

The [fresh capture refusal](heroes3-fresh-adventure-movement-record-20261203.md)
remains unchanged: `test/binaries/tlbs/stdole32.tlb` is absent, and the previous
attempt stopped before build. The laptop sync request remains the prerequisite;
no download, repair or retry followed. No approximate `648a6b87c` module or
historical capsule was executed.

## Original deadline and counters

All addresses here are **original guest image VAs**, not emulator-region bases.
The IAT entry `0x5b42c0` is parsed as `WINMM!timeGetTime`.

| Original bytes/site | Meaning |
| --- | --- |
| `0x474748..74b` | Adds direction components to two WORD coordinates through EDI before animation. Coordinate advance and visual substeps are different events. |
| `0x47475b..774` | Calls `0x49f380`; its Boolean AL selects `[0x5fbb38 + 4*AL]` as speed index. The helper tests bytes at the current object +`0xde`/+`0xdd`; it does not return the speed itself. |
| `0x4e1a7d..ab9`, `0x4e20a8..d7` | Read/write setting references associate human `Walk Speed` with `0x5fbb3c`, `Computer Walk Speed` with `0x5fbb38`. Their string pointers are `0x5b889c`/`0x5b88a0`. Thus record both values and the selector; do not assume the human setting is active. |
| `0x4747d4..800` | Index 4 takes one draw/update path and skips the timed substep loop. |
| `0x474805..845` | Loads delay D from `0x5b68f4[index]`, stride S from `0x5b68e0[index]`; signed `idiv` computes N=32/S into `[esp+0x14]`. EDI starts at zero; N<=0 skips the loop. |
| `0x47484b`, return `0x474850` | Calls timeGetTime via thunk `0x4d2280`; at return EAX is sampled t. `[esp+0x18]` holds D. `mov ebp,eax; add ebp,ecx` builds deadline d=(t+D) modulo 2^32. One such start sample per substep, **not one timeGetTime total**. |
| `0x474858..8ce` | Updates visual offsets `[esi+0xf4]`/`[esi+0xf8]` using S and direction. S=10, EDI=1 uses 12 instead, so three updates cover 10+12+10=32. |
| `0x4748d2`, `0x4748eb` | Calls `0x40e4e0` and `0x5903d0` before waiting. These are update/draw dependencies; a call count is not proof of a presented frame. Their full internal work was outside this bounded analysis. |
| `0x4748f0..f7` | Passes d in ECX to `0x4d2290`, then returns at `0x4748f7`. |
| `0x4748fb..8fe` | Increments EDI; signed EDI<N branches to `0x47484b`. Next substep reads a fresh t: this is not a schedule that adds D to the previous deadline. |

Original constant tables, without inferring the live setting:

| Index | S | D, guest ms | N | N×D, arithmetic only |
| --- | ---: | ---: | ---: | ---: |
| 0 | 2 | 100 | 16 | 1600 |
| 1 | 8 | 50 | 4 | 200 |
| 2 | 10 | 50 | 3 | 150 |
| 3 | 16 | 50 | 2 | 100 |
| 4 | 32 | 100 stored, unused here | bypass | no timed-loop bound |

These are clock thresholds, **not measured tile durations, FPS or browser step
times**. The surrounding tile/path work adds dependencies. At ordinary indices,
each substep's earliest wait completion is its own d; late work is not recovered
by shortening the next substep. This statement assumes forward clock progress
within the signed comparison horizon, not arbitrary DWORD wrap jumps.

Wait helper `0x4d2290` first reads timeGetTime at return `0x4d22a0`, subtracts d
and exits on `jns`. If early, it drains `PeekMessageA(PM_REMOVE)` with
TranslateMessage/DispatchMessage, conditionally runs GetMessageA while iconic,
then calls `0x52d8a0`, `0x4c8650`, and timeGetTime at return `0x4d2355`.
`sub eax,[esp+0xc]; js 0x4d22bc` repeats until signed `(now-d)>=0`.
There is **no Sleep import directly in this helper**. Message handlers and those
two callees can add work/blocking; their complete internal dependencies remain
UNKNOWN. A tile coordinate change, substep start, wait-helper poll, draw call,
guest present and displayed image must not share a denominator.

## Current emulator dependency map

1. **Clock supply.** In committed `host.js`, `_beginGuestTickBatch`,
   `_guestClockNow`, `_guestTickMs` derive ordinary browser time from the host
   scheduler clock and startup elapsed time, preserving monotonic state modulo
   the host's 31-bit mask; runnable Worker bootstrap can hold the origin.
   Frozen mode charges explicit steps; a deadlineClock selects `_waitNow`.
   `_advanceGuestTickMs` advances authoritative state for explicit orchestration;
   the Worker's `advanceGuestTime` is a separate blocking request. None of these
   makes a timeGetTime call itself add a fixed number of milliseconds.
2. **Publication.** Browser Worker-step startup publishes `_guestTickMs` into
   broker `SLOT.TICK`. `createWorkerImports.get_ticks` reads that shared atomic
   cell locally. Repeated reads within a slice can therefore see the same value
   while host time passes. MIDI RPC completion does not itself refresh TICK.
   Budget exhaustion, host scheduling and the next publication can govern when
   the original helper sees its deadline. Record clock mode and publication age.
3. **API continuation/park.** `handle_timeGetTime` in
   `src/09a7-handlers-dispatch.wat` reads ticks, tries the spin detector, otherwise
   calls MIDI service **before writing EAX**. A successful park returns without
   completing the API. `clock_spin_step/arm` in
   `src/09a7d-handlers-shell-file.wat` require repeated value/callsite/ESP,
   nonpoll/work/register checks and enabled threshold. First qualification uses
   K (default 8), later same-site qualification 2. A park names tick+1, yield 14,
   not the game's d. Browser `host.js` clears yield and calls `_workerParkMain`
   with owed/configured delay; scheduler arms and runnable siblings bound the
   actual park. Sibling Worker handling in `ThreadManager` is separate. Neither
   the presence of the detector nor its comments prove this H3 path parks.
4. **RPC dependency.** Committed `lib/guest-rpc.js` at the baseline includes
   b772f81ae: per-import-factory timestamp equality skips repeated MIDI service;
   generic blocking imports invalidate it. The special route preserves rectangle
   cache; generic calls and published GEN changes can clear it. Non-skipped calls
   use `brokerCall` → render fence/check → post → `Atomics.wait` → `serveRpc`
   → host import → response/notify → continuation. Errors propagate as errors.
   This is host-service blocking, distinct from guest scheduler waits.
5. **MIDI completion.** Committed `lib/host-audio.js` `_midiService` scans running
   streams with 128 iterations per device/call, cumulative fractional deadlines
   and signed due tests. `_midiComplete` writes DONE/removes INQUEUE before
   notification. Event signaling or queued function/window delivery follows the
   registration. Owning-Worker offers/pumps and guest callback execution are
   later boundaries, not guaranteed by the RPC reply. No open stream is needed
   to pay the original empty service RPC. Actual H3 stream occupancy is UNKNOWN.
6. **Presentation.** `get_present_frame_ends` counts emulator DirectX presentation
   events per instance. Host `_presentAtBoundary`/`_queuePresentFrame`/`_presentNow`
   handle dirty state, publication holds and rAF, then upload/composite. WinePerf
   `frameUpload(...,uploaded)` observes that host stage. Neither counter proves
   physical scanout or one displayed image per walk substep.

The [parallel MIDI lifecycle review](heroes3-midi-rpc-dedupe-lifecycle-review-20261203.md)
owns `lib/guest-rpc.js` and its tests. Its bounded-backlog/error findings refute
the broad “idempotent within a millisecond” source comment; that comment is not
used as proof here. This task neither edits its files nor duplicates its tests.
The original b772f81ae commit message's laptop throughput/present claims are
historical reports, not a current same-build experiment. At this note's final
source check the correction was still queued and the latest committed change
to that file was b772f81ae. No unpublished patch is treated as current behavior;
the run metadata records the final committed comparison, if publication arrives
before sealing.

## Bounded later observation recipe and falsifiable outcomes

After the existing fixture prerequisite is satisfied, a separately authorized
quiet browser experiment should hold the WASM bytes, host sources other than
the explicitly chosen guest-rpc arm, media, viewport, thread/scheduler settings,
Walk Speed values and ordinary ground route fixed. Record exact arm hashes:
post-lifecycle-fix versus original dedupe and pre-b772 behavior are **three
different states**. Reverting today's whole file to b772's parent could remove
unrelated work; it is not automatically an isolated same-build control.

Bound each arm to three completed equal routes, one hero and no encounters,
with a finite overall deadline (e.g. 120 s/arm). Stop on refusal/failure; no
automatic retry. Use a short diagnostic window, then uninstrumented matched
walks for elapsed observations. Existing probes disable fast paths and alter
cost; do not time the probe run as if it were the ordinary browser arm.

- Existing `--count`/ValueProbe can validate substep versus poll multiplicities
  and snapshot values at verified block entries `0x474850`, `0x4748f7`,
  `0x4d22a0`, `0x4d2355`. Example start tuple is
  `eax|[esp+0x18]|ebx|edi|[esp+0x14]|esi`; helper poll sample at `0x4d2355`
  is `eax|[esp+0xc]`, not proof it is the final poll. Count the loop-exit
  branch `0x4d235f` separately from the already-due exit `0x4d2361`;
  the latter is also reached after the former. Probe syntax is left-to-right. Histograms lose order;
  baseline ValueProbe is synchronous main-instance coverage, not an authenticated
  browser guest-main Worker stream. These are candidate diagnostics, not a
  claim the CLI probe is already wired to that Worker.
- Existing broker per-slot call census (`countCalls`, `stats().calls`) provides
  MIDI/rectangle counts; enable it before links are constructed. It counts
  brokered imports, not skipped wrapper invocations or milliseconds. Existing
  `GuestRpc.configureTiming` and `WorkerLink.timingSnapshot()` provide finite
  host/Worker rings, endpoint/slot IDs, RPC names and paired wait-enter/return
  boundaries. Capacity is at most 4096; retain dropped/errors/unavailable and
  reject a missing pair. These rings do not currently bracket host service
  entry/exit for MIDI; the selected import timing wrappers cover other imports.
  Matched waits give RPC blocked duration, not CPU utilization or all-worker
  wait share. Report the exact observed denominator/window and uncertainty.
- Read per-instance presentation counters at the same boundaries; separately
  retain WinePerf upload/composite observations and selected ordinary images.
  Exclude menus, objective dialogs, edge pan and chest dialogs. Rates require
  an actual measured time window; batch/call totals and N×D cannot supply one.

**Genuinely missing correlation:** the inspected observers do not provide an
ordered, bounded, authenticated tuple stream from the owning browser Worker
joining `(substep ordinal, t, D, d, helper-exit now, EDI/N, coordinates)` to a
common host timestamp and TICK publication sequence/time. Without that join,
per-step deadline overshoot, publication staleness and wall ms/substep remain
UNKNOWN; histograms or periodic EIP samples cannot reconstruct them. Separating
RPC queue delay from synchronous MIDI service cost additionally needs paired
MIDI host-entry/exit markers with request identity. Physical display timing
needs browser/compositor evidence beyond existing upload counts. These observer
requirements are described only; no speculative instrumentation was implemented.

Testable alternatives: unchanged t→d thresholds and wall substeps with lower
RPC wait imply saved work was absorbed in deadline/message polling or idle time;
lower `exitNow-d` with faster equal routes supports removed host/compute
overshoot; long unchanged TICK runs ending at slice publication support clock
delivery gating; unchanged guest progress with fewer uploads supports display
coalescing. A changed speed selector, route, clock mode or lost tuple invalidates
those comparisons. None is established by this source-only task. Current
ms/step, presents/s, RPC/s, wait share, audibility and performance gains are all
**UNKNOWN / NOT MEASURED**.

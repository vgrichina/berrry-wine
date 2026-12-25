# Public Elasto Mania Shareware timing path, 2026-12-25

Shareware 1.11a consumes elapsed `timeGetTime` time through a catch-up loop,
then renders the accumulated simulation time. Its active race HUD formats that
same accumulator. A presentation can follow zero, one or several physics
increments. Counting presentations therefore does not measure physics updates.
The original path below has a maximum **increment size**, not a discovered
native render-rate cap. No new game rate, cap, CPU result or gain is measured.

This is original-byte and published-source inspection for Windows 98 emulator
compatibility. No game, browser, native fixture, capture, WARP, benchmark,
endpoint, worker or box was started. No original bytes, input, assets or
maintained implementation changed. Evidence and executable offline checks:
`scratch/runs/P1-elasto-timing-light-20261225/`.

The public registry is `elasto_mania_sw`; corpus ID is `elasto-mania-sw`.
The inspected `test/binaries/candidates/elasto-mania-sw/Elma/Elma.exe` is
348,160 bytes, SHA-256
`6781a4e1af27760086ae3e5b1e8e689824694483c715b51b3e5335c905d44737`.
All addresses below are original PE virtual addresses for **that** executable.
The registered 1.0 sections of [the combined game note](elasto-mania.md) and
Elasto II are not address or timing authorities for this path.

## Timer, accumulator and increment

The ordinary Play caller at `0x42c2d6` calls `0x41efa0`. That function loads
the level, clears its simulation accumulator, establishes a clock baseline,
initializes actors, and enters the riding loop at `0x41f218`.

| Original boundary | Verified operation |
| --- | --- |
| `0x43b443` in reset helper `0x43b440` | Calls IAT `0x447178`, parsed as `WINMM.dll!timeGetTime`; zero-extends the returned DWORD into a qword before `FILD`; multiplies by double `0.182` and stores baseline at `0x48e0b0`. |
| `0x43b413` in elapsed helper `0x43b410` | Calls the same import, converts the same way, multiplies by `0.182`, subtracts that baseline. This is floating subtraction of absolute samples, not an observed per-frame counter. |
| `0x41f0b7` | Resets the baseline after level loading/initialization. More actor/setup work follows before the loop; the first rendered frame alone does not establish a settled riding window. |
| `0x41f218..0x41f23c` | Samples elapsed time once for this outer iteration, multiplies by `0.0024`, stores target `T` at loop-frame `[esp+0x30]`. Targets below `0.000001` are replaced by that epsilon. This is a lower floor. |
| `0x41f260..0x41f26d` | Compares accumulated time `S` at `[esp+0x18]` against `T - epsilon`; skips directly to the rendering preparation if `S > T - epsilon`. |
| `0x41f293..0x41f2c0` | Chooses `dt = min(0.0055, T-S)` on the ordinary finite, positive-time path. The default full increment is retained when `S+0.0055 <= T`; otherwise the residual is used. |
| `0x41f307` | Calls actor step `0x41f8b0`, passing `S` and `dt` as doubles. An already-done actor can bypass the call. A second actor call at `0x41f359` is mode/state dependent. |
| `0x41f9d2` | Inside that actor step, calls integration body `0x420c20`, returning at `0x41f9d7`, then calls the collision/classification body at `0x422880`. Merely entering the integrator is not completion. |
| `0x41fd33` | Normal actor return after its event-processing loop. A distinct terminal return is at `0x41fc09`; event classification can also set the caller's done output at `0x41fcd1` before the normal return. |
| `0x41f40f..0x41f417` | Normal nonterminal outer join adds `dt` to `S`; post-store continuation is `0x41f41b`. Finish/done branches can leave before this commit. |
| `0x41f428` | Repeats increments until `S > T-epsilon`. There is no new time-source sample within this backedge. |
| `0x41f585`, continuation `0x41f58a` | Calls scene renderer `0x41b8d0` using accumulated `S`. This can follow the zero-step bypass. Outer iteration counter `[esp+0x2c]` increments separately at `0x41f677`. |

On this bounded outer path there is no upper elapsed-time clamp or fixed
number-of-steps accumulator cap: a larger target backlog is divided into more
increments before rendering, unless a terminal branch leaves first. This does
not establish what every called helper does in every game mode. The periodic
call at `0x41f28e` services audio; it is not evidence of a fixed render sleep.
The integrator selects alternatives through actor field `+0x150` and a jump
table at `0x4211cf`; its numerical stages must not be counted as extra outer
updates.

For API milliseconds `M` and the baseline sample `M0`, the ordinary path is:

```text
T = max(0.000001, (M * 0.182 - M0 * 0.182) * 0.0024)
while S <= T - 0.000001:
    dt = min(0.0055, T - S)
    advance applicable unfinished actor(s) using (S, dt)
    if the outer terminal/finish guards exit: leave without this S commit
    S = S + dt
render scene using S
```

These are reconstructed finite-value equations, not executed game measurements.
One API second corresponds to `0.4368` internal time units. The full increment
`0.0055` represents approximately `0.0125916` race seconds; residual increments
can be smaller. Its reciprocal is not a measured update cadence or render cap.
For a monotonically advancing target and an ordinary completed catch-up pass,
the accumulator finishes within epsilon below that sampled target. A later
clock sample is needed to reveal time spent catching up or rendering.

## The active HUD closes the unit conversion

The scene caller loads `S` low at `0x41f488`, retains its high half, and pushes
the double at `0x41f583..0x41f584`. The scene forwards time into `0x41bc30`
(calls at `0x41ba24` / `0x41bae3`). Its EBP-relative arguments `+0x10/+0x14`
are loaded at `0x41c190` / `0x41c18c`, pushed at `0x41c19c`, and forwarded to
HUD `0x405bc0` at `0x41c1af` or `0x41c1ca`.

At `0x405cb9`, the HUD loads double `228.93772893772896` from `0x447200`.
At `0x405cbf`, it multiplies the active simulation-time argument, now at
`[esp+0x48]` after the HUD's local allocation and saved registers. The call at
`0x405ccf` uses conversion helper `0x43ce4c`: it sets x87 rounding toward zero,
converts to integer, then restores the control word. Formatter `0x403ca0`
divides by 100 at `0x403cc2` and by 60 at `0x403cda` for centiseconds and
minutes. Thus the active positive-time HUD is:

```text
HUD centiseconds = trunc(S * 228.93772893772896)
HUD seconds      = HUD centiseconds / 100
0.182 * 0.0024 * 228.93772893772896 = 0.1 centiseconds / API millisecond
```

The active race timer therefore reports **consumed simulation time**, with
centisecond quantization, x87 rounding details and presentation age. It is not
an independent wall stopwatch. The optional finish-time double has a separate
conversion at `0x405d29..0x405d40`; a frozen finish result must not be treated
as active progress.

A future completed-riding quantum observation should join the ordinary Play
invocation, first-actor call `0x41f307`, normal actor RET `0x41fd33` and actual
caller continuation `0x41f30c`, applicable integration/collision return,
positive finite `dt`, cleared done/finish outputs, no terminal escape, and
the accumulator commit through `0x41f417` to `0x41f41b`. Keep owning instance,
thread, race/invocation generation and stack frame throughout; revalidate
original executable pages. A PC hit at `0x41f41b` alone is not that proof:
the first actor has a skip branch, other modes share helpers, and the second
actor has its own eligibility. Count completed quanta and sum their `dt`
separately. A scene return at `0x41f58a` establishes neither an actor update
nor a successful presentation by itself. No such observer is implemented or
executed here.

## Menu, loading and pause exclusions

The ordinary Play caller shows loading before entering `0x41efa0`; level
initialization at `0x41f006` precedes clock reset. Exclude loading and initial
post-reset actor setup. Escape poll result at `0x41f66f` branches at
`0x41f671` to cleanup `0x41f793`, leaving the active riding body. Exclude
menus, failure/death/finish, replay, restart and each transition; restart
requires a new race baseline. The bounded inspection does not resolve every
in-game pause/menu implementation. It supplies no permission to infer active
progress from a still-visible track or a helper's name. Reject an interval
crossing an unclassified pause, rather than subtracting an assumed duration.

Browser host pause/clock holds are a separate exclusion described below.
Neither the menu wall interval nor the 12-second shareware registration-page
wait in earlier notes belongs in active riding timing.

## Original render and the emulator's presentation boundary

Scene completion calls `0x405110` at `0x41bb03`. Its DirectDraw branch calls
`0x4384a0` at `0x405146`: back-surface Unlock through vtable `+0x80` at
`0x4384ce`, then primary-surface Flip through `+0x2c` at `0x4384f5`. The two
arguments pushed at `0x4384ee` are zero: null override target and flags zero.
This call does not request `DDFLIP_WAIT`. HRESULT is tested at `0x4384f8`;
error/restoration paths exist. Even the helper return `0x438519` alone is not
proof of a successful Flip. The alternate `0x4052b0` branch is outside this
DirectDraw presentation chain.

Published `src/09a8-handlers-directx.wat` emits `host_dx_trace(kind=5,
dx_slot_of(entry), ...)` in `dx_present`, before image upload/composition.
Published `lib/host-imports.js` emits the canonical `onGuestFrame` event with
`kind:'directdraw'` and a numeric surface `slot`. `host.js` adds slotless
kind-5/kind-6 wrapper callbacks. Retain the established numeric-slot filter;
do not sum wrappers, assume every surface is the active primary, or hardcode
historical slot 3 without proving the current allocation/generation.

The registry's `presentCap:60` and DirectDraw frame-end pacing are emulator
policy. The default source pacing mode is the smooth controller. Neither
that setting nor canonical event cadence certifies physical display cadence.
The original zero-step redraw/catch-up structure also prevents a universal
one-update/one-presentation mapping. Compositor acknowledgement and physical
scanout remain different boundaries from CPU `dx_present`.

## API time in the published browser source

The inspected source base is `6cb73f92b945b537236c3d77c20f9d7b140c65a8`.
`checks.json` pins Git blob OIDs and hashes for all seven relevant source
files. They are read from Git, excluding foreign WIP in DirectDraw and host
imports; this task did not build or load a module from those sources.

`handle_timeGetTime` in `src/09a7-handlers-dispatch.wat` obtains
`host_get_ticks` and returns the tick through EAX; its clock-spin scheduling
logic does not make the game a fixed-physics-FPS program. In the page-owned
path, `host.js` overrides `get_ticks` with `_guestTickMs`. In the browser
Worker path, `lib/guest-rpc.js` loads the integer `SLOT.TICK` from shared
publication; the page publishes `_guestTickMs` there. It can therefore be
quantized/stale between publications, not a fresh page wall sample at every
original call.

Normal `_guestTickMs` takes a monotonic maximum of integer elapsed time from
`_startupElapsed(now-wallStartMs)` and previous/batch samples, with polling
stride behavior. `_guestClockNow` uses the audio scheduler clock
(`performance.now()` in the browser, with a `Date.now()` fallback) and accounts
for hidden pause and runnable-Worker boot holds. Hidden resume slides the
origin past the pause; snapshot-held and frozen modes have distinct paths.
The Shareware registry has no startup-clock override. A future observation
must verify the actual loaded mode and thread/deadline-clock configuration;
source intent alone is not an observed guest-API/wall-time ratio.

## What earlier evidence already resolves

Reuse [the reviewed December 20 report](elasto-shareware-performance-20261220.md),
including its canonical filter and profile exclusions. Its two rightward
riding timer/wall brackets, `0.966..1.031` and `0.960..1.019`, already support
near-real-time simulation progress in those historical windows. The first
window's `0.895..0.937` lags. This static path explains why the active timer
is relevant; it does not upgrade those bounds or measure current main.
The profiled 84.78 canonical events/s despite policy 60 remains unresolved.
The reviewed profile's roughly 64% idle remains separate from process CPU;
no fresh profile analysis or saturation inference is needed.

[The December 21 seed](elasto-shareware-gameplay-seed-20261221.md) already
accounts for its apparent recording/timer discrepancy: 3,200 batch ms plus
3,466 vertical-blank ms equals 6,666 guest ms, consistent with the displayed
6.67 seconds. Its 3.2 nominal encoded seconds are not a wall denominator.
No new CLI or WARP replay is needed to rediscover that accounting.

[Published browser pacing](elasto-published-browser-pacing-20261222.md),
[earned capture](elasto-earned-capture-20261222.md), and
[Play after both recorder fixes](elasto-play-entry-after-two-fixes-20261222.md)
leave current normal browser pacing unearned. Their failed scopes stay closed.
The old performance run's result record and selected images survive; its
raw `analysis.json` and `browser/sample-*.json` are absent at this inspection.
Historical numbers above are reused from the reviewed note, not freshly
recomputed from missing raw data. No recovery, old endpoint or media copy was
used. [The earlier math note](elasto-math-readonly-20261222.md) remains context,
not evidence of a newly measured game rate.

## Minimal future normal-browser observation, not run

Use a separately authorized fresh normal-browser scope on the public
Shareware registry and exact original SHA above. Keep normal clock, renderer,
budget, input and configured pacing; pin the actual loaded module/runtime,
Worker mode, visibility, refresh configuration and observer settings. Ordinary
title/name/Play/Warm Up navigation is documented in the linked route. Start
only after loading/setup, on an uninterrupted visibly active riding interval,
and stop before death, finish, pause, menu or restart. Use one bounded window;
no benchmark/capture/WARP prerequisite is needed merely to observe this
clock/presentation relationship. Those other acceptance requirements remain
unchanged.

Collect three distinct streams on a common page monotonic-time axis:

1. **Simulation:** bracket start/end active HUD reads (centiseconds and frame
   age) with page timestamps. For exact update attribution, first implement
   and validate the scoped completion join above; record `S_before`, `dt`,
   `S_after`, target `T`, the actual originating `timeGetTime` return, race and
   invocation identity. Keep a bounded counter/sum and selected endpoints,
   not full traces or synchronous per-step browser RPC. Without this join,
   retain HUD/wall evidence and mark completed-quantum count unknown.
2. **Guest presentation:** chain the existing callback, retaining only kind
   `directdraw` with numeric slot, actual surface identity/generation and page
   receipt timestamp. Preserve wrapper counts separately as a filter check.
   Page receipt can lag Worker production; do not treat it as compositor time.
3. **Browser composition:** bracket each relevant canvas upload/composition
   with its presentation identity and retain available compositor presentation
   feedback. `requestAnimationFrame` timestamps alone describe opportunities;
   they do not prove a distinct guest image reached display. If the available
   observation supplies only rAF, report that stream as opportunities and
   leave actual compositor/display presentation rate unknown.

At compatible, complete endpoints report independently:

```text
simulation seconds = (S_end - S_start) / 0.4368
simulation / wall  = simulation seconds / active wall seconds
API / wall         = (M_end - M_start) / (1000 * active wall seconds)
backlog seconds    = (T - S) / 0.4368 at the same target/commit boundary
completed quanta   = qualified commit count; also retain sum(dt)
guest cadence      = canonical numeric-slot events / their timestamp interval
composition        = matched presented identities/times, or UNKNOWN
```

Bracket HUD endpoint uncertainty explicitly; do not mix screenshot-call
timestamps with a different event-window denominator. Exclude any visibility,
snapshot, boot or clock hold crossing, as well as game transitions. Compare
API/wall and simulation/API before attributing slow simulation to rendering:
lag may be in the exposed clock, accumulated catch-up work, presentation
pacing or observation delivery. Repeated content, discarded uploads and
unmatched compositor identities need separate counts. No single “FPS” field
can substitute for these quantities.

## Offline validation and custody

From the repository root, run:

```sh
node scratch/runs/P1-elasto-timing-light-20261225/check.cjs
node scratch/runs/P1-elasto-timing-light-20261225/refcheck.cjs
```

The first checks exact EXE identity, parsed import, constant bytes, specific
instruction anchors and relative CFG edges, independent decoding, HUD units
and published-source anchors. It runs no guest. Focused GNU disassemblies and
range hashes are retained; exploratory camera/replay ranges are not evidence
that every disassembled byte is executable or that every pause path is solved.
The second checks document references, retained-source availability/pins and
foreign-file custody. The initial checker exceeded Node's default subprocess
output buffer while reading a large published WAT blob; that failure is
retained, the buffer bound was corrected, and the completed checks pass.
An initial custody assertion also detected a concurrent peer compiler edit;
the board records that worker's ownership/correction. The reference report
distinguishes any such live change from unchanged files and retains the exact
diff. It never uses that physical compiler WIP as published-source authority.

Only this note is committed. Run-local JavaScript/evidence stays ignored;
no maintained code change requires a new FULL build. Git plus the owned
new-file patch, original path/hash and focused checks are the recovery recipe;
there are no source-tree or original-media copies. Evidence `result.json` is
written last. Box ID/state/expiry/stop receipt are all null. The current root
guardian remains owned by the coordinator and is untouched. Ownership is
released at completion and this worker stops.

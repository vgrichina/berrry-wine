# AoE II ordinary mouse gathering investigation, 2026-12-04

Evidence: `scratch/runs/20261204-aoe2-mouse-gathering/`.
This is Windows 98 emulator compatibility work on the original Trial: mouse
delivery and message-pump inspection implement the guest Windows API, not
host input capture. No guest patch or Wine reference run is involved.

## Checkpoint admission and preserved corpus

The original retained 2001/2101 checkpoints and completed-production 2201
checkpoint were read with the maintained SHA-verifying container reader.
All contain 512 MiB of linear memory and use module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
19 host parts and VFS version 2. The module's layout stamp
`fdcc71c454050a29` matches the current generated host mirror. All 249 host
files in the preceding capture manifest match, and all 96 original media
files match their size and SHA-256 pins. No layout or version override is
needed or used. Container inspection alone is not a successful runtime restore.

The fresh locked **full** build passes, and its module is byte-identical to
that retained module. `fresh-build.json`, `build-command.json` and the native
receipt identify this shared dirty checkout; `base-commit.txt` and the
relevant binary diff retain provenance. This is not a clean-HEAD claim.

The historical production recipe, blocker metadata, quiet queue, 2001/2101
snapshots and complete production WARP are pinned in `frozen-inputs.json`.
This investigation owns only the distinct nested
`scratch/perf-suite/aoe2/mouse-gathering-20261204/` entry. It does not replace
or relabel the qualified production capsule or change native collector inputs.

## Causal boundary and unchanged regression

`renderer-input.js` records the originating WM_MOUSEMOVE as pending. For a
native USER window, a later coordinate button press waits for that move's
`polled` acknowledgement as well as the hover time floor. A host FIFO poll
cannot acknowledge native exhaustion: posted messages, paints and timers may
still be delivered by USER. The production acknowledgement comes from an
unfiltered empty PeekMessage or parked GetMessage and checks the same memory,
thread, window object, visible lifetime and native generation.

Thus a continuously nonempty native pump can starve the original button
before it reaches the guest. The retained original investigation already
distinguishes this from a game that never processed hover: visible villager
hover text and returned original frame/cursor code coexist with exact DOWN/UP
still queued. See [the original hover trace](aoe2-hover-starvation-fix-20261202.md).

The unchanged tracked `test/test-aoe2-consumer-contract.cjs` passes on the
fresh module. Its positive and deferred authored x86 programs have the same
161 public host calls, 15 invocation frames and 15 actual returns, including
nested callbacks and subsequent cursor sampling. The positive commits its
authoritative cursor state five times; the deferred program commits it zero
times and writes staging state instead. Both retain the exact DOWN until a
real KillTimer and a real unfiltered empty owner query.

This is a concrete counterexample to admitting input solely on a timer,
cursor read, callback return or post-sampling helper return. Such a rule
cannot distinguish the successful consumer from the deferred control. The
test's private writes and original AoE addresses are diagnostic witnesses,
not production predicates. No tracked assertion, keyboard production behavior
or foreign audio implementation is changed.

## Runtime observation and limits

The first diagnostic's 180-second slot admission expires with exit 200 and
`leaked:false`, before any emulator starts. Its empty log is not a failed
restore or a game observation. A distinct scope extends admission to 900
seconds, retains a 180-second CLI runtime bound and a 1140-second total
native deadline, and uses the same one weighted slot and 6 GB disk guard.

That fresh scope restores 2101 normally, including all 19 host parts, and
closes **exit 0, leaked:false**. Ordinary canvas mousemove at 2105, left down
at 2110 and left up at 2130 target guest point (272,427). The move reaches
DispatchMessage at 2106. At 2200 the personally reviewed `held2.png` shows
**“Click to select this villager.”**, the Town Center still selected, wood
200, food 150 and population 5/5.

At 2201, `held2.wasnap` contains the exact original `0x201`/`0x202` edges to
`0x1000f`, lParam 27984144, still in the host FIFO. The originating move is
pending, nativePump true, polled false, generation 15, with the same saved
visible window object. All **82 unfiltered PM_REMOVE peeks return TRUE**:
78 WM_TIMER, one WM_MOUSEMOVE, two WM_NCHITTEST and one WM_SETCURSOR. There
are no guest button dispatches; 1094 GetCursorPos calls do not clear the
barrier. `input-analysis.json` verifies these observations from the complete
log and SHA-checked saved renderer state.

The requested `--count` probes print zero because their configuration was
installed before restore and the snapshot overwrote the counter globals.
Those counts provide no execution or absence evidence and are excluded from
the verdict. API tracing and the saved input state establish the blocker.
The runtime deliberately supplies a new ordinary mouse input schedule; this
is supported input replacement, with zero earlier events dropped, not a
snapshot configuration bypass.

The unchanged native hover and callback-readiness suites pass on the same
fresh module (14 and three check records). The hover suite's first admission
also expires without starting a guest; its separate longer-admission scope
passes. All seven native scopes, including both admission-only expirations,
close without leaked tracked processes or disk-guard triggers. The lowest
sampled free space is above 6 GB.

The first causal failure is **host button admission awaiting native queue
exhaustion in a nonempty pump**, before ordinary selection reaches the game.
The unresolved repair contract is how to acknowledge completed hover work
without falsely acknowledging the deferred consumer protected by the
unchanged regression. The fresh positive/deferred counterexample rules out
the inspected sample/return heuristics; it does not prove that every possible
future contract is impossible. No demonstrated Win32 handler fix was found.

No production code, existing assertion or foreign audio work is edited.
Keyboard production remains covered by the preserved qualified capsule;
this run does not retrain a villager. The new save is a diagnostic blocked-input
checkpoint, not a gathering checkpoint. Ordinary select/right-click gathering,
resource evolution and a representative strict gathering WARP remain
unqualified. The nested entry is explicitly preparation-only and excluded
from measurement. No final CPU numbers, benchmark box or deployment exist:
box ID, state, expiry and stop receipt are all null. `result.json` is written
last after publication and resource closure.

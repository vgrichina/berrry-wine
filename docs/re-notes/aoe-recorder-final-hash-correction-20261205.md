# AoE WARP final-memory diagnosis, 2026-12-05

Task T-797f7d86. Evidence:
`scratch/runs/aoe-recorder-final-hash-correction-20261205T210523/`.
This is Windows 98 WebAssembly emulator compatibility work. Guest mouse and
keyboard controls implement emulated input; they do not collect real-user input.

## Cause and first divergent bytes

The retained recorder-scan-cost-fix AoE WARP deterministically fails unchanged
strict FULL replay in V8 and SpiderMonkey at event 298441. Both compute
`e0d76a5c/e0e3169f`; the recorded final hash is `5cedbd6c/a56cab8f`.
`reproduce.json` retains finite native supervision and both engine failures.

The bounded export scan seed omits `$DI_MOUSE_INPUT_STATE`. The retained module's
own facts place this 288-byte region at 129561344. Its wider import scan includes
the containing chunk. Raw host mouse motion updates the DirectInput accumulators
between exports. The export entry scan misses those writes. A later import's
pre-call absorb copies them into the shadow as though they were guest stores,
without emitting MEM. The eventual full END drain sees equal bytes and cannot
recover them. This is an invalid range assumption in this capture recipe.

The first demonstrated divergence is before event 148, `menu_open_hwnd`, in batch
6402, following the event-146 `clip_cursor_active` result of zero. The first
different byte is address 129561344: replay has `04`, expected host output `52`.
The four affected little-endian i32 values are:

| Address | Replay | Expected after first motion | Expected at termination |
| --- | ---: | ---: | ---: |
| 129561344 | -252 | 82 | 5 |
| 129561348 | 318 | -3 | -13 |
| 129561616 | -443 | -109 | -186 |
| 129561620 | 277 | -44 | -54 |

These expectations come from executing the actual production renderer input
writer on **separate diagnostic memory**, initialized with the retained SNAP's
DirectInput bytes and saved renderer transform/mouse point. The original host
source hashes match. The real input journal maps canvas (386,198) to guest
(482,247), then (324,190) to (405,237), from saved point (148,568). The retained
ring is full (head 0, tail 64), so ordinary button queue attempts add no entries;
the motion overflow accumulators still change. `di-expected.cjs`,
`expected-di.json`, `first-timeline.json` and `di-final-comparison.json` retain
the writer, addresses, ordering and complete region comparisons.

An independent read-only calculation using these expected host output words
and the unchanged replay words elsewhere produces **both exact recorded hash
words**, 1559084396 and 2775362447 (`independent-host-output-hash.json`). It does
not modify replay memory, the WARP, stored hashes or the verifier. The original
strict replay still fails. All 4,584 keyboard-state outputs were also checked
against the balanced mouse-button journal; RECT results match the saved 800x600
transform. Initial all-zero-key and single-word hypotheses are retained as
rejected diagnostic hypotheses, not explanations.

## Correct capture configuration and regression

For this exact retained module, preserve the existing export seed and add its
facts-derived `[DI_MOUSE_INPUT_STATE.base, base + size)` range:

```text
--replay-export-scan-ranges=0-131072,128874320-128874336,134006720-134009344,129561344-129561632
```

The addresses above are evidence for module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`, not portable
layout constants. `recipe-verification.json` verifies all original 136 input
pins, the matching production host hashes, and all 303 generated region-map
entries against the retained module facts (the facts additionally contain the
DIRECT_WINDOW span). `corrected-capture-args.json` is an unlaunched argument
template; it deliberately does not claim an aligned new checkpoint exists.
Future captures must derive the range from their exact module facts, retain
normal snapshot identity/layout checks, and independently qualify FULL replay.
This correction addresses the demonstrated omitted region; it is not proof
that every future host writer is covered.

`test/test-wasm-replay-first-difference.cjs` now includes the demonstrated
mechanism: an independently authored four-word host update in an omitted export
region, followed by a wider import absorb. Its missing-range negative control
fails the unchanged FULL verifier despite a complete END. Adding the range
passes. Ordinary test invocation runs both controls in sequential processes.

The actual-recorder fixtures use 512 MiB shared memory, two instances, all four
mutable globals per instance, sparse writes at both ends, aliases/overlap,
nested/reentrant calls, host and Wasm traps, and END-only writes. V8 and
SpiderMonkey compare all memory and all globals at both original endpoints.
For ordinary, missing-range and corrected-range variants, replacing only the
equal-span discovery with the old byte loop produces byte-identical complete
WARPs. Both old and optimized discovery fail the missing-range control and pass
the corrected control. `fixture-recheck/fixture-proof.json` records the results.
This causally separates the omitted coverage from commits 111cf742c/f2e6b4da5.

Actual growing shared memory exercises old/refreshed aliases too. The separate
512 MiB + one-page recorder case reproduces the previously documented stale
replay typed-array-view limitation in both engines, with byte-identical
baseline/candidate logs. It is not labelled a passing growth replay and cannot
cause this fixed-512-MiB AoE failure. No growth repair or foreign scanner cleanup
changes are included.

## Validation and qualification limit

The finite actual CLI fixture proves a persistent nonce, at most five total
steps per ACK, balanced **consumed** left/right keys (native callback caption
`DUDU`), END, both endpoint globals and all writer FDs closed before ordinary
quit, native exit 0 and both EOFs. Both engines pass strict FULL replay of all
512 MiB and both instances' 4,411 globals at both endpoints. Its first shell
attempt rejected intermediate CLI batch marks as endpoints; the corrected
evidence harness filters those marks and still requires both actual endpoint
rows, unchanged FULL verification and no settings/loose/flush.

Focused absorb-copy, export-ranges, writers, segments, retained-input, progress
and create-cleanup tests pass, as does the locked full build. The recorder and
scanner cleanup WIP remains owned by its author and unchanged by this task.

No fresh AoE game, workers, quiet boxes or final performance measurement ran.
The old four-batch/0.2-guest-second log remains excluded: its omitted host writes
are intrinsically unrecoverable from the recording, and its planned final
endpoint globals are absent. An isolated perf-suite blocker entry retains
`CPU_NULL`; a new 8–12-second useful-gameplay capture with aligned save, complete
endpoint evidence and strict FULL qualification is still required. Historical
partial captures, exclusions and canonical entries are preserved.

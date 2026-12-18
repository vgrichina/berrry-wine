# UT348 recorder boundary investigation, 2026-12-16

UT348-RECORDER-CONTRACT6924 investigates one prerequisite for the three open
Tier A regression, perf-suite and uopGate tasks. Guest memory observation
serves original-game Windows98 emulator compatibility and performance only.
Evidence belongs to `scratch/runs/ut348-recorder-contract-20261216T6924/`.
The strict initial pull selected `9db52ce2983a4aa0ccd0e61213e62508d8592a67`.

## Original observations retained

The immutable 6908 records remain authoritative for their original execution.
Both NULL600..1200 captures passed original FULL, source, counts, 601 ordered
marks and START, then failed strict raw MARK1200 memory. Neither capture is
a qualified perf-suite baseline. The later GHASH, native/replay FP digest,
raw END and grouped HOST/API/GPS/PNG/work comparisons were not reached.

| Route | 6908 SOFTWARE accepted-frame comparison | 6908 snapshots | 6908 NULL WARP |
| --- | --- | --- | --- |
| D3D | END1200 byte-identical; zero changed pixels | SOFTWARE580+620,600+600 and separate NULL600+600 A/C/R PASS | UNQUALIFIED; raw MARK1200 memory fails |
| GL | END1200 byte-identical; zero changed pixels | SOFTWARE580+620,600+600 and separate NULL600+600 A/C/R PASS | UNQUALIFIED; raw MARK1200 memory fails |

The software-visible and separately booted NULL routes keep their original
accepted pairing. No executor swap or META rewrite transfers evidence.
No PMU/gate/quiet box, performance number or policy adoption is earned.
All three parent TODO boxes and D3D texture all-six-route/partial-upload
requirements remain OPEN. The nine ROOT6892 recovery originals are retained.

## Bounded diagnosis and failed prerequisite

Both original weighted hash differences are 34,507,321. The original compiler
facts resolve that contribution to a change of one in the word at
`SERVICE_CLOCK + 16` (original allocated byte offset `0x41d1470`).
`createServiceClock.wrapInstance` wraps the recorder's exports in `test/run.js`:
it increments the active-instance count before entry and decrements it after
the recorder's export-return absorption. `host_get_ticks` consumes that count
when selecting the WAT service-clock path. Heavy recording omits scans around
the later light getters. The recorder drains before endpoint MARK only for
all/all, and drains again in `finish()` after MARK.

The new decode scope authenticated both original event chains through END.
For each route, MARK1200 precedes 112 light observer crossing events, followed
by exactly one MEM run: this byte becomes `00`, then FULL/GHASH/END follow.
These are actual decoded events, not a projected comparison or edited capture.

The separate D3D diagnostic passed unchanged FULL/source/counts and 601 marks.
Every raw original global of all four instances matched at the original
MARK1200. Comparing all 512 MiB immediately at that MARK found exactly one
different byte: replay `01`, retained native snapshot `00` at `0x41d1470`.
The original native `end.wasnap` target independently hashes to the original
native MARK1200 manifest before comparison. At original END the diagnostic
finds zero differing bytes. This explains the D3D endpoint-drain observation;
the native END snapshot comparison remains diagnostic, never an accepted
replacement for the original MARK assertion. The pre-MARK decoder also retains
the actual last clock-byte MEM writes and crossing order.

The required small actual-cause old-RED regression **failed its own prerequisite**.
The proposed unit-discovered test used the real clock facade, but saved replay
observations with `Buffer.from(words.buffer)`, which retains shared memory.
Subsequent replay and observer-only END writes changed those saved views.
Its actual RED reported offsets 128/201 at START and 201 at MARK1200, rather
than the clock byte at authored offset 80. FULL passed, but this was a
wrong-cause failure and does not prove a recorder repair. The initial
`old-red-observed.json` accepted only the assertion label; the stronger
`old-red-actual-cause-gate-negative.json` explicitly supersedes that inference.

No second fixture, retry or source candidate was attempted. The exact failed
test is retained as `failed-regression-own-new-file.patch` in the run and was
removed from the shared tree; it was never committed. The future sequencer was
stopped. D3D had already closed naturally; the queued GL diagnostic was withdrawn
before admission through its own supervisor, with intentional SIGTERM,
BOTH_EOF and no leaks recorded. GL has decoded late-byte evidence but **no new
complete-memory diagnostic result**. Both-route cause/fix proof is therefore
incomplete. Maintained recorder and replay sources are unchanged.

New decoding and read-only diagnostic replay scopes use finite independent
native supervision, ordinary ALL3 admission, 4,500 MiB available RAM and
2,100,000,000 free disk bytes at admission, with the existing 2,500 MiB runtime
RAM and 1.5 GiB disk floors. A peer's active scope is never interrupted.
The native snapshot must independently hash to the original native MARK memory
before it can identify differing bytes. Original checker failures remain failures;
END is diagnostic and never substituted for MARK.

Decode exited 0 in 1.53 seconds; the expected-label RED exited 1 in 0.49 seconds;
D3D diagnosis exited 0 in 38.54 seconds. Each ran under ordinary ALL3 with actual
close, BOTH_EOF and no leaks. The GL withdrawal is not a successful runtime.
No new compilation, fresh NULL boots, repaired snapshot verification, strict
FP/HOST/API/GPS/PNG/block/present qualification or corpus registration followed
the failed prerequisite. There is no code commit, so no Node24 full-build pass
is claimed for this task. The result is a concrete negative, not a tested fix
or earned perf-suite recipe. All three parent tasks remain OPEN.

Only the three dated UT348 progress paragraphs were updated in the shared
`TODOS.md`. Its foreign coordinator block remains untouched and unstaged;
the isolated final paragraph patch and preservation proof are retained in the
run, following the coordinator's explicit publication handoff.

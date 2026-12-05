# WARP sparse dirty-chunk discovery, 2026-12-05

Task T-797f7d86; evidence `scratch/runs/warp-recorder-scan-cost-fix-20261205T203707/`.
This is Windows 98 WebAssembly emulator compatibility/performance work. Ordinary
guest game controls do not capture real-user input. No workers or quiet boxes.

## Demonstrated work and exact contract

The caller is `record.js`'s `scan(true, coverage)` MEM discovery loop after dirty
64 KiB chunks have already been identified. It formerly visited equal bytes in
JavaScript until the next difference, even for a four-byte host update. The
import wrapper absorbs guest stores before invoking a writer, emits host memory
changes after it, and retains every ICALL/IRET. Export wrappers handle nested
entry/exit and traps separately. This change only finds the next unequal byte;
the 16-equal-byte run terminator, copies, MEM framing, coverage, allocator baseline
obligations, import policies, globals, instances, snapshots and END drain remain
the same.

A read-only audit of the actual retained AoE foreground-fix WARP accounts for
all 17,502 MEM runs / 795,038 bytes. After excluding whole-chunk MEMs that could
be allocator baselines, equal bytes outside its emitted runs prove at least
382,798,247 old outer-loop visits under `get_window_rect` and 381,194,613 under
`get_keyboard_state`. The bound subtracts 16 skipped equal bytes per run and is
conservative. These host functions write 16-byte RECTs and 256-byte keyboard
state respectively; their imports remain required. This assigns byte-walking
work, **not per-import time**. The retained report actually contains 75,000
diffs **and** 74,999 absorbs, with 384,434 ms aggregate diagnostic scan time.
Neither the MIDI import count nor these counts assign CPU cost.

`first-difference.js` checks short gaps directly, compares long equal spans in
native Buffer comparisons bounded to 4 KiB, and uses prefix-equality bisection
inside an unequal span. Comparison ordering/sign is never used. The result is
the exact first unequal byte or the end. Bounded comparisons avoid repeatedly
comparing the complete remaining chunk for separated writes. No guest imports
are omitted and no new trusted writer/pure/range assumptions are introduced.

## Finite fixture and tests

The authored actual-recorder fixture starts with 512 MiB shared memory and two
instances. It exercises sparse writes near both ends, aliases, overlapping
copies, restoration over guest writes, nested exports, reentrant imports, host
and Wasm traps, all mutable globals and an END-only host mutation. Its baseline
replaces only the new discovery call with the original byte loop in the same
recorder source. Baseline/candidate complete WARP bytes and all non-timing
statistics are identical: 3 imports, 14 exports, 7 MEM runs / 32 bytes. Strict
FULL V8 15.7.57 and SpiderMonkey C158 both pass for both variants, comparing all
512 MiB, all four mutable globals per instance and both original endpoints,
with no loose comparisons, settings, guest hash or flush. The measured counter
falls from 851,835 to 20 **outer-loop iterations**, not total byte reads or CPU.
`fixture-proof.json` retains exact commands, outputs and native cleanup receipts.

The helper also passes 4,000 deterministic first-difference cases and an actual
growing shared-memory/old-alias/new-alias check. A separate recorder fixture
grows 512 MiB by one page. Its baseline/candidate WARP bytes are identical, but
the original V8 replay fails its final FULL hash: replay-core retains the initial
typed-array view after growth. Endpoint checks using fresh views succeed before
that final hash. This pre-existing limitation is retained as a failure, not a
passing growth replay. Additional optional growth replays were not admitted
together in two slots; their owned waiters were closed before engines started.
No recorder/replayer growth repair is bundled into this scan-only change.

Focused absorb-copy (including exact shadows, allocator obligations and negative
controls), export-ranges, writers, segments, retained-input, progress and create
cleanup tests pass, as does the full locked `tools/build.sh`. The existing
unpublished recorder/scanner cleanup hunks remain uncommitted and preserved.
Only the discovery import/call hunks belong to this task. There is no Wasm code
variant or native-code performance claim; the fixture module is identical.

## Original AoE validation and remaining limit

The sole bounded original run reuses the existing 136 pins and exact normal
S6402 restore recipe. Its runtime supervisor has an independent 600-second
deadline, admission is bounded to 180 seconds and the controller to 780 seconds.
The original retained module is used, not the current build. Persistent nonce
requests carry at most five total steps per ACK, with balanced ordinary mouse
input. The quiet start checkpoint is aligned to WARP start S6402.

Final original-game observations and publication receipts are in `result.json`
and `RECOVERY.md`. The fixed-size causal fixture qualifies the scan change;
it does not establish a representative original-game CPU capsule. CPU remains
null without the requested complete 8–12 guest seconds, both endpoint globals,
closed END writer and strict FULL gameplay replay. Historical UNKNOWN signal
senders, excluded captures, rejected actions and original canonical recipes
are unchanged.

Published code: `111cf742cb770595f0d8d59438633217e9c2f488`, immediate strict
pull/push passed. The sole original run reached S6406 (four 50 ms batches),
selected Hunter 25/25 carrying four food, and received a balanced ordinary
right-click return order at the Town Center. No food delivery is proven.
It was deliberately signalled at its acknowledged parked boundary before the
600-second runtime deadline: native exit 0, both EOFs, END present, no quit
request sent. The outer execution scope separately returned 143, sender
UNKNOWN; that is not relabelled as a fully successful controller exit.

Offline comparison proves the quiet normal S6402 checkpoint and WARP SNAP
match all 512 MiB, both instances' 4,410 saved mutable globals and the extra
zero run-depth global (4,411 WARP globals), with 19 host parts. However, the
planned S6602 endpoint is absent. Strict FULL replays of the short complete
log both reach event 298441 after S6406, then fail the final memory hash:
replayed `e0d76a5c/e0e3169f`, recorded `5cedbd6c/a56cab8f`. This bounded-range
original capture remains excluded; no assertion assigns the mismatch to an
unmeasured host import or to this byte-equivalent discovery algorithm. The
new specific blocker entry records CPU null. No second game or quiet box ran.

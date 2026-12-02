# Dungeon Keeper objective live probes, 2026-12-02

One fresh original tutorial route **failed unchanged** `bottomOrange=262 >
3000`. At the final capture, GAME_TURN was **45**, the matching turn-40
condition had returned true, command 44/index 1 had dispatched, and the exact
original objective plus NUL occupied the objective, handoff and display
buffers. I personally inspected the capture: the bottom panel still has no
text. Its cause remains **UNKNOWN**, now localized beyond text reaching the
panel-facing buffer; final draw, font, clipping and visibility were not probed.
This is original guest compatibility investigation for the Windows 98
WebAssembly emulator, with no guest writes or forced calls.

Evidence: `scratch/runs/20261202-dungeon-keeper-objective-live-probes/`.
The [static evaluator note](dungeon-keeper-objective-evaluator-static-20261202.md)
defines the five slots and original guest addresses. The requested
`dungeon-keeper.md` does not exist; I read the maintained
[dungeon-keeper-demo.md](dungeon-keeper-demo.md). This supports Dashboard
`T-5289186c-5512-4022-ba58-e57ad13604a8`, without a new gameplay gate.

## Observed route and text

`controller.cjs` uses maintained `prepareOutput`/`runGameplay` and its injected
session interface. No tracked route/test/source/media/config/TODOS file changed.
The actual maintained ledger has 164 requests and 164 replies, 25 capture
records: menu 110, hover 136, mouse-down 136, mouse-up 139, dungeon/Right-down
280, tutorial/Right-up 288, release cleanup 290. Capture precedes Right release.
No waits, input variants or thresholds were changed. The original assertion
failed first; later changed-pixel/trap/exit assertions were not evaluated.
Final statistics: colors 192, nonBlack 237751, bright 808, red 26335,
orange 4009, bottomOrange 262.

Eight diagnostic evals add loaded-byte checks and the planned read-only
observations without advancing the guest. The CLI has finite bounds of 300
batches/180 seconds; each controller command has a preselected 60-second
deadline, native termination/cleanup deadlines are 205/210 seconds. No timeout,
unsupported-probe fallback, retry or second runtime occurred.

| Existing capture | Actual turn, dword `0x6dfb86` | Objective `0x524268` | Handoff `0x6e49dd` | Display `0x6e51dd` | Pending byte `0x50a920` |
| --- | ---: | --- | --- | --- | --- |
| 280 | 36 | exact original + NUL | empty, first byte NUL | empty, first byte NUL | 0 |
| 288 | 45 | exact original + NUL | exact original + NUL | exact original + NUL | 0 |

Each text read was exactly 512 bytes, turn four bytes and pending one byte.
The original MAP00001.TXT turn-40 `QUICK_OBJECTIVE(1,...)` text is 244 Latin-1
bytes, beginning “Money sits at the root of all Evil” and ending “in your
Dungeon.” `probe-plan.json` retains the exact parsed text; `observations.json`
retains the bounded hex reads. Each populated buffer matches **all** 244 bytes
and has NUL at offset 244, rather than merely having a nonzero first byte.
Pending zero alone does not establish its intervening lifecycle.

Existing `--trace-fs` observed `C:\LEVELS\map00001.txt` opened and read for
`0x274a`/10058 bytes at batch 246, guest tid 1. Correct objective-slot contents
and the matching live condition establish parser effects; no explicit parser
return/success code was observed. `selected-exact-log.txt` retains these lines.

## Five probes and coverage

Before route advancement, original PE base/load base both equaled `0x400000`;
16 loaded bytes at each probe matched the original executable. The same bytes
and bases matched again at both captures. `valueProbe.e === exports` was true:
this is the actual main instance, and its nonzero getter/comparator/dispatch
hits establish evaluator execution there. WASM counters matched captured hit
counts. All addresses below are original **guest VAs**, not WASM region bases.

| Slot/address | Hits at 280 / 288 | Relevant retained observation |
| --- | ---: | --- |
| 0 / `0x449cf0` | 684 / 855 | Player 0/type 5 getter, actual turn storage |
| 1 / `0x448e7a` | 540 / 675 | Record `0x6e3586`, player 0/type 5/RHS `0x28` (40); comparator 6 identified by original code location |
| 2 / `0x448e80` | 931 / 1165 | Same matching fields: false 35 at 280; false 39 and true 5 at 288 |
| 3 / `0x449230` | 22 / 25 | At 288, `4490db,2c,1,0` once: evaluator return address, command 44, objective index 1, location 0 |
| 4 / `0x4c2950` | 0 / 1 | At 288, `44a44f,524268,4d` once: expected caller, objective slot pointer, first byte ASCII M |

The condition was selected by player/type/RHS fields, not assumed record
index. Parent/flags/operator bytes were not separately read. The full probe
expressions are in `probe-plan.json`. Histograms retain at most 32 general and
32 matching examples per slot/capture. At 288 the getter/comparator matching
sets have 45 distinct keys; 13 are suppressed, including operands 32..44.
Thus the exact first-true operand/event is not retained. The matching
false/true result, action and text-call histograms are complete. Histograms
are unordered and their counts are not paired events. No absence inference
uses a zero count. Cooperative instances and real Workers are outside these
instance-bound probes; guest key consumption and camera movement remain unknown.

The final capture being too early for turn 40 cannot explain this empty
panel: turn 45, a true condition result, dispatch and correct display-buffer
text were actually observed. These observations do not identify a renderer
defect or justify a repair. Two generic ole32 warnings identify no causal
executed missing API; neither stream contains RuntimeError, unreachable or FATAL.

## Identity, closure and publication

One ordinary full `bash tools/build.sh` passed under `wine-build.lock`, held
through native closure and postflight using the documented full-lock fallback.
Strict provenance before launch/after closure verified all 152 compiler inputs
and the retained current module/facts pair; source inventory drift was zero.
Tested Git base: `5de81bf9b0dd08afb51303e5836c4ae7cc36205b`.
Module SHA-256: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts: `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
Git plus `source.diff.gz`/`new-source.patch.gz` recovers the shared tested WIP.
All 166 originals plus installer and browser manifest matched the existing
fixture receipt before/after; original executable and script hashes match the
static note. No media edits, copies, fetches or new upstream archive claim.

All 173 actual controller replies succeeded, including matching quit ACK
`dk-game-173`; stdin end was requested at batch 290. CLI PID 2657361 exited
and closed 0 with both EOFs and no cleanup error. Controller/native/slot/outer
statuses remain **1 for the original assertion**, not a passing gameplay result.
Native receipt has no termination, poll error or leaks. Six recorded PIDs and
all matching task processes were absent; board watcher was signalled and
joined. Slot 1 and full-build lock closed and subsequent nonblocking probes
both succeeded. Minimum sampled free disk was 8448307200 bytes (>6 GB);
retained evidence is below 60 MB. Four unique captures were personally viewed;
the other two named captures are verified exact aliases. Final capture SHA-256:
`281836a9b3d30a67434e202fac175969bf09dd68e27111cdc35e6e8b8258429c`.

Only this note is committed/published. Validation is `analyze.cjs` plus the
full build, strict provenance, identity and closure receipts. Artifact hashes,
containment/completeness checks and publication receipts precede `result.json`,
written last. No matching corpus candidate exists; do not attach this result
to an unrelated card. No browser, snapshots, WARP/replay, timings, benchmark,
workers, rejected-action retries, public promotion or deployment. No box was
created: box ID/state/expiry/create/delete times and stop receipt are all null.

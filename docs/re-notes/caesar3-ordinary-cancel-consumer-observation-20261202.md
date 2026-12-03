# Caesar III ordinary cancellation consumer observation, 2026-12-02

**Inconclusive: one original ordinary right-click reached both message bodies,
but the eight consumer samples did not observe held state or a release edge.
Cancellation and reset clearing are not established.** No second route or
gesture followed. The preceding step-720 ACK failure remains permanently closed;
its request and endpoint were never contacted.

This is solely Windows 98 emulator compatibility engineering. Original guest
instruction inspection and emulated mouse input determine what the emulator
must implement; they do not capture real-user input. Evidence is retained in
`scratch/runs/20261202-caesar3-ordinary-cancel-consumer-observation/`.

## Observed and UNKNOWN

The registered original title → Start New Game → default governor → assignment
→ city route used the [documented inputs](caesar3-sidebar-cancel-house-panel-20261202.md).
Long advances were divided **before launch** into units of at most 100 batches,
preserving their totals and the existing 40-batch balanced left-button slices.
I personally inspected both full 800×600 captures:

- `before-cancel.png`, batch **4550**: Dn **1980**, Pop **10**, **Feb 500 BC**;
  two tents and a red construction preview, no information panel.
- One `mousemove:780:550`, 40 batches, then the same documented ordinary
  **`rclick:780:550` at batch 4590**, followed by 100 batches. Then
  `mousemove:500:510`, 100 batches, and `after-cancel.png` at **4790**.
  The final frame shows Dn **1980**, Pop **10**, **Mar 500 BC**, two tents and
  a red outlined placement marker at the moved terrain cursor; no panel opened.

The existing single-address trace at original **`exe+0x4aada1`**, delayed until
4590 and limited to **8**, sampled batches
**4600, 4606, 4613, 4620, 4626, 4635, 4636, 4645**. Every sample had:

| Original field | Observed value |
|---|---:|
| Message-held `0x580a06:2`, previous sampled held `0x580a07:1` | all bytes 0 |
| Sampled right held `0x57eda1`, down edge `0x580b21`, release edge `0x57ebb0` | 0 |
| Left-priority `0x580e14`, `0x57eadc`, `0x57eae8` | 0 |
| Mode `0x580b7c` | 1 |
| Gate `0x5287d4` (DWORD) | 0 |
| Selected action `0x8689f8` (DWORD) | **10** |

Whole-route original body counters read **down `0x416519=1`, up
`0x416508=1`, reset `0x408230=0`**. Positive message-body counts establish
observed entry, not a sampled post-store held byte. Counter histograms are
unordered; they do not establish guest message/sampler ordering. Zero observer
readouts do not prove execution absence, including cooperative coverage gaps.
These are action-block entry samples, before that block executes.

Thus a nonzero message-held state, sampled release, reset invocation and reset
clearing were **not observed**. The mode/gate/action values above were observed.
The samples miss the needed transition, so the investigation stops inconclusive.
Down/up between sampler calls remains a static possibility, **not a live causal
finding**. No emulator defect or fix follows. House panel, positive occupants,
needs, water receipt and evolution remain **UNKNOWN**; no water comparison ran.

## Exact original, build and commands

Installed `test/binaries/candidates/caesar-3-demo/installed/c3.exe` is
**1,343,488 bytes**, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
Existing batch-1 `dump-mem` read actual loaded instructions at
`0x4aada1:154`, `0x416508:37`, `0x408230:131`: **all 322 bytes match the
original PE at the same VAs**, image base `0x400000`. The checker passed before
city navigation. `loaded-instructions.json` retains exact bytes and hashes.

One fresh ordinary `bash tools/build.sh` passed under `/tmp/wine-build.lock`.
The full-lock fallback held that lock through actual child closure, strict
postflight and watcher join. No read lease was assumed. Source HEAD was
`b64272fb0074c70febd7b65c2b244e115588b829`; relevant binary diff and untracked
source patches recover shared WIP without a source archive. Strict verification
passed before and after for **152 compiler inputs**, module
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`, facts
`2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
All **4,265 source/dependency pins** and **114 media hashes** matched postflight;
prebuild and route-interval drift were empty.

Outer launch: `node scratch/runs/20261202-caesar3-ordinary-cancel-consumer-observation/outer.cjs`,
which executed `flock -w 600 /tmp/wine-build.lock node …/locked.cjs`.
`command.json` retains the literal executable/argument vector:

```text
node test/run.js --app=caesar3_demo --screen=800x600 --batch-size=50000
 --control-stdin --frozen --max-seconds=360 --max-batches=5000
 --quiet-api --quiet-blocks --no-close --repaint-every=1000000 --no-build
 --wasm=scratch/runs/20261202-caesar3-ordinary-cancel-consumer-observation/current.wasm
 --trace-at=exe+0x4aada1 --trace-at-start-batch=4590 --trace-at-limit=8
 --trace-at-dump=0x580a06:2,0x580a07:1,0x57eda1:1,0x580b21:1,0x57ebb0:1,0x580e14:1,0x57eadc:1,0x57eae8:1,0x580b7c:1,0x5287d4:4,0x8689f8:4
 --count=exe+0x416519,exe+0x416508,exe+0x408230
 --input=1:dump-mem:0x4aada1:154,1:dump-mem:0x416508:37,1:dump-mem:0x408230:131
 --clock=batch --tick-ms-per-batch=200
```

Environment: Node **v20.20.2**, cooperative threads,
`WA_SKIP_EXE_COMPAT_PATCHES=1`. `plan.json`, `request-1.json`, `request-2.json`
and `commands.ndjson` retain the immutable bounds and exact ordinary route.
Predeclared limits were **180 commands**, **15 s total ACK allowance per
command**, controller work **330 s**, CLI **360 s/5000 batches**, native
work **380 s**, cleanup **390 s**. New non-quit commands require their full
15 s allowance to fit the controller budget, leaving native cleanup reserve.
There was no inherited longer outer runtime deadline and no timeout retry.

## Closure and retained limits

All **96 commands received 96 ACKs**, including actual quit; stdin `.end()`
was called on that acknowledged normal path (no separate finish-event probe).
Actual CLI PID **2704761** closed **0**, no signal, **both output EOFs**.
Controller, slot, native scope, locked wrapper and outer flock returned **0**.
Native custody reported **no leaks, no forced termination**. Seven recorded
route/wrapper/watcher PIDs were subsequently absent. The board watcher was
terminated and joined; the native disk monitor stopped with child closure.
Owned slot-1 and build flocks closed. Later nonblocking probes found both
occupied by subsequent work; this is not a claim that the global locks stayed
free. No closed scope was contacted again.

The control-session framing/lifecycle test passed. The native sampled free-disk
minimum was **8,222,162,944 bytes**, above 6 GB; new evidence remains below
**60 MB**. Both selected captures, unique tested module/facts, logs, commands,
recovery patches and lifecycle receipts are retained; `result.json` is sealed
last after publication and artifact checks. Only this note is committed.

No shared source/tests/TODOS/media/config edits, downloads, browser, snapshot,
WARP/replay/profile/performance run, box, worker, guest write, forced call,
hold/gesture variant, blind repeated click, focus/hittest/toolbar/input-filter/
clipboard work, rejected-action retry or deployment occurred. Box ID, state,
expiry, creation/deletion times and stop receipt are all **null**.

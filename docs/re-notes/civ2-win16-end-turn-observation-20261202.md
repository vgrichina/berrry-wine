# Original Civ II Win16: Enter reaches DispatchMessage; command callback unobserved

**One ordinary Enter reached the guest's Win16 message API, but the mapped
command callback and Return handler had no entry samples. Turn advancement
remains UNKNOWN.** Washington accepted Barracks production selection. After
exiting the city and sending one balanced Enter, the final map remained
4000 B.C., 50 gold, with “End of Turn (Press ENTER)”. The before/after map
PNGs are byte-identical. No completed production or turn is established.

Evidence: `scratch/runs/20261202-civ2-win16-end-turn-observation/`.
Guest input and read-only original-binary inspection serve Windows emulator
compatibility only. This is one fresh registered original route, with no
input variant, repeated Enter, forced call, guest memory write, snapshot,
WARP, browser, download, box, worker, deployment or shared implementation edit.
The earlier route's closed endpoints were never contacted.

## Observer contract and address identity

The existing main CLI value-probe hook reaches the count-slot loop before
Win16 thunk service. Its debug guards disable transfer chaining and the uop
tier. `observer-contract.cjs` passes six source-contract checks; these alone
are not runtime qualification. In this actual route, at batch399,
`is_win16()==1` and `is_code16()==1`. A probe armed at the observed current
EIP `0x5112b5` produced **6,667 hits** while advancing the existing startup
step from399 to400. The ordinary EIP logger also emitted that entry. Both
were then disarmed. No guest instruction was called or changed to create
this positive control.

`--trace-win16` emitted the maintained task segment table before tracing was
disabled at batch0. The resulting addresses, independently read through
`win16_seg_base`, are specific to this run:

| Original task segment | Loaded base | Limit |
| --- | --- | --- |
| 11 | `0x1a0000` | `0x2c34` |
| 33 | `0x300000` | `0x4cb6` |
| 78 | `0x5d0000` | `0x95f0` |
| 92 | `0x6b0000` | `0x0006` |
| 95 | `0x6e0000` | `0x0096` |

Original segment numbers were not used as selectors. Seven bounded loaded
instruction spans, totaling40 bytes, matched the original executable exactly
at batch700 and again immediately before Enter: `11:17ef`, `11:1802`,
`11:1ab2`, `11:144f`, `11:1468`, `11:147a`, and `33:3efe`.
`original-byte-checks.json`, `reply-4.json` and `reply-16.json` retain the file
positions, original bytes, loaded bases and actual bytes. This includes the
callback prologue, both gate comparisons, Return comparison, bit test,
release store and wait-loop comparison from static note `c20e7bd9c`.

## Observed Enter boundary

At2280, the sampled focus was host HWND `0x1000b`. Its maintained
`wnd_get_proc_export` lookup returned packed far procedure `0x020770a4`:
observed selector `0x0207`, offset `0x70a4`, resolved linear `0x4f70a4`.
The loader's segment64 base is `0x4f0000`. This is a sampled table lookup,
not an execution record of that procedure. The maintained DispatchMessage
source resolves the MSG's HWND through that same procedure table; selected
source excerpts are retained. Procedure entry/return itself was not traced.

The ordinary action was keydown13 at2280, then ten batches, keyup13 at2290,
then ten batches and80 additional batches. Each ten-batch interval was split
1+9 solely to bound Win16 API logging and take a read. No character parameter
was added. `--trace-win16` was enabled only for2280→2281 and2290→2291;
the callback probes and ordered EIP range remained armed throughout2280→2380.

| Observation | Actual evidence |
| --- | --- |
| Host dequeue58 at2280 | `WM_KEYDOWN`, wParam13, lParam`0x001c0001`, focus/route HWND`0x1000b`. |
| Guest Win16 USER.113 and USER.114 | MSG HWND`0x011f`, `WM_KEYDOWN`, wParam13, lParam`0x001c0001`. |
| Host dequeue59 at2290 | `WM_KEYUP`, wParam13, lParam`0xc01c0001`, same focus/route HWND. |
| Guest Win16 USER.113 and USER.114 | MSG HWND`0x011f`, `WM_KEYUP`, wParam13, lParam`0xc01c0001`. |
| Original callback `11:17ef` and callable handler `11:143e` | Zero main-instance entry-probe hits during2280→2380; callback argument unavailable. |
| Ordered EIP logger over loaded `11:143e–1ae7` | No matching entry lines during the observation window. |

`message-excerpts.json` identifies the original stdout line numbers.
Guest TranslateMessage/DispatchMessage entry is stronger evidence than a
control ACK or host dequeue. It still does not establish a completed wndproc
or a call to the original command callback. There is no WM_CHAR record in
the two traced batches; API tracing did not cover the intervening98 batches.
Matching MSG tuples are not immutable enqueue-to-dispatch correlation IDs.

Six bytes of gate/state data were read at each parked boundary:

| Original location (loaded address) | 2280 | 2281 | 2290 | 2291 | 2380 |
| --- | ---: | ---: | ---: | ---: | ---: |
| word `95:0074` (`0x6e0074`) | 0 | 0 | 0 | 0 | 0 |
| word `92:0004` (`0x6b0004`) | 0 | 0 | 0 | 0 | 0 |
| byte `78:8b6c` (`0x5d8b6c`) | 1 | 1 | 1 | 1 | 1 |
| byte `78:90dc` (`0x5d90dc`) | 1 | 1 | 1 | 1 | 1 |

Thus neither sampled word gate was closed, the prompt bit was set, and the
release byte was unchanged at all five reads. No actual callback argument,
taken gate branch or release store was observed. Reads do not exclude a
transient write between boundaries. The twelve value-probe slots are
histograms, not ordered traces. In particular, zero hits at interior offsets
do not establish that the corresponding instruction was skipped; the observer
reports block entries. The supported callable-entry observations are limited
to the main instance and this finite window, not all possible execution modes.

The remaining ambiguity is between delivered ordinary key messages and the
original byte-command callback/binding. These observations do not identify
an emulator defect, name the gates semantically, or justify another input.
The final reviewed image supplies no year/resource consequence. Barracks
selection remains verified; shield accumulation and completion are unknown.

## Current build, route and closure

Tested HEAD `af2703a96e2add5da9774583b4eaa39604e9320e`.
One full ordinary `bash tools/build.sh` passed under the full-build-lock
fallback, held through route/child closure, postflight and watcher join.
The preceding runner and bench source owners' releases were observed.
Strict provenance passed before/after with152 inputs and build fingerprint
`12c56c26fba47f674019cdcaa000290b9fee54347062b9b4156aa34b3f30c8d8`.
Retained module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256 is
`2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
All350 original-media files matched the retained fixture inventory before
and after. CIV2.EXE SHA-256 is
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
Local identity does not establish external authenticity. Relevant binary
diffs and new-file patches retain recovery from Git without source archives.
Postflight reports zero source/media drift. No timing/performance claim.

Exact launch from the repository:

```sh
flock -w 2400 /tmp/wine-build.lock node scratch/runs/20261202-civ2-win16-end-turn-observation/locked.cjs
```

`command.json` retains the exact CLI vector: registered `--app=civ2_win16`,
`--batch-size=100000 --control-stdin --frozen --max-seconds=350
--max-batches=10000 --quiet-api --quiet-blocks --no-close
--repaint-every=1000000 --no-build`, task-owned `--wasm`,
`--clock=batch --tick-ms-per-batch=20`, original compatibility patches
disabled, and the existing observer flags. Native deadline380 seconds;
each controller command deadline60 seconds was selected before launch.
Weighted slot1 was acquired. No bigMemory flag applies.

The documented route was reproduced at the same batches: language400,
heralds700, Escape950, main menu1130, picker1270, TUTORIAL confirmation1480,
tutorial1610, Orders1710, Washington naming1780, founded1890, first-city
advice2000, city2090, choices2140, Barracks2170, accepted city2220,
map2280, final2380. Named captures were personally viewed at full640×480.
`request-*.json`, `reply-*.json` and `commands.ndjson` preserve exact clicks,
steps, observer commands, batches and replies. Each click remained move/10,
down/10, up/10; the sole other key was the documented balanced Escape.

All162 commands received162 replies; no held keys/buttons. Explicit quit ACK
at23:39:53.576Z, then stdin END. Actual CLI PID2662193 exited0, no signal,
both stdout/stderr EOF. Slot controller, maintained native game/queue scopes
and route wrapper exited0 with noLeaks. All seven recorded descendant/watcher
PIDs were absent. The watcher was terminated and joined with SIGTERM.

**Closure discrepancy retained:** the outer exec session81030 reported143,
although `locked-close.json` declares0 and both native scopes report0.
The cause is unknown; full outer success is not claimed. Slot1's postflight
flock probe passed. The own outer flock closed; the later build-lock probe
returned1 because a subsequent owner held/queued that lock. This was not a
successful free-build-lock probe. No stale endpoint contact or retry followed.

Native disk guards sampled a minimum8,124,932,096 free bytes, above6GB.
Evidence remains below60MB. Static contract checks and artifact hash/schema
checks are retained. The global evidence checker reports97 foreign
containment errors,62 missing references and283 invalid records before this
result publication; those are not silently treated as a global pass.
Only this note is committed/published with an explicit path and strict
pull/push. `result.json` is written last. No automatic-review rejection.
Box ID/state/expiry/create/delete/stop receipt are all null.

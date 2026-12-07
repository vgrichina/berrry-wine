# Civilization II MGE: usable Rome map checkpoint saved; inspection error closes scope

Run `civilization2-rome-map-earned-save-and-order-20261207T1608`,
2026-12-07 UTC. Ordinary guest inspection and input here are Windows 98
emulator compatibility engineering.

The usable Rome map is now preserved in a new checkpoint. The original
saves at **3557** and advances exactly **40** to **3597**. A later
read-only diagnostic mistakenly uses `require` in the control evaluator,
where it is unavailable. That error closes the one game scope before the
map-focus/order attempt or normal QUIT. **No new production order, unit
movement or later year is established.** No generic emulator defect or
production change is claimed.

The prerequisites are [1388](civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388.md),
[1456](civilization2-tutorial-modal-render-and-dismiss-cause-20261207T1456.md),
[1500](civilization2-native-modal-callback-producer-cause-20261207T1500.md)
and [1572](civilization2-nested-city-tutorial-ordinary-close-20261207T1572.md).
1572's Escape/OK ordering works again; its prior endpoints are never used.

## Ordinary route and earned map

At **3391**, live window inspection identifies Your First City **65686**,
its focused custom OK **65687**, main owner **65542**, and older tutorial
**65676**. These IDs are observations from this restore. The first balanced
click at **(320,163)**, down3391/up3411, destroys First City by **3451**.
Focus and foreground are now main65542; nested city65655 is visible and the
older tutorial remains enabled above main.

Balanced **Escape**, down3451/up3456, reaches main. At **3496**, the city is
hidden: its observed style changes from **1447034880** to **1178599424**.
Only then does a balanced click target the live older tutorial OK at
**(320,119)**, down3496/up3516. By **3556**, both tutorials are absent and
the main window's disabled bit is cleared. Reviewed PNG01 shows Rome,
population1, **4000 B.C.**, 50 gold, Viewing Pieces and the
**End of Turn (Press ENTER)** prompt. The prompt does not prove a year change.

One save is requested at **3556**, after the 35 MB reserve check above the
1.5 GB floor. Status after one batch reports actual save **3557**. The next
advancement is exactly **40**, ending at **3597**, without further input.
The save is:

`scratch/runs/civilization2-rome-map-earned-save-and-order-20261207T1608/original/rome-map-earned.wasnap`

It is **5,893,365 bytes**, SHA-256
`86f14673b4adaacf72620d98b60cd79606b93190652af6d55f4b4dc43cfbaeab`.
Offline decoding verifies container checksums, batch3557, both instance
identities, all19 host containers and the original fingerprint. Saved
renderer state has empty queue, mouse mask0, all physical/asynchronous
key-map values false, hidden city and no tutorial. Historical
`_asyncPressedKeys` poll latches are not physical held-key state.
**This is an original save+40 result, not a fresh restore of the new save.**

## Exact initial restore and native prerequisites

The initial restore uses unchanged **1388 BEST3351**, **5,729,230 bytes**,
SHA-256 `cf86d25627a2da25a141f2ffba1adc2d8280da1c81f387407304bd2f7ee4e863`.
Canonical module is `54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`;
actual compiled snapshot twin is
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
Node is **24.22.1**. No module, original snapshot or media is reminted,
copied or fetched.

Published runtime source pin is **00b82c647a519c22c792b244cfe2990363a03792**,
through the authenticated scoped Git loader and descriptor/Worker boundary.
All **155 earning compiler inputs** match, as do all163 unique reads in
the retained broader compiler scope. Full6165-blob audit and actual source
read audit pass. All160 media pins and the production mixed-mode adapter
pass before and after the game. Execution fingerprint remains
`--app=civ2_mge --batch-size=100000 --clock=batch --screen=640x480 --tick-ms-per-batch=20`.

After **all host serializers**, before STEP, the initial live comparison
passes every **536,870,912 memory byte**, including **120,154 zero pages**,
both instances' **4,415 globals**, and all **19 complete canonical JSON/blob
host parts**. The first advancement is exactly40, to3391. Native checks
before the game pass initialized512MiB/2x4415/all19 observer idempotence,
equal-digest/altered-canonical-JSON rejection, loader regression,
descriptor and empty-environment/empty-execArgv Worker, control fake-clock,
source and media checks.

The scratch controller now separates a **70,000 ms per-request timeout**
from a fixed initialized **1,200,000 ms whole-game deadline**. Its native
fake-clock fixture proves independent request deadlines, survival of idle
review beyond70seconds, rejection of invalid starts and fixed game expiry.
This corrects the inherited idle-timeout problem; it does not prevent the
later erroneous inspection query.

## Failure, custody and remaining gates

At **3597**, an attempted read-only menu/focus inspection also tries
`require("fs").statfsSync("/home")`. The control evaluator replies
**`require is not defined`**. The controller treats this as a failed scope
and signals the native supervisor. The guest receipt is exit0/null signal,
**supervisor SIGTERM**; original/outer receipts preserve the controller
failure and **normalQuit:false**. No retry or stale-endpoint contact follows.
The saved map and its completed+40 precede this error and remain intact.

The one original advances **246/700** batches, uses **3/8** choices and
**1/4** personally reviewed PNGs. Two mouse pairs and one key pair are
balanced; no input follows the save. Saved input maps/queue are qualified
at3557; no direct final live physical/asynchronous-map sample is claimed.
Root, keeper, independent finite watchdog and board watcher join. Logs reach
EOF, gzip CRC and fsync; known-PID checks cover preparation failures too.
Finite900-second latest-Heroes-priority admission uses weighted slot1,
released by the finally block. Native disk guards do not trigger, and
sampled free home space remains above1.5GB.

Preparation errors are retained separately: an offline compiler-read count
expectation, a premature local prerequisite check, helper-scope dependency,
premature empty log directory and inherited-loader configuration in the
loader's independent temporary fixture. Each precedes the sole game;
failed infrastructure scopes are closed and their receipts retained.

The new map checkpoint is useful progress, while normal QUIT, a fresh
restore proof for that checkpoint, subsequent city/order/turn consequence,
city-detail rendering and later year remain open. No production or tracked
test changes were made, so no new locked full-build result is claimed.
CPU/FPS are **null**. No heavy capture, WARP, timed benchmark, worker spawn,
foreign cleanup, public deployment or temporary box occurred. Box ID,
state, expiry, creation/deletion time and stop receipt are all **null**.
Foreign WIP and automatic-review rejected actions **and parts** are preserved.

Evidence, recovery inputs, exact Git/diff, failure receipts and publication
records are in the named run. Git remains the source archive. The per-app
entry is `scratch/perf-suite/civ2_mge/rome-map-earned-save-and-order-20261207T1608.json`.
`result.json` is written last. No further emulator admission is authorized
within this task.

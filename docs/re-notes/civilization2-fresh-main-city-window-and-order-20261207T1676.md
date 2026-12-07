# CivII: published-source preflight blocks the fresh original

Run `scratch/runs/civilization2-fresh-main-city-window-and-order-20261207T1676/`,
2026-12-07 UTC. Ordinary guest inspection and input would be Windows 98 emulator
compatibility engineering. **No original game was launched.** The required
native regression fails under the authenticated publication, and the specified
1652 build does not correspond to that publication. City rendering, an ordinary
city/unit order, and a new checkpoint remain untested.

The requested source is published
`430b949ae37931ea8b5dcd15c5d262cced46cb8e`, authenticated as an ancestor of
`origin/main`. Node is explicitly `/opt/actions-runner/externals/node24/bin/node`,
v24.22.1. The scoped Git loader, protected descriptor boundary and empty-environment,
empty-execArgv Worker checks pass. The complete source inventory and actual
protected reads are checked; there is no mutable fallback or copied source tree.

Compiling that publication produces **2,706,858 bytes**, SHA-256
`1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1`.
Its snapshot twin is **2,763,754 bytes**, SHA-256
`eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250`.
All 155 compiler inputs match the original 1388 inputs except
`09a-handlers1-user.wat`, containing the published repair.

In contrast, 1652's `recovery.json` and `original-gate.json` identify
`tested-build.wasm`: **2,714,487 bytes**, SHA-256
`a83f9eaf4252d9f14a72a7d471451bee32221ba103c0affa8d49ac1152a45180`.
Its derived twin is **2,771,409 bytes**, SHA-256
`1c0d4936420dd46b1f621771eb4816f17b023100c9b941588573276191b45fb8`.
The retained 1652 native build patch contains numerous additional source changes.
These are different source/module pairs. The retained build's successful working
tree checks cannot qualify the isolated published source.

The required `test/test-bring-window-to-top.js` was therefore executed through
the pinned publication loader before any game. Its authored original fixture
really runs custom `WM_PAINT`, `BeginPaint`, `BitBlt`, and `EndPaint`. After the
raise it observes a **green pixel**, two paints, and `nativeAbove=1`, but
`GetTopWindow(main)` returns **65538**, the former upper child, instead of
**65539**. `GetWindow(later, GW_HWNDNEXT)` returns zero instead of the former
upper child. The independent `SetWindowPos(TOP)` green-pixel control passes
before the traversal assertion fails. Fixture cleanup completes.

The published `GetTopWindow` still calls `wnd_find_first_child`, whereas the
foreign working tree has an uncommitted `find_window_z_first` repair in
`src/09a5b-handlers-window-late.wat`. This explains why a successful working-tree
regression is not evidence that the authenticated publication passes. That
foreign hunk, its neighboring changes, and all other protected WIP remain
untouched. No further generic change is authored or published here.

Before that regression, native checks pass initialized 512 MiB / two instances /
4,415 globals / all 19 host parts observer idempotence; the altered-complete-JSON
negative control despite equal digests; initialized whole-game and per-request
timers; and all planned queries against the exact pinned evaluator without
`require`, `Buffer`, or `global`. Those are native prerequisites, **not an actual
snapshot restore**. No old snapshot is opened, loaded, translated, or reminted;
no fingerprint is weakened. No new save, actual-save+40, strict fresh restore,
PNG, city-window observation or gameplay consequence is claimed. Media checking
is retained separately; the original mixed-mode media is never copied or changed.

Two host-only preparation mistakes are retained: receipt metadata spread replaced
an absolute module path with its relative filename, closing that check before any
game; an offline source-order assertion used the wrong host import spelling.
Separate host checks correct these mistakes without reopening an endpoint. The
published native regression failure remains unmodified and is not retried.

Finite weighted-slot admission honors the latest Heroes priority, uses a
900-second queue and releases its locks in `finally`. Native supervision and
joined gzip/CRC/fsync log custody are retained. The final custody receipt records
known processes, released slots and home free space above the 1.5 GB floor.
There is no guest input to release, guest queue to sample, or normal QUIT to claim.
No heavy capture, local WARP, timed benchmark, worker spawn, foreign cleanup,
public deployment or temporary box occurs. CPU/FPS and box ID/state/expiry/
creation/deletion/stop receipt are all null. Automatic-review rejected actions
and parts are preserved.

Only this note is committed, with immediate strict-SSH pull/push. Exact Git,
relevant foreign binary diff, owned new-file recovery patches, source/module
identities and native failure receipts are retained in the run; `result.json`
is written last. Per-app entry:
`scratch/perf-suite/civ2_mge/fresh-main-city-window-and-order-20261207T1676.json`.
No further emulator admission; release ownership and stop.

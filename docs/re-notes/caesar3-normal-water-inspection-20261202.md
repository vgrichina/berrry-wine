# Caesar III Normal water inspection, 2026-12-02

**Normal was explicitly selected, but neither building right-click opened an
information panel. Well operation, housing water receipt, needs and evolution
remain unknown.** No emulator defect or speculative repair is established.

Task T-c2 used ordinary guest Windows 98 controls inside Wine Assembly to
investigate game compatibility, not real user input capture. Evidence is in
`scratch/runs/20261202-caesar3-normal-water-inspection/`.

The preceding `caesar3-normal-housing-service` and
`caesar3-water-coverage-route` notes were read. Both retained prior PNGs were
personally inspected: the valid green Well preview and the treasury/menu/city
contact sheet. Their purchase and visible Normal menu row did not establish
service. The installed demo readme identifies ordinary building right-click
panels as the source for operating information and housing evolution needs.

## Fresh original result

There was exactly one fresh original boot, with the installed demo and default
**The new governor**, `WA_SKIP_EXE_COMPAT_PATCHES=1`, no guest state edits,
snapshots or WARP. The existing title/assignment route placed two houses and
selected Well. The personally inspected batch4490 preview at(360,475) was
green and showed a structure, permitting one purchase at that location.

One clear-terrain right-click at(520,500) preceded opening Overlays. The
current menu visibly offered **Normal** above Water at batch5010. A balanced
left click selected its visible Normal row at(506,83). The menu closed and
the following full city frame showed ordinary terrain, the built Well and
inhabited tents. Water was not selected in this run.

The single Well right-click at(360,475), captured at batch5410, opened no
information modal. A red ground footprint remained beneath the Well area.
The single nearby-house right-click at(400,480), captured at batch5590,
also opened no information modal and left a red marker near the housing.
Both full frames were personally inspected and show **Dn1975, Pop14,
March500BC**. The unchanged sampled population is not evidence of failed
service or a housing-evolution defect.

Construction cancellation is **uncertain in this fresh run**: disappearance
of the earlier green preview did not establish cancellation when later red
ground markers remained. No second ambiguous right-click on either building,
alternative input route, guest-memory edit or emulator patch was attempted.
There was no readable service/needs text to justify waiting for evolution,
so the run quit. Neither purchase nor ordinary/overlay color is treated as
proof of operation.

Right-button gestures used the maintained CLI controls: mousemove,40 batches,
`di-mousedown:2`,40 batches, `di-mouseup:2`,100 batches. These are balanced
ordinary guest mouse-button controls, not raw messages. All113 requests have
exact successful IDs/replies and balanced button edges, including exactly
three right-click gestures: clear terrain, Well, house. These host ACKs prove
accepted commands, not that the game consumed a right-click as intended.

Three small selected PNGs were personally viewed: the visible Normal row,
the Well-area result and the housing-area result. The latter two replace
personally viewed full temporary frames with lossless crops. Crop rectangles,
decoded-pixel checks and the removed preview identity are recorded. There is
no retained frame series, media copy or capture bundle.

## Build, lifecycle and preservation

One admission under the stable build lock measured1,578,721,280 bytes free
against1,506,728,576 required: actual floor1,500,000,000, measured workspace
6,528,576 and retained-evidence reserve200,000. Workspace includes one
temporary800×600 RGBA PNG bound and1MB slack. Current maintained provenance
allowed excluding redundant unchanged module replacements. No artificial
1.6GB READY dependency was imposed.

The full build passed under the held `wine-build.lock`, followed by maintained
provenance verification for152 compiler inputs. The tested module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The exact Git identity, relevant binary working diff and untracked runtime
source patch are retained; Git is the source archive. No module or compiler
facts were copied. The build lock remained held through gameplay.

The any-free-slot launcher took slot1, appropriate for this non-bigMemory app.
`tools/native-supervise.cjs` bounded the original scope to240 seconds with
an actual1,500,000,000-byte disk guard sampled every100ms. The game scope
closed0 in112.675 seconds, `leaked:false`, with no disk trigger; its sampled
minimum was1,575,399,424 bytes. Sampled minima do not prove space between
samples. Explicit controller quit was acknowledged, stdin ended, and the CLI
closed0 with stdout EOF, stderr EOF and child close. All recorded native
build/game PIDs and the outer flock PID were absent; the locks were released.

The outer waiting exec separately returned143, sender unknown, despite saved
buildExit0/gameExit0 and complete native receipts. This ancillary limitation
is retained separately from the clean original-game lifecycle. The board
watcher was stopped and verified absent. No closed endpoint was contacted.

Post-run source-only right-button parser/held-mask checks and control-session
framing/exit tests passed without another game run. Exact ACK, lifecycle,
module,114 original-media size/hash/stat and existing genuine performance
recipe plus six referenced-artifact preservation checks passed. The global
evidence checker reports97 foreign containment errors and61 foreign missing
references; this run is checked separately for schema, containment and hashes.

Only this note is committed and immediately published by strict pull/push.
Evidence stays ignored, within200KB, with `result.json` written last. There
was no performance measurement, download, Wine reference run, browser,
worker, automatic-review rejection, Boat box or public deployment. Box
ID/state/expiry/create/delete/stop receipt are all null. Ownership is released
and this single-task worker stops with water service **unknown**.

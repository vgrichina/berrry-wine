# Sid Meier's Alpha Centauri (demo)

Firaxis / EA, 1999. 100-turn single-player demo. Registered as
`alpha_centauri_demo`. The retail ISO (v1 + v4 patch, BYO-media route) is a
separate investigation: [alpha-centauri.md](alpha-centauri.md).

## Fixture

- Source: `test/binaries/win98-games-a-d/Alpha Centauri demo-SW/smacdemo.exe`,
  a WinZip self-extractor holding an InstallShield 5 Disk1 (16-bit NE
  `SETUP.EXE`, `data1.cab`, ...) **and** a ready-to-run `programs\` directory
  (`terran.exe`, `sound.dll`, art, fonts; 513 files, 32 MB). Only `programs\`
  is kept: `unzip -q smacdemo.exe` then move `programs/` under the demo
  folder, and `node tools/gen-win98-games-a-d-manifests.js`.
- `terran.exe` imports only system DLLs (DDRAW, DSOUND, DPLAYX, MSVFW32,
  WINMM, comdlg32...); `sound.dll` is LoadLibrary'd from the game directory.

## Route (CLI, 2026-10-06, no emulator change needed)

Run with `--screen=1024x768`: the shell dialogs are laid out for a large
desktop, and at the default 640x480 the welcome box is cut off at the bottom.

1. Welcome ("Sid Meier's Alpha Centauri DEMO version") -> OK (345,550).
2. Main menu -> QUICK START (835,362).
3. "PLANETFALL!" (a random faction; this run Deirdre's Gaians) -> OK
   (706,738).
4. "Enter a name for your first base" -> OK (510,344); the colony pod founds
   Gaia's Landing; tutorial prompt -> Close (362,735).
5. Numpad 6 (VK 0x66) moves the active Scout Patrol one square east; the map
   reveals and the supply-pod hint appears.

Evidence: `scratch/runs/20261006-smac-demo-move`. The run burns ~2M API
calls per 10 s in its message loop (PeekMessage); pass `--quiet-api`.

## Ordinary base production completion (2026-12-01)

One fresh registered `alpha_centauri_demo` native run completed a Scout Patrol
through ordinary base production. Evidence:
`scratch/runs/20261201-smac-base-production/` (`REPORT.md`, `result.json`,
`gameplay-findings.json`, `capture-review.json`, `request-audit.json`,
`closure.json`). All 27 full 1024×768 captures were personally inspected;
13 selected named screenshots remain.

Welcome → Quick Start selected Deirdre's Gaians → Planetfall → accept
Gaia's Landing → close the founding tutorial. Startup needs time to finish:
the first click at the historical Welcome coordinate occurred on the Firaxis
logo and did not prove dismissal. The actual Welcome and labeled menu were
inspected later, before their controls were used. Intermediate menu labels
and dialogs appeared after bounded advancement; their transition captures
are not failures or accepted checkpoints.

The initial MY 2101 map has one Independent Scout Patrol. Clicking the base
name at (530,333) opens Base Control; close its separate tutorial at
(477,735). Initial production is Formers, four turns, with two surplus
minerals and no Forces Supported unit icon (`16-base-tutorial-closed.png`).
Change (190,724) offers Scout Patrol **0 turns**, Colony Pod 8 turns,
Formers 4 turns, Stockpile Energy, and The Weather Paradigm 85 turns
(`17-offered-production.png`). Select Scout Patrol (242,110), then OK
(560,515). The current-production panel shows **SCOUT PATROL / TURNS: 0**;
the separate eight queue slots remain empty (`19-scout-production-set.png`).
No numeric mineral cost was visible; no purchase, Hurry or cost inference is
claimed. Selecting the offered production is not itself completion.

Base OK (650,524) → Turn Complete (895,584) → select “Yes, end the turn”
(415,373) → OK (510,402). This is one ordinary End Turn, confirming the
unmoved-unit prompt. MY 2102 visibly reports **“Gaia's Landing builds Scout
Patrol.”** and shows two scout entries where there was one
(`24-first-production-result.png`). Reopening the base shows two scout
entries and one newly occupied Forces Supported scout icon; the initial
panel had none (`25-completed-unit-base-consequence.png`). The next Scout
Patrol now reads four turns. These unit/roster consequences establish
completion independently of resource totals and the production selection.

The base-opening click had an independently executed finite UP. The pointer
was then withdrawn to (2,2), followed by 32 batches: batch 4960 shows both
scouts and the supported scout. After another 512 batches in sixteen
separately acknowledged requests, batch 5472 retains both scout entries and
the supported scout (`26-input-withdrawn.png`,
`27-completion-persistence.png`). Final physical button mask 0, keys false;
scheduled, pending and renderer queues empty. No post-completion movement,
combat, second completed unit or later turn is claimed. No hurry exploit,
cheat, seeded save, guest/resource write, forced state or clock manipulation.

All 512 registered manifest references, EXE and manifest were preflighted:
514 physical files existed, declared sizes matched, EXE 2,768,896 bytes and
manifest 53,551 bytes. No install/extract/acquisition/download/media copy or
missing-path hunt. Same absolute Node
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, v24.18.1, SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
throughout preparation, fixtures and original; path/version mismatch refused
before spawn. Final saved caller reads extensionless ready with
`JSON.parse(readFileSync)`. Before original, exact final caller/driver/shared
startup exercised production parser/evaluator, real `renderer.canvas`, PNG
encoder, all intended diagnostics and each missing-export negative; malformed
ready caused delegated cleanup with EOF and absence. A real >60-second reply
passed within one matching immutable 75-second expiry. Harmless-zero,
fault-after-first-spawn, slow-timeout and parent-stall fixtures were actually
awaited. Reused helper/receipt identities are recorded; adapted paths were
tested anew. Fixture and pristine live namespaces were disjoint.

Shared gesture expansion and actual ordered wire commands matched in the
validator, saved caller and driver. Startup aggregate 32; every request at
most 32 batches **including independent UP16**; 32+32=64 refused before
publication. Eight atomic publications, duplicate claim/reply negatives,
stale-46 and reordered-command negatives passed. Live: 197 claims, 196
replies plus quit, 17 independent UP releases, maximum aggregate 32 and
matching immutable 75-second envelopes. Fixture key/right/drag releases
survived deliberately stalled parents; this is host proof, not guest
DirectInput dequeue measurement. No live caller inlining or helper edits.

ONLY accepted `scratch/runs/20261130-directdraw-caps-output/baseline.wasm`,
SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`, ran with `--no-build`. Current source
**diverges**. Frozen rejected GetCaps WIP was not fixed, built, tested,
executed, committed or continued, and the current module was not used.
6107 input pins, 514 media pins and 86 observed pinned CommonJS module loads
matched postflight without drift. Recovery uses recorded Git plus relevant
binary diffs and owned-helper patches, existing media hashes and the
preserved accepted module; no source snapshots or media/module copies.

One `tools/native-supervise.cjs` scope, immutable 20 minutes including
closure; actual scope 402,165 ms. Fixed 512 MiB, 100000-block batches,
16 ms per batch, repaint every batch, DirectDraw present floor 160 ms,
short disk TMP `/tmp/smacprod-29634`, disk guard and no RAM admission gate.
Absolute identities and cleanup handlers were recorded/installed before
spawns. Clean saved-caller quit: runtime 0 with both EOF, release 0,
driver/supervisor 0, watcher 0 and actual outer tool session 71330 wait 0.
Supervisor `leaked:false`; all six original PIDs and all 70 collected
runtime/fixture/caller PIDs absent; TMP removed. No failure/UNKNOWN restart,
adoption, deadline extension or stale endpoint contact. No workers, Python,
Wine, SHM, boxes or deployment; box ID/state/expiry/stop receipt are
null/NOT_CREATED/null/null. This is completion/persistence evidence, not an
FPS or browser/audio claim.

## Open

Audio, FPS, the browser route.

## 2026-12-05 original map / Scout diagnosis

See [map / Scout compatibility investigation](alpha-centauri-map-scout-compatibility-20261205.md): fresh original Scout moved (44,22) -> (46,22) with Arrow Right and revealed terrain. Historical and current captures contain textured central terrain; no black-map defect proved. Numpad6 command acceptance remains unresolved beyond consumed messages; a production-input reproducer and exact guest gate probe target are retained. Diagnostic S3331 restore was refused for added probe flags, without bypass. No speculative emulator change or canonical replay claim.

## 2026-12-05 onward exploration from normal S3331 restore

See [onward Scout exploration](alpha-centauri-onward-scout-exploration-20261205.md): recovered identical saved execution flags and preserved module613b8a3e allowed normal S3331 restore. Balanced Arrow Right moved Scout (46,22) -> (48,22), revealing additional eastern terrain/coastline; personally viewed again after pointer withdrawal. All 512 media pins preserved, no emulator fix or keypad speculation. An optional post-capture diagnostics eval failed (`require` unavailable), so controller cleanup replaced ordinary original quit; no retry or stale endpoint contact.

## 2026-12-05 turn-renewal attempt closed at fixture prerequisite

See [turn renewal prerequisite failure](alpha-centauri-turn-renewed-exploration-20261205.md): wrong fixture click coordinate produced no consumed button edges. Worker detected this after mistakenly launching the single exact normal S3331 restore, then quit it ordinarily without gameplay input or advancement. No new turn or movement proved, no emulator defect established. Personally viewed restored Mission Year 2102, Scout (46,22), Moves 1 and TURN COMPLETE; next boundary remains ordinary turn completion and prompt inspection. All media/module/snapshot pins preserved; no retry.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses the reviewed menu frame. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.

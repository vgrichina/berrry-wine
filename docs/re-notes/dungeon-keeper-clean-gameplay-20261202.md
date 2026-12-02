# Dungeon Keeper clean-module gameplay attempt, 2026-12-02

T-797f7d86 and the related Tier B gameplay preparation. Evidence:
`scratch/runs/20261202-dungeon-keeper-clean-gameplay/`.

The fresh original-game test reaches a rendered dungeon heart and the 5000-gold
HUD, then **fails the tutorial assertion**. This is a preparation-only result.
It does not establish stable tutorial gameplay or an input-caused dungeon camera
change. No snapshot, A/C/R qualification, WARP, performance measurement or quiet-box
queue entry was produced. No compatibility fix was made.

## First blocker and visual review

`test/test-dungeon-keeper-gameplay.js:159` fails with:

```text
the live level did not expose its tutorial UI
{"colors":192,"nonBlack":237751,"bright":808,"red":26335,"orange":4009,"bottomOrange":262}
```

The test requires `bottomOrange > 3000`. I personally viewed both
`focused-captures/dungeon-live.png` and `focused-captures/dungeon-tutorial.png`:
the heart chamber, minimap and 5000-gold HUD are visible; the latter image has
an empty panel across the bottom and no tutorial text. The heart and flame
images differ, but that alone does not prove a camera action or playability.
The script sends DirectInput Right for eight batches and advances two after
release. It fails before evaluating its subsequent changed-pixel assertion.
The captures do not identify why tutorial text is absent. A timing assumption
in the test and an emulator regression remain unseparated; no Win32 or DirectX
root cause is claimed.

The existing test dismisses intros, detects menu pixels, steers the cursor with
small relative moves, clicks Start at the renderer's unchanged host point, then
detects the dungeon before its short Right-key/tutorial check. Its dynamic
menu/dungeon probe batches are not logged. The test retains its child output
only in memory, and this assertion does not print that buffer; the run therefore
has no complete guest stdout log or exact observed injection-batch ledger.
The test source hash, exact launch environment, failure output and selected
captures are retained. Historical branch-clock gameplay screenshots are not
used to fill these evidence gaps.

## Reproducer and clean provenance

The exact command vector and environment are in `focused-command.json`.
The underlying test is:

```sh
WINE_ASSEMBLY_WASM=/home/user/wine-assembly/scratch/runs/20261202-dungeon-keeper-clean-gameplay/base.wasm \
DUNGEON_KEEPER_CAPTURE_DIR=/path/to/a/new/task-owned/output \
node test/test-dungeon-keeper-gameplay.js
```

Use a new output directory: the existing test removes its capture directory
at startup. Admit the ordinary 512-MB guest through one common emulator slot,
and bound the entire test with `tools/native-supervise.cjs`; the test's child
also has `--max-seconds=240`. The actual finite command, deadlines and cleanup
are recorded in `focused-scope/receipt.json`. Do not reuse this closed scope
or overwrite its captures. `scratch/perf-suite/dungeon_keeper_demo/recipe.json`
is an explicit preparation entry, not a measurement recipe.

Before launch, `flock /tmp/wine-build.lock bash tools/build.sh` passed. A second
locked provenance step verified all **152 actual compiler inputs** against
`watx-facts.json`, the compiler fingerprint and DirectX's committed HEAD bytes.
The previously rejected GetCaps patch was absent. Its authorized replacement
input hash is
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The retained base module was passed explicitly through `WINE_ASSEMBLY_WASM`;
the test passes `--no-build`. The independently derived snapshot twin and its
unshared twin were retained and checked before any launch, but were not run.

| Artifact | SHA-256 |
| --- | --- |
| `base.wasm` | `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04` |
| `base.snapshot.wasm` | `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` |
| `base.snapshot.unshared.wasm` | `0e556bb2849faf61aa4c012d1b20b2bd6ee3a321cc893c14cf313b5e6a3e5abf` |

The captured Git base is `74238d9b1a11372d7be730a58eccb1aa8193b7db` on
`main`. `source.patch`, `source-untracked.patch`, `source-files.json` and the
compiler facts record the shared WIP actually present. They are recovery inputs,
not a source-tree snapshot. Both the queued preflight and the admission-time
check found no source-file hash drift. Foreign source WIP was preserved.

All 166 installed originals, 19,754,866 bytes, match the fixture-recovery
receipt before and after the test; the pinned `KDDATA.EXE` also matches.
Nothing was fetched, reinstalled, patched or written in the guest asset tree.
The files remain nonpublic. The original fixture authority and recovery recipe
are in [the fixture note](dungeon-keeper-fixture-recovery-20261202.md).

## Closure and limits

The runtime ran on slot 2 from 12:07:38Z to 12:07:58Z. Its supervisor reports
exit **1**, signal null, `leaked:false`, with tracked PIDs 1140189 and 1140196;
postflight confirms both absent. A prior conservative two-slot admission wait
was canceled before any runtime or native scope existed. The later one-slot
launch was the only game execution in this task. No stale endpoint was used.

The first tutorial blocker ends this task's gameplay attempt. The planned
historical branch-clock route, snapshot and replay stages were not executed.
No accepted capsule or timing queue exists; full-memory replay hashes, crossing
counts and presentation-window denominators remain unavailable, not zero.
There are no CPU/FPS numbers. No box was created: box ID, state, expiry,
create/delete times and stop receipt are all null. No workers, Wine, Python,
deployment, guest changes or rejected-action retries occurred.

Only this note is committed and published. Evidence includes exact source
patches, module hashes, the finite process receipt, original-media receipts,
selected menu/hover/dungeon screenshots, a source-pinned preparation recipe,
artifact hashes and publication receipts. `result.json` is written last.

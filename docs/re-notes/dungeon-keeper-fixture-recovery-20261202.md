# Dungeon Keeper original demo fixture verification, 2026-12-02

T-12552c6e / T-5289186c, nonpublic Tier B, fixture acquisition/verification only.
Evidence: `scratch/runs/20261202-dungeon-keeper-fixture-recovery/`.

## Result

The existing registered `dungeon_keeper_demo` fixture is complete: **166 original
files, 19,754,866 bytes**, plus its generated browser manifest. All 166 files
were compared byte for byte with the corresponding members of the local,
historically pinned original `KDDATA.EXE`. Every comparison passed. No download,
installer execution, game-file write, or recovery was needed. The separate
`Rozbaleny/` tree was not used as the authority or copied into `installed/`.

The app registry launches
`test/binaries/win98-games-a-d/Dungeon Keeper Demo-SWonly/installed/KEEPER95.EXE`.
Its schema-1 local manifest enumerates exactly 165 companions. The three explicit
DLL references (`MSS32.DLL`, `WSND7R.DLL`, `SMACKW32.DLL`) are included and verified.
Manifest URLs, recorded sizes, VFS paths and installed file membership agree;
there are no extra payload files. `verification.json` records size and SHA-256
for every registered file and matching original installer member. Newly computed
member hashes are verification receipts, not newly discovered historical pins.

| Original file | SHA-256 |
| --- | --- |
| `KDDATA.EXE` (13,052,917 bytes) | `f121c2f77583e35a258617308f609aefbd73ca249974e3cdbac7520c4cdda92a` |
| `KEEPER95.EXE` | `4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84` |
| `MSS32.DLL` | `fe46a580452a42796461cf98a66f79c65ef8494e0977d4665ac7a81305ee9644` |
| `LEVELS/MAP00001.DAT` | `57f068b16b43b42e268bcf03794a966debb1bf0524f6a4ce2d1f875cb60c7fa9` |
| `SOUND/SOUND.DAT` | `13e17c1ea44edb6b9bb5894e6c314ae2bc138fe6d864bf1d91aa972b3c4d7e8e` |

## Rerunnable commands and tool coverage

From the repository root, the existing fetch command is:

```bash
node tools/fetch-fixture.js dungeon_keeper_demo
```

Executed successfully here; it returns `local-complete` with no network access
or media writes. Its `--plan` and `--status` forms also work. That status proves
presence and recorded sizes only, so the stronger static verification is:

```bash
node scratch/runs/20261202-dungeon-keeper-fixture-recovery/verify.cjs
```

This task-owned JavaScript checks the historical installer hash, reads its ZIP
catalog with `7z l -slt`, and reads each member sequentially through
`7z x -so` into memory. It never writes extracted media or executes the DOS SFX.
It checks all 166 registered members, original-byte equality, SHA-256, historical
pins, exact total bytes, companion sizes/VFS paths and exact installed membership.
The retained script requires Node and 7-Zip; the observed 7-Zip version is 23.01.

**There is no existing one-command fetch recipe for an absent Dungeon Keeper
corpus.** The current fetch tool supports direct ZIP recipes for `cave_story`
and `elasto_mania` only. Dungeon Keeper has no candidate-corpus package mapping;
the actual authority is `sources.md` and the A-D section of
`test/binaries/SOURCES.md`. `fetch-status.json` consequently has a null
candidate `sourcePage` and null recipe despite complete local files.
The tool itself is untracked shared WIP on this checkout; its exact patch and
hash are retained, and this task does not publish or modify it.

Smallest concrete read-only missing-corpus reproducer:

```bash
node scratch/runs/20261202-dungeon-keeper-fixture-recovery/tool-gap.cjs
```

It calls the existing planner with the task evidence directory as the modeled
read root, preserving all real fixtures. It asserts `missing-provenance`,
`local.complete=false`, `recipe=null`; the output is retained as
`absent-corpus-tool-gap.json`. This synthetic case is not the actual local
fixture state. No tool/build changes were made to fill that gap.

## Recorded original acquisition recipe

The historical public source is the [Windows 98 A-D archive](https://archive.org/details/win-98-games-a-d.-7z),
member package `Win98_Games-A-D.7z`, 7,169,873,753 bytes, SHA-1
`c53417bcc617790d9671ec385c49ee6f018846c9`, MD5
`7610b389f075be9f4ea8b521157e87d2`. The recorded torrent info hash is
`3ade118219510c517927fb43a50618776ca4fef7`. These are recorded provenance,
not a claim that the remote archive was fetched or reverified today.

For a future clean acquisition, first inspect existing `installed/` and local
`KDDATA.EXE`; complete fixtures need no fetch. If both are absent, obtain that
exact recorded archive independently, verify its size and hashes, and extract
only `Dungeon Keeper Demo-SWonly/` into `test/binaries/win98-games-a-d/`.
Do not download the full archive on this box at current capacity: the source
package alone exceeds available space while retaining the required 1.5 GB floor.
Verify `KDDATA.EXE` against the SHA-256 above before installation.

The historical original installation command is
`node tools/install-dungeon-keeper-demo.js`, introduced by commit
`284a0d05cd50f7aacdaa2a5639ce8765052a3e77`. It runs the original DOS PKSFX
with `-d` in ToyVM, matching bundled `SETUP.BAT`, validates the four installed
pins and count/bytes, then emits the manifest. It replaces its output tree;
do not rerun it over complete local fixtures. It was inspected only and was
**not executed or qualified under the current contaminated source**. Its
historical recipe is not authorization to execute it in this fixture-only task.

The readme reserves copying rights to EA. Original media and generated files
remain local and ignored; this commit publishes documentation only.

## Scope and evidence

No emulator/module execution, build, runtime tests, source repair, rejected-action
retry, CPU measurement, boxes, workers, Wine, Python, or deployment occurred.
The frozen historically rejected GetCaps WIP and contaminated modules were not
used, rebuilt, tested or recovered. This verifies fixture readiness only; it
makes no current gameplay or module-admission claim.

Evidence includes the full per-file SHA receipt, static installer listing,
fetch status, missing-corpus reproducer, exact Git identity, relevant tracked
binary diff, untracked fetch-tool patch, source hashes and this new document's
patch. `result.json` is written last after publication receipts and verification.
No binary content is included in Git. Box ID/state/expiry/stop receipt are all
null because no box was created.

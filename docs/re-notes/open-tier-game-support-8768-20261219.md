# Open-tier game support 8768 — bounded selection, 2026-12-19

**No eligible title among the five inspected.** Homeworld, Battlezone,
Outcast, Messiah and Sacrifice already have documented owned gameplay.
No original execution, emulator repair or new gameplay result is claimed.
This is a bounded selection result, **not catalog exhaustion**.

Evidence: `scratch/runs/open-tier-game-support-8768-20261219/`.
Initial strict SSH pull passed, already current at
`476c56977ef254b791e999ae59b5bf2bfb806a0e` on `main`.
Read `AGENTS.md`, `CLAUDE.md`, current `TODOS.md`, the board and the dated
notes below. Exactly these five prospective titles were inspected; no sixth
title, acquisition or huge-catalog rescan followed.

| Candidate | Actual owned-play evidence | Selection decision |
| --- | --- | --- |
| Homeworld demo | [2026-11-01 Scout movement](homeworld-demo.md): seven Scouts selected, normal M/destination order, persistent new formation. [2026-12-05 collector action](homeworld-fleet-action-20261205T001430.md): selected collector responds to H harvest order; completed yield remains unproved. | Already playable. The [December 12 interrupted browser attempt](homeworld-browser-first-owned-ship-selection-20261212.md) adds no first-selection result and does not erase earlier actual play. |
| Battlezone demo | [December 12 default-browser movement](battlezone-demo.md): one balanced Q press, displaced terrain/vehicles persisting 14.955 seconds after release. Earlier mission completion and Turret construction also recorded. | Already playable. Later December 13 vehicle-entry/Pick Me Up uncertainty does not make first gameplay missing. |
| Outcast demo | [November 11 browser movement and NPC conversation](outcast-demo.md): dock-to-grass movement, return to NPC, normal Use/greeting interaction and normal Quit. | Already playable historically; current local fixture is absent. Neither absent media nor unproved combat makes it an eligible new first-play title. |
| Messiah demo | [December 12 first movement](messiah-demo.md): default Prophet world, one balanced ArrowUp press, displacement persistent in two released views. | Already playable. MCI warning/audio-CD overlay and missing combat/possession/performance evidence do not change eligibility. |
| Sacrifice demo | [December 12 first movement](sacrifice-demo.md): Tutorial 1 world, normal Continue UI, balanced W press and persistent landscape/minimap displacement. Also proved October 13. | Already playable. Later tutorial instructions, completion and performance remain separate. |

These are classifications from existing notes, not fresh runtime verification
or a regression verdict on December 19 main. The later failed/UNKNOWN scopes
remain closed. No old endpoint, snapshot or retained helper was executed.

## Current local fixture audit

The read-only `audit.cjs` uses Node **24.18.1** and records the actual registry,
each manifest URL-to-guest-path mapping, byte size and SHA-256, executable and
DLL identities, tracked original pins where available, and note/input hashes.
No original file, INI, registry, manifest, hard link or old PNG was changed.

| App | Current fixture result | Recovery needed |
| --- | --- | --- |
| `homeworld_demo` | Original EXE hash matches; all 15 manifest companions present at declared sizes. Each received a fresh hash. | None for the registered payload. |
| `battlezone_demo` | Original EXE hash matches; all 151 manifest members present at declared sizes; both registered DLLs present. Each received a fresh hash. | None for the registered payload. |
| `outcast_demo` | Registered EXE and local browser manifest absent; all 135 tracked original files absent. | Exact request below. |
| `messiah_demo` | All 300 tracked originals match path/size/SHA-256; all 299 manifest companions present at declared sizes. | None. |
| `sacrifice_demo` | Original EXE hash matches; all 114 manifest companions at declared sizes; seven original DLL seeds and registered CRT present. Each received a fresh hash. | None for the registered payload. |

For Homeworld, Battlezone and Sacrifice, newly recorded companion hashes are
current identities, not an independent comparison with an authenticated
historical all-file hash list. They do not prove native installer acceptance.
The registry mappings and launch settings were read, never changed or used to
launch a guest. Read the local Homeworld EULA and the original Messiah and
Sacrifice README licence sections: all prohibit reverse engineering or
disassembly. No guest disassembly, dumps, memory probes or input occurred.
This task concerns Windows 98 emulator compatibility, with no real-system target.

## Outcast laptop recovery request

This request preserves an already-playable fixture for future work; it does
not authorize a new Outcast run or a large download in this task.

Destination: `test/binaries/candidates/outcast-demo/game/`, containing the
unaltered flat original `DEMOS/OUTCAST/EXE` and `DEMOS/OUTCAST/PAK` contents
from the GameStar September 1999 disc, plus the original README/INFO/licence
material and the registered uppercase aliases. Sync the matching existing
`test/binaries/candidates/outcast-demo/.wine-assembly-browser.json` as well.
The original source is `gsscda1999/1999-09/GS0999.iso`, recorded SHA-1
`74d2f13d0ccb0e0a4091606b0771bb07ddf7bc44`; no ISO was fetched or hashed here.

The exact **135 original destination paths, sizes and expected SHA-256s** are
in the tracked `test/candidate-corpus/outcast-demo-files.json` and the run's
`laptop-sync-paths.tsv`. In particular:

- `game/OC2.EXE` must be SHA-256
  `d5513a94c2aff8ed54598c60fbf28bdf5845848a5eef74ff326037ec1a54f8a1`.
- Preserve original configuration bytes and companion layout; no default INI
  or registration state should be invented.
- The 135 tracked originals do not alone prove all 151 historically registered
  members/aliases. Recover the genuine existing mapping, or use the existing
  corpus `--prepare` recipe after byte verification; no replacement mapping
  was created here.

Hash recipe after laptop sync (read-only, no acquisition or game execution):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  scratch/runs/open-tier-game-support-8768-20261219/audit.cjs
```

It compares each tracked original size and SHA-256 and records the manifest
mapping separately. A restored Outcast fixture remains ineligible for a
not-yet-playable assignment on the evidence above.

## Validation and closeout

Bounded audit PASS: four present original EXE hashes match, 579 mapped
companions have matching declared sizes, all 300 Messiah originals match,
and the 135 absent Outcast originals have exact recovery pins. Documentation
links and reported counts were checked against this audit. Evidence retains
the exact Git/source identities and relevant worktree diff, without a source
archive or media copies. Peer WIP and recovery maps/donors were preserved.

Performance is **UNREADY for this task**: no eligible title or gameplay window
was selected, so no task perf-suite entry, snapshot, WARP or CPU/FPS number
was fabricated. Existing entries remain unchanged. No source change, focused
emulator test, canonical build or public baseline-FAIL/fixed-PASS is claimed.
There was no demonstrated emulator defect to repair.

Initial free disk was **1,965,232,128 bytes**, available RAM **5,166 MiB**.
No runtime admission, emulator lock, game/installer/Chrome process, resource
queue, waiver or foreign cleanup occurred. New acquisition: **0 bytes**.
No subworkers, benchmark boxes or deployment: box ID/state/expiry/create/
delete/stop receipt are all **null**. Publish this owned note only, deliver
the bounded result and recovery request by Telegram, release ownership and
seal `result.json` last. No further candidate inspection in this task.

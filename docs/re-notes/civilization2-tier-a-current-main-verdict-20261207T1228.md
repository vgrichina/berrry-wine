# Civilization II current-main verdict: both variants blocked by missing disc tracks

Run `civilization2-tier-a-current-main-verdict-20261207T1228`, 2026-12-07 UTC.
Both **original Win16** (`civ2_win16`, candidate `civilization-2-win16`) and
**Multiplayer Gold Edition** (`civ2_mge`, candidate `civilization-2-mge-win32`)
have a precise current fixture blocker. The production media adapter returns
ENOENT at each registered disc's Track 01. No guest runtime was launched, so
this is not a current-main gameplay pass or an emulator regression. No
production code changed. Ordinary guest inspection/input, when the media is
recovered, remains Windows 98 emulator compatibility engineering.

## Fresh checks and identity

Checks used main `4bb14f437561ecc56554c42b90fdf891fdcae4ce` with the shared dirty
registry preserved. `source-pins.json` hashes the six actual loaded production
JS files; `source.diff.gz` records their binary Git diff against that commit.
The probe uses production `lib/apps.js`, `parseCue` and `openParts`, exactly
the media-construction boundary used by the registered mixed-mode CLI route
in `test/run.js`. It does not instantiate WebAssembly, replace media or launch
an installed EXE without its registered disc. The measured runtime identity
is Node `/home/user/.nvm/versions/node/v24.18.1/bin/node`, version 24.18.1;
guest module/compiler identities are null because none was loaded or run.
This establishes a route prerequisite failure, not a full CLI/browser result.

The original EXE is an NE image, 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
MGE is a distinct PE image, 1,970,688 bytes, SHA-256
`f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`.
No MGE observation substitutes for the Win16 original.

The inventory includes each registry executable, local manifest and every
declared payload, registry DLL/codec, CUE and every CUE track, plus two present
common DLLs. Original: **344/352 paths present**, eight tracks missing.
MGE: **150/160 paths present**, ten tracks missing. All present files with
declared sizes match. Exact observed hashes for every present path are in
`media.json`; missing-track SHA-256 values are unknown, not invented. The
Win16 `TILES.DLL`, `MODULES.DB` and `TUTORIAL.SAV` are present now. The previous
December 2 recovery note's all-tracks-present result does not describe this
current fixture. Existing broken laptop-path symlinks are untouched.

## Exact missing paths and recovery

Win16 root is `test/binaries/candidates/civilization-2-win16/`. Every missing
filename has the exact prefix `Sid Meier's Civilization II (USA) (En,Fr,De)`
followed by the table suffix. Sizes come from the current local manifest.

| Suffix | Expected bytes |
| --- | ---: |
| ` (Track 01).bin` | 430677072 |
| ` (Track 04).bin` | 18061008 |
| ` (Track 05).bin` | 22515696 |
| ` (Track 06).bin` | 22141728 |
| ` (Track 07).bin` | 29691648 |
| ` (Track 08).bin` | 28520352 |
| ` (Track 09).bin` | 19474560 |
| ` (Track 10).bin` | 26253024 |

MGE root is `test/binaries/candidates/civilization-2-mge-win32/`. Every missing
filename has the exact prefix `Civilization II - Multiplayer Gold Edition (USA)`.

| Suffix | Expected bytes |
| --- | ---: |
| ` (Track 01).bin` | 471985248 |
| ` (Track 04).bin` | 15537312 |
| ` (Track 05).bin` | 19032384 |
| ` (Track 06).bin` | 27055056 |
| ` (Track 07).bin` | 36006768 |
| ` (Track 08).bin` | 25512144 |
| ` (Track 09).bin` | 26236560 |
| ` (Track 10).bin` | 28078176 |
| ` (Track 11).bin` | 25420416 |
| ` (Track 12).bin` | 27066816 |

Both discs retain their real CUE and Tracks 02/03. Registered `cdAudio` is a
mixed-mode mount: `openParts` opens all CUE members, and cannot use the
extracted `cd/` or `installed/` tree as a replacement for the missing image.
Both fresh probes fail on the first missing data track before disc analysis.
The remaining audio tracks are also required members of this unchanged route;
their absence is not silently waived for a narrow silent gameplay objective.

Recovery is a laptop sync of exactly these quoted filenames, or extraction
from the **registered original archives** in `test/candidate-corpus/manifest.json`:

- Win16: `https://archive.org/download/20240816_20240816_0053/Sid%20Meier%27s%20Civilization%20II%20%28USA%29%20%28En%2CFr%2CDe%29.zip`,
  expected archive SHA-1 `fb525316c09bb41034dc4368f0b6bd4ca4caa42e`.
- MGE: `https://archive.org/download/20240816_20240816_0053/Civilization%20II%20-%20Multiplayer%20Gold%20Edition%20%28USA%29.zip`,
  expected archive SHA-1 `093426898e4fcd5397985079b0cf4b1aa77f6340`.

These are local registered acquisition records; no network request or archive
hash revalidation was performed. Verify the archive hash before extracting
only missing members, preserve present payloads, compare track sizes and
record recovered SHA-256 values. The supported fetcher accepts
`node tools/fetch-candidate-corpus.js --id=civilization-2-win16` and separately
`--id=civilization-2-mge-win32`; a recovery operator must first account for its
preparation/post-extraction writes rather than overwriting shared WIP. This
task chose the authorized exact-path blocker outcome and performed no fetch,
fixture edit or manifest relaxation.

## Reproduction, release gates and next task

The retained commands are:

```sh
node scratch/runs/civilization2-tier-a-current-main-verdict-20261207T1228/inventory.cjs
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/civilization2-tier-a-current-main-verdict-20261207T1228/check.cjs
```

`check.cjs` runs `probe.cjs civ2_win16` then `probe.cjs civ2_mge` under separate
finite native supervisors. The probe asserts the expected ENOENT and the
distinct NE/PE identities, so **check exit 0 means the blocker was confirmed**.
It does not mean either game passed. These scripts exclusively create new
evidence; use a fresh owned run directory to reproduce instead of overwriting
this sealed run.

For each app: registered-media gate FAIL; current gameplay, unit movement,
city/production/turn consequence, browser, touch and audio UNKNOWN;
snapshot/restore and strict replay NOT RUN; performance UNMEASURED;
CPU/FPS null; **no release promotion**. Unique per-app preparation entries are
`scratch/perf-suite/civ2_win16/tier-a-current-main-verdict-20261207T1228.json`
and `scratch/perf-suite/civ2_mge/tier-a-current-main-verdict-20261207T1228.json`.
Canonical recipes, historical capsules and rejected actions AND parts remain
untouched. No historical runtime supplies a current-main pass.

After recovery, run the variants sequentially from fresh current source and
runtime pins. Inspect actual UI before ordinary input. Original Win16 needs
the maintained English/heralds-off/tutorial city route and a real
selection-to-readiness/turn consequence; the passing authored Enter transport
test does not establish that game boundary. MGE needs observed displacement,
city founding and a later year, with a separately assessed city canvas. Neither
the old Win16 turn issue nor MGE's blank city canvas was observed here, so no
causal emulator defect or speculative fix is claimed. Browser/audio evidence
and a current strict snapshot/replay/perf window remain separate unmet gates.

## Custody and scope

Both host-only scopes exit 0, signal null, `leaked=false`, without deadline
escalation; full stdout/stderr reach EOF, gzip finish/CRC and fsync. The board
watcher is closed. No guest input, held key/button, queued command, game QUIT
or stale endpoint exists; balanced input and normal guest QUIT are N/A rather
than claimed passes. There is no snapshot requiring a restore proof. No
emulator admission occurs, so zero weighted slots are held and Heroes III is
not preempted. Actual emulator work would require finite 900-second admission
under the global three-slot limit and two slots for bigMemory; this task did
not bypass that limit with a guest run. The native disk guard uses the latest
1,500,000,000-byte floor, not the historical 6 GB gate.

No build/focused guest tests are needed for this documentation-only blocker;
no production code was edited or published. No heavy capture, benchmark,
WARP, PNG, Wine reference, Python, worker, public deployment or automatic
review rejection occurred. No temporary box was created: box ID/state/expiry/
create/delete/stop receipt are all null. Evidence, exact own-file patches and
strict own-path publication receipts precede `result.json`, written last.

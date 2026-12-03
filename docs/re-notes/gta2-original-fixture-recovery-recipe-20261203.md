# GTA2 original fixture recovery — 2026-12-03

For Tier B task `T-a3c04bfb-1130-4eb2-af77-c97038116705`.
This is Windows 98 emulator compatibility engineering using the original
GTA2 Wild Demo. No download or installer/game/browser/WASM/replay execution
was performed. Missing data after 2026-12-01 is not an emulator regression.

The maintained manual recovery planner is now:

```sh
node tools/fetch-fixture.js gta2_demo --plan
```

It is read-only for GTA2 even without `--plan`. It never acquires, extracts,
runs or merges GTA2 files. JSON reports exact missing/invalid destinations,
original package verification, two independent installed anchors, all 71
registered inputs and the authentic installer-chain procedure. `--status`
has the same inspection behavior. The full recipe is in `recovery.steps`.

## Current availability

All paths below are relative to the repository. The original source records
are `sources.md`, `test/candidate-corpus/manifest.json` and the surviving
`test/binaries/candidates/gta2-demo/.candidate-source.json`. No source search
or remote verification was done; the recorded URL remains
`https://archive.org/download/gta2-1999/Files/Demo/gta2demo.exe`.

| Artifact | Exact destination | Bytes | Recorded SHA-256, verified locally |
| --- | --- | ---: | --- |
| Original distribution | `test/binaries/candidates/gta2-demo/gta2demo.exe` | 12972175 | `f8fc0a9653932f008a03e56ea892fb31dbeb98d228cc4df61b910bcb35d08d21` |
| Installed executable | `test/binaries/candidates/gta2-demo/installed/Program_Executable_Files/gta2.exe` | 2893824 | `97ad743b6ec9ea1be95282053c3127084acd764a7f37a3e57e2268af52d02ae3` |
| Installed Miles DLL | `test/binaries/candidates/gta2-demo/installed/Program_Executable_Files/mss32.dll` | 331776 | `0974b244354a5d13e0711db15430c05f7949dc279b63897146f304d1401153fc` |

The original distribution also matches its candidate-recorded SHA-1
`0566061b695ce975f78ef56da22fd527034ff918`.
`lib/apps.js` registers 69 companion mappings plus the EXE and Miles DLL:
**71 inputs, all present, 26,207,806 bytes**. Every generated registered
companion size matches. The registration requires these files and has no
local metadata manifest or startup registry seed. No registry fabrication,
replacement DLL or missing-file fetch is indicated.

The installed directory contains those 71 inputs plus `test/warning.log`
(127 bytes) and `test/error.log` (162 bytes). Those logs do not establish
the historical 73-payload distribution. An additional unregistered `gta2`
symlink points to a laptop path; it is preserved and never followed or counted
as a payload. [The main demo notes](gta2-demo.md)
document 73 authentic payloads plus `uninst.isu` (74 installation files).
The supplied tree's complete authentic installer-chain provenance and the
identities of the two historical unregistered payloads are not reconstructed.
New inventory hashes identify surviving bytes; they are not new provenance
pins. Only the EXE and Miles DLL have independent installed SHA-256 anchors
in this recipe.

Accordingly the planner reports `local.registeredClosurePresent: true`,
`missing: []`, `invalid: []`, while `local.complete: false`,
`completePayloadPins: false`, `installerAcceptanceVerified: false` and
`gameplayReady: false`. Status `local-partial-sync` and exit code **2** retain
the existing manual-recovery convention for incomplete provenance; they do
not assert a missing registered file. Read `reason` and the explicit fields.
No exact registered path needs laptop sync on this box at inspection time.

## Preservation and recovery procedure

1. Run the read-only planner first. Preserve existing originals, partial sync
   files and source records. If registered inputs are absent, send the exact
   `local.missing` destinations for laptop sync. Treat `local.invalid` as
   conflicts to resolve separately; never overwrite existing bytes or merge
   into `test/binaries` automatically. The 69 companions have size/presence
   checks, not complete cryptographic provenance checks.
2. Prefer a retained unchanged original installation. Keep its acceptance
   logs and full payload inventory alongside its source record. A missing
   recovery installer alone does not mean installed gameplay inputs are
   missing. The authentic installer is already present here.
3. If authentic installation must be recovered, use
   [test/test-gta2-demo-installer.js](../../test/test-gta2-demo-installer.js)
   and [gta2-demo.md](gta2-demo.md) under separate runtime authorization.
   The test resumes each actual emitted executable at the emulator's child
   process boundaries: PackageForTheWeb -> Disk1 `Setup.exe /SMS` ->
   `_INS5576._MP`, with the generated command line and ordinary wizard clicks.
   Require both documented final completion texts, 74 installed files
   including `uninst.isu`, the EXE/Miles anchors and `data/wildemo.gmp`.
   Preserve the emitted stage directories and logs. Setup's SHA-256 is
   `5656e87da0641c9dcfcd0ee8949ce72b3fa6a7d0e8b1fd985a16f6bd6c34ce52`;
   the engine's is
   `a8657371f03e2e66db951c3dcd3aeb42c576894908ca2eb1b3806aa0404cb083`.
   Diagnostic Unshield output is never installer acceptance.
4. The acceptance test retains its temporary VFS stages; it does not publish
   an installed fixture. Map accepted `C:\Program Files\GTA2 DEMO` output
   into `installed/Program_Executable_Files/` in fresh staging, verify exact
   registered mappings and anchors, then arrange a non-overwriting sync.
   Do not guess missing historical payload names or equate 71 mapped inputs
   with all 73 authentic payloads. For full provenance acceptance, the missing
   prerequisite is a retained authentic 73-file inventory and acceptance
   output, or a separately authorized fresh original-chain acceptance run.
5. Recheck the planner. With today's full registered closure, the next Tier B
   action is a separately authorized ordinary build and bounded original
   gameplay run, not another fetch. The documented route is:

   ```sh
   flock /tmp/wine-build.lock bash tools/build.sh
   node test/run.js --app=gta2_demo --no-build \
     --max-seconds=180 --max-batches=4500 --batch-size=1000 \
     '--input=3000:di-keydown:13,3100:di-keyup:13' \
     --quiet-api --quiet-blocks --dx-slot=7 \
     --png=scratch/runs/NEW-TIER-B-RUN/gta2.png
   ```

   Create that new evidence directory and take the ordinary emulator slot
   before launching; release the build lock first. This task did not run
   that command. Current gameplay, a perf-suite entry and snapshot recovery
   remain unverified and belong to the Tier B task.

## Validation and evidence

Seven tiny synthetic test groups pass, including 11 provenance/registration
drift cases, exact missing paths, invalid files, companion size mismatches,
symlink rejection and preservation of bytes/inode/mtime. No transport is
called, including the default non-plan invocation. The existing 52 fixture
checks pass. Required `flock /tmp/wine-build.lock bash tools/build.sh`
passes; its wall-time budget warning reflects shared-box wall time, not a
failed gate. No tracked test reads run artifacts.

Evidence: `scratch/runs/20261203-gta2-original-fixture-recovery-recipe/`.
It retains the current plan, actual original-file inventory/preservation
checks, test/build logs, source identities and relevant binary patches;
`result.json` is written last. Existing artifacts are untouched. Free space
remained above 6 GB. No workers, emulator processes, emulator locks, remote
boxes, Boat API/key access or deployments were used. Box ID/state/expiry/
create/delete/stop receipt are all null.

# Original Civ II Win16 fixture recovery, 2026-12-02

**Local fixture gap resolved: zero remaining required paths.** Read-only
recount for `civ2_win16` / candidate `civilization-2-win16`, not MGE.
Evidence: `scratch/runs/20261202-civ2-win16-fixture-recovery-path/`;
`inventory.json` records every exact path, declared/observed size, SHA-256,
comparison and role. No game, build, browser, replay or installer was run.

All **350 unique declared paths are present**: executable/337 manifest files
(the executable overlaps), optional codec, local manifest, CUE and ten tracks.
All 87 paths missing in `20261202-civ2-tier-a/media.json` are now present.
Every declared size matches; all **255 independently retained review-games-b
hash comparisons match** (254 payload paths plus the local manifest).
The 262 available preparation payload hashes also match. These two historical
records may share measurements; they are not independent authenticators.
The inventory walks 434 regular files and 18 dangling laptop-path symlinks;
none of those symlinks supplies a declared path. They were left untouched.

The executable is 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`,
matching both retained records. Previously missing `cd/CIV2/TILES.DLL`
(1,091,689 bytes), `MODULES.DB` (100) and `TUTORIAL.SAV` (69,749) match
manifest sizes; their new hashes are observations, with no hash in either
earlier inventory to independently confirm them. The CUE and tracks 03/07
are also restored. New hash observations do not establish authentic provenance
or identify who restored the files.

| Paths/classes under the candidate root | Requirement and evidence |
| --- | --- |
| `cd/CIV2/CIV2.EXE`, WinG and artwork DLLs, including `TILES.DLL` | Startup/game rendering prerequisites: registry executable and ten `win16Modules`; registry comment explains runtime resource loads through the module database. All present. |
| `cd/CIV2/MODULES.DB`, text/rules/graphics and other manifest data | Preserve as required. Registry `requiredFiles: true` and local manifest give no optional exemption. MODULES.DB contains Startup/Map/City/CityWin sections. No attempt to prove each file's first guest read. |
| `cd/CIV2/TUTORIAL.SAV` | Required by the unchanged manifest; needed for the documented tutorial city checkpoint, rather than proof every new-game route reads it. |
| Registered full-name `.cue` and Track 01 `.bin` | Registered disc prerequisite. CUE identifies Track 01 as MODE1/2352; candidate recovery extracts its data into `cd/`. |
| Tracks 02–10; `cd/CIV2/SOUND/*`, `VIDEO/*` | Audio tracks are explicitly AUDIO in the CUE; sound/movie paths are media by directory and extension. Optional to the narrow silent city objective is a scope distinction, **not** a manifest exemption: retain all declarations and all tracks. No claim that deleting these files would launch successfully. |
| `vfw/ir41.dll` | Only explicit optional registry file (`optional: true`). Registry comment and the Win16 movie notes say missing decompressor skips videos. Present, 774,960 bytes; SHA-256 `88f156f524064007fb6a5b9e6d71ed47de7caad9033f3fe439c24c8886d99721` matches retained records. |

Recovery, if this ignored fixture is lost again: the current
`test/candidate-corpus/manifest.json`, local `.candidate-source.json` and both
retained inventories agree on original multilingual retail 1.0, source item
`https://archive.org/details/20240816_20240816_0053`, package
`Sid Meier's Civilization II (USA) (En,Fr,De).zip`, recorded archive SHA-1
`fb525316c09bb41034dc4368f0b6bd4ca4caa42e`. The encoded download URL is retained
in `inventory.json`. No archive is currently in the candidate tree; its hash
and external authenticity were not reverified. These are acquisition records,
not an authenticity certification. Prefer the already acquired laptop fixture
with full quoted filenames, original source metadata and complete local
manifest; compare retained sizes/hashes after recovery. The source-record
recipe unpacks that archive, extracts raw Mode1 Track 01 into `cd/`, then
expands `cd/WING/WING.DL_` to `cd/CIV2/WING.DLL` (supported steps in
`tools/fetch-candidate-corpus.js`). Optional movie support expands
`cd/VFW_INST/IR41.DL_` with `tools/kwaj.js --size=774960`, per the Win16 notes.
No recovery action was performed here. Do not substitute the MGE archive or
relax the manifest.

The smallest next prerequisite is **fresh runtime validation on current main**,
not more media acquisition. Use the original Win16 sections of
[civilization-2-mge.md](civilization-2-mge.md): startup uses batch size 100000,
20 ms guest ticks, clicks at (209,280), then (322,327); the historical startup
schedule is batches 400/410/430 and 700/710/730. For city exploration use a
fresh frozen controlled session, Enter through setup with 250-batch steps
(historically 16 Enters), observe the tutorial's good-city-site checkpoint,
then `cmd keypress:98` to found a city. Observe naming and a subsequent ordinary
turn/unit consequence. This is a source-backed exploratory route, not a
qualified deterministic schedule; the historical startup prompt is not
gameplay proof. No current gameplay, emulator defect, snapshot, perf-suite
qualification or performance number is established by this inspection.

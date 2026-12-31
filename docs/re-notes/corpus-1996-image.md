# Exact 1996 image corpus intake (OWNER1089, 2026-12-31)

The owner supplied twelve title identities from ROOT's visual inspection of
`1996-games.jpg`, retained with `identified-titles.json` in local run
`owner1088-1089-corpus-image-20261231`. The image establishes title/edition
intent, not a package, executable, revision, language, platform variant or
redistribution right. Original PC media must establish those remaining facts.

The maintained intake is `test/candidate-corpus/manifest.json`, consumed by
the corpus inventory. All twelve identities have exactly one `corpusIntake`
mapping for collection `owner1089-1996-image`. Eleven new records use the
existing manual-candidate convention: empty packages and executable hints,
local only, no browser/CLI launch configuration. Original Civilization II
reuses `civilization-2-win16`; curly/straight apostrophes are one title, not
duplicate candidates. Pending DOS records use this catalog rather than
inventing `titles.json` entry commands or generated ToyVM inventories.

| Exact image title | Maintained candidate ID | Exact-edition state / distinction |
|---|---|---|
| Quake | `quake-1996-original` | Pending original full edition; `dos_quake`, `winquake_shareware`, `glquake_shareware` use shareware data. |
| Duke Nukem 3D: Atomic Edition | `duke-nukem-3d-atomic-edition` | Pending Atomic Edition; `dos_duke3d` is shareware 1.3d. |
| Heroes of Might and Magic II: The Succession Wars | `heroes-2-succession-wars-original` | Pending original full edition; `heroes-2-demo` / `heroes2_demo` remains a separate demo. |
| Sensible World of Soccer ’96/’97 | `sensible-world-of-soccer-96-97` | Pending this exact PC season; other seasons and Amiga builds are not substitutes. |
| Command & Conquer: Red Alert | `red-alert-1996-original` | Pending original full edition; `red_alert_95_demo` is the 1997 Windows v1.19 demo. |
| Sid Meier’s Civilization II | `civilization-2-win16` (existing) | Original 1.0 Win16 record retained; registered executable currently absent. `civ2_mge` is a distinct later edition. |
| The Settlers II: Veni, Vidi, Vici | `settlers-2-veni-vidi-vici` | Pending original edition; neither Gold/remakes nor `settlers3-demo`. |
| Tomb Raider | `tomb-raider-1996-original` | Pending first original PC game; II/III demos and Gold/remasters are distinct. |
| Master of Orion II: Battle at Antares | `master-of-orion-2-battle-at-antares` | Pending original edition; DOS/Windows variant unverified. |
| Lords of the Realm II | `lords-of-the-realm-2-original` | Pending full original edition; `lords2-demo` / `lords2_demo_setup` is the pre-release Windows demo. |
| Silent Hunter | `silent-hunter-original` | Pending first original game; later titles/expanded editions are distinct. |
| Grand Prix 2 | `grand-prix-2-original` | Pending original game; `world-circuit-demo` / `world-circuit-v103` represent its predecessor. |

## Files and gameplay are separate

This task only inspected local catalogs, source notes and file metadata.
No original-edition media was acquired or restored. None of the eleven new
records asserts that its files are present, offloaded, hash verified or
runnable. Their concrete blocker is identifying authorized original PC
media and verifying its exact edition and complete inventory, including an
original entry command; no guessed executable names are recorded.

For existing related routes, the local registered executable paths for DOS
Quake, WinQuake/GLQuake shareware, Heroes II demo, Red Alert demo, Lords II
demo setup and Tomb Raider II/III demos were present. Duke 3D shareware's
registered executable was absent. These are path-presence observations,
not full payload integrity or edition qualification for the new records.

Original Civilization II's browser inventory file exists, but
`test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE` does not.
File metadata finds 327 of its 337 browser-inventory paths present. The ten
absent paths under `cd/CIV2/` are `CIV2.EXE`, `CIV2MAP.EXE`, `CV.DLL`,
`MK.DLL`, `PEDIA/GET_INFO.EXE`, `PV.DLL`, `SS.DLL`, `TILES.DLL`,
`VIDEO/OPENING.AVI` and `VIDEO/WONDER05.AVI`. This is a declared-path count,
not an integrity check or a complete CD/track audit.
The existing [Win16 preparation note](civilization-2-win16-tier-a-preparation-20261202.md)
already distinguishes incomplete files and unknown gameplay from MGE.
This intake does not claim that absent bytes are safely offloaded: no
offload custody/restore verification was performed. No missing tracks,
retail package or mixed installer/music archive may be fetched under this
task. A historical recipe is not current acquisition authority.

No game, browser, native guest, API, Boat, download or performance runtime
was launched. Historical gameplay in existing per-game notes applies only
to its named edition, module and route; it is not transferred to these
records. Current exact-edition gameplay is untested for all twelve here.
The canonical app registry, compiler, frontend and generated DOS manifests
are unchanged. Verification is static catalog parsing, exact-title/unique-ID
coverage, manual/no-launch boundaries, and existing inventory/list checks.

Evidence: local `scratch/runs/OWNER1089-corpus-1996-20261231/`, with the
catalog diff, original-image/title hashes, focused checks, file-presence
observations and final `result.json`. No box was created; box ID, state,
expiry and stop receipt are null.

# Colin McRae Rally demo (Codemasters, 1998)

`lib/apps.js` id **`colin_mcrae_rally_demo`** (localhost-only), exe
`test/binaries/win98-games-a-d/ColinMcrae-Rally1-Demo/SETUP/GAME.EXE` with
`QMIXER.DLL` (QSound). Direct3D; runs on the software rasterizer headless.
The CD demo runs from its `SETUP\` directory; `SETUPDIR\` and the cabs are the
installer and are not mounted. Manifest: `node tools/gen-win98-games-a-d-manifests.js`.

## Data path: CDPath, not the working directory

The game builds every data path from `HKLM\SOFTWARE\Codemasters\Rally\1.00`
`CDPath` (+ `\game\...`), which its setup writes, falling back to the
compiled-in `"Q:\Game"` (four copies in `.data`, e.g. `0x52bcf0`). With no
`Q:` the VFS answered `Q:\Game\language\english.txt` and
`Q:\Game\setrep\language\english.txt` by **basename**, with the first
`english.txt` it had (`c:\demo\english.txt`, 0x13f4 bytes). Every in-game string
table was therefore the DEMO one and indexes landed on the wrong strings:
"NETWORK (HOST): CORRIGIN", "PLAYER 1" as "E 1", labels that looked clipped.
`--trace-fs` shows it directly: the `[FS] ReadFile ... path=` names the file
actually served. The registry entry seeds `CDPath=C:` and `Language=ENGLISH`
(other values the key holds: `Hardware`).

## Route

```sh
node test/run.js --app=colin_mcrae_rally_demo --quiet-api --batch-size=50000 --max-batches=4460 \
  --input='600:keydown:13,604:keyup:13,2750:keydown:39,2754:keyup:39,2770:keydown:13,2774:keyup:13,4000:keydown:38,4400:keyup:38' \
  --no-close --png=/tmp/cmr.png
```

Options -> OK (Enter) -> loading -> service-area setup (~2700): the bottom bar
is VIEW STAGES / CONTINUE / RESET (arrows select); CONTINUE loads Australia
stage 2 (Corrigin, ~3000-3900) and the stage clock starts. Up accelerates,
Left/Right steer; keyboard is DirectInput.

## Leads

- A basename fallback for a path on a drive that does not exist is how this
  stayed silent; a game that probes a CD drive letter can be handed an
  unrelated file of the same name.
- QMixer audio and the browser are not checked.

## 2026-12-13: browser assignment 5240 stopped at media recovery

The registered `SETUP/` tree currently contains directories but **zero files**:
`GAME.EXE`, `QMIXER.DLL`, `.wine-assembly-browser.json`, and all game data are
absent. The scoped manifest check
`node tools/gen-win98-games-a-d-manifests.js --only=colin_mcrae_rally_demo --check`
fails before execution because `GAME.EXE` is missing. This is a missing fixture,
not evidence of an emulator regression. No browser, authored input qualification,
original game, or post-fix run was launched; browser driving and QMixer remain
unchecked. The historical CLI route above is not a current browser result.

Recovery provenance is the A–D archive documented in
`test/binaries/SOURCES.md`: [Internet Archive metadata](https://archive.org/metadata/win-98-games-a-d.-7z)
still reports `Win98_Games-A-D.7z`, **7,169,873,753 bytes**, SHA-1
`c53417bcc617790d9671ec385c49ee6f018846c9`, MD5
`7610b389f075be9f4ea8b521157e87d2`, matching the recorded September acquisition.
This verifies the metadata agreement, not freshly downloaded archive bytes.
No retained archive or alternate local Colin I payload was found in the checked
local locations. Available home space was about 5.7 GB; fetching the complete
archive would violate the required 1.5 GB reserve even before extraction.
The historical publisher URL `https://www.codemasters.com/rally/cmritalp.exe`
and the unverified English filename guess `cmrenglp.exe` both redirect to EA's
Codemasters HTML page, not a PE package. Neither establishes an exact recoverable
replacement for this registered CD-demo closure. No new license was accepted.

The precise laptop-sync request is the **complete original**
`test/binaries/win98-games-a-d/ColinMcrae-Rally1-Demo/SETUP/` tree: `GAME.EXE`,
`QMIXER.DLL`, `GAME/`, `DEMO/`, `INI/`, `SAVE/` and its other original loose files;
include the retained `.wine-assembly-browser.json` if available. Preserve paths
and bytes, and supply per-file SHA-256 values from that source. Per-file hashes
are currently unknown; the archive hashes above are the known provenance pins.
The existing generator excludes `SETUPDIR/` and can regenerate only this app's
manifest after recovery. Installer cabinets are not a substitute for the
registered runnable tree, and Colin McRae Rally 3 is a different package.

Evidence: `scratch/runs/colin-mcrae-browser-first-driving-blocker-20261213T5240/`.
No production/configuration changes, tested module identity, current gameplay
claim, Windows/CI parity claim, or Stop/render/audio acknowledgement arose from
this preflight. Those acknowledgements and box lifecycle fields remain null.
Shared main has unrelated unpublished WIP; this note makes no clean published
build identity claim. Resume the browser task only as a fresh authorized scope
after the exact media closure is restored and verified.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses the reviewed gameplay frame. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.

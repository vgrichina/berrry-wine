# Original Civ II Win16 tutorial entry, 2026-12-02

**Shortest supported entry to try: main menu → Load a Game → `TUTORIAL.SAV`.**
Use the saved-game loader, not Begin Scenario. This is a static, original-file
route identification, **not an executed load or a gameplay claim**. The precise
remaining fact is which screen/prompts this save produces in the current emulator
and whether a controllable city/unit appears. No game, browser, native guest,
build, download or worker was run for this investigation.

Evidence: `scratch/runs/20261202-civ2-win16-tutorial-entry-static/`.
`originals.json` pins all 25 inspected originals by exact path, size and SHA-256;
`text-excerpts.txt` preserves selected numbered passages. Original resources and
bounded code references were inspected solely to identify what the emulator must
support for this Windows 98 guest, not for security research.

## Established sources and current observation

Original paths below are relative to
`test/binaries/candidates/civilization-2-win16/cd/CIV2/`.

| Source | What it establishes |
| --- | --- |
| [GAME.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/GAME.TXT:9), `@MAINMENU`, lines 9–20 | Start a New Game; Start on Premade World; Customize World; Begin Scenario; Load a Game; Hall of Fame; Credits. No tutorial entry here. |
| [LABELS.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/LABELS.TXT:255), lines 255–257, 432–434 | Separate Save Files / Select Game To Load and Scenario Files / Select Scenario To Load labels. |
| [TUTORIAL.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/TUTORIAL.TXT:9), `@FIRSTMOVE`, `@BUILDCITY`, `@FIRSTPRODUCT`, lines 9–39 | In-game advice: find a suitable site; Orders → Build New City or `b`; then city production and CHANGE. These messages do not specify loading TUTORIAL.SAV and do not prove a particular save/map triggered them. |
| [GAME.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/GAME.TXT:290), `@GAMEOPTIONS`, lines 290–305; [MENU.TXT](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/MENU.TXT:9), lines 9–18 | Game → Game Options (`Ctrl+O`) contains “Tutorial help.” This is a game option, not a separate startup menu. |
| [README.ENG](../../test/binaries/candidates/civilization-2-win16/cd/CIV2/README.ENG:1) | Installation/readme, not a tutorial walkthrough. Local `PEDIA/*.PDF` are Civilopedia text data, not a PDF user manual; the bounded English tutorial/load search supplied no startup walkthrough. No standalone manual/help walkthrough was found in the candidate filenames. |

The [already executed current route](civ2-win16-current-tutorial-start-20261202.md)
observed main menu at 1130 and **Select Size of World**, Normal (50x80), at
1210 after Start a New Game. It observed no tutorial map, city or unit.
Those observations are attributed to that earlier run; no captures were copied
or independently re-executed here. The [350-file recovery](civ2-win16-fixture-recovery-path-20261202.md)
is already complete and was not repeated.

## Bounded original executable evidence

`ne-resources.txt`: CIV2.EXE has no RT_MENU; its only RT_DIALOG is 400, an
empty-caption shell. The named popup/menu content is supplied by the text files;
there is no hidden tutorial menu in the executable's NE menu/dialog table.
This does not rule out programmatically generated UI elsewhere.

`static-metadata.json` and the small `*.asm.txt` excerpts identify original
NE segment:offsets (not runtime memory addresses):

- `5:4167` references DGROUP `0484`, `MAINMENU`; the seven-entry jump table at
  `5:4440` maps zero-based entry 3 (Begin Scenario) to `5:4325`, and entry 4
  (Load a Game) to `5:432e`.
- Load a Game calls `4:1985` with argument **0**. Begin Scenario calls
  `5:39c8`, which calls the same routine with argument **1**.
- At `4:199d–19ab`, argument 0 selects `4:00cd`, using DGROUP `0237`, `.SAV`;
  argument 1 selects `4:00ed`, using `023c`, `.SCN`. The shared routine builds
  the file selection and calls the common-dialog wrapper (`4:1b11 → 4:0000`);
  that wrapper calls COMMDLG GetOpenFileName (`4:009f`).
- `TUTORIAL.SAV` has the `CIVILIZE` header also present in ROME.SCN/WWII.SCN;
  its bounded header text includes Abe Lincoln. The save structure was **not**
  decoded into city counts, unit positions, year or tutorial flags. No literal
  TUTORIAL.SAV auto-load route was established; the executable's `TUTORIAL`
  string alone does not establish one.

Thus the supplied save and the ordinary saved-game menu are compatible at the
file-selection level. Successful parsing/restoration remains untested.

## Next gameplay recipe and stop conditions

1. In a separately authorized fresh route, reach the already observed main menu.
   If starting conceptually from world-size1210, choose its visible **Cancel**
   and inspect the resulting screen first; return-to-menu was not observed.
   The earlier process is closed and must not be contacted.
2. Select **Load a Game**. In **Select Game To Load**, select
   `TUTORIAL.SAV` from the directory containing CIV2.EXE. Host path:
   `test/binaries/candidates/civilization-2-win16/cd/CIV2/TUTORIAL.SAV`.
   Use the observed file picker; no guessed guest absolute path, click position,
   input count or batch schedule is prescribed.
3. Inspect each resulting prompt. `GAME.TXT @LOADOK` (158–163) supplies a
   difficulty/leader/date confirmation; load error blocks are at 143–156.
   Their exact appearance/order for this save is unknown. A loader confirmation
   still does not establish playable state.
4. Once a map and active unit/city are actually visible, inspect them. If a
   Settler and suitable site are present, dismiss any visible advice and use
   **Orders → Build New City** (`b`), as TUTORIAL.TXT documents. Observe
   **What Shall We Name This City?** (`GAME.TXT @NAMECITY`, 649–653), accept a
   visible name, then verify the city exists and an ordinary unit/turn consequence.
   If a city already exists, inspect it instead of assuming a founding step.
   Historical `cmd keypress:98` is only a character-delivery recipe; sixteen
   blind Enters and historical Rome captures do not prove this save's state.

Retain the complete restored fixture and existing `civ2_win16` registry staging:
RULES/GAME/MENU/LABELS/TUTORIAL text, MODULES.DB, WinG and artwork modules
(including TILES), plus the declared graphics/disc data. No minimal dependency
closure is claimed. Tutorial advice uses TUTORIAL.TXT and its option; the
historical “good site” prompt alone cannot identify TUTORIAL.SAV. The optional
Indeo decoder is handled by the existing registry; this task changes nothing.

Alternative supported scenario entry is **Begin Scenario → ROME.SCN** (or
WWII.SCN). Each has a same-stem `@SCENARIO` text description: ancient
Mediterranean conflict / June 1940 respectively. `GAME.TXT @SCENARIOLOADED`
(4197–4202) supplies scenario name, advance cost and length. Additional scenario
difficulty/tribe prompts and the first controllable position remain untested;
neither scenario is named Tutorial.

If the save cannot load, the ordinary new-game resource choices are World Size
(Small/Normal/Large), Difficulty (Chieftain easiest), Competition (7…3),
Barbarians (Villages Only…Raging Hordes), Standard Rules, Gender, Tribe and Name
(`GAME.TXT`, 165–262). Beyond the observed world-size screen, their exact current
transition order/defaults have not been qualified. Prefer the supported save
entry above; do not turn this resource list into a blind setup script.

Primary identity pins: CIV2.EXE SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`;
TUTORIAL.SAV (69,749 bytes)
`21b36d9a00aaf1941b124130ffd7225984d2d77a53e36d0a8e25c3c88557cc49`;
TUTORIAL.TXT `4e126db8587d08895222569f265955ee979a578d3f4a126bef5fdcd900838aea`.
These are local identity pins, not external authenticity claims. Validation was
static resource/branch inspection and hash readback only. No runtime/performance
result or emulator defect is asserted. No test box: ID/state/expiry/create/delete/
stop receipt all null. Evidence `result.json` is written last after publication.

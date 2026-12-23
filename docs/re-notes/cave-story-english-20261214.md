# Cave Story (English, Aeon Genesis), 2026-12-14

App `cave_story_en`, "Cave Story (English)", in `LOCAL_CANDIDATE_APPS` only
(registered in d2d203929). Evidence: `scratch/runs/20261214T2445Z-cave-en/`.

2026-12-23: [earned lower-barricade continuation to Gunsmith and Polar Star](cave-story-barricade-gunsmith-20261223.md)
exact-verified the requested HP2 seed, crossed the second wall, earned the weapon,
proved enemy HP loss after firing and nonzero original generated PCM, then used
original pause-menu Quit alive. A safe armed Gunsmith checkpoint is retained;
its new-save exact verification and live browser audio playback remain open.

## What it is

cavestory.org's pre-patched English build, `cavestoryen.zip`: Pixel's
1.0.0.6 freeware with Aeon Genesis's translated scripts and graphics.
Provenance, hashes and terms are in `test/binaries/SOURCES.md`
("Cave Story, English"); the fixture is `test/binaries/candidates/cave-story-en/`
and is recreated with `node tools/fetch-candidate-corpus.js --id=cave-story-en`
(SHA-1 pinned in `test/candidate-corpus/manifest.json`, which also writes
`.wine-assembly-browser.json` for the `CaveStory/` tree).

Differences from the Japanese `cave_story` fixture that matter here:

- `Doukutsu.exe` is a different build (SHA-256 `fa18379f…`, dated 2005-06-27,
  same size 1,478,656 bytes). Same engine, same keys (arrows, Z jump/OK,
  X fire/cancel), same 800x600 window.
- The zip ships a `Config.dat` that names **Courier New** as the text font
  (the Readme asks for it), so the registry entry does **not** set
  `ansiCodePage: 932`; the CP932 font subset is not mounted.
- Extra files `OrgView.exe` and `Manual/Thumbs.db` are in the tree and in the
  manifest; only `Doukutsu.exe` is ever run.

## Headless (CLI)

`node test/test-cave-story-candidate.js --app=cave_story_en` (the Japanese
gate, now parameterised by app) passes: title (12 colours), first playable room (Start
Point, 30 colours), right+jump moves the player (1,907 changed pixels), exit 0.
Frames from `headless/cave-en-shots.js` (all in `headless/shots/`, the
chosen ones copied to `headless/`): `title.png` (English
"Cave Story / New / Load / Version 1.0.0.6"), `dialogue-en.png` (the opening
transmission "Sue? / You there? / It's me." in Courier New), and
`gameplay-b.png` (Start Point, health 3). No UNIMPLEMENTED or crash markers.
`node test/test-cli-candidate-corpus.js --id=cave-story-en,cave-story`: both
READY.

## Browser (headful Chrome, Threads)

M1 laptop, Chrome 158 headful, Threads mode, crossOriginIsolated,
`--mute-audio`, worktree build of 6f13283c5 plus this registration
(d2d203929 before its rebase), dev
server `:8197 --isolate`. Same method as the 2026-12-14 fps sweep
(`scratch/runs/20261214T2040Z-fps-sweep/`): `tools/web-hold.js` samples
every 2 s, input through the hub with that run's `scripts/play.js`, medians
over 2 s intervals with its `scripts/summ.js`.

The page opens on "Studio Pixel presents", Z reaches the English title,
New starts the opening transmission ("Connecting to network... / Logged
on. / Executing chat algorithm.", `browser/dlg-07.png`), and the dialogue
runs into Start Point (`browser/room2.png`). Then 60 s of play (hold
right/left with Z jumps, `browser/play.json`):

| Build | fps median | fps p10 | guest ms/present | load1 during play |
|---|---|---|---|---|
| `cave_story_en` (this run) | 50.0 | 48.6 | 5.57 | 12.8-15.4 |
| `cave_story` (Japanese, fps sweep) | 49.5 | 49.05 | 2.97 | 3.1-3.7 |

Cave Story steps its game once per presented frame at a native 50 fps, so
50 presents/s is full game speed; the English build is at full speed like the
Japanese one. The run started at load 6.2 (wait-quiet: two polls < 10) but
other agents' builds pushed the 1-min load to 13-15 during play, which is why
guest ms/present is higher than the Japanese row; frame rate and game speed
are unaffected. Page console: only the same 404s the Japanese run logs.

Do not chain `t90` (keydown+keyup in one hub POST) to advance text: the
game polls key state once per frame and misses most of them; press, wait
~150 ms, release.

Re-check on origin/main f92e02367 (run 20261215-browser-pass): Z on the
title went to "From somewhere, a transmission..." in English, 40 s of Z
reached Start Point, and 50 s of play ran at 49.5 / 49.05 fps (median / p10).
That is full speed, with guest 3.7 ms per present. Load was 17-23 during this
run because Spotlight was indexing new worktrees, and the frame rate held
anyway.

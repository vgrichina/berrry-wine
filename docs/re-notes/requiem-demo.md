# Requiem: Avenging Angel (demo)

Cyclone Studios / 3DO, 1999, Direct3D first-person shooter. Candidate
`requiem-demo`, app `requiem_demo`, local only.

## Source and layout

- archive.org `RequiemAvengingAngel`, `reqdemo.exe` (33,610,789 bytes, sha1
  c39e826665850f038fa8dec8961cb0a5b3eb9653), an InstallShield 5
  self-extractor. 7z opens it to `data1.hdr` plus `data1..data5.cab`, one file
  group, "Critical Files" (659 files).
- `unshield` 1.5 fails two files that span volumes, `Art\HW\ReqArt3D.art`
  (4.3 MB, the hardware art) and `maps\demopp3.jam`, and exits 1.
  `tools/is5-extract.js` joins the volumes and extracts all 659. The fetcher
  now falls back to is5-extract when unshield fails, not only when unshield is
  missing.
- The tree is copied to `installed/requiem` (guest `c:\requiem`).
  `Requiem.exe` is a launcher: it reads the "current hardware configuration"
  from the registry (written by `Config.exe`) and starts `ReqDemo_D3D.exe`,
  `ReqDemo_3Dfx.exe` or `ReqDemo_SW.exe`. The app runs `ReqDemo_D3D.exe`
  directly. No registry and no config needed.
- Miles (`mss32.dll`) and `Atl.dll` sit beside it.

## Route (headless, `--batch-size=100000`)

- About batch 200: the title screen (3DO legal text). It idles in a
  `PeekMessage`/`timeGetTime`/`IsLost` loop, about 40k API calls per batch;
  that is the wait, not a hang.
- Click 320,240: main menu (single Player 430,102; options; info; quit).
- single Player: Load Game / New Game (New Game about 300,345), with a
  difficulty drop-down (Purgatory).
- New Game: a scrolling text briefing. Once the text has scrolled off it
  shows a grid of "P" glyphs and waits. Click 320,240 to start the level.
  Don't press Enter: in this game Enter opens the console, which swallows the
  keys.
- About batch 2600: gameplay in the sewer (combat shotgun, 60 shells).
- Verified headless: Up walks forward (into the water, health falls), Left
  turns, Left Ctrl fires (shells 60 -> 57 per shot, 27 after a hold).

## Controls (Readme.txt default keymap)

Arrows forward/back and rotate, S/F sidestep, Space jump, C crouch, Left Ctrl
or left mouse fire, right mouse bound power, Tab talk/activate, W/Q cycle
weapons, 1-7 weapons, A angelic powers menu, F1 journal, F5/F6 quick
save/load, Enter console, Esc menu. The touch layout uses these keys; menus
take ordinary taps.

Browser 844x390: taps reach gameplay, the dpad walks forward (a tutorial hint
fires), Fire shoots (shells 60 -> 54).

## Not checked

Audio (Miles), the 3Dfx and software renderers, mouse look, angelic powers.

## 2026-12-10: DirectX version check

`ReqDemo_D3D.exe` around 0x464640-0x4647c8 reads HKLM\Software\Microsoft\DirectX
`Version` and strstr's it against "4.07"/"4.7" down to "4.03"/"4.3"; anything
else (including the 9.0c default "4.09.00.0904") reads as "Sorry, DirectX 6 or
later is required." lib/apps.js gives it `Version` "4.07.00.0700" via
`startupRegistry` (bbfafec74); it then reaches its title screen. Evidence `scratch/runs/20261210T0630Z-corpus-fixes/`.

## 2026-12-12: browser level-loading texture rejection

Fresh Chrome, the registered `requiem_demo`, original `ReqDemo_D3D.exe`,
ordinary Single Player / New Game / default Purgatory, full scrolling briefing
and a center click reached a main guest Worker `unreachable` during level
loading on published main `cce689c72`. The existing DirectX registry setting
above was preserved. No launcher, installer execution or configuration change
was needed.

Built-in API tracing and an emulator exception stack identified
`IDirect3DDevice3_DrawPrimitive` -> `$d3g_draw` -> `$d3g_decline`, texture-upload
reason 1. The device had color keying enabled and linear mip filtering selected;
state 144 was untouched. The renderer rejected that combination before checking
whether the texture actually supplied more than one image.

The generic `$d3g_texture` fix applies the unresolved keyed inter-level filtering
guard after enumerating the validated images. A single image uses the existing
base-image filtering/key rejection path; actual multi-image chains with state
144 FALSE or untouched retain their rejection. This does not establish a Windows
default for state 144 or resolve its multi-level filtering contract.

`test/test-d3dim-keyed-single-level-mip-filter.js` uses real surface/state/draw
handlers through test exports, actual shared process storage, TIDs 1..16 and
guarded inputs/outputs. The unchanged core accepts MIP NONE but traps on the
same single-image keyed texture with MIP POINT. The changed core passes all 96
keyed/opaque pixel observations with NONE, POINT and LINEAR. This is a handler
fixture, not a guest x86 COM ABI or Windows parity test. The existing keyed mip
chain regression also passes, including the retained FALSE-mode rejection.

With only that renderer change, the original repeated the ordinary route and
reached the textured sewer world, crosshair, weapon and health/ammunition HUD.
Stopped there with **no gameplay keys, turn, walking or firing**: this run took
the blocker-fix route. Default Worker execution, audio, deadline clock and
renderer settings remained enabled. Software execution was the browser's
automatic fallback; no backend was forced. AudioContext was running at 22050 Hz;
sound quality and full Windows parity were not evaluated.

Evidence: `scratch/runs/requiem-current-browser-runtime-blocker-fix-20261212T3856/`.
Baseline module SHA-256 `96523c8d7644aa4f84a130f36cfabd2176e64aaa967c9b546696cbdf7dd67d9b`;
candidate `85dfdad5849dfdc52008f6047286cd0bd48ff795675e496fe470a624cadf4d83`.
All 659 originals and the browser manifest were hash-checked after running.
Recovery from the exact source archive was extraction only, not native installer
acceptance. Readme publisher/copyright caveats apply; media remains local only.
Earlier failed scopes and fixture preflight/control failures are retained:
the first supervisor received an unexplained SIGTERM (guest memory release
unproven); later baseline traps and the successful candidate acknowledged memory
release and closed their browsers. A local candidate observation formatter
failed on a null renderer-status result after saving the valid world observation
and screenshot; the game did not fail. No closed endpoint was contacted again.

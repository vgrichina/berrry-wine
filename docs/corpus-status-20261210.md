# Corpus status, 2026-12-10

This is a startup sweep of every app in `lib/apps.js`: 381 registry ids. Each
app was run headless for 60 s. The goal is to see which apps work today and
to pick the next compatibility fixes from measured failures, not from
remembered ones.

- **Evidence:** `scratch/runs/20261210T0225Z-corpus-sweep/` (local, not in git).
  - `summary.json` and `summary.md` hold the full per-app table.
  - `keep/` and `gl/keep/` hold each run's log and exit PNG.
  - `sheets/` holds the contact sheets.
  - `probes/` holds the API traces behind the cause analysis.
- **Build:** origin/main `9ccede020`, wasm sha256 `bd223f3e…6ce7`, on box
  `bx_3c5zy4sb` (x86-64, 4 vCPU, Node v24.22.1).

## Method

- **Sweep tool:** `node tools/crash-sweep.js --seconds=60 --stuck-after=0 --jobs=3 --keep=DIR`.
  Every app ran in coop mode (`--no-threads`). It used the default service
  clock and no input: startup only, so no app's gameplay was tested.
- **Headless GL rerun:** the 40 apps that ended on a blank frame, an error
  dialog or a D3D crash were run again with `--headless-gl` (`DISPLAY=:0`).
  Without it, `run.js` has no D3D8/9 executor and `CreateDevice` fails by
  design, so most "DirectX error" dialogs in the coop pass came from the
  environment. Where an app was rerun, its GL result replaces the coop result.
- **File staging:** files were staged on the box with `tools/app-files-feed.js list`,
  copied with `rsync -aL` and sent app by app. Apps with files absent on the
  laptop itself are listed as MISSING-FILES.
- **Classification:** the signature comes from crash-sweep (unimpl / trap /
  error / exit / ok). Every class was then **reviewed by eye** on contact
  sheets (`tools/app-contact-sheet.js`).
  - crash-sweep's blank detector (≤8 colours at 5 bits) wrongly flags dark or
    sparse frames: the DirectX SDK samples, the GameMaker 5 titles, snood and
    the screensavers. Those were corrected to OK-visible.
  - Apps whose frame stops on a modal error box were moved to BLOCKED-DIALOG.

Tool changes made for this sweep:

- `crash-sweep.js --keep=DIR` keeps each run's log and exit PNG.
- `app-files-feed.js list` prints the per-app file closure, adding the DLLs
  next to the exe, for an rsync list.

## Counts

| class | apps | meaning |
|---|---|---|
| OK-visible | 323 | draws a real frame at 60 s (title, menu, window or gameplay) |
| OK-child | 3 | Inno Setup installers. The child `.tmp` process opens its SelectLanguageForm; the exit PNG only shows the parent |
| OK-expected-exit | 1 | `write` (ShellExecutes wordpad.exe and exits) |
| BLOCKED-DIALOG | 15 | stops on a fatal or blocking error box |
| CRASH | 11 | unimplemented API, trap or harness error |
| STALL | 5 | black or white frame, or a broken window, with no error |
| EXIT | 3 | exits 0 with no frame |
| EXIT-VISIBLE | 1 | moorhuhn_3: shows its title, then exits 0 at about 16 s |
| N/A | 1 | `screensavers` (a watApp entry, which `run.js` has no exe path for) |
| MISSING-FILES | 18 | files absent on the laptop too, so not runnable |

Of the 363 apps that could run, 327 (90%) reach a visible frame without an
error. 36 do not.

## Ranked causes

"Apps" counts only the apps this cause blocks at startup.

| # | cause | apps | fix size | notes |
|---|---|---|---|---|
| 1 | **DirectX version registry key absent** (`HKLM\SOFTWARE\Microsoft\DirectX` `Version`/`InstalledVersion`) | 4: descent3_demo, freespace_demo, requiem_demo, diablo2_demo_installer | S, needs a policy decision | Each app reads the key and shows "DirectX N required" or "Failed to retrieve DirectX version". Under `--headless-gl` all four draw their window first. `lib/storage.js` leaves the key out on purpose (58e90870a, `test/test-directx-registry-metadata.js`) unless an installer or the app's `startupRegistry` supplies it, as `pirates_2004` does. The fix is either four `startupRegistry` entries or a default key; the second needs sign-off on the policy. |
| 2 | **Black or blank frame, no error** | 4: zuma_deluxe, jazz2_demo, dark_reign2_demo, tachyon_demo | ? (one investigation each) | zuma_deluxe flips once in 60 s and stays black with `--clock=batch` and with GL too. It drew content in the 2026-10-06 sweep, so this is **likely a regression**. jazz2 flips about 1000 times but stays black. dark_reign2 and tachyon stay white under GL. |
| 3 | **PIT binary mode 4** (`control 0xb8`) unimplemented | 2: i76_arsenal_demo, battlezone_demo | S (~40 lines + test) | `createPolledPIT` in `lib/host-imports.js` only does modes 2 and 6. A tested mode-4 patch exists only in notes (`docs/re-notes/battlezone-demo.md`, 2026-12-01; run `20261201-pit-binary-mode4-battlezone`). The patch itself was never committed and is lost. |
| 4 | **Shared-heap authority** | 2: dungeon_siege_demo, windows_installer_20 | M | dungeon_siege: `ESHAREDHEAP_LINEAR_ACCESS` from `$g2w_slow` ← `$resolve_image_export` ← `$handle_GetProcAddress`. windows_installer_20: `ESHAREDHEAP_ACCESS` in child `msiinst.exe`. Both errors come from the shared-heap authority work (2ef390475, 2026-11-21), so this is possibly a regression from it; not bisected. |
| 5 | **MCI `cdaudio` open fails** with 0x107 (MCIERR_INVALID_DEVICE_NAME) | 2: messiah_demo, outwars_trial | M | Both apps treat a failed CD-audio open as fatal: "Error opening MCI Device", "Another program has the CDAUDIO device locked". A cdaudio device that opens and reports no audio tracks would satisfy both. |
| 6 | UT2003 D3D9 path | 2: ut2003_demo, ut2003_demo_server | M–L | Coop: "missing vertex input v3" and "allocation budget exceeded". GL: `RuntimeError: unreachable` at about 65k API calls. |
| 7 | DirectInput `Acquire` returns DIERR_OTHERAPPHASPRIO | 1: asghan_demo | S–M | The app sets FOREGROUND\|EXCLUSIVE on its main hwnd, then `Acquire` fails twice. `$handle_IDirectInputDevice_Acquire` compares against `host_foreground_window`, which headless never sets for this window. It draws, then shows "acquire Keyboard error". |
| 8 | `LoadLibraryA("RICHED32.DLL")` returns 0 | 1: winarc | S–M | OWL raises "Failure in Common Control DLL". |

Single-app crashes and blocks:

| app | class | cause | fix size |
|---|---|---|---|
| anachronox_demo | CRASH | `unimpl:_AIL_set_redist_directory@4` (Miles) | S |
| comanche_gold_demo | CRASH | Harness: the app has `startupClock` but no `cliTickMsPerBatch`, and the default service clock refuses it ("Scripted clock mappings require --clock=batch"). It runs with `--clock=batch`; the default-clock choice in `test/run.js` should honour `startupClock`. | S |
| daytona_usa_deluxe_demo | CRASH | wasm "operation does not support unaligned accesses" in `$page_watch_write_one` ← `$gs32` ← `$th_unary_m32` | S–M |
| kkrieger_beta | CRASH | PE loader rejects the kkrunchy-packed headers (`load_pe -6`) | M |
| explorer98 | CRASH | "DLL initializer did not return" (NE thunk gap, known since 2026-08) | L |
| mdk2_demo | BLOCKED-DIALOG | "Your video card appears to be configured incorrectly" (GL) | ? |
| nfs3_device_setup / nfs3_device_data | BLOCKED-DIALOG / EXIT | "Could not open 3D Data registry key"; data exits 0 | S–M |
| sanity_demo | BLOCKED-DIALOG | "Missing shell DLL cshell.dll" | ? |
| wep16_fujigolf | BLOCKED-DIALOG | "FUJIGOLF.DAT must be in the Windows directory" (file placement) | S |
| kodakimg | BLOCKED-DIALOG | "Image Admin control cannot be found" (known) | M |
| tour98 | BLOCKED-DIALOG | Discover.exe not found | S (manifest) |
| collapse_crunch | BLOCKED-DIALOG | needs an 800x600 desktop; the headless desktop is 640x480 (environment, not the emulator) | config |
| wordpad | STALL | main window collapses to a caption strip at top-left | M |
| icy_tower_installer, pocket_tanks_installer | EXIT | exit 0 at about 1.3 s (same in 2026-10) | ? |

## Compared with the 2026-08-15 blocker list

| 2026-08 blocker | apps then | now |
|---|---|---|
| 16-bit NE gap (FreeCell, Solitaire, Hearts, Minesweeper) | 4 | **fixed**: all NE builds (`freecell16`, `sol16`, `winmine16`, `mshearts16`, wep16_*) are OK-visible |
| Explorer 98 SHELL32 QT_Thunk | 1 | still CRASH, now at the DLL initializer |
| msvbvm60 absent (JigSawedME, Rodent2000) | 2 | **fixed**: `jigssawme`, `rodent2000` and both wep16 builds are OK-visible |
| D3DRM ProgressiveMesh (DX5 Viewer) | 1 | no DX5 Viewer id in the registry; D3DRM apps in the corpus are OK-visible |

## Caveats

- **Startup only.** These are 60 s runs with no input, so OK-visible means the
  app reaches a title, menu or window, not that it is playable.
- **No threaded runs.** Everything ran in coop mode. Apps that only fail under
  `--threads` would not show up here.
- **Under-reported D3D failures.** The coop pass has no D3D8/9 executor, so D3D
  apps that ended on OK-visible frames in coop were not rerun under GL.
  Failures that need GL to show up are under-reported.
- **Benign dialogs count as OK-visible.** These apps sit on an informational or
  first-run dialog and were classified OK-visible: carmageddon_tdr2000, cmr2,
  crusaders_mm, mcm, midtown_madness, hypertrm (modem), simcity2000_net
  (256-colour warning), serious_sam (first run), drakan (beta), and the
  fourstones, peaks and funtris about boxes.
- **MISSING-FILES (18).** madbomber, gltron, hock_a_loogie, redline_demo,
  rune_demo, kknd_xtreme_demo, barrage_105, ltris_128, lbreakout2_251,
  outlaws_demo, tuxracer_original_061a, airstrike_pre6a, penguin_command_1611,
  supertux_013, nwn_demo, stronghold_crusader_demo, avp2_demo, alice_demo.
  Their files are not on the laptop, probably since the 2026-12-01 ops-box
  data loss.
- **GTA III was not swept.** It has no registry id.

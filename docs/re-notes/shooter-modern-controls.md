# Shooter modern controls (2026-12-14)

Every shooter starts with WASD, mouse look on (no invert), LMB fire, RMB alt-fire or use, Space jump, Ctrl/C crouch, E use and R reload where the game has them. Each game gets a first-launch config file, `lib/<game>-modern-controls.ini`. It is the game's own default file with only the bindings and mouse settings changed. The `.ini` extension is there because the deploy only ships `.ini/.txt` from `lib/`. Each entry mounts it over the config path the game reads, and `persistFiles` keeps the copy the game rewrites. Evidence: `scratch/runs/20261215T0100Z-wasd/`.

Config read paths, confirmed with `--trace-fs` unless noted:

| app | file mounted | proof |
|---|---|---|
| deus_ex_demo | `User.ini` + `System\User.ini` (also DefUser) | `User.ini` opened 3x |
| ut348_demo | `User.ini`, `System\User.ini`, DefUser.ini both | `User.ini` opened 3x |
| ut2003_demo / ut2004_demo | `system\user.ini` + `defuser.ini` | read, then rewritten |
| unreal_special_demo | `system\unreal.ini` (SE has no User.ini) | read through `GetPrivateProfileStringA`, so `--trace-fs` shows only a write-open. W moves forward (see below) |
| kingpin_demo | `main\config.cfg` | opened |
| sin_demo | `base\players\blade\config.cfg` | SiN keeps config.cfg **per player name**, so `base\config.cfg` is never read |
| sof_demo | `user\config.cfg` (userdir searched before pak0's 2-byte CONFIG.CFG) | `./user/CONFIG.CFG` opened |
| shogo / blood2 / diehard | the game's `autoexec.cfg` (LithTech reads it, writes it on clean exit) | opened. Blood2 dropped its `-config defaults.cfg` arg |
| serious_sam_demo | `Controls\00-Default.ctl` **and** `Controls0.ctl` | a fresh profile reads 00-Default and then rewrites Controls0 with CREATE_ALWAYS, so mounting only Controls0 is useless |
| thief2_demo | `c:\user.bnd` | read after DARK.BND |
| system_shock2_demo | `c:\shock\user.bnd` | read after SHOCK.BND |
| halflife_uplink | `valve\config.cfg` + `valve\autoexec.cfg` = `exec config.cfg` | valve.rc runs autoexec.cfg but never config.cfg. hw.dll names config.cfg only to write it. Not traced: the engine did not start in 120 s on a loaded laptop |

Unreal SE headless proof: in the 2026-10-01 route, click OK on Initial Configuration at (316,276) at batch 40, then hold W (VK 0x57, DI and window) at 1550. At 1700 the view is up against the wall with "YOU GOT A FLARE" (`ue-before.png` / `ue-wheld.png`). The shipped unreal.ini binds nothing to W.

Already modern, so unchanged: quake2/quake3/hexen2/heretic2 (earlier configs), alien_shooter, crimsonland. Left alone: alice_demo (manifest not local), hitman_glide_demo (Hitman.cfg ships empty), requiem_demo (binary config), nolf_demo / delta_force_demo / avp_marine_demo (no local files), turok2_demo / giants_demo (blocked).

## Browser check (2026-12-14, headful Chrome, Threads, load 3-7)

Run `scratch/runs/20261215-browser-pass/` (`scripts/wasd.sh`): in gameplay, present-canvas shots before and after holding W 1.5 s, A 1 s, `relmousemove 400:0` and `0:-150`, then 45 s of WASD play.

| app | W / A move | mouse look (yaw, pitch up) | config proof | fps median / p10 |
|---|---|---|---|---|
| quake2_demo (`map demo1`) | yes | yes / yes | console: `bind w` = +forward, `bind mouse1` = +attack, freelook 1 | 63.8 / 59.1 |
| halflife_uplink (New game, Easy) | yes | yes / yes (no invert) | movement | 61.0 / 38.6 |
| deus_ex_demo (Training) | yes | yes / yes | movement | 47.1 / 36.0 |
| ut348_demo (DM-MorpheusDEMO) | yes | yes / yes | movement | 29.5-35.0 / 19.5-27.6 (OpenGL, 3 holds) |
| kingpin_demo (`map sr1`) | yes | yes | movement | 77.6 / 76.7 |
| serious_sam_demo (Karnak) | yes | yes | movement | 2.9 / 2.4 (slow: main and a second thread saturated, no GPS bridge; old issue, see serious-sam.md) |

Notes: the demo map in Quake II is `demo1` (no `base1`). Serious Sam's NETRICSA Exit needs a window click at about (695,21) in hub coordinates; DI clicks do not close it.

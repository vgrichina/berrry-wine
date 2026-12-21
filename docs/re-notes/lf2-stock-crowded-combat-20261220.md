# LF2 original stock: six-fighter combat, native cadence and normal ESC

A fresh ordinary browser match used the complete original LF2 v1.9 stock
payload, one human and five CPUs. Three action windows averaged **30.223,
30.227 and 30.202 canonical DirectDraw presents/s**, matching the original
game's nominal 30 Hz pacing. Player movement, attacks, combat consequences,
nonzero generated audio and normal ESC exit passed. This is a shared-host
compatibility/cadence result, not fixed-work CPU performance or full Tier A
release acceptance. A current accepted perf-suite entry remains open.

Evidence: `scratch/runs/P1-lf2-stock-crowded-combat-20261220/`.
Guest input and read-only original-game inspection serve Windows 98 emulator
compatibility. No executable, data index, character state, clock or settings
were patched. The closed CopyRecord fold and failed recorder work stayed closed.

## Original payload and runtime

Published source was pinned at `a33e82643e02500ae9dcee409c6e2270b799c7f7`.
The compiled browser module was 2,938,135 bytes, SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
All 163 compiler inputs match the published source. The actual browser
compilation hash also matches. Five audited Node source reads and 118 served
source/module paths match; the source files still match published main at
postflight. All 518 installed media/metadata files verify unchanged.

The executable remains SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The actual mounted `data/data.txt` is **3,445 bytes**, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
There was no HTTP/bundle override, reduced roster, refetch or installed write.
The [stock preparation fix](lf2-stock-preparation-finish-20261220.md) was
already published; this run changes no maintained code.

All three emulator locks admitted the finite native scope at **18:16:37.841
UTC**, after MDK2 and Claw. Chrome was headless, 1280×900, default guest
Worker backend, original minimum desktop and ordinary window. Node was
24.18.1; startup/protocol bounds remained 15 seconds. Only the Chrome child's
`DBUS_SESSION_BUS_ADDRESS` was omitted. Emulator present cap stayed 0 and
the original frame-control DWORD `0x445968` stayed 1. F5 and in-game
Alt+Enter were not used.

## Six-fighter route and combat

The original title hover/click began stock loading. Four early Enter presses
occurred during loading and did not select the fight; those commands and
captures are retained. The next reviewed frame showed the actual VS menu.
Ordinary Enter selected VS and P3; the original join countdown then exposed
the computer-count dialog. Four Right presses changed its default 1 to 5.
Each CPU's random fighter and Independent team were confirmed normally.

`08-five-cpus.png` shows the exact roster: human **Dennis/P3**, CPUs **Firen,
Rudolf, Freeze, Davis and Henry**, all Independent, Difficult, random
background. Fight selected the stock Tai Hom Village arena.

The three measurement commands each issued 40 ordinary Enter down/up attack
pairs, 100 ms held and 100 ms released. The second additionally held Right;
the third held Left. The player visibly changes position, kicks and suffers
knockdowns. CPUs pursue, attack and produce fire, ice and thrown objects.
Twelve personally reviewed two-second probe images remain arena gameplay:
all six HUD health bars are nonempty in A/B; C starts with six and ends with
four. Firen and Henry's visible health bars empty during C. Some fighters are outside the camera or
temporarily blinking/occluded, so this is not a claim that six complete
sprites are simultaneously visible throughout. No numeric HP census was used.

The round continued normally after the measured windows. P3 later died.
The reviewed original Summary at **01:01** records:

| P3 statistic | Displayed result |
| --- | ---: |
| Kill | 0 |
| Attack | 320 |
| HP Lost | 710 |
| MP Usage / Picking | 0 / 0 |
| Status | Lose (Dead) |

Davis CPU won. This proves player attack consequence, not a player kill or
victory; these are original displayed round statistics, not independently
identified health fields. No restart, retry, cheat or imported progress was used.

## Canonical cadence

The original loop at `0x43929b` uses `timeGetTime`, gates on `0x445968`,
waits while elapsed time is at most 33 ms and advances the deadline by 33 ms
before update/present `0x4394f0`. The comparison is nominal native 30 Hz.
Only numeric DirectDraw slot 1 callbacks count. Equal slotless callbacks are
duplicates and excluded; each accepted count exactly matches the WinePerf
cumulative presentation-counter delta.

| Action window | Elapsed ms | Canonical presents | Presents/s | Full one-second bins |
| --- | ---: | ---: | ---: | --- |
| A: repeated attack | 8801.310 | 266 | 30.223 | 30–31 |
| B: Right + repeated attack | 8833.210 | 267 | 30.227 | 30–31 |
| C: Left + repeated attack | 8906.795 | 269 | 30.202 | 30–31 |

Each includes the cost of its scene-probe captures. Menus, loading, subsequent
pause/resume, the later player death and Summary are outside the windows.
Canonical interval p99 is **50.010 / 47.660 / 52.995 ms**; therefore an
uninterrupted 33 ms frame-time floor is not established. These are guest
presentation rates, not page rAF FPS or independently counted logical steps.
No quiet CPU median, optimization gain or hardware-display claim follows.

## Audio, Quit and cleanup

A paused sample returned a suspended audio context and zero PCM; it is retained.
After ordinary F1 resume, the running 44,100 Hz context generated peak
**0.25611955**, RMS **0.08747887**. This proves nonzero generated output,
without isolating individual effects from other game sound.

Ordinary ESC from Summary produced **guest exit 0**, process exited,
stopped=true, memory=null and guest Worker=false. The finish command verified
that state and closed the scope. Its controller reported closed-before-ACK
because finish deliberately breaks before writing a reply; no input was
replayed and that controller error is not hidden as an ACK pass.

Native and wrapper exited **0**, without signal, termination cause or leaks,
at **18:21:58.800 UTC**. All 27 tracked native PIDs and the queued launcher
are absent; the fresh browser profile is deleted and locks released. The
endpoint is retired. All 14 foreign P0 diffs remain byte-identical.

The optional Git-absent `build-info.js` request error is retained. The first
postflight checker incorrectly assumed HTML was in its JS/JSON/WAT metadata;
the corrected checker independently hashes pinned `index.html` and compares
its current Git blob. This was a verifier omission, not a game failure.
`verification.json`, `analysis.json`, `reviewed-images.json` and
`cleanup-proof.json` retain the checks. Only this note is published; no new
full-build or maintained regression pass is claimed. No benchmark box or
deployment was used. Full release and the current perf-suite entry remain open.

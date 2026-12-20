# LF2 registered v1.9 profile, current-main release check

Evidence: `scratch/runs/P1-lf2-current-release-20261220/`.
Fresh registered-profile movement, jump, player-inflicted damage, generated
audio and normal Quit pass. The accepted eight-second arena window averages
30.11 canonical presents/s, with a brief dip. Full Tier A release remains open.
This task checks ordinary Windows 98 emulator gameplay; guest input and
read-only executable inspection serve compatibility engineering.

## Exact profile

Registered app `little_fighter_2` uses the installer-produced v1.9 executable,
3,829,760 bytes, SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The prepared `data/data.txt` is **536 bytes**, SHA-256
`50ac07f9d1615771d5fc3e4eaec2b4938ae2e30ac4ce852420ef36074ff43bbc`.
It lists Template, Deep, and John, their included projectile dependencies,
weapon0, etc/broken_weapon, and **Tai_Hom_Village** (`bg/sys/thv/bg.dat`).
The background name is read from the actual data file; the arena visibly
contains the Plaza Hollywood skyline. An initial path-based Great Wall
assumption was wrong and is corrected on the board and in this note.
The manifest is 48,183 bytes, SHA-256
`9a2b1c390ef874578dd689015788dc9d29cc3898ddcdf0388671008d3d16bb28`.
`media.json` pins every prepared file. Original media was not changed.

This is the registered **reduced three-fighter compatibility profile**.
It is not the complete stock roster. The recovered authentic 3,445-byte
index in [installer provenance](lf2-installer-completion-stock-index-20261205.md)
was not mounted in this run and does not establish current stock acceptance.
The stock recovery used the same `41ee2d29…` game executable. The `f3432a45…`
executable hash in [stock combat](lf2-sustained-stock-combat-round-result-20261206.md)
identifies Node 24.18.1, not another LF2 build; the coordinator's task had
misread that provenance. The meaningful profile difference here is the index.
No current stock-profile runtime or stock-capacity claim follows.

## Published source and native timing

The run pins published main `9ac618a7fea425d9965398ee718441dfd3da0ae6`
through the existing Git source reader and serves browser source from Git.
All 163 compiler inputs match the retained published module
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
The 14 foreign tracked WIP files are excluded.

Read-only inspection of this exact executable finds the ordinary loop at
`0x43929b`: it samples imported `timeGetTime` (IAT `0x442178`), pumps messages, gates on
`[0x445968]`, waits while elapsed time is at most 33 ms, advances its running
deadline by 33 ms, then calls the update/present path at `0x4394f0`.
Elapsed time above 100 ms bounds catch-up. The shipped readme calls F5
“Turn off the frame control timer (Speed up)”; F5 is not used.
The comparison target is the game's nominal 30 Hz cadence, not browser rAF.

Existing default window, 1024×768 minimum desktop, and browser-fullscreen
mapping are preserved. No in-game Alt+Enter, guest patch, teleport,
recorder, CPU optimization, worker, remote box, or deployment is used.

## Fresh runtime and consequences

The ordinary registered desktop browser starts at 16:21:22 UTC, after the
existing Cave/Caesar/Claw queue, holding all three emulator locks. Chrome is
headless, 1280×900, default Worker backend, 100,000 configured blocks/slice,
emulator `presentCap=0`, native frame timer enabled (`[0x445968]=1`).
Chrome startup remains 15,000 ms; only `DBUS_SESSION_BUS_ADDRESS` is omitted
from its child environment. The compiled module hash matches the pinned module.

Title hover/click → VS → P3 random John, one CPU random Deep, independent
teams → native Fight enters Tai Hom Village. The attempted late P2 join did
not register; this is **one human and one CPU**, not three active fighters.
Right moves John and scrolls the arena (`07-move-held.png`); isolated Shift
visibly lifts him above his ground shadow (`08-jump-held.png`). CPU pursuit,
sword strikes, knockdown and falling player health are visible.

Holding Enter alone did not establish player damage: the first inspected
Summary records P3 Attack 0. A later round uses twenty balanced Enter pulses.
`19-attack-pulses.png` shows contact/knockdown; the ensuing inspected Summary
(`20-busy-melee.png`) reads:

| Player | Kill | Attack | HP Lost | MP Usage | Picking | Status |
|---|---:|---:|---:|---:|---:|---|
| Com / Deep | 1 | 601 | 20 | 300 | 1 | Win (Alive) |
| P3 / John | 0 | 20 | 601 | 0 | 0 | Lose (Dead) |

The displayed round time is 00:24. This proves player attack consequence,
not a player kill or victory. These are displayed round statistics, not
independently identified current-HP fields. An attempted difficulty change
did not take; the reviewed selection still says **Difficult**.

The running 44,100 Hz audio context produces nonzero analyser samples:
peak/RMS 0.00552352/0.00256603 and 0.01031485/0.00385799. This establishes
generated output; no audio recording or real-user input capture is involved.

## Arena cadence and its limits

The accepted final round is bracketed by `22-round-for-cadence.png` and
`23-gameplay-only-cadence.png`, both arena gameplay: CPU jumping/pursuit,
player contact and health loss, with no Summary or menu transition.
Holding Enter during this separate sample is not the earlier damage witness.

The existing `onGuestFrame` callback records **243 canonical DirectDraw slot-1
presents in 8.069740 seconds = 30.112494/s**. The unchanged WinePerf cumulative
counter advances by exactly 243. Another 243 slotless callbacks are duplicates
and excluded. Native timer remains enabled at both boundaries. This is guest
presentation cadence compared with nominal native 30 Hz, not page rAF FPS or
a separately instrumented logical-step count.

Eight approximately one-second bins range **26.89–32.48 presents/s**. Canonical
interval p10/median/p90 is **28.315/32.875/37.155 ms**, maximum **120.095 ms**.
Thus the mean matches nominal native cadence, but this short shared-host run
does not prove an uninterrupted 30 Hz floor or larger crowded fights.
Raw timestamps, counters and bins are in `analysis.json` and the measurement.

Measurement windows 11, 17 and 20 cross into selection/Summary and are excluded from busy
cadence acceptance; their measurements remain preserved. Window 14 remains
secondary only. No CPU median, quiet benchmark or new fixed-work entry is earned.
The existing `scratch/perf-suite/little_fighter_2/recipe.json` names historical
commit `daeb4075…` and module `08c54b76…`; it is not acceptance of this module.

## Quit, closure and remaining release gap

Ordinary **ESC** from gameplay exits guest/process 0, sets stopped, releases
memory and removes the guest Worker. The native supervisor and wrapper exit 0,
signal null, no leaks; all 31 checked processes are absent and the Chrome
profile is deleted. Closure at 16:27:03 UTC releases this scope's three locks.
The native sampled disk minimum is 12,083,953,664 bytes, above the 8 GiB guard.
No failed/UNKNOWN runtime or stale endpoint reuse occurred. An optional
Git-served `build-info.js` request fails because the file is absent in Git;
its error is retained and did not stop the guest.

The final audit checks all 7,691 pinned source entries against published HEAD,
118 served entries, the 163 compiler inputs, compiled module identity, all
518 media pins, and byte-unchanged foreign tracked WIP. The source-reader's
focused test passes. This documentation-only change requires no code build;
no maintained emulator source or original media was edited.

**Still open:** complete-stock roster/content acceptance (the actual index
has three fighters and one background), sustained crowded-scene cadence
without the observed dip, and a current-module fixed-work perf-suite entry.
The historical stock allocation refusal is provenance only; it is not a new
current-main capacity result. There is no registry expansion or unrelated
edge-case work. Box ID/state/expiry/stop receipt are all null.

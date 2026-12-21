# Cave Story English: earned two-ledge Polar Star and original enemy firing

The assigned route, weapon, original enemy interaction, nonzero audio and
normal Quit passed. This is a scoped compatibility result, not Tier A release
or performance acceptance. Evidence:
`scratch/runs/P1-cave-story-two-ledge-route-20261220/`.
Guest input and read-only original-game analysis serve Windows 98 emulator
compatibility engineering. All progress used original keys and scripts;
there was no teleport, guest-memory patch, fabricated weapon or Japanese
runtime substitution.

## Identity and controller bound

Published source pin was `b74f905f71c5b395650b3b70da4d8665e7552d7a`.
The existing maintained Git source reader and Git-backed server excluded
shared WIP. Canonical module SHA-256 was
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`;
all 163 compiler inputs match. Actual English `Doukutsu.exe` SHA-256 was
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`;
all 439 media files were checked before and after the run. There was no fetch,
media modification or source-tree snapshot.

Only the run-local controller changed. Before this original started, a delayed
fake driver proved its new 7,500 ms evaluate guard: a short operation finished
in 80 ms and an 8,500 ms operation rejected in 7,502 ms. The 500 ms margin
keeps the operation below the requested 8-second bound. Opening dialogue used
separately acknowledged existing Z commands; route loops had a 5,500 ms local
limit. Actual runtime audit contains **1,137 evaluate calls, maximum 5,599 ms,
zero over 8 seconds**. Chrome startup and protocol bounds stayed 15,000 ms;
only `DBUS_SESSION_BUS_ADDRESS` was omitted from its child environment.
No new transport, maintained recorder, qualifier or production fix was added.
The existing controller and source-reader focused checks passed. Initial test
commands used incorrect `.js` suffixes; the actual existing `.cjs` checks were
then run successfully, with both logs retained.

## Ordinary route, failures and two earned chest visits

All three emulator locks were acquired at 17:20:58 UTC, with 4,758,880 KiB
available memory. Runtime deadlines began after locks; the task remained
bounded to 17:46 UTC. The disk guard required 8 GiB and sampled at least
11,943,604,224 bytes free. The run used fresh headful Chrome and its default
Worker backend, without loading a snapshot or contacting an old endpoint.

The first Start Point Left hold overshot its platform into the pool. Ordinary
F2 Reset restarted the game. Three subsequent spike deaths are retained:
two near the second approach spike and one ceiling-spike collision near
x233/y469 in the bottom passage. Each used the original death text and Yes
retry. Position/support observations and active braking then crossed both
approach spikes at HP3; two bat contacts reduced health to1 before the lower
barricade. A late supported run-up jump crossed that barricade, followed by
the east-shore approach to x787/y586.5.

The actual two hops are now runtime-proved:

| Action | Observed result |
| --- | --- |
| From787/y586.5, Right+Z for4 completed steps; release Z; brake Left starting792.543 | x797.398/y576, support bit8, vy0, stopped horizontal motion |
| Accelerate Right on the intermediate ledge to805.301, fresh Z for2 steps; brake Left starting823.613 | x844.723/y576, support bit8, vx0/vy0 |
| Down at the original door | Hermit Gunsmith, stage90, x112/y144 |
| Walk to chest and Down, then original Z dialogue | English “Got the =Polar Star=!” and weapon2/level1 |

The short jumps avoid spike800/544. Neutral airborne arrow release does not
brake; the successful traces explicitly use the opposite arrow. Runtime
read-only inventory `inspect-69-polar-star-readonly.json` shows weapon2,
level1, with the original unlimited-ammo representation0/0.

The first armed return fired left from the east shore without proving a hit.
Leaving that underwater observation running too long caused a fourth death,
from drowning; the original Yes retry is retained. The next route mistakenly
started moving during the retry transition, remained in Start Point, and
several queued route commands ran there before their caller was stopped.
These are retained controller-planning failures, not First Cave progress or
emulator defects. An opening helper also had a stale final stage13 assertion
after successfully returning to stage90; the acknowledged stage90 evidence is
retained separately from that caller error. Neither issue was a browser
runtime timeout or failure; all evaluate operations stayed within the bound.

A second ordinary F2 Reset then started the final traversal. It repeated the
same supported ledges, landing797.398/y576 then843.301/y576, entered stage90
and earned Polar Star again through the original chest script. The subsequent
return and firing commands were acknowledged in sequence, with pauses between
observations. The first westward return blocked at813/y610.5; a normal held
left jump crossed back over the ledge to754.969/y594.516. No route position
or weapon was injected.

## Original enemy interaction, audio and Quit

Immediately before final firing, the read-only original NPC table showed
slot185/type64, HP2, at528/y643. Ordinary Left movement and repeated X presses
advanced from617.578/y616.789 to540.326/y640, while player HP remained1.
The next read showed that original critter at HP1, x543.5/y612.061.
The following Up+X shot changed its slot to type3; the final visible capture
shows original damage text and smoke. **Armed original enemy interaction is
proved by the HP2-to1 change during original firing.** No exact-instruction
hit trace, immutable NPC invocation identity or stronger defeat contract is
claimed. The short live-shot read contained no surviving projectile, so it
is not presented as an independent projectile census pass.

Final master audio returned256 samples, context running, peak
**0.2127327323**, RMS **0.0820863710**. An earlier post-fire sample also had
peak0.4276847839/RMS0.1543606576. These prove nonzero generated audio, without
claiming the samples isolate weapon sound from music.

Original Escape displayed `ESC:Quit / F1:Resume / F2:Reset`; another Escape
produced **guest exit1, stopped=true, Worker=false, memory=null**, no windows
and no audio context. This is original WinMain return1, not forced Stop.
Native supervision ended17:39:47.414 UTC with exit0/no signal/no leaks.
All28 tracked PIDs are absent, the profile is deleted and all three locks
released. The healthy closed endpoint is permanently retired.

No representative busy-gameplay native50 sample, CPU benchmark or English
perf-suite entry was earned. Those requirements remain open. The optional
Git-absent `build-info.js` server error is retained and did not prevent the
route or Quit. Final audits match all119 served paths, all163 compiler inputs
and all439 media. The protected14 foreign P0 diffs are unchanged; the
separately owned LF2 candidate WIP changed during this task and is neither
adopted nor reverted. No maintained code changed, so no locked-build pass or
emulator fix is claimed. Only this owned note is published. No worker,
deployment or box was created; box ID/state/expiry/stop receipt are null.
`result.json` is written last after publication and cleanup.

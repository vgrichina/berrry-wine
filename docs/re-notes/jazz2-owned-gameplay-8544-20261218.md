# Jazz2: owned New Game, movement, jump, firing and normal exit — 2026-12-18

Run: `scratch/runs/jazz2-owned-gameplay-8544-20261218/`.
The original registered browser game passes this bounded gameplay route.
The performance entry remains **UNREADY**, because no gameplay WASNAP, verified
restore or WARP was recorded. No emulator code changed or CPU gain is claimed.
This is compatibility engineering for the original Windows game; all input
goes to its emulated Windows APIs.

## Fixture and source

All 44 actual registered paths were rehashed before and after the runs. All 43
previously present shipped members match the earlier default-startup inventory.
`jazz2.exe` is 1,028,608 bytes, SHA-256
`c94745941bb4db59f3b713ae676b00ff748ee9486a86726a0b4634b65667ff67`.
The genuine installer-generated `uninst.j2` remains 5,538 bytes, SHA-256
`d03c7242ae1fdf3b3e22d9b4e70b147231b660ce27babc8f70059c208e2c523d`.
Nothing was recopied, reinstalled, synthesized or patched. The recovery and
historical size correction are in [the earlier dated note](jazz2-default-gameplay-20261218.md).

The actual source pin is **e8226737c1f829e834ce7eb7de6399ac37c4abd8**.
The initial board summary accidentally named 65b2b1c68; the correction, `base.txt`
and source-read manifests establish the actual pin. Canonical Git reads exclude
peer WIP. `flock /tmp/wine-build.lock bash tools/build.sh` passes through the
retained source-view preload, with compiler peak RSS 395.4 MB. The lock also
covers copying the tested 2,878,680-byte module, compiler facts and region map
into this run. `source-read-inventory.json` and both browser HTTP receipts bind
the served source, module and map. `baseline.wasm` is the actual tested module;
its full digest is recorded in that inventory and both `module.json` receipts.
The generated app-size check passes. These are source/build checks, not timing.

## Fresh ordinary browser route

Both scopes use `/opt/google/chrome/chrome`, headful, a 1000×800 viewport,
the normal registered `jazz2_demo` Launch button and unchanged
`Share1.j2l -nonetwork`. Threads Auto selects a guest Worker with one shared
512 MiB memory. Browser clocks, audio, app-default software quality and all
guest assets remain ordinary defaults. The shipping skip-intro checkbox stays
at its existing default; no additional skip, clock or quality override is set.
Maintained `browser-launch-ui.cjs`, `browser-startup-lifecycle.cjs`,
`native-browser-close.cjs`, `emu-slot-runner.cjs` and `native-supervise.cjs`
handle launch, admission and closure. There is no new custody framework.

Each scope admits only with at least 2,000,000,000 free disk bytes and
2,621,440 KiB available RAM. Both acquire all three existing emulator locks,
ascending and nonblocking with full release, because free disk is below
2.2 GB. Runtime guard remains 1,750,000,000 bytes. Queue and runtime deadlines
are finite; no peer process or artifact is removed.

Scope 1 actually selects New Game → Single Player → shareware episode → Jazz
→ Medium and renders the level. It is interrupted at 22:11:58 by incoming
SIGTERM. The sender is unknown. Its native minimum is 1,973,358,592 free bytes;
neither disk nor deadline fires. Native exit is 1, Chrome exits 0 with both
streams drained, the profile is removed and all tracked PIDs are absent.
No normal Quit is attributed to that scope. Its endpoint stays closed. A
subsequent proposed Space action is locally refused before transport.

Scope 2 is the final permitted original. It uses the learned UI route and
adds a capture during held keys. Its supervisor is detached from the invoking
tool session but still has its existing finite native deadlines. This does not
identify the first SIGTERM sender. The original Options → Controls screen is
viewed and left unchanged: arrows move, **Space fires**, either **Ctrl jumps**,
Shift runs. Some early arrows sent during menu animation have no visible
selection effect; later settled captures, rather than input counts alone,
identify the selected menu items.

Scope 2 again selects actual New Game, Single Player, the shareware episode,
Jazz and Medium. `browser2/17` through `21` retain those selections. This is
not the prior attract-mode Darn Ratz **DEMO**. The initial visible “Bust a move”
text is recorded as screen text, not asserted to be the level filename.

## Attributable controls and outcome

Personally inspected captures establish:

- `23-grounded-before-owned-input.png`: Jazz stands near page x=105 at the
  left end of the ground, with score 000000. The roaming turtle is a separate
  green/purple sprite and must not be mistaken for the player.
- `24-owned-right-and-release.png`: a 450 ms Right hold moves Jazz to x≈193
  against the same ground and columns. Right is released.
- `26-owned-jump-right-release-held.png` and its release capture: Ctrl+Right
  lifts Jazz above the ground and carries him over the low column. The camera
  scrolls vertically; the player's distance above the ground establishes the
  jump. Both keys are released after 650 ms.
- `27-owned-fire-turtle-held.png` and its release capture: a 2.5 s Space hold
  produces blue projectiles, impact particles and a struck turtle shell. The
  score changes from **000000 to 000100**. Space is released. The earlier Space
  shot beside the low column also visibly produces a muzzle/projectile, but
  the later shot supplies the scored outcome.

Guest input logs contain matching down/up counts for every key in both scopes;
the trusted page events and command receipts are retained too. No artificial
key state, guest configuration, save or memory change supplies the outcome.
The old secondary audio Worker reports `unexpected-eip=0` during startup in
scope 2. Gameplay and ExitProcess still proceed. Its semantics remain the
independent 3552 investigation; this run neither repairs it nor certifies audio.

## Normal game and application Quit

Escape opens the original in-level menu. Up selects Quit; Enter opens “Are you
sure?”; Left highlights YES, then Enter leaves the level. This alone is not
application exit. The intervening title/story/credits navigation remains in
the receipts, including mistaken Enter/Space actions that opened information
pages. Do not copy their labels as assertions about the screen reached.

The decisive application route starts at `43-actual-main-quit-highlight.png`:
**Main Menu Quit is visibly selected**. Enter opens the original ten-page
shareware information sequence. Escape moves to the final credits page
(`45-quit-story-final-page.png`); **Enter on that final page exits**. Escape on
the credits page earlier returned to the title, so it is not the final exit key.

At **22:19:49.220 UTC** the original calls `ExitProcess` with code 0.
`46-quit-final-page-enter.png` shows the Ready desktop and guest exit log.
`natural-exit.json` and `before-host-stop.json` record running=false/stopped=true
before host cleanup. Guest retirement and memory release succeed without force;
a separate render-retirement flag is unavailable and remains null. Chrome
exits 0, actual wait and both EOFs pass, profile removal passes, and native
supervision exits 0/no leaks. Its sampled disk minimum is 1,902,497,792 bytes;
there is no guard trigger. `closure-audit.json` independently checks every
tracked PID after closure and all balanced guest key counts. Locks are released.

## Performance and limits

[The recipe notes](../perf/recipes/jazz2_demo/owned-gameplay-8544/README.md)
and `scratch/perf-suite/jazz2-owned-gameplay-8544/jazz2_demo/recipe.json`
register an explicit preparation entry: **0 runnable measurements, 1 UNREADY
preparation**. The browser controller exposes captures/state, not the CLI
WASNAP serializer. No snapshot was attempted or refused; no refusal exception
or fake replay is claimed. Both allowed originals are consumed, so this task
does not launch a third CLI run to re-earn the route. A future authorized
snapshot task must establish the same owned gameplay under maintained CLI
snapshot support, save once quiet, verify restore, then record fixed work.

There is no timer/renderer repair, public baseline FAIL/fixed PASS claim,
CPU optimization, FPS claim, deployment or Wine reference run. No external
box was created: box ID/state/expiry/stop receipt are all null. Only this task's
selected captures, source diffs, actual module, logs and receipts are retained;
Git plus recorded source pins supplies source recovery.

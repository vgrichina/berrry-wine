# Dethkarz demo (Beam Software / Melbourne House, Infogrames 1998, Direct3D)

App id `dethkarz_demo`, candidate `dethkarz-demo` (registered 2026-10-11, w5).
Evidence: `scratch/runs/20261011T0750Z-dethkarz_demo-race-w5/`.

## Source and licence

- archive.org item `DETHKARZ`, `DETHKARZ.zip`: 17,402,067 bytes, SHA-1
  `b43457dfe3d18a25822c5048b735d4570ea476ac`.
- The zip holds an InstallShield 5 setup. `unshield` extracts three groups:
  - "Dethkarz Main Files": `Dethkarz.exe`, `IFORCE2.DLL`, the `.ifr` force
    profiles and `Device Libraries\`;
  - "Data";
  - "GOB File": `Dethkarz.zip`, the game archive (GOB).
- **No licence grant.** `City Demo Readme.txt` gives only the story and
  controls. The exe and setup state no redistribution terms. The candidate is
  `localOnly`.

## Layout the game needs

- **`Install Path`.** `HKLM\Software\Melbourne House\Dethkarz` must hold
  `Install Path`. The game opens `<drive>:\Data\Dethkarz.zip` from it.
  - Unset, it fails with `Failed to load GOB @:\Data\Dethkarz.zip`.
  - The registration writes `C:\Dethkarz`, and the GOB goes in
    `installed/dethkarz/Data`.
- **Renderer DLLs.** Renderers are found with
  `FindFirstFileA(".\Device Libraries\*.dll")`.
  - The folder name has a space. `unshield` writes it as `Device_Libraries`,
    so the candidate copies it back as `Device Libraries`.
  - With only `Device_Libraries`, the game fails with MessageBox `002 - No
    valid graphics drivers were found`.
  - The folder holds `Vertigo Direct3D.dll` and
    `Vertigo 3Dfx (Glide 2).dll`.

## Startup driver dialog

- `DialogBoxIndirectParamA` (DlgProc `0x402be0`) offers "3Dfx Voodoo Native
  Driver" first and "Microsoft Direct3D Hardware Driver" second.
  - Picking Direct3D shows a "Direct3D Device" combo: Primary Display Driver.
  - The mode is 640x480x16.
- **Glide is the default, and it dies.** OK on the default crashes in
  `_grTexDetailControl@16` (unimplemented in `09a8h-glide.wat`), called with
  tmu 0, lodBias 4, detailScale 6 and detailMax 1.0.
  - Detail-texture combine factors are an explicit backend limitation there.
  - Pick Direct3D. In the browser, that means choosing it in the dropdown.
- **Main wndproc `0x49e0c0`.** Its WM_SIZE arm (around `0x49e1d8`) maps
  wParam onto ShowWindow:
  - SIZE_RESTORED → SW_RESTORE;
  - SIZE_MINIMIZED → SW_MINIMIZE;
  - SIZE_MAXIMIZED → SW_SHOWMAXIMIZED.
  
  It then calls `InvalidateRect` and `UpdateWindow`.
  - Before this registration, our ShowWindow(SW_SHOWMAXIMIZED) on an
    already-maximized main window re-posted WM_MOVE/WM_SIZE (and an extra
    WM_SHOWWINDOW). That made an endless loop.
  - The post queue drains before host input, so the modal dialog never saw
    another click. The dropdown opened but no item could be picked
    (`before-fix-dropdown-stuck.png`).
  - Fixed in `$handle_ShowWindow`: WM_SHOWWINDOW is sent only on a visibility
    change, and an already-visible zoomed window gets no resize pair.

## Headless route (CLI, `--batch-size=200000`)

1. Pick Direct3D with mouse down and up:
   - combo arrow at (494,198), batches 300/303;
   - "Microsoft Direct3D" item at (300,236), batches 320/323;
   - OK at (243,288), batches 340/343.
2. Title "PRESS ENTER" by batch 1000. Send Enter (keydown plus
   `di-keydown:13`) at batches 1000, 1150, 1300, 1450, 1600 and 1750:
   - Game Select → Arcade;
   - Car Select (Hyperon Alpha "Arrow"; Begin Race);
   - Metro City (Medium) loading;
   - grid.
3. Camera flyby until "GO" at about batch 3200.
4. Up (`di-keydown:38` plus keydown) held from before GO does nothing. Release
   it and press it again after GO (batches 3240/3250).
   - The car reaches 111 km/h in gear 2 by batch 3400.
   - It reaches 219 km/h in gear 3 and position 19/20 by batch 3700.

Route script: `route.sh` in the evidence folder. With threads off the run is
about 36 s of wall time for 3900 batches.

## Phone route (WebKit, iPhone 15 landscape, Threads on)

- The driver dialog is drawn zoomed to the phone width. Real taps work on it:
  the combo arrow, then "Microsoft Direct3D Hardware Driver", then OK.
- The menus read Enter through `GetDeviceState`, not through messages. An
  overlay Enter whose keydown and keyup came in one JS turn was never seen;
  6d595095a holds every overlay key for at least 100 ms.
- The overlay's Esc/Enter (top left) sit under the "swipe up here for more
  screen" gutter until Safari's bars collapse (MOBILE-GUTTER-COVERS-TL-CONTROLS).
- Race: Gas held 113 km/h, stick steers, Brake, Esc pauses. Evidence:
  `scratch/runs/20261011T1330Z-dethkarz_demo-mobile-webkit-w5`.

## Native Shift firing response (2026-11-01)

Evidence: `scratch/runs/20261101-dethkarz-native-fire-control/` (including
`run2/`). **Visible firing is confirmed with ordinary Shift input in the
original local Direct3D Arcade race.** The requested narrower claim of
DirectInput **keyboard** consumption is not established: the observed Shift
reader is `GetAsyncKeyState`, while the traced DirectInput state reads are
for the mouse.

- The installed `City Demo Readme.txt` says `FIRE GUN - Shift`,
  `CHARGE GUN - Hold Shift`, and `REAR VIEW - Ctrl`. Ctrl was historical
  speculation, not an alternate fire key. Car Select shows the stock
  Hyperon Alpha "Arrow", automatic transmission, and **Pulse Laser**.
  No pickup, ammo/state write, configuration fabrication, or controller
  remapping was needed.
- Selected **Microsoft Direct3D Hardware Driver / Primary Display Driver /
  640 x 480 x 16** in the stock dialog (`direct3d-selected.png`). Used the
  registered install registry and original manifest. Four ordinary Enter
  press/release pairs at batches 1000, 1150, 1300 and 1450 reached Arcade,
  Course Select, Car Select and Begin Race; the race was active by 3350.
  No accelerator or steering input was sent in these runs.
- First original: `race-before.png` at 3350 has no player muzzle effect and
  a blue weapon bar. Shift down (`keydown:16` plus `di-keydown:16`) followed
  by ten batches gives `shift-held10.png`: a bright white/yellow flash and
  blue/green bolt immediately ahead of the player car, with the weapon bar
  emptied. At 3400 the effect has moved down the road; after ordinary Shift
  release, `shift-released16.png` at 3416 has no near-car flash. Other cars
  and the lap timer continue animating, so frame differences alone are not
  the evidence. The player-aligned effect and weapon-bar response are.
- Second and final original tested the concrete input-path hypothesis:
  keyboard firing polls `GetAsyncKeyState`, rather than a DirectInput
  keyboard buffer. The first run's short `GetDeviceState` API filter matched
  no records, so this run used exact API names and paused tracing outside
  the short trials. `run2/control-before.png` (3360),
  `di-shift-held10.png` (3370), and `di-shift-released20.png` (3390) show the
  same firing effect with **state-only** `di-keydown:16`/`di-keyup:16`, and
  unchanged WM counters. That harness action feeds the shared keyboard
  polling state; its name is not proof that the guest used DirectInput.
- The ordinary combined WM/state trial is paired in `run2/wm-before.png`
  (3590), `wm-shift-held10.png` (3600), `wm-shift-released20.png` (3620), and
  `wm-settled60.png` (3660). Reviewed images show a new flash/bolt beside the
  player and a blue weapon-bar reduction, then the bolt farther ahead and
  finally no visible bolt. The car remains in neutral at 2–3 km/h; no
  throttle was held. This establishes firing response, not a hit or damage.
- `input-consumption.json`, `state-*.json`, the NDJSON command/response
  records, and streamed `runtime.log.gz` preserve actual consumption.
  Combined-trial dequeue/route/DispatchMessage counters progress
  **11/11/8 → 12/12/9 → 13/13/10**. Last records are Shift
  `WM_KEYDOWN`/`WM_KEYUP` (`0x100`/`0x101`, wParam `0x10`) delivered to HWND
  `0x10001`; known input queues are empty after release. The first run also
  records both edges; its one-batch release capture still had WM_KEYUP
  pending, which was consumed by the later capture.
- Actual `GetAsyncKeyState(0x10)` calls return to original VA `0x4a819d`:
  **0 → 0x8001 → 0x8000 → 0** across the state-only trial, and
  **0x8001 → 0x8000 → 0** across the combined trial. These are guest API
  calls and return values, not merely injected or queued events. Twenty
  traced `IDirectInputDevice_GetDeviceState` calls instead request 16 bytes
  at `0x074fee3c`, returning to `0x4a8c22` (mouse path). There are no traced
  keyboard `GetDeviceState`/`GetDeviceData` records in those windows, and
  the renderer's keyboard-buffer client set was absent. Thus the precise
  limitation on the requested Shift DirectInput proof is the observed
  original keyboard API path, not a swallowed Shift or absent weapon.

Identity and bounds: predecessor MDK2's fresh terminal artifacts and explicit
09:57:24 UTC runtime/source/build release were verified before the 09:58:14
gate; actual baseline `f0eda338f29a84929075fc90d26c4b4465ee2356`.
Original `Dethkarz.exe` SHA-256
`2a18a5cff1807b457a6e043e0c4e18368c66a598819927bc6f54ba5e18b8de41`,
manifest SHA-256
`94b221e38cf7022177ebc514628186462d8fe15baa4e16a091c6d9225f3d248d`;
all 15 files in the original candidate tree and 4444 source/build identity
entries matched before/after. Reused accepted module
`dd43e4a6624d2449d7133b731d687c32530f7fcf0041a69ba71a09f78c09aaf4`:
4392 accepted inputs and 141 retained actual build reads matched, with no
rebuild or tracked code/helper/configuration change. Each original recorded
128 actual file-read identities, all matching local bytes, including the
EXE, manifest, GOB, Direct3D DLL and sound archive. Discovery also read the
Glide DLL; the selected renderer was Direct3D, not the Glide detail path.

Retained observer helpers passed actual synchronous and asynchronous WASM
execution with whole 512 MB shared-memory hashes unchanged, host/native clock
identity unchanged, and emitted late event 10001 retained in a 64-event tail.
Observation covers synchronous whole-file reads and completed descriptor
reads up to 24 MiB; async/stream/mmap and loader-internal reads are not covered.
Read records flush at process exit. A WASM compilation/hash observation does
not prove compiler source reads. Input-state still reports guest-post-queue
and button-count coverage as unknown and has no exact event correlation.

Both originals exited 0 after 192.197 s and 80.305 s; minimum free disk was
2,216,583,168 and 2,159,755,264 bytes respectively. Local native only;
box ID/state/expiry N/A. No impact, damage, combat outcome, charged-shot
mechanics, FPS, audio, browser/GPU, or broader playability qualification is
claimed.

## Bounded visible-combat attempt (2026-11-01)

Evidence: `scratch/runs/20261101-dethkarz-visible-combat/` (including
`run2/`). **No visible opponent impact, damage or combat outcome was
established in two original-game runs.** This is a failed combat attempt,
not another firing-only acceptance. The first gameplay obstacle was retaining
an opponent in the car's firing line while accelerating and steering: reviewed
bolts passed beside the moving targets. A later unexplained driver termination
ended the final run before the next approach could execute.

- Reused the retained native Direct3D Arcade/Hyperon Alpha/Pulse Laser route.
  The retained `drive.py` template still named Outcast and 100000 blocks;
  the completed predecessor's **actual** `run2/node-exit.json` names
  `dethkarz_demo`, 200000 blocks and the paused exact-name API filters. Those
  actual launch arguments were used here, with ordinary WM/state key edges.
  No tracked helper, source, test, configuration, registration or backend
  changed. No guest state or weapon/ammo values were written.
- First original: acceleration began at batch 3250 after GO. The
  `aim1-before.png` / `aim1-held10.png` / `aim1-released20.png` /
  `aim1-settled60.png` sequence (3250/3260/3280/3320) showed acceleration
  but no identifiable impact. The later `aim2-*` sequence
  (3500/3510/3530/3570) showed a near-car flash, then a bolt farther down the
  road, and no target reaction. Speed reached 247 km/h at 3870. Ordinary
  right steering at the first bend failed to retain the racing line: at
  `bend-held70.png` (4450) the player car pitched upward against the barrier,
  and `bend-settled40.png` (4490) shows it below the track. That movement is
  not opponent damage. Up was released, then the run exited normally.
- The second and final original tested a concrete change: fire earlier at
  3350, before the opponents spread, with a small left aim correction.
  The pair is `run2/early-before3350.png`, `early-held-3370.png`,
  `early-released3372.png`, and `early-after-3430.png`. Intermediate captures
  every 5–10 batches show the projectile separate from the opponent: at
  3412 the bolt is approximately x362 and the target x341 near y197.
  The flash at the player is a muzzle effect; it is not target impact.
- After a small right counter-correction, the second shot is paired in
  `run2/corrected-before3450.png`, `corrected-held-3470.png`,
  `corrected-released3472.png`, and `corrected-after-3530.png`. The bolt
  travels to the left of the nearest opponent; at 3502 it is approximately
  x301/y205 while that car is x382/y206. Intermediate captures through 3512
  show no target explosion or damage indication. Position remains 20/20;
  the player's energy bar remains full, and no opponent-specific damage
  HUD was identified. Up remains held during these settled fire captures:
  racing, camera lag and changing perspective continue. Whole-frame changes
  therefore do not establish hits.
- The final successful capture, `run2/pursuit3810.png`, shows ordinary driving
  at 233 km/h. The next requested step to 4010 failed because
  `/proc/3565454/fd/0` no longer existed. The driver tool session returned
  **143**; both driver and runtime were absent. The Node exit observer wrote
  code 0 and flushed loaded-file/module evidence, but the driver's `finally`
  did not produce `exit.json`. Its gzip has no footer or exit tail; the
  original is preserved alongside a complete gzip of its recoverable prefix
  and `log-recovery.json`. The signal's sender/cause is unproved; no disk or
  runtime guard error receipt exists. No third original was launched.

Consumption and identity checks: both runs record actual Shift
`GetAsyncKeyState(0x10)` calls returning to `0x4a819d`, with values
0 / 0x8001 / 0x8000 / 0 across press/hold/release, plus consumed Shift
WM edges and released key-state snapshots. Actual DirectInput state reads
remain **16-byte mouse reads** (15 in the first traced windows, 43 in the
second); these do not establish DirectInput keyboard-specific Shift
consumption. `input-consumption.json` retains the actual calls and WM
snapshots. Known queues empty at the captured releases; guest post queue,
button count and exact event correlation remain unknown.

Gate: Incoming `01a196bc-fc1d-7863-8087-8a0327166bb6` fresh launcher
`final.txt`/`result.json` and its explicit 11:08:26 UTC runtime/source/build
release preceded the 11:09:08 UTC gate. Requested baseline was `86bf6a3a`;
**actual main at gate was `09e52ce62b9f55eba6d7b3a182cb2c6bc9a115c2`**.
The 25-minute deadline was 11:34:08 UTC; runtime ended before it. Local native
box ID/state/expiry N/A; own process shutdown was delegated.

All 4444 source/build identity entries and all 15 original files/manifest
match before/after. Full before/after original archives were member-hash
verified, including the original force profiles; no external control config
was introduced. EXE SHA-256 remains
`2a18a5cff1807b457a6e043e0c4e18368c66a598819927bc6f54ba5e18b8de41`;
manifest remains
`94b221e38cf7022177ebc514628186462d8fe15baa4e16a091c6d9225f3d248d`.
Accepted canonical `dd43e4a` was reused only after all 4392 accepted inputs
and 141 retained actual build reads matched. Each runtime retained 128 actual
file-read identities matching local bytes, including EXE, manifest, GOB and
Direct3D DLL. Discovery also reads the Glide DLL; the selected renderer is
stock Microsoft Direct3D, not the Glide detail path. Actual runtime module
compilation matched the canonical hash; compilation does not prove compiler
source reads.

The exact retained observers passed real synchronous/asynchronous WASM
execution, whole 512 MB memory hashes unchanged, clock identities unchanged,
and late event 10001 retention. Coverage remains synchronous whole-file reads
and completed closed descriptor reads up to 24 MiB; async/stream/mmap and
loader-internal reads are gaps, with exit-only flushing. Manifest check and
scratch evidence verification passed. No rebuild was performed for this
documentation-only result. First original: 198.679 s, exit 0, minimum free
disk 2,512,642,048 bytes. Second startup was 2,512,535,552 bytes; a later
sample was 2,487,459,840 bytes. Both drivers sampled the >2,000,000,000-byte
guard while alive, but the second's minimum receipt was lost with its driver;
no stronger continuous minimum is claimed. No separate startup/RAM gate or
foreign cleanup was used. Own runtime/driver PIDs and groups
3561681/3561680/3565454/3565451 are absent; no watcher was created and no new
`wa-child-*` temporary files remain. Combat stays open; no FPS, audio,
full-playthrough or broader qualification is claimed. Single assignment stops.

## 2026-12-12: current default Glide startup passes; response test limited

Fresh Node 24.18.1 locked build of main
`d131d977706e045e54bcbd3c3d8461a605a063a9` produced module SHA-256
`96523c8d7644aa4f84a130f36cfabd2176e64aaa967c9b546696cbdf7dd67d9b`.
All 157 compiler inputs matched that commit. The browser served pinned main
sources, excluding concurrent foreign WIP. No emulator code changed.

The original default **3Dfx Voodoo Native** dialog was accepted with ordinary
OK. Actual public API logging observed `grTexCombine(0,1,0,2,8,0,0)` and
`grTexDetailControl(0,4,6,1.0)` without the historical missing-implementation
trap. Current `grTexDetailControl` already validates and stores per-TMU detail
parameters. This startup observation does **not** establish correctness of
every detail combine factor; no speculative renderer repair was made.

Ordinary menus reached Metro City / Medium, the default Hyperon car, loading,
and the race world. Named captures show textured cars, road, buildings and
HUD. The actual renderer endpoint reported `api=glide`, requested WebGL,
automatic software executor fallback and error 0. No forced backend or D3D
selection was used; hardware WebGL and reference texture accuracy are unproved.
The normal Worker, deadline clock and running audio were retained.

The first world capture showed 0 km/h, but the next pre-input capture already
showed 141 km/h. The GO banner/countdown was missed between observations.
Exactly one trusted Up key pair lasted 606.01 ms (requested 600 ms), followed
by no further gameplay input. Captures after release showed 101 then 83 km/h
and a persistent textured world. Because motion preceded Up, these captures
do **not** prove causal acceleration or complete the requested GO-gated input
acceptance. No second pulse, weapons, or further progression was attempted.

Earlier scope 1 ended in an unrelated unmapped guest access during menus;
its cause remains unknown. The observer initially missed that terminal state,
so its late Down input and desktop capture are invalid as live game evidence.
Scope 2 stopped with memory released, no pin, browser exit 0 with both EOFs,
and server/profile removed. A close-time page error (`null.terminate`) set the
observer's failed flag after the final observations; native supervision still
returned 0 with no leak. These are retained failures, not successful lifecycle
qualification.

Fixture audit found 11 nonzero survivors matching the exact 17,402,067-byte
archive (SHA-1 `b43457dfe3d18a25822c5048b735d4570ea476ac`). Only three
missing originals were restored: IFORCE2.DLL, DK_SOUND.SLV and the space-named
Glide DLL; underscore-named originals, force profiles and Data/Dethkarz.zip
were preserved. EXE SHA-256 remains
`2a18a5cff1807b457a6e043e0c4e18368c66a598819927bc6f54ba5e18b8de41`.
Original readme/install text was read; all rights reserved, local-only,
native installer untested. Extraction is not native acceptance. Existing
registered InstallPath was used without a registry edit.

Evidence: `scratch/runs/dethkarz-current-browser-runtime-blocker-fix-20261212T3868/`.
Node 24 full build and LoadPE caller gate passed. No source fix means no
baseline RED/candidate GREEN claim. The single assignment stops here.

## 2026-12-12: one Left pulse consumed; retained steering consequence unknown

Evidence: `scratch/runs/dethkarz-first-steering-runtime-fix-20261212T3900/`.
This assignment ends **UNKNOWN**, with no emulator change and no second
gameplay action. It establishes original keyboard press/hold/release
consumption, but not the requested retained, direction-specific steering
response.

The final fresh ordinary run used published main
`e1289c56cce0d0e58e762db86cb6877f1e35773e`, a fresh Node 24.18.1 locked
full build, and module SHA-256
`a3bf2c06da3a7d1bdd86a46b71fce027e681ffc9e5bfea3659376a067608ff7c`.
All 157 compiler inputs matched main. Served code was hash-pinned; concurrent
foreign WIP was excluded. The initial build had the same module bytes and
published WAT inputs, with main `651102cabec421c6157438393e2cb240132922ed`.
Both full builds and the LoadPE caller gate passed.

Accepted the original default **3Dfx Voodoo Native** dialog, then used
ordinary Enter menu pairs through Arcade, Metro City / Medium, default
Hyperon Alpha “Arrow” / automatic, and Begin Race. No Direct3D selection,
backend override, audio disable, clock override, snapshot, save or guest
inspection was used. The normal 512 MiB Worker and running 44.1 kHz audio
remained active. The renderer logged automatic software-executor fallback
after OffscreenCanvas WebGL context creation failed. The endpoint identity
observer serialized as null, so this run does not independently establish its
error counter or full adapter identity.

The original readme specifies `STEER LEFT - Left Arrow` and
`STEER RIGHT - Right Arrow`. Before the world, the production renderer's
non-consuming key-state API reported Enter and all four arrows released,
with input queue length zero. A live overwritten preview showed the player
grid and subsequently the running race HUD, but **the countdown/GO banner
was not captured**. No gameplay key was used during this preparation.

Two neutral presented-canvas views showed slight automatic motion at 3 km/h.
One full-page neutral capture was teal while its subsequent canvas capture
contained the world; that observation is retained, not counted as a valid
full-page world view. Other full-page and actual presented-canvas views were
visually inspected. Approximately 24 seconds elapsed between the second
baseline and the pulse, weakening the visual causal comparison.

Exactly one trusted Left Arrow down/up pair occurred, **514.28 ms between
browser events** (500 ms requested). Production key state was
`0 -> 0x8000 -> 0`. A read-only wrapper around the production renderer's
`getAsyncKeyState`, preserving every original call and result, observed the
original game's Left polling return **0 -> 0x8001 -> 0x8000 -> 0**. Right
remained zero; the final observation counted 8,216 calls for each arrow.
This proves actual public keyboard API consumption, not DirectInput
keyboard-specific consumption. The immediate release producer queue length
was one; its later length was not sampled. Subsequent original API reads
returned released state.

The postrelease images show a changed car/world relationship and a retained
textured world. They do **not** establish a leftward heading change beyond
neutral drift and camera motion, or its persistence. Speed changes are not
treated as causal acceleration. The GO omission, baseline gap and uncertain
directional comparison prevent accepting the requested steering consequence.
No accelerator, brake, firing, boost, second steering pulse or further
gameplay action followed. Normal stop completed at 08:32:15 UTC.

Earlier scopes are retained separately: scope 1's capture helper requested
a not-yet-visible canvas during startup (native exit 1); scope 2's controller
wait expired during browser startup and it was normally stopped without
gameplay; scope 3 reached a textured world but received an unexplained
supervisor SIGTERM before the later stop-file request (native 143, browser
SIGKILL, detached-frame observer error). Its sender/cause and guest-memory
retirement are unknown. No postfailure endpoint was contacted. These are
not emulator root-cause fixes or successful lifecycle qualification.

Final scope: native exit 0 with no tracked leak, browser exit 0 and both
EOFs, guest memory released, no pin, server closed and profile removed.
All 236 recorded native/receiver/launcher PIDs across the assignment were
absent at final audit; sampled process discovery is not exhaustive custody.
No emulator slot remains held. All 14 original files and the browser manifest
matched their prior pinned hashes before/after; no fixture writes, downloads,
installer run or redistribution occurred. Source archive identity and local
licensing limits remain as documented above. No Boat box was created.

## Open

- Historical Glide startup trap is superseded by the 2026-12-12 default-driver
  run above. Broader detail-factor correctness and GO-gated causal Up response
  remain unproved.
- DirectInput keyboard-specific Shift consumption remains unproved; visible
  Shift firing and consumed WM/`GetAsyncKeyState` polling are confirmed above.
- `ole32.dll` is reported as "loaded as a real PE but is not on disk" on a
  fresh checkout. That is harmless here.

## 2026-12-13: opposed steering consumed; road-relative consequence remains limited

Evidence: `scratch/runs/dethkarz-causal-first-steering-compatibility-20261213T5140/`.
No emulator compatibility defect was established and no production fix was made.
The retained road-relative heading/travel result remains **UNKNOWN**. Selected
frames show narrower, direction-specific front-tire articulation after Left
and then Right; this is not a claim that the car followed a left/right path.

Before the sole original, the retained route's control/capture entry was
exported into run-only helpers. Tests exercised finite current lease commands,
expired/wrong/reused commands, opposed ordering, finally-balanced keys on a
capture failure, and the actual composed-canvas capture in authored Chrome.
The latter distinguished a green presentation canvas from a red base canvas,
checked current geometry, immutable named captures and stopped-host refusal.
Every browser launch used `defaultViewport:null`; there were no reconnects.
A fresh Node 24.18.1 locked full build and LoadPE caller gate passed. All 160
compiler inputs matched published main `73440007285afbf229d6685c24958b3d3f63fd14`;
actual browser module SHA-256 was
`82dc46302864023d40dd4f7d239b2e83a6d5c858cd508826e54d0e255b8ea016`.

Ordinary UI accepted default 3Dfx Voodoo Native and followed Arcade → Metro
City / Medium → Hyperon Alpha “Arrow” / automatic → Begin Race. Actual race
entry was visible through departing opponents and the natural HUD timer
advance `00:08.06 → 00:12.23`, limit `1:16 → 1:12`. The GO banner itself was
not selected. Neutral motion already reached 6 km/h without gameplay input;
it was 0 km/h at the short action baseline. No acceleration, brake, firing,
boost, configuration change or guest state intervention occurred.

The automatic sequence captured two neutral composed frames 275.70 ms apart,
then pressed Left only 31.92 ms after the second capture. Left lasted
302.72 ms and Right 307.97 ms between trusted browser events. Each direction
was used once. Held, immediate released and approximately 328 ms later
captures were taken without a manual review pause. Both original public
`GetAsyncKeyState` paths returned `0 → 0x8001 → 0x8000 → 0`; final arrow/Enter
states were released and the producer queue was empty. The non-consuming
observer preserved and forwarded every original API call/result.

A material presentation limit is retained: `left-held.png` exactly matches
`neutral-after.png`, and `right-held.png` exactly matches `left-later.png`.
Thus these held captures are preceding frames despite already-consumed keys.
New released/later frames show the front tire faces turning left then right
relative to the bonnet/rear-lamp axis and rear tires. Compared against the
Michelin arch supports, checker lane edges and right curb, the small chassis
and world changes at 0–2 km/h do not establish a retained left/right heading
or path. Neither API receipts, wheel articulation, raw image differences nor
speed drift are promoted into that broader result. No more pulse or run was
attempted.

The actual Glide render Worker remained endpoint 1 / generation 1, requested
WebGL with normal software fallback, error 0; presents advanced 1512 → 1521
across the sequence. Main guest endpoint 1, normal 512 MiB memory, default
deadline clock, private VFS and running 44.1 kHz audio were retained. All 14
original files plus manifest matched before/after. Native and Chrome exited
0 with null signals; Stop acknowledged memory release without a pin, browser
EOFs were observed, server/profile closed, and all 94 recorded native-build
and original receiver/launcher/process PIDs were absent. The stop-command
client reported closure before its reply, because Stop intentionally ends the
loop; the successful independent receipts are retained, and it was not retried.
No Boat box was created. Historical 3900 scope 3 SIGTERM/custody uncertainty
is unchanged; this healthy run does not explain or erase it.

## 2026-12-13: first accelerator consumption and limited forward response (5152)

Evidence: `scratch/runs/dethkarz-first-accelerator-response-20261213T5152/`.
The shipped `City Demo Readme.txt`, line 52, specifies
`ACCELERATE - Up Arrow`. One ordinary original used default 3Dfx Voodoo
Native → Arcade → Metro City / Medium → Hyperon Alpha “Arrow” / automatic
→ Begin Race. Departing opponents and timer `00:02.13 → 00:09.80`
established race entry; no literal GO capture gate was imposed.

Exactly one trusted Up pair lasted **702.925 ms** (700 ms requested).
The original's public `GetAsyncKeyState(38)` returned
`0 → 0x8001 → 0x8000 → 0`. A 271.69 ms neutral comparison showed
2 km/h / N in both frames; the second capture preceded keydown by
23.47 ms. The automatic evidence sequence then showed 2 km/h / N held,
5 km/h / gear 1 immediately released, and **22 km/h / gear 1** in the
short later no-input capture, 385 ms after keyup. Earlier neutral drift had
reached 6 km/h. No steering, brake, fire, boost, additional accelerator,
gear/settings change or further gameplay action occurred.

Public composed-frame feature measurements support a **limited first forward
response**: from the last neutral frame to the later frame, the left arch-foot
patch moved approximately (-2,+2) pixels, the right arch-foot (+1,+1), and
the right curb (+3,+3); the car-body patch moved (0,+1). The arch therefore
spread about 3 pixels while the road approached the nearly fixed car. The
neutral comparison gave zero integer shift for both arch patches and (+1,+1)
for the curb. From immediate released display to later display, the arch-foot
shifts were (-1,+1) and (+1,+1), and curb (+4,+3). These are approximate
integer RGB patch matches on 597×541 composed PNGs, with visible perspective
change, not world-distance calibration. A repetitive checker patch reached
the search boundary and is excluded from the directional conclusion. This
does not qualify sustained driving, steering/road heading, a lap or a race.

The run-only helper reuses 5140's actual exported control/capture entry.
It now passively forwards the renderer's ordinary publication callback and
records composition sequence, Glide presenter count/stamp, render endpoint
and host generation with each PNG. The held capture waited for composition
956 / stamp 1539, after neutral 955 / 1537, so it is a fresh held presentation.
The immediate release capture correctly records the still-displayed
composition 957 / 1540, composed **during** the hold; its filename is capture
time, not proof of postrelease production. The later capture records
composition 959 / 1543, composed 12.49 ms after the observed released-key
API read and captured 385 ms after keyup. Rendering production time inside
the render Worker is not correlated to that API read; these receipts establish
display ordering and retained visible displacement, not a stronger simulation
ordering claim. There was no manual review gap inside the sequence.

Before the original, actual authored Chrome canvases exercised this exported
capture helper: red base versus green/blue composed output, a presenter advance
without composition, a bounded stale timeout, immutable captures, endpoint and
generation correlation, terminal refusal, and trusted key release on capture
failure, cancellation and a slow observer. No large mock framework was added.
Every browser launch used `defaultViewport:null`; there were no reconnects.

A fresh Node 24.18.1 locked full build and LoadPE caller gate passed; all 160
compiler inputs matched published main `fa2a401fa58a60afe29aa7cc8f82929c93ed2ed8`
at admission. Actual browser module SHA-256 was
`82dc46302864023d40dd4f7d239b2e83a6d5c858cd508826e54d0e255b8ea016`;
175 served files matched the pinned source/module or unchanged originals.
The first build attempt failed because a concurrent untracked callback review
was read alongside published WAT. The second build's read-only published view
excluded that foreign review; no foreign file was modified. Concurrent later
main publication does not change this original's pinned identity.

No emulator defect was demonstrated, so no production fix, RED/GREEN/reversion,
or postfix original was justified. The normal 512 MiB Worker, private VFS,
default deadline clock/CPU backend, running audio, default Glide and automatic
software fallback remained active. Render endpoint 1 / generation 1 reported
error 0. All 14 originals plus manifest were unchanged. Normal Stop released
memory without a pin; native/outer/Chrome exits were 0 with null signals,
both browser EOFs arrived, server/profile closed, and all 124 recorded build
and original receiver/launcher/process PIDs were absent. The Stop command
client reported closure before its reply; independent successful receipts
are retained and no endpoint was retried. No box was created. Historical
3900 scope 3 SIGTERM uncertainty remains unchanged; 5140's healthy result
and this run do not explain that older signal.

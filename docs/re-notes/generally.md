# GeneRally

Freeware top-down 3D racer (2002). Fixture `test/binaries/candidates/generally/`
(`GeneRally.exe`, `TrackEditor.exe`, `Cars\`, `Drivers\`, `Tracks\`, `gr.ini`).
Registered as `generally` (and `generally_track_editor`). DirectDraw with the
game's own software 3D renderer, DirectSound, DirectInput 8.

## Input

The keyboard is read through **DirectInput 8** (`DINPUT8.dll`
`DirectInput8Create`), not window messages. Bindings live per driver in
`Drivers\*.drv`: `Player.drv` holds DIK `0xC8/0xD0/0xCB/0xCD` at file offset
80 = Up/Down/Left/Right (accelerate, brake, steer). `$di_dik_to_vk` maps those
to the arrow VKs, so `--input=B:keydown:38` drives the car.

## Route to a race (headless)

```sh
node test/run.js --app=generally --quiet-api --stuck-after=0 --no-close \
  --tick-ms-per-batch=2 --max-batches=119250 \
  --input=13000:click:432:100,13300:click:120:288,13600:click:558:464,113600:keydown:13,113700:keyup:13,117700:keydown:38,119201:keyup:38
```

1. Main menu at ~13000: click "player" in the driver list (432,100) to put
   it on the grid, click track "agari" (120,288), Start (558,464).
2. "LOADING..." is compute: ~100k batches (it is not waiting for anything).
3. A "Time trial / 5 laps / Best time" overlay waits for **Enter**.
4. Three countdown lights, then the race; the timer reads 00.00 until the
   start line is crossed.

## The clock is the trap

One frame costs ~47-75 batches of interpreter work (one `BltFast` + one
`Flip` per frame), and the game runs a fixed-step simulation that catches up
on elapsed time. At the default 200 ms/batch a frame therefore spans ~14 guest
seconds: the countdown passes inside a single frame and a short held key is
sampled at most once, so driving input looks dead. That is what stalled the
2026-10-03 browser run. Use `--tick-ms-per-batch=2`.

Frame counter (`--present-distinct`, slot 5 = the Flip): qualified 1:1, every
present a new picture, but the rate is interpreter-bound, not the game's pace:
the same 1500-batch window gives 10.6 frames/guest-s at a 2 ms tick and 3.6
at 4 ms (47 -> 75 batches per frame). Quote work or browser wall-clock FPS,
never a headless per-guest-second rate.

Evidence: `scratch/runs/20261010T0630Z-generally-control-frames-w6` (A/B:
both arms identical at 117700; only the post column sways without input; the
car drives to the top straight with Up held).

## Current default browser: first throttle works (2026-12-12)

The legacy 2 ms batch override above is historical CLI guidance, not a
requirement for the current browser. Fresh published main
`be188fc31ea6257554614b123708ffe13e071a13`, module SHA-256
`1879d272a8b977ff4a561a35f341c86726fae96893539e36a449fbf2a2205b6f`,
reached first driving with default Worker, deadline clock, registered renderer,
normal optimizers and running 44.1 kHz audio. No runtime fix was needed.

Ordinary trusted clicks selected the original Player and Agari, then Start.
Loading completed to the time-trial overlay. One balanced Enter dismissed it;
the first red countdown light was captured, followed by lights-out. The car
remained at approximately screen (565,407) in both the neutral baseline and
the capture immediately before throttle. One Up down/up pair lasted 700.27 ms
in the DOM event record. The car moved to about (564,393) during throttle,
(558,374) immediately after release, and (549,344) after 500 ms of coasting.
These are approximate visual centers in the unchanged 1024x768 viewport,
not guest telemetry. Track landmarks remained fixed; the baseline separates
car motion from countdown progression and animated spectators.

Input used only the normal browser keyboard route; no additional DirectInput
or WM injection, driver/config edits, clock/capacity overrides or renderer/audio
changes. Original Player.drv retains arrow DIKs 200/208/203/205. Stop followed
the single pulse and coasting observation; no lap or deeper driving was tested.
Guest memory released, browser exited 0 with both output EOFs, and native
supervision reported no leaks. No performance claim is made.

The fixture was partial. The manifest's original generally105.zip SHA-1
`0b2841eb9f3545c22b0f9869a94591d6edd0b26f` supplied 27 missing files;
28 existing files matched the archive and were preserved. All 55 original
payload files and the generated missing manifest were pinned. Game writes
remained in the fresh run's private VFS/registry/profile, with no installation
or EULA action. Node 24 locked build, DirectInput8 creation, physical immediate
keyboard, Worker input focus, terminal Stop and checked load_pe callers passed.

Evidence: `scratch/runs/generally-default-first-driving-runtime-fix-20261212T4008/`.

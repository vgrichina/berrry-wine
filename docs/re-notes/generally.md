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

## Bounded default-browser steering (2026-12-13, 5340)

One fresh ordinary Player / Agari / Start route established a visible left
turn beyond 4008's throttle-only result. Loading reached the time-trial
overlay; one balanced Enter dismissed it, the first red light was captured,
and lights-out preceded the neutral baseline. The car stayed near screen
(495,417) through two neutral captures. Original Player.drv was read only:
DIKs 200/208/203/205 at offset 80, unchanged from 4008.

One Up hold lasted 604.09 ms in trusted DOM events. Its release capture put
the car near (490,393); the following coasting capture put it near (483,367),
following a shallow upper-left path along the right straight. A second Up
hold (609.82 ms) overlapped exactly one Left hold (603.33 ms). The car then
appeared near (460,346), with its orientation and path bending left. After
release it continued nearly horizontally to (428,342), across the inside
road boundary beside the palm strip, before reaching the top hairpin apex.
The start line, building, curbs and road edge stayed fixed. The changed car
orientation, curved path and early crossing of the inner edge distinguish
the turn from the preceding coasting direction and spectator animation.
These are approximate rendered centers in the unchanged 937x773 browser
viewport, not telemetry or an absolute heading/speed measurement. This is
a sequential bounded check, not a matched no-steer A/B or handling-fidelity
claim. Both arrow keys were released before the final observation and Stop;
no lap, menu variant, alternate binding or further original run followed.

The tested source was published Git
`52379b22a8fbf4d25b13d17734b470c8d3b27204`, served and compiled through a
read-only Git view without rewriting the shared checkout. Frozen/foreign
WIP was excluded, not described as a clean physical tree. Canonical module
SHA-256 `ec0105a6bb23c4b4aa909ccd7f136c1261f78dfcc7cdf95ef90d95ba798461f0`
and compiler fingerprint
`68256c3611a8dfdd195369497d88c177d4fe0c81c647076aa054523c4d7962d4`
were independently checked against the pinned Git inputs. Default Worker,
512 MiB memory, deadline clock, audio, renderer and optimizers were retained;
no historical CLI tick override, viewport override or emulator fix was used.
All 55 original payload files plus the manifest matched 4008 before/after,
and all 236 served responses matched pinned bytes. No download, installation
or candidate/config/driver/save change occurred; writes stayed in private VFS.

Stop released guest memory; Chrome exited 0 with both output EOFs, the server
closed and the private profile disappeared. Native supervision, actual outer
terminal wait and lock wait all returned 0, with no tracked leaks. The primary
lasted about 134 seconds inside its fixed 720-second bound plus 30-second
cleanup; 36 recorded process identities were absent afterward. An admission
diagnostic's slot field was null from a copied environment-variable name;
the actual flock command, live process identity and lock receipt establish
slot 3. Notes-only validation passed checked load_pe callers and the canonical
compile; no full build, Windows reference, performance or full-playability
claim. An offline verifier initially omitted static assets from its expected
map; checking those against the same Git pin passed without runtime contact.

Evidence: `scratch/runs/generally-browser-causal-steering-20261213T5340/`.

The [bounded first-lap attempt 5540](generally-owned-lap-5540-20261214.md)
continued ordinary driving around further Agari landmarks but reached the
24-gesture limit with native counter still 0: **UNKNOWN, no completed lap**.

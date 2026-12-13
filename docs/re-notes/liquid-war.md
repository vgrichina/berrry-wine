# Liquid War 5.6.2

Binary: `test/binaries/candidates/liquid-war/LW5/lwwin.exe`, image base
`0x00400000`.

## DirectDraw startup across guest threads

Liquid War creates its only window (`hwnd 0x18001` cooperatively, `0x20001`
with real Workers) on Allegro thread T1. Video-mode selection later runs on the
main guest thread. Allegro bridges the two with a synchronous private window
message:

- `0x00445f60` calls `SendMessageA(hwnd, 0x004bbfa4, callback, 0)`.
- Its callback at `0x0045d470` invokes `IDirectDraw2::SetCooperativeLevel` and
  the mode-selection operations on the HWND owner thread.
- `0x0045d390` treats a zero/failed callback result as an unavailable mode, so
  all fullscreen and windowed candidates eventually become “Unable to
  initialize graphics.”

Before cross-thread `SendMessageA` routing, the callback happened to execute on
the caller's WebAssembly instance. Correct owner-thread routing exposed that
DirectDraw's display width, height, depth, selected-mode flag, cooperative HWND,
exclusive flag, and primary palette were mutable WebAssembly globals. Each guest
thread has a separate instance, so T1 successfully selected 640x480x8 while the
main thread still observed its private 640x480x16 defaults and rejected the
driver.

Those fields now live in the atomic shared-memory `DX_PROCESS_STATE` record.
The window callback therefore retains Win32 thread affinity while subsequent
DirectDraw calls and `GetSystemMetrics` see the same process device state.
`test/test-cross-thread-send.js` writes the record from a real owner Worker and
asserts that a peer instance reads every field.

Acceptance on 2026-08-26:

- `test/test-liquid-war-candidate.js`: 640x480 textured menu, 63 colors, packed
  data/custom assets loaded, and fullscreen `DirectDraw accel` mode succeeds.
- Node `--threads`: three guest threads in Workers, live 640x480x8 primary with
  59 sampled colors, and the same textured menu.
- Isolated Chrome Worker backend: status reports `3 threads in workers`; the
  visible `Liquid War 5.6.2` window reaches the textured Play/Map/Options menu
  without compatibility errors. Diagnostic screenshot:
  `/private/tmp/lw-browser-worker-fixed.png`.

Acceptance update on 2026-09-01:

- `__p___initenv` is now an MSVCRT cdecl alias for the same narrow environment
  vector as `__p__environ`; the original server no longer stops during CRT
  startup.
- `strncat` is implemented as a bounded cdecl append helper; the original
  client no longer stops after the network connect path starts.
- `test/test-liquid-war-candidate.js` now drives the highlighted Play item with
  Enter and captures a single-player arena frame at batch 65000. The current
  proof frame is 640x480 with the expected red/yellow teams, blue map, white
  walls, and timer. Ad-hoc screenshot:
  `/private/tmp/lw-single3-65000.png`.

## Network startup

- The executable imports MSVCRT `_beginthread` through IAT VA `0x0046e114`.
  `node tools/xrefs.js .../lwwin.exe 0x46e114 --code` finds its five call sites.
- MSVCRT's runtime `CreateThread` entry is always its wrapper. In the on-disk
  `test/binaries/dlls/msvcrt.dll`, original VA `0x7800b93e` calls the real
  routine stored at private-block offset `+0x48` with the argument at `+0x4c`.
  This was obtained with `tools/disasm_fn.js` after translating the traced
  runtime VA by the DLL load delta.
- The network retry worker's real entry is `0x00414d40`. It calls
  `0x00419090`, which creates a TCP socket, binds it, connects it, applies
  socket options, and enables `FIONBIO`. Its argument structure contains the
  server address inline at `+0x04` and the port at `+0x14`.
- `0x00414c50` allocates that structure, starts the worker through
  `0x0041aeb0`, waits on status at `+0x18`, and reads the result at `+0x24`.

## Single-player control A/B and frame counter (2026-10-10)

At `--batch-size=100000 --tick-ms-per-batch=20 --thread-slices=4` the main menu
(Play highlighted) is up by batch 1760. Enter at 1761 (`keydown:13`, then
`di-keyup:13` + `keyup:13`) gives the arena by 1963. Capture it with
`png-pixels`: the default `--png` shows the empty desktop for this app.

**Steering is proven by A/B, not by a before/after pair.** The arena simulates
on its own, so a single capture pair cannot tell input from autonomy (the
2026-10-03 limit). Two runs of one command differ only in a held Right
(`keydown:39` + `di-keydown:205`, batches 2000-2250):
- with the hold, the red cursor goes from about (125,120) to (215,100) and the
  red army stretches after it;
- without it, the cursor stays put.

Menu and arena captures are byte-identical between the runs, and the
difference grows only while the key is held.

**Frame counter.** One frame is one `Lock` (returns to `0x45d5d2`) / `Unlock`
(returns to `0x45d7cf`) of surface `0x08011038`. That gives 186 over batches
2000-2400, and present-distinct (slot 7) counts the same 186, which is
**23.3 frames per guest-second**. At a 10 ms tick with the same guest-time
schedule: 183 over 7.85 guest-s, 23.2/s. So the rate is the game's own pace.
Evidence: `scratch/runs/20261010T0610Z-liquid_war-control-frames`.

## Ruled out

The short-lived thread stream seen after entering Net game is not a thread
scheduler failure. It is Liquid War retrying `127.0.0.1:8035` after a queued
Enter remains logically down across the transition to the network-settings
menu and activates Start game there too. Loopback is deliberately local to one
emulator process, so that address cannot reach the separate server process.

For headless input, a one-batch `keydown` followed by `di-keyup` releases the
DirectInput state without leaving a delayed `WM_KEYUP`. This reaches the
settings screen, where the room host address can be entered before Start game —
`10.0.0.1`, or the short form `10.1`, which `$vsock_parse_ipv4` widens the same
way real Winsock does, so there is less to type into a guest menu. The fixed
reproduction is encoded in `test/test-vlan-match.js`.

The current two-process path reaches the waiting room with the player listed,
and the server accepts and exchanges protocol bytes. It has not yet been
promoted to a gameplay test because the lobby's "Start now"/"Play" activation
still needs a reliable headless route.

## First local browser steering and release (2026-12-12)

Fresh Chromium, published main `6d0fae27fa31befb3ad36fc7ff85b5b5335d0c80`,
module SHA-256 `d9e4297ce032b9431e655bdf5b2d656fb21e99dab386be363e6e8d32fd03e867`:
the registered `liquid_war` client already supports the requested first local
arena control. No emulator change was needed. Evidence:
`scratch/runs/liquid-war-browser-first-steering-runtime-fix-20261212T4044/`.

The original archive matched SHA-1
`d9e79831f40b3d10db0d0a43076f0ef24e9629c1`. Recovery filled missing files only;
the three surviving originals matched the archive. All 51 original files,
the existing common MSVCRT, and the browser manifest were unchanged afterward.
Read the shipped `readme.txt`, `doc/html/rules.html` and `options.html` before
controls. The manual describes moving the team's cursor, configurable direction
keys, autonomous fighters, and the default wave effect. No settings were changed
and no license acceptance was encountered.

Ordinary Launch reached the textured menu with three Workers, the default
deadline clock and registered renderer, and a running 11025 Hz audio context
(audible output was not independently checked). Two brief mouse clicks aimed at
Teams left the main menu visible; the first acquired pointer lock. These do not
prove Teams-menu mouse activation. One balanced trusted Enter selected local
Play and reached the first arena. No Net game, server or lobby was selected.
The shell did attempt its background local auth/signal HTTP URLs, which returned
404; no successful network room or guest network game is claimed.

The only arena steering was one ordinary trusted DOM ArrowRight down/up,
235.045 ms apart, through the production browser bridge. There was no separate
WM/DirectInput injection, queue clearing, callback forcing, or clock, renderer
or audio override. Five selected screenshots identify the red cursor by its
eight bright rim dots, independently of moving army pixels:

| Observation | Cursor center, browser pixels |
|---|---|
| Neutral first | (143.55, 331.84) |
| Neutral 369 ms later | (143.38, 331.94) |
| While Right held | (151.81, 332.75) |
| Released | (157.14, 332.98) |
| 309 ms after release observation | (157.63, 334.00) |

The 1,998 pixels of the outer arena outline were identical across those five
images. Cursor measurements allow two pixels for waves and rasterization;
the roughly fourteen-pixel rightward displacement exceeds that uncertainty.
The neutral cursor stays put, moves right during the hold, and retains its new
location after release. Observation JSON precedes screenshot acquisition, so
these are not exact guest simulation timestamps. Army following is **not
established** by this short sequence; autonomous fighters and waves keep changing
the surrounding image. Gameplay stopped immediately after the release-persistence
observation. The guest memory was released, Chromium exited zero with both pipe
EOFs, and its temporary profile was removed. No further gameplay run followed.

Node 24 locked full build reproduced the tested module. Owner-thread send,
shared DirectDraw state/mode/cooperative-window, production keyboard lParam and
focus/release checks passed. The supplementary extracted
`test-input-retrieval-order.cjs` failed on an unmodeled
`shared_post_queue_enqueue_observed` seam in unchanged published inputs; the
fixture and production queue were left untouched. The historical candidate
test was read, not rerun with its old CLI key-up shortcut. The first offline
image checker incorrectly assumed the textured inner border was static and
used dark pixels contaminated by another cursor; its failure is retained.
The final checker uses the outer outline and the red cursor's eight rim dots
on the same original screenshots, without another runtime attempt.

## Bounded local army-following check (2026-12-13, 5352)

Army following remains **UNKNOWN** after one ordinary default-browser local
Play route. No emulator fault or repair is established. Cursor movement was
already earned in 4044 and is not new progress here. Evidence:
`scratch/runs/liquid-war-browser-army-following-20261213T5352/`.

Read the shipped `readme.txt`, `doc/html/rules.html`, `options.html` and
`algorithm.html`: individual fighters seek the cursor through a distance
gradient, can be blocked by other fighters, and the default waves are a visual
effect. Kept the original teams, map, configuration, Worker backend, 512 MiB
memory, deadline clock, audio, renderer and optimizers. Used a fresh private
browser profile/VFS/registry, `defaultViewport:null`, ordinary Launch and one
balanced trusted Enter for local Play; no network room/server/lobby or settings
menu. All 52 payload/common-CRT pins and the existing manifest matched 4044
before and after; no download, installation or candidate-state write.

The current screenshot places the eight-dot red cursor near (127,354), inside
the upper-left red army. After visual inspection, the bounded sequence captures
two neutral observations 731 ms apart, two separate trusted ArrowUp holds of
605.410 and 609.495 ms toward the open upper part of that chamber, and released
observations, then immediately Stops. The released observation window was
2,496 ms after the final hold's capture. The cursor moves to roughly (127,315)
and remains there. These are approximate browser coordinates, not guest
telemetry; the observation JSON precedes screenshot acquisition.

The 1,740 pixels of the outer arena outline are identical across the six
sequence screenshots. Interior wall/water textures animate and are not static
references. During neutral observation the red boundary and yellow/green front
already change. After input the red mass stays in its upper-left chamber while
its edges and the yellow/green front continue changing. There is no clear
fighter redistribution toward the newly raised cursor that can be separated
from autonomous combat and waves. No army pixel threshold, conversion, score,
victory, matched A/B, full-playability or performance claim is made.

Tested published Git `4fc04efcc0a66553cca6d48d931beb78fd249d5f`, canonical module
SHA-256 `e81ee2e810c060880512b137a1c30b3d496b0c130eb16652465c5b9214936190`.
Node 24 locked canonical compilation, all 160 actual compiler inputs, compiler
fingerprints and 235 served-response hashes were checked against that Git and
the original media pins. The read-only Git server/compiler view excludes
foreign/frozen WIP without rewriting shared source; this is not a clean
physical-checkout claim. Notes only; no full build or code regression was needed.
The offline verifier initially omitted the `binaries/` alias of the common CRT;
its correction checks the same media pin, without runtime retry.

Stop acknowledged released memory with no pin; Chromium exited zero with both
pipe EOFs, the private server closed and the profile was removed. Native
supervision and its outer helper reported zero, and 51 recorded process
identities were absent afterward. **Full custody remains UNKNOWN:** actual
terminal session 42934 returned 143 after the known native zero, and the
admission/flock wait receipt is absent. PID absence does not replace that
receipt. The roughly 95-second primary stayed within its fixed 720+30-second
bound, but is not labelled healthy. The route is closed/parked; no stale
endpoint contact, custody repair or further original run followed.

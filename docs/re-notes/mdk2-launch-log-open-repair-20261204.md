# MDK2 launcher log-open repair — 2026-12-04

**The run-local log-open race is repaired and finite supervision controls pass.**
One newly authorized original startup observed successful lookup, window,
context and worker-resume boundaries. Its observation ended early because of
a separate monitor false positive, so complete original exit/EOF evidence is
unavailable. No second boot ran. No production supervisor, host, source,
manifest or media changed.

Evidence: `scratch/runs/20261204-mdk2-launch-log-open-repair/`.
This is Windows game emulator compatibility work and guest API tracing only.
The [previous scope](mdk2-bounded-current-startup-20261204.md) remains closed
before runner spawn with `WriteStream fd:null`; none of its processes or
endpoints was contacted. This task's original execution is independent.

## Launcher repair and finite controls

`harness.cjs` synchronously opens numeric stdout/stderr descriptors before
calling the unchanged `tools/native-supervise.cjs`. Each successful open is
owned immediately and closed exactly once in `finally`, including when the
second open or supervisor spawn fails. Receipts record numeric admission,
close calls and subsequent `EBADF` checks.

Before any game launch, `controls.cjs` demonstrated:

- An actual finite Node child through native supervision, stdout and stderr
  markers, actual child/wrapper exit **7**, both child-output EOFs, and all
  tracked PIDs absent. The native level was `pdeathsig`.
- A nonexistent second-log parent: `ENOENT`, first descriptor closed once,
  and no supervisor invocation or child launch.
- A nonexistent spawn cwd: an actual native supervisor spawn-error receipt,
  no child PID/leak, and both descriptors closed once.

`controls.json` and the three scoped receipt directories retain these checks.
The pending asynchronous stream opening was a caller error; production
supervision was not changed to accept it.

## Admitted bytes and bounded command

The retained canonical `current.wasm` is 2,629,457 bytes, SHA-256
`6de09a65ae03c73a6230e7e5a8f3bed4a115efe9ab235bc04e80f3e2b2668103`.
Its exact producing manifest/compiler/build fingerprints and 152 source inputs
are preserved in `producer-facts.json` and `producer-pairing.json`.
Git `21b81dcffc7c991d4a3348da72192ead7c662fe8` plus `producer.patch`
reconstructed all 1,889 producer recovery paths byte-for-byte. Unrelated later
WAT changes were not treated as changes to these compiled bytes.

Current runtime admission uses Git `d162075d6` (full ID in `pairing.json`),
`runtime.patch` and 250 initial pins. All consumed repository bytes were
checked after closure; 33 additional consumed paths have a supplemental patch
and pins. `consumed-recovery.json` verifies all 283 paths from the recorded
Git anchor and both patches without checkout, clone, worktree or source-tree
snapshot. The 148 actual CommonJS loads include 22 pngjs dependency files,
whose exact hashes are in `npm-consumed-pins.json`; package-lock and Node
binary/version identities are retained. The observed WebAssembly compile
matches the admitted module exactly; both guest instances used 512 MiB.

`media-pins.json` preserves the unchanged local manifest, 27 companions and
separate original executable. The executable SHA-256 is
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`;
scripts.zip is
`cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`.
All 29 path identities matched before and after; seven were actually observed
through the file-read instrumentation. Other media pins establish admitted
source identity, not proof of actual consumption. Existing launcher-origin
config was preserved; there was no force compatibility or historical override.
Recovery uses the [original acquisition recipe](mdk2-demo.md#source); this
task downloaded or copied no media.

`command.json` is the literal single original command: registered
`mdk2_demo`, direct `mdk2Main.exe`, cwd `c:\mdk2demo`, retained module,
`--no-build --no-threads --gl-renderer=software --batch-size=100000
--tick-ms-per-batch=200 --max-batches=10 --max-seconds=90`.
The six requested APIs and bounded library/lookup strings were traced through
batch ten only. `--no-close` prevented the runner's default synthetic WM_CLOSE.
No input, menu/tutorial route, snapshot or cap extension occurred.

## Actual guest boundaries

`api.jsonl` retains 372 selected authoritative API returns. The first actual
guest boundary is `GetVersion`, instance zero at entry `0x4800a5`.

| Boundary | Actual observation |
| --- | --- |
| Library loading | Five `LoadLibraryA` returns, all nonzero; opengl32.dll handle `0x62d63c` |
| Lookups | 361 `GetProcAddress` returns, all non-NULL; 352 on opengl32.dll and five GDI pixel-format/swap entries |
| Historical misses | All 212 exact names from the bounded static inventory observed with nonzero returns, including `glAccum` |
| Window | `CreateWindowExA` requested 640×480 and returned HWND `0x10001` |
| Context creation | `wglCreateContext(0x310001)` returned `1` |
| Context binding | `wglMakeCurrent(0x310001,1)` returned `1` |
| File-worker suspend | `SuspendThread(0xe1000)` returned previous count `0`, return address `0x453417` |
| Post-video resume | `ResumeThread(0xe1000)` returned previous count `1`, return address `0x4534a9`, after context bind |

The earlier CRT `ResumeThread` is recorded separately at `0x481308`.
Completion is supported by advancement through window/context/bind and the
post-video resume, not merely by counting successful lookups. The historical
export-rejection blocker is absent on this exact admitted pairing. No selected
NULL/failure or guest trap was observed in the retained interval; no transitive
GL semantic, rendering, browser or gameplay acceptance follows.

I personally inspected the sole final `startup.png`: 640×480, uniformly light
gray, without visible logo/menu/gameplay. It does not show rendered game
content and does not establish a GL defect.

## Early monitor stop and cleanup limits

The original scope ran at 03:54:48 UTC. Its independent identity monitor
incorrectly included the runner's dynamic `/proc/652186/stat` observation as
immutable code. Its changing bytes triggered supervisor SIGTERM after about
0.5 seconds, before the ten-batch/90-second cap. No consumed repository code
drift was found: all admitted pins and consumed repository reads matched at
closure. The OS observation mismatch is retained in `identity-ambiguity.json`
and explicitly classified as a monitor false positive in `closure.json`.

Native supervision records wrapper PID 652179 exiting by **SIGTERM**, with
tracked child 652186 cleaned and `leaked:false`. The original wrapper also
received SIGTERM and retired before publishing the child close/EOF receipt.
Actual runner OS exit/signal and stdout/stderr EOFs are therefore **null**.
`observer-exit.json` records JavaScript exit callback code 1; that is not
substituted for an OS exit or pipe EOF. Completed batch count is unknown.
The launcher itself exited 143 after another false-positive signal during
finalization; its descriptor `finally` had already closed both logs once.

Closure independently found wrapper, runner and weighted slot-holder 652168
absent. Slot 1 was successfully reacquired nonblocking and immediately
released. Disk admission was 10,429,136,896 bytes; native runtime samples
stayed at least 10,545,643,520 bytes, above the 6 GB floor. No endless slot
wait occurred. Box ID/state/expiry/stop receipt are all **null**.

The executed scripts are preserved as `launch-attempt.cjs` and
`pipe-attempt.cjs`. The subsequent local repair excludes external OS reads
from code monitoring, sends at most one stop request while supervision is
active, and keeps wrapper/launcher cleanup alive through termination.
An actual finite non-game deadline control then proved child/wrapper exit
**9**, both EOFs, descriptor closure and tracked-process absence. This did
not rerun the original. `one-attempt.guard` still prevents reusing this scope.

The observation is recorded as **harness-error**, with the positive guest
boundaries above preserved separately. There is no complete original exit/EOF,
cap-completion, rendering, input or playability claim. Only this document was
committed; all production code stayed read-only, so no additional build was
required.

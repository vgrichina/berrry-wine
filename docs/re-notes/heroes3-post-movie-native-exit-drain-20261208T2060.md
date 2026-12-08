# Heroes III native cleanup and ExitProcess after ordinary movie dismissal (2060)

**Native UI exit proved.** One fresh compatible route displays BUYNOW's
PRESS ANY KEY TO EXIT prompt. One balanced ordinary Escape pair dismisses it.
The requested ordinary 400-batch drain then reaches the game's own
`ExitProcess(0)` at batch 5414, before exhausting those credits. All four guest
worker threads have already ended. No CLI Quit was sent and no causal emulator
teardown defect was established or fixed. CPU/FPS remain null.

This is Windows 98 emulator compatibility engineering. Guest inspection and
emulated input identify behavior the emulator must implement. There was no
extra day, battle, checkpoint, guest function invocation, guest memory patch,
queue clear, forced ExitProcess, thread kill, movie skip, clock jump or Wine
reference. Closed 2048/2052 scopes were not contacted. The entire rejected
2048 final shell batch, every part and its three /tmp text helpers remain
untouched; no cleanup or finalization of that task was retried.

Evidence: `scratch/runs/heroes3-post-movie-native-exit-drain-20261208T2060/`.

## Source, preflight and admission

Published source e8b3ba212c003c4113d999b53966e339eb7d2494 was freshly verified
against origin/main before admission. Actual module SHA-256 is
fa36c99757de8a3e6033d1a9cce697d3e595d56f02a320d6336483568513a96c;
actual caller blob is 37653e118d13261185e3bc60c3e7e16c181fe47d, Node24.22.1,
empty guest-host environment. The immutable source-read audit identifies the
code actually loaded. Local performance overlays were not published runtime.
Existing module and compatible seed4700 are referenced by path and hash in
recovery.json; no module/seed/media copy, fingerprint rewrite or repo copy.

Before the game, every planned request shape was validated with printable
string IDs and finite bounds. The production input-state positive/negative
fixture checks its exact action/id-only schema, rejects numeric IDs and extra
fields, and proves no work/clock mutation. An authored native PE then executes
all 20 real stdin-protocol requests, including the exact memory/state eval,
counter arm, terminal observer registration, snapshot, input-state, PNG,
700/1/400 STEP sequence and balanced Escape dequeue/dispatch, followed by a
normal acknowledged CLI Quit. The optional button-ID injector is absent.
Those fixture results are protocol checks, not a Win32 contract-fix fixture.

Preflight also corrected a terminal observer's assumption that the private
readInputState helper was exported: the observer now copies queue counts from
the retained production read getter. A host-only fixture checks that wrapper
without clock reads or mutation. A second fixture launch attempt was refused
by the supervisor because the original receipt already existed, before any
second fixture host started; no closed endpoint was contacted. Both setup
limits are retained explicitly. Neither occurred in the sole game scope.

Game bounds: max6000 batches, max95 seconds; each request45 seconds; prompt
review35 seconds; independent supervisor135 seconds plus15 cleanup; two global
weighted locks. Diagnostics after Escape cannot suppress the planned drain.
No malformed game request, diagnostic rejection, timeout or early CLI stop.

Before STEP, after all serializers and before CLI reset, actual restore equals
all512MiB including zero pages, all8x4415 ordered mutable globals and all19
complete canonical host JSON graphs plus every blob. Module, seed and all24
media hashes match before and after the game. Diagnostic count slots are armed
after restore; only emulator diagnostic slots change.

## Actual native closure

The ordinary System Options4800/4820, QuitDesktop4850/4870 and confirmation
4900/4920 pairs reach the same native exit movie. The reviewed5400 PNG shows
PRESS ANY KEY TO EXIT. Native state is movie50, handle0x02476300, secondary0,
frames1/current1, loop1/active1/gate0. No closed-handle prerequisite is used.

At5400 keydown27 and keyup27 each ACK and actually dequeue/dispatch as
WM_KEYDOWN/WM_KEYUP to hwnd0x10001. Native WndProc0x4d1d14 and converter
0x4c7440 each count2; dismissal0x52d657, SmackClose0x99db20 and its return
landing0x52d66c each count1. Actual smackw32 loadAddr0x998000 and the original
DLL identify that export. At5401 both handles0/active0, physical and async
Escape UP, mouse buttons0 and renderer queue0. Guest event ring1/2 is still
live at this boundary, so this boundary alone is not all-queues-empty proof.

Request `h3-2060-16`, `{"action":"step","n":400}`, is actually sent with a
string id at5401. Main continues through the native post-key fade (5401 EIP
0x590a07), then cleanup landing0x4cabbe and cleanup entry0x4cdcd0 each count1.

The remaining Miles workers end through their native ThreadProc returns,
explicitly reported as DWORD0/host-return-sentinel for T3 and T1. The native
shutdown calls SetEvent(0x0e000000), then
WaitForSingleObject(0x000e1006,0xffffffff), returning raw0, and closes those
handles. It later calls SetEvent(0x000e0001), then
WaitForSingleObject(0x000e1001,0xffffffff), returning raw1, and closes both
handles. These values are literal API observations, not a new wait-contract
qualification. At5411 all T1/T3/T2/T4 are exited before main ends. T2/T4 had
already called native CRT ExitThread(0), return0x59b900.

The main native API record is:

```text
[API #14754140] ExitProcess(0x00000000) [esp=0x074fc62c ret=0x0059a7c2]
frame=[+0:0x59a7c2*i,+c:0x59a70a*R,+1c:0x4cdf6f*R,+2c:0x4cabc5*R]
[Exit] code=0
```

The pinned original h3demo.exe import call at0x59a7bc targets ExitProcess
through IAT0x5b4170, with return address0x59a7c2. Native cleanup calls the CRT
exit path0x59a6fd at0x4cdf6a. It therefore does not return to0x4cabc5;
that count and the nonreturning ExitProcess landing count remain0. No faithful
WinMain return is claimed. Stack-scan candidates are contextual evidence,
not immutable call tokens; the actual API entry/argument and native code
identity establish guest termination. Stats reports5415 batches; terminal
tickState is5414/EIP0. The drain ends early because the guest exited normally.
The command transcript contains no CLI Quit and no subsequent endpoint query.

## Released state and limits

Final physical/async Escape are false, mouse mask0, scheduled/pending/
cross-thread/renderer queues0 and all native post queues0. The optional
button-ID injector is null (absent), not an unread populated queue. Native
cleanup frees the guest event manager and clears0x5fc82c at0x4cdf3f, so its
ring is no longer extant at exit; no fabricated final read/write equality is
claimed. The host-exit observer copies only this released state and does not
prove thread termination by itself; the earlier native returns/API records and
5411 scheduler record provide that proof. One main-owned critical section
remains reported at process exit; it did not prevent the native ExitProcess.
No DestroyWindow/PostQuitMessage receipt is required or claimed here.

2052's malformed numeric-id diagnostic really did abort before its drain;
2048 really sent no Escape. Their native-exit-negative results stand. This
fresh scope completes the previously missing cleanup observation. It establishes
no emulator teardown contract bug and changes no maintained runtime code.

Run-local checks pass actual restore, source/media identity, preflight,
balanced input, native termination and closure. Main host/supervisor code0,
signalnull, both EOF, tracked PIDs absent, helper chains joined and two weighted
locks released. Sampled disk minimum18.665GB exceeds the1.5GB floor.
No locked-build or runtime-fix test claim applies to this documentation-only
change. One game PNG plus a tiny fixture PNG; no new snapshot/module, heavy
observer, WARP, box, transfer, benchmark or worker. Box ID/state/expiry/create/
stop receipt all null; capture exception remains pending; CPU/FPS null.

Only this unique note is committed. The heroes3-demo.md append preserves its
foreign prefix and remains unstaged. The heroes3_demo entry records native
closure without claiming a CPU/FPS measurement. Immediate strict SSH pull/push
status is in publication.json. Four foreign WIP blockers are literally
lib/gpu-stream-webgl.js, lib/host-audio.js, lib/host-imports.js and
tools/snapshot-coverage.json. Foreign GPU/audio/imports/coverage/runtime WIP,
test/run.js foreign hunks and its exact two CLI hooks are untouched.
Ownership is released and result.json is written last; single-task worker stops.

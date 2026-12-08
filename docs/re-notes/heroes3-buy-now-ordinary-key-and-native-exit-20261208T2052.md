# Heroes III ordinary Escape dismisses BUYNOW; native exit unproved (2052)

**Goal unmet; ordinary key dismissal proved.** One balanced Escape pair reaches
the native handler, calls SmackClose, returns from it, and clears both movie
handles. Native process closure remains unproved because this investigation's
controller aborted its planned drain on a malformed diagnostic request. No
emulator contract defect was established and no runtime correction was made.
CPU/FPS remain null.

This is Windows 98 emulator compatibility engineering. Guest inspection and
ordinary emulated input identify behavior the emulator must implement. No extra
day, battle, checkpoint, guest function invocation, guest memory patch, queue
clear, fake ExitProcess, thread kill, movie disabling or Wine reference occurred.

Evidence: `scratch/runs/heroes3-buy-now-ordinary-key-and-native-exit-20261208T2052/`.
The single fresh scope uses published runtime e8b3ba212c003c4113d999b53966e339eb7d2494
(origin/main verified unchanged), module
fa36c99757de8a3e6033d1a9cce697d3e595d56f02a320d6336483568513a96c, exact caller
blob 37653e118d13261185e3bc60c3e7e16c181fe47d, Node24.22.1 and empty environment.
The source inventory, immutable Git read audit, args and recovery record identify
the actual code. No old incompatible module, fingerprint rewrite, repo copy or
new snapshot/module/media copy was made. Local performance overlays were not
promoted to published runtime. Foreign work and UT2040 ownership are untouched.

Before STEP, after all serializers and before CLI reset, actual restore matches
all512MiB (13172 populated/117900 zero pages), all8x4415 ordered mutable globals,
and all19 complete canonical host JSON graphs plus every blob. Module, seed
and24 media hashes match before and after the run. The same seed4700 is referenced
in recovery.json; no 2048 snapshot exists or is invented.

The three ordinary UI pairs are System Options4800/4820 (727,310), QuitDesktop
4850/4870 (450,493), confirmation4900/4920 (358,350). Their actual dequeue and
dispatch records are retained. The run steps700 batches to5400. The personally
reviewed PNG visibly says PRESS ANY KEY TO EXIT. Actual state: movie50,
handle0x02476300, secondary0,800x600,frames1/current1,loop1/active1/gate0.
There is **no closed-handle or EIP admission condition** before Escape.

Built-in diagnostic counters are explicitly rearmed after restore through
set_count; only emulator diagnostic slots/flags change, not guest program data.
This avoids the older restored-counter limitation. Before Escape, native
SmackWait0x99f840 and return0x52e930 each count718792; SmackDoFrame0x99dc70
and return0x52e960 each356; SmackNextFrame0x99e440 and landing0x52ea03 each356.
These are phase totals, not ordered call tokens or a timing qualification.
Original DLL export RVAs plus actual smackw32 loadAddr0x998000 identify them.

At frozen5400, ordinary keydown27 and keyup27 each ACK queued. STEP1 actually
dequeues both at5400: WM_KEYDOWN0x100/wParam0x1b/lParam0x00010001 and
WM_KEYUP0x101/wParam0x1b/lParam0xc0010001; both dispatch to hwnd0x10001.
The WndProc key branch0x4d1d14 and native input converter0x4c7440 each count2.
Accepted movie dismissal0x52d657 counts1; native SmackClose0x99db20 counts1;
its return landing0x52d66c counts1. At5401 both handles0, active0, physical
Escape false, async Escape false, buttons0 and renderer queue0. This supports
the native dismissal/SmackClose return chain using the preserved original
callchain in2048; it is not an ordered argument/call-pair trace.

**Controller failure, literal:** request12 was
`{"id":12,"action":"input-state"}`. The actual source requires a printable
**string** id and rejected it with
`input-state needs only action and a printable id (1..128 bytes)`.
The driver catch then issued ordinary CLI Quit at5401. Its planned400-batch
STEP drain was never sent. Main EIP0x590a07/quit0 remained live; guest ring
read1/write2 retains an event (consistent with the ordinary keyup), so all
queues empty is NOT claimed. Scheduled/pending/cross-thread/button/post-queue
authority was not obtained. Native cleanup0x4cabbe/0x4cabc5/0x4cdcd0 counts0
within this short window; ExitProcess or faithful main return and all native
threads ending are unproved. T1/T3 remain active at their original waits;
T2/T4 exited through native CRT ExitThread(0). This is insufficient execution
after dismissal, not evidence that native cleanup is stuck or a Win32 bug.

No second original, closed-endpoint contact, diagnostic-request retry or guest
correction was performed. The exact requested operation
H3-BUYNOW-LOOP1-ORDINARY-KEY-DISMISSAL-AND-NATIVE-EXIT remains unresolved at
native closure. Dismissal is now positive; the remaining observation is native
post-dismissal return/cleanup/ExitProcess under ordinary STEP drain.

Historical limits remain unchanged:2008 quit-at5600/main0x52d5e9/black4999 is
CLI-bound closure, not native exit.2044 reached native BUYNOW decompression
at5030 before cleanup; two native CRT workers ended, initial waits remained.
2048 displayed loop1 prompt but wrongly gated Escape on handle0, so no dismissal
was sent. Their closed process scopes and negative native-exit verdicts stand.
The entire rejected2048 final shell batch, all its parts and its three /tmp
text files remain untouched; no cleanup/finalization was retried or redone.

Supervisor and native host code0/signalnull/bothEOF, all tracked PIDs absent,
no leaks and two weighted locks released prove this CLI scope joined only.
Finite watchdog and disk guard were active; sampled minimum18.648GB exceeds
the1.5GB floor. Run-local checks cover actual restore, source/media identity,
positive ordinary key/native counters, literal controller failure and closure.
These are evidence checks, not an authored Win32 contract fixture. No code change
means no locked-build/app-fix qualification claim.

Only this unique note is committed. The heroes3-demo.md append preserves its
foreign prefix and remains unstaged. Immediate strict SSH pull/push is recorded
in publication.json. Four foreign WIP blockers are literally
lib/gpu-stream-webgl.js, lib/host-audio.js, lib/host-imports.js and
tools/snapshot-coverage.json. No stash/reset, whole-file adoption or workaround.
One PNG, small inputs/logs, no boxes/transfers/heavy observers/WARP/workers;
box ID/state/expiry/create/stop receipt all null. Capture exception remains
pending. Ownership released; result.json written last; single-task worker stops.

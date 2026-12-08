# Heroes III native desktop quit: exit-movie boundary (2044)

Native UI process exit remains unproved. No emulator contract defect was
established and no runtime fix was made. The new named remaining operation is
**H3-BUYNOW-SMK-COMPLETION-AND-DISMISSAL**: complete/present the native demo exit
movie and observe its ordinary return before attributing a process teardown
failure. CPU and FPS remain null.

This is Windows 98 emulator compatibility engineering. Read-only guest
inspection and emulated input identify behavior the emulator must implement.
No extra day, battle or gameplay checkpoint was pursued. Wine was not used.

## Exact historical failure

The 2008 scope remains literally
`scratch/runs/heroes3-native-engine-cpu-and-directdraw-perf-integration-20261208T2008/normal-quit-e8-close-scope`.
It restored the ordinarily earned current-game seed at 4700 under published
base e8b3ba212c003c4113d999b53966e339eb7d2494 and module
fa36c99757de8a3e6033d1a9cce697d3e595d56f02a320d6336483568513a96c.
Inputs were mouse movement at 4700/4750, System Options down/up at
4800/4820 `(727,310)`, QuitDesktop at 4850/4870 `(450,493)`, and confirmation
at 4900/4920 `(358,350)`. The paired button edges were actually polled.
The confirmation PNG shows the check/cancel dialog over Quit to Desktop.

The 4999 PNG is black. That proves pixels, not DestroyWindow or process exit.
The run reached its 5600 bound, main EIP `0x0052d5e9`; T1 and T3 remained
active/waiting, T2 and T4 had ended. Native supervisor exit 0 is host CLI
closure at the bound, not native UI exit. Ordinary authenticated CLI Quit is a
separate operation and has not been relabeled. Historical evidence is unchanged.

## One fresh short investigation

Evidence: `scratch/runs/heroes3-native-desktop-quit-lifecycle-blocker-20261208T2044/`.
The sole fresh guest scope restored the same compatible seed/module, used the
same three paired UI gestures without map panning, and stopped at 5030.
Bounds were guest max-seconds 60, outer deadline 85 seconds plus finite cleanup.
The supervised command ended normally, signal null, leaked false; both weighted
emulator locks were released. No endpoints were revisited after scope closure.

Immutable Git reads used the prior inventory: runtime base e8, local observer
inventory 7bde72081, and exact caller blob
37653e118d13261185e3bc60c3e7e16c181fe47d. No performance observer was armed.
The later de77/961326517 instrumentation is local and was not promoted to
published runtime or executed here. The inventory, per-read audit, before-run
module/seed hashes, exact arguments and recovery metadata are retained.
All 24 registered media files have complete hashes and manifest mappings;
these were observed after the run, with all file ctimes/mtimes predating it,
not asserted as a hermetic before/after media custody proof. No source tree,
media copy, new module or new snapshot was created. Relevant shared-worktree
binary diff is retained as unexecuted context, not adopted source.

At 4900/4920 the confirmation edges were routed and actually polled. T2/T4
returned via native CRT `ExitThread(0)` at return address `0x0059b900` and were
reported exited by 4956. T1/T3 remained at their pre-existing waits
`0x008414e1` / `0x0085ed13`. Main remained **running**, decompressing assets
at `0x005977e1` / `0x005979c9`, rather than waiting on these workers.
At 5028 it read `VIDEO.VID` at offset `0x8309d0`, followed by its header and
frame bytes. The archive's exact directory entry at that offset is
`BUYNOW.SMK`. The fresh final main EIP is `0x009a6354` inside the loaded
native Smacker DLL (original VA `0x1000e354`). Black pixels persisted at 5020.
There is no healthy native exit receipt.

## Native control flow

`native-callchain.txt` and `static-facts.json` preserve read-only PE facts;
these addresses are guest image VAs, not compiler-placed emulator regions.
The quit tail `0x004cab97` clears the display through the guest renderer,
then calls `0x0052d4a0` at `0x004cabb9`, with ECX=50 and an 800x600 rectangle.
Only after that call returns does `0x004cabbe` call cleanup `0x004cdcd0`.
Movie-table entry 50 names `buynow`. The archive header is SMK2, 800x600,
one frame. This explains a native operation before teardown; it does not
establish that a black output is correct.

The historical endpoint `0x0052d5e9` is inside this general movie/input loop,
not a Win32 thread-wait call. It polls guest events with `0x004c78c0` and
messages with `0x004d1df0`. The latter calls `0x0052d8a0`, which services the
movie through `0x0052e900`: native SmackWait, SmackDoFrame, frame-index tests,
SmackNextFrame and SmackClose. With no movie/Bink handles, the loop can still
branch back at `0x0052d618`; accepted guest event types 1/8/32 have an exit
path through `0x0052d657` subject to the guest's own gates. Thus a one-frame
exit resource and a subsequent native input loop must be distinguished from
Win32 teardown. Static paths do not prove which gate held in the old run.
No extra post-movie dismissal input was tried in this bounded task.

## Diagnostic limit and disposition

The pinned caller restores saved `api_log_on=0` and reapplies it only when
`--trace-api-counts` is requested. This run requested filtered API tracing
without counts. Consequently main `Stats: 0 API calls` is a diagnostic
limitation, not absence evidence for DestroyWindow, ExitProcess or any API.
New cooperative T2/T4 did retain their API logs and provide the positive
ExitThread observations above. The shared current test/run.js already has a
broader diagnostic-policy repair amid foreign WIP; it was not adopted or edited.
A future bounded investigation can use existing `--trace-api-counts` on the
same pinned caller, with copied live movie state/call chain and native display
publication, then the native dismissal path. That is a new operation, not a
retry against this closed scope. No Win32 contract correction or Windows
reference request is justified by the present evidence alone.

Run-local checks passed identity, exact archive offset positive/negative,
actual endpoint/thread facts and supervisor closure. They are evidence checks,
not authored Windows contract fixtures or runtime qualification. No code change
means no code build/test claim. The two prior CLI hooks in shared test/run.js,
UT2040 OpenGL work, and all foreign GPU/audio/imports/coverage/runtime changes
remain untouched. The per-app index append preserves its foreign prefix and
stays uncommitted; only this unique note is committed.

Immediate strict publication is recorded in publication.json. The known foreign
pull blockers are literally `lib/gpu-stream-webgl.js`, `lib/host-audio.js`,
`lib/host-imports.js`, and `tools/snapshot-coverage.json`; no stash/reset,
source-copy workaround or conflict takeover is authorized. No box was allocated:
box ID/state/expiry/create/stop receipt are all null. Capture-box permission
remains pending; no transfer or heavy capture was attempted. Ownership is
released at task end; result.json is the last evidence artifact.

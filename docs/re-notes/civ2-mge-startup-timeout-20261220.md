# Civilization II MGE: Worker startup timeout investigation

Outcome: **passed** for the requested default-browser Worker startup, original
New Game/Romans/Settlers/Rome/city order/audio/ordinary Quit route. Generic fix
`fabb2b87d1e46b0acd3dc9f3a1251c74cf0705bf` is published. The failed diagnostic
baseline below remains failed.

Evidence: `scratch/runs/P1-civ2-mge-startup-timeout-20261220/`.
Started: `2026-12-20T19:32:18.085Z`; candidate: `civilization-2-mge-win32`.
Guest input and read-only original-code inspection serve Windows 98 emulator
compatibility only.

The predecessor's closed original remains failed: after unchanged Heralds OFF
OK, Worker 0 stopped answering a slice under the default 100000-block
configuration. The existing 60000 ms
timeout fired at 19:25:03, followed by forced retirement at 19:25:13. The grey
window, waveOut open and `ir41_32.dll` resource message do not identify a codec,
GDI or interpreter defect. Its process/native exit 0 does not establish normal
Quit. No old endpoint, cancelled worker23036 or worker49339 is reused here.
The published optional-NE mapper correction `7953173b6` addresses a different
Win16 startup refusal; it is not evidence that the Win32 timeout is fixed.

All 158 registered media paths (749051056 bytes) and all 12 disc tracks were
rehashed against the retained inventory. Production mixed-mode `openParts`
also passes. The executable remains SHA-256
`f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`.
Original configuration, Indeo and disc data are unchanged.

Before any fresh original, offline controls exercised the existing
`tools/profile-game-workers.js` sampler on authored busy JavaScript, an
Atomics.wait caller and a tight Wasm loop. All three are captured. A separate
control exercises the production WorkerLink/broker/shared recorder and retains
the actual RPC wait and result. The existing nested-wait diagnostic test passes.
The separate MIDI timing suite fails its disabled-clock oracle at the ordinary
`waitForResponse` performance read; no all-tests-green claim follows.

Two failed sampler controls are retained: the initial about:blank fixture lacked
cross-origin isolation, and the next expected a native Atomics.wait frame that
Chrome omits. The successful control uses an isolated page and a named
JavaScript wait caller. These controls are diagnostic validation, not game or
host-contract regression evidence. They used Puppeteer close/profile removal
without native-supervise receipts; that limitation is recorded.

The diagnostic original admitted all three emulator slots at 20:13:47 UTC,
then pulled and compiled published `4e92eb58e20dd758e77a44a81fbb70d2ad98961d`.
The canonical module is 2946661 bytes, SHA-256
`72d3f9024fdb7d30092536784c7350c2879fda7daee69f9e5c40a29ee8c4b92e`.
The pinned source view excludes all protected foreign work. Compiler function
facts belong to this exact module; the shared build facts were not used.

After the visible picker and one Launch, the original Heralds OFF dialog was
accepted unchanged. No further guest input was sent. The existing sampler
captures this Worker 0 ancestry, resolved against those exact facts:

`ICLocate → icm_locate_guest → icm_open_guest → icm_drv_get → icm_drv_call
→ run → WaitForSingleObject → waitSharedSyncObjects`.

The host is not waiting to answer an RPC. The last broker operation created
semaphore 917508 with initial count 1 and maximum 1 and returned it successfully.
At the stall the shared table contains that handle with type 2, count 0 and
maximum 0; nestedWaitActive is 1. The pending slice is 1820, requesting
405000 adaptive blocks under the unchanged default 100000-block configuration. The typed timing
ring and read-only shared-state capture corroborate the sampled wait. The
profile is localization evidence, not a CPU/performance measurement or guest
register dump. It does not distinguish DRV_LOAD from DRV_ENABLE.

The source explains the mismatch. ThreadManager's named tree semaphores own
their count in the browser broker and deliberately publish only a shared
identity with count/max zero. The nested Worker resolver accepted any type-2
slot as a local semaphore and repeatedly waited on its zero mirror instead of
asking the broker for the available initial token. This is a generic Worker
synchronization dispatch defect; no codec or GDI change is needed for it.

A bounded regression uses production ThreadManager, createMainBroker and
createWorkerImports across an actual Node Worker. Before the fix its infinite
initial-token wait fails the 3000 ms harness deadline with zero broker wait
calls. The minimal fix excludes broker references (type 2, maximum 0) from
local resolution and uses the existing broker path. The regression then passes
initial consumption, zero-time empty wait, release, mixed wait-all and local
semaphore controls. The mixed set is delegated before any local token can be
consumed. Existing nested-wait, bounded diagnostic and tree-semaphore-manager
controls pass; the new test is discovered in the unit tier. Test paths are
`test/test-guest-rpc-tree-semaphore.js`,
`test/test-guest-rpc-nested-wait.js`,
`test/test-guest-rpc-nested-wait-diagnostic.js` and
`test/test-cross-process-named-semaphore-manager.cjs` (exact invoked paths in retained logs).

The diagnostic original still failed: unchanged 60000 ms slice timeout at
20:16:29.884, forced retirement at 20:16:39.885, native/browser closure at
20:16:40.098. Forced=true, memory released, guest Worker retired; process/native
0 is not normal Quit. No render Worker manager was reported. Browser stdout
and stderr reached EOF and its temporary profile was removed. Its endpoint is
permanently closed. No NewGame, Romans, Settler, Rome, city order, measured
audio or normal Quit was reached in this failed baseline.

The first full standard locked build failed union-gate at five sites in a
concurrently owned Win16 file; its owner repaired the shifted attribution.
A subsequent pinned-preload attempt failed concat-wat with ERR_OUT_OF_RANGE;
it is retained as a failed diagnostic, not standard build evidence. The
required ordinary shared-tree full build then passed with Node 24, no
NODE_OPTIONS preload and WINE_BUILD_JOBS=1, under /tmp/wine-build.lock.
The fix and discovered unit regression were published immediately as
`fabb2b87d1e46b0acd3dc9f3a1251c74cf0705bf` by an explicit two-path commit,
strict pull and push. The separate MIDI timing failure remains open.

The baseline source audit verifies 295 Git-pinned consumed paths, including 165 compiler
inputs, 137 served responses and all 158 original media paths. The protected
14-file diff is byte-identical; all 28 diagnostic runtime/supervisor/launcher
PIDs are absent and both process groups empty. Later published changes to
lib/guest-rpc.js and src/09e-win16-api.wat are outside that failed baseline.

The coordinator explicitly amended the current task file at 20:33 to permit
admission through 20:45 with at least 20 useful minutes, preserving the 21:10
hard stop and all game/browser guards. Only the unadmitted owned queue was
replaced; its two PIDs are absent. The amendment is retained in the run.

The fresh post-fix scope admitted all three slots at 20:44:37.556, pulled and
compiled published ea7212f8d3862be5f7c98b8811576c446c006999. This contains the
semaphore fix plus the separately published Win16 creation fix; it excludes
the protected foreign 14-file diff. Its 2946937-byte module is SHA-256
2e3ca3776214b22a8a999c0cb3375b05c5e5b157219ed146f0f62af9b477e824.
The post-fix audit verifies all 295 consumed Git paths, 165 compiler inputs,
159 served responses, 158 originals/all 12 tracks and production openParts.
All consumed sources match current published HEAD; the foreign diff is byte
identical. No original configuration, Indeo, media or timeout guard changed.

One fresh original Launch at 20:45:43 used the visible registered picker,
default Worker backend, 512 MiB and default 100000-block configuration.
Unchanged Heralds OFF OK at 20:46:07 now reaches the original intro movie
pixels. No movie input or skip was sent; the movie completes automatically.
The existing toolbar Skip intro checkbox remains its launcher default, and
was never used to bypass this original movie. The existing sampler was disabled
for this post-fix scope; existing RPC timing observation remains enabled.
At startup choices the original audio context is running, with 256-sample
peak 0.015625 and RMS 0.0062732740027. This proves nonzero original mixed audio,
not separate playback or all-disc-track audition.

Every action has an exact named command/ACK/PNG and subsequent review. The
route audit checks 45 ACKs and 46 reviewed images including the initial frame.
Visible setup used Normal world, Chieftain, seven civilizations, Restless
Tribes, Standard Rules, Male, Romans, Caesar and default city style. The
original generated a world and In the Beginning identified Caesar/Romans.
Selected Roman Settlers at Grassland, 4000 B.C., received ordinary b after the
build-city tutorial. Rome was accepted as the original city name and the game
reported Rome Founded 4000 B.C. The city Change dialog selected Barracks,
then the city production pane displayed Barracks. Alphabet research was
accepted and the visible End of Turn (Press ENTER) prompt advanced to 3900 B.C.
The FPS graph was unchecked through its visible host checkbox to expose the
city screen; no guest state was written by an observer.

Ordinary Game > Quit, Yes, OK returned to the original startup menu. Its
visible Cancel then exited the application at 20:56:16: the retained image
shows ExitProcess code 0 and Ready. This complete ordinary route, rather than
process/native zero alone, establishes normal Quit. No host Stop was sent.
At natural retirement: forced=false, guestRetired=true, guestWorker=false,
memoryReleased=true, process exited/exitCode=0, rendererWindows=0, no pending
RPC and no retirement/renderer/yield error. A dedicated D3D render manager was
never prepared on this GDI path; renderRetired=null is **not** claimed as an
observed render-worker retirement event. Imported lib/render-worker.js is a
module resource; host.js creates an actual dedicated manager using the distinct
lib/d3d-render-worker.js. All renderer windows are separately verified gone.

Browser PID 170674 closed code 0 with stdout/stderr EOF and disk-backed profile
removed. Native output was redirected to a disk log, not a pipe: a separate
end-of-file read returns zero and no process holds that log descriptor. Native scope closed at 20:56:18.787, exit 0, noLeaks, no termination
request; supervisor tracked 24 PIDs. The final known-PID audit includes those,
receiver, admitted/queue launchers, cancelled initial queue and both watcher
PIDs: all 32 absent and all three owned process groups empty. The failed
diagnostic's separate 28-PID audit remains retained. Emulator locks are
released and both endpoints are permanently closed. Offline sampler controls'
missing native receipts remain a limitation, not silently upgraded evidence.

Selected evidence: startup-localization.json; tree-semaphore-red.log and
tree-semaphore-node24-green.log; full-build-standard-final.json/log; postfix/audit.json;
postfix/browser/route-audit.json; 07-startup-progress.png, 09-intro-audio-sample-audio.json, 26-settler-tutorial-ok.png,
28-rome-name-ok.png, 34-barracks-order-ok.png, 40-end-turn.png,
42-ordinary-quit.png, 43-quit-select-yes.png, 45-startup-cancel-exit.png;
postfix/closure-audit.json, native/receipt.json and pid-audit.json. The route
audit supplies exact PNG hashes. Canonical modules/function facts, own code
patches and the existing untracked sampler recovery patch remain in the run;
Git is the source archive, and no media/source-tree copy is retained.

No box or deployment was created; box ID/state/expiry/stop receipt are null.

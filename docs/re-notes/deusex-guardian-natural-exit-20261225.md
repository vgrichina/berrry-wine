# Deus Ex demo: guardian natural-exit overlap, 2026-12-25

Evidence: `scratch/runs/P2-deusex-guardian-natural-exit-20261225/`.
This task repairs the caller supervision of the Windows 98 emulator. Any
subsequent keyboard, mouse and audio observations concern the guest game,
not capture of the real user's input.

The preceding `_isnan` original in
`P2-deusex-isnan-20261225/prepared-v5` failed permanently. Its resource check
reported `live guard expired` at 22:14:09.521 UTC for guardian 84192, whose
fixed expiry was 22:14:09.453. Its natural-stop receipt followed at
22:14:09.699 with no error or signals. ROOT's retained transition proof
confirms actual successor 225436 and standby 315558. The frozen validator
reproduces the assertion with the retained identities and controlled clock.
This was a deadline-to-process-exit overlap, not a game fault or a resource
floor failure. The failed runtime remains closed. The selected retained
`training-selected.png` was inspected: the main menu and Training entry are
visible, but Training was not entered.

`tools/guardian-natural-transition.cjs` models that overlap explicitly. Its
two-second observation bound is anchored to the unchanged fixed expiry.
While an intermediate guardian is exiting, actions wait and no active
identity is returned. A natural receipt alone cannot establish exit while
the exact process still runs. Zombie/reaped observations require retained
positive identity and a valid durable natural receipt. Linux can clear
cmdline immediately before publishing zombie state; that observation stays
pending until actual terminal state. The final guardian still must be live
and unexpired, with the original fifteen-minute whole-task reserve. Missing
history, wrong identities, malformed receipts, guardian errors or own-target
signals, early exits and transition timeouts fail closed.

The new caller authenticates the unchanged five actual guardian
scripts, registry edges, thresholds, fleet and watchdog. Its native resource
observer continues all existing RAM, disk, output and RSS checks during a
pending transition. Both the real-TTY queue client and browser send/evaluation
path wait for actual state before new actions, then continue the same live
handle. Fatal cancellation is rechecked after waiting. Existing daemons,
registries, global pointers and all failed scopes are read-only; no expiry or
supervisor bound is extended.

The maintained regression test is discovered in the unit tier. Eleven cases
cover the recorded clock boundary, receipt-before-exit, zombie/reaped states,
cleared cmdline, anchored timeout, last-guardian expiry, reserve and runtime
bounds, invalid identity/receipts, retained history, and resource enforcement
while waiting. A transition already observed pending must resolve within its
fixed observation bound; a late receipt/exit cannot reopen it. One small owned game-free Node process naturally crosses its
deadline, writes and fsyncs its receipt while still live, then exits and is
joined through the same handle. It uses no emulator or native-input fixture.
Seven additional controlled tests execute the actual new guardian-chain
caller. Corrected probe-first startup, sticky raw fatal callback/send gating
and handoff constructor controls pass (12, 12 and 14 cases respectively).
The normal locked full build passes; platform-specific CPU/wall budget
warnings remain warnings. Gameplay must use the retained published clean
`bbcd84bf…` module only after actual 167 compiler/eight frontend input equality
against current Git, never the dirty physical build.

The change was tested and published as `532880e81`, followed by the strict
pending-observation bound in `ec8946730`. Both publications used the normal
locked full build, focused tests and immediate strict pull/push. The final
focused suite has eleven cases. The new frozen caller has fifty syntax
checks and 134 parsed browser expressions. Preparation namespaces v1 and v2
were closed without a runtime; v3 consumed the one fresh original.

ROOT's distinct final handoff was accepted before runtime allocation. All
seven actual leases preceded preparation and HTTP. The clean published
`bbcd84bf64beb8938bb338f92c37cae93d3d3dea3dca1046f6166e2ea301fa9e`
module matched the actual 167 compiler and eight frontend inputs against
current Git `ec8946730`; the dirty build was not used. Original runtime,
cleanup and whole-task bounds remained 23:35, 23:45 and 23:59 UTC. The actual
real-TTY client was 433497/start206384170. Its first probe was persisted,
read back and checked against its live identity at 22:30:07.477; operator
acceptance at 22:30:12.249 preceded Boot. The raw fatal observer was active.

The fresh original reached Training. Reviewed keyboard navigation selected
Load Game, Settings, then Training; Enter produced the Training music load
screen and then the first-person UNATCO hall. The selected named images
`training-load-after-wait.png` and `training-forward.png` show that the
ordinary W800ms input moved the viewpoint nearer the doorway and pillars.
Audio time advanced with nonzero PCM peak/RMS; this is output observation,
not a claim of listening to it. All physical keys were released.

The original nevertheless **failed normal Quit retirement**. Escape opened
the menu, ArrowUp selected Exit, and Enter eventually produced the reviewed
Please Confirm dialog. Observation getters were closed before selecting Yes
with Enter. The game window disappeared, but the last state retained guest
process code 259, `running=true`, `memoryReleased=false`, main thread 1
exited and sibling threads 2/3 active. Renderer, worker, thread manager and
three input aliases still referenced 512 MiB. The observation remained
unchanged until the guarded finish at 22:39:52, over three minutes after
Quit. No private guest calls, CPU inspection or runtime repair was used.

The actual `await client.finish()` submitted the final handler once; it is
not a success receipt. The final handler failed at `retained alias capability:
wasm`, before the complete host census. Therefore complete 16-host/7-alias
retirement census, completed ordinary Quit and normal whole joins are **not
proved**. The controller ended by SIGKILL and native supervision swept its
remaining process tree. The native result is exit 1/leaked false, launch
exit 1, finite watchdog exit 0. No new raw guest fatal or resource trigger
was observed. RAM minimum was 2,630,148,096 bytes and disk minimum
9,046,749,184 bytes; unchanged floors continued to apply.

The outer TTY session 87311 was actually awaited to exit 1. Postclose audit
proved all 320 recorded runtime PIDs absent, workspace absent and all seven
leases physically reacquired and released. It verified 7,842 source entries,
135 actual runtime reads, 315 HTTP responses, actual 167+8 module equality,
all fifty frozen callers and all eighteen foreign tracked diffs unchanged.
Evidence is `terminal-closure-audit.json`, `postclose-pins.json` and
`original-outcome.json` in the task run. The failed v3 scope is permanently
closed; there was no endpoint retry or second game original. The actual
23:29 guardian rollover was not reached by this game; its repair is covered
by the controlled regression and the small owned natural-exit process test.

No box was created: box ID, state, expiry, creation/deletion times and stop
receipt are null. Sourcefreeze and heavy ownership were released after the
actual joins and postclose audit. The remaining game blocker is natural
process retirement after ordinary Quit, independent of the repaired guard
transition.

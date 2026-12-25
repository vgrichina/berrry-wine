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

Publication and the separately admitted fresh original outcome are appended
when known. No new runtime is admitted by this document. No box has been
created: box ID, state, expiry and stop receipt are null.

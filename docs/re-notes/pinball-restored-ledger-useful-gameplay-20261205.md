# Pinball restored ledger: useful gameplay, recording deadline blocker

Evidence: `scratch/runs/pinball-restored-ledger-useful-gameplay-20261205T204731/`.
This task exercises original Windows 98 Pinball through emulated ordinary
Space/Z/slash input for compatibility, not real-user input capture. It uses
maintained presentation/restore/END helper `fa63079a0` without changing the
controller, tests, emulator, or the recorder worker's files.

The first finite actual-original-CLI fixture normally restores the retained
19-part sleeping-program checkpoint. Its GDI ledger begins at publication 3,
retains the saved chain/pixels, installs the live observer without duplication,
and reaches publication 5 at batch 8. Balanced A commands execute in the original
CLI; four single-step ACKs stay below five total steps per request. Both endpoint
sidecars contain all 512 MiB hashes and 4,411 globals in one instance. END and the
closed WARP descriptor are observed before ordinary quit; native exit 0 and both
EOFs follow. Screenshot contributions to changed publications are zero.
This establishes CLI input execution, not a sleeping guest's message-pump dequeue.

An additional offline strict V8/SpiderMonkey replay of that fixture **fails** at
event 134 after batch 6: the fixture's JavaScript flush hook directly calls
`gdi_surface_upload`, which the recorder logs as an import that Wasm did not call.
Both engines match all memory/globals at the initial endpoint before this
fixture-authoring divergence. No both-endpoint FULL pass is claimed. A future
replayable fixture must author GDI calls through the guest rather than this hook.
The failure is retained, not repaired by loose matching or changed replay rules.

Exactly two fresh game scopes ran. The first normally restored S3000 and declared
500 blocks per batch, replacing the old excluded 100-block workload. It showed
ball movement but no score change before its external file driver exited with
SIGTERM (sender unknown) after batch 3296. All 68 written requests had replies,
and all six queued game key edges had been consumed. The native scope was then
explicitly closed through its supervisor (TERM followed by KILL, exit 137, both
EOFs). Its incomplete recording has no END and is excluded; no endpoint was
contacted again. The old 100-block capture remains excluded and unchanged.

The second scope normally restores the first scope's newly saved S3000, all
19 host parts, and successfully activates the maintained observer. Its saved
quiet checkpoint matches the WARP SNAP in every byte of 512 MiB, all 4,411 globals,
and its one instance. This is static start alignment plus an actual normal
restore; it does not establish a complete replay. An initial alignment report
failed only while hashing an old `window-start.wasnap` filename after its byte
comparisons; the corrected closed-file report passes without editing any save.

Personally inspected captures show the left and right flippers raised, the ball
moving from the right table to the lower centre, and score **131,500 → 141,500**,
ball **1 → 2**, with **Crash Bonus 10000** displayed. All ten Space/Z/slash edges
are consumed in order, and every ACK advances at most five total steps. This is
useful gameplay progression; it does not attribute the bonus to a flipper hit,
claim a successful new launch, or claim mission completion.

The second workload explicitly changes the supported original block budget:
5000 at batch 3000, 1000 at 3041, 750 at 3241, and 500 at 3521. At 5000,
five-step ACKs cost roughly 10–18 wall seconds under the original heavy recorder.
Each external producer handoff first pauses that producer and verifies every
written request has an ACK; only then is the producer replaced. The emulator and
controller remain healthy during these deliberate handoffs, the next request
number advances, and no command is resent. Every effective change is retained
as a **new workload**, with no equality or CPU comparison to older budgets.

The independent 600-second runtime timer wins: last ACK is **3831**, followed by
one unknown five-step request (request 186). The controller closes the native
scope with TERM/KILL; both EOFs and absence of owned native PIDs are verified.
Overall scope time is 608.268 seconds, including preparation and three-second
shutdown grace, within 780 seconds. The 600-second timer starts at admission;
it expires before that grace. The incomplete WARP has **no END and only the
3000 globals endpoint**. Actual closed-window guest duration is unknown.
Consequently no game FULL V8/SM endpoint verification, canonical
`loadRecipe`/`projectCapture` admission, or 8–12-second closed-window claim exists.
The exact blocker is recorder completion cost within the authorized runtime,
not a newly proved game/emulator compatibility defect. No third game ran.

Focused maintained-helper tests and the locked build pass. The build validates
current main; actual gameplay uses the unchanged authenticated original module,
not the newly built module. Original 270 sources plus scanner 271, closure,
67 media files / 134 aliases, genuine DLLs, original module/save/recipe/argv,
historical helper-observed SHA null, and all unknown/rejected scopes are preserved.
The recorder owner's later `111cf742c`/`f2e6b4da5` publication was not substituted
into either running original context and is not Pinball acceptance evidence.

The isolated diagnostic entry is
`scratch/perf-suite/pinball-restored-ledger-useful-gameplay-20261205/entry.json`;
no canonical root recipe changed. CPU is null. No workers or benchmark boxes
were created; box ID/state/expiry/create/delete/stop receipt are null. Owned
processes, roots, watcher and weighted slots are released. The first socket-root
receipt was overwritten by the second bootstrap; cleanup records its exact
remaining PB directory and creation time, disclosing that receipt loss.
`RECOVERY.json`, Git and the retained patches recover sources without source-tree
or media copies. `result.json` is written last.

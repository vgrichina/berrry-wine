# Cave Story: balanced caller input and abort cleanup, 2027-01-01

Evidence: `scratch/runs/P1-cave-balanced-input-save-20270101T0120/`.
This task exercises original Windows input inside the emulator. It uses no
synthetic game state, edited save, cross-module snapshot, Wine reference,
browser, remote API, download, native fixture campaign, or performance run.

The permanently closed predecessor is
`P1-cave-current-earned-save-20270101T0045`: its last successful state was
batch17218 with Z held, followed by a correctly rejected `move` and a catch
handler calling nonexistent `client.cancel`. Operator exit1, native join143,
missing terminal receipts and incomplete gzip streams remain FAILED/UNKNOWN.
This fresh scope does not repair or qualify that history.

The new ignored run-local caller retains the strict balanced-move precondition:
zero pending input and every physical key up. `releaseKnownZ` first observes
exactly Z held with an empty input queue, issues ordinary `keyup:90`, advances
two batches, then verifies drained/all-up state. It never writes the observed
key state or relaxes the move assertion. Commands pass through one serialized
admission chain. Error and premature stdin EOF synchronously abort the supplied
AbortController before evidence writes; the maintained queue publishes its
supported `cancel.json`, and the first failure permanently closes admission.
Only `send` and `finish` are used from the public queue client.

Ten Node24 host-only groups use the actual production queue client and atomic
request/reply files, with an in-process state responder rather than a guest.
They cover held-Z refusal, ordinary release/drain/move ordering, other held
keys, undrained input, serialization, idle and pending EOF, late zero closure
preserving UNKNOWN, the public client surface, and finish without a success
claim. Six existing replay-selector/divergence/F2 checks also pass. These
run-dependent checks live in the run, not the tracked test suite. No tracked
runtime code changes, new global regression registration, or new build is
claimed.

Current source `c7d51d7e4` has authenticated FULL0 and focused popup evidence,
168 compiler inputs, 196 canonical files and 439 asset pins. The shipped tail
module is `da57c0bd2523ae18454f657d8da108b890125f584af06ffa81f10704301f7070`,
compat `05e4f1fbb6be46190cb023c1e1b861ceb333fce28102819fa822c500b496d7b2`.
New Delphi2009 qualification is explicitly **SKIP**, because Verminest.exe is
absent. The genuine 1540-byte Profile seed has SHA-256
`9e1cfbb2cb24736fb00acd1e593b7ca93002dd03a13750aee4866ea05d0ec94c`.
Its provenance and original bytes are verified without changing it.

ROOT's distinct finite grant admits one local original under a nonblocking
emulator slot, `native-supervise.cjs` and the maintained bounded queue. The
new 00:30 guard context and fixed clocks apply; no earlier clock is extended.
The ordinary input replay references the actual 449-row prior route, selects
its prefix through437 and checks current read-only state after movement.
The preceding current-module route informs the return ascent; its failure
and all selected evidence remain intact. Divergence stops automatic replay
for live review rather than overriding the oracle.


## Actual current route and ordinary save

One CLI original, PID1660141, loaded the genuine Profile. Exact replay through
index437 matched current observations; it acquired Polar Star, defeated a
critter with ordinary X fire (HP2→1→drop), and earned the Life Capsule. The
following current observations and personally viewed named PNGs are retained:

| Batch | Actual result |
| --- | --- |
| 4498 | Polar Star award dialogue |
| 7249 / 7259 | Enemy hit and death/drop |
| 8884–8907 | Life Capsule award; HP5 |
| 9337–9339 | Only Z held, ordinary key-up plus two-batch drain; all keys up |
| 9383 | Lower return spike crossed alive, HP5 |
| 9563 / 9647 | Upper hazards cleared; ordinary doorway back to Start Point |
| 10415–10417 | A second healthy known-Z key-up/drain before further movement |
| 10636 | Actual disk interaction: “Do you want to save?” |
| 10812 | Ordinary Yes confirmation: “Game saved.” |
| 11873 | Ordinary Escape/F2 reset reached title with Load selected |
| 11981 | Ordinary Load restored saved x238.396484375/y112, HP5, weapon2/level1 |
| 11989–11990 | Viewed Quit menu, then ordinary second Escape and natural guest exit |

Start Point required a running jump from the center platform to clear its
save-shelf overhang. Several harmless positioning jumps did not reach the
shelf; they remain in the exact route. The capture named earned-save-prompt
at10526 shows no interaction, and earned-save-written at10724 is still the
Yes/No prompt. Their names are not Save evidence. The actual10812 confirmation
and11981 reload establish the result. Before reset the player moved to
x232.984375, so Load's restoration of the saved x238.396484375 is separately
observed. The seed had x243, HP3 and no weapon. Reload is in the same CLI
process through its ordinary virtual disk; no second-process reload is claimed.

The CLI exported a genuine new1540-byte profile.dat on natural exit. It was
fsynced and independently read back with SHA-256
`dc2da0b6a85095db388fd4a3c63beec20630e92ce5886bd741e8e5bf9d8a7a29`,
different from the unchanged seed. The file and its directory are retained
and flushed. No Profile or guest-memory bytes were synthesized or edited.

## Closure: complete game/queue evidence, outer wrapper UNKNOWN

The game printed its ordinary Quit result `[Exit] code=1`; the CLI process
itself exited0/null at01:35:07Z. Its actual absence and exported Profile were
observed before the separate, awaited queue finish at01:35:20.556Z. The
operator tool54379 joined0. Both maintained queue reports pass with CLI0/null,
complete stdout/stderr EOF, finished gzip streams and fsync. Both gzip streams
independently decode completely. The native receipt records its owned queue
process1660133 exit0/null, no termination, no leaks, no observer or disk failure.
The resource-final receipt exists, reports no cancellation and confirms its
owned disk-backed temporary directory removed.

**The outer tool70476 joined143, and launcher's whole-join.json is absent.**
No sender, signal timing or cause is attributed. Native-owner/queue receipts
and gameplay success do not prove a normal outer wrapper join. Whole-scope
normal completion remains UNKNOWN; the result records this partial lifecycle
rather than an unqualified full pass. No endpoint was contacted after closure,
no finish was repeated, and no retry, hot edit or new original was launched.
All five exposed owned PIDs are absent and slot2 is free. Discovery of every
unexposed helper PID is not claimed. No box was created; box ID, state, expiry
and stop receipt are all null.

The exact archive contains3533 successful request/reply pairs. Gameplay audit
checks141 balanced moves against their actual all-up/drained preconditions,
two healthy known-Z releases, all replay checkpoints, enemy HP/drop changes,
saved/reloaded state equality, exactly one ordinary Quit and one finish. Every
queued eval is one of the two frozen read-only observation expressions. The
original failed17218/native143 scope remains permanently closed and UNKNOWN.

Recovery uses Git c7d51 source plus the recorded relevant diff, frozen caller
pins, owned-new-files.patch, planned-cli-args.json, the authenticated Profile
provenance, recorded-route.json, route.jsonl and the exact queue archive. No
source-tree copy or cross-module emulator snapshot is retained or used. The
published note is the only tracked change; the caller fixes and run-dependent
tests are preserved in the ignored evidence directory with their patches.

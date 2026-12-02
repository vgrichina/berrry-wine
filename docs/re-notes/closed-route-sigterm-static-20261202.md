# Closed-route SIGTERM and startup ACK diagnosis, 2026-12-02

Static review only, evidence run `20261202-closed-route-sigterm-static`.
Wine Assembly runs original games inside its Windows 98 emulator; the
controllers below deliver ordinary guest input. No route was reopened, endpoint
contacted, process signalled, build or emulator run performed. This review does
not revisit build-lock admission or throughput.

**Findings:** Cave Story and Caesar III received supervisor SIGTERM before their
deadlines; the originating sender remains **unknown**. Zuma's controller
terminated its CLI after a fixed 20-second ACK timeout. The retained evidence
does not establish why that step took longer than the timeout. A separate,
confirmed wrapper defect loses Zuma's controller failure and reports queue exit
0. Correcting that failure propagation is the bounded next assignment below.

## Evidence references

All paths beginning `C/`, `H/`, or `Z/` below expand to these retained directories:

| Prefix | Repository-relative directory |
| --- | --- |
| C | `scratch/runs/20261202-cavestory-first-enemy-consequence/` |
| H | `scratch/runs/20261202-caesar3-occupied-housing-water/` |
| Z | `scratch/runs/20261202-zuma-second-level-progression/` |

JSON citations name exact JSON pointers; source citations name physical lines.
The new run's `audit.json` records SHA-256/size for the cited inputs and derived
timeline values. `extracts.txt` provides numbered, decoded log excerpts. No
original evidence was edited or copied wholesale. Git is the source archive;
the new run retains the relevant dirty diff and this new document's patch.

## What the supervisor actually records

[`tools/native-supervise.cjs`](../../tools/native-supervise.cjs), lines 178–190,
separates the native deadline (`terminate('deadline')`) from a received signal
(`terminate('supervisor ' + sig)`). Lines 192–209 separately record disk triggers
and sampling failures. Lines 161–172 record attempted signal targets after
identity checks; those events do not prove which of several possible sends
delivered a particular signal. Lines 241–248 record direct-child exit/signal and
termination reason separately. There is no sender PID/UID or signal delivery
journal. `pdeathsig` requests **KILL**, not TERM (lines 60–66).

`exitStatus`, lines 263–266, maps the direct-child status, disk failure and leaks;
it does not classify `terminated:'supervisor SIGTERM'` as a nonzero exit if the
child handles TERM and exits 0. Consequently a native exit 0 alone cannot prove
an explicit quit or successful route. This explains Caesar's status combination
without implying a supervisor malfunction or identifying an upstream sender.

Current supervisor, control-session and CLI bytes exactly match C and H retained
runtime SHA-256 pins; Zuma's CLI actual-read SHA also matches. Z's read audit
does not pin supervisor/control-session (they load in ancestor processes).
Their current source interpretation is corroborated by the matching C/H pins
and Z's retained source base/patch, not claimed as a Zuma actual-read pin.

## Cave Story: signal cascade, not deadline or disk guard

`C/queue-native/receipt.json#/events/0` records supervisor SIGTERM at
**21:50:17.682Z**. Its attempted TERM targets at .701 include game wrapper
2474256, controller 2474258 and CLI 2474277. `C/native-game/receipt.json#/events/0`
records nested supervisor SIGTERM at **21:50:17.704Z**; its .736 TERM attempt
targets CLI 2474277. These timings and target lists support a nested propagation
path. They cannot establish who originally signalled the queue supervisor, nor
exclude simultaneous external signals. Both terminal receipts say
`terminated:'supervisor SIGTERM'`, direct-child `signal:'SIGTERM'`, `leaked:false`.

The game supervisor started at 21:47:29.054Z and had deadline **22:00:29.054Z**:
TERM arrived 168.650 seconds after start, **611.350 seconds before deadline**.
Its disk sample minimum was 8,631,148,544 bytes, with `trigger:null` and
`failure:null`. The queue deadline was **22:28:58.487Z**. References:
`C/native-game/receipt.json#/{startedAt,deadline,disk}` and
`C/queue-native/receipt.json#/deadline` (brace notation lists separate keys).

`C/game.cjs:23–34` sets CLI 720 seconds, autoquit 650 seconds and a persistent
25 ms request interval until child close. Neither finite lifetime expired.
Unlike Caesar's controller, it installs no TERM handler; controller death can
prevent its close callback from persisting final guest output. Missing
`game-close.json`/guest log therefore does not establish a CLI crash. The native
receipt covers cleanup; `C/result.json#/checks` truthfully records 292 matched
ACKs, no explicit quit ACK and no child-close/EOF pair.

The earlier wait-only helper exit 143 is a distinct event:
`C/wait-helper-closure.json:1`, 21:48:32.206Z, records controls unpublished and
actual CLI alive/native scope open. Its sender is also unknown. It neither
proves nor explains the later game closure. No helper or game was retried here.

## Caesar III: orderly CLI exit still follows external cancellation

`H/queue/receipt.json#/events/0` records supervisor SIGTERM at
**21:52:33.447Z**; its .452 TERM targets include controller 2478858 and CLI
2478867. `H/game/receipt.json#/events/0` follows at **21:52:33.453Z**, sending
TERM at .460 to those two identities. Original sender remains unknown for the
same reason as Cave Story.

The game scope began 21:51:05.891Z, deadline **22:00:05.891Z**: TERM was
87.562 seconds after start and **452.438 seconds before deadline**. Its minimum
sampled free disk was 8,827,691,008 bytes; no trigger/failure. The queue deadline
was **22:28:03.593Z**. References: `H/game/receipt.json#/{startedAt,deadline,disk}`,
`H/queue/receipt.json#/deadline`.

`H/slot.sh:5–7` execs the controller. `H/controller.cjs:9` handles TERM by setting
`done` and forwarding TERM to the CLI. Its own close path does not set failure
for cancellation (`:7,12`); the CLI handles TERM through orderly shutdown
([`test/run.js`](../../test/run.js):5799–5815). Thus CLI/controller exit 0,
both EOFs, native game exit 0 and outer queue 143 are mutually consistent.
`H/game-close.json`, `H/controller-close.json`, `H/game/receipt.json` and
`H/outer-close.json` record exactly that combination. The 430-second controller
autoquit (`controller.cjs:12`) and CLI 480-second limit (`:3`) had not expired.
`H/result.json#/native` correctly withholds explicit-quit and stdin-end proof.

## Zuma: fixed request timeout; startup root cause unresolved

`Z/commands.jsonl:1–6` has step(100) requests 1 and 2 ACKed at batches 100 and
200, then request 3 with no ACK and `request ACK timeout`. `Z/controller.cjs:1`
races each send against 20,000 ms; its catch logs that error, calls
`s.child.kill('SIGTERM')`, waits for close and sets controller exit 1. The native
game receipt has `terminated:null`, only an exit event, and no deadline/disk
trigger. With the CLI's `[signal] SIGTERM requested orderly shutdown` log, this
proves the controller's TERM action on the CLI; it is distinct from the
unexplained outer exec 143 in `Z/result.json#/lifecycle` (sender unknown).

`Z/game.log.gz` ends at **269 batches**, with no third ACK. The requested target
was 300. [`test/run.js`](../../test/run.js):8053–8075,8606–8624 resolves step only
after all requested batches finish. [`test/control-session.js`](../../test/control-session.js):35–50
matches replies by ID and has no built-in ACK deadline; the 20-second race is
controller-local. These facts explain an incomplete step and its forced closure,
but provide no timestamped per-batch progress or stalled-stack evidence. Slow
work, a long individual batch, scheduling delay and an emulator stall cannot be
distinguished. Exit-time held critical sections are not proof of deadlock.
Do not label the timeout an emulator regression or prescribe a larger timeout
as a proven fix. Uncleared unref'ed race timers exist in the controller, but a
previous race's settled rejection cannot reject a later Promise.race.

`Z/game-close.json:1` records CLI 0, both EOFs, stdin not ended.
`Z/game-native/receipt.json#/{exit,signal,terminated,leaked}` records controller
1/null/null/false; `Z/scope-close.json:1` preserves it. Nevertheless
`Z/scope.cjs:5` records the failure without assigning `process.exitCode` or
throwing. Postflight succeeds, scope exits 0, and
`Z/queue-native/receipt.json#/exit` plus `Z/launch-close.json:1` report 0.
`Z/launch.cjs:1` also only records its receipt. This is confirmed failure
propagation loss, independent of the unresolved reason for the missing ACK.
The existing result metadata already discloses controller/game-supervisor 1
and queue 0; this review does not replace that honest result with success.

## One bounded next assignment

Correct **Zuma-style launcher failure propagation**, in a new maintained launcher
or template; preserve these closed run scripts as evidence. Import existing
`exitStatus` and propagate its nonzero value from game receipt through scope and
launch, after existing postflight/cleanup. Do not change supervisor policy,
extend ACK timeouts, instrument gameplay or reopen these routes in this task.

Add one compile-free test using injected supervisor receipts and stubbed
filesystem/postflight, without spawning any process, reading `scratch/runs`,
using real timers or sending signals. Fixture: game receipt
`{exit:1,signal:null,leaked:false,spawnError:null,disk:null}`, then a queue
receipt reflecting that scope status. Assert persisted failure metadata and
both wrapper exit codes are 1; include a successful receipt control returning
0. This test must fail on the current record-only behavior and pass with the
two propagation assignments. This corrects the confirmed false-success path;
it makes no claim to repair Zuma startup or discover the unknown senders.

This documentation task ran only static hash, arithmetic and citation checks;
no runtime acceptance or performance claim. No benchmark box was created:
ID/state/expiry/create/delete/stop receipt are all null.

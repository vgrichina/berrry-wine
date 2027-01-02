# Cave Story bounded passive door physics, 2027-01-01

Run `scratch/runs/P1-cave-passive-physics-gunsmith-20270101T1505/` corrects
the run-owned observer that rejected ordinary passive gravity after the
Start Point to First Cave transition. Complete retained-path tests pass, but
the fresh original failed before Boot at nested owner admission. Gunsmith,
Polar Star, enemy damage and ordinary Quit remain unearned; the task failed.

This is emulated Windows compatibility and ordinary guest input engineering.
Read-only inspection of the original engine, plaintext terrain and retained
observations determines the caller's passive observation bounds. No game,
save, actor, health, position, weapon or emulator bytes are patched. The
sealed1420 packet and its grants remain unchanged.

The actual1420 browser error is `door flags5 recorded arrival operands
required`. Its complete last door path has two DOWN observations, an
intervening ordinary transition observation and37 UP observations. It
accepted stage12/flags5 at x592/y176/vy0, then failed at counter12112 with
y176.15625/vy80. Original identity, three HP, weapon0, x592/vx0, collision8,
released physical input, pending0 and an empty queue were unchanged.

The original Start script transfers to stage12/event0091/tile37,11, giving
x592/y176. Cave's genuine map has solid attribute41 at row12, columns36–38.
Its tile top is184. Original initialization at414bbe stores1000 hex
fixed units in the lower collision extent at49e688, directly confirming
eight pixels at512 units per pixel. The supported center is therefore176. Original normal gravity adds80
fixed units, at512 units per pixel, before tile collision snaps the center
to176 and clamps positive vertical velocity to0. Collision accumulation can
temporarily be cleared between movement and floor processing.

The new passive envelope therefore permits x592/vx0, y176 through176.15625
in integer fixed units, vy0 or80, and collision0 or8. It represents the
integration/reset/floor phases above that specific solid floor. Counter
skips do not accumulate freefall through the floor. Negative motion, lateral
drift, water, other collision bits, weapons and guest held/trigger/previous
keys remain refused. This is a local flat-floor bound, not a general
uncontrollable movement allowance.

The exception still requires the precommitted ordinary DOWN and its ordinary
UP, an observed origin transition, exact live original identities and input
owners, origin13/target12, positive unchanged three HP, weapon0 and completely
drained physical input. Counters remain monotone; the target cannot regress.
The original five-second receipt deadline remains. Movement still requires
flags3. Successful settlement still requires a stable controllable target,
advancing counter and a fresh personally reviewed pause capture before
another route gesture.

Forty-six checks execute the complete actual move, doorPrecommit, DOWN, UP
and settleDoor consumers. The frozen1420 consumer reproduces its exact
failure. The corrected consumer accepts all29 actual1340 and37 actual1420
UP observations, then refuses at retained evidence end. Separate explicitly
synthetic continuations test restored control, stable settlement and the
review lock. Negative boundaries include the next fixed unit beyond the
physics envelope, noninteger position, negative/excess velocity, collision,
input, identity, actor, health, stage, flags, counter and receipt deadline.
These tests never fabricate onward gameplay.

Existing complete door23, actual supported route54, segment12, Quit reserve16
and complete clock3 checks pass. Seven fresh preparation checks authenticate
the new1500 guards, exact current actors, all9663 sealed1420 files and
P01122's FULL plus14 focused receipts,169 compiler inputs,196 canonical files
and899 source-closure paths. Both module variants, the genuine1540-byte
earned Profile and all five required retained save/fixture inputs are
materialized byte-exact in this packet. The Profile SHA-256 remains
`9e1cfbb2cb24736fb00acd1e593b7ca93002dd03a13750aee4866ea05d0ec94c`.

Ten inert cases exercise complete actual host binding, stage tar/gzip,
metadata publication, all four entry validators and the remote owner's
796 physical manifest pins before allocation. Six cases exercise the full
browser Boot/inventory authentication. Eight whole operator/session/browser
handler checks preserve both complete RAW16-host/7-alias/input census pairs,
explicit natural state and one separately awaited finish; their guest state
is historical fixture data, not a fresh closure claim. Local preparation
errors and corrections are retained separately.

Fresh1500 authority admits local preparation until15:20Z. Root subsequently
narrowed the prospective task stop from17:40Z to16:35Z so the assigned host
expiry can cover it; the original authority and unstarted packet pins are
preserved. All ten local test children were rerun against the narrowed
authority and joined normally with both EOFs and fsync receipts. Host
binding, stage and original require distinct Root grants. The
original additionally waits for SimCity1440 cleanup/publication, all four
runtime entry grants and the independent watcher. Runtime/cleanup/whole
policy is30+10+5 minutes. New route input stops13 minutes before runtime,
reserving ten minutes for ordinary Quit plus180 seconds transport slack.
No Ops runtime, host lifecycle or worker spawning is authorized.

Root supplied the distinct local binding after the narrowed request passed
all31 pins. The author bound it normally and completed one granted file-only
stage, process64784, with known terminal0/null and untruncated output. The
actual-grant inert rehearsal exercised the full retained MAIN and stage
producer first. All three local bind/stage/poll children joined0/null with
both EOFs and fsync. Seven complete RAW responses,52 custody artifact rows
and184989 RAW bytes passed decoded equality, gzip EOF and readback checks.
The stage contains796 manifest and six metadata rows. Root postflight and
a distinct original remain required; staging establishes no gameplay.

Root later delivered and the author verified the complete postflight: two
RAW responses equal their decoded envelopes,804 physical rows match, all
recorded PIDs are absent and all seven locks are free. The imported native
17459 receipt is explicitly historical, with no fresh-native claim. Six full
Boot authentication controls pass against these actual postflight-ready bytes.

The distinct original phase was admitted after SimCity release/publication,
with all four entry grants and the independent watcher live. Seven complete
actual-grant launch controls passed before API allocation. Original81541
started at15:30:10.649Z, but its first same-handle poll reported known terminal
1/null at15:30:14.476Z. The whole scope reported child81553 joined1/null,
watchdog81559 joined0/null, both awaited and all absent. No Boot or guest RPC
was issued. The failed scope is closed permanently, with no retry or stale
endpoint contact. File-only custody identifies the exact startup cause below;
full physical cleanup remains a separate requirement.

Fresh ordinary Load, actual passive settlement, Gunsmith, Polar Star, enemy
damage and ordinary Quit remain unearned. Both complete retirement census
pairs, explicit natural guest retirement and the separately awaited finish
were not performed; finish calls are zero. Local replay and synthetic tests
remain preparation evidence only.

The full retained stderr is `a(now<time('latestStart'))` at
`controls/authority.cjs:14:42`, called from `controls/owner.cjs:6:62`. The
fixed latest start was15:30:14.201Z. The nested owner81567 joined1/null
at15:30:14.367Z. The author launched too close to the cutoff and left
insufficient startup slack. Five actual startup resource samples plus the
immediate final sample passed: RAM exceeded4.2GB and disk exceeded6GB.
No resource failure, emulator defect or new passive-observer failure is
established. The admission guard was preserved without clock extension.

Root file-only custody delivered all11 unique files,3191 bytes and20 full
RAW responses. The author verified complete first/last inventory equality,
all SHA readbacks, raw/decoded equality and gzip EOF. The evidence namespace
is genuinely absent: owner admission failed before its mkdir, temporary
workspace creation or browser/native launch. Thus no owned display or
workspace was created. The Root custodian joined0/null without leaks. An
inherited offline verifier initially expected no missing paths; its refusal
and original program are preserved. The corrected verifier requires exactly
missing `evidence` and no evidence descendants, retaining every byte check.
This changes no runtime or outcome.

All27 retained author test/transport children joined0/null with both EOFs
and fsync and are absent. The failed original and nested owner remain1/null;
there is no all-normal-runtime-joins claim. A separate local request writer
correctly refused an exclusive overwrite of the already automatic closed
scope; the existing closure was preserved and the request was materialized
separately. No auxiliary watcher or replacement scope was started.

Final physical verification covers all807 literal source/metadata rows and
all11 closed unique files,818 pins total. Every one of the seven observed
task PIDs is absent. Requested6151 and6153 remain only as independently
proved current platform ancestors, with matching start tokens, commands
and parent chain; they are not task processes or credited as absent. All
seven locks are simultaneously free, namespace processes are empty, the
evidence directory and X1 socket/lock are absent, and the independent Root
watcher is absent. No owned workspace or display ever started. Runtime
custody and source freeze are released. Root RAW/spec/proof/status/terminal
and cleanup receipts are copied byte-exact into this packet with fsync.

Box `bx_jw9at9jr`, boot `b8138f23-0b12-45dc-99ae-1cfcde816257`, remains
running and retained by Root pending host rotation. Its expiry is
2027-01-01T16:49:13.152Z. The author created no box and performed no lifecycle
action; author-created box ID, author stop receipt and Root stop receipt
are null. The failed task scope is fully cleaned up.

Only this report is tracked. The run-owned caller correction, complete
helper patches, exact input/module pins and recovery recipes remain in the
owned ignored packet. Current P01122 FULL plus14 focused receipts,169
compiler inputs,196 canonical files and899 source-closure paths match. All
9663 sealed1420 files are unchanged and the relevant production binary diff
is empty. No production source changed, no new build is claimed, and no
public deployment occurred. The final result is failed, preserving the
locally tested passive observer fix and the specific unearned milestones.

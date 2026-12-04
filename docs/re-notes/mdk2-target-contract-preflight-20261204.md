# MDK2 target contract and next runtime route, 2026-12-04

Task **MDK2-STARTUP-CONTROL-20261202**; evidence:
`scratch/runs/20261204-mdk2-target-contract/`. Static investigation only. No
game, timed run, snapshot restore/copy, capture, guest patch or endpoint contact
occurred. This is Windows 98 emulator compatibility engineering and ordinary
input to the original demo. No demonstrable emulator/controller defect was
identified, so no production change or regression test is justified here.

The starting authorities are [current execution](mdk2-current-execution-20261202.md),
[tutorial route](mdk2-tutorial-target-route-static-20261203.md), and the latest
preflight worker's retained `final.txt`/board release at 2026-12-03T11:12:20Z.
That preflight wrote no note/result after its disk guard failed. The December 2
startup interruptions remain closed; later retained tutorial observations do
not reopen them. No old completion artifact supplies a current target success.

## Actual unchanged demo predicates

Read `data/scripts.zip` in place, SHA256
`cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`.
It uses ZIP method 10 (PKWARE DCL), which the installed `unzip -p` did not
decode. The repository's `tools/mpq.js` explode decoder recovered only the
three needed entries in memory; each matched its ZIP length and CRC32.
`source-contract.json` retains hashes and small numbered excerpts, with a
recovery script; no extracted media tree was created. Line numbers below are
for those original entries, not emulator addresses.

| Target/stage in `level1.lua` | Literal consequence and progression |
| --- | --- |
| Early `dummy1`/`dummy2`, state 4, lines 2217–2239, 4544–4568 | Each damage callback increments that gob's `hitcount` (nil becomes zero first). At count >=10 and not already dead, sets `dead=1` and calls the decoy destruction function. While not dead, delegates to normal decoy damage. `ANIM_DIE` loop credits state 4; state 4 requires >=2 credits. A single observed hitcount increment establishes one callback/hit, not dummy death or stage completion. |
| `l1_r1snphit01`/`02`, state 18, lines 2776–2797, 3097–3108 | Spawned and assigned `SmallTargetOnDamage`. Only `mdkIsDamageType(damagetype,DAMAGE_SNIPER)==1` **and** `part=="TARGET3_HIT"` play `ANIM_DIE` and increment state-18 tasks. Two credits meet the threshold. Body contact, ordinary gunfire or firing elsewhere does not satisfy this predicate. |
| `l1_r1snpghit01`, state 19, lines 2800–2825, 3079–3090 | Requires both `DAMAGE_SNIPER` and `DAMAGE_AREA`; plays `ANIM_DIE` and credits state 19. Its table threshold is 2: dialog completion supplies the other credit. The separate assignment `l1_r1.statetasks=1` does not replace the table field read by the update loop. |

`TaskInc` simply increments the named table's tasks (3132–3135); it has no
per-target deduplication. Therefore two credits alone do not prove both small
targets were hit: retain distinct target identities and their individual
consequences. `TutorialOnUpdate` advances when the current table's tasks meet
its threshold and `holdstate` is false (4888–4897).

Also exclude a shortcut from acceptance: `snipe1_01.OnDamage` (3114–3124)
accepts sniper damage, calls `KillTutorial`, opens `dr2_01` and disables itself.
An open exit or cleared `Save.intutorial` alone is not target-training completion.

The **next one-hit success predicate** is same-life, identified target before/
after with the corresponding consequence above, causally following ordinary
fire. For an early dummy require a read-only observed `hitcount` increase on
that same gob; death additionally requires `dead`/destruction consequence. For
a small target require its accepted sniper hit-part callback plus death-animation/
task consequence; for the large target require both damage bits plus its
consequence. A reviewed visible target death response can support a visible-hit
claim; without state/callback evidence, leave the exact internal predicate
UNKNOWN. Ammo change, muzzle flash, generic level `l1`, health 100, a mode change
or a controller ACK alone establishes none of these. Do not invoke callbacks,
write counters, force modes or use the exit switch to manufacture success.

## Ordinary fire and mode contract

`defaultkeys.lua` lines 19/39–44 binds `COM_SHOOT` and `COM_SMSHOOT` to 1000,
and `COM_SMTOGGLE` to 57. These correspond to the retained Options/ordinary
input contract Mouse B1 and Space; 57 is the guest scan binding, **not** a CLI
VK. `defaultkeys2.lua` also binds shooting to 1000. Use CLI VK32 for Space,
with balanced `keydown:32` + `di-keydown:32`, then `di-keyup:32` + `keyup:32`.
Mode must actually change in a reviewed frame; state-16 mode credit requires
`PLAYMODE_SNIPER` (4066–4072), not merely Space delivery.

For fire the current CLI supports WM `mousedown:X:Y`/`mouseup:X:Y` and DI
`di-mousedown:1`/`di-mouseup:1`. The latter changes button state without aiming;
its handler uses left mask1/VK1, queues DI button input and signals the device.
It always forwards UP even when the host mask was cleared. WM coordinates
must come from current reviewed canvas mapping. Use ordinary relative motion
for aiming, with review; no coordinates or already-aimed state are established
by the logs. Button indexing differs from browser configuration: the app's
`mouseButton:0` means left; CLI DI button1 means left.

Arrays are sequential queued commands (`test/run.js` stdin command chain).
Putting UP after a step in one array cannot independently release a stalled
step. Guarded-input cancellation is prearmed but uses the same Node event loop.
`tools/native-mouse-release.cjs` uses browser CDP, not this CLI. The latest
preflight's release limitation still holds; no new defect is established by
that design limitation. Require qualified finite release/retirement before
DOWN, and distinguish actual guest DI mouse polling from WM delivery or the
Enter-only menu observer. Neither queued ACK nor a synthetic DI state write
proves that the game polled it.

## Retained snapshot eligibility now

The canonical existing save is
`scratch/perf-suite/mdk2/clean-named-20261202/acr/S.wasnap`, batch4853.
Only its small first META chunk was read and its chunk SHA256 verified;
the whole container was neither verified nor restored. META requires base
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`,
schema `f239f5bd148618c8`, main+cooperative T1, and fingerprint:
`--app=mdk2_demo --batch-size=100000 --gl-gps=software --tick-ms-per-batch=5`.
The retained base hashes to that identity. Read-time current
`build/wine-assembly.wasm` is
`50f51bb5d16d95960d1edf09b735ae14a7a2e74d8598d718ed9c62e8f23c12a7`:
it is incompatible. The preflight's earlier `f34cf840…` is no longer the current
read-time build. Neither hash is a compiler/runtime admission claim.

The session refuses a different module, execution fingerprint or host schema
(`lib/snapshot/session.js`). Matching those is necessary, not sufficient for
unchanged host semantics. Historical A/C/R applies to its pinned host pairing;
current dirty host files are not covered. The compact retained gameplay review
describes4853 as prompt-clear third person after retreat, with health100. It
does not identify `statename`, dummy, sniper targets or aim. Startup tick5 in
META is not the live saved tick: the retained route had changed it to200.
Do not treat S4853 as a state-18 target save or blindly override restored clocks.

## Minimal fresh route for the next authorized slot

1. Admit current original media/module/host/runtime and a finite supervised
   controller scope with actual child exit, both EOFs and no-leak receipts.
   Keep independent finite shutdown active; failure/UNKNOWN closes the scope
   permanently. No stale endpoint contacts. Correctness needs one weighted
   slot for the observed512MiB route, two if the actual app now needs >512MiB.
2. Prefer the canonical save **only after** explicit admission of its exact
   historical pairing and exact restore verification in a new scope. Otherwise
   acquire a new compatible state: review New Game and Medium readiness before
   each balanced Enter; review comic/world/tutorial separately before Escape.
   The route note has the historical gates/steps. `file==l1 && loadFlag==0`
   matches all three scenes and is insufficient. No shorter fresh boot bound
   is proved; historical5400/5450/5470-second caps are safety ceilings, not
   predictions. Do not reinstate the unsupported360-second success assumption.
3. At prompt-clear tutorial, inspect the current stage and identify the actual
   target using a bounded, validated read-only observer plus reviewed frame.
   First check the center-arrow gate (state2: distance<4), dialog and state4
   dummies. Do not skip ahead to state18 because Space once worked. If state4
   is active, choose one visible dummy and ordinary third-person fire; sniper
   mode is unnecessary for that predicate. If the scene instead actually has
   state18 small targets, use balanced Space and review sniper/aim first. A
   state19 large target needs the normally acquired sniper grenade/area shot.
   No verified movement-to-target coordinates or stage-specific reader is
   delivered by this static task; if identity/aim cannot be established, stop
   with that missing prerequisite rather than send blind fire.
4. Once release/retirement and actual mouse-poll observation are qualified,
   retain one before frame/state, send one balanced WM+DI left-button pulse,
   advance one held batch, release both paths, advance one released batch and
   review. This is a proposed minimal observation, not a proven firing duration.
   No observed poll means inconclusive; do not silently repeat/extend. Retain
   selected before/held/released frames only, target identity/state delta,
   separate firing/ammo/health observations, ordered commands and closure.
   No WARP or CPU timing is needed for this one-hit question.

## Corpus perf-entry prerequisites

The retained movement recipe under `scratch/perf-suite/mdk2/` is separate from
target-hit qualification. Its existing10000guest-ms/223presentation-event claim
is retained provenance, not revalidated or measured here. For any new corpus
entry require admitted unchanged originals and compiler/runtime pins, reviewed
responsive gameplay, exact snapshot A/C/R with matching module/flags/host,
complete fixed-work WARP/segments, strict FULL/every-crossing/all-instance
mutable-global/end-memory acceptance, and original boundary guest-time and
presentation-counter ledger. No logical frames/FPS from MARKs or screenshots.
Then pass the current suite/package validator and take repeated V8 and
SpiderMonkey whole-engine CPU samples with child exit receipts on an eligible
quiet `wine-bench-*` box; record declared CPU metric, engine versions, module
hash, CPU model/cores and box lifecycle. Optimization variants additionally
need matching native disassembly. Static evidence earns no gameplay or perf
result. This task created no box: ID/state/expiry/stop receipt are all null.

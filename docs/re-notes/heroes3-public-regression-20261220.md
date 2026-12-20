# Heroes III demo: public regression, 2026-12-20

The fresh original-game CLI route passes map play, an owned hero action,
nonzero sound output and normal Quit after a speculative compiler-read fix.
Evidence: `scratch/runs/P1-heroes3-20261220/`. No deployment or benchmark box.

## Fresh repair completion after the RAM interruption

The successor task uses `scratch/runs/P1-heroes3-quit-fresh-20261220/` and
never resumes or contacts the interrupted worker's endpoints. It reviews and
adopts only the `uc_rd8` mapping guard, the immediate post-decode `uc_err`
return and `test/test-uop-speculative-unmapped-read.js`. Removing those two
hunks from the working compiler reproduces the foreign DFOLD blob exactly:
`cf909a3da1bec02a9f479f845a91aa11b36994c5`. That proposal and CPU7992 remain
excluded from the tested original module and from publication.

The fresh source base is published `a7ea9aaeb640ab8669ca2402eb35ebd4766aa587`.
Its candidate module is again SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`,
2,938,135 bytes. Git-backed compiler and host reads exclude all foreign WIP;
all 24 registered original media pins match. The complete fresh CLI route
repeats Tyris's chest reward and defense 1→2, then reaches `[Exit] code=0`
without a guest exception. Its native supervisor exits 0 without leaks.
The passive output tap records 1,826 chunks, 19,972,890 bytes and 7,219,931
nonzero bytes. This is generated output, not a physical-speaker claim.

The first fresh browser also records Cuthbert moving to the chest, taking
1,000 gold (20,000→21,000), nonzero graph output and normal Quit through Yes
and the promotional page's key acknowledgement. Its recorded guest exit is
0 with `running=false`, `stopped=true` and no guest Worker. The outer tool
subsequently returns status 143, and the launcher disappears before its
native cleanup receipt; the signal sender is unknown. That scope is closed:
its native wait remains **unknown**,
and the owned orphan Chrome processes are stopped and its profile removed
without contacting the retired endpoint. It is not a clean-closure proof.

A separate fresh browser scope (`browser2/`) completes the original route
with the default Worker backend: Rion moves to the chest and takes 1,500 gold
(20,000→21,500). The master analyser measures nonzero output, with advancing
AudioContext time and worklet consumption. Normal Quit, Yes and Space on the
promotional page produce guest/process exit 0, `stopped=true`, no guest
Worker and released guest memory. Cleanup acknowledges natural retirement
without requesting Stop or forcing retirement. The native supervisor and
launcher exit 0 without tracked leaks; the server closes and the owned
Chrome profile is removed. Both fresh browser scopes compile the exact
candidate module above. Chrome's startup bound remains 15 seconds, and only
`DBUS_SESSION_BUS_ADDRESS` is omitted from its child environment.

All heavy game/browser scopes acquire emulator locks 1, 2 and 3 in that
order. Native disk guards enforce 8 GiB free; no benchmark box is created.
The optional absent `build-info.js` response and two post-exit `sliceDone`
messages remain recorded; neither is a guest AV. Two early browser2 clicks
precede menu readiness and do not start a scenario; ordinary New Game on the
visible menu then succeeds. Prior interrupted or unknown scopes stay closed.

The fresh published-HEAD reader negative control fails exactly at the
speculative architectural read. The candidate reader test and explicit full
formation/architectural-fault control pass, as do nested-call hot/preinstalled
controls under both clocks and the maintained Git-source-reader tests.
The standalone regression is discovered in the unit tier. The required full
locked Node 24 build passes; a further build covers the later published
Spelunky documentation-only commit, whose three changed notes do not alter
the tested compiler or host sources.

## Source and media

The baseline is published main `d710699c4f4054391a470b24dd329a2a4d4ede56`.
The maintained `tools/h3-scoped-git-source.cjs` reads Git blobs in memory;
compilation excludes all preserved P0 source proposals. Its fresh module is
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`
(2,938,107 bytes). `module.json`, `source-config.json` and source-read journals
retain exact input identities. `media-pins.json` pins the 24 unique registered
payloads; no game media or source-tree snapshot is copied into evidence.

The repaired module adds only the two compiler-read correctness changes to
those published sources:
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`
(2,938,135 bytes). `uc2-source-config.json` identifies the explicit owned
source blob overlay; it does not adopt the existing DFOLD proposal in the
shared working file. The native CLI uses the published host sources as well.

## Original route and result

Use `heroes3_demo`, 800×600, 200000-block batches, one thread slice, branch
clock and 100 ms per batch. These are maintained adventure-map route settings,
not a host-performance measurement. The current route reaches the objective
at batch 1432 and the map after its dismissal at 1484; old tests' fixed batch
4600 is not a suitable current landmark.

1. New Game at (650,80), then dismiss the objective at (400,414).
2. The selected owned hero is **Tyris**, initially defense 1. Click the object
   at (368,312) once to plan the route and again to execute it.
3. Tyris moves to it. This map seed gives **Breastplate of Petrified Wood**,
   rather than the historical gold/experience dialog. Accept at (400,446).
4. Open Tyris's portrait at (641,225): the armor is visibly equipped and
   defense rises to 2. The object has disappeared from the map.
5. Close the hero screen, open system options at (727,310), select Quit to
   Desktop at (450,495), confirm Yes at (358,350), then press Space on the
   demo's final promotional page.

The original baseline fails step 5 with guest `C0000005`; Node exit 0 does
not make that a passing Quit. The complete repaired original route in
`uc2-retest/` reaches actual `[Exit] code=0`, with no unhandled exception or
unmapped-access census. Its supervisor also exits 0 with no leaked processes.
Selected screenshots and the exact acknowledged input journal record the
same map, hero movement, reward and normal Quit sequence.

The passive original audio tap observes 1,826 output chunks, 19,972,890 bytes
and 7,219,931 nonzero bytes, including mono/stereo 22050-Hz spans. It forwards
the original API arguments and returns and keeps numeric summaries rather
than PCM media copies. This proves generated output, not speaker quality,
continuous pacing or independent Windows decode equivalence. The repaired
full-route audio summary is retained separately.

## Causal repair and tests

The first invalid access reports stale architectural EIP `075009a0`
(LeaveCriticalSection). The native Wasm stack instead identifies speculative
`uc_form_loop -> uc_decode -> uc_rd8 -> gl8` reading unmapped `08fc09c7`.
Formation follows potential successors; inspecting an untaken successor must
not raise an architectural guest exception.

`uc_rd8` now checks the existing nonfaulting mapping predicate and records a
normal compiler decline on an absent byte. Formation returns that error
before invoking helper recognizers on the absent instruction. Both pieces
are necessary: the byte guard alone reduces 31,600 faults to four, but
`dfold_at` still probes the invalid successor and Quit still fails. The full
fix stops that later probe, and the original full route exits normally.
This changes compiler correctness, not a CPU optimization setting or the
owner-stopped Spelunky proposal.

`test/test-uop-speculative-unmapped-read.js` exercises the production readers:
mapped bytes/words, an absent successor, a cross-boundary operand and an
existing failure. Its explicit `--full` mode exercises actual formation on
the normal module and verifies an architectural read of the same absent byte
still faults. Published baseline fails the reader control; the incomplete
one-hunk candidate fails full formation; the complete candidate passes.
The new test is discovered in the unit tier. Existing `call-nested` lowering
controls pass under block and branch clocks with both hot and preinstalled
programs. The full locked Node24 build passes.

An earlier wait-return-address hypothesis failed the original retest and was
removed; its patch and logs remain evidence. A snapshot candidate correctly
refused the changed module hash, so the accepted retest starts from original
boot. Launcher-argument errors and canceled lock waiters never supply runtime
proof. Every failed runtime is closed; none of its endpoints is reused.

## Performance and release boundaries

The existing maintained measurement entry is
`docs/perf/recipes/heroes3_demo/branch-clock-7200/`, with retained local files
in `scratch/perf-suite/heroes3_demo/branch-clock-7200/`. Fresh `perf-suite
validate` reports one measurement, zero preparations and no missing required
Heroes III entry. This establishes route/entry availability; `targetMet` is
false. No current quiet-box median, 30-fps claim or optimization gain is
inferred from historical data or this busy ops host. Physical audio quality,
AV synchronization and wider map/combat coverage remain release gaps.

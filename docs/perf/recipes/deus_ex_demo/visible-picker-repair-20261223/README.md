# Corrected visible picker recovery, 2026-12-23

[Report](../../../../re-notes/deusex-visible-picker-repair-20261223.md).
Evidence: `scratch/runs/P1-deusex-visible-picker-repair-20261223/`.
The prior closed scope and every old endpoint/result/manifest remain immutable.

`browser.cjs` is the actual corrected run-local caller; `caller.diff` is its exact
unified diff against the prior caller. `repair-inputs.json` pins that source,
failed request, old result/manifest, current index/picker/registry/control sources
and every copied recovery input. Recover unchanged caller dependencies from those
retained files, checking hashes. Native owner/gate changes bind only the new
namespace, fresh dispatch and ONE3600+20 scope; old custody is never resumed.
Git is the source archive; retain no source tree or media copy.

Run the offline focused controls with Node24.18.1 first in PATH, NODE_OPTIONS unset:

```sh
node docs/perf/recipes/deus_ex_demo/visible-picker-repair-20261223/focused-controls.cjs d8cb5276574d3619405acf0c8b300cf709f7c31f
```

This executes the published caller's actual serialized command handler and its
visibleClick/mouse path with authored DOM/transport and current picker handlers.
Eleven controls include zero-input negative cases, ordinary search/choose/change,
selected-row check and Launch geometry. Modeled geometry is not real browser or
gameplay validation. No real browser fixture or extra original was used.

Fresh original commands, each with actual screenshot review before dependent input:

1. `boot`, review current picker. `dom #app-picker-button`, review open popup.
2. `dom .app-picker-search`, then ordinary `type` text `Deus Ex`; review results.
3. `dom .app-picker-search-results [data-app="deus_ex_demo"]` with
   `expectedApp: deus_ex_demo`; review selected label, reopen picker and review
   `.selected` demo row; close via visible trigger.
4. Review visible Launch geometry and selected label, then `dom` selector
   `#toolbar button[onclick="launchApp()"]` with `expectedText: Launch`,
   `expectedSelected: deus_ex_demo`, `expectedLabel: Deus Ex Demo`, `launch:true`.
5. Personally review actual game; normal Escape/Training, ordinary movement/use
   toward desk/key/NPC window and onward door, with no patched game/state.

`source-config.json`/runtime pins exclude dirty physical build/WIP. Prepared
canonical module and compiler facts remain at their authenticated retained paths
in compiler-equivalence; actual compilation must be observed in the new browser.
Authenticate all111 registered media/control paths in place and preserve original
three comparison pins/historical provenance limits. Private-use demo is never
redistributed. Do not select old SoftDrv/Glide arms or change current browserIniSet.

Use actual tty:true handle, native-supervise, private short disk TMP, all three
weighted slots plus heavy lease, current ROOT guardian and sole model. Exact
floors are6e9 disk/2.5e9 RAM; stop on violation without recovery/retry. ONE original,
no reserve. No unsupported snapshot/CLI substitute or full recording. Identify
per-instance guest/render owners before profiles; same URL is insufficient.
Stop/drain getters before final normal guest Quit/confirm. ExitProcess0 and
unforced guest/render/memory retirement precede separate client.finish(); finish
has no success ACK. Never send manual action:quit. Join all owners, verify queue,
both EOF/whole gzip/fsync, PID/PGID/TMP absence and four free leases. After failure
send no endpoint requests. Write honest scope limits, result.json last, release.

## Affected original is closed

Repair publication `ef44c740b` preceded the one fresh scope, actualTTY33124.
The exact visible route succeeded, then Escape/Down×3/Enter entered Training;
ordinary W/E opened the first unlocked door and entered the red-floored foyer.
ArrowLeft strafed under modern controls, not turned. No desk/key/NPC window or
onward-door objective/qualifying25s active busy interval/profile was earned.
Advancing nonzero44100Hz audio and ordinary balanced movement/use are proved.

Native disk guard sampled5,981,310,976B<6e9 at2026-12-23T23:49:33.345Z and closed
the scope; native/outer1/leakedfalse, queuepassfalse/cancellationUNKNOWN. No
normal guest Quit, ExitProcess0/unforced retirement, client.finish or Save/export
exists. Do not recover a gameplay state or call any closed endpoint. No reserve,
extra original, resource retry, unsupported snapshot/CLI substitute or manual
cleanup occurred. The attempted native camera-move tool write returned terminal
before any new command/endpoint request; no nativemove exists in the29exchanges.

`closed-scope.json` proves34absentPIDs/2emptyPGIDs/TMPabsence/4freeleases and both
EOF/wholegzip/fsync. `postflight-audit.json` verifies29exchanges/20reviewedPNGs,
111unchangedregisteredmedia paths/299HTTP responses/33source reads/7785OIDs and
12foreignfiles unchanged. `intervals-and-limits.json` keeps all named states,
quiet gaps and wrong turns, with active-profile/simulation/hardware limits.
`audio-input-review.json` records actual audio/input evidence.
`canonical-facts-reference.json` pins current module/facts by retained reference;
no old module/snapshot or CPU8128/8776 state was mixed in. `result.json` is last.
No bench box: ID/state/expiry/stop receipt all null. This recipe is recovery of
caller inputs/evidence, not authorization for another original.

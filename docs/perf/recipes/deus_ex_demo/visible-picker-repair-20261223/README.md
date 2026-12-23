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

# Cave Story fixed-recorder First Cave attempt, 2026-12-05

Bounded follow-up to T-c2cdfca7 / T-797f7d86. Evidence:
`scratch/runs/cavestory-fixed-recorder-first-cave-20261205T184304/`.
**First Cave was not reached. No canonical gameplay recording or CPU result.**

Read the predecessor's note, result, input and recovery script; ran
`recover.cjs plan` before launching. The full current-main locked build passed.
Its base module SHA-256 is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`,
identical to the module recorded in the old snapshot META. Thus the original
S@2700 is module-compatible; no old source identity was substituted for the
current fixed recorder. `commit.txt`, `source.patch`, `runtime-new.patch`,
`source-pins.json`, retained compiler facts, module and region mirror record
the actual new source identity. The recorder's scan-thread read inventories
now have thread IDs in their run-local filenames, avoiding the predecessor's
PID-only inventory overwrite. This is run-local evidence machinery, not a
maintained emulator change. There were 610 synchronous read observations and
zero mismatches against declared pins. Fifty reads were outside that pin set,
including installed PNG dependencies, fonts, a type library and the old
snapshot; their consumed hashes are retained. This is not a complete
prelaunch source/dependency qualification.

Two supervised process starts used global weighted admission (one slot each),
180-second admission and 600-second native deadlines, with a sampled
1.5 GB disk guard. The first exited 1 before guest execution because I
launched despite an earlier preparation error: the run-local region mirror
had not been created. The preparation error was an incorrect module path
`tools/region-map`; the current generated mirror is
`lib/region-map.generated.js`. This was a task harness mistake, not a game
compatibility defect. The failed process was closed and never contacted.

After correcting preparation, a separate fresh process restored the original
snapshot at batch 2700: 4343 pages, two instances and 19 host parts. Its
requested WARP window was 4000..4500 with a save at 4000 and verifier at 4500.
I attempted the first HTTP control request before the listener was ready.
It failed with ECONNREFUSED; no command acknowledgement or ordinary input was
observed. Although the listener subsequently announced readiness, I closed the
scope under the task's failed/UNKNOWN rule without another endpoint contact.
The supervisor received my SIGTERM, and the runner exited 3 because its
requested snapshot save was never reached. This attempt does not test the
fixed recorder's END behavior in Cave Story.

I personally inspected the historical platform/door scene and this run's
shutdown `end.png`: both show Start Point, with the door above the central
platform. The shutdown capture is a restored-state observation, not new
movement or a meaningful gameplay consequence. Batch remained 2700; no new
checkpoint exists. The new 32-byte WARP has zero calls and no original
boundaries. It is **EXCLUDED_INCOMPLETE**; guest duration, presentations,
strict endpoint checks, both-engine replay and CPU remain unavailable.
The earlier incomplete WARP and its status are untouched.

Historical 98-file and media 436-pin manifests are checked again at closure.
No maintained code was changed, no game reference was recorded with Wine,
no arbitrary guest patch or input was applied, and no workers were launched.
All tracked run PIDs and the finite board watcher are checked absent; native
receipts retain slot, disk, termination and cleanup observations. No benchmark
box was admitted: ID/state/expiry/create/delete/stop receipt are all null.
The supplemental preparation recipe preserves the original `recipe.json`.

For a future separately authorized task, first validate the region mirror and
all preparation outputs before any launch; then wait for the control-ready
line and matching PID before the initial connection. Recover current sources
from the recorded commit plus patches, verify actual consumed source/media
hashes, and require the snapshot's module/config fingerprints. The untested
ordinary-input route still needs balanced jumps along the left ledges and an
observed up/interact at the top door. Canonical recording requires actual
8,000..12,000 ms and presentation deltas, full-memory/all-global/two-instance
endpoint agreement on V8 and SpiderMonkey before quiet-box admission.

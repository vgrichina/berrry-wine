# Quake II ordinary objective action, 2026-12-05

No new gameplay was run. Evidence is in
`scratch/runs/20261205T001430-quake2-objective-action/`.

This task concerns Windows 98 emulator rendering and input compatibility.
The selected fallback action was ordinary traversal from the original demo1
opening to the first courtyard guard. The latest canonical recovery note and
`scratch/usage-watch/goal12-20261204-next-2309-quake2-current-gameplay/final.txt`
identify a historical 10/18-kill, 30-HP upper-passage save, but its
`scratch/runs/20261101-quake2-eight-save-restoration/checkpoint-onward/`
directory is still absent. The predecessor's `owner-sync.json` contains exact
eight-file mappings, expected hashes and recovery instructions. Those missing
bytes were not newly verified. No compatible retained checkpoint was selected.

The documented ordinary opening recipe is `--app=quake2_demo
"--args=+set vid_ref soft +map demo1" --batch-size=100000
--tick-ms-per-batch=20 --quiet-api --quiet-blocks --no-build`, bounded by
`tools/native-supervise.cjs` and the weighted emulator slots. The intended
controls were the existing W movement and Enter attack bindings, with short
frozen steps and full screenshots before further action. The November 30
benchmark's console god command is excluded. No console commands, guest private
memory, patches, cheats, new bindings or WARP were used.

The single admission attempt was `flock -w 120
/tmp/wine-ordinary-progress-budget.lock ...`, which expired with exit 1 and
no acquisition marker. LF2 held the lock during the wait: flock PID 3100981,
holder shell PID 3106469, documented on the board at 00:18:01Z. No emulator
slot was acquired while waiting. Subsequent inspection showed Homeworld had
acquired the budget; this task did not requeue or contact either guest.

Observed `/home` free-space samples were 6,794,067,968, 6,791,495,680 and
6,776,729,600 bytes. These exceed the 6.5-GB admission threshold, but do not
establish continuous free space. The exclusive lock was the concrete blocker.
There was no runtime allocation, guest process, endpoint, input, screenshot,
save or restore verification. Only small required closeout metadata was
written after refusal. The fresh perf-suite entry is preparation only, with
zero measurements and no CPU or performance claim. No source defect or
production fix was established. No build was needed for these documentation
changes. No remote box was created; box ID/state/expiry/stop receipt are null.

Further gameplay requires the exclusive budget to become available. After
admission, either recover and normally verify the documented native save or
use one bounded ordinary opening. This task ends without another wait.

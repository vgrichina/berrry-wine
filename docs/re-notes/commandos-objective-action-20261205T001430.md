# Commandos ordinary objective attempt after storage recovery

Evidence: `scratch/runs/20261205T001430-commandos-objective-action/`.
This task exercises ordinary original-game controls in the Windows 98 emulator
for compatibility engineering. No cheat, private guest patch, imported save,
production change or WARP capture was used. Earlier closed recording scopes
were not contacted or retried.

The exclusive ordinary-budget flock was acquired before run allocation.
Admission read 6,885,158,912 free bytes, above 6,500,000,000 (6 GB actual
floor, 300 MB peer and 200 MB own forecast). The unallocated corpus forecast
was serialized by this lock. The retained checkpoint decodes to exactly
536,870,912 bytes, requiring one global weighted emulator slot. Slot admission
was bounded to 60 seconds; native runtime/cleanup deadlines were 430/445
seconds. The budget-lock wait itself was a finite 540-second flock wait.

## Normal restore and visible controls

Normal restore of retained `emerged.wasnap` admitted batch **40369**, all 19
host parts and three cooperative instances, using the retained base module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The run used app `commandos_demo`, 640×480, 20000 blocks/batch,
16 ms/batch and `--no-threads`. `ordinary-args.json` is the exact invocation.
The full restored canvas was personally reviewed: the selected Green Beret
stands on snow beneath trees, with the road and guards visible above.

The control journal records clicks on the question-mark icon, M, ordinary
open-ground clicks, right click, portrait selection, key 1 and P. The reviewed
canvases show cursor/selection changes; key 1 selects the Green Beret again.
The first P visibly opens **GAME PAUSED / PRESS ANY KEY TO CONTINUE** at batch
42549. Ground clicks did not establish a visible relocation or a useful
mission consequence. No radio sabotage, enemy removal or mission-objective
completion is claimed. These observations do not demonstrate an emulator
causal defect and do not justify a production fix.

The last request pressed P again and requested an ordinary ground move plus
2000 steps. Its connection closed before an ACK/canvas. The log reaches batch
44376 and records an orderly SIGTERM shutdown. The supervisor reports exit
143, `terminated: supervisor SIGTERM`, `leaked: false`. **The signal sender is
unknown.** The runtime and endpoint are closed; no follow-up request, retry,
new snapshot or restore verification of new progress was attempted.

## Budget, evidence and closeout

Native disk monitoring sampled a minimum **6,715,617,280 bytes** over 381
samples; the stricter 6.2 GB early-stop guard never triggered. The independent
500 ms own-allocation monitor recorded a peak 5,214,208 bytes during the run.
These are sampled observations, not proof of space between samples. Final
small metadata remains far below the 200 MB aggregate allocation limit.

All tracked descendant PIDs were absent and port 18835 no longer listened
before releasing the ordinary budget flock. The emulator slot released with
the scope. `terminal.json` retains the complete native receipt. Source recovery
is the actual loaded Git, relevant binary diff, loaded-source SHA pins and
patches for loaded untracked files; media/modules are referenced by retained
path and SHA rather than copied. All 33 predecessor media/manifest hashes
still match. No source archive or giant binary copy was made.

The fresh nested perf entry at
`scratch/perf-suite/commandos_demo/objective-action-20261205T001430/suite/commandos_demo/recipe.json`
is preparation only: preparation loading passes and measurement loading
refuses it. There is no new WARP, full endpoint/global proof, CPU measurement
or performance claim. The canonical walking recipe remains unchanged.
No benchmark box was created: box ID/state/expiry/stop receipt are all null.
This task achieved current normal restore and visible control review, but
**did not achieve the requested useful objective progress or durable new save**.

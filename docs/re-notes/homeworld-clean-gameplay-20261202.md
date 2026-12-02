# Homeworld: clean-module attempt, 2026-12-02

T-797f7d86 and the related 3D/Tier B cluster T-3446ed2f / T-5289186c.
Evidence: `scratch/runs/20261202-homeworld-clean-gameplay/`.

**Preparation only.** A fresh original-game route reached the menu, default
Kushan fleet picker and training alert. Its supervisor then received SIGTERM
from an unidentified source. The scope is permanently closed. This task did
not establish Scout selection/movement, representative gameplay, a snapshot,
A/C/R equivalence or a complete strict WARP. No emulator fault is inferred
from the interruption. No compatibility change was made.

This is Windows 98 emulator compatibility work on the nonpublic original
Homeworld demo. Its EULA forbids reverse engineering/disassembly. Only
ordinary controls, screenshots, input-delivery tracing and supported snapshot
tooling were requested. No guest disassembly, memory probes, guest patches,
asset edits, cheats, installer replay, Wine or public deployment occurred.

## Clean provenance before execution

The coordinator's released DirectX restoration is present: the actual
`src/09a8-handlers-directx.wat` SHA-256 and the compiler's input digest are
both `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The rejected GetCaps patch was neither recreated nor executed.
The previous d02884d57 capsule and its modules, snapshots and WARP remain
excluded; none was loaded or replayed.

The complete build ran under `/tmp/wine-build.lock`, invoking
`bash tools/build.sh`, and passed. All 152 actual compiler input hashes
matched inspected source before launch. The base module is SHA-256
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
the newly derived and validated `prepareModuleBytes` snapshot twin is
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
The host observer records that exact twin at actual `WebAssembly.compile`.
`build-admission.json`, `watx-facts.json` and the retained exact modules
preserve this chain. These are fresh outputs, not historical capsule inputs.

`build-source.json` and `runtime-source.json` identify the Git revisions and
file hashes; their binary patches and new-file patches retain recovery of
relevant shared WIP without a source-tree copy. `loaded-*.jsonl` records
actual host compilation and file-read identities. `evidence-check.json`
verifies 151 compilation records / 136 unique compiled files, all 19 original
media pins, no unrecovered project compilation, and no subsequent drift in
the compiled project files. It also pins Node, package-lock and 22 loaded
dependency files, recoverable with `npm ci` followed by digest checks.

Original media are referenced in place, not copied. The executable remains
SHA-256 `84b4f03bdb06a6639f26ae527084754b1aec2aa0b6d93b283863d87c6bb55796`;
the original installer SHA-1 remains
`27fd4faf192b06c8520e8b25284711f6a5824e87`. All manifest sizes match.
The registered root mount uses guest cwd `C:\` and executable
`C:\homeworld.exe`; software rendering, 640×480 and original settings remain.

## Exact attempt and blocker

`route-command.json` retains the full command and scheduled ordinary input:
100000 blocks/batch, batch clock, 200 ms/batch, cooperative threads,
entropy seed 5289186, maximum 6000 batches / 1200 seconds. The intended route
was Single Player (320,221) at 1400, START (554,448) at 1510, training START
(322,267) at 1620, Escape at 4630, Scout selection (260,207) at 5640, M at
5680 and destination (450,350) at 5720. These later actions were planned,
not observed as delivered. The exact finite verifier invocation is also in
the admitted native receipt and `reproducer.json`.

The three retained full-canvas captures were personally inspected:
`menu.png` at 1399, `fleet-picker.png` at 1509 and `training-alert.png` at
1619. They establish those screens only. There is no intro, mission or
movement capture. `tools/snapshot-verify.js` buffers child output; termination
prevented it from writing A.log or a verdict. The empty verifier log is not
evidence of continued loading. Intermediate commentary mistakenly inferred
continued liveness from that absence; the board explicitly corrects it.

After slot-admission attempts that all exited 75 without starting an emulator,
the actual scope acquired slot 1 at **12:01:26.011 UTC**. The native receipt
records supervisor SIGTERM at 12:03:54.031, TERM of the tracked tree, then
KILL of the remaining guest host, and closure at **12:03:57.159 UTC**.
Its outcome is **UNKNOWN_CLOSED**, not normal EOF or guest exit. The signal
sender is unknown. The configured deadline had not expired, the disk guard
had not triggered, and no unsupported root-cause claim is made.
Tracked PIDs 1126709, 1126710 and 1126717 were independently absent after
closure; `leaked:false`. No external control endpoint was created or contacted.
No later execution, restore or replay was attempted after discovering closure.

## Qualification and publication

Source-only CLI input tracing and snapshot refusal-allowlist tests passed,
along with the full locked build. Runtime acceptance remains incomplete.
The canonical perf-suite entry is preparation-only and refuses measurement
loading. Its excluded historical declaration and original files are preserved,
but not referenced as accepted inputs. The prepared recording/checking scripts
were not run; they are not replay evidence. No quiet timing queue, CPU time,
wall FPS, presentation denominator or performance claim exists.

This task publishes only this note, using an explicit own-path commit followed
immediately by strict pull/push. The final publication receipt, artifact
inventory, resource/closure checks and `result.json` are in the run folder;
result metadata is written last. Ownership is released and this single-task
worker stops. No workers or boxes were created: box ID/state/expiry/create/
delete/stop receipt are all null. Foreign WIP is preserved.

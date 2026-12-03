# GTA2 presenting driving window discovery — 2026-12-03

One maintained restore of the original retained S2707 found the first numeric
candidate **[2708,2709): 8,944 actual guest ms and one original main frame
end**. Sparse images personally show a small forward WELLARD driving
consequence across 2707..2709. The stricter requirement of personally reviewed
images at **both exact candidate endpoints** remains **UNKNOWN**: this run
did not capture 2708, when the presentation counter had not grown. That is the
finite evidence blocker; no second restore or recording was attempted.

This is guest input/rendering compatibility inside Wine Assembly's Windows 98
emulator. No production change, speculative clock fix, guest memory write,
forced call, binary patch, disassembly, browser, download, WARP recording or
replay, new game snapshot, performance timing, Boat box, deployment or worker
was used. The required focused snapshot tests create their own test fixtures.

Evidence: `scratch/runs/20261203-gta2-presenting-driving-window-discovery/`.
The source-backed proposal is
[the clock diagnosis](gta2-presenting-window-clock-diagnosis-20261203.md)
at `34dee103c`; ordinary vehicle input follows
[the original vehicle interaction](gta2-first-vehicle-interaction-20261203.md).
The actual retained controller files are `capture.cjs` and `controlled.cjs`,
not a file literally named `controller.cjs`, in
`scratch/runs/20261203-gta2-original-driving-perf-capture/`.

## Actual endpoints and stopping point

`endpoints.json` labels parked observations with actual step ACK batches.
The proposal's exposed read-only eval returns guest ms, paused ms, main
retired blocks, branch setting and original main frame ends. It does not
access an unexposed thread manager or invent frames from batches/MARKs/runs.

| Parked batch | Guest ms | Paused ms | Main blocks | Branch | Main frame ends |
|---|---:|---:|---:|---:|---:|
| 2707 (restored ping) | 23,478,933 | 1,016 | 106,095,273 | 1 | 487 |
| 2708 (step ACK) | 23,487,845 | 1,016 | 106,135,273 | 1 | 487 |
| 2709 (step ACK) | 23,496,789 | 1,016 | 106,175,273 | 1 | 488 |
| 2710 (cleanup ACK, outside candidate) | 23,505,723 | 1,016 | 106,215,273 | 1 | 488 |

2707..2708 again has 8,912 ms and zero original main frame ends. The next
adjacent pair has 8,944 ms, unchanged paused time, 40,000 main blocks and a
positive original main presentation witness. Sibling presentation counters
were not audited here; the proposal explicitly permits main growth as a
discovery witness. This is not an all-instance recording qualification.

Ordinary Up and Right go down at 2707 and remain held for two executed
batches. Discovery stops immediately at the first numeric candidate, 2709:
**2 of 66 additional batches, 17,856 of 600,000 additional guest ms, zero
overshoot**. Both releases execute in the single cleanup batch 2709..2710,
outside [2708,2709). Space and the rest of the 2773 sequence are not executed
because of this early stop. No death or game failure is observed.

## Personal visual review and its precise limit

Only `parked-b2707.png` and `parked-b2709.png` were captured. The first is
the restored baseline; the second is captured on presentation growth.
Both show WELLARD, $50 and five hearts. At 2709 the gantry has shifted left
by roughly seven pixels, together with the crosswalk/road geometry, relative
to the brown car near the camera center. This supports a small forward
driving consequence. The car remains nearly horizontal; a visible heading
change or steering consequence cannot be established at this short stop.

The 2707 baseline SHA-256 is
`3a15c1685fce8a7b097bc2e271d86d338ab7b455b7fc9be84fe458de32bc61a0`.
It exactly matches the retained prior recording's 2707 **and 2708** PNGs,
the latter also personally reviewed in place. In this execution the original
main frame-end count remains 487 through 2708. Those facts support an
unchanged-image inference, but the prior 2708 image belongs to a different
execution and is **not** an exact current 2708 pixel observation. This note
does not promote that inference into joint exact-endpoint visual proof.
The numeric presenting prerequisite is established; strict visually bracketed
driving inside precisely [2708,2709) remains the evidence blocker. No qualified
recipe, perf admission or timing result follows from this discovery.

## Configuration, validation and closure

The execution arguments are exactly the retained `capture-command.json`
arguments with `--replay-*` omitted. They retain batch size 10000,
`--branch-clock`, `--dx-slot=7`, frozen stdin control, `--snapshot-control`,
the original input schedule, and the original snapshot path. The default
service clock stays at 5000 blocks/s; no rate, scheduler, budget, module,
fingerprint or host-schema override is used. The restore log reports batch
2707, 15,893 sparse pages, two instances and 19 host parts. No incompatibility
or fallback occurs.

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Its budget warning concerns the loaded host and is not a timing result.
The lock is released before any game execution. Five focused checks pass:
control-session, snapshot-control-config, snapshot-control, the source-only
actual CLI tick/input hook check, and the GTA2 DllMain Sleep clock regression.
Focused checks and the game each acquire any free weighted emulator slot;
both use slot 1, with no overlapping task-owned emulator run. GTA2 needs
one slot and is not a bigMemory app.

The installed absolute Node 24.18.1/libuv 1.52.1 is qualified. The current
canonical module remains SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The original snapshot/module, 71 original registered media, all 27 actual
CLI-mounted standard inputs and recorded source pins match postflight.
Authentic complete 73-file installer provenance remains UNKNOWN. Inputs
are referenced in place; no module, media or snapshot copy is retained.
Source recovery is exact Git plus relevant binary dirty diffs and an
untracked-source patch, not a source-tree archive. Source pins are observations,
not an exclusive source lease or a complete actual-read journal.

Limits: ACK 180 s, action 1500 s, CLI 1800 s/9000 batches, max step 2000,
quit/close 90 s, finite native supervision 1800 s plus 30 s cleanup.
Each discovery step is one batch without queue yielding. The native disk
monitor uses a 6,000,000,000-byte floor; its sampled game minimum is
6,302,519,296 bytes, not a claim about unsampled instants. Evidence is below
30 MB and contains two selected captures. The slot admission loop itself is
finite (600 s maximum); it acquired immediately.

All 16 requests have matching successful raw ACKs. All four executed key
edges balance. Quit returns `quitting:true`, stdin finishes, stdout and stderr
both reach EOF, child close is code 0 without signal, and both native scopes
report exit 0/no termination/no leaks. All 19 recorded descendant/controller
PIDs are absent at postflight and the used slot is available. The board
watcher is joined before final sealing. No failed endpoint is contacted.
The prior GTA2 rejected temporary deletion is neither retried nor rerouted;
there is no new rejection here. Harmless task-owned temporary doc/board reads
are retained in `/tmp` rather than attempting deletion.

Only this owned note is published. Raw evidence and checks remain ignored;
`result.json` is written last after publication and artifact readback checks.
The global evidence checker has unrelated pre-existing errors; this run gets
separate schema, containment, file-presence and SHA checks. No external box
was created: box ID/state/expiry/create/delete/stop receipt are all null.

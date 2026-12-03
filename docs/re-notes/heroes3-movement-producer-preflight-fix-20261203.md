# Heroes III movement producer preflight correction, 2026-12-03

The corrected authored preflight **passes against unchanged current tooling**.
No original game, historical capsule, emulator runtime or performance measurement
was executed. Evidence is in
`scratch/runs/20261203-heroes3-movement-producer-preflight-fix/`.
This is compatibility/performance engineering for our Windows 98 emulator.

The [previous failure](heroes3-adventure-movement-capture-20261203.md) is
preserved unchanged. Its progressRows fixture supplied only derived CPU aliases.
Current [bench-box.js](../../tools/bench-box.js) `cpuValues` requires nonnegative
safe-integer raw user/system microseconds, a safe sum and positive selected CPU;
`progressRows` also checks metric identity and supplied arithmetic aliases.
The new run's copy adds `cpu:{userMicroseconds:40000,systemMicroseconds:10000}`
to the original five authored samples. These are fixture values, never runtime
measurements. All original assertions remain intact.

Added controls demonstrate combined 50 ms, USER 40 ms and system 10 ms, plus
13 missing/malformed/overflow/zero-selected refusals. An additional USER control
initially omitted its sample metric label and failed `sample CPU metric mismatch`;
that authored error and its read journal are retained separately. The corrected
sample explicitly declares USER. No maintained code, test, schema or gate changed.

The final exit-0 control reaches the previously unexecuted compact typed-WARP
section: complete END/EOF and continuation chain, raw mutable globals on both
instances, rich all-memory size/hash boundaries, and pinned original stdout,
stderr and globals receipts. Its negative mutations reject malformed global
words/instance sets, memory/proof conflicts, missing/duplicate/changed pins,
clock/presentation conflicts and invalid typed events. The final missing-start-
getter control still requires `producer getter boundary conflict`, even after
adjusting all declared counts to agree. Endpoint metadata cannot replace actual
[start,end] getter history. See [perf-suite.js](../../tools/perf-suite.js)
`projectWindowProducer` and [record.js](../../tools/wasm-replay/record.js)
`mark`: SNAP/first MARK precede boundary getters; end getters precede END.

The complete prospective recipe for the **next eligible fresh gameplay slot** is
`fresh-capture-recipe.md`, with full ordinary input and exact command vectors in
`fresh-capture-recipe.json` beside it. It transcribes the successful ordinary
route through south travel from the [first-combat note](heroes3-first-combat-20261202.md)
and its command/inbox, retaining the panel detour and adding only read-only PNGs.
It specifies fresh build/compiler/twin/host/media admission, bounded A/C/R at
5682 (slide <=20), a 100-batch/10,000-guest-ms movement recording, strict FULL
all-memory/all-instance proof, actual getter history, current loader admission,
personal movement review, scope closure and postflight. No old capsule supplies
an input. This is a ready capture procedure, **not an admitted game-measurement
capsule**; fresh saveability, movement, actual presentations and runtime admission
remain unknown. The exact-648a6b87c optimization provenance remains a separate
prerequisite; this task supplies no approximate substitute.

Initial exploratory inspection preceded hash instrumentation and is disclosed.
The final control has before/read/after hashes for every observed synchronous
read; its 12 maintained source inputs match pre-control baselines and postflight.
Historical run files are unchanged. Git/diffs and owned patches, artifact
size/SHA/physical containment readbacks, publication and closure are retained;
result.json is sealed last. No shared tool lease, build, emulator slot, guest
write, worker or remote box was needed. Box ID/state/expiry/create/delete/stop
receipt are all null. Only this note is committed; ownership is released.

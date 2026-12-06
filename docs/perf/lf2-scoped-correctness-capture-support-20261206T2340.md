# Standalone correctness captures

`tools/perf-crossbuild-qualify.cjs` can compare two compatible modules over an
explicit complete correctness capture without making it a benchmark recipe.
The normal `qualify`, `verify`, projection, suite, comparator and quiet-box
paths retain the integer **8000..12000 guest milliseconds** requirement.
A short correctness result authorizes no longer scope and supplies no CPU or
FPS measurement. DirectDraw original-game state inspection here serves
Windows 98 emulator compatibility and performance engineering.

## Interface

Use the absolute Node executable appropriate to the retained snapshot codec.
This task uses `/home/user/.nvm/versions/node/v24.18.1/bin/node`, including all
observer subprocesses. No new gameplay recording or module preparation is
needed when the authentic inputs already exist.

```
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/perf-crossbuild-qualify.cjs check-correctness descriptor.json
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/perf-crossbuild-qualify.cjs correctness descriptor.json NEW/correctness.json
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/perf-crossbuild-qualify.cjs verify-correctness NEW/correctness.json
```

`check-correctness` exercises the maintained loader and independent complete
WARP grammar audit without instantiating the guest. Always complete this
preflight before acquiring runtime resources. A failure stops that stage;
do not continue a shell sequence into execution after a failed preflight.

The descriptor has `schemaVersion:1`,
`kind:"crossbuild-correctness-capture-descriptor"`, `capture:{path,sha256}`,
`sourceBase`, `sourceManifest`, and the same exact `baseline` and `candidate`
source/module/host-manifest pins used by the normal qualifier. It has no
`recipeDirectory`. Each artifact pin names an absolute existing file and its
SHA-256. `observationSeconds` defaults to 300 and accepts explicit integers
1..1800 for each sequential side. It changes supervision only.

`sourceManifest` must name the actual original capture-log path. An initial
offline descriptor used a different hardlink alias with the same bytes; the
maintained loader refused it before runtime allocation. The task corrected
the descriptor to the existing capture-log path, then required both direct
loader and CLI preflight to pass before its sole admission queue.

The pinned capture JSON has these fields:

| Field | Contract |
|---|---|
| `schemaVersion`, `kind` | `1`, `"standalone-correctness-capture"` |
| `app`, `commit`, `sourcePatch` | Exact original source identity; patch is null or an absolute artifact pin |
| `captureDirectory` | Original directory containing relative capture log and segment names |
| `input`, `snapshot`, `endSnapshot`, `wasm`, `replay`, `evidence` | Absolute artifact pins, reusing original files in place |
| `work` | Exact `startBatch`, `endBatch`, positive integer `replayCalls`, `guestMilliseconds`, `presentedFrames`, `guestClock:"virtual"`, `presentSource:"presentation-events"` |

`evidence` is the original reviewed `game-capture` evidence, with original
input/module/snapshot/replay hashes, exact work, source patch, capture command,
reviewer, original logs, replay window and explicit contiguous segment list.
It is checked against the new manifest; neither the original evidence nor
the historical recipe is edited. The end snapshot is additionally pinned and
must match the same base module, schema, complete host-part set, fingerprint
and exact end batch. All saved mutable globals must be present at both ends.

The independent audit requires the exact original module fingerprint, initial
SNAP, balanced calls, contiguous marks and segments, full final hash and END
at EOF. It matches the declared first/last marks and actual `run` count.
Code compatibility retains the existing ABI, globals, table, layout, names,
counter getter and host-source checks. General code-body changes still need
complete declaration identities. Correctness captures always hash the entire
linear memory and every mutable global at **every import/export call and
return**; the entry-NOP shortcut is not selected for this path.

Both independent observations must equal each other in full, including the
crossing transcript, initial and final memory/globals, replay verification,
actual guest clock and presentation counters. Their endpoints must also match
the original start/end snapshots. Added snapshot wrapper globals must be zero
at the endpoints. Timing callbacks return zero; CPU is not collected.

Each supervised wrapper joins its observer and both stdout/stderr EOFs,
fsyncs logs and observation, then publishes a pinned closure record. The
maintained consumer rechecks closure, finite supervision, original inputs,
producer identities, full-state jobs and both complete observations without
executing guest code. Failure produces no complete result. Failed scopes
remain closed and are not retried.

The result type is **`crossbuild-correctness-capture-result`**, with
`timing:false`. Only `validateCorrectnessCapture` / `verify-correctness`
accept it. `validateQualification` rejects it before proof loading; attempting
to wrap it in a `qualified-crossbuild-projection` also rejects. Relabeling the
result cannot turn its distinctly typed descriptor into a benchmark.

## LF2 evidence and limits

Run: `scratch/runs/lf2-scoped-correctness-capture-support-20261206T2340/`.
All game inputs are reused in place from
`lf2-node24-capture-and-blit-completion-20261206T2320/`:
**S4765..4766, 200 guest milliseconds, one run call, three presentations**.
The complete WARP has 99 export calls, 1209 import calls, one memory update,
8192 memory pages and exactly two batch marks. This is the authentic complete
recording, with fresh start/end snapshots; no truncation, replacement endpoint
or synthetic gameplay is used.

The inherited both-variant/both-engine endpoint checks cover full 512 MiB,
all 4412 globals and all 19 non-meta snapshot parts. Exact native-code and
pixel evidence remains in the unchanged `lf2-finish-equal-width-blit-20261206T2248/`
and `lf2-named-baseline-and-equal-width-blit-20261206T2216/` runs. The inherited
DirectDraw source SHA-256
`27a09b047fdcf44741340b1ffec8001f4baa87f32ec106f365d8a2751683d5a7`
and its sprite-test addition remain unchanged and uncommitted.

Thirteen focused tracked tests exercise normal qualification/projection/gate
behavior, the inherited explicit supervision deadline, separately typed short
correctness captures, benchmark/projection/planning/comparison rejection,
malformed work/clocks/counters/evidence/segments, original endpoints, full
crossing semantics, changed observations and supervised EOF/join/fsync closure.
Fixtures are synthetic protocol tests generated in temporary directories;
tracked tests do not read retained runs.

The locked build and all 129 benchmark suite/comparator regression tests also
pass. The sole admitted runtime scope took slots 1 and 2 through one 600-second
queue. Each side was configured for an explicit 1800-second deadline.

**Runtime comparison remains UNKNOWN.** The baseline observer completed with
the original full-memory hash `2488280751:2133694876`, 2616 full-state boundary
events, full 536870912-byte memory and all 4412 globals. Its original start/end
snapshot memory hashes and all saved globals matched, with the added wrapper
global zero at both endpoints. Presentations advanced 3488 → 3491. However,
the actual `get_tick_count` global advanced **952842 → 953012 (170 ms)**, while
the original host loop boundaries advanced **952800 → 953000 (200 ms)**.
The existing exact denominator check correctly refused this mismatch before
creating the candidate job. No complete correctness result was emitted.

The driver exited 1 after the baseline observer exited 0; the observer's
stdout/stderr both reached EOF, its child was joined, and its observation,
logs and closure were fsynced. The outer supervisor and all tracked children
closed, and both slots were released. The failed scope is retained unchanged;
there was no runtime retry, clock reinterpretation, endpoint replacement,
duration relabeling or guard weakening. Static admission alone establishes
neither runtime correctness nor a benchmark authorization.

Only the tested tool support, focused tests and this document are published.
CPU/FPS are null, optimization performance remains unknown, and the 200 ms
capture cannot qualify an 8000 ms benchmark. The perf supplement is explicitly
excluded. No second game, native profile or benchmark box was created; box ID,
state, expiry and stop receipt are null.

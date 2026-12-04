# Cave Story: canonical perf entry and recovery, 2026-12-04

For `T-c2cdfca7` and `T-797f7d86`, use the existing `cave_story` entry at
`scratch/perf-suite/cave_story/recipe.json`. It is a `game-measurement`,
not the preparation described in the early Tier A note. Its frozen producer
queue says `cpuMeasured:false`; that describes capture-time state, before
the [clean quiet batch](clean-gameplay-batch-20261202.md). Preserve that
queue rather than treating it as a current measurement index.

Cave Story is the useful Tier A recovery target here: the
[clean original route](../re-notes/cavestory-clean-record-20261202.md)
documents responding movement/jumping and exact restored continuation,
and the canonical entry remains readable. Later original routes
[earned a weapon and hit an enemy](../re-notes/cavestory-original-earned-enemy-hit-20261203.md),
but [health preservation still failed before an established defeat](../re-notes/cavestory-health-preserved-enemy-defeat-20261203.md).
These current notes establish the gameplay scope; no screenshot or old
completion result was used to infer playability in this recovery check.
This is original-game compatibility/performance engineering for the Windows
98 WebAssembly emulator. No game, replay, timed run or box was started.

## Exact canonical input

All paths below are relative to `scratch/perf-suite/cave_story/`.
The recipe hash is
`0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d`.
Its source identity is Git `cc97c8c007fd084bf04f82b7924aa08f9f35c229`
plus the retained patches; it is not today's shared build.

| Artifact | Relative path | SHA-256 |
|---|---|---|
| Input | `clean-named-20261202/input.txt` | `1b230985eb95f40505f1335896d28db52fa9aba5531e22f58ab28519e43c922a` |
| Snapshot | `clean-named-20261202/acr/S.wasnap` | `70a6fb45b9ce497a7a33c0f8643da793d99c1c009710bce2291444d1267f449e` |
| Replay module | `clean-named-20261202/snapshot.wasm` | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` |
| WARP | `clean-named-20261202/window.warp` | `e6f64cbf19147e78e2c34407f697b2f43f826ea1f4947bd1b0fea74876dbe9cd` |
| Capture evidence | `clean-named-20261202/capture.json` | `e84a3dad8c3ac8587e61feef82792699992745675ab4ff28aad8ca1449e825e8` |
| Source patch | `clean-named-20261202/source.patch` | `d41fa32ebf4df7fac7bf48a6b98a75f61a171b8f960e2b7ccc621d876d78fa20` |

The fixed window is batches **2700–3200**, **624** run calls,
**10,000 guest ms**, **500 actual presentation events** across two instances.
The **501 MARKs are batch boundaries**. Logical game frames and browser FPS
are unknown. This is the starting-cave movement/jump route, without a gun.

From the repository root, this command verifies artifact/log hashes and
projects retained capture boundaries without instantiating WASM or launching
an engine. It checks just this entry, avoiding unrelated suite preparations:

```sh
node - <<'JS'
const assert = require('node:assert/strict');
const suite = require('./tools/perf-suite.js');
const loaded = suite.loadRecipe('scratch/perf-suite/cave_story');
assert.equal(loaded.recipeSha256,
  '0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d');
console.log(JSON.stringify(suite.projectCapture(loaded), null, 2));
JS
```

Source recovery metadata survives **inside `clean-named-20261202/`**:
`module-admission.json`, `compiled.watx-facts.json`, `compiler-reads.jsonl`,
`runtime-pins.json`, `runtime-new.patch`, `source.patch`, and `media.json`.
The retained base module is SHA-256
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`.
Recover source from the admission Git identity and both patches, preserving
current shared-tree ownership; require all captured compiler/dependency pins
and the exact base hash before deriving the snapshot twin. This task checked
the retained twin derivation byte-for-byte, without a rebuild. A rebuild from
those source inputs has not been attempted here. Do not reset main, create
another checkout, or substitute the current build to satisfy an old recipe.
Game media remain in place; original `Doukutsu.exe` SHA-256 is
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.

The old run-local `recover.cjs` is **not a working recovery entry point**:
its required `module-admission.json` is absent from
`scratch/runs/20261202-cavestory-clean-record/`. Use the canonical metadata
above; do not run a generated old command with missing provenance inputs.

## Retained CPU summary and unavailable receipts

The compact source still present is
`scratch/runs/20261202-bench-clean-gameplay/tables.md`.
It agrees with the published quiet-batch report:

| Engine | Historical median user CPU ms | Historical median total CPU ms | Total CPU ms/presentation |
|---|---:|---:|---:|
| V8 16.1.12 | 1744.864 | 1903.127 | 3.806254 |
| SpiderMonkey C162.0 | 1122.716 | 1290.385 | 2.580770 |

These are whole-engine-process CPU summaries, including compilation,
restore, tier-up and verification, for the exact module above. The published
batch used five repetitions per engine on a quiet four-core AMD EPYC box.
User and total medians were selected separately; their difference does not
recover a matching system-CPU sample. These values are not current-main
measurements, replay-only CPU or achieved FPS.

The report's `metrics.json`, `receipt-validation.json` and individual
`quiet-box/records/rep-{0..4}/cave_story.{d8,sm}.json` files are **absent
locally at this check**. Direct receipt revalidation or `run --records=...`
cannot be reproduced from the compact table. Their recoverability elsewhere
is unknown. Do not fabricate receipts, recompute medians from rounded rows,
or use the table as a new regression-gate pass. The historical box is reported
archived in the published batch; this task did not inspect or operate on it.

## Exclusions and next game consequence

Keep `clean-named-20261202/excluded-recipe.json` excluded. The later
`earned-gun-current/cave_story/capture-refusal.json` also stays withheld:
the [earned-gun capture](../re-notes/cavestory-earned-gun-perf-capture-20261202.md)
ended at mark 7231 instead of requested 7594. Exact END clock/presentation
denominators and strict restored continuation remain unknown. Neither its
planned duration nor its terminating WARP marker makes it a measurement.

The next actual gameplay consequence is to preserve health after the proven
two-HP pillar crossing at batch 4343: inspect shorter ordinary-input steps
through the next 296 batches, where health previously fell to one, before
attempting another earned-gun enemy defeat. The damaging actor and exact
batch remain unknown; no emulator defect is established. A future complete
combat capsule must earn its own END and verified denominators. Japanese
dialogue correctness, package integrity, distribution review and fresh
current-main release qualification remain open. This recovery repair promotes
no release gate and schedules no game or benchmark run.

Verification evidence: `scratch/runs/20261204-cavestory-registry-recovery/`.
Box ID/state/expiry/stop receipt for this task are all **null**.

# Worms 2: fresh current-producer combat capsule

T-a3c04bfb and T-797f7d86; evidence:
`scratch/runs/20261202-worms2-current-producer/`.

The fresh original aimed bazooka route passes ordinary inspection, S/A/C/R,
tiny and full strict FULL replay, and the unmodified maintained perf-suite
loader. The new recipe is queued for a later quiet batch:

`scratch/perf-suite/worms2_demo/current-producer-20261202/worms2_demo/recipe.json`

Recipe SHA-256:
`1150e88337315b1bc2bed7a45d10c866dd516144f0d26edd6e56d9131353cf4f`.
No CPU benchmark, benchmark box, public deployment or game promotion occurred.

## Fresh original and actual source identity

Rehashed all 158 installed original files against the existing original-media
inventory, including the documented `worms2.dat`, landscape and graphics hashes.
No media was fetched, copied, patched or replaced. Read the original controls:
Down aims, held Space charges/fires, and Home centres the current worm. Input
is emulated guest gameplay for compatibility engineering, never real-user capture.

The full locked build passed. Both compilations were performed in this task;
the ordinary run used the first fresh named module, and the capture used a
second fresh compilation with enforced source-reader pins. All 152 WATX input
hashes matched before/actual/after, and all 163 actual compiler source reads
matched their before and after inventories. These freshly compiled modules
are byte-identical. Baseline Git is `cfc335769b95221c45049faa1efd8dceebe1931e`;
`source.patch`, per-scope Git/diffs, compiler facts and `runtime-untracked.patch`
retain the relevant shared-tree differences. Later main changes are not
attributed to these module bytes.

* Fresh named module: `74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`.
* Actual snapshot twin: `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
* Fresh full WARP: `53a289b903db2a295ac5aabd34a715555f2e93c703ab4abe9658dff4cc195ca5`.

Every actual runtime source/media read was pinned before use, checked on the
actual read, and rehashed after closure. Actual Wasm constructors/compilation
were checked against the admitted fresh bytes. No historical module, snapshot
or WARP was executed. No source-reader hold was requested. Recorder owner
RELEASE at 16:36:49 was observed before recording; this task did not edit
`tools/wasm-replay/record.js` or `tools/wasm-replay-profile.cjs`.

## Personally inspected ordinary consequence

The independent ordinary run boots original media with 512 MB, 100000 blocks
per batch, virtual 5 ms clock step, entropy 42 and repaint every batch. Its
finite ordinary input is retained in `input.txt` and the scope configuration.

Personally viewed `observations/before.png`, `charge.png`, `impact.png` and
`consequence.png`: Nadger aims and charges the bazooka; firing removes terrain
beside the castle; the crater persists into Player 1's next turn and Nadger's
health falls from 100 to 63. This is self-damage, **not an opponent hit**. The
earlier Fudge miss into water is not the accepted combat consequence.
The restored `sarc/C.png` was also personally inspected and shows the persistent
crater, Nadger 63 and next Player 1 turn.

## Fresh complete verification

Maintained `tools/snapshot-verify.js`, fresh boot save at 3065 and endpoint
3865: all 512 MB memory, 245451 guest crossings and digest, all 19 host parts,
end pixels and all 22 non-META round-trip chunks match. Independent raw
observations match all 4322 base mutable globals plus the snapshot depth global
for the actual one instance at both endpoints. No duplicate substitute C/R run
was used.

The seed bounds are recomputed from this fresh snapshot's nonzero pages, every
live HOST allocation (including zero buffers), and current compiler input
regions; future allocations use the maintained paired mapping tracking.
Impure-import scans and pure probes remain enabled. No purity overrides,
promoted writers, settings, loose mismatches, exclusions or flush were accepted.

Tiny 3065..3067 passes complete END/EOF strict FULL: 33 actual guest ms,
2 presentations, 3 batch MARKs, all memory and all 4323 mutable globals at both
endpoints. Its actual recorded getters are `[2568,2570]`.

Fresh full 3065..3865 passes the same strict checks:

* Original CLI guest clock: 43518 to 54251, **10733 guest ms**.
* Actual presentation counter: 2568 to 3212, **644 presentation events**.
* 801 MARKs are batch boundaries, not frames; 800 `run` calls.
* 44356 exports, 248045 imports, 631 memory runs / 42240 changed bytes.
* Complete END/EOF with no open crossing stack; final all-memory hash
  `8e2652e9:a8f79822`, matching uninterrupted A/C.
* Direct maintained producer/raw ledger and strict replay match all 4323
  mutable globals of every actual instance at BOTH endpoints. The one-word
  global negative control rejects a changed endpoint.
* Both real getter calls are now inside the fresh WARP: `[2568,3212]`.

Replay uses `now:()=>0`; no CPU measurement was taken. The current unmodified
loader's before/actual-compile/after SHA-256 is
`b96ec36d38ab3f687c1dc61418a2063678b3573d7f49324a41d058e5a220ff6e`.
It admits the fresh recipe and original producer/raw artifacts without an
adapter. `package-check.json`, `window-*.json` and `quiet-batch-queue.json`
retain the outcome. Static admission can be reproduced without executing Wasm:

```sh
node scratch/runs/20261202-worms2-current-producer/validate-current.cjs
```

The old `aimed-20261202` getter-conflict capsule remains **EXCLUDED forever**.
It was not adapted, rewritten, promoted or queued. Matching guest consequences
or denominators do not qualify that historical recording.

## Resource custody and retained author errors

Budgeted capture from original sizes before starting: 20529675-byte snapshots
and approximately 28.6 MB WARP, with a 241 MB task reservation. Every emulator
or strict replay scope used one weighted flock slot and finite native-supervise
custody, plus an independent 1.7 GB disk guard and bounded logs. Successful
scopes closed native 0/no leaks; independent PID checks are retained. The owner
8 GB disk target remains unmet; no capture guard or hard floor was lowered.
Only this task's closed S2 and tiny WARP were gzipped; `closed-compression.json`
contains full decoded SHA proofs and exact recovery commands. The fresh S and
full WARP remain directly available. Capsule files are hard links to original
closed artifacts, not extra memory/media copies.

Retained author errors: the initial preparation assumed an optional `dlls`
array existed; the first ordinary observer expected a snapshot twin before
instantiation, so that scope failed closed without running the guest. The
separate ordinary2 scope used the correct fresh named bytes. Initial packaging
used the wrong suite-directory basename; a second catalog duplicated a generated
manifest entry. Both unadmitted catalogs/errors are retained. The final package
uses the required nested `worms2_demo` directory and `capsule-final`, with the
original producer bytes unchanged. No runtime was repeated to fix packaging,
and no maintained loader gate was changed.

No emulator repair was needed or made. No rejected action was retried,
rephrased or rerouted; no retired GetCaps/inputfilter/clipboard/toolbar/hittest
action was attempted. No Wine reference, Python, agent/worker spawn, remote box
or public deployment occurred. Box ID/state/expiry/create/delete/stop receipt
are all null. Foreign WIP and the historical capsule were preserved.

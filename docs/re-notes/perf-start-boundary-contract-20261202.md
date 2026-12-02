# Recording loop-top endpoint contract, 2026-12-02

Assignment T-797f7d86 repairs one maintained producer/loader contract. Evidence:
`scratch/runs/20261202-perf-start-boundary-contract/`. The original
`20261202-heroes3-walk-capsule` remains immutable and excluded: its missing
start getter calls cannot be recovered from endpoint globals.

Ordinary input controls the guest game solely for emulator compatibility and
recording validation. No Wine reference, historical module execution, guest
patch, quiet box or CPU measurement was used.

## Maintained contract

`test/run.js` formerly read presentation getters before the recorder opened
SNAP. Consequently the original WARP retained only the end getter call. The
CLI now passes the actual boundary observer to `record.mark`: SNAP and the
start MARK precede the real start getters, and the real end getters precede
END. Interior batches do not call the observer. No getter history is invented.

The recorder directly writes a versioned JSONL boundary stream containing the
batch, complete memory size/hash, and raw mutable globals of every actual
retained instance, including retired cooperative instances. It reads native
exports without adding guest calls. The CLI enables this stream beside the
WARP as `<file>.globals.jsonl`.

New original-window captures declare `producer` with `schemaVersion: 1`,
`kind: "warp-loop-boundaries"`, and exact stdout/global artifact path/SHA
pins. Both must occur uniquely in the existing nonempty evidence log list.
Successful stderr is a separate required `{path, sha256, bytes}` stream;
zero bytes is valid only when its actual file size and SHA agree. The loader
accepts rich boundary memory observations only through this explicit schema,
compares every instance/global, and still requires the actual getter history
`[start,end]`. The legacy compact receipt contract is unchanged.

Strict FULL replay, crossing balance, complete END, no settings/loose/flush,
original module identity, snapshot instance identities, actual presentation
counters and bounded virtual guest time remain required. No gate was relaxed
and no metadata adapter or normalization was added.

## Author validation

The new tracked recorder regression constructs two actual instances, records
real CLI loop-top observers, and strictly replays all endpoint globals. It
fails against the pre-repair recorder and passes with the repair. Extended
producer fixtures fail against the old loader and pass with the explicit
schema. Negative cases retain the missing-start-getter rejection and reject
wrong pins, unknown fields, missing globals, conflicting memory, and stderr
size/hash/identity errors. These tests have no retained-run dependency.

Focused producer, suite (70), late file writer (9 FULL), export range (8), and
retained input (9) tests passed, as did the full flocked build. A mistakenly
named nonexistent snapshot test was not counted; the fresh original snapshot
roundtrip supplies the runtime snapshot check.

A fresh named module was compiled with 152 source inputs checked
before/actual-read/after. Base SHA is
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`;
actual snapshot/recording twin SHA is
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
The original 24 media files were retained and pinned. A prelaunch observer
pin omission closed exit 3/noLeaks before any guest module execution; its
receipt remains excluded. A separately named fresh verification then passed.

The author personally viewed the ordinary chest reward (20500 to 21500 gold)
and subsequent ground walking. Fresh S5055..5155 A/C/R passes all 512 MiB,
crossings, 19 host parts, end pixels, non-META roundtrip, and every one of
4323 mutable twin globals for each of ten actual instances at both endpoints.
The tiny 5055..5059 window passes complete strict FULL replay with actual
start/end calls and the same all-instance global checks. Closed roundtrip
and tiny artifacts have verified lossless recovery receipts.

The fresh full 5055..5155 recording also passes complete strict FULL replay:
101 batch MARKs, 299 actual run calls, 13,342 export crossings, 1,303,770
import crossings, 13 memory events/66,284 bytes, ten instances. Both endpoints
match all 512 MiB and all 4323 mutable globals per instance; the end also
matches the uninterrupted original. Main's actual getter history is
`[295,303]`; all live cooperative getters retain their actual `[0,0]`.
The virtual clock advances 511200 to 521200: exactly 10000 guest milliseconds
and eight presentation events. MARKs are batch boundaries, not frames.

The full capture and strict scopes closed native exit 0/noLeaks. The author
personally re-viewed the full recording's start/step/end walking PNGs. All
152 compiler inputs and actual host/media/module reads pass the retained
before/actual/after postflight checks. Shared free space fell below the
collection guard after collection had closed; the read-only strict scope
used a separate 1.6 GB floor, retaining 100 MB above the owner's 1.5 GB floor.
No replay/admission check changed.

The actual current maintained loader was pinned before its read, at
`Module._compile`, and afterward (SHA
`b96ec36d38ab3f687c1dc61418a2063678b3573d7f49324a41d058e5a220ff6e`).
Its original-module `loadRecipe` and `projectCapture` both pass without
qualification, adaptation or normalization. The fresh recipe is queued at
`scratch/perf-suite/heroes3_demo/start-boundary-20261202/heroes3_demo/recipe.json`
(SHA `bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0`).
It awaits a later quiet batch; no CPU measurement was taken and no box was
created (ID/state/expiry/stop receipt are all null).

Git contains the maintained source, focused tests and this note. Ignored run
artifacts retain exact source patches, raw endpoint values, actual-read pins,
all strict receipts, native closure, selected screenshots, lossless recovery
recipes, and the final result published last. The earlier walking capsule is
still excluded; only this fresh original is admitted.

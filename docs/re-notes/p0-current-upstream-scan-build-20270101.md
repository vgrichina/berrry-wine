# Current published scan-skip build, 2027-01-01

Run: `scratch/runs/P0-current-upstream-scan-build-20270101T0300/`.
Tested source: `b8f581b23c488fd6f66b337fcd5007b221ce9ff4`, including
merge `25cf6c6cb` and scan-skip change `e768eb99c`. No tracked source diff,
repair, rollback, adoption of foreign WIP, or build-policy change was needed.

The ordinary full build passed with actual exit 0, close 0, null signal,
both stream EOF events, and fsynced/read-back logs and join evidence:

```sh
PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH \
  flock /tmp/wine-build.lock bash tools/build.sh
```

No build overrides were supplied. All 53 normal build steps completed, including
the callback census, compiler provenance, overlaps and build budget. The build
runner recorded Node v24.18.1. The instruction counter was unavailable on this
host (`perf stat cannot count instructions:u here`); the normal documented
calibration fallback ran and passed. No budget or gate was disabled or raised.

## Retained canonical outputs

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `wine-assembly.wasm` | 3010286 | `59235635fd9a2e911a4010e036f29dfdd3dfeaf22c8cd23d307f4e902b130b85` |
| `wine-assembly.compat.wasm` | 3013366 | `36bae26e6772dedde8de6440739cfd99c7d1c662f5a191f641088be8d8b111d2` |
| `watx-facts.json` | 3898323 | `96d1699908241dc7d68ac45737ca7838534fd56bfbaccf6a04523de606c033b4` |

The run retains both modules and matching facts. Strict facts verification
passed against all 168 physical compiler inputs. The 196 canonical files were
hashed before build and after focused tests and remained identical. Extended
source binding records 895 files, including compiler/build code, callback
reviews and focused tests, with their physical bytes checked against Git HEAD.
The run's `source-before.diff` and `relevant-binary.diff` are empty.

The actual `$uop_run` producer hash and current reviewed hash both equal
`57e35336c484e5697d7a5fab8bff6b1ccece4c601bb736de1e2a57a11cd5e041`.
The published review is
`tools/callback-ownership-reviews/20270101T023500Z-uop-scan-skip.json`.
SCANSKIP synchronously reads guest memory, advances guest registers and charges
whole loop passes; this producer adds no host call, yield, asynchronous work or
retained pointer. The normal census accepted 495 source boundaries. This review
concerns original Windows emulator functional correctness.

## Focused functional results

Every command below closed with actual exit 0, null signal, both stream EOFs
and fsynced logs. Explicit module paths selected the freshly built artifacts;
the tests did not trigger an implicit rebuild.

- `test/test-uop-scan-skip.js`: PASS, 1234 comparisons on each of tail-call
  and compatibility modules; discovered in the normal unit tier.
- `test/test-uop-compiler.js`: PASS on both modules, comparing guest execution
  semantics with the threaded interpreter.
- `test/test-uop-opt-identity.js`: PASS for unset versus explicit shipped
  default policy, equal arena digest and 474 result lines. Its optional
  historical pre-optimization module comparison is SKIP because no control
  module was supplied.
- `test/test-uop-context-flags.js`: PASS, 16 context/flag controls over both
  clocks and four policy masks.
- `test/test-delphi2009-fold.js`: SKIP, absent
  `test/binaries/candidates/gm-locomalito-they-came-from-verminest/extracted/Verminest.exe`.
  Its process exit 0 does not qualify the missing fixture.

`build-summary.json`, `focused-summary.json`, `current-source-binding.json`,
`actual-callback-review.json`, durable `*-join.json` receipts, original logs,
and `recovery.json` preserve the evidence and recovery recipe. `result.json`
is written last after publication and closure checks.

The old `da57c0bd…` / `05e4f1fb…` pair remains historical evidence for
`c7d51d7e…`. This run establishes a current normal build and functional controls;
it does not qualify P1 game routes, runtime acceptance, performance, or historical
snapshots against the new source. This note's source-only commit adds no game
qualification. No emulator/game campaign, browser, native-game run, remote box,
benchmark, deployment or worker was allocated. Box ID/state/expiry/stop receipt
are all null. Held and stopped experiments remain closed.

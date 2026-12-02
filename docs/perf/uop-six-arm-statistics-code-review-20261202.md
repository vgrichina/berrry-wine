# Six-arm consumer statistics/input review, 2026-12-02

One actionable input-validation defect found in published commit
`32a187f042f3ca6ea23a931166574af4aad18500`. No statistical arithmetic defect
was found within the coverage below. Review concerns offline compatibility and
performance tooling for the Windows 98 WebAssembly emulator, not gameplay
acceptance or performance qualification. No production code or tests changed.

## P2: Require a string arm before property lookup and order validation

Location: `tools/uop-six-arm-results.cjs:92`, with consequences at lines 98–99
and 112. `Object.hasOwn(ARMS, s.arm)` coerces a JSON array such as `["control"]`
to the property key `"control"`. Thus a sample whose arm is an array passes the
known-arm check. Settings lookup and group/duplicate keys also coerce that
array, but the acquisition-order check compares arm objects by reference.
Two distinct arrays naming the same arm therefore pass the “arms must
alternate” rule. This is a schema violation with an observable experimental
schedule consequence, not merely different formatting in retained samples.

Minimal schema reproduction, starting from the existing authored fixture:

```js
const { fixture } = require('./test/test-uop-six-arm-results.cjs');
const { consume } = require('./tools/uop-six-arm-results.cjs');
const f = fixture();
f.samples[0].arm = ['control'];
console.log(consume(f).status); // actual: synthetic; expected: invalid
```

Minimal order-bypass extension (start with a fresh fixture):

```js
const f = fixture();
const i = f.samples.findIndex(s => s.engine === 'v8' &&
  s.workload === 'H3walk' && s.arm === 'control' && s.repeat === 2);
f.samples.splice(1, 0, f.samples.splice(i, 1)[0]);
// These are now consecutive controls in the same engine/workload cohort.
f.samples[0].arm = ['control'];
f.samples[1].arm = ['control'];
console.log(consume(f).status); // actual: synthetic; expected: invalid
```

The retained CLI reproduction `adjacent-array-control.json` exits **0**, emits
`status:"synthetic"`, `errors:[]`, 48 rows and 144 accepted samples. Removing
only the two array conversions (`adjacent-string-control.json`) exits **1**,
emits `status:"invalid"`, no rows/samples, and exactly:

```text
v8/H3walk/control/2: arms must alternate in raw acquisition order
```

A one-field array mutation also exits 0 (`array-arm.json`); converting every
arm to a one-element array exits 0 (`all-array-arms.json`). All are invented
receipts. No real acquisition schedule was examined or alleged defective.
A malformed producer adapter can consequently publish a success result for
non-alternating controls, defeating the consumer's intended scheduling check
and allowing drift-confounded inputs into its summaries.

Practical fix: require `typeof s.arm === 'string'` before `Object.hasOwn`.
Keep the existing exact numeric mask and ordered settings comparisons.
`test/test-uop-six-arm-results.cjs:76` covers only an unknown string, and line
85 covers adjacent string arms. Add both array-type rejection and the adjacent
array schedule above, asserting invalid status, no rows/samples and CLI exit 1.
These are two manifestations of one defect, not separate findings.

## Bounded coverage and intended limitations

Read the full consumer and focused tests, the Dashboard request T-296bd790,
consumer documentation, prerequisite audit and performance method. Executed
23 authored synthetic CLI cases against the existing consumer only. The test
module was imported solely for its process-free `fixture()` export; its test
runner was not executed. No module build was needed for this documentation
commit. All CLI children exited normally, with null signals and no launch
errors; full stdout/stderr and status/error receipts are retained.

Synthetic checks covered odd/even medians, positive safe-integer extremes,
whole-engine user CPU, separate system CPU (including valid zero system CPU),
per-original-frame normalization, independent engine/workload grouping,
repeat-ordered raw controls and their min/max deviations, missing control,
duplicate repetition, mask mismatch, unknown string arm, zero frames, missing
module, and invalid negative/zero/fractional/string/unsafe CPU fields. Literal
JSON `1e400` exercised nonfinite parsing and was rejected. The generator's
separate `overflow-user` case serializes Infinity to null and tests null
rejection; it is not evidence of Infinity surviving JSON serialization.
Static review also checked the focused tests' direct Infinity/NaN rejection,
missing repeat, identity, work-equality and qualification checks.

For arithmetic isolation, `grouped-arithmetic` multiplies SM CPU by two and
BG2 CPU by three. SM/BG2/A returns median 486,000 user µs, 48.6 user ms/frame
and approximately −19%; V8/H2/A remains 81,000 user µs. Its raw SM/BG2 controls
are 540,000 / 600,000 / 720,000 µs. The four-repeat fixture returns the midpoint
110,000 µs control median. The baseline uses 100,000 µs control median,
−10%/+20% raw control band, A at 8.1 user ms/frame and separate 500,000 µs
system median. The `all` row remains explicitly an interaction. These are
synthetic arithmetic observations only.

Documented limitations are not findings: upstream qualification and receipt
honesty are assertions, digests are not opened or authenticated, the raw
control band is not a confidence interval, starting-arm rotation/randomization
is not inferred, and recommendations remain null. Compilation/restoration/
tier-up/verification are intentionally included in whole-engine user CPU.
Repetition labels reject duplicate engine/workload/arm/repeat tuples; a shared
qualification digest is explicitly allowed for a producer cohort receipt.
This review does not prove receipt uniqueness beyond that contract, producer
correctness, behavior at unbounded input sizes or exhaustive numeric coverage.

T-296bd790 remains incomplete: exact `648a6b87` module/compiler facts and
compatible original H3walk/H2/SC/BG2 capsules are still missing. No recovery,
variant execution, benchmark, emulator/browser/game/replay/native-engine run,
profile, download, box or worker was attempted.

## Source pins and evidence

SHA-256 of reviewed bytes (no relevant uncommitted diff):

| Source | SHA-256 |
|---|---|
| `tools/uop-six-arm-results.cjs` | `9940f56f7fd698f3092400ba072e461e5e053c42ed8854a95064c5b52505a1c9` |
| `test/test-uop-six-arm-results.cjs` | `4d03263473be3cd33929875cd4a38162775eb775fe402705a107bd8f860d97d4` |
| `docs/perf/uop-six-arm-results.md` | `a76af8eb0678b95a174dfe2090285d710fcbc5b47724c4612e175c6608ec471b` |

Evidence: `scratch/runs/20261202-uop-six-arm-statistics-code-review/`.
`cases.json` preserves every exit, signal, launch error, result status and
consumer error. Named JSON inputs are complete authored receipts;
`*.stdout.gz` and `*.stderr.gz` decompress to the complete, unedited CLI
streams, including invalid/incomplete results. `review.cjs` records the main
22-case generator/invocations; the literal-overflow input is retained directly.
Reproduce a case with `node tools/uop-six-arm-results.cjs <input.json>`;
recover reviewed sources from the pinned Git commit, not a source-tree copy.
The run also retains source hashes, relevant binary diff, owned-note new-file
patch, publication receipts and artifact digests. `result.json` is written last.
No box was created: box ID/state/expiry/create/delete/stop receipt are all null.

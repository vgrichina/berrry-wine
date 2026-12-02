# Cross-build fixed-work qualification — 2026-12-02

`tools/perf-crossbuild-qualify.cjs` admits a deliberately narrow class of
code-only modules against an immutable original gameplay capsule. This is
functional tooling toward T-797f7d86/T-114261b2. It establishes no current
performance result and does not complete either overall task.

## Contract

The original recipe, capture evidence, input, `.wasnap`, WARP and continuation
segments remain byte-for-byte unchanged. The baseline must be the exact module,
commit and retained source patch in that original recipe. The descriptor names
the candidate module and its explicit commit/patch identity separately. Every
artifact reference is an absolute `{path, sha256}` pair; a non-null patch hash
also requires the actual retained `sourcePatch` artifact. Hashes identify bytes;
they do not establish that somebody compiled a module from the claimed source.
The live gate retains its independent current build/source attestation and
requires the candidate to equal that exact module or its supported snapshot
twin. A control transform retains its explicit transform provenance and is
never relabeled as a current build or an optimization.

Before either child restores memory, qualification checks:

- The original base module reproduces the recorded snapshot twin exactly using
  the maintained `prepareModuleBytes`. WASNAP META identifies the base module,
  whereas WARP identifies the prepared twin. These hashes are not interchanged.
- Every non-code wasm section is byte-identical, including types, imports and
  memory limits/sharing, function declaration order, globals and initializers,
  export indices, tables/elements, data, region-layout fingerprint and custom
  metadata. Changed function bodies retain their exact local declarations.
- General body edits require complete, unique, unchanged function and global
  identity maps in the module's name section. Equal signatures alone are
  insufficient. Imported globals/tables, start functions, table mutation,
  memory growth and passive-segment mutation are unsupported. The maintained
  instruction walker checks actual instructions, not opcode-looking immediates.
- Unnamed modules admit only the mechanically proved `entry-nop-control`
  transform: insert one or more NOP instructions immediately after unchanged
  locals, preserving every original instruction byte and index. No arbitrary
  edit, rename, custom-section-only change or index remapping qualifies here.
- The full, hash-checked WASNAP container supplies the original memory, globals,
  host-part set/schema and execution fingerprint. Child processes and parallel
  workers are unsupported. Cooperative saved instances are supported.
- An original capture-pinned source manifest identifies the frozen host. Both
  sides must declare precisely the same host/lib/CLI sources. The gate checks
  their complete current path set and actual hashes. Host/schema changes
  require another contract; this tool does not migrate them.
- An independent WARP grammar walk checks the exact source fingerprint, all
  segments, balanced crossings, contiguous batch marks, one initial SNAP, one
  final full HASH and an actual END at EOF. Extra, missing or trailing input
  is refused. Original expected hashes and counts come from capture evidence.

Each side runs in a separate finite `native-supervise.cjs` process scope. The
maintained replayer restores the original embedded WARP SNAP, checks all
recorded import arguments, results, nested crossings, export returns/traps and
the original **full** memory hash. No settings, cache flush, guest-only hash,
loose result or `crossBuild` mode is enabled. Its `logWasm` is the independently
verified original module; this explicit relationship does not rewrite either
WARP fingerprint or expected result. The initial restored memory and original
mutable globals must also equal WASNAP, not just another candidate run.

For general named body edits, an additional independent observation hashes
**all linear memory and all mutable globals on entry and exit of every import
and export**, together with crossing identities, arguments, returns and throws.
The candidate must match the exact original baseline's observation. This catches
transient output buffers that later become equal again and would evade a final
memory hash alone. It is intentionally expensive; the 300-second child limit
fails closed. Use a short supported capsule. Entry-NOP controls have universal
instruction-preservation proof instead; both real executions still validate
all original WARP expectations and match their complete crossing transcript,
initial/final memory and final globals. That limited proof does not authorize
other unnamed body edits.

The tool resolves only pure, zero-argument getter wrappers ending in an i32
`global.get` for `get_tick_count` and `get_present_frame_ends`. It reads those
exported globals directly at each original MARK without calling guest code.
Actual guest-clock and per-instance presentation deltas must equal the original
recipe denominators. MARK counts and run calls are never substituted for
presentations. Different instance sets or unsupported getter implementations
refuse. All replay clocks return constant zero: qualification records no CPU
counters and makes no performance measurement.

Only after both processes exit zero without leaks, all original checks pass,
and the complete observations agree does the tool atomically publish a
`crossbuild-fixed-work-qualification` artifact. It pins the descriptor, source
and candidate modules, original artifacts/segments, producer dependencies,
Node executable, compatibility proof, host schema, work and both supervised
receipts/observations. Consumers revalidate these pins, structural checks and
observations. A changed producer requires fresh qualification. These are local
producer receipts, not an adversarial remote attestation or a signed proof of
honest source authorship. Qualification proves this recorded window, not all
possible gameplay.

## Usage

Start with a genuine measurement recipe and its retained original base module.
A descriptor has this shape (replace placeholders with exact identities):

```json
{
  "schemaVersion": 1,
  "recipeDirectory": "/absolute/original-suite/app",
  "sourceBase": {"path": "/absolute/base.wasm", "sha256": "..."},
  "sourceManifest": {"path": "/absolute/original-suite/app/source.json", "sha256": "..."},
  "baseline": {
    "wasm": {"path": "/absolute/original-suite/app/snapshot.wasm", "sha256": "..."},
    "commit": "original full commit",
    "sourcePatchSha256": null,
    "hostManifest": {"path": "/absolute/original-suite/app/source.json", "sha256": "..."}
  },
  "candidate": {
    "wasm": {"path": "/absolute/candidate.snapshot.wasm", "sha256": "..."},
    "commit": "candidate full commit",
    "sourcePatchSha256": null,
    "hostManifest": {"path": "/absolute/candidate-host-sources.json", "sha256": "..."}
  }
}
```

Run under an available common weighted emulator slot and an outer finite
supervisor, as for any emulator execution:

```sh
node tools/perf-crossbuild-qualify.cjs qualify descriptor.json NEW_DIR/qualification.json
node tools/perf-crossbuild-qualify.cjs verify NEW_DIR/qualification.json
```

Failures retain diagnostic jobs and supervisor receipts, but no complete
qualification artifact. Always use a fresh output directory for another run.
The child `observe` operation is internal evidence collection; its output alone
is not an accepted qualification.

For maintained consumers, create separate baseline/candidate suite directories.
Each app directory contains only `qualified-replay.json`, with this contract:

```json
{
  "schemaVersion": 1,
  "kind": "qualified-crossbuild-projection",
  "qualification": {"path": "/absolute/NEW_DIR/qualification.json", "sha256": "..."},
  "side": "candidate"
}
```

Use `"side":"baseline"` for the other directory. The directory's basename
must equal the original app ID. No `recipe.json` is copied or rewritten.
`perf-suite.loadRecipe` produces a virtual recipe identity bound to the original
recipe, sidecar and proof. This supports retained aggregation and the gate's
`bench-box.js` planning/record path. It does not add a cross-build mode to the
standalone `perf-warp-runner.cjs` adapter; unsupported paths still fail closed.
The quiet plan pins/uploads the original fingerprint module separately from
the candidate, alongside the unchanged WARP/SNAP inputs. Native samples still
use full validation, independently checked native termination/CPU receipts,
same host/engines and the existing median/comparator rules. No allocation or
native timing was performed here.

`perf-gate-job.loadQualifiedPair` allows distinct module hashes only when both
sides refer to the same complete proof and original capsule. Dirty sources,
missing build provenance, host changes, stale candidate inventory, an unrelated
current module, changed inputs/work or a missing proof still refuse. Existing
canonical captures and historical native measurements are never upgraded into
current measurements by this tool.

## Actual original-game mechanism control

Evidence: `scratch/runs/20261202-perf-crossbuild-qualify/`.
The retained, reviewed Captain Claw demo gameplay capsule at batches
1700..1800 was independently replayed twice, using these distinct modules:

| Role | SHA-256 |
|---|---|
| Original base | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` |
| Original snapshot twin / baseline | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |
| Entry-NOP control in hot emulator function 1601 | `acec2017ddc8913d5768f0f64fadeda57e16b7e10414d0621e79f2a1ec3f77f1` |

Only the actual function body and its enclosing code-section length change.
Every other section and every original instruction remains identical. The
retained recovery script reconstructs the candidate from the immutable original
module; no WAT optimizer or game binary was edited. This is explicitly a
semantics-preserving control, **not an optimization or performance win**.

Both runs retain original full hash `1712863497:1621611938`, 500 actual run
calls, 15,406 export crossings, 86,973 import crossings, two instances and 101
batch marks. Direct guest-clock readings advance 169957 → 179957 (10,000 ms);
the main presentation count advances 615 → 715, and the other instance remains
zero. These are 100 actual presentations. The getter clock is six milliseconds
ahead of the capture's loop-top host-clock reading at both boundaries; their
window deltas agree exactly. Final full-memory SHA-256 is
`47c7b6ce5880228d093e48e9ca122db2f394ac40425af3929e0379408581efbc`;
all final mutable globals and 204,758 transcript boundary events also agree.
The original WASNAP, canonical recipe/history, input, expected hashes and WARP
bytes remain unchanged.

Two real original-module negatives are retained. Changing `get_eip` to return
zero refuses qualification before candidate restore because this unnamed
module lacks the required identities for arbitrary edits. A separate fresh,
finite correctness-only probe confirms an actual runtime divergence at event 7:
recorded `0x07500d00`, candidate `0`. It exits nonzero, closes cleanly and emits
no observation/proof. Changing an actual element-section table entry refuses
before restore with section 9 mismatch. Synthetic tests additionally cover ABI,
global initializer, region/custom layout, missing/truncated/trailing logs,
host/schema drift, denominator changes, proof tampering, valid named-body
changes, hidden table mutation, and the transient-output case described above.
A synthetic clean-source gate fixture and a four-app quiet plan exercise the
maintained integration without any box allocation.

The first bounded slot-admission attempt expired with status 75 without
starting guest code; its closed scope is retained. The successful original
proof uses a fresh scope. The intentionally divergent probe is a failure
control, never gameplay qualification. Final focused/build/publication and
process-closure outcomes are recorded in `result.json`, written last. Box ID,
state, expiry, creation/deletion time and stop receipt are all null.

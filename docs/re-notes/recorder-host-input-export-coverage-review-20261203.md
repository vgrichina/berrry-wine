# Recorder host-input export coverage review, 2026-12-03

**No analogous maintained-default defect was reproduced.** The recorder's
default export policy scans all memory; bounded export ranges are supplied by
the caller. There is no maintained DirectInput seed-selection list in
`tools/wasm-replay*` or `tools/perf-suite*` to correct. Existing tests have no
DirectInput-specific external-write case, but do exercise the underlying
missing-range, nested-copy and allocator-baseline contracts. No source or
tracked test changes are justified by this review.

This is guest DirectInput compatibility engineering for the Windows 98
emulator, not real-user input capture or security work. Evidence:
`scratch/runs/20261203-recorder-host-input-export-coverage-review/`.

## Call paths and obligations

* `test/run.js:5534` creates `tools/wasm-replay/record.js` with default
  `sync:'exports'` (:5537). It passes explicit export/import overrides and
  caller-provided ranges separately (:5544–5565); it does not generate seeds.
  The recorder CLI path refuses real Worker-thread recording (:5582–5585).
* `record.js:92–112` defaults to `exports -> ['all','impure']` and validates
  opt-in bounded export ranges. Bounds expand outward to 64 KiB chunks.
  `wrapExports` (:458–500) emits pending host differences **before** the
  function call and absorbs Wasm stores afterward, including throws.
  Default `all` supplies no chunk restriction; no knowledge of the DirectInput
  region's current placement is required.
* `wrapImports` (:407–455) absorbs before scanned imports and emits afterward.
  An earlier host write outside custom export coverage can therefore disappear
  into that absorb. `finish` (:577–584) scans all memory, but cannot recover an
  already absorbed difference. This explains the custom BG2 omission without
  establishing a recorder-default bug.
* `record.js:286–299` bounds **import** scans independently with `scanRanges`.
  File-read aliases always keep full scans (:67–70, :416–420); probes also
  retain full scans and full nested-export coverage (:429–440, :474–484).
  Allocator observation (:131–192) extends bounded coverage only after both
  mapping endpoints prove a contiguous span. It does not discover existing
  process-shared fixed buffers or certify every host writer.
* `docs/wasm-replay.md:119–150` explicitly requires bounds from actual writer
  destinations and seeds for buffers already in the starting snapshot. The
  BG2 `$DI_MOUSE_INPUT_STATE` buffer is such a seed responsibility. Dynamic
  allocation tracking alone cannot substitute for it.
* `tools/perf-suite.js:5–44` consumes recipes, reviewed capture evidence and
  recorded artifacts; it is not a capture producer. `projectCapture` (:404)
  validates supplied producer receipts, including strict FULL settings/hashes
  (:456–466), rather than generating export ranges. `perf-warp-runner.cjs:90`
  reads those supplied capture artifacts. No seed policy lives in either path.

## Actual renderer writers

`lib/renderer-input.js:138` obtains the moving region base from the generated
region map. `_queueDirectInputMouseEvent` (:156–233) writes ring entries,
tail and overflow accumulators with ordinary or atomic stores. Wheel input
(:248–256) also writes the +284 accumulator; the region spans 288 bytes.
Injected mouse motion (:726–735) and ordinary renderer motion (:3124–3138)
write X/Y accumulators directly, then enqueue motion. Buttons share the queue
helper (:236–242). These writes occur outside the export wrappers; covering
only host imports is insufficient.

The file also has allocated text-buffer writes (:3521–3525, :3581) before
`send_message`. Default full export scanning covers those boundaries too;
custom bounded policies must cover the destinations or establish their
allocation contract. This review does not certify every purity entry, every
input path in other files, concurrent shared-memory writes during Wasm
execution, or every custom heavy/light policy. `heavy` deliberately skips
light getters (`record.js:45–51`, `docs/wasm-replay.md:108–117`); it is not the
default `exports` policy and has documented coverage limits.

## Synthetic check and existing regressions

The retained `fixture.cjs` runs the **actual renderer queue helpers** against a
synthetic 256 KiB shared buffer and the actual recorder scan/wrapper code.
Only signature metadata and Wasm crossings are mocked; no module is compiled
or executed, and no WARP replay runs. Scan instrumentation observes emitted
ranges and shadow state. Mouse motion, button and wheel writes precede a mock
`run` that calls scanned `set_event`:

* Default options emit those input bytes before the import absorb: PASS.
* Custom seed omitting the input chunk emits zero input bytes; the import
  absorb consumes them and final full synchronization emits none: PASS as a
  negative control reproducing the documented loss mechanism.
* Adding exactly the synthetic region's 288-byte seed restores the default's
  emitted byte count, END memory hash and crossing counts: PASS.

This observes recording order, not replay correctness or gameplay. The first
fixture attempt omitted `module:'host'` from mock import metadata and failed
before crossings; correcting the fixture produced the checks above. No
production defect was inferred from that fixture error.

Source-reviewed existing regressions (not rerun, since this task forbids WARP
replay): `test/test-wasm-replay-export-ranges.js:63–139` covers nested host
copies, omitted ranges, malformed bounds, default-equivalent full scans and
equal-old-shadow allocation restoration. `test-wasm-replay-absorb-copy.js`
compares complete traces, every shadow, pending baselines and both memory /
mutable-global endpoints, with lost-copy/baseline negative controls.
`test-wasm-replay-late-file-writes.js` covers all three file-read aliases with
later sparse destinations, count outputs, partial/error/pending results and
nested consumers despite import calibration bounds. `test-wasm-replay-retained-input.js`
covers later allocations, both allocator exports and missing endpoints;
`test-wasm-replay-writers.js` covers unlisted writers, promotion and nested
light-export stores. These are complementary tests, not universal input
coverage guarantees. A tracked DI-specific default-policy test remains absent;
its absence alone is not a reproduced contract defect.

The [BG2 corrected capture](bg2-directinput-export-coverage-capture-20261203.md)
already passed strict FULL after its sole seed addition. The later
[quiet batch](../perf/bench-bg2-node24-gameplay-batch-20261203.md) reports all
30 strict FULL passes; neither was repeated here. No emulator/browser/game,
replay, timing, downloads, Boat box, child worker or deployment ran. Only this
note is published; no full build is required for a documentation-only change.
Source hashes and relevant existing dirty diff are retained; concurrent
unowned changes are not treated as an unchanged-tree qualification. Evidence
stays below 20 MB, sampled free disk exceeds 6 GB, result.json is sealed last,
and ownership/processes are released. Box ID/state/expiry/create/delete/stop
receipt are all null.

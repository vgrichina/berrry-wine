# Build

```bash
bash tools/build.sh
```

Compiles the `(include ...)` closure rooted at **`src/main.watx`** with the vendored WATX compiler (`tools/build-compile-wat.js`) into `build/wine-assembly.wasm` — **`wat2wasm` is not used**. `build/combined.wat` is written from the same include list for grep/`check-parens`/`func-index` and is not itself compiled.

Set `WINE_COMBINED_WAT` to an explicit trusted local output path to move only
that generated intermediate. The default remains `build/combined.wat`; relative
paths resolve from the repository root. Empty/blank paths and NUL bytes are
rejected. Parent directories are created, and the output entry must be a regular
file, never a symlink (including a dangling link), FIFO or directory. Existing
byte-identical output is left untouched, including its mtime. Choose an owned
destination: a differing regular file there is overwritten.

For example, after checking available disk space, an owned disk-backed directory
can hold this intermediate during a full build:

```sh
combined_dir=$(mktemp -d /tmp/wine-combined.XXXXXX)
WINE_COMBINED_WAT="$combined_dir/combined.wat" flock /tmp/wine-build.lock bash tools/build.sh
node tools/func-index.js 433 --combined="$combined_dir/combined.wat"
rm -- "$combined_dir/combined.wat"
rmdir -- "$combined_dir"
```

The opt-in leaves the default combined file untouched. WASM, compiler facts and
the region map keep their canonical locations; compilation still reads the
unchanged `src/main.watx` closure. `func-index --combined` walks the selected text
instead of the default compiler-facts table; that walk cannot reliably identify
compiler-generated functions. Keep matching compiler facts or named artifacts
when identifying compiled indices. Removing the temporary directory removes that
text, so retain or regenerate it before later text-based inspection.
Output selection does not change resource floors or grant permission to use a
filesystem prohibited by the current task's policy.

Set `WINE_SKIP_COMBINED_WAT=1` to suppress only this optional human-readable
text artifact during a full build:

```sh
WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh
```

The concat step still runs and explicitly reports that the text was not
refreshed. It does not open or write the selected output or create its parent
directory. An absent output stays absent; any existing file stays untouched
and may be stale. Use the freshly compiled `build/watx-facts.json` (including
the default `func-index` lookup) for compiled identities, rather than treating
old combined text as current. Compilation, manifest, fragment, region,
callback, overlap and budget gates still run normally. Unset or `0` preserves
the existing full text generation; any other value is a configuration error.
`WINE_COMBINED_WAT` path validation still applies even when text is skipped.
This option does not change resource floors or authorize RAM scratch.

## Opt-in declaration identities

```sh
WINE_WAT_NAMES=1 flock /tmp/wine-build.lock bash tools/build.sh
# Compiler-only equivalent (does not run the full build gates):
node tools/build-compile-wat.js --names
```

This also writes `build/wine-assembly.named.wasm`. The canonical tail-call and
compatibility artifacts remain byte-identical to builds without this option.
An ordinary build removes a stale named sibling, so retain an admitted named
module in the new run directory before another worker builds.

The named sibling carries complete unique function (name subsection 1) and
global (subsection 7) identities directly from the compiler's resolved maps.
These include imports and, when enabled by a compiler caller, runtime builtin
functions/globals. Anonymous declarations retain compiler-generated names.
Incomplete or ambiguous maps fail the opt-in compile. An empty index space
still has an explicit empty map. Local names are omitted.

Retain the exact source commit and binary diff, actual compiler-input hashes
(`build/watx-facts.json`), compiler/provenance hashes and the named module's
SHA-256. Names identify declarations; they do not prove source provenance or
admit gameplay. Use a fresh named baseline and same-layout named candidate for
[general code-only qualification](perf/crossbuild-qualification-20261202.md).
Never add names to an existing historical capsule or relabel its source.

## Include order

**`src/main.watx` is the build, and it is the only place the source order is written down.** To add or reorder a part, edit its `(include "NN-name.wat")` list — nothing else. `lib/wat-manifest.js` parses that list, and every Node consumer (including `WAT_FILES` re-exported from `lib/compile-wat.js`, which is now a getter, not an array) reads it from there; the browser's `lib/watx-launcher.js` fetches `main.watx` and parses it itself. There is no second list to mirror. The per-part table is [source-parts.md](source-parts.md).

An `(include ...)` naming a file that does not exist is a **hard compile error** from the include resolver. The reverse is the case a compiler cannot see — a `src/*.wat` that no `(include ...)` names is simply not part of the program, so it lands in `combined.wat` and is silently absent from the shipped wasm. That, plus filename (`LC_ALL=C`) order, is what `tools/check-wat-manifest.js` (run first in the build) still exists to catch.

## Dispatch macro

**Dispatch is a macro, and every handler ends in `(dispatch-next)`, never `(return_call $next)`.** `src/04-cache.wat` defines `(defmacro (dispatch-next) …)` holding the dispatch step, and `$next` is that macro under a name for the non-tail callers. Every expansion site (539 on 2026-12-02) gets its own copy, so each handler owns a `return_call_indirect` — +32 KB of wasm when measured, **−4.86% gameplay CPU** on StarCraft (null band 1.13%) and −4.37% on Heroes II (band 3.06%) on the quiet box; the branch-miss rate did not move, the win is the deleted call, frame setup and stack check per dispatch. A function that expands the macro must declare `(local $nx_fn i32) (local $nx_op i32)`; the compiler refuses an undeclared local, and `test/test-dispatch-macro.js` refuses a stray `(return_call $next)`. The macro body is several forms with no wrapper: the vendored compiler used to emit **nothing** for a multi-form macro expanded inside a function body (the module validated and ran zero ops), fixed and sealed 2026-09-19 with `test/watx-compiler-macro-body.test.js`, which *calls* such a module rather than only building it. To A/B against the old shape, make the macro body `(return_call $next)` and give `$next` the body back.

## Handler table

When adding new handler opcodes to `02-thread-table.wat`, increase `(table $handlers N funcref)` to match the total entry count (0-based index + 1). `tools/check-handler-count.js` fails the build when they disagree.

## Gates

The authoritative list is `tools/build-run-steps.js`; the gates run concurrently and report in this order: manifest ↔ glob equality, per-fragment paren balance, region declarations vs the globals the code reads, the raw-address-literal ratchet, JS region-map mirror freshness, no JS copy of an allocated base, no bare address in a JS-embedded WAT fragment, every shake mode still places, WAT↔JS shared-constant consistency, complete test-tier membership, `api_table.json` (id == index, append-only), generated dispatch table freshness, API hash table, ordinal data-string offsets, handler-table count, handler ESP cleanup, logical-`i32.and` operands, silent-success stubs, Worker import signatures, browser cache-version graph agreement, toy-VM browser-bundle reproducibility, generated stdcall epilogues, vendored-compiler provenance (SHA-256 + sealed CHANGELOG), nine struct-layout migration gates plus the `GdiObject` variant gate and the FROZEN layout-offset freeze, the CLAUDE.md size limit, the WATX compile, and compiled data-segment overlaps. Region overlap is the **compiler's** check over a map it allocates — see [memory-map.md](memory-map.md) — and the five region gates exist because a moved base is silent in JS.

**Build budget:** `tools/check-build-budget.js` holds node-process count, compiler peak RSS, `src/` bytes read and compile cost to `tools/build-budget.json`. Compile cost is **instructions retired** by the compile child (`compileInstructions`, x1.15 slack, ratchet down at -10%) when the baseline's count came from the same counter, platform and Node major: the `instr` step flag makes `tools/build-run-steps.js` wrap the one compile run in `/usr/bin/time -l` (darwin) or `perf stat -e instructions:u` (linux, when perf is installed and allowed) and cut the counter's output from the log. On the M1 the count repeats within ±0.5% at load 21-116 while calibration units read 276-370 for the same compile, so there the unit check only warns. Without a comparable count (no counter, `WINE_BUILD_INSTR=0`, another platform or Node major; GitHub's runner has no perf) the old compile-CPU calibration-unit check decides as before; a count is not divided by the calibration's, which swings ±9% itself. New checks are compiler lint rules or read compiler facts; no source text rewrite before compile; over budget = fix, don't raise.

**Compiler memory** (`compilerPeakRssMb`). The compile child's peak is the V8 heap the compiler commits (~120 MB at its peak since 2026-12-13), the TurboFan zones that optimize the compiler's own giant functions (~40 MB of malloc, transient), and ~110 MB of the node binary's resident file pages that no change here can move. Measure the JS part with `--trace-gc` (the parenthesized committed size; it does not depend on memory pressure the way maxRSS does) and phase-marked heap snapshots; `/usr/bin/time -l`'s *peak memory footprint* counts swapped pages, so it is the steadier darwin number on a loaded laptop. What has mattered so far, in order: a young generation left at V8's default maximum (fixed by `--max-semi-space-size=8`), whole-tree scans held across protection, string edits applied as one cons-slice per edit (`applyEdits` in `tools/protected-writer-entries.js`: ~2.7 GB of flattened copies and ~6 s CPU per build), substrings that pin their whole source file (a 13+ character `slice()` is a V8 *SlicedString*; `detachSlice` copies one that must outlive its file), references that outlive a phase (the unprotected closure, the first compile's result held by the loop's stack slot through the second compile, the streaming header forms through EMIT), and the facts object graph (held as JSON text until it is written). Before adding anything that lives across the two compiles, check it in a heap snapshot at `emit` of the *second* compile: that is where leftovers from the first one show up. The `src/` read count (x48) is the gates', not the compiler's: the compile step reads the tree once; the region and layout gates read it 2-6 times each (`srcBytes` per step in `build/build-steps.json`).

**Callback reviews.** When the callback ownership gate reports a changed producer, run `node tools/callback-review-anchor.js FILE:NAME` for the two hashes and add `tools/callback-ownership-reviews/YYYYMMDDTHHMMSSZ-what.json` (UTC; `reviewOrder` applies these after all older names, in time order).

## CI

`.github/workflows/ci.yml` runs on every push to `main` and every pull request: `npm ci`, `bash tools/build.sh` (every gate above), then the unit tier from `tools/test-tiers.js` in sixteen shards (three tests at a time each) through `node tools/run-core-tests.js`, and one aggregated summary. The runner counts PASS, SKIP, FAIL and KNOWN-FAIL separately and lists every non-pass with its reason in the job summary. `test/binaries/` is gitignored, so a test that needs a game exits 77 (`SKIP` line) or, if it reads a missing gitignored fixture and fails, is reported as SKIP with that path. `tools/ci-known-failures.json` lists tests already red on a clean `main` with the measured reason; a known failure that passes is flagged for removal, and `--aggregate=DIR --record-known-failures=tools/ci-known-failures.json` folds a downloaded run's failures in (a value starting `flaky` was seen both ways and is not flagged when it passes). CI also passes `--mem-guard=3000`: below 3 GB available the runner kills and FAILs the test holding the most memory, so one ballooning test cannot get the GitHub runner OOM-lost with its whole shard. The build budget's compile-CPU unit check is hard only on the platform the budget was recorded on (`recorded.platform`); elsewhere it warns, because calibration units cancel load but not CPU architecture. The instruction check (recorded on darwin-arm64) never applies on the linux runner. Reproduce locally with `node tools/run-core-tests.js --tier=unit` in a clean worktree.

A push to `main` that changes only docs runs one job instead: the build and the tests that read docs (`node tools/ci-scope.js --list`, about 100). `tools/ci-scope.js` decides by comparing the pushed tip with the previous one: Markdown outside `src`, `lib`, `test`, `tools`, `third_party` and `.github`, plus text and data files under `docs/`. Anything else, or a base it cannot fetch, runs in full. The test selection matches names in strings, so the nightly full run is what catches a docs dependency it misses.

The same workflow runs the **e2e** tier (eight shards) and the **smoke** tier (one job) on pushes to `main`, nightly (09:17 UTC) and on manual dispatch, but not on pull requests; an e2e shard takes about six minutes, since most e2e tests need a game and SKIP. Their known failures are listed separately in `tools/ci-known-failures-e2e.json` and the "e2e + smoke summary" job aggregates both tiers. A missing fixture read through the tracked `binaries -> test/binaries` symlink, or as the source of a `copyFile`, counts as a missing gitignored fixture too.

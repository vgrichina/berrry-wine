# Deus Ex demo: bounded wide CRT formatting, 2026-12-25

This implements `_vsnwprintf` for the Win98 guest API. It does not establish
Deus Ex startup, Training, input, audio, Quit or completion. The failed
`P1-deusex-maintained-picker-training-20261225` process remains permanently
closed; this task has not contacted its endpoints or launched another game.

Evidence is in `scratch/runs/P2-deusex-vsnwprintf-20261225/`. Read
`original-startup-failure.json` and `terminal-closure-audit.json` in the prior
run: the actual failure was an unimplemented `_vsnwprintf` during `render.dll`
initialization, followed by another trap during `d3ddrv.dll` rollback. Recorded
process absence and released leases do not make those normal whole joins;
Chrome's actual join receipt was missing.

## Actual caller and resolution

Read-only inspection of the retained console events and installed `core.dll`
ties the failure to its original VA `0x10123970`, runtime `0x10bed970` at the
recorded Core base `0x10bca000` (preferred image base `0x10100000`). The wrapper
unpacks its varargs, pushes four arguments, calls IAT `0x102ab508`, then removes
16 argument bytes itself. Parsing that IAT identifies `MSVCRT.dll!_vsnwprintf`.
The saved call has count `0x1000`, format pointer `0x10c71fa8`, and an explicit
vararg pointer. The format maps to original VA `0x101a7fa8` and is UTF-16
`Called %s before memory init`. The pointed-to runtime argument was not retained;
the test supplies its own string rather than inventing the missing argument.
The on-disk Core SHA-256 is
`2de35e0b4cf498e3587c76c0d0d332e5c29e1915986a79fa1521d8124a4c6167`.

The saved logs show MSVCRT could not be fetched and its imports fell back to
built-ins. `src/08b-dll-loader.wat` records named imports through
`$lookup_api_id`; the equivalent EXE path is in `src/08-pe-loader.wat`.
The missing table name produced the observed fail-fast dispatch. The fix appends
the name to `src/api_table.json`, regenerates both the hash and dispatch tables,
and supplies `$handle__vsnwprintf` in `src/09a6-handlers-crt.wat`. It does not
patch the game, change DLL loading, or touch host imports.

The decoded diagnostic is evidence of an allocator-initialization complaint,
not evidence that implementing formatting repairs every startup dependency.
A separately admitted fresh original must determine what happens next.

## Formatting contract and implementation

The legacy Microsoft contract uses wide-character counts, not bytes. A result
shorter than count gets a UTF-16 NUL and returns its character count; an exact
fit returns count without a NUL; longer output writes the bounded prefix and
returns -1. This differs from modern C99 `vsnprintf` required-length behavior.
See Microsoft's [legacy CRT reference](https://learn.microsoft.com/en-us/previous-versions/visualstudio/visual-studio-2013/1kt27hek%28v%3Dvs.120%29)
and [current legacy-function description](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/vsnprintf-vsnprintf-vsnprintf-l-vsnwprintf-vsnwprintf-l).
No Wine reference or Windows measurement was used. Modern invalid-parameter
handlers and NULL-buffer sizing extensions are not a Win98 reference: this
implementation returns -1 for NULL output/format or a wrapping guest range.
With a non-NULL buffer and count zero it writes nothing, returning zero for
empty output and -1 for nonempty output.

The formatter streams bounded guest UTF-16 stores. Strings and padding never
require a full-result allocation. Its fixed 2800-byte per-call numeric scratch
covers 64-bit integers and the complete finite binary64 decimal expansion;
requested precision beyond 1074 fractional places streams trailing zeroes.
It reuses the existing exact fixed-decimal conversion, including legacy
halfway rounding away from zero. There is no global formatting sink.

Implemented conversions are `d/i/u/o/x/X/p`, `s/S`, `c/C`, `%`, `n/hn`, and
fixed-point `f/lf`. Flags, numeric/star width and precision, negative star
width/precision, Win32 `h/l/w`, and `I64` integers consume the appropriate
32-bit x86 argument slots; promoted doubles and I64 integers consume two.
`s` is wide, `S` narrow, with `h/l/w` overriding source width. Narrow strings
use byte widening, matching the existing formatter's C-locale subset; locale
multibyte conversion is not qualified. Scientific/general `e/E/g/G` and other
unsupported conversions retain a fail-fast diagnostic rather than returning a
fabricated success. This is a real implementation of the discovered contract,
not a claim of exhaustive locale/printf conformance.

All input, vararg and output accesses use guest memory helpers, including odd
and page-crossing pointers. The handler pops only the return address. The
caller owns all four arguments and its vararg storage stays unchanged.

## Tests and publication

`test/test-vsnwprintf.js` is discovered in the normal unit tier. Its authored
PE imports both MSVCRT and CRTDLL names and executes actual x86 CALLs through
the resolved IATs, without test-only WAT exports or game fixtures. It covers
UTF-16/surrogates, embedded NUL characters, wide/narrow source overrides,
following arguments after stars/doubles/I64, 40 arguments, signed boundaries,
flags/precision/padding, `%n`, exact fit, truncation, zero count, NULL rejection,
range overflow, and canaries around odd/page-crossing output. Huge fields and
precision with tiny output bounds exercise streaming rather than an unbounded
temporary. The actual diagnostic format also runs with its discovered count
4096. Tests do not depend on retained run files.

The preexisting physical module failed that original-free test with the same
missing API. Its SHA-256 was not saved before rebuilding, so that RED log is
not attributed to an invented exact source/module identity. Early build logs
retain the new diagnostic's string-pool overflow and the ESP checker's
single-line cleanup requirement. Early test failures retain a fixture/heap
alias mistake and a real string-field truncation-prefix defect; both were
corrected. The initial manual wrapper mapping was 0x1000 too high and rejected
by its all-INT3 disassembly; the programmatic corrected mapping is retained.
The first published-source compatibility probe omitted the production dispatch
trampoline. Its successful API tests did not establish the shipped compatibility
configuration; that artifact/receipt were retained separately and the final
compatibility candidate uses the production trampoline overlay.

The final normal locked FULL passes. The formatting test passes 233 cases on
each shipped module, and the existing original-free CRT float test passes 63
cases on each. The physical FULL includes preserved foreign WIP and is not
automatically a published gameplay module. The same author's separate
in-memory Git-input compile and focused tests establish the published-source
candidate; the run records actual source/frontend reads, module hashes and
post-publication equality. No source-tree copy is retained. Recovery uses the
published commit, recorded binary diffs/new-file patches, and the retained
compiler script. See the run's final publication and compiler-equivalence
receipts for exact identities.

Remaining gameplay work requires ROOT's distinct fresh admission, current
published module authority, resources and finite deadlines. No Training,
onward action, audio, normal Quit/census/finish, performance or P1 credit is
claimed. No box was created: box ID/state/expiry/stop receipt are all null.

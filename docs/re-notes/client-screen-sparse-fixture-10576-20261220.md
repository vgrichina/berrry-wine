# Client/screen sparse fixture closure (10576, 2026-12-20)

Both unchanged entrypoints failed at WATX EMIT, before runtime:
`Unknown global '$miss_note_left' in $guest_page_translate`.
The recursive function extractor already included the real packed translator,
whose default-off miss observer now reads that global and writes
`$miss_lookup_pte`. The fixture omitted both production declarations.

The fixture now uses maintained `supply()` from
`test/helpers/wat-closure-fixture.js`. It supplies those exact mutable i32,
zero-initialized production declarations. All selected production function
bodies remain verbatim; no dummy observer or compiler relaxation was added.
The original 128-page shared memory, direct window, packed PTE table, caller
pages and every existing fixture address remain unchanged. The supply window
ends at that same memory ceiling and starts after the complete packed PTE table,
derived from the fixture's table base and entry count. There is no spare region
space there: a future region dependency fails closed instead of overlapping the
table or silently increasing memory. This fixture was not a one-page fixture.
No production address was copied or production/shared helper source edited.

Both entrypoints accept `--compat`. Setup controls independently omit the
production observer global, omit the real translator helper, and shrink the
memory to zero pages. Each rejects at its intended compiler global/function/
region boundary before the ordinary runtime assertions. Expected diagnostics
are followed by the real positive execution; they are not runtime PASS evidence.

Validation on Node 20.20.2:

- Both original entrypoints, both modes: 11,664 PASS, zero failures per run.
  The entire original runtime matrix and assertion block is byte-identical to
  HEAD: signed/nested origins, direct/packed contiguous/separated/reverse backing,
  every original split, large LONG values, round trips, register/ESP/BOOL checks
  and complete caller/backing/physical-neighbor canaries are preserved.
- Two independent RAM-only mutations, both modes: use the Y origin for the
  ClientToScreen X coordinate, or change its BOOL result to zero. Valid setup
  completes; the original POINT/canary assertions fail (5,184 checks), or the
  original BOOL assertions fail (1,944 checks), respectively.
- Fresh full current-source RAM compilation, both modes, with exact module bytes
  substituted at artifact reads and hash-checked. Actual main/run/suite promises
  were captured and awaited; guarded entrypoints were executed. No require-only
  invocation receives credit. All seven selected neighbors PASS:
  public Win16 POINT mapping (latest 47 mappings/62 calls), shared MapWindowPoints
  (four queries/45 calls, linear/shared POINT arrays and complete guards), actual
  callback invocation lifecycle (PE/NE/process/thread-slot retirement and reuse),
  client-screen foreign whole contract (840 cases/36,373 checks), MapWindowPoints
  foreign whole contract (1,332 cases/50,951 checks), GetClientRect invalid target
  (32 cases/102 calls), and Win16 GetClientRect (five original cases).
  Whole-contract neighbors ran with their existing `--whole` mode; their separate
  fault subprocess suites were not run.

Tiny module SHA-256, identical in both modes (this closure has no tail calls):
`d100d7e1c6ab1702bc0efa54e23d79886eee01789cf1f0ea5f16446fd76c750e`.
Full current-source normal module:
`70eb41f95caf4a0a339ac2f9f78d18bdce99f1667416cbd7611e6b3a356d645b`.
Full current-source compatibility module:
`388abe778c8b53d52aabdff98a5f4de8680e678f7d158b7bcdcc055ab92bf4f2`.
POINT10568-owned production input remained
`63397e05a4350ceb45e7da0f81941077f90751dd47f2a4fa783112c8933d0e7b`
before and after these runs. That source, new public test and note were read-only,
unadopted. This repair makes no production fix or old-canonical minimum-mapping
PASS claim. No new runtime gap was observed in the executed scopes.

Syntax, scoped whitespace, no-Python, scratch-dependency and actual unit-tier
discovery PASS (3,854 discovered tests). Initial guesses for two gate filenames
were ordinary missing-file errors; the maintained `tools/test-tiers.js --check`
was then used successfully. No automatic review rejection occurred.

Known below-floor restriction: no capacity poll, full build, publication, run
allocation, persistent modules/source copies or cleanup. All three owned files
remain uncommitted. Evidence is the actual session output plus the final verified
compressed exact own Git diff/new-note patch. Recover by applying those patches
at the recorded Git base; regenerate modules with `compileSrcWasm` against the
shared WIP source identified above, since HEAD alone excludes POINT10568 WIP.
No full foreign-WIP recovery claim is made. The conditional
`scratch/runs/client-screen-sparse-fixture-10576-20261220/result.json` is absent,
not fabricated. Telegram completion receipt is recorded on the append-only board.
No games, boxes, workers, Wine, media, Python, CPU changes or deployment.
Box id/state/expiry/stop receipt are null. Ownership is released and work stops.

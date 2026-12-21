# Callback fixture memory closure (10528, 2026-12-20)

Reproduced both unchanged tests on Node 20.20.2: WATX EMIT rejects the real
`INPUT_IDLE_STATE` declaration beyond the imported one-page memory, before
instantiation or callback assertions. This is a fixture placement failure.

The extracted ownership block really calls the process reset store through
`INPUT_IDLE_STATE`; deleting it would change production behavior. The maintained
`complete()` helper supplies its real four-byte, four-byte-aligned region and
global. Its default region packing targets a larger fixture. The token region
is 8,464 bytes, aligned to 16. Together these need 8,468 occupied bytes, which
fit in one WebAssembly page. No larger memory or unrelated closure is needed.

Both tests now pass `supplyOptions` to the existing closure helper: pack below
the one-page ceiling and above the fixture's token arena. The compiler's actual
region report contains exactly `CALLBACK_OWNERSHIP` (8,464 bytes) and
`INPUT_IDLE_STATE` (4 bytes), without overlap and within the page. No production
address is copied. The real unarmed `pending_gap` and `pending_gap_at` bodies
remain selected; `dao_fail` and `pending_failure` remain signature-correct traps
outside the fixture's claimed execution paths. Production is unchanged.

Each test accepts `--compat`. Default and compatibility runs execute all original
assertions, preserving all 14 token and 34 concurrency assertion-containing
lines verbatim. Setup controls independently reject an impossible helper packing
window, a zero-page memory at compiler region validation, and omission of the
real `pending_gap_at` helper at compiler function resolution. These expected
compiler diagnostics are distinct from the subsequent runtime PASS.

Runtime validation, both modes:

- Original token tests PASS: identities, nesting, mismatch rejection, sync hooks,
  thread/slot reuse, process generations, stale owners, capacity and exhaustion.
- Original concurrency test PASS: four OS workers, 2,035 unique roots/children,
  eight 63-depth waves, replacement/retirement and terminal contention. Both
  allocator mutations still fail identity/exhaustion assertions; all three
  preservation mutations fail their actual byte comparisons. The existing three
  alias false-accept demonstrations remain explicit. Every failed-control pool
  terminates its four workers within the existing deadline.
- Additional RAM-only token mutations (six runs) reuse the current identity,
  remove the expected-return check, or remove root-owner validation. Each fails
  the original identity or expected-runtime-exception assertion after valid setup.
- Full current-source callback-invocation-lifecycle, process-filter ownership,
  Win16 PROGMAN (all 13 original cases), Win32 PROGMAN instance/string/conversation/
  data ownership, and public NE MDI/DDE pump/connect/request/far callbacks PASS.

Neighbor execution compiled through maintained `compileSrcWasm` in RAM. Artifact
reads were substituted with those exact bytes; render-helper calls used compiled
current-source modules, appending their unchanged extra exports where needed.
Async entrypoint capture awaited the real original assertions. No module was
written to disk. Full-module hashes:

- Tail calls: `f6238726f3feb0cf06107147d6ea9cc37d65565a5ba53523bd2eabce8aca37cf`
- Compatibility: `2bd2c692cf8e8d2b5f91ba47431a4c251ddd3a0b3113193eb1c7cd0c4c954265`

No new runtime gap observed in these scopes; no broader callback or nonlocal-jump
support claim. Production source, peer WIP and ownership were not adopted.
Syntax, scoped whitespace, no-Python, scratch-dependency and test-tier checks
PASS (3,845 discovered tests). Existing unit discovery is retained.

Known below-floor restriction: no capacity poll, full build, publication, run
allocation, persistent module/source copies or cleanup. All three owned files
remain uncommitted. Evidence is the session's actual command outputs and final
compressed exact own diff/new-note patch, rather than a fabricated run result.
`scratch/runs/callback-fixture-memory-closure-10528-20261220/result.json` is not
created. No workers, boxes, games, Wine, media or deployment; box id/state/expiry/
stop receipt are null. Ownership is released on the append-only board.

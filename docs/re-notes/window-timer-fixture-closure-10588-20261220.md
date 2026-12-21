# Window timer fixture closure repair, 10588 (2026-12-20)

Guest emulator API correctness only. Owned changes are the lifetime `.cjs`,
retirement `.js`, and this note; production and every other worker's files
remain unadopted. Base Git commit: `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.

Both unchanged entrypoints reproduced nine pre-runtime EMIT failures:
`menu_remove_item: expected 1 args, got 4`. The wrapper stopped before reading
its runtime module. Actual `win16_destroy_finish` in `09e-win16-api.wat` calls
`menu_remove_item(hmenu, item, flags, destroy)` and drops its i32 result. The
current `09c5-menu.wat` helper has exactly those four i32 parameters and result.
The extracted fixture guessed one parameter and no result for dependencies
missing from its handwritten signature tables. This was fixture contract
drift, not evidence of a production timer bug.

The fixture now uses existing `closure`/`complete`/`form` helpers: production
menu, MDI state/active queries and state-pointer bodies; production declarations;
exact production signatures for an explicit list of the existing host/GDI/ABI
seams; and exact-signature traps for uncovered dependencies. One index caveat
is handled locally: its earlier export reference for `ctrl_get_ex_style` looks
like a zero-argument declaration, so the balanced extractor reads the actual
controls function header. No shared fixture framework or production was edited.
The original one-page memory and all arena addresses/limits are unchanged.
The no-control-state class seam has direct positive class-33/state and negative
class-32/unknown-window proofs through the real MDI query.

Three setup controls deliberately fail at EMIT: the original one-argument menu
contract, missing menu body, and missing production `tick_count` declaration.
Both actual CJS CLI modes pass all nine original cases. Original case assertions
were compared against Git with only fixture-option forwarding normalized;
the original guest generator and complete whole-module runtime assertion block
are byte-identical. Both normal and compat wrapper `main` promises were actually
awaited, with exactly one hash-verified virtual-file read of fresh current-source
RAM bytes per final run. CLI normal also ran directly. No require-only result
is counted. The wrapper now supports `--compat` and exports its awaited main.

Final unchanged-source module SHA-256 values:

- normal: `cc9916c46a20abe6425979267d21bd7737491fb548f9f1687cc4c11443b04a5b`
- compat: `ab81abacaa01b456a79676bf2ebd26f9717347bb5c7cec0ac3b77dcc4a0a82bd`

Latest board was read before each final mode; the completed DELTA10580 source
was included. Read-only `09e` SHA before/after each run:
`aa6f19e9deb7e24e397a504af558545f2d5497f3f983eeb3b80ab3cbbcf9931c`.
INFLATE10592 had ownership but had not changed that input during these checks.
No peer new test/note was edited.

All ten original whole-module checks pass in both modes: direct/native/public
retirement, unrelated/thread timers, generation reuse, both host-reentry paths,
retained posted messages/retrieved callback, and both real modal guest lifetimes.
Both modes also pass actual awaited, hash-verified module reads for modal timer
routing, modal destroy notifications, and callback PE/NE/process/thread-slot
retirement/reuse. The normal modal routing run also executes its 110-case CJS
companion; the second run reuses that cached companion and claims only its
actual whole-module checks. Both deferred-position neighbors were separately
compiled from current source with their original extra exports, awaited, and
passed real far/nested/busy Win16 commits and Win32 atomic HDWP lifecycle.

RAM-only semantic controls in both modes first compile all nine fixtures
successfully, then remove HWND timer retirement or callback storage. The former
fails five original runtime cases and the latter eight; neither gets setup
failure credit. No runtime gap was observed and no production change is claimed.
Syntax, scoped whitespace, no-Python, scratch-dependency, test-tier validation
and actual unit discovery of the existing `.js` wrapper pass.

Known below-floor restriction: no capacity poll, run-directory/result allocation,
full build, persistent module, cleanup, commit, pull or push. Full build and
publication remain UNRUN; all three changes are WIP in the shared tree.
The conditional `scratch/runs/window-timer-fixture-closure-10588-20261220/result.json`
was not created. Tool/session output retains runtime evidence and the compact
own-path Git/new-note patch recovery payload. No game, Wine, Python, worker,
box, deployment, endpoint or watcher was created. Box ID/state/expiry/stop receipt:
null. All owned subprocesses exit and locks release before final ownership release.

# Dungeon Keeper portal opening qualification blocker, 2026-12-06

No original game runtime was launched. The harmless fixture failed its exact
key-state query at batch10 before any key or mouse transport. Portal identity,
access and tutorial advancement remain unproved; S3212 is unchanged.

Evidence: `scratch/runs/dungeon-keeper-claimed-corridor-portal-opening-20261206T041839/`.
This is compatibility testing of original game rendering/input inside the
Windows98 WebAssembly emulator. No maintained emulator code changed.

## Executed qualification and bounded failure

One300second admission queue acquired slots1,2 at04:21:48.403Z, about127seconds
after launch. The outer holder retained both slots for the sequence; actual
fixture PASS was required before any original launch. The fixture installed
stdin readiness before the first request. The separate55second reply timer
remained unchanged. There was no replacement, retry or second runtime.

The fixture retired10 advances in two five-step commands. Cursor, claim and
map queries executed and returned. The fourth exact query,
`[37,38,39].map(k=>({key:k,held:!!renderer._asyncKeys[k]}))`, failed because
`renderer._asyncKeys` was undefined. Syntax and mock-binding checks had passed
because the mock supplied `_asyncKeys:{}`; those checks did not establish the
real initial renderer binding. Production input code lazily initializes this
map (`lib/renderer-input.js`, `test/run.js`), so this is a qualification-query
defect, not evidence of broken guest keyboard handling.

The journal contains14 requests,13 successful replies and the final failed
query. The controller labelled completion UNKNOWN and stopped the owned scope.
No further endpoint contact occurred. Its SIGTERM intent at04:21:50.468Z
matches subsequent supervisor cleanup timing; no external-sender claim is made.
Native exit0/bothEOF followed cleanup, not ordinary Quit. Balanced input,
read-only action:snapshot, save DONE and ordinary Quit were never reached.
Fixture proof was absent and the awaited sequence gate rejected original launch.

## Identity and qualification limits

Absolute Node24.18.1 SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd were checked by task scripts and runtime entry. The native
supervisor child used the absolute Node executable but lacked its own SHA/zstd
preloader: the every-child requirement was therefore not fully satisfied.
No retry was attempted to correct either qualification gap.

Before transport,240 source pins covered runtime/input/MIDI, watx-facts,
build-compile-wat and all seven build files;170 input pins and153 compiler
inputs passed. All135 actual fixture source loads matched the pins; no final
source/input drift was found. Module SHA is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Git plus relevant binary diff and owned/untracked file patches provide recovery;
no source-tree snapshot, module copy or media copy was created.

## Unchanged continuation and cleanup

`resume-args.json` is byte-for-byte the predecessor's checkpoint recipe,
including max4000. Retained normal S3212 SHA is
`6a24a381ce241da07079df4ca9df4e68007e48c46cc58e2abf6c39f074a8d5b4`.
Offline decoding confirms23 chunks,512MiB,3×4411 saved globals and19 parts.
This task did not execute strict original restoration. Saved-state inspection
still finds claimed50..62,60, Earth63,60 and the unproved type14/owner5 region
66..68,59..61. No fresh original map/cursor/terrain observation was made.

All eight owned launcher/controller/runtime/watcher PIDs are absent and both
slots were released. Runtime disk minimum was2262224896bytes, above1.5GB.
No workers, WARP, boxes, guest writes, full dumps or deployment were used.
Box ID/state/expiry/stop receipt are null. Focused offline failure/closure/
recovery checks passed; fixture qualification and gameplay did not pass.
A full build is inapplicable to this standalone documentation change.
The note is committed and immediately published; result.json is written last.

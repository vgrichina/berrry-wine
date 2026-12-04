# Save-slot enumeration review — 2026-12-04

No concrete save-listing defect demonstrated. This was Windows emulator
compatibility engineering for original games to discover saves; no production
or maintained test changes were needed.

Inspected coverage (read, **not rerun**):

- `test/test-vfs.js:569–709`: `*.*`, suffix filters, dot directories including
  an empty directory's final `..` and exhaustion, roots, case, missing relative
  and absolute directories, and no basename fallback.
- `test/test-vfs-findfirst-literals.js:34–85`: literal punctuation, `?`/`*`,
  extensionless names, paths and dot records; its enumerator closes each search.
- `test/test-vfs-lazy-entry.js:96–115,151–162`: retained mixed case and size,
  zero provider reads during enumeration, single-entry exhaustion. The literal
  tests also use loaders that throw if enumeration reads file bytes.
- `test/test-filesystem-output-boundaries.js:20–42`: actual A/W host imports,
  320/592-byte result structures, literal name/size/attribute checks, every
  sparse-page split, guards and write notifications. Most complete-buffer
  expectations use an aligned result from the same implementation; this is
  boundary coverage, not an independent Windows layout oracle.
- `test/test-file-api-codepage.js:90–116`: literal OEM/ANSI filename bytes.
  `test/test-find-first-last-error.js:40–49` checks A/W missing-path error 2;
  `test/test-find-next-last-error.js:35–48` checks A/W error 18 using a stubbed
  host result, not a real enumeration lifecycle. These tests execute WAT and
  were deliberately not run in this task.

Production inspection: `lib/filesystem.js:1562–1650` keeps a separate results
array and cursor per search handle; `:2393–2422` fills A/W structures and
`:3364–3392` routes real host imports to that VFS. Actual guest handlers are
`src/09a0-handlers-base.wat:3765,3793` (first A/close),
`src/09a0b-handlers-base-late.wat:45` (next A),
`src/09a-handlers4-late.wat:327` (first W), and
`src/09a7d-handlers-shell-file.wat:28` (next W). The stale “STUB” comments on
some handlers do not describe their implemented host calls. First translates
the input pointer, passes the output guest pointer and A/W flag; next passes
the handle/output/flag; close passes the handle.

**Tested:** one run-local Node control, `control.cjs`, calls the actual
`createFilesystemImports` and `VirtualFS`, with a plain ArrayBuffer and no
WASM module. It opens simultaneous `*.sav` (A) and `*.dat` (W) searches.
Literal expected observations are `slot1.sav`, `profile1.dat`, `slot2.sav`,
`profile2.dat`. A reaches exhaustion and closes before W advances to its last
entry; W then reaches exhaustion twice. Both closes succeed and no search
handles remain. Lazy loaders throw on any content read. **PASS**; this checks
fixture isolation and final-entry delivery, not Windows ground truth.

**UNKNOWN:** executed guest handler behavior, real Windows reference results,
game save menus, concurrent directory mutation semantics and invalid-handle
error fidelity. No claim is made about those. No Wine reference, WASM boot,
emulator, browser, game, disassembly, downloads, benchmark or Boat box was used.

Evidence: `scratch/runs/20261204-save-slot-enumeration-review/`, containing
the single control and output, source identities, relevant foreign WIP diff,
owned note patch, publication receipt and final `result.json`. Git plus the
recorded diff recovers inspected tracked source. The repository-wide evidence
checker reported pre-existing foreign-record errors; its log is retained.
No box was created: box ID/state/expiry/stop receipt are all null.

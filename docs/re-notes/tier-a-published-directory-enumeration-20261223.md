# Published runtime directory enumeration, 2026-12-23

Named Tier A consumers: Little Fighter 2, Cave Story and Captain Claw.
Evidence: `scratch/runs/P2-tier-a-source-enumeration-20261223/`.

`perf-earned-snapshot.cjs` walks `lib/` and `tools/wasm-replay/` using
`readdirSync({withFileTypes:true})`. The pinned reader previously intercepted
only `src/` and locked pngjs enumeration. Consequently an authored untracked
file or directory entered those runtime walks from the checkout, despite
explicit unpublished reads correctly failing. The small isolated Git fixture
reproduced that discrepancy without reading or adopting the foreign helper
that originally exposed it.

The scoped reader now enumerates its source directories from the exact
configured Git base, retaining tree metadata only. It preserves allowed
runtime/compiler/helper scopes and explicit extra paths, returns actual
Dirents with published file/directory/symlink types, and supports nested walks,
recursive enumeration and encoded names. Explicit symlink traversal uses the
published target within the allowed scope, with a finite ELOOP bound. Missing
directories and attempts to enumerate published files fail with ENOENT/ENOTDIR. The existing
`test/binaries/` exception and locked pngjs artifact authority remain in place.

Directory membership is deliberately independent of the supplied read-entry
inventory. A published dependency absent from that inventory is still listed
and its explicit read fails closed; it cannot disappear silently from a
manifest. Enumeration adds no read authority, changes no source identity,
and does not accept working-tree bytes or unpublished imports.

The discovered unit test `test/test-h3-published-directory-enumeration.js`
uses an authored temporary Git repository, not a clone. It exercises the real
`runtimeFiles()` / `runtimeManifest()` functions without loading replay or
guest state. It proves manifest invariance under added untracked files,
published bytes despite checkout edits/deletion/type changes, an older pinned
base despite newer HEAD, nested Dirents and symlinks, buffer names, incomplete
read inventory refusal, and compiler/helper/extra-path scope restrictions.

Validation: new enumeration test and existing h3 scoped-source,
locked-dependency and owned-registry tests pass on Node 24.18.1. The ordinary
locked build passes, without a preload or gate bypass. Final validation and
publication receipts are recorded in the run result.
Build admission follows the current Cave3730780 whole-scope release at
02:06:15 UTC and Claw3730851 release at 02:08:20 UTC (Claw's fresh admission
was refused before any runtime started).

No game run, performance measurement, replay qualification, guest-state
change, held-file edit, deployment or remote box is part of this task.

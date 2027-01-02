# P1 Heroes III: cancellation-marker inventory — 30 December 2026

A fresh inventory-source adapter includes the exact regular file `evidence/cancel` in the original-phase inventory. The [closed attempt's collector](heroes3-current-regression-ready-20261229.md) rejected that extensionless marker before collection. No old source or failed scope was changed.

The maintained collector already walks only generated evidence and top-level join metadata. Its original-phase walk excludes the staged Node carrier and prior source-alias trees. Their separate source-pin and phase-retention requirements still apply; this patch does not add a root-wide walk or claim complete runtime custody by itself.

The base `custody-v2.cjs` has SHA-256 `f27fe071483f52f0b438eacec8e6a0a3adb1b477d1dfb3f1f83634ac557f8f73`. The fresh adapter is `scratch/runs/P1-heroes3-cancel-inventory-fix-20261230/derive-inventory.cjs`. It verifies that base hash and changes exactly two anchors inside the inventory factory. For `phase === 'original'` only, the generated program adds:

```js
// After the existing symbolic-link rejection:
if (q === 'evidence/cancel') a(s.isFile());

// Add this exact path to the existing accepted-file predicate:
q === 'evidence/cancel'
```

The factory emits neither insertion for fixture mode. Existing `file()`, chunking, inventory validation, transport and authority code remain unchanged. The retained limits are 8 MiB per file, 128 MiB total and 2,000 files; arbitrary unknown extensions remain errors. No missing cancellation file is fabricated.

Ten focused checks pass using actual generated programs and authored local filesystem fixtures: unchanged normal inventory; byte-exact fixture program; old rejection/new byte-and-SHA inventory entry; empty marker; unknown/nested/wrong-case names; fixture-mode refusal; symbolic-link refusal; FIFO refusal; oversized-marker refusal; and exclusion of Node/source-alias trees. The carrier fixture is explicitly a tiny stand-in, not qualification of an actual Node binary. `proof.json` and `local-validation.json` contain source hashes and results.

This completes local source preparation only. The inherited CLI was never invoked; no key, API, browser, game, box or prior endpoint was used. A future caller must derive fresh scope identities and preserve its qualified RAW-response wrapper, prior phase references and physical release checks. Full original gameplay and retirement validation remain open; SimCity and Cave retain earlier runtime turns.

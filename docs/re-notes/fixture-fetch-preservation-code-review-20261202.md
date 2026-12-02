# Fixture fetch preservation and readiness review — 2026-12-02

Three concrete readiness defects reproduced; no silent overwrite or loss of
prior installed payload was demonstrated. This is Windows 98 emulator fixture
recovery compatibility work for T-12552c6e, supporting nonpublic Tier A/B game
restoration after data loss. No implementation or maintained test was changed.

Evidence: `scratch/runs/20261202-fixture-fetch-preservation-code-review/`.
`synthetic-output.json` records four checks with zero transport calls.
`reproduce.cjs` uses authored text and JSON entirely beneath that run's
`fixtures/`; apparent registered `test/binaries/...` paths are relative to
those synthetic roots, never the checkout's actual media directory.

## 1. Required native DLLs disappear from generic completeness (P1)

Location: `tools/fetch-fixture.js:403–404`, resulting in the early
`local-complete` return at line 435. The required list includes the executable
and `app.files`, but never `app.dlls`. The special Claw/Heroes III/Diablo II
planners explicitly handle DLLs; they do not repair other registrations.

Minimal reproducer: use the actual `APPS.simcity_2001_vb` registration with
`inputs.root` set to a new synthetic directory. Write one nonempty text file
at its executable's relative destination, and leave its declared
`installed/MSVBVM60.DLL` absent. Call `fetchFixture` with a transport that
throws if called. Observed: `status: local-complete`, `local.complete: true`,
`local.missing: []`, zero transport calls. The executable's inode, size,
mtime and SHA-256 remain unchanged. See case `missing-declared-dll`.

The actual registration names this DLL at `lib/apps.js:5301` independently
of its empty `files` array. The CLI treats a missing declared DLL as a setup
failure at `test/run.js:7113–7119`; it cannot launch the restored fixture.
Consequence: a laptop sync that has delivered the executable but not the
native runtime is falsely reported complete, suppressing the missing path
needed for recovery. This also applies to other generic DLL-bearing apps.

Actionable correction: include declared DLL destinations in generic local
closure checks, preserving their current required meaning. The maintained
generic complete-local test (`test/test-fetch-fixture.cjs:607–611`) contains
no DLL, and its special-game DLL tests do not cover this path.

## 2. Registered manifest integrity is ignored (P1)

Location: `tools/fetch-fixture.js:411–415`, with completeness published at
lines 427 and 435. The planner checks only schema and listed file presence;
it never reads `app.localManifestIntegrity`, its pinned inventory, the
expected companion mappings or the required identities.

Minimal reproducer: author a two-file inventory (one executable and one
required companion), pin that inventory's real SHA-256 in a synthetic
registration's `localManifestIntegrity`, write its matching executable, and
write `{ "schemaVersion": 1, "files": [] }` as its local manifest. Leave the
required companion absent. Observed planner result: `local-complete`,
`local.complete: true`, no missing files. The maintained
`validateLocalManifestSync` rejects the same inputs with
`local media integrity: exact companion mappings required`.
See case `partial-guarded-manifest`; hashes are real synthetic-text hashes,
with no digest mocking or archive involved.

This is an existing registration contract, not a proposed new acceptance
gate: Airstrike, Penguin Command and Tux Racer opt into it in
`lib/apps.js:6037`, `6054` and `6073`. Both hosts enforce it before launch
(`test/run.js:1424–1431`, `lib/browser-shell.js:3444–3454`);
`lib/app-files.js:273` requires the exact companion count, and lines
301–308 verify inventory and payload identities.

Consequence: an early or incomplete laptop manifest can make a fixture
appear restored even while the ordinary host deterministically refuses
its required companion closure. Same-size identity failures under this
registered policy also escape the fetch planner. Actionable correction:
honor the existing opt-in integrity policy during local assessment.
The maintained fetch tests check malformed/unsafe manifest paths and
special-game pins, but contain no `localManifestIntegrity` case.

## 3. Optional codec absence becomes a recovery failure (P2)

Location: `tools/fetch-fixture.js:404` and `419`. Every `files` row is added
to the required list, and the missing-file filter ignores `optional`.
The same applies to optional rows read from a local manifest at line 415.

Minimal reproducer: register a nonempty executable plus
`{ url: 'installed/movie-codec.dll', optional: true }`, write only the
executable, and call `fetchFixture` with the throwing transport.
Observed: `local.complete: false`, the optional codec appears in
`local.missing`, and the synthetic registration without a candidate returns
`missing-provenance`. See case `optional-absent`.

Real examples are `civ2_win16` at `lib/apps.js:5239` and `civ2_mge` at
line 5465. Their optional Indeo codecs allow videos; the registry explicitly
says the MGE game runs without its codec. The CLI allows absent optional
rows at `test/run.js:6644–6648`. Consequence: an otherwise restored playable
game is falsely incomplete, potentially directing unnecessary acquisition
or manual recovery. Exact outer status depends on its candidate mapping;
the false `local.missing` entry does not.

Actionable correction: preserve the registered required/optional distinction
when assessing absence. The maintained generic local-complete and partial
sync cases have no optional row, so they miss this discrepancy.

## Preservation, publication and bounded limitations

- The authored existing-partial-sync control returns `local-partial-sync`,
  reports the absent manifest and retains the marker's inode, size, mtime
  and SHA-256. Transport calls remain zero. This confirms the direct
  existing-directory safeguard for the checked case.
- Static inspection of acquisition/publication (`tools/fetch-fixture.js:559–607`)
  found planning before transport, a second plan under the lock, package
  size/hash checks before extraction, a private stage, a post-acquisition
  destination check, no-replace destination mkdir and exclusive hard links.
  Manifest publication is last. Finally removes only the owned stage and
  lock. A failure during publication may retain an incomplete destination;
  the next plan preserves it rather than merging or redownloading. Stale
  lock handling is explicitly manual. No process interruption, archive
  expansion or publication race was executed in this task, so this is not
  proof of all concurrent-sync behavior.
- Generic `verification: presence-and-recorded-sizes-only` is an explicit
  limitation: it is not publisher authentication. For an app with no trusted
  closure policy, an empty schema-valid manifest cannot establish a full
  original installation. Finding 2 is narrower: ignoring an already
  registered integrity policy creates an observable host/planner mismatch.
- SHA-1-only original package evidence is labelled separately from computed
  SHA-256 receipts; Claw, LF2, Heroes III and Diablo II keep package and
  installed identities separate. Unsupported installer extraction and
  incomplete installed pinsets are documented limitations, not new bugs.
- Direct readiness integration was read at `ops/readers.js:483–484`,
  `539`, `615` and `ops/release-readiness.js:59–81`. It does not consume
  `fetchFixture` results. It explicitly reports executable presence and
  historical acquisition, with full closure left for review. No dashboard
  regression or full-game readiness claim follows from the three findings.
  Its tests distinguish prior acquisition from unknown/never-acquired and
  keep restored routes separate from gameplay qualification.

The maintained test source was reviewed, not executed: it reads production
metadata via `loadInputs`, starts HTTP servers and expands synthetic ZIPs,
which exceed this task's synthetic-only/no-network/no-expansion scope.
Only the run-local reproducer was executed, successfully. No build was
needed for this documentation-only change. No real media, download,
installer, service message, emulator, browser, replay, timing run, worker
or box was used. Box ID/state/expiry/create/delete/stop receipt are all null.

## Source identity and recovery

At inspection, Git HEAD was
`399e0e6150d6c8f30c0686fae463340929df80ba` on `main`. Relevant existing
shared changes are retained in `relevant-source.patch`; no source tree or
media snapshot was made. `source-hashes.json` pins the inspected tool,
maintained tests, registry, direct host/status integration and workflow docs.

| Inspected file | SHA-256 |
| --- | --- |
| `tools/fetch-fixture.js` | `62f4a4d9d7612148815fbf90200f574ad3a8504bb38f6e0db5c1888b662b3d71` |
| `test/test-fetch-fixture.cjs` | `c294602fe3e41a69011caa530e74337a3a93e041ba95b9f46c1948670fed0e76` |

Retained synthetic fixtures and the reproducer reconstruct the checked
states without original game files. For a fresh rerun, execute
`node scratch/runs/20261202-fixture-fetch-preservation-code-review/reproduce.cjs`;
it creates fresh uniquely named fixture roots inside its own run directory.
Evidence stays below 20 MB, and observed free disk stayed above 6 GB.
`result.json` is sealed after publication and all other evidence writes.

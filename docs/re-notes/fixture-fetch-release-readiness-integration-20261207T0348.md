# Fixture recovery in the release consumer, 2026-12-07

Task T-12552c6e; evidence:
`scratch/runs/fixture-fetch-release-readiness-integration-20261207T0348/`.
Windows 98 emulator compatibility infrastructure only. No original execution,
emulator, download, installer, capture, profile, benchmark or Boat box ran.
CPU and FPS are null. LF20320 producer sources were never edited.

`ops/server.js` now applies `ops/fixture-readiness.cjs` to the actual dashboard
state after the existing performance overlay. It consumes the maintained
`tools/fetch-fixture.js` planner, without adding fetch or extraction recipes.
Both the release entries and candidate detail receive the same decision.
The older uncommitted changes in readers/release-readiness remain foreign WIP;
this integration also works with entries lacking those changes' fixture field.

The consumer distinguishes dated prior acquisition, explicitly never acquired,
unknown acquisition, missing after loss, partial/invalid local files, present
but unverified payloads, and complete matching installed pinsets. A dated
catalog observation of a registered executable establishes partial acquisition,
not complete payload provenance. A source page or package hash alone establishes
neither acquisition nor installed identity. Maintained manual planners can
supply their separately recorded original acquisition history.

Recovery routes carry exact quoted commands using the running Node executable,
original package records with absent SHA-256 left null, missing destinations,
and existing manual recovery steps. Automatic fetch is offered only for the
planner's absent supported ZIP status. Partial sync receives a read-only plan;
the consumer never writes game files. Unregistered candidates expose their
existing manifest manual instructions without inventing a registered route.

Only complete installed pinsets can retain an otherwise ready release decision.
Package-only verification and presence cannot do so. Missing recovery installers
do not invalidate separately verified installed files. Genuine task, runtime and
review blockers survive; verified production membership remains separate.
Polling checks recovery/otherwise-ready entries; it exposes unchecked states
explicitly rather than hashing the entire installed corpus every five seconds.
The explicit task demonstration used `inspectAll` for all 40 Tier A/B routes.

## Current read-only result and recovery

`tierab-current.json` records 40 registered routes and the additional unregistered
Civilization III candidate: two verified installed pinsets (Claw and Diablo II),
37 present but unverified routes, Unreal Special Edition missing after loss,
and Civilization III with unknown acquisition in the structured catalog.
There are no release promotions or new runtime findings. The demonstration
deliberately supplies no recovered historical run assertions.

For Unreal, inspect the maintained plan without contacting its previously failed
source endpoint:

```sh
'/home/user/.nvm/versions/node/v24.18.1/bin/node' tools/fetch-fixture.js 'unreal_special_demo' --plan
```

The five registered EXE/DLL seeds and browser inventory are absent. Recover the
unchanged complete prepared `installed/` tree and `.wine-assembly-browser.json`
under `test/binaries/candidates/unreal-special-edition/` from retained originals.
The original 7z has a recorded SHA-1, no recorded SHA-256 and no supported direct
ZIP recipe. No automatic Unreal recovery command is claimed. Preserve the prior
120-second acquisition failure; this task did not repeat that endpoint request.

Civilization III has no registered app and `packages: []`. The consumer now shows
its existing manual record, including the original installer destination and
recorded size/hashes. Its original-package observation does not verify installed
mapping, dependency closure or trial activation. A retained original installer
and a separately scoped preparation task remain necessary; no URL is invented.

## Validation and source recovery

34 consumer/release-model checks pass, including temporary authored trees with
real planner reads, real size/SHA-256 verification, same-size corruption,
malformed manifests, partial sync preservation, registry cache refresh and the
actual server serialization pipeline. All 93 existing fetch-fixture checks pass.
The locked full build passes with absolute Node 24.18.1 on PATH.

The broader ops suite has one pre-existing failure: its untouched category
census has 145 entries while the untouched candidate manifest has 151. The
other 33 ops tests pass. The original failure log is retained, and those
unrelated files remain unchanged.

Git archives the four owned source/note files. `owned.patch`, the parent/commit
receipt and `relevant-foreign.patch` retain the exact tested source delta without
source-tree snapshots or media copies. Reproduce the current read-only inventory
with the retained task-local `demonstrate.cjs`. No game/performance acceptance is
claimed. Next concrete recovery work is retained-tree Unreal sync and separate
Civilization III registration/preparation, preserving closed/rejected scopes.

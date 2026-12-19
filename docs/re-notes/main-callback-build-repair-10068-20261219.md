# Main callback review ordering repair, 2026-12-19

Run: `scratch/runs/main-callback-build-repair-10068-20261219/`.
This is Windows 98 emulator host implementation and lifecycle validation.

The ordinary full build stopped before compilation in `chainReviews`: the
released, untracked 7492 review (`~f.json`) and the published Moto8352 review
(`~q.json`) both anchored host hash `af906580`. They represented independent
changes, rather than a sequential review of the same producer.

Moto8352 explicitly set aside the inherited birth/join delta, built and
published its transport change in `f93e20535`, then restored the delta exactly.
The board records this at December 18 19:27:29 and 19:43:21. Its published host
hash is `c5cecc8e`; the restored shared host is `0bdde7fc`. Applying all eleven
current inherited hunks to that commit's parent reproduces the original
7492 reviewed hash `5676c490` exactly. `review-order-proof.json` records full
hashes and individual hunk identities; `host-inherited.patch` retains the delta.

The released review is relocated to a dated filename after the published
transport review, preserving every original lifetime assertion and documenting
the verified composition. The published Moto review and census implementation
are unchanged. General invocation ownership remains pending; nonlocal APIs
remain disabled. This is a review of the actual composition, not a hash-only
approval of unknown edits.

The adopted host delta caches one startup before reentrant observers, tracks
physical Worker birth/error/exit separately from awaited join, rejects changed
Memory/Module/Worker bindings before command admission, and retains retiring
owners in observation inventory until their CPU and render owners retire.
The weak-keyed identity map is derived state, regenerated on physical birth;
its snapshot classification changes only that key. No native callback scanner,
async-module authority, DFOLD feature or game/performance qualification is
adopted. The inherited constructor test is adopted with additional reentrant
observation and broker-retirement/late-ready cases.

The focused census mutation suite also exposed three stale literal targets:
the spawn signature gained `creationFlags`, ShowWindow now uses the live-window
lookup, and launch exit notification moved into `notifyLaunchExit`. The targets
now match their actual producer; each negative mutation and exact rejection
assertion remains. No census validator or producer-shape rule changes.

Historical ownership and holds were checked before the review was moved.
7492 released the host/test/review/classification; 7516 inherited them unchanged.
Spel7684's recorded rejection covers two historical temporary-file cleanup
paths, which remain untouched. Moto8552 formatting/stack and Rainbow held
actions are untouched. No held action was retried.

Validation and publication receipts are in the run's final `result.json`.
The supported `WINE_SKIP_COMBINED_WAT=1` option suppresses only readable text;
the ordinary locked build runs every gate against current shared source.
Foreign FH3 and WinTrek WIP remain separate from this commit.
The first build after ordering repair exposed FH3's duplicate redirect body;
its owner replaced it with the existing helper and refroze the source. The
following ordinary locked build passes all gates. Focused Worker/local callback
tests cover frame ownership, stale wait epochs, retired or replaced registered
threads, lost acknowledgements, loader yields, cancellation and real Win16 FAR,
dialog, nested and native delivery. Twelve physical birth/join cases and the
existing bootstrap, fanout, force-retirement and late-slice suites pass.

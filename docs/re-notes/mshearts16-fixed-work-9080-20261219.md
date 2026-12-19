# Offline Hearts fixed work 9080 — 2026-12-19

Task `explicitT-797f7d86`; evidence is in
`scratch/runs/mshearts16-fixed-work-9080-20261219/` and the new artifacts in
`scratch/perf-suite/mshearts16-fixed-work-9080/`.

This is Windows 98 emulator guest compatibility, input and rendering work.
Only ordinary visible UI and maintained public control/snapshot/replay APIs
were used. There was no guest disassembly, targeted memory/card/deck inspection,
patching, Wine reference, media acquisition, network setup or settings change.

## Source and media

Strict pull preceded work on main. Runtime source is exact Git commit
`260a1f59371c07c3d498d089b2a4d3cd07bf0fa5`, served through the retained
`source-view.cjs`; its owned-overlay set is empty. Foreign physical WIP and
untracked callback reviews are excluded. The Node 24.18.1 full build ran under
`/tmp/wine-build.lock`; module, compiler facts and region map were retained
under that same lock. `module.json`, `provenance.json` and source-view validation
record their identities. The module has 163 compiler inputs. The terminated
capture process did not emit its exit-time source-read ledger; the retained
loader/configuration and actual recorded snapshot twin identify that partial
attempt, rather than a claimed completed capture-source audit.

The original supplied files remain in place:

| File | Bytes | SHA-256 |
|---|---:|---|
| `MSHEARTS.EXE` | 122240 | `f7ccfa89b76b29ea74f9b7f58693e24f959ed736d5c9f8bf7a681e6a328fb9ae` |
| `CARDS.DLL` | 148528 | `07ed76ebed79520a92e2a2ad5dfdbb230929322e75ef85b053ff54d5a8be6a02` |

## One discovery and declared work

A frozen `--app=mshearts16 --branch-clock --batch-size=20000` session on its
fresh loopback controller used the current 640×480 UI, rather than copying the
historical coordinates. At batch 200 the name edit was (260,157), dealer radio
(108,237), and OK (372,128). Name `Perf9080`, dealer selection and OK reached
“Waiting for others to join… Press F2 to begin with current players.” F2 at
400 dealt the offline game against Pauline, Michele and Ben.

At 600 the visible Q♦, K♦ and A♥ were selected at (275,340), (290,340),
(410,370); the selected-card screenshot was reviewed before Pass Left
(320,270) at 620. The received cards were visibly 2♣, K♣ and J♥. OK at 820
accepted them. The 840 screenshot showed 2♣ at the left of the hand and
“Select a card to play.” The control snapshot request was serviced at the
next quiet loop top, batch 841, without any refusal; the request was bounded
operationally by one 20-batch step and immediate status inspection.

The legal visible 2♣ click at batch 860, (201,340), completed the first trick.
The 1060 screenshot showed that card removed, three visible spades (4♠, 6♠,
5♠) in the next trick, and input returned to the player. A later discovery
click at (307,340) merely lifted an illegal 5♦; no second legal card play is
claimed. The controller quit closed normally, native status 0 and no tracked
leaks. It was never contacted again.

Before capture, `declared-work.json` fixed the window to 841–1060 and the
sole future input to `860:click:201:340`. The work is one legal human lead,
completion of trick 1, and the computer spade lead/replies returning play to
the human. It is not idle-menu work, a completed hand, or a win.

## Snapshot checks and presentation semantics

The first verifier used `--reuse-from-snapshot` with the newly supplied input
plan. A/C continuation matched full memory, globals, host parts and PNG, but
round trip differed in `HOST/run-loop`: the interactive save had null input
and an empty schedule; the resave carried the declared future click. This is
not evidence of an emulator defect.

A second maintained verifier used `--from-snapshot` without reuse, earning S
with that same future input before its A/C/R comparisons. It passed: 25
non-META chunks, complete 536870912-byte memory, all 5154 saved mutable globals
in the single instance, all 21 host parts, crossing digest/count and identical
endpoint PNGs. The snapshot twin also exposes its run-depth cell; the capture
observer census includes 5155 mutable globals and 7012 total exported globals.
The first FAIL remains retained separately from the same-plan PASS.

The maintained denominator is `gdi-only-changed-display-publications-v1`.
It counts changed completed GDI display composites; logical game frames and
FPS are unknown. BitBlt, invalidation, batch and run-call counts cannot replace
it. The capture command enabled `--gdi-display-audit` but omitted
`--live-present`. Inspection of the maintained CLI shows that the audit
observes publications and does not enable the live repaint loop. This was a
capture configuration omission by this worker, not a genuine unsupported-GDI
claim. An exit PNG's forced publication must not be moved inside the WARP
boundary or used as its presentation denominator.

## Bounded outcome: UNREADY

The sole COMPLETE/gzip recording began at batch 841. Its in-process 580-second
guard stopped execution at batch **848**, before the declared click at 860.
The outer native supervisor reached its original 600-second deadline during
closure, sent SIGTERM to the flock root and guest process, and SIGKILL to the
remaining guest after its 3-second grace. Native status was 143, with
`terminationCause.source=runtime-deadline` and no tracked leaks. The minimum
sampled free disk was 1730691072 bytes; the disk guard did not trigger.

Only the START boundary at guest millisecond 35994 was emitted. There is no
1060 boundary, MARK/END state observation, final recorder report or transport
manifest. The maintained gzip reader refuses the partial recording because
its completion manifest is absent. No replay was attempted, no full-memory or
all-global replay equality is claimed, and no card input occurred in the
partial recording. The native START observation retained all 536870912 memory
bytes and the complete exported-global census; it is diagnostic only.

This attempt could not complete its declared work through the selected COMPLETE
capture policy within the bound. There is no demonstrated causal emulator bug
to repair from this evidence. The separate omitted live-presentation flag also
prevents claiming a valid presentation denominator. No unchanged retry, shorter
window, refusal bypass, audio change or recorder framework was introduced.
The selected work and input were never changed to hide the failure.

The new quiet snapshot, same-plan S, exact module/facts/map and ordinary
continuation recipe are retained, but this is **one preparation, zero usable
complete WARP measurement capsules**. The recipe's maintained schema validates
that distinction. The documented snapshot-verification command was executed
as written in a fresh directory; its verdict is retained separately and is PASS.

The canonical Node 24 full locked build and focused GDI-display audit,
snapshot-control configuration and gzip-reader tests passed. Original media
hashes match before/after. No performance number, FPS, quiet-box allocation
or optimization is claimed. Box ID/state/expiry/create/stop time and stop
receipt are all null. All foreign WIP, media and recovery artifacts remain
untouched. The partial recorder helper and unexecuted replay-check helper are
retained only in the ignored run as diagnostics, not published as working
record/replay code.

# MDK2 closure inputs: two recovered, nine still unavailable

Corrected original-tutorial admission remains blocked. Two of the eleven
missing historical raw inputs were recovered byte-for-byte from retained
public command output, with their original expected SHA-256 identities.
The other nine were not recovered. No admission-input substitution or runtime
READY claim is made. Evidence is in
`scratch/runs/P1-mdk2-closure-input-recovery-20261227/` (`RUN` below).
This is Windows 98 emulator-run supervision work.

The actual `P1-mdk2-after-mixed-census-20261227/admitted-baseline.cjs`
authenticates its baseline templates, requires every referenced raw closure
receipt to match its recorded hash, and checks each recorded PID and workspace
absent. Its extra-closure inputs additionally require pass, physicalClosure
and permanentlyClosed. Replacing a missing receipt with a result summary,
PID count or newly generated closure would not preserve that path. The current
builder, closed scopes and frozen 56-script component remain unchanged; the
existing 30 entry/actor plus eight source controls are reused without rerunning
their campaign. Current303, ROOT175, c184/aede, census0338, the author's
356 checks/normal FULL and genuine20 retain their original authority.

## Exact recoveries

Both destinations are under `RUN/recovered-inputs/`; historical paths were
never written. The relative path below is relative to that directory.

| Original run/path | Bytes | Expected and recovered SHA-256 |
| --- | ---: | --- |
| `P1-mdk2-web-closure-checkpoint-20261224/original/closed-scope.json` | 9643 | `dd7d107743e459d4139f0364809b34f06d29cd2169db8965a4d711e1ab8eb072` |
| `coordinator-ram-floor-mdk2-solo-20261225/review.json` | 1953 | `3bd301216ad1d96ec02dfb541306a4007a273a86f986a5429c62255992c95631` |

The first is a verbatim slice of command item `item_79`, line152 of
`scratch/usage-watch/p1-20261224-mdk2-web-closure-checkpoint/events.jsonl.gz`.
The recorded command read the historical raw receipt. The second is a verbatim
slice of command item `item_11`, line24 of
`scratch/usage-watch/p1-20261225-mdk2-solo-memory-checkpoint/events.jsonl.gz`.
That command read and printed the coordinator review. Extraction did not
reserialize JSON, fill fields, combine partial outputs or infer missing facts.
Both byte strings independently occur in the corresponding retained local
session's public tool output; exact session paths, call IDs and offsets are
recorded in `session-output-search.json`. `recovery-provenance.json` pins the
compressed source transcripts, commands, item identities, text offsets,
destinations and expected receipt hashes.

From the repository root, `node RUN/recover-inputs.cjs` restores only these two
files (substitute the actual RUN path). It authenticates provenance and the
source transcript before extraction, verifies the expected receipt hash, and
uses exclusive creation and fsync. Existing different bytes refuse. Run
`node RUN/recover-inputs.cjs --verify-only` for read-only revalidation. Both
commands passed. The recovered Web receipt preserves physical closure with
acceptance false; recovery does not convert the failed guest into successful
Quit or finish. The coordinator review keeps its original schema and outcomes.
Five run-local controls pass through the actual extractor: exact recovery,
missing transcript, transcript drift, wrong provenance and recovered-byte
drift. These are recovery controls, not tests of a corrected admission path.

## Owner/laptop restoration request

Supply the following nine **original raw files**, preserving bytes exactly.
All original paths below are relative to `/home/user/wine-assembly/scratch/runs/`.
Stage them only under `RUN/owner-restoration/<same relative path>` for a future
task to authenticate and bind. Do not write into the closed historical scopes.
Their original byte lengths remain unknown here; hashes are authoritative.

| Needed original path | Required SHA-256 |
| --- | --- |
| `P1-mdk2-web-closure-checkpoint-20261224/init/closed-scope.json` | `59285da5c862458af989d5506dfb635a09424a92314dc87a05b687a56229fbf3` |
| `P1-lf2-stage-and-finish-20261225/closure-audit.json` | `583f4227181868c5667dc891cfb1b73f21b17442ef3a9f2134223e16eb1e93aa` |
| `P1-claw-flag-onward-completion-20261224/final-closure-audit.json` | `49cfc49569bd2d961f3566c91c9e6d12370263848f06c18faa1f5042f51f6fbc` |
| `P1-mdk2-earned-browser-checkpoint-20261225/original/closed-scope.json` | `5349f445fca0bb258247cc41b46c81d5137973985872d2a5014d1a4d13b83201` |
| `P1-mdk2-solo-memory-checkpoint-20261225/original/closed-scope.json` | `5e4dcdc532330890147663f141dddd6feb8510878da21ac8c1bcf6a8b5d67345` |
| `P1-lf2-after-disk-rebound-20261225/scope-closure.json` | `1d7631b5736172207b90d05495fa1c4d47391596532a979bbbbcf68e501dd5f8` |
| `P1-mdk2-tutorial-earned-restore-20261225/original/closed-scope.json` | `00b2d2b4e9d1c3772a76b82f8cea95ad448ddfb25d77ac45d711993bf306a95b` |
| `P1-mdk2-checkpoint-transition-20261225/original/closed-scope.json` | `33e5ca25f6e22e38bacfa0fe48b9f3fa65507c0fd856cdfd74e195160738f9fd` |
| `P1-mdk2-load-ready-checkpoint-20261225/original/closed-scope.json` | `f690ee052261cadf61dd30baf6ec6ecb71008a88ba47d787ad3e01556a0cee1c` |

`required-inputs.json` preserves all eleven original absolute paths, hashes
and authentic retained template rows. `owner-restoration-needed.json` lists
only these nine, with exact proposed owned staging destinations. Unknown
identities, raw details and historical joins remain unknown.

## Search coverage and limits

The read-only retained search visited 262876 regular files under scratch,
docs, ops, reports and test/fixtures, hashed 80057 JSON files up to 1MiB,
searched 217584 text files up to 8MiB, and checked 951 small gzip candidates.
No exact raw hash match was found there. References were summaries, producers,
copied prior-closure templates and the preceding task's prerequisite records.
The public-output search checked 3155 completed command outputs in 32 relevant
Dec24/25 worker transcripts, then 16052 public tool outputs across all207 local
Dec24/25 session files. Only the two distinct receipts above matched.
Private reasoning was not searched or retained as evidence.

The storage-workflow's eight checked archive/sharing map paths are absent.
The surviving maps contain no required path/hash reference. Exact-path local
Git history across all refs contains no entries for any of the eleven raw
scratch paths or their `ops/runs` counterparts; `ops/runs` is absent here.
The documented old scratch Git archive predates these runs. No remote, old
endpoint or box was contacted. `archive-and-publication-search.json` records
the exact map paths and Git query.

The [documented Claw equivalence](claw-prior-closure-preflight-20261227.md)
was reviewed. It covers two different Dec25 final-evidence audits and media
metadata, not any of these eleven hashes. No applicable documented equivalence
preserving every MDK2 predicate was established. Existing prior-closure rows
alone do not recover their missing raw bytes or authenticate missing producer
joins. No new equivalence was invented.

The retained search explicitly records inaccessible paths, skipped symlinks,
large JSON files and decoding limits. Forty-seven access errors and three
gzip output-bound errors limit that search; no permissions were changed.
Large source/media/whole archives were not decoded or copied. This is a
bounded local unrecoverable-input blocker, not proof that no owner backup
exists. Exact logs, errors and search scripts remain in RUN.

No current admission correction can be completed with nine inputs unresolved.
No actual baseline, original preflight, game, browser, native fixture, lease,
source/Git mutation, compiler/FULL, snapshot, guest/save edit, performance work,
cleanup or worker was started. Future gameplay still requires a distinct ROOT
native AND browser handoff and every existing admission predicate. Report WIP
is uncommitted; owned recovery patches and the manifest preserve this work.
Result is written last, ownership released, and this single-task worker stops.
Box ID/state/expiry/stop receipt are all null.

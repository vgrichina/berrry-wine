# QBob 1.3, original QBOB3213 package

## Exact local fixture

Candidate/app ID: `qbob`. The source and package pin are recorded in
`test/candidate-corpus/manifest.json`:

- Source: <https://archive.org/download/QBOB3213/QBOB3213.zip>
- Archive SHA-1: `9712440c7fdd5a77f70941eb05cf1b9b73c8ebd7`.
- Original files: `QBob.exe`, `qbob.dll`, `highscore.dll`, `qbob.hlp`,
  `legal.txt`, `order.wri`.
- Registered entry: `lib/apps.js`, `qbob`; original EXE plus the local browser
  manifest, with no clock, capacity, audio or renderer override.

On 2026-12-12 all six files were missing. The pinned ZIP was downloaded,
SHA-1 checked, and extracted into a task-owned disk-backed temporary directory.
Only missing originals were recovered; no surviving originals were overwritten.
`fixture-before.json` in the run below records each original's size and SHA-256
and the browser manifest. Extraction is not proof of running a native installer.
No installer or QBob executable was run, and no generated game state was written
to the candidate directory or the size census.

## License boundary — no gameplay claim

Run: `scratch/runs/qbob-browser-first-control-runtime-fix-20261212T4040/`.

The newly encountered `legal.txt`, section I, says loading/running or copying
the game constitutes agreement to its Limited Use Software License Agreement.
Owner approval to accept these newly encountered terms was not established.
The task explicitly requires approval before accepting a new EULA, so dependent
execution stopped before launching QBob. Approval was requested in the task chat;
no acceptance click or bypass was performed. The shareware/full-version
registration mechanism was left untouched. This fixture remains local.

The existing `test/test-qbob-candidate.js` explicitly clicks license control
32877, then starts gameplay. It was read but **not run**, since its automatic
acceptance exceeds this task's authorization. Its earlier route is not proof
that the terms have been accepted for this run.

No browser/Worker QBob startup, title, first playable screen, movement, release,
audio or runtime defect was established here. There is no emulator fix and no
baseline RED/candidate GREEN claim. The first-control goal remains unverified.

## Original manual, read before controls

`qbob.hlp` was decoded as documentation only, through the published emulator's
existing WinHelp parser; no game PE was loaded. The pinned published source was
`dfb9fb34594f2b31897a2309a5cff3c637bedf1f`; its compiled module SHA-256 is
`15e402e167df8ecada420eb8470e6733d8790f7cd0b5da3752a8f9bdddf005b3`.
`manual-decoded.json` and `manual-decoded.txt` retain ten decoded topic records.
The legacy JS `HlpParser` produced garbled text (retained as `manual-topics.json`)
and was not used as the control authority.

- Topic 3, Menu Items: Game → New selects the player count. The manual describes
  F1–F4 for one through four players. The registry comment instead mentions F2;
  that discrepancy was not resolved by guessing or changing the registry.
- Topic 3: Options → Player displays each direction's assigned key and allows
  remapping. Read the actual default assignments after approval; do not remap.
- Topic 3: for enabled mouse control, left click jumps in the direction shown
  by the on-screen arrows, and right click performs the action. Direction and
  enabled state require observation before any movement.
- Topics 2 and 5: jumping marks cubes; one hop may inherently change one tile.
  The Big Red Button, launchpad and later asteroids extend beyond the assigned
  one-hop route. No such input was sent.

## Validation and recovery

Node 24.18.1, locked `tools/build.sh`, focused input/dialog/key-name/lifecycle/audio
regressions, and `tools/check-load-pe-callers.js` were checked separately from
QBob execution; receipts and exact statuses are in the run. The shared-tree build
includes the other worker's KeyName4036 WIP, recorded separately from the pinned
published module used only for reading the manual. No protected files were edited.

Recover originals from the exact URL above, verify SHA-1 before extraction,
extract to a fresh temporary directory, compare survivors by hash, and copy only
missing original files. The run's `prepare.cjs` and `fixture-before.json` record
the procedure and expected hashes. Use a fresh run-only profile/VFS/registry for
any later approved browser execution; preserve originals and registration/trial
terms. No test box was created.

## Offline JS manual text fix, 2026-12-12 (QBobHelp4060)

Run: `scratch/runs/qbob-winhelp-text-parser-runtime-fix-20261212T4060/`.
This is manual-only documentation parsing. No QBob executable, browser game,
installer, acceptance control, help macro or native help command was executed.
License approval remains pending and first control remains unverified.

The original manual has no `|Phrases`, `|PhrIndex` or `|PhrImage` dictionary.
Its SYSTEM minor version is 33 and flags are 4: TOPIC blocks use LZ77 while
LinkData2 is literal. The JS parser instead scanned compressed bytes for
24-byte records with apparent separator bytes, then treated literal text as
phrase/format commands. It also read SYSTEM tags at byte 10 instead of 12,
missing the compression flags and title. This explains the earlier three
garbled topics without invoking an unknown phrase encoding.

The no-dictionary HC31/HCW path now reads the declared SYSTEM flags, expands
bounded 2K/4K physical blocks, follows the 21-byte TOPICLINK chain, gathers
records across blocks and reads exactly DataLen2 literal bytes. NUL string
boundaries become newlines; high bytes remain literal. Titles come from the
type-2 record's first string; subsequent macro data is never interpreted.
Malformed links, unsupported versions/flags/types, invalid back-references and
impossible spans fail explicitly without publishing partial topics. The old
phrase-table branch remains separate and retains its prior limitations.

Format authority: [HELPDECO format description](https://github.com/joncampbell123/helpdeco/blob/master/doc/html/Windows%20Help%20File%20Format.htm)
and [HELPDECO implementation](https://github.com/pmachapman/helpdeco/blob/master/src/helpdeco.c)
(`TopicRead`, SYSTEM setup and `TopicPhraseRead`). The latter explicitly uses
a 16K TopicPos stride for HC31 even with uncompressed physical blocks. The
earlier WAT decoding was a diagnostic comparison, not a new decoding authority.

The same ignored original manual (SHA-256
`063e7e65adbe04db46720aa76eb526b95be5a246d9f2c4a5bde35f222b13260c`)
now yields ten topics with correct boundaries and titles, including Menu Items
and Getting Started. All ten text lengths and raw text match the earlier WAT
diagnostic. Baseline JS fails the meaningful original checks; disabling LZ77
or retaining the old scanner after fixing SYSTEM also fails. Both existing
offline consumers, `tools/hlp-fulltext.js` and `tools/hlp-parse-topic.js`, now
print the parser's topics instead of scanning/decoding compressed bytes again.
The production browser/CLI viewer already uses WAT and was not changed or
newly qualified here; this is an offline consumer text advance.

`test/test-hlp-parser.js` builds independent authored binary-format fixtures
in JavaScript, including overlapping compressed runs, high literal bytes,
multiple topics, cross-block records and malformed inputs. It exercises both
existing tools even when original files are absent. Optional ignored original
fixtures print explicit missing-file skips; no tracked test reads a run folder
or contains copyrighted manual bytes. Six available other HLP fixtures retain
their exact pre-change JS topic output; this protects that branch without
claiming its existing phrase decoding is correct. Node 24 locked full build,
focused parser/help/input/lifecycle/audio checks and LoadPE caller gate passed.
An initial protected generated-dialog-PE test omitted its slot lock; the
mistake is retained in evidence and that check passed again under a free slot,
memory/disk admission and native deadline/cleanup supervision. No QBob PE was
loaded in either scope. No Boat box was created.

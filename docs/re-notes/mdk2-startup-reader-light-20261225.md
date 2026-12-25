# MDK2 startup reader availability repair, 2026-12-25

The corrected **run-local caller** passes 70 lightweight controls through the
actual serialized reader, Worker-read function, browser command handler,
readiness gate and unchanged finite entry transaction. An initialized Lua
with nil or genuinely absent `Level` now returns unavailable with zero input.
No emulator, game, Chrome, native fixture, capture, WARP or benchmark ran.
This qualifies the caller offline; fresh runtime startup readiness remains
unvalidated.

The [preceding startup failure](mdk2-load-ready-checkpoint-20261225.md) remains
failed and closed. Its combined `entry Lua/level owner` assertion threw before
saving the raw query. The actual failed Lua/Level values remain **UNKNOWN**.
The nil/absent fixture demonstrates an omitted legitimate startup case; it
does not establish the historical cause. The earlier
[attract-loading failure](mdk2-checkpoint-transition-20261225.md) and
[earned second-platform progress followed by save rejection](mdk2-tutorial-earned-restore-20261225.md)
are also preserved. No frozen helper was edited or old endpoint contacted.
All inspection here serves Windows 98 emulator compatibility on original guest
code, not security research or real-user capture.

## Corrected caller

Evidence lives in ignored
`scratch/runs/P1-mdk2-startup-reader-light-20261225/`. The retained overlay is
`candidate/browser.cjs`, `candidate/entry-readiness.cjs` and
`candidate/startup-menu-read.js`. `candidate-origins.json`,
`caller-overlay.patch` and `RECOVERY.md` identify the unchanged dependencies and
the exact predecessor bytes. This is a caller repair, not a maintained runtime
implementation change or a prepared game launch.

The startup expression derives from the actual retained `menu-read.js`, keeping
its image/thread checks, pointer translation, Lua decoding, bounds and duplicate
checks. It adds a transport envelope with partial raw identity, Lua pointer and
Level lookup records. Nil retains its actual tag `-6`, value address and payload
words; genuine absence is a separate lookup result. A reader error is carried
as an error with the partial raw record and is rethrown after persistence. It
never becomes absence.

The actual Worker-read caller writes each identity response and menu response
to `worker-observations.jsonl`, synchronously fsyncs and closes the file, then
validates it. CDP exceptions and transport failures retain their available
response/error data. Failure to open or fsync the evidence file fails closed.
The current Worker session, target and URL must still match after the read.
Source, freshness, owner identity, Lua/Level identity and types are checked on
every entry read, including the handoff into the transaction. Unavailable
startup data cannot bypass those checks. Malformed loading fields still fail
even when Level is nil. No current main Worker or uninitialized Lua is
unavailable; a valid Level table without a file is unavailable context.

Readiness performs no input. Entry still requires the existing screenshot-byte
hash check, personal review declaration and same owner/menu context. A changed
review or pre-key context returns refusal without a key. The entry caller and
finite transaction retain their exact bytes and 30-second transaction bound;
existing whole deadlines and balanced release behavior remain intact.

## Qualification and reuse

`startup-path-qualification.json` records 70 passing controls. The harness
evaluates the actual serialized expression against synthetic guest memory,
uses the actual JSON-line parser, serial command chain, reply code,
`liveWorkerRead` and `handle` wrappers, and loads the real readiness/entry
modules. Only stream/CDP transport and synthetic memory/input sinks are fixtures;
it does not substitute a readiness model.
Every evaluated reader leaves the fixture memory unchanged. Files under
`cases-queue-final/` retain raw observations, durable-write counts and case
results. A preliminary queue fixture omitted its `finished` variable; that
offline harness failure is retained separately and the corrected fixture passes.

Controls cover nil, absent and empty/incomplete Level; uninitialized Lua and
Worker; unavailable-to-loading-to-title; 122 loading observations followed by
loaded attract return; direct loaded title and attract entry; changed/detached
owners; malformed values, tags, bounds and duplicates; stale/future observations;
foreign sources; review/image changes; read and persistence errors; retirement;
and whole/finite deadlines. Positive title and attract transactions have
balanced synthetic key edges. Unavailable and strict pre-entry negatives have
zero keys. The finite-deadline control retains its already-balanced Escape
pair before the unchanged deadline. The exact frozen nil-Level caller also
reproduces its old assertion with zero keys. These are fixture results, not
trusted native input or original loading-completion evidence.

`source-equivalence.json` verifies three unchanged browser sections, eight
unchanged helper files, 24 relevant published and physical snapshot/observation
sources, all 66 immediately preceding frozen helpers, 64 older frozen helpers,
and all 17 foreign tracked edits plus their exact binary diff. The unchanged
checkpoint readers/gate/save section, held verifier and original-script checks
reuse the predecessor's 58 stage/save controls, 18 held-state controls and 12
authenticated script assertions. Unrelated matrices were not rerun.

The state10-to10b qualification still requires the source-qualified dialogue
transition, live platform02 contact, platform03 not yet credited and verified
raw absence. It is not a general stage10b whitelist. The retained player shape
remains `hp:100/maxHp:0`; positive hp is required and maxHp remains diagnostic.
No new physical FULL or preflight result is claimed. Only this report is tracked;
the corrected caller and controls are retained run-local evidence.

## Remaining runtime validation

A separately authorized fresh scope must prepare its own namespace, current
source/module/media pins, complete pinned inventory, preflight, resource gates
and finite supervision. It must observe actual startup reads with durable raw
records, reach fresh readiness, personally review the same current title/attract
context and enter through ordinary input. The historical loading cause remains
unknown; no deadline extension is justified here.

It must then earn tutorial progress and platform02 again, qualify the current
state10/10b/player/raw absence tuple, save a genuine held WASNAP, verify complete
memory/zero pages/globals/HOST/Worker/META/future-input equality, and perform a
separate sequential restore and onward gameplay/audio/input validation. Ordinary
guest Quit, unforced retirement capability census, actual `client.finish` and
normal whole-process joins remain required. This task earns none of those,
nor busy speed, perf-suite acceptance or a new gameplay checkpoint.

No external box or deployment was created. Box ID, state, expiry and stop receipt
are all null. No manual disk/session recovery, foreign WIP edit or prohibited
closed action was attempted. Recovery commands and exact remaining limits are
listed in the run's `RECOVERY.md`; `result.json` is written last.

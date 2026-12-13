# FIFA98 Options diagnostic failure, 5096

Task `FIFAOptionsCause5096` did **not** establish or fix the Apply/reopen
persistence failure from 5092. The single original reached Options and the two
values visibly reached On. No footer Apply or reopen was executed before the
investigation's own gate expired. No emulator RED, production change,
postfix original or controlled-player claim follows.

Evidence is in
`scratch/runs/fifa98-options-apply-persistence-root-cause-20261213T5096/`.
This was read-only executed guest UI/input/x86 compatibility investigation;
no real system was targeted, and no guest-memory/config/asset write was used.

## Executed boundary

The original served published commit
`cec39b00a40a38a2c505d16bac3aff57ab047071` and canonical module
`2de18837ae83f90e4d33b257f5a1bb319ebd051475db98d41107b08e4c14c4f0`.
Node 24.18.1, 160 source inputs, nine compiler inputs, 231 original media files,
manifest and LoadPE caller gate passed. Private VFS, Worker 512 MiB, expanded
cache, default clock/CPU/backend/audio and inherited renderer setup were used.
The original browser launched with `defaultViewport:null`. A later diagnostic
reconnect changed the viewport, so this is **not** a normal-viewport
qualification of the required persistence cycle.

Natural Demo Match, Escape, Main, Friendly, Team and one first-row Controller
arrow reached Stadium Select. The arrow's delayed transition eventually
advanced unaided; prepared second-arrow commands were not consumed. One Play
activation reached the natural introduction and centre-pitch scene. One
350 ms requested Escape reached Pause Menu, then its visible Options row
opened Match Options. No S or direction input was sent.

The Options-only observer armed at the Options-open stage. It discovered
screen callback `0x44d6bc` executing on actual guest **TID 1 / endpoint 1**.
The public window creator was **TID 2 / endpoint 2**, which retained no menu
records. The run's first diagnostic gate incorrectly treated that creator as
the execution actor and closed TID 1. A separate live diagnostic attach
restored the same TID 1 interval twice, preserving its existing records and
budget. This was an investigation-harness error, not an emulator defect.
Non-menu TID 8 ReadFile diagnostics accumulated 119 pending-cap errors;
they do not establish file/API outcomes or absence. Dynamic count slots share
memory across instances, which further limits the initial multi-endpoint
sample.

Two ordinary, balanced mouse activations then visibly changed Visual
Indicators and Player Numbers to On. The Indicators callback retained
`EDX=0x6f707332` (`ops2`), stack scalar 3, and naturally called `0x44e348`.
Its return at `0x44d73d` had ESP `122682644`, matching entry ESP `122682640`
plus four. The Numbers capture retained `EDX=0x6f707331` (`ops1`) and stack
scalar 5. This is the captured callback boundary, not a proof of absent later
callbacks or a complete Numbers setting-write trace.

TID 1 ultimately retained 214 records, 387 count callbacks, zero record drops,
zero observer errors and no pending calls. The direct-input records include
85 matched return-PC/ESP pairs. These facts do not recover the closed interval
or qualify the unrelated endpoint's failed API pairing. The three scalar
fields sampled from the Options routine remained zero, but their meaning for
these particular rows was not established. They must not be presented as the
actual Indicators/Numbers settings or evidence of a missed store.

## Harness failures and corrections

The external Puppeteer reconnect initially omitted `defaultViewport:null`.
It changed the page to 800 by 600 before the two toggles. A later reconnect
made that option explicit and attempted to clear the metrics override, but
the captures still had the smaller geometry. Normal viewport restoration was
not proved. The input mapping used current canvas geometry; that does not
remove this departure from the requested environment.

The admitted primary deadline was 13:10:12.621 UTC, 480 seconds after
admission. The independent native guard allowed a further 30 seconds. The
inherited diagnostic gate nevertheless stopped input at primary deadline
minus 30 seconds. The healthy original closed at **13:09:44.354 UTC**, around
452 seconds after admission, with a harness reserve-boundary error. The sole
Apply attempt was refused locally because the original had already entered
failure; it made no browser contact. Reopen was never invoked. The 5092
Off/Off-after-reopen observation remains unexplained.

After closure, the run-only helper was corrected to select the actor from the
naturally observed Options callback instead of window ownership, send plans
only to that endpoint, specify the reconnect viewport explicitly, and use the
admitted primary deadline without subtracting Stop reserve again. Focused
checks exercise the actual exported corrected gate against the retained
creator-2/actor-1 record, reject unknown/ambiguous actors and verify last-30-
seconds primary admission. They pass. The original observer's authored
finite test also passed before launch. These are harness controls, **not**
an emulator regression or live validation of the corrected route. No second
original was started. Executed and corrected helper versions are retained;
earlier external helper variants reconstructed from known textual edits are
labeled as reconstructed rather than immutable prelaunch captures.

## Closure and remaining work

Native and outer exits are 1 with null signals and no termination cause or
leak; Chrome exits 0. Stop acknowledges memory release, all keys up, empty
public input queue, zero mouse mask/capture and no pointer lock. Server and
profile close; all 29 recorded process IDs are absent. Postflight verifies
published served files, module, source/compiler and original media/manifest
pins, disclosing the changed run-only gate. Separate runtime/render/audio
ACK and independent forced-retirement proof remain null; the raw forced
state is an empty object. CI is unverified. No Boat box was created: box
ID/state/expiry/create/delete/stop receipt are null.

The missing evidence is still the naturally accepted footer callback,
subsequent setting commit/copy and reopen reads under the requested normal
viewport. No wrong-target/Cancel, failed public file API or x86/state-update
cause is established. All frozen actions, including 4840, the entire 4896
batch and exact 5008/5056 temporary removals, were preserved.

Selected evidence: `diagnosis.json`, `exact-input.json`,
`original/closing-observer.json`, `original/direct-indicators.json`,
`original/direct-numbers.json`, `original/direct-numbers-after.png`,
`original/failure.json`, `original/stop.json`, `helper-repair-checks.json`,
`helper-repair-scope.json`, `closure-audit.json`, `postflight-pins.json`,
`RECOVERY.txt` and `result.json`.

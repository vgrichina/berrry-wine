# FIFA98 accepted footer resets the observed Options row bytes, 5112

The single `FIFAApplyTrace5112` original captured an accepted footer OK and a
concrete reset of the two derived row bytes during that callback. Persistence
is **not repaired or qualified**: the helper closed the healthy original while
the subsequent Options-open activation still showed Pause Menu. No emulator
RED, production change, postfix original or player-control claim follows.

Evidence: `scratch/runs/fifa98-accepted-apply-settings-root-cause-20261213T5112/`.
The read-only guest tracing and disassembly serve Windows 98 emulator
UI/input/x86 compatibility. No private device/controller arrays, heap scan,
guest write, config/media patch, forced clock or unrelated API observer was used.
All frozen actions, including 4840, the entire 4896 batch and exact 5008/5056
temporary removals, remain untouched.

## Accepted settings boundary

The ordinary route used the retained 650 ms mouse activations, current targets
and immutable review frames. One first-row Controller arrow naturally reached
Stadium Select. One Play reached the introduction and pitch; one 350 ms Escape
opened Pause Menu. Its Options row opened Match Options. Each of Visual
Indicators and Player Numbers was activated once; selected reviewed frames
visibly show Off/Off initially and On/On afterward. Unknown classifications
remained pending for exact-frame visual review without retoggling.

The observer armed before the toggles. Only **TID 1 / endpoint 1** installed
count sites; the window creator remained TID 2. Callback `0x44d6bc` naturally
received `ops2` with event row 3 and row 5 for the effective changes. `ops1`
selection notifications are retained separately. The scalar meanings were
established only for these observed row paths, rather than inferred from zeros.

Page 4's rebuild at `0x44dc4f` loads a DWORD from `0x5a8af4` and shifts it
arithmetically by 24 before setting row 3; its row-5 counterpart loads from
`0x5a8af6`. The effective source bytes are therefore `0x5a8af7` and
`0x5a8af9`. The corresponding natural toggle paths store AL to those bytes.
In this run, both were initially 1 with the visible rows Off, then became 0
with the visible rows On. This is a local observation, not a general enum or
structure definition. Earlier F3/F5/F6 samples did not establish these settings.

The actual visible rightmost checkmark was activated once. Accepted target
`0x08b92018` carried tag `0x6f6b2020` (`ok  `), with target callback
`0x43f13c`. The screen callback then received `butC`, took `0x44d7a8`, and
called `0x44d578` with EAX 1. Its return at `0x44d7b9` had matching expected
and actual ESP `122682676`; both row bytes were still 0.

The next retained settings-apply entry at `0x43a8e0`, called from the
`0x43a470` path, already had both bytes back at **1**. The Options callback's
true return at `0x43c8c2` had matching expected and actual ESP `122682684`,
with those values still 1. Accepted mouse-up returned at `0x435fd5`, ESP
`122682708`, also matched. This rules in an accepted OK path and locates the
observed reset before any reopen, without attributing it to Cancel or a missed
footer input.

The pinned original EXE explains that reset: after `0x44d7b9`, the OK branch
unconditionally calls `0x43a2c0` at `0x44d7c2`. That routine calls
`0x43a3c8`, which sets BL to 1 and stores it to F9; its zero-condition path
also stores BL to F7 at `0x43a40a`. The caller then invokes `0x43a470`,
matching the retained settings-apply return PC `0x43a48f`. Direct byte and
relative-call assertions check this chain against the original file.

The supported causal inference is that accepted OK runs the original game's
settings initialization, returning these row bytes to their initial values.
No observed API failure or missed x86 store is needed to explain that reset.
This does **not** establish a faulty emulator instruction or justify changing
its semantics to override the guest. Expected real-Windows behavior remains
unverified; any historical reference requires an owner-provided Windows VM run.

## Remaining failure and helper repair

One balanced 650 ms Options-open activation followed the normal Pause Menu
return. The helper's inherited rule classified a stable different menu as a
terminal no-effect after approximately four seconds. The retained image still
shows Pause Menu. It threw `options-reopened settled different menu`, closing
the original at 13:32:41 UTC, about 422 seconds into its 720-second input scope.
No subsequent Options rebuild/read or displayed Off/Off reopening was captured.
The diagnostic observer did not cause this failure.

After closure, the actual run-only Options helper was repaired so that the
previous transition screen remains pending under the unchanged primary deadline.
It sends no additional activation. The exact executed helper is retained as
`options-apply.executed5112.cjs`; a delayed eight-second reopen reproduces its
premature failure, while the corrected helper passes that case and the ordinary
cycle, transient rendering, stable no-effect, optional Numbers, failed persistence
and cancellation/release cases. These are **simulation checks only**. No second
original, manual attach or stale endpoint contact was used to claim live repair.

## Qualification and closure

The original served published `6d12ebb676e430e6ef5af2bb9903dbe4a54def01`
and canonical module
`2de18837ae83f90e4d33b257f5a1bb319ebd051475db98d41107b08e4c14c4f0`.
Node 24.18.1, 160 source inputs, nine compiler inputs, 231 media files,
manifest and LoadPE caller gate passed. Private VFS, Worker 512 MiB, expanded
cache, default clock/CPU/backend/audio and inherited renderer setup were used.
The browser launched with `defaultViewport:null`; there were no reconnects,
viewport overrides or geometry repairs. The fixed primary deadline was
13:37:39.315 UTC, with an independent finite Stop allowance through 13:38:09.315.

Actor-only host callback counts retained 873 callbacks and 387 records, with
32 sites, zero drops/errors and zero pending calls at closure. These are
observed host callbacks, not independent instruction counts. Some planned
interior PCs did not trigger count callbacks, so their absence does not prove
that the instructions did not execute. No public file API absence claim is made.

Native/outer exit 1 records the helper failure, with null signals, no native
termination cause and no leak. Chrome exits 0. Stop acknowledges memory release
and runtime `{ok:true}`; keys are up, public input queue empty, mouse mask and
capture zero, pointer lock false. Server and profile close and recorded process
absence is audited. Render/audio ACK and independent forced-retirement proof
remain null; raw forced state is an empty object. No Boat box was created:
ID/state/expiry/create/delete/stop receipt are all null. CI is unverified.

Selected evidence: `accepted-boundary.json`, `diagnosis.json`,
`options-callback-disassembly.txt`, `options-setting-disassembly.txt`,
`executed-exit-disassembly.txt`, `original/closing-observer.json`,
`original/options-apply-ready-review-35.png`,
`original/options-reopened-settled-different.png`, `original/failure.json`,
`helper-repair-checks.json`, `command-path-checks.json`, `options-checks.json`,
`delayed-reopen-baseline-red.json`, `closure-audit.json`, `postflight-pins.json`
and `result.json`.

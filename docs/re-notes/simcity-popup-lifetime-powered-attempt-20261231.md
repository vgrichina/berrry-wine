# SimCity: Win16 popup lifetime and bounded powered-city attempt

The Win16 `TrackPopupMenu` lifetime defect is fixed in `93999bf0c`.
The current-module original loaded the genuine earned RIVER city and advanced
its date, but the caller failed immediately after the plant-tool click.
Power selection, plant placement, connected power and powered growth remain
unproved. This attempt does not replace that goal with unpowered construction.
Sound reference7940 and busy/perf remain open.

This work implements Windows guest API and input compatibility for the
emulated game. It does not capture real-user input. No Wine reference, guest
state/save edits, game patch, music retrieval or music playback was used.

## Demonstrated lifetime defect and published repair

The original RMTOOLS helper calls USER.416 `TrackPopupMenu` with flags zero,
then calls USER.152 `DestroyMenu` and clears its popup handle. The old Win16
bridge returned immediately while the shared popup remained active. An authored
NE fixture using public USER imports reproduced the early return and menu
destruction before any selection on the old `e5c5cf85` module. This is a
specific emulator API defect, rather than a conclusion drawn from the earlier
unselected plant screenshots.

The Win16 bridge now parks the original Pascal invocation until the shared
menu tracker completes. It preserves the thunk code selector on re-entry,
posts a selected command through the existing menu command queue after
return, and implements cancellation, `TPM_RETURNCMD`, `TPM_NONOTIFY` and initial
failure returns. The Win32 bridge is unchanged. Five mechanically shifted
source-site anchors in `tools/union-gate.js` were updated without changing
their variant assignments.

`test/test-win16-track-popup-menu.js` is discovered in the unit tier. Its six
public-IAT cases cover selection/cancellation, return-command selection and
cancellation, no-notify selection, and a null-menu failure. Checks include
repeated parked calls, ordinary Down/Enter input, subsequent `DestroyMenu`,
queued command dispatch after return, Pascal stack balance, preserved
registers and segment selectors. All six cases pass on both clean modules.
Existing Win16 GetMenuString and Win32 return-command tests also pass, as does
normal pinned Node24 `flock /tmp/wine-build.lock bash tools/build.sh`.

The first candidate's missing thunk selector and the first full build's
mechanical anchor failures were corrected before publication; their failed
logs are retained. The published module hashes are:

- Tail: `bb0377163d548463016d8f07a5c66a18a4b114618de1885ed62dbb38a7688c29`.
- Compat: `25b90f9b8c36df1b7c6b79308f5071f7882ec56da625d190516313151ca770fe`.

The build receipt seals all167 compiler inputs and196 canonical browser files
against published HEAD, both module bytes, compiler facts, actual full-build
join, focused-test joins and source/new-test/binary diffs. The author committed
only the three owned paths and immediately completed strict pull/push.

## Current original and exact boundary

The qualified fresh1815 caller and historical native/desktop contracts were
reused. The only route extension is an ordinary balanced ArrowDown key; its
six local controls pass. ROOT separately assigned the host/cache, file-only
stage and one original. New namespace `/home/user/sc-1940` uses the published
module; the old `/home/user/sc-1920` stage and every old authority remain
immutable. The worker ran no bootstrap, new native campaign, worker launch or box lifecycle.
The293 matching cache files plus four cold files verified as297 base files;
ROOT and the author then verified304 staged pins, seven actual metadata files,
normal desktop tool version queries and a clear host before the original.

The one original is35525 on assigned `bx_ebrgjy53`, boot
`b0777f7c-6076-4835-8ebc-666b20e5dcf8`. Its outer submission joined normally.
The genuine27248-byte RIVER remains SHA256
`c1e0360cdea094d4ab38c12b87b1e00b2e323b92e623c0abf008adc5cc6adddb`.
Normal focused-dialog typing entered `C:\CITY\RIVER.CTY`; clicking Load opened
the city with funds19390 in December1901. Subsequent personally reviewed
screens show March1902 and November1902, with the original residential zone.
The later immutable failed-capture image shows February1903.
The overview remained open after the ordinary close-button attempts; the
plant tool and lower city area were visible.

The ordinary plant-tool click at guest55,322 acknowledged normally. The next
capture command38054 exited1/null at19:58:41, reporting:
`queue closed: AssertionError [ERR_ASSERTION]: complete valid input operands`.
The worker closed the scope at19:58:42 and sent no more endpoint or status
requests. A batched local capture-reader invocation refused its closed-scope
marker before any API call. The failed capture is not a reviewed selection
result. Immutable file custody and physical closure are recorded separately;
no failed endpoint is retried.

The retained before/after target samples identify the exact guard boundary:
one queued `type: mouse`, `WM_LBUTTONUP`514 for HWND65602, guest55,322,
`wParam=0`, `lParam=786444`, `mouseButtons=0`, with an opaque
`pointerProcess` object. Physical keys/buttons and keyboard press owners were
released, and the current live target identity matched. The observer accepts
only key events in the pending queue and rejects the pointer object. These
samples do not prove the queued pointer identity or normal draining; no queue
entry was cleared, rewritten or bypassed. The failed run and its frozen
caller remain unchanged.

ROOT independently observed original35525 exit1/null at19:58:41.465. Native
cleanup terminated for `RPC failure`, reported no leak, and joined the failed
desktop. Browser driver and window manager returned1; Xvfb returned0. The
whole child returned1 and its independent finite watchdog returned0; both
were actually awaited. The failed-scope cleanup had already removed
`/tmp/simcity1072-qq1AVE`; this does not establish a normal guest Exit or
recover profile files that cleanup removed.

The author verified253 immutable files,3,651,348 bytes and536 complete RAW
responses before semantic review. All eight retained gzip streams validate.
Seven selected screenshots match the earlier local readbacks. The failed
`08-power-menu.png` exists in the source inventory at186090 bytes, SHA256
`fae2f97f7ac620db6c9e523cde168d539b54333e07fd45188df85a69df7a7be3`;
ROOT then retained its bytes through eight additional complete RAW responses.
The author verified the supplement before personally viewing it: Coal/Nuclear
popup open, Coal checked, Residential:$100 still selected, funds19390,
February1903. This is a retained failed-capture observation, not an accepted
live input binding or a plant selection.

Save/reload, ordinary Exit, both retirement/finish censuses and the single
awaited actual finish were not reached in this original. Prior1815 Save/reload
and ordinary Exit remain historical results; they do not supply this missing
current powered-city result.

ROOT’s final current-host probe at20:12:07 verified the exact560 source and
unique-file pins, all72 recorded Linux PIDs absent, the workspace and actual
X display1 paths absent, no namespace processes, all seven locks free, and
platform ancestor6124 retained. The author verified the complete RAW response,
status, spec and proof with readback, gzip and fsync before accepting the
result. This physical closure does not change the failed guest result.

After unique custody and physical closure, ROOT stopped assigned box
`bx_ebrgjy53` at20:13:19.773Z. Stop `stop_0fd46fce7733f392` completed; the
independent confirmed state is `stopped`, with a verified completed snapshot.
Its assigned expiry was22:00:51.143Z. This worker created no box and performed
no lifecycle call; its own stop receipt is null. ROOT’s archive receipt is
`scratch/runs/P1-cave-balanced-host-20261231T2015/archive-receipt.json`.

## Queued-MOUSE observer repair and finite local handoff

The successor task
`P1-simcity-queued-mouse-powered-gameplay-20261231T2020` repairs the
demonstrated observer failure locally. Original35525/command38054 remains
**CLOSED FAIL**. Its immutable target90/91 observations still contain an
undrained WM_LBUTTONUP514 and an opaque pointer-process object. Neither its
identity nor eventual delivery can be recovered from those serializations.
No old endpoint was contacted, and no queue entry was cleared or rewritten.

`tools/simcity-focus-target.cjs` and
`tools/simcity-input-settlement.cjs` maintain the previously frozen caller's
read-only focus and input checks. The narrow addition recognizes complete
ordinary left-button MOUSE events alongside the existing KEY observations.
It compares the actual `pointerProcess` object with the bound live guest
process in the observing JavaScript realm. PID, HWND and matching scalar
fields cannot substitute for that object identity. All stamped mouse operands
are mandatory, including zero-valued coordinates, button mask and cursor-warp
serial; current target liveness/generation are retained separately. Foreign,
dead, missing, opaque, accessor-bearing, malformed and unsupported events
refuse observation. No renderer or guest API behavior changes.

The new bounded mouse-settlement observation runs before a fresh capture when
mouse input is still queued. It permits a legitimate focused-child change
after a click, while retaining live process incarnation, DOM/window checks,
complete operands, released physical input and press fences. It authorizes
no input: the queue must drain naturally within 1.5 seconds and 61 samples,
then the ordinary capture/review identity and neutral-input checks still
apply. Strict KEY settlement continues to require the personally reviewed
target and recorded keyboard press fences, and refuses a MOUSE queue.

The unit-tier `test/test-simcity-input-observation.js` passes181 positive and
negative controls, including actual events produced by the maintained
renderer, same-PID foreign objects, every required field's absence/accessor,
invalid scalar operands, dead/malformed process ownership, mixed event kinds,
held input, changed identities and stale reviews. A simulated guest pump can
drain the authored queue; a permanently pending release times out/refuses and
remains untouched. These are local compatibility controls, not evidence that
the original game's queued release drained. The focused renderer dialog
input test and the normal pinned Node24 locked full build also pass. Both
WASM modules retain the hashes listed above.
Five additional inert caller-composition controls prove that a natural drain
precedes capture, while malformed, foreign, KEY and permanently pending input
refuse before a screenshot request. They execute no browser or native process.

The task prepares a new `/home/user/sc-2020` caller and concrete handoff under
its own run directory. It uses the unchanged genuine earned RIVER input and
ordinary reviewed UI for plant selection, placement, power connection and
growth, followed by Save/reload, ordinary Exit, both complete RAW censuses,
exactly one awaited actual finish and normal joins. Every repeated module
field in the prepared inventories/manifests/build binding/local readiness is
checked against actual current module bytes, with stale-module negative
controls. Transitive helper and media pins are verified locally. Old grants,
staged readiness, endpoints and runtime acceptance are not imported.

This task received local-preparation authority only. It made zero API,
staging, native, browser, emulator or lifecycle calls; no host was assigned
or created (box ID/state/expiry/stop receipt are null). The handoff requires
distinct ROOT host/cache, staging and original authorization, complete
transport/nonce fields and the full fixed runtime/cleanup/custody envelope.
There is no new powered-city, Save/reload, Exit, sound or performance result.
The finite local fix and handoff finish without waiting for a host or starting
another campaign.
Its `ROOT-handoff-request.json`, `module-metadata-verification.json`,
`capture-drain-composition.json`, build/focused receipts and final `result.json`
retain the concrete local boundary and publication evidence.

## Fresh current-main original after complete-MOUSE repair

Task `P1-simcity-powered-after-mouse-fix-20261231T2040` consumes the sealed
2020 handoff and published `58fc33b9f` repair. It rebinds actor, current guards,
source/cache and namespace metadata for `/home/user/sc-2040`, preserving the
299-file caller and 35 controls. All consumed mandatory fields are checked
before upload/allocation: 31 file-stage fields and 25 original-entry fields,
including the wrapper's metadata-transfer and entry-hash fields. Actual
module-bearing manifests/inventories/readiness, all167 compiler inputs,
196 canonical browser files and43 original nonmusic assets agree. Music stays
No. Guest input serves Windows emulator compatibility only.

Distinct ROOT file-only authority admits stage15181, which normally returns
zero/null with299 exact files (290 cached, nine cold). The author verifies
the complete stage bytes, seven metadata files and ROOT's306-pin current
physical proof before deriving READY. Existing unchanged native/cleanup
contracts are explicitly imported from historical1000; no new native/bootstrap
qualification campaign or duplicate unchanged build is run. ROOT separately
grants one first original at20:53:10 with the complete fixed envelope and
latest start20:55:10.333Z.

Original18116 starts20:53:38.716Z on the current `bb037716` module. The desktop,
title and ordinary Load dialog are personally viewed and reviewed. The dialog
lists the genuine earned `river.cty` in `C:\city`. Entering
`C:\CITY\RIVER.CTY` fails at20:55:00.788Z in command19261:
`queue closed: AssertionError [ERR_ASSERTION]: complete valid input operands`.
The worker closes the scope at20:55:01.795Z. No endpoint, status, artifact or
API call follows. Two already queued local click/capture invocations refuse
the closed-scope marker before API; they send no guest input or capture request.
All subsequent custody is a distinct independent ROOT file/process scope.

The retained target0040 establishes the exact failure: one queued
WM_KEYUP257/VK_SHIFT16, `modifierDown=false`, and complete
`modifierSides={left:160,leftDown:false,rightDown:false}`. Actual observing-realm
keyboard owner and process identity match the live original; all physical
keys/buttons and keyboard press owners are released. The current KEY allowlist
omits `modifierDown`, so it marks this complete legitimate release invalid.
Offline execution of the production renderer's `handleKeyUp` independently
reproduces the same refusal for Shift, Ctrl and Alt. The frozen failed caller
and its queued release are never edited, cleared or replayed. These samples
do not establish eventual guest consumption.

ROOT independently observes original18116 exit1/null at20:55:00.876Z. Its whole
child18128 is actually awaited with code1 and watchdog18138 with code0. The
native cleanup records RPC failure and no leak; this is failed-scope cleanup,
not normal guest Exit. The workspace `/tmp/simcity1072-9DVZAW` was already
removed by that cleanup. Its lost profile contents are not reconstructed.
The author verifies184 immutable files,1,988,276 bytes,379 complete RAW
responses and16 gzip streams before final custody acceptance. Three named PNGs
match the personally viewed local readbacks. An earlier local process-proof
preview occurred before complete ROOT RAW verification; the ordering limitation
is retained explicitly rather than claiming that preview was RAW-first.

RIVER loading itself was not reached. Plant selection/placement, connection,
powered growth, Save/reload, ordinary Exit, both complete RAW censuses,
the single actual finish and normal whole closure are all unproved in this
original. Prior35525 remains CLOSED FAIL and receives no retrospective credit.

ROOT's current-host physical proof at21:05:27 verifies492 exact source and
unique-file pins,57 known remote PIDs absent (including watchdog18138), all
seven locks free, an empty namespace, the removed workspace and actual X1
paths absent, and platform ancestor8015 retained. The author's first verifier
refuses four wrongly collected PID domains: the local worker and two local
guards from admission metadata, and retained platform parent8013. Their exact
grant/ancestry identities explain the corrected domain check; no new probe or
runtime predicate waiver is used. All57 recorded remote PIDs are covered.
The377 immutable-custody calls normally finish0/null with command IDs but
expose no reader PID. Their complete explicit PID union is therefore unproved;
this bounded evidence gap is not labelled a full-union pass.

### Narrow KEY modifier observation repair

The maintained observer now admits the production `modifierDown` operand only
on Shift/Ctrl/Alt KEY or SYSKEY releases, requires its boolean value even when
false, and requires the complete three-field side snapshot on modifier key
packets. Side bases must correspond to the actual virtual key; both side states
must be booleans. Missing, extra, opaque, accessor-bearing and malformed side
operands refuse observation. A nonmodifier or character packet cannot acquire
the new release field. This records the queued modifier timeline; it does not
infer it from today's physical keys or reconstruct an opaque owner.

The unit-tier observation test passes236 controls. Actual production
`handleKeyUp` packets cover left, right and numeric aggregate Shift/Ctrl/Alt
releases, SYSKEYUP, buffered modifier down/up pairs, and another physically
held side. Existing owner/process incarnation, reviewed target, press fences,
released physical input and bounded natural-drain requirements remain in
force. The test retains an undrained release on timeout, and the observer never
edits a queue. The earlier synthetic `modifierSides={160:false,161:true}`
fixture is corrected to the renderer's actual `left/leftDown/rightDown` schema.
The focused renderer dialog-input test and normal pinned Node24 locked full
build also pass; both WASM modules remain byte-identical. The frozen
original18116 caller is not updated with this repair and receives no new
gameplay or normal-closure result.

## Retained evidence and recovery

Evidence is ignored under
`scratch/runs/P1-simcity-powered-growth-current-20261231T1920/`; ROOT custody is
under `scratch/runs/P1-simcity-powered-root-20261231T1920/`.
`build-summary.json`, `focused-candidate-checks.json`, `publication.json`,
`caller-v2/runtime-scope-closed.json` and the complete HTTP RAW response
receipts preserve the actual boundaries. Seven named screenshots through
`07-overview-closed.png` were retained and personally reviewed before the
failure. The eighth was retained separately and reviewed from immutable
bytes after closure. No source-tree snapshot, media copy, frame series or capture bundle
was retained. Recover source from Git, original media with the maintained
nonmusic fetcher, and the earned input from its named retained input receipt.

The fresh2040 task evidence is under
`scratch/runs/P1-simcity-powered-after-mouse-fix-20261231T2040/`; independent
ROOT custody is under `scratch/runs/P1-simcity-current-host-20261231T2040/`.
The staged/current source comes from the exact published Git commits and
recorded diffs. The caller derivation and operational helper receipts preserve
the run-specific inputs without a source-tree snapshot or media bundle.
`ROOT-file-stage-request.json`, `ROOT-first-original-handoff-request.json`,
the actual grant preflights, immutable custody/physical author verifications
and final `result.json` preserve the concrete authority and outcome boundaries.

## Current modifier-corrected original15732 (31 December, 21:51–21:57 UTC)

The fresh actor/namespace2132 derives from current source at
`3cb18c5819bb88d3bc96f3eb493ce953f18c4370`, including the published
`3a130fd4` complete KEY modifier observation repair. The maintained MOUSE/KEY
observer retains direct operands, owner/process incarnation, target window
identity, press fences and bounded natural drain. Existing236 observer controls
and61 mandatory-field controls pass through the actual new caller. No new
native/bootstrap qualification campaign was run; the unchanged historical
native receipt and seven current toolchain identities were explicitly imported.
Both WASM modules remain byte-identical to the prior attempt.

Distinct ROOT file-stage and original grants admitted one original on fresh
box `bx_gghx86gz`, boot `2ad79401-6023-4437-a7fd-543ed754ada3`, using
`/home/user/sc-2132`. Cached sc2040 files were data only; no prior endpoint,
authority or failed process was reused. File stage14013 terminates0/null and
passes299 exact pins (294 cached, five cold). Original15732 starts at
21:51:46.467 UTC before its fixed21:52:58.935 latest start. The fixed runtime,
cleanup, whole and custody bounds are22:37:58.935,22:47:58.935,22:52:58.935
and23:07:58.935 UTC, with task stop23:15 UTC. This is original guest input
inside the Windows98 emulator for compatibility, not real-user capture.

The author personally reviews six named screenshots. Ordinary Load opens the
original filename dialog; ordinary text enters `C:\CITY\RIVER.CTY` with
released physical keys, released press owners and an empty queue. Ordinary
Load opens RIVER at December1901 with funds19,390. The next city capture shows
May1902, a rendered river and a residential zone. The complete modifier fix
therefore passes the actual point where prior18116 failed.

At21:56:55 UTC an ordinary reviewed click on the visible power-tool icon at
guest(55,322) returns successfully, with one queued WM_LBUTTONUP and no held
physical input. The next capture command18923 exits1/null at21:57:04.827;
its retained response says `mouse settlement deadline`. This does not prove
power-tool selection or placement, and no seventh successful capture exists.
The worker closes the scope at21:57:05.939, makes zero subsequent API/endpoint
calls, does not retry and does not issue finish. No queue clearing, synthetic
release, forged census, guest state edit or production/source mutation occurs.
RIVER Load and visible simulation advance pass; plant selection/placement,
power connection/growth, Save/reload, normal Exit, two full RAW censuses, one
actual awaited finish and normal whole closure remain unproved. Prior18116
and35525 remain closed failures.

Evidence is ignored under
`scratch/runs/P1-simcity-modifier-corrected-powered-gameplay-20261231T2132/`;
ROOT independent custody is under
`scratch/runs/P1-simcity-current-host-20261231T2132/`. Six named PNGs have exact
review target/hash receipts. The failed local custody request verifies63 full
RAW responses,694 local files and212 gzip streams before ROOT handoff. Source
recovery uses the recorded main commit, exact relevant diffs and owned new-file
patches, original media identities and the named earned input; no source-tree
snapshot, media bundle or frame series is retained. The final custody/physical
receipts and `result.json` record the failure and all remaining evidence gaps.

The immutable custody review verifies267 unique files (3,831,768 bytes), six
exact PNGs,563 complete RAW responses and18 gzip streams. The first ROOT file
transfer ends with SIGTERM143 and leaves response00273 incomplete; those
artifacts remain intact. A distinct file-only transfer verifies the same
immutable before/after inventory and completes custody. It grants no runtime
retry or endpoint access. The separate critical-workspace probe finds
`/tmp/simcity1072-Vf0RhP` already removed by failed cleanup; unavailable profile,
tmp, cache and crash files are not reconstructed or claimed as retained.

Samples0079–0119, from21:57:03.210 through21:57:04.666 UTC, all record the same
complete valid WM_LBUTTONUP514 for live HWND65602/generation66, `wParam=0`,
`lParam=786444`, guest(55,322), zero buttons and the same live pointer process.
Physical keys and press owners are released; no observation error is present.
The original mousedown is consumed, then the log records eight repeated
yield8 parks at guest EIP003f03c8. This proves an undrained release at the
deadline, rather than another omitted operand. It does not by itself establish
the underlying host/menu defect, so this task applies no speculative source
repair. The retained whole receipt actually awaits child15744/code1 and
watchdog15750/code0, both without a signal, with EOF and finished gzip pipes.
That is failed closure; it earns no normal-Exit or finish credit.

## Fresh2240 prerequisite: synchronous opening-release service

P2's published4922cba1 bounded cause proves zero host polls over41 actual
public-NE popup retries; it supplies no repair or new build. Fresh2240 repairs
that precise emulated Windows compatibility path. The synchronous tracker
polls the normal renderer input path and consumes an unarmed WM_LBUTTONUP
addressed to its live owner on the calling thread. It updates normal button
state while keeping the popup and Pascal frame alive. Guarded packets and
other messages remain cached for their genuine public USER return; internal
tracking issues no input-consumed receipt and selects no command.

The new unit test fails on the retained BB module at the zero-poll assertion.
Both newly built tail and compatibility modules pass eight actual public-NE
scenarios: both release timings, the unchanged renderer press barrier,
guarded release/down/key retention, unaddressed release and right release.
Retained guarded packets receive their receipt only from the later real
PeekMessage return. Both variants also pass the existing six lifetime cases;
return-command,236 input-observer controls and renderer modal-input tests pass.
An initial runner uses a nonexistent renderer test filename; its failure is
retained and the correct entrypoint passes separately. The normal locked
Node24 FULL build passes. Evidence is under
`scratch/runs/P1-simcity-powered-after-menu-pump-20261231T2240/`.

These are prerequisite repair results. The prior2132 original remains CLOSED
FAIL, and no new ordinary city, powered growth, Save/reload, normal Exit,
full censuses, finish or normal original joins are claimed at publication.
A fresh ordinary original requires distinct ROOT host/file/original grants
and current source/module binding. The same worker owns that remaining route.

## Fresh2240 ordinary original: release repaired, power selection still open

The separately granted original18451 runs on box `bx_xbh46qt3`, boot
`21f787a8-4358-4742-b0e5-e72595d47957`, from23:14:47.106 to23:30:34.821 UTC.
It uses the published0b876299c source and tail238e520f module, authenticated
at admission against167 compiler inputs and196 canonical files. Main later
imports unrelated Delphi source; this frozen browser run does not qualify
that later source. No hot module replacement or second original occurs.

The same author personally reviews25 selected named captures. Ordinary Load
City with typed `C:\CITY\RIVER.CTY` reaches RIVER in December1901 with$19,390.
The formerly failing plant-icon click now opens the Coal/Nuclear popup and
the following capture settles with no queued input. This is actual progress
beyond the2132 undrained opening release. Coal and then Nuclear clicks each
dismiss the popup, but the prior Residential:$100 tool remains active. A
first land click has no charge; the later click places another residential
zone and reduces funds to$19,290. Neither menu dismissal establishes a plant
selection. There is no plant, power-line or powered-growth credit, so the
assigned powered-city objective remains failed. The remaining selection
cause is not established by this run; the Win16 thunk already preserves
original flags and has a WM_COMMAND notification path, so forced RETURNCMD
alone is insufficient to identify a new defect.

Ordinary Save City As types the earned RIVER path, confirms overwrite, and
shows “RIVER saved.” Its27,248 saved bytes hash
`9d9d7b2db6bbe41da5e6c3b49774bf0e83feb7666631405b33244525b7d60e96`,
different from initialc1e0360c. Ordinary Load City types the same absolute
path again; RIVER returns in December1907 with$19,290, and the next repaint
shows both residential zones. The saved and reloaded VFS bytes are identical.
The unique earned city is retained with a recovery recipe in this run.

The sound-click observation has an actual audio context but reports
NO_MASTER_ANALYSER_OBSERVED_CAUSE_UNKNOWN, with no output proof. It makes no
PCM recording or audio-graph change. Music remains No, only43 nonmusic
assets are staged, and the real-Windows sound reference7940 remains open.

After the observation poll stops and drains, ordinary File > Exit > Yes
reaches ExitProcess0 and the empty desktop. The first complete raw census
passes at23:30:31.817: input queue empty, physical keys released, all input
aliases and held owners at zero bytes, guest stopped with exit0, no live
worker/thread/render manager, memory released, and no forced retirement or
retained diagnostic link. Exactly one actual finish command is awaited;
original18451 then terminates0/null. All79 ordinary command processes also
terminate0/null. The second complete raw census passes at23:30:33.596.
After all retained bytes are verified, the same author reruns the maintained
checks over both complete raw input/host censuses. Browser.close is ACKed,
the browser drains normally0/null, native18546 exits0/null without leaks or
signals, and Xvfb, the window manager and browser each join0/null. Whole
child18463 and independent watchdog18469 both actually join0/null; stdout
and stderr reach EOF with finished, fsynced gzip pipes. The owner receipt
proves that actual finish was awaited exactly once.

ROOT retains467 unique files totaling9,748,493 bytes before semantic review,
with1,054 complete raw responses and16 valid gzip streams. All25 selected
PNGs match the author's existing captures. Final physical verification
checks775 source/evidence pins,135 known PIDs absent, all seven locks free,
the empty task namespace, the actual workspace removed and actual display
X1 gone. Platform ancestor6007 and its X0 remain untouched. Numeric PIDs are
not exposed for every finished short file reader; the result explicitly
does not claim a complete numeric reader-PID union. Their retained complete
command receipts finish normally. Cached native fixtures are historical
imports only; no new native qualification campaign runs.

After custody and physical closure, ROOT stops box `bx_xbh46qt3` at
23:39:42.084 UTC with completed, unforced receipt
`stop_76e95e94e6eb63a5`; the current state is stopped. Its assigned expiry was
2027-01-01T01:52:45.825Z. Exact Git patches, both module variants and binary
diffs, owned run-input patches, selected named captures and the unique saved
city have recovery records in the ignored run. The separate local board
watcher ends143 with unknown cause and no remaining owned watcher; it is
not represented as a normal game join. The powered-city objective remains
failed, and this task stops without another original or speculative fix.

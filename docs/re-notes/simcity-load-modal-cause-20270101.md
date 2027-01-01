# SimCity: ordinary Load transition diagnosis, 1 January 2027

Run: `P1-simcity-load-modal-cause-20270101T2105`.

This investigation concerns Windows compatibility in the emulator. Original
guest disassembly, registers and guest input are used only to establish what
the emulator must implement. No Wine reference, real-user input capture, guest
state/focus patch, guard relaxation or longer unchanged sampling is used.

## Retained original and bounded interpretation

The preceding `P1-simcity-fixedwork-progress-20270101T2025` remains failed and
closed. I personally opened its complete `city-03.png`: the SimCity main
client is gray, without a visible city, and Frozen is unchecked. Five live
waits advanced 10,907 retired ticks and runnable slices, and 525 guest ms;
those counters do not establish city loading or growth. No old endpoint was
reopened for this investigation.

Seven retained register observations identify the same guest location. Their
captured instruction bytes match the original SCW.EXE segment 13 at offset
0x131, immediately after USER.108 GetMessage in SCW's main message loop.
Matching excludes the loader-relocated far-call target. The following branch
returns to TranslateAccelerator, TranslateMessage and DispatchMessage before
GetInputState and the next GetMessage. These observations have an empty
posted-message queue and yield reason zero. They do not place the task inside
the emulator's modal pump, or establish which earlier call caused the blank
client. This mapping uses original NE file offsets and captured bytes rather
than a compiler region base copied into code.

The full inspectors distinguish two lifetimes. Hidden HWND 65549, control ID
3235, already exists at the title screen. The actual visible `Load a City`
dialog is HWND 65580, owned by title child 65576. Before the Load click its
edit contains `C:\POWER.CTY`. Afterward 65580 is absent, modal HWND is zero,
and focus is 65550 under hidden ancestor 65549. The caller correctly refuses
further input. Neither that refusal nor the instruction mapping establishes
an emulator fix for the missing city.

`retained-diagnosis.json` retains the assertions, original and input hashes,
registers and instruction spans. The selected full screenshot is referenced
in its existing immutable fixture directory; it was not copied into a new
capture bundle.

## Current preparation and tracing

Current P0 `P0-after-apps-upstream-20270101T1905` was reauthenticated against
its actual source-binding schema, normal locked FULL receipt, build-step ledger
and focused joins. All 2,602 physical/current-Git paths, 169 compiler inputs,
196 canonical inputs and retained artifacts match. FULL53 and focused9 are
build evidence only. Preparation started at
`2042c4cf4af081d50d3cf8ce8d44099ac9f84351` with unchanged production modules.

The new produced caller recognizes only a separately reviewed ordinary click
inside the visible enabled Load button of the actual `Load a City` dialog,
with the exact earned filename present. It repeats the dialog inspection and
arms the existing built-in Win16 tracer immediately before the existing
balanced mouse gesture. It sends no additional input and changes no guest
state, focus, visibility or clock. The trace is collected after the caller's
existing one-second input settle. The selection includes file APIs and
window/dialog lifecycle calls; high-frequency main-loop message queries are
excluded. Raw synchronous numeric records retain dispatcher context, without
an inferred immutable call/return token or API absence claim.

Ten controls execute the actual produced browser handler, including stale
review, terminal guest, changed current filename, unrelated click and duplicate
trace refusal. Six controls execute the actual trace arm/take/check functions,
including unknown records, partial frames, context changes, late observation
and overflow. The bounded read-only inspector and seven scheduling/refusal
cases also pass. All 25 affected and focused suites have actual normal
zero/null joins, both output EOFs and fsync receipts. Existing immutable local
fixtures and pinned Node24 are reused; no local Node/toolchain tree is copied.

Root granted distinct local binding and file-only staging on the retained
host. The stage handle is 32997; its same-handle terminal result is zero/null,
and the local stage and poll callers joined normally. The initial packet has
357 files, with 346 matching retained-cache files and 11 cold files. An earlier
board shorthand gave incorrect counts and was immediately corrected using the
actual bind output and request JSON.

Pre-original review found that the tracer decoder lacked production modal
message marker `0xCA16A9EB`, whose six payload words are explicit in
`win16_dlg_route`. A caller-only amendment adds that width and
the EndDialog/dialog-variant selectors. Its six actual parser controls pass,
including complete modal and EndDialog records. Initial caller and generated
metadata bytes are preserved separately. Root separately authorized and
executed a finite file-only amendment. The delta changes only the tracer,
manifest and local-readiness metadata; its
consumer checks the historical stage separately from a fresh physical proof
of all 366 current files. Twelve inert consumer controls pass, including wrong
boot, stale file hash, occupied namespace, non-normal raw result and any
claimed original attempt. Fresh source-binding, source-chain and complete
capture controls also pass with actual normal joins. Root's actual delta
function also passes wrong-before/no-write, success/immutable-history and
replay-refusal controls. Its fresh full physical audit passes all 366 pins,
recorded stage/metadata PID absence, all seven free locks and an empty
namespace. The initial stage proof and historical native import are unchanged.
The actual amended readiness consumer subsequently joins zero/null with both
EOFs and fsync. Its fresh audit is separately bound to request
`cf2a1fb7daaeb4bdeb1f2d9986633089717e050ca351b8b72afcd1578f4678ef`.
An initial board statement incorrectly associated the gap with COMMDLG;
the correction explicitly records that the original imports do not establish
such a path. No COMMDLG execution claim or speculative production fix follows.

The first inert handler-test invocation exposed an incomplete test mock;
the corrected mock passes. A repeated authentication test after the actual
stage correctly refused `stage consumed; no resubmission`, before transport.
The stage was not resubmitted and that guard was not changed. These local
test results did not start or fail a runtime. An optional missing-proof test
also refused its precondition because the actual Root proof arrived between
preparation and invocation; the real complete consumer then passed. Their
records remain in the owned run directory.

## Runtime and closure

Outcome: bounded pre-API qualification failure; the blank client remains
unresolved. No new original, browser Boot, native run or guest input was
allocated. No production fix was made.

Root supplied a distinct original grant, all four entry grants and independent
watcher/startup observer. The real-TTY waiter entered the actual qualification
caller. Its capture-grant control invokes the complete produced driver and
operator with inert browser/CDP/transport boundaries. The nested process did
not return a normal exit within its configured 45,000 ms bound: its status was
null, and the wrapper asserted and exited 1/null. The wrapper did not retain
the nested signal or error, so both remain unknown. The capture-control and
qualification processes have actual exit/close 1/null, both EOFs and fsync
receipts; the waiter also ended 1. No original handle or launch attempt exists.
The synthetic all-declared-capture control had reached `reacquire-77` when
it ended. This does not establish a guest or emulator failure. Earlier normal
complete-caller controls remain historical successful local tests, and do not
override this exact-grant qualification failure.

Root closed the published authority at 21:22:04Z. There was no retry, skipped
qualification, larger timeout, changed guard or extension of the admission
window. The synthetic temporary files were removed after retaining their
inventory, final review gate and full command log; there were no real guest
frames or unique media in that directory. The cleanup receipt gives its
recovery recipe.

Visible city, ordinary onward input, Save/reload, normal Exit, paired full
host/alias/input observations and one awaited actual finish are all unproved.
The bounded useful finding is the retained main-loop instruction mapping,
the distinction between the closed Load popup and preexisting hidden parent,
and the tested caller-only tracing correction. A future task requires new
authority and a normal exact-grant qualification before a new original. It
must not reconnect to the preceding failed original or reuse this closed
grant.

I independently verified the final file-only custody: nine unique metadata
files, 325,776 bytes, matching before/after inventories, full normal raw
responses, all three archive chunks, packed SHA-256, gzip EOF and every
decoded/local file hash. These are stage and historical-import files; there
are no new guest frames.

Final physical verification covers all 366 exact current pins and the complete
recorded remote PID union 32997, 34175, 34422 and 36235. All are absent, all
seven locks are free, the task namespace and X1 paths are absent, and the
retained Root cache was reverified after the namespace move. Runtime and
source freeze are released. Root's exact local watcher and startup observer
PIDs are absent. They were detached; direct-parent join status is unavailable,
so no normal join is inferred. The owned local board observer was explicitly
terminated and awaited, with its intentional 143 recorded separately.

Host `bx_dn6y8tb7` is verified idle and retained by Root, with expiry
`2027-01-01T23:09:40.128Z`. No box was created by this worker; its created-box
ID and box-stop receipt are both null. No stop API was sent. The local failure
receipts, stage/amendment custody, final raw/spec proof copies and targeted
caller patches are retained under the run ID above. Git holds the production
source; the unchanged P0 artifacts and immutable fixture paths have explicit
hashes and recovery recipes. `result.json` is written last after publication.

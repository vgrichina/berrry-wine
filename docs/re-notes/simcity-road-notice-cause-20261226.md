# SimCity road notice: window-extra API defect

Run: `scratch/runs/P1-simcity-road-notice-cause-20261226/`.

The original SCWEDIT window declares 48 extra bytes. The emulator accepted
that declaration but supplied only 40. It also implemented Win16
SetWindowWord through a four-byte SetWindowLong store. Both defects are
proved independently by an authored NE regression through public USER
imports. The retained road gesture's final guest callbacks and notice text
were not recorded; the exact blank-body cause remains unknown.

Fix **517756d7e4982caa534b143f1b610243d852bd88** is published. A fresh
original run no longer raises the custom notice on the ordinary road/land
gesture. Two road tiles remain visible with the pointer away and survive
ordinary Save City and Load City. This establishes construction. Advancing
simulation remains unproved: status/date fields still show dashes after
explicitly selecting Fastest and waiting 30 seconds. The broader P1 is open.

This investigation implements Windows 98 guest API behavior so the original
game can construct roads. Disassembly and input analysis concern only the
emulated guest, never real-user capture or security research. Music is
excluded: the registered 43 nonmusic files and Music=No remain required;
SCWMUSIC.TSF is not read.

## Retained ordinary gesture

The predecessor is
[the valid-root handoff](simcity-valid-root-handoff-20261226.md). Its normal
save/reload/Quit/retirement succeeded. Construction and advancing simulation
were unproved. The 27248-byte save differed only at 3026/3027; their semantics
remain unknown and these bytes are not construction evidence.

`offline-analysis.json` pins the complete predecessor artifacts by path,
length and SHA-256. Its queue contains 140 complete atomic exchanges plus
the distinct final finish command 140 and successful quit acknowledgement.
There are 141 operator commands, 668 browser events and 43 host input log
records. The queue is complete; its contents do not include final Win16
callback parameters or notice state.

The retained geometry in `responses/033.json` identifies the upper road
button as HWND 65592, generation 56, rm_Button control 1002, and RIVER as
HWND 65589, generation 53, class SCWEDIT. These are historical identities
inside that closed process, not reusable handles or live-state assertions.
The initial lower-row click reached control 1004. The corrected upper-row
click at CSS (65,342) reached the road button, followed by a down/up pair
on RIVER at (160,330). The subsequent named screenshot
`upper-road-tool-land-attempt.png` shows the blank custom SimCity notice.
The input log stops at host routing; it does not prove execution of a
particular guest callback. No trace was armed in that run.

## Original executable and notice path

Registered original `installed/SCW.EXE` is 222784 bytes, SHA-256
`02eef7a455028ba15909da11679985a022e6ed6cca57cb97586ce47bff4d47a0`.
The executable's NE entry ordinals and segment offsets are decoded from
its own relocation chains, not inferred from a missing trace tail.

- SCW.EXE 16:0xdf6 initializes the WNDCLASS with NE entry 2 as its procedure;
  16:0xe26 sets cbWndExtra=0x30, then 16:0xe32 calls USER.57 RegisterClass.
  Original string resource 0x2355 is SCWEDIT (file offset 212054).
- Entry 2 resolves to segment 26:0x4ec. Its WM_CREATE path uses word fields
  through offset 0x2e. At 26:0x5ec..0x5f3 it calls USER.134
  SetWindowWord(hwnd,0x2c,0xffff): no pending notice.
- At drag completion, 26:0xd6b..0xd7e calls USER.133
  GetWindowWord(hwnd,0x2c), increments AX and skips the notice only when
  the original value was 0xffff. Otherwise it calls NE entry 0x3c (decimal
  60) with the returned value and attempts to restore the sentinel.
- Entry 60 is 15:0xc5e, the message-toolbox creation path. It selects a
  message by header identifier and creates the MsgToolbox UI; original
  string resource 0x2439 is MsgToolbox. This differs from RMTOOLS's fatal
  MessageBox path.
- The custom notice procedure, NE entry 18 at 44:0x14d2, initializes its
  message index to 0x7fff. WM_INITDIALOG supplies an index; WM_PAINT can
  skip text for the sentinel or a failed message read, and otherwise calls
  DrawText on the loaded text. The retained scope contains none of those
  actual values. No intended message text or blank-body branch is claimed.

The old source's 40-byte limit refuses offset 44 and reads zero. Therefore,
**if the recorded drag reaches this completion path**, the old API produces
notice request zero instead of the no-notice sentinel. This is a supported
static explanation for an unwanted notice; it does not establish which
painting branch made the observed body blank.

## API correction and regression

Window storage now preserves each registered class's declared extent for
the window's lifetime. Small declarations use the existing inline block;
larger declarations get their own zeroed heap allocation. Destruction frees
that block. Creation reports allocation failure before creation callbacks,
with the existing stack cleanup and surface/record retirement.

Win16 positive-index Get/SetWindowWord now use exact two-byte access. They
share backing bytes with LONG access, respect the complete scalar's bounds,
and preserve adjacent words. Negative handle/procedure fields retain their
existing Win16 bridge. The change does not enlarge tracing, output, memory
admission or safety caps, change guest progression, or patch game code.

`test/test-win16-window-extra.js` is discovered in the unit tier. It creates
an authored NE class declaring 48 bytes through public USER imports and
checks 17 contracts: adjacent words, sentinel44, final WORD46, WORD/LONG
agreement, independent windows, rejected partial accesses and new-window
zeroing. The corrected fixture reaches its rendezvous and balances its
Pascal stack on both modules. The retained published baseline fails 13
checks; the candidate passes all 17. The first fixture attempt mistakenly
read the code segment instead of data; its failure is retained separately.

The normal Node24 locked build passes. Focused creation/minmax, input-state,
retired-windowlong, inline-extra, unregister-class and union-gate tests pass.
The creation producer has its own anchored callback review. The five
metafile union-gate anchors move by exactly ten lines; that unrelated
function's body is byte-identical (`union-anchor-proof.json`). Initial
build failures at the review, region declaration, generated map and shifted
anchor gates remain recorded. No gate was bypassed or weakened.

Physical-build modules include the held foreign WIP and are explicitly
not original-game runtime authority. A separate current-Git input compile
with only the six owned source overlays records all actual source and
frontend reads, tail and compatibility module hashes, and Node identity.
All 175 actual compiler inputs were bound to published 517756d7e before
the original run. Tail module SHA-256 is
`cb16cc3bd87a289410f87656ad5f78efae51e241f9c87384a3396fe367de7644`
(2999014 bytes); compatibility module is
`f308c8a890df56b7005d30b9f75a58c223fa1d51d42d674c4411860aae16183b`
(3002094 bytes). The old cb/bb module proof remains historical.

## Original-run status

ROOT's distinct native/browser grant at 2026-12-27 00:24:37.549 UTC admits
this worker and its exact launcher. The fresh actual transport probe, all
seven inherited leases, actual current root selection, 15-guardian chain,
four raw-before-assert watchdog controls and two-model limit remain strict.
The 79 retained callers were hash-verified and rebound; the final pre-run
freeze contains 83 scripts. The source/module/media preflight verifies 43
registered nonmusic files. Threads OFF is selected through maintained UI
before ordinary Launch. No trace is armed.

The current geometry in `responses/033.json` identifies the road button
1002 and RIVER SCWEDIT. These are fresh observations, not reused handles.
The correct road-button click at CSS (65,342), followed by clear land
(160,330) held for 540 ms, produces `fixed-road-land-attempt.png` without
the old custom notice. This first screenshot alone does not establish a
built tile. After activating RIVER through its title and repeating the
ordinary road/land gesture at (180,345),
`fixed-active-river-road-attempt.png` shows two gray road tiles. Both remain
in `road-tiles-pointer-away.png` after the pointer moves to the File menu.
`ordinary-save-result.png` shows the readable RIVER saved acknowledgement;
`river-reloaded-roads.png` restores both tiles in the same locations.
This is the construction evidence, independent of unknown save metadata.

The supported ordinary route is: Launch with Music=No, Load City RIVER,
activate the RIVER edit window, choose the upper-right road tool, click
clear brown terrain, then File → Save City and File → Load City RIVER.
Coordinates above describe only this recorded viewport; re-observe geometry
in any later scope. Overlapping map surfaces and status dashes remain.

`ordinary-saved-river.cty` is the uniquely earned 27248-byte output, SHA-256
`6e30c76c71a6b9af41c0c48773b5a443671726840335fadc31622f4dda5e5d66`.
It is recoverable exactly from the base64 resident-file observation in
`responses/069.json`. It differs from this run's imported input in **67
bytes**, enumerated in `saved-city-diff.json`. Their field semantics remain
unknown; no advancement or construction is inferred from those bytes. The
prior scope's two changed bytes at 3026/3027 remain separately unknown.

The fresh queue has 103 complete atomic exchanges plus distinct finish
command 103; the browser records 104 commands including guarded final quit,
479 events and 27 host input records. `fresh-original-proof.json` pins the
complete records, current geometry, selected named screenshots and final
raw host/alias/input censuses. It does not reconstruct guest callback tails
or identify the old notice's text/painting branch.

Ordinary File → Exit → Yes produces ExitProcess code 0. Observation closes
before that final gesture. The actual `client.finish()` is awaited; client,
Chrome, desktop, native supervisor, launch and finite watchdog join normally.
Actual real TTY 65605 exits 0; explicit tool EOF is null because the tool
did not supply it. Whole pipes reach EOF and their gzip output is fsynced.
`terminal-closure-audit.json` finds **156 recorded PIDs absent**, all seven
leases simultaneously reacquired and released, 92 immutable Git reads and
44 locked-SRI dependency reads. The exact 18 held foreign files and binary
diff remain unchanged. The native owner removes its temporary workspace
after joins; there is no manual cleanup. The owned ancillary board watcher
also joins and is absent.

All 3780 recorded runtime fleet checks have at most two models. The runtime
resource guard has no trigger; minimum observed free disk is 6213681152 B
and available RAM 2913992704 B. No performance claim is made on this box.
Initial LIGHT preparation refusals (missing metadata, a default Git output
buffer, test CWD and a stale projected launcher) are retained and resolved
before allocation, with unchanged runtime predicates. No duplicate FULL is
performed for ignored caller bindings or this report-only closeout.

The prior 18000-word overflow, missing tail, failed scopes and rejected
guardian-role grants remain immutable. The API mismatch and persistent
construction are proved; the original blank-body painting branch and
advancing simulation remain explicitly unknown. This bounded cause-and-fix
task ends here; it does not claim whole-P1 acceptance.

No test box was created: box ID, state, expiry and stop receipt are null.

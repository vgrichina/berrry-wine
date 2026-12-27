# SimCity road notice: window-extra API defect

Run: `scratch/runs/P1-simcity-road-notice-cause-20261226/`.

The original SCWEDIT window declares 48 extra bytes. The emulator accepted
that declaration but supplied only 40. It also implemented Win16
SetWindowWord through a four-byte SetWindowLong store. Both defects are
proved independently by an authored NE regression through public USER
imports. The retained road gesture's final guest callbacks and notice text
were not recorded; the exact blank-body cause remains unknown.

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
Publication must bind those exact reads to the resulting main commit before
any original construction run. The old cb/bb module proof remains historical.

## Original-run status

Fresh original construction run and its distinct ROOT native/browser grant
are pending. No new construction, simulation, save/reload or game-exit
claim is made here yet. The prior 18000-word overflow, missing tail, failed
scopes and rejected guardian-role grants remain immutable. Current175
input proof and the 15-guardian-chain controls must be re-established for
the changed production module before the fresh run.

No test box was created: box ID, state, expiry and stop receipt are null.

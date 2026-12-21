# Win16 USER.61 ScrollWindow signed deltas (10580, 2026-12-20)

Guest emulator API correctness only; no real input or security work. Explicit
ADOPT ALL34 released POINT10568 FINAL10:18:12 preceded production edits.
SPARSE10576's client-screen fixtures/note, apps20, Help, offline, CAPS,
native cleanup and other repairs remain unadopted and unmodified.

## Primary contract and scope

Microsoft [Windows 3.0 SDK ScrollWindow](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#scrollwindow)
defines XAmount/YAmount as int; [volume 2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. ScrollWindow is void. NULL lpRect scrolls the whole
client area and offsets child positions and prior damage. Non-NULL lpRect
leaves children and prior damage in place. lpClipRect restricts device bits.
No Windows VM or Wine reference run was used; pending Windows/CHIPEDIT requests
were not repeated. AX=1 is retained emulator ABI policy, never a new BOOL claim.

Only USER.61's two delta conversions change win16_coord to win16_short.
No ScrollWindowEx/backend, rectangle translation, NULL-versus-empty, clipping,
rendering/damage/admission, handles/lifetimes, return ABI or creation-helper
change. Reversing exactly those two lines recovers adopted09e SHA256
63397e05a4350ceb45e7da0f81941077f90751dd47f2a4fa783112c8933d0e7b.
Final09e SHA256 aa6f19e9deb7e24e397a504af558545f2d5497f3f983eeb3b80ab3cbbcf9931c.
Inherited DDA44 frame/review, MDI slot, RECT getter and POINT mappings survive
byte-for-byte in that reverse comparison.

## Before-edit public proof

Actual full current-source RAM modules before production editing:
normal70eb41f95caf4a0a339ac2f9f78d18bdce99f1667416cbd7611e6b3a356d645b;
compat388abe778c8b53d52aabdff98a5f4de8680e678f7d158b7bcdcc055ab92bf4f2.
The authored NE imports USER.61 through real relocated far Pascal calls.
Public CreateWindow, SetWindowPos and GetWindowRect establish a hidden16x12
parent at10,10 and child6x4 at client10,10 / screen20,20. Ordinary negative,
positive, reverse and zero controls pass first in EACH mode.

Separate delta(-32768,0) and (0,-32768) then fail BOTH modes: child stays at
client10,10 instead of literal[-32758,10] / [10,-32758]. GetWindowRect stays
[20,20,26,24] instead of [-32748,20,-32742,24] / [20,-32748,26,-32744].
Public MapWindowPoints independently observes the actual child origin.
All inputs, client results and screen endpoints fit signed16. No argument
observer or test-only export is the primary oracle. No unsigned low-WORD
alias is claimed as proof of signed widening.

## Regression and actual checks

New discovered unit test: test/test-win16-scrollwindow-delta-signed.js.
BOTH final modes pass245 public calls /45 scrolls: literal negative/positive,
MIN/MAX, zero, axes, representable reverse/composition, fixed parent geometry,
NULL versus explicit empty/nonempty scroll RECT, NULL/finite/empty clip,
far RECT offsets0/odd/last-full and real KERNEL15/17 allocated selector,
input/output perimeter guards, full general-register and six-selector canaries,
exact14-byte Pascal arguments, far return and caller ESP/stack guards.
Every guest call has a finite32x32 dispatch budget; no game or huge raster.
Creation CW_USEDEFAULT retains the existing queried default geometry.

Final canonical RAM modules:
normalcc9916c46a20abe6425979267d21bd7737491fb548f9f1687cc4c11443b04a5b;
compatab81abacaa01b456a79676bf2ebd26f9717347bb5c7cec0ac3b77dcc4a0a82bd.
Each conversion reverted independently in EACH mode: all4 faults pass ordinary
controls then fail the intended minimum-axis public GetWindowRect bytes.
Expected x148014001a801800 / y140014801a001880; actual140014001a001800.

ALL16 adopted public NE suites and mixed Win32/Win16 message-time checks pass
BOTH final modules with unchanged assertions. Read-only legacy Win16 range48/48
and Win32 range201/201 pass BOTH. Actual supplied-module child/damage neighbors
pass BOTH: NULL ScrollWindow66cases, exact ScrollWindow74cases,
ScrollWindowEx children8cases/192checks, exact exposure1344cases, update outputs,
RECTcopy8checks, callback actual PE/NE/process/thread-slot retirement/reuse,
and current-position shared29calls/4readbacks. Fresh child processes verify
at least one actual candidate-module read/compile supply and print its SHA256.
The RECTcopy fixture's uncalled publicFlags function gets no execution credit.
Prior10552 SubtractRect timeout remains UNKNOWN; no unchanged retry.

Census497, callback producer mutation/review-chain refusal controls,
manifest162/fragments/logicalAND/handlerESP/stubs, noPython, scratchdeps,
syntax, scoped whitespace and test-tier/timeout manifest3855 pass.
The new test is actually discovered as unit; no assertion weakening.

## Resource, evidence and publication limits

Known below1.5GB floor: RAM-focused/tiny text only; no capacity poll, fullbuild,
game/media, run allocation, cleanup, source view, persistent module or
reservation6531-6848 change. Focused runs use installed Node20.20.2 with
experimental return_call. Required Node24 WINE_SKIP_COMBINED_WAT=1 locked
tools/build.sh is UNRUN; no build/commit/pull/push result is fabricated.
ALL36 owned/adopted files remain UNCOMMITTED WIP. Required build/focused checks
must precede explicit-path commit and strictSSH pull --no-rebase --no-edit
origin main then push when safe. Fullbuild-publication UNRUN.

Conditional scratch/runs/win16-scrollwindow-delta-signed-10580-20261220/result.json
is not allocated or fabricated. Exact owned09e Git binary diff, both new-file
patches and all36 hashes are retained in the session; inherited33 files use
POINT10568/10560/10552/10532/10520/10516/10504 recovery chain. Git base
aec78a900e4a098c8d1aff74d17742e124d7c2e9. No persistent module/binary diff.
Originals/holds/donors/recovery/UT proofs remain intact. No Python/Wine,
workers/boxes/CPU levers/deployment/DESKTOP_APPS. Box ID/state/expiry/stop
receipt:null. No automatic review rejection occurred. Final actual checks,
Telegram receipt and ownership release are recorded below.

Extra legacy timer-lifetime neighbor FAILS before actual candidate supply:
test-window-timer-retirement.js first runs unchanged
test-win16-window-timer-lifetime.cjs; all9 extraction cases fail compilation
because menu_remove_item expects1 argument but receives4. Actual module
supplies0; no runtime/candidate credit, no scope adoption or assertion edits.
The failed process exited; no unchanged retry. This is separate from the
passing actual-candidate callback PE/NE/thread retirement/reuse checks.

Final extra checks: actual current-source instrumented Win16 deferred
far/nested/busy transactions and Win32 atomic HDWP lifecycle pass BOTH modes.
Explicitly awaited GDI.70 exported run completes all4 receiver/stop cases at
actual TIDs1 and16 in BOTH modes; no GDI330 or TIDs2..15 claim.
ALL33 inherited nonproduction hashes were compared with adoption and match.
Conditional run/result were verified absent. All focused subprocesses exited
and emulator-slot locks released; no own watcher, endpoint, temporary file,
persistent module or box remains. Initial/final-read Telegram inbox empty.

Telegram sendMessage API accepted completion message6910; owner read status
UNKNOWN. Exact final session archive is decoded/readback verified and contains
current09e HEAD-relative binary Git diff, both new-file patches and all36
hashes; inherited recovery chain remains necessary. No full foreign-module
recovery archive or result.json is claimed. Ownership is released on the
append-only board; this single-task worker stops within25minutes.

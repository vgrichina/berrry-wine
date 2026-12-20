# Win16 USER84 DrawIcon signed coordinates

Task10616, 2026-12-20. Guest emulator rendering API correctness only. Explicit
ADOPT ALL38 released10592 FINAL10:37:20 preceded production edits. All other
WIP, including Speedy10612/apps26, remains unadopted. InflateMIN inversion
UNRESOLVED and prior SubtractRect timeout UNKNOWN remain parked without retry.
Read CLAUDE, rendering/memory/messages/build/concepts/workflow guidance, icon
implementation and tests, adopted DC/POINT notes, and actual nested DDA44
continuation note and callback review. The inherited DDA frame/review is intact.

Microsoft's [Windows3 SDK DrawIcon](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#drawicon)
defines signed int logical X/Y, DC mapping, and requires MM_TEXT and LoadIcon.
[SetViewportOrg](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setviewportorg)
maps the window origin to the viewport origin. MM_TEXT maps one logical unit
to one pixel. There is no DrawIcon CW_USEDEFAULT sentinel. The SDK describes
a BOOL; this change deliberately preserves the existing Win16 wrapper AX=1
policy even for invalid handles, without claiming native return equivalence.

## Actual RED before own edit

The new discovered unit test `test/test-win16-drawicon-signed.js` authors a
small NE with real relocated USER84/174/457 and GDI imports. Its two NE
resources are a 32px group/icon: constant BGR 0x224466, zero AND mask, no
transparency or palette ambiguity. The real public LoadIcon loads it. Public
CreateCompatibleDC/CreateDIBSection/SelectObject create a 48x48 top-down32bpp
surface. The test reads the actual DIB bits through the far pointer returned
by CreateDIBSection. There is no host pixel oracle, substituted drawing import,
extra Wasm export, argument-capture proxy, guest code patch, or game asset.

Public GetMapMode/GetWindowOrg/GetViewportOrg/GetDCOrg establish MM_TEXT,
window(0,0), initial viewport(0,0), and physical DC origin(0,0). Ordinary
DrawIcon(3,2) draws1024 exact pixels. DrawIcon(-3,-2) draws870 exact pixels,
including surface clipping. Both positive controls passed before every RED.
Separate fresh source runs BEFORE own production edit failed:

| logical X,Y | viewport | device upper-left | first failed actual pixel |
| --- | --- | --- | --- |
| -32768,2 | 32767,0 | -1,2 | (0,2): background, expected icon |
| 2,-32768 | 0,32767 | 2,-1 | (2,0): background, expected icon |

Each expected partial rectangle has31x32=992 pixels. Input origin and mapped
geometry fit signed16; no huge surface or arithmetic wrap is involved. These
are pixel failures after valid rendering, not setup failure or unsigned-WORD
argument-transport evidence. Primary SDK was inspected before the edit.

## Change and checks

ONLY the two conversion call targets in `$win16_DrawIcon` change from
`win16_coord` to `win16_short`. Reversing them restores exact adopted source
SHA256 `aa6f19e9deb7e24e397a504af558545f2d5497f3f983eeb3b80ab3cbbcf9931c`.
Global helper, creation, renderer, DC origins, clipping, masks, palette,
icon lifetime and return ABI remain unchanged. No inherited assertion changes.

Both full current-source RAM modules compiled with Node24.18.1 pass the new
suite:132 public calls,16 draws,36864 exact pixel checks per mode. Full
nonresult registers, six selectors, unchanged Pascal words, ESP, far return,
stack guards, public viewport queries and restoration are checked. Ordinary
positive/negative/zero, both mapped minima, fully clipped maxima/minimum,
loaded-icon DestroyIcon retention and invalid icons are covered. Maximum
origins are representable; fully clipped cases make no native16bit wrapping
claim. Individual RAM-only X and Y reverts fail the intended minimum pixel
check after ordinary controls in BOTH modes (four semantic failures).

Modules normal `9e148fd19134da6e4726589a4c768c4e423569b37eb57d8c6a0be0bdf2a47fa0`;
compat `0064a303d96332432973373a6f9438b20289515d20f494eb82508fb038c5557b`.
Fixture SHA256 `03cdd7dec6787f777d11f372d0c621f67cfc4482225e6dc92316fb282449eceb`.
All18 adopted NE suites and mixed Win32/Win16 message time pass BOTH actual
module hashes. Some inherited argv diagnostics label the wrapper, not the
module mode; the module hashes above identify the actual mode.

A separate newly authored private-retirement expectation failed: public
Win16 CreateIcon interns a bitmap wrapper and DestroyIcon currently retains
it. The new test records existing retention, not private-retirement success.
This is a fixture capability/lifetime limitation, not a signed-coordinate RED.
No lifetime repair is included. Real private retired-handle pixel controls
are supplied by the existing Win32 DrawIcon-result suite; existing Win16
DestroyIcon private/shared controls exercise its maintained internal fixture.
Neither is claimed as public NE private-retirement rendering proof.

## Resource/publication limits

Known below1.5GB floor: RAM-focused/tiny text only. No capacity poll, run
allocation, persistent module, source view, full build, cleanup, game/media,
reservation6531-6848 edit, Wine, Python, workers, boxes, CPU levers, deployment
or DESKTOP_APPS. Required Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh
and publication are UNRUN. No commit/pull/push; ALL40 remain uncommitted WIP.
Conditional scratch/runs/win16-drawicon-signed-10616-20261220/result.json is
not allocated; session contains checks and exact recovery patch. Originals,
holds, donors, recovery, UT proofs and pending Windows CHIP/EDIT requests are
preserved. Box ID/state/expiry/stop receipt:null. No automatic review rejection.

Final additions: public CreateRectRgn/SelectClipRgn/GetClipBox establish exact
clip[5,4,25,26]; an actual DrawIcon checks all440 visible pixels and every
background pixel. Public CreateIcon's separate bitmap-backed rendering also
passes mapped minimum X and Y (992 pixels each). Restoring NULL clip retains
existing return1; an initially guessed return2 was corrected after observation,
without changing pixel checks or any inherited test. This is no native
SelectClipRgn parity claim.

Existing DrawIcon-result unchanged runtime passes BOTH exact canonical RAM
modules:8 cases,3514 calls,18432 pixel checks,600 lifetimes, actual invalid/
retired private icons, invalid/retired DCs and saved state. Legacy private
wrapper extra-export branch was absent (legacyCases0), not claimed exercised.
Existing Win16 DestroyIcon shared/private original assertions pass BOTH with
its unchanged extraWat compiled in RAM. DC origin whole mapping main passes
BOTH:179cases/10991checks, TIDs1..16 in two receiving processes, cross-process
output7 and thread rejoin2, all closed. Its full child-process fault suite was
not run. Final callback lifecycle main was explicitly instrumented only to
await its existing promise, and passes BOTH actual current modules with exactly
one hash-identified RAM module read per mode; real PE/NE/process/thread-slot
retirement/reuse assertions are unchanged. Earlier asynchronous convenience
execution is superseded by this final awaited proof.

Fragment162/logicalAND/handlerESP/stubs, callback census producer mutations
and review-chain refusal controls, noPython, scratchdeps, syntax, scoped
whitespace and tier discovery PASS. Unit collector discovers the new .js test
(3860 total files). No inherited test or callback review changed.

Final Telegram completion sendMessage API accepted message6918; read status
UNKNOWN; pending inbox empty. An initial local command incorrectly combined
--consumer without an inbox reply id and was rejected before network delivery;
the documented milestone-send form then succeeded. No automatic review rejection.
All focused processes exited, with emulator locks released; no owned endpoint,
watcher, temporary file, persistent module or box remains. Conditional run and
result.json paths are verified absent. Final Git base is
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Session recovery includes complete
HEAD-relative09e binary diff, both new-file patches and all40 path hashes;
37 inherited nonproduction files remain unchanged, with inherited recovery in
10592/10580/10568 and earlier recorded chains. Ownership release is appended
to the board; worker stops within25minutes.

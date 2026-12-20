# WinTrek GDI.28 RoundRect and ordinary navigation — 2026-12-20

Evidence: `scratch/runs/wintrek-roundrect-10184-20261220/`.
Guest GDI, input, Pascal frames and original images were used solely for Windows
98 emulator compatibility. No Wine, game patch, forced state, download, worker,
benchmark box or deployment was used.

## Contract and implementation

Microsoft's [Windows 3.0 SDK RoundRect reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#roundrect)
specifies an HDC followed by six signed integer coordinates/dimensions, selected
pen and brush, logical units, a BOOL result and unchanged current position.
The SDK's calling convention and [Microsoft C 6.0 Advanced Programming Techniques,
section 12.8](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
establish left-to-right Pascal WORD arguments, callee cleanup, a four-byte far
return address and AX for short results. These are documented contracts, not
Windows VM measurements.

`win16_RoundRect` reads HDC at SP+16 and X1/Y1/X2/Y2/corner-width/corner-height
at SP+14/+12/+10/+8/+6/+4. It maps HDC and sign-extends each coordinate before
opening the existing seven-argument call32 frame. The final two arguments go
at native ESP+24/+28, as required by the existing API452 `handle_RoundRect`.
That handler owns pen, brush, clipping, ROP, transform and path behavior. The
adapter closes the bridge, narrows BOOL to AX and removes fourteen argument
bytes plus the far return. It adds no drawing algorithm or callback boundary.

The GDI ordinal switch accepts 28; the existing name table and a narrow static
name route accept ROUNDRECT, including KERNEL.GetProcAddress. The new twelve-byte
name entry fits the existing 672-byte region. No region declaration, generated
map, Win32 API table or generator changes are needed. Appending the adapter
keeps all five GDI union sites at their original lines; no anchor edits or type
changes are needed. The required full build passes every gate.

RIVAL10180 explicitly released the shared source/build/module/Git/runtime lease
at 00:21:43 UTC; shared source writes began only after that handoff. Its SetupX
contract investigation and all foreign WIP remain intact.

## Regression evidence

`test/test-win16-roundrect.js` is discovered in the unit tier and generates its
own NE and PE images, with no tracked binaries, scratch dependencies, extra
Wasm exports or production-source replacement. The NE uses real loader-relocated
far imports; the PE resolves GDI32 exports publicly and calls through x86
stdcall frames. Every pixel of a 32x32 bitmap is compared with native RoundRect.

The final new test passes **51 cases per canonical normal/compat module**:
seventeen cases through ordinal GDI.28, a static named import and the actual
GetProcAddress far result. Cases cover real selected pen/brush, negative
coordinates and corner dimensions, zero/large corners, reversed/empty bounds,
NULL/default brush, default/NULL pen, intersection/exclusion clipping,
viewport/window origins, XOR/NOP ROP2, NULL and invalid-small DCs. Independently
specified interior, perimeter and excluded corner pixels prevent an equal-no-op
or rectangular approximation from satisfying the normal drawing case.

The test checks the full Pascal frame and its return CS:IP, exact restored SP,
upper/lower guards, all preserved 32-bit registers, CX/DX, flags, selectors,
immutable argument sources, BOOL narrowing and unchanged current position.
PUSHF after return overwrites the first argument's old stack slot; that exact
write is included in the expected frame. It also checks guarded DIB pointer
output and public object/DC cleanup.

Both original shipped modules failed at GDI.28 before the source change.
`baseline-red.json` additionally records same-current-input RAM compilations
with only the two owned source files restored to their pre-change HEAD, proving
module 3/ordinal 28 RED in normal and compatibility modes. Installed production
modules are GREEN; RAM candidates are supplementary evidence.

`focused-results.json` records twenty-two passing executions: the new test,
Win16 rectangle bridges, MDI creation/default child/frame/system accelerators,
queue status, null-message dispatch, native RoundRect NULL-brush, geometry and
path neighbors. Tests accepting WINE_TEST_WASM use both canonical modules;
legacy native/seam neighbors compile their default normal source module and
were rerun under each launcher setting, not independently proven compat builds.

One additional RAM-only exploratory case at bounding coordinates
[-32768,-32768,-32760,-32760] did not finish promptly and was terminated with
SIGTERM. Its partial log is `ram-green-2.log`; it is not counted as GREEN and
no native bug is claimed or repaired. The retained suite exercises ordinary
negative coordinates and signed negative corner dimensions. This limit does
not affect the successful original-game process below.

## One ordinary original run

The complete original five-file package remains at
`test/binaries/candidates/wintrek-original-100/`; `package-hashes.json` records
its paths, lengths and SHA-256 without copying binaries. The prior 10176
held-open-stdin controller was reused with the new run path. Native supervision,
finite watchdog deadlines, the build lock and one emulator slot held throughout.
The initial controller preflight rejected an evidence file named package.json
whose JSON root was an array; it was renamed before any game process spawned.
There was exactly one original WinTrek process, PID 2745063.

The ordinary File/New and briefing click route now passes the previous GDI28
failure at batch 1180. At batch 1310 real Status, Messages, Short Range Scan
and Controls artwork is present (`game-children.png`); all eleven MDI children
and eight controls exist. Some stale overlapping artwork/digit artifacts remain,
so this does not establish complete visual parity.

Ordinary SRS and NAV button clicks open the corresponding views. Increasing
impulse and executing first reports **All Stop at Sector 3,1** (`executed.png`,
batch 2610). Returning to NAV, clicking the compass toward 90 degrees, increasing
impulse again and executing reports **All Stop at Sector 5,1**
(`impulse-after.png`, batch 3260), with Impulse Engines Engaged messages. The
retained before/after screenshots and input-dispatch log establish a real
player-command/world-position consequence, beyond merely showing windows.

File/Exit at batch 3290 displays the guest Save Game prompt. Clicking its
ordinary No button produces **[Exit] code=0**, ending at batch 3446. The
supervisor receipt records exit 0, no signal, no termination request and no
leaked process. Guest Quit is therefore observed, distinct from supervisor
retirement. No endpoint was contacted after closure. Canonical module hashes
and all 163 source-input hashes match the successful build at launch/completion.
No next API blocker was encountered along this route.

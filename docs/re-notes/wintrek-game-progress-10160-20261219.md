# WinTrek: USER334 passes; native MDI creation returns no children — 2026-12-19

Evidence: `scratch/runs/wintrek-game-progress-10160-20261219/`.
Guest input, queue and API inspection was solely Windows 98 emulator
compatibility work. No Wine, forced dialog/state bypass, guest patch, download,
real-user capture, module copy, VFS export or snapshot was used.

## One fresh original run

After RIVAL10156's explicit final release at 23:21:54 UTC, this worker used its
passing ordinary full-build receipt and current canonical modules in place:

- normal: `4e97b935e544327e751d9fe2346d045c78a097970a3e57a4fdfe4c51f827f2e6`
- compatibility: `3ed77865f4a4d78d9584808b07d016417bb376e8d07858586ff7384fc769623d`

All 163 compiler-input hashes matched current source. `launch.json` retains
those hashes, the exact HEAD/command and the one disk/RAM admission reading;
`runtime-diff.patch` retains the seven foreign production-source differences.
The immutable read window held the build lock and weighted emulator slots 2/3.
No shared source, generated manifest or canonical module was changed.

The complete five-file original package ran in place. A run-local driver kept
the native child's ordinary control stdin open throughout the run. Boot 50,
File (20,32), step 10, New (40,53), step 1100, Continue (320,240), step 150
reached batch 1310. Reviewed captures show Star Fleet Command before Continue,
then the original startup artwork again. File still had Save, Save As and End
Game disabled. This establishes passage beyond USER334, **not gameplay**.

A second ordinary File/New/Continue sequence in the same live run, with the
maintained `set-win16-trace` input action, exposed eleven WM_MDICREATE requests.
The first logged USER111 call returns to linear `00120858`, with
client HWND16 `0123` and an MDICREATESTRUCT far pointer `00bf:82fc`. WinTrek's
client subclass forwards it through USER122 CallWindowProc to the saved native
MDICLIENT procedure `00c7:fe21`, returning to linear `00100cd2`.
That call returns DX:AX zero. The other ten creation requests also return zero;
there are no game child windows, and later ShowWindow calls receive HWND zero.
These are observed runtime selectors, not fixed region bases.

The ordinary File menu was opened at batch 1451; clicking its actual Exit row
(40,171) at batch 1461 produced `[Exit] code=0` and 1462 total batches. The
native scope exited zero with `terminationCause:null`, `terminated:null` and
`leaked:false`. No runner quit command or supervisor stop was requested. This
is guest File/Exit, with no player-world consequence established. Both module
hashes were unchanged afterward. The capped native log retains the causal MDI
trace but fills before Exit; `terminal-observation.json` explicitly identifies
the final PTY observation and the independently retained supervisor receipt.

## Primary contract and authored public NE reproduction

Microsoft's [Windows 3.0 SDK WM_MDICREATE contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#wm_mdicreate)
specifies an MDICREATESTRUCT pointer, creation of a real MDI child, and its
identifier in the low return word with a zero high word. WM_CREATE receives a
CREATESTRUCT whose lpCreateParams points to that MDICREATESTRUCT. The SDK also
specifies the standard MDI child style additions and activation behavior.

`mdi-red.cjs` builds an authored NE executable with real USER relocations. It
registers an application class, creates an actual frame and native MDICLIENT,
then submits a complete guarded MDICREATESTRUCT16 through either USER111
SendMessage or USER135 GetWindowLong plus USER122 CallWindowProc. Neither test
reads game data or forces guest state. In both normal and compatibility modes,
both routes return child zero, IsWindow zero and no child WM_CREATE. Actual
frame/client creation, Pascal SP cleanup and structure-boundary guards pass.
Each corrected test process exits 1 on the required child-creation assertion;
all native receipts report no leaks and no supervisor termination. Initial
runs had a fixture WM_NCCREATE branch-displacement mistake; it was corrected
before both authoritative `red-*-corrected.log` runs, which reproduce the same
failure. The earlier runs remain separately labelled evidence.

The production cause is the native branch of `win16_CallWindowProc`, which
calls `control_wndproc_dispatch` directly. Its MDICLIENT procedure has no
WM_MDICREATE creation transaction. The native `win16_SendMessage` path also
uses the synchronous generic sender instead of the Win32 API handler's
special creation path. Existing `win16_ctrl_lparam32` does not marshal this
MDICREATESTRUCT16. Passing its packed far pointer or its narrow layout into
the Win32 handler would be incorrect. The ordinary Win16 CreateWindow path
also supplies zero as WM_CREATE lParam, so simply synthesizing its argument
frame would omit the documented CREATESTRUCT chain.

No production repair was completed or published. A correct adapter still
needs the narrow structure and handle conversions, synchronous creation and
activation callbacks, and creation rejection/lifetime handling. No fake child,
generic success result, suppressed error or partial production adapter was
installed. The failing reproducer stays in the ignored run rather than the
passing tracked suite. The source and uncreated tracked-test ownership claims
were released without edits; canonical leases were handed to RIVAL10164 at
23:27:23 UTC. This note records an **unresolved compatibility blocker**.

Reproduce the corrected public failure with Node24 and the recorded module:
`node scratch/runs/wintrek-game-progress-10160-20261219/mdi-red.cjs build/wine-assembly.wasm`
(or the compatibility module), using the ordinary native supervisor and
available weighted locks. Module recovery is the recorded Git HEAD plus the
retained binary diff and compiler-input hashes, followed by the normal build;
no duplicate module was retained.

No worker, benchmark box, desktop app or deployment was created. Box ID,
state, expiry and stop receipt are null. Foreign WIP, manifests, holds, donors,
8UT proof, original media, archives, maps and recovery helpers were preserved.

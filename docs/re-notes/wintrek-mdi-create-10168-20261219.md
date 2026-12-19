# WinTrek: real Win16 MDI creation; next USER.447 — 2026-12-19

Evidence: `scratch/runs/wintrek-mdi-create-10168-20261219/`.
Guest windows, structures, callbacks, input and original-binary inspection were
solely Windows 98 emulator compatibility engineering. No Wine, guest patch,
forced state, download, media export, module copy or new controller framework
was used. This is a bounded compatibility repair, not a gameplay claim.

## Contract and implementation

Microsoft's [Windows 3.0 SDK WM_MDICREATE contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#wm_mdicreate)
specifies a real child HWND in the low return word, zero high word, standard MDI
child styles and an original MDICREATESTRUCT pointer reached through
WM_CREATE's CREATESTRUCT.lpCreateParams. The [SDK structure reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines far class/title pointers, WORD owner/coordinates, DWORD style and opaque
lParam: 26 bytes, distinct from the 32-bit structure. Win16 CW_USEDEFAULT is
0x8000; existing coordinate conversion supplies the shared allocator's default
sentinel. CREATESTRUCT16 is 34 bytes. No Win32 pointer or handle is exposed in
those narrow fields.

`src/09e-win16-api.wat` now intercepts WM_MDICREATE at native SendMessage,
saved-native CallWindowProc and builtin-class procedure entry. A real guest
subclass still receives the message and may forward it to its saved native
procedure. The adapter verifies the registered class, converts the packed
arguments and invokes the existing CreateWindowEx allocator/class/window-tree/
renderer machinery. As in existing Win16 CreateWindow, it unwinds the generic
32-bit callback setup and replaces it with synchronous far Pascal callbacks.
The real MDICLIENT CLIENTCREATESTRUCT is widened from two WORDs before native
client creation, then its temporary eight-byte buffer is released.

The adapter preserves the caller's original far MDICREATESTRUCT pointer and
uses one retained CREATESTRUCT16 for WM_NCCREATE and WM_CREATE. Rejection,
self-destruction, initial size, Window-menu publication and activation happen
before the original message returns. Failed NCCREATE receives NCDESTROY without
an automatic DESTROY; explicit DestroyWindow called by the application during
NCCREATE retains ordinary destruction semantics. Failed CREATE receives the
normal destruction walk. No failed or retired child is returned. Accepted
children receive actual command IDs and the existing far activation/focus
transaction. WM_MDIGETACTIVE returns a narrow HWND and its Win16 high-word flag.
WM_MDIDESTROY widens its child HWND and uses the existing synchronous destruction
walk; ordinary and MDI destruction retire the menu entry and active reference,
activating a surviving sibling when appropriate.

## Callback ownership inventory

The new selectors FF70/FF6C are guest continuations, not host callbacks. The
ordinary six-byte return record remains beneath an invocation-owned 64-byte
frame: CREATESTRUCT16[34], child[4], client[4], phase[2], child generation[8],
client generation[8], reserved[4]. The original MDI structure belongs to the
synchronous caller and remains live until its message returns. Each far phase
advances before guest entry, re-resolves the current procedure and validates
both generations plus the parent relationship after reentry. Ordinary nested
CreateWindow uses its own stack record. Guest yields retain these records.

The hook continuation releases its separate ten-byte CWP scratch exactly once.
Failure teardown keeps the creation frame until destruction returns. The
existing destruction frame grows from 28 to 32 bytes to carry root-only
NCCREATE rejection policy; all normal/modal callers initialize that field to
zero. Activation uses the existing sixteen-byte continuation and focus path.
MDI destruction adds a normal zero-result return record, with no new phase.
No host-retained callback, timer, Worker, invocation-boundary admission or
ownership exemption was introduced. The callback review JSON records this
lifetime analysis for the changed dispatch producer; the census passes all
494 producers. Five GDI union-site line anchors moved; their types and checks
are unchanged. General invocation ownership is not claimed complete.

## Tests and build

The authoritative corrected `10160/mdi-red.cjs` was run before the repair on
both actual canonical modules: both public routes returned no child. The
superseded fixture's NCCREATE branch-displacement mistake is not baseline
proof. On the final modules, that same corrected fixture passes both routes
in both normal and compatibility modes.

New tracked `test/test-win16-mdi-create.js` is independent of scratch and game
media, and is discovered in the default unit tier. Thirty authored public NE
cases per module exercise direct SendMessage, GetWindowLong/CallWindowProc,
and real subclass forwarding. Assertions cover actual frame/client/registered
child class, live narrow HWND and parent, NCCREATE/CREATE payload and order,
same retained structure, nested synchronous LONG return, nested ordinary child
creation, full EBX/ESI/EDI and BP/ES/DS preservation, Pascal cleanup, boundary
guards, explicit/default coordinates, nondefault style and opaque lParam,
unknown class, rejected NCCREATE/CREATE, destruction during either creation
callback, ordinary/MDI destruction, menu IDs/removal and sibling activation.
The initial expanded test was RED against the baseline. Additional MDI
lifecycle cases were RED before their final narrow-handle/destruction adapter.
All thirty pass on both final modules.

`build-4.log` records the required final
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh` passing
all gates. `final-focused-results.json` records twelve passing final processes:
new MDI creation, existing MDI system accelerators, queue status, null Dispatch,
MCI send-string and the corrected reproducer on both modules. Existing shared
MDI defaults, Win16 window-position defaults and modal-timer routing also pass.

Additional older checks did not pass and are not represented as green:
modal-destroy-notify fails before instantiation because its host context lacks
`kernelHandleInformation`; getmessage-filter's extraction lacks
`win16_metafile_stream`; window-timer-retirement's companion extraction still
stubs `menu_remove_item` with one argument although production takes four.
The destruction-notify test traps in its existing self-destruction case; a
run-local baseline comparison replacing only 09e with unchanged HEAD reproduces
the same trap/function chain (`baseline-destroy-final.log`). None of these
fixtures or their gates was weakened or edited. Early supervisor CLI validation
and baseline-comparison buffer errors are retained separately; they launched
no game and are not test results. Build attempts 1/2 exposed the required
callback review and shifted union anchors; builds 3/4 pass.

## One ordinary original run and precise next blocker

After RIVAL10164 explicitly released all canonical leases, the original
five-file `test/binaries/candidates/wintrek-original-100/` package ran once,
in place. The run held the build lock and weighted emulator slots 2/3. Its
run-local ordinary driver derives from 10160 and keeps the child's control
stdin open. All 163 source input hashes matched at launch; launch.json records
HEAD, module hashes, exact command and disk/RAM admission. It used the passing
build-3 modules, before the final WM_MDIDESTROY lifecycle addition. The final
modules were tested by the public fixtures; a second original run was not
performed. Both original-run module hashes were unchanged at process exit.

Ordinary boot 50, File/New, step 1100 and Continue reached batch 1166. The
original now allocates HWND32 0x10005, narrow 0x012c, titled **Short Range Scan**,
style 0x66cf0000, position 250,5, size 319x258, child ID 500. Its actual guest
WM_NCCREATE callback receives CS16 at 00bf:829a whose lpCreateParams is the
original 00bf:82fc MDI structure. This is real allocator/callback progress
beyond the previous eleven zero returns. Child creation has not yet completed:
the guest forwards its NCCREATE default to **USER.447 DefMDIChildProc**, which
is unimplemented. It traps at batch 1166, far return 0047:026f (linear 0017026f).
The native receipt records exit 1, no supervisor termination and `leaked:false`.
This failed process scope is closed; no stale controls were sent afterward.

The [primary SDK DefMDIChildProc contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#defmdichildproc)
requires message-specific default processing plus MDI activation, sizing and
menu behavior. A generic TRUE or suppressed default callback would not satisfy
that contract. USER447 remains the precise next compatibility task. The game
has not completed its game-window set or demonstrated a player/world
consequence. There was no normal File/Quit in this failed run; supervisor
cleanup is not credited as guest quit. The previously earned 10160 File/Exit
remains a separate historical result.

## Recovery and scope

The final build receipt, source-input hashes, owned binary diff/new-file patches,
Git publication receipt and original package hashes are retained in the run.
Recover from the published commit plus the retained runtime foreign-WIP diff,
then run the ordinary build; no source-tree snapshot or duplicate module was
retained. Original-run and final-build module identities remain distinct in
the receipts. Evidence is ignored and not committed.

No worker, benchmark box, desktop app or deployment was created. Box ID, state,
expiry and stop receipt are null. Foreign WIP, manifests, holds, donors, 8UT
proof, all current private original generations, archives, maps and recovery
helpers were preserved. The final result is written last in the ignored run,
then all ownership and canonical leases are released and this worker stops.

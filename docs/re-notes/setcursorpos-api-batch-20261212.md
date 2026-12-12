# SetCursorPos signed request normalization

Run: `scratch/runs/setcursorpos-api-batch-fix-20261212T3844/`.
Guest Win98 cursor/input compatibility only; no real OS cursor movement,
capture, monitoring or confinement, games, disassembly, dumps or patches.

[Microsoft SetCursorPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcursorpos)
defines signed screen-coordinate arguments, a nonzero success result and
adjustment to the latest ClipCursor rectangle. This task uses that documented
contract and the emulator's existing single-screen/mode confinement policy;
it does not claim measured historical Windows parity.

The handler previously forwarded both unrestricted signed INTs to the
renderer. Its pointer observer packs coordinates into two 16-bit fields.
GetCursorPos's existing clamp runs after unpacking, so `(65536,65536)`
became `(0,0)` on a 640x480 desktop, and `(-65535,65537)` became `(1,1)`.
Even smaller out-of-screen requests left the renderer's live point outside
the screen while GetCursorPos reported a different clamped point.

SetCursorPos now normalizes the full signed arguments against the existing
guest screen metrics before narrowing, applies the existing shared clipping
helper, and publishes the resulting point. The handler retains its BOOL and
12-byte stdcall cleanup. No host/RPC/renderer, ClipCursor storage/barrier,
cursor-image cache, DirectInput or companion API implementation changes.

`test/test-setcursorpos-api-batch.js` loads a generated PE with checked loader
entry, resolves public USER32 exports and executes real x86 PUSH/CALL/RET
frames. Its bounded whole batch covers:

- Changed and repeated points, both signed INT extremes, 16-bit rollover,
  desktop edges, clipping edges and one-pixel bounds, NULL release, and
  active display-mode metrics.
- Positive and negative window origins established through public SetWindowPos,
  with screen/client round trips, focus and capture present.
- Guarded POINT outputs crossing separately backed guest pages and actual
  HEAP_SHARED storage, unchanged cursor/clip/DI storage, stack/register/code
  canaries, and retained message position.
- Actual guest TIDs 1–16 over shared memory; a physical Worker with actual
  register/ABI observations; several public cursor calls in one guest turn;
  the existing clipping barrier; deterministic sibling reentry during a
  desktop-metric import; physical retirement and bootstrapped TID reuse.

The frozen test reports **24,810 passing checks**. Both the initial baseline
module and a same-source candidate with only the old SetCursorPos function
restored report **24,503 passes / 294 failures**. A separate mutation that
narrows the arguments before clamping reports **24,535 passes / 275 failures**.
The candidate and initial baseline compiler manifests differ only in
`09a5b-handlers-window-late.wat`; exact module/test hashes and full commands
are retained in the run.

All fourteen full neighboring USER batches pass **384,725 checks**, including
the complete **36,480-check SetWindowLong** batch and ClipCursor, TrackMouseEvent,
SetCapture and ReleaseCapture. Eighteen focused scopes pass, including native
warp/queued-message/physical DirectInput delivery, the production input bridge
and actual RPC mode, current and older ClipCursor Worker publication (22 cases
each), cursor-image selection, process/thread retirement, actual Worker DLL I/O,
PCM metadata (418 calls), Turok DirectInput (1,770 checks) and the published
granularity repair. Node 24 locked full builds and the load-PE caller gate pass.

Two supplemental input failures (`relative-outside-viewport` and
`pointer-lock-guest-replacement`) have byte-identical candidate/baseline logs.
The separate `directinput-physical-native` supplemental stops before compilation
on a stale fixture-identity pin, also byte-identically on baseline. It is not a
passing runtime test. Initial PCM/granularity invocations read the shared build
path after another worker's published-main preparation had overwritten it;
those passing scopes used the baseline module. Explicit candidate-path reruns
pass both tests. The earlier invocations retain their actual identities.

Fixture development failures remain in the run: the original synthetic
WM_NCCREATE return rejected window creation; completed callback frames may
reuse creation arguments; negative creation coordinates did not establish the
intended origin; NULL ChangeDisplaySettings retains shared DirectDraw mode;
COM setup needed the normal thunk initialization; and executing an old idle
instance after a physical Worker owned its TID required a fresh bootstrap.
The final test establishes those conditions through their existing public
APIs/bootstrap, without weakening cursor assertions. Two lock-admission exits
75 ran no compiler/test, and an initial supervisor-module path error ran no
native scope.

The scope excludes unsupported desktop origins/multiple monitors, foreign
desktop/ACL permissions, invalid pointer/error precedence and LastError
parity, unrepresentable display dimensions, arbitrary concurrent races and
full Win98 parity. Worker ordering is tested at completed turns and the
existing synchronous observer/clipping barriers, not by inventing immediate
publication before an asynchronous import returns. No Windows VM reference
was measured. Final neighbor/focused/build/publication/lifecycle receipts and
unchanged supplemental failures are recorded in the run's `result.json`.

# Disciples II: bounded successful output completion (2026-12-25)

The original has a useful **paired success predicate**, rather than a single
unconditional success address: a matching renderer invocation, nonnegative final
Flip **or** Blt HRESULT, and its normal return to `0x4fcce2`. For the stronger
error-free invocation count, additionally require every attempted dirty Unlock to
return nonnegative and reject any reporter/exception event. A normal-play collector
for this predicate is still missing. No busy-gameplay observation, cap, FPS or
performance acceptance was produced by this LIGHT task.

This original-code and configuration inspection serves Windows 98 emulator
compatibility. No real-user input/security research, original execution, browser,
native fixture, save staging, capture, WARP, benchmark, source change or worker
spawn occurred. Existing [victory/onward Save/audio/ordinary Quit/actual finish](disciples2-retirement-onward-20261225.md)
remain positive by reference; their old artifacts were not rehashed. The failed
frozen callers and closed runtime scopes in those notes remain closed.

## Exact inputs and executable evidence

Run: `scratch/runs/P1-disciples-completion-light-20261225/` (ignored).
The exact original is existing
`test/binaries/candidates/disciples2-demo/installed/discipl2.exe`, 4,192,256 bytes,
SHA-256 `adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
The existing `disciple.ini` is 1,390 bytes, SHA-256
`c676a72ad56c836a758bd7dbaa0bd271f44704711002866bc5b109703150f5ba`.
It says `DisplayMode=0`, `RefreshRate=0`, and omits `UseDirect3D`.
These are on-disk input facts, not observations of loaded guest state.

Published source examined is Git `2a1076770522ded7f2f9765c73b1674be2bb0901`;
foreign shared-tree source WIP was excluded. `input-pins.json` authenticates only
the original and bounded cuts actually used (5,145 bytes including overlapping
cuts), plus the local PE/disassembly tools. `observation-source.json` contains
published-source hashes and focused excerpts; `config-input.json` pins the INI.
No executable, media, module or source-tree copy was created. Original recovery
still uses the [existing manual recovery plan](disciples2-demo.md#maintained-original-recovery-plan-2026-12-05);
this task did not download or stage it.

Reproduce the static checks from this checkout:

```sh
node scratch/runs/P1-disciples-completion-light-20261225/inspect.cjs
node scratch/runs/P1-disciples-completion-light-20261225/check-evidence.cjs
```

`inspect.cjs` uses bounded `objdump` cuts and authenticates the exact original.
`check-evidence.cjs` reopens those real bytes, checks branch displacements/direct
call destinations/vtable pointers, independently checks selected instruction
boundaries using `tools/disasm.js`, follows the success tail, and checks published
observation-source facts. **226 assertions PASS** in `checks.json`. These are
static byte/CFG/source checks, never a synthetic guest observation or contract
oracle. The predecessor's old anchor/path census was not repeated.

`exploration-failures.json` retains a full-output `objdump` attempt that exceeded
its host buffer (ENOBUFS/SIGTERM; replaced by bounded cuts), the discarded
mid-instruction initial cut, and the initial mistaken search for a separate `PRIORITIES` file. One checker
assertion initially mistyped the receiver-MOV address as `647da6`; actual bytes
corrected it to `647da5` before PASS. No guest or endpoint existed in those scopes.
ROOT clarified that current PRIORITIES is the top section of `TODOS.md`; that
section, including the Disciples row, was then read. CLAUDE, current PRIORITIES,
the board/ROOT activation and the busy-cadence/retirement notes supplied context.
The board carries the explicit correction; `TODOS.md` was not edited.

## Caller, receiver and bounded invocation

`0x4fccdf` is the concrete caller: immediately before it, `0x4fccda` loads
`ECX=[ESI+0x10]`, `0x4fccdd` loads that object's vtable, and `call [EDX+0x24]`
returns to **`0x4fcce2`**. Let `M` be this manager interface receiver and `R` the
renderer. Require `[M+0x10]=R`, `[R]=0x6c1ad4`, and `[0x6c1af8]=0x647da0`.
The initialization link is concrete: manager creation `0x4fc6f0` calls the factory
at `0x4fc74f`, obtains `R`, constructs allocation `X` at `0x4fc7c5`, then stores
`R` into `X+0x14` through `0x4fc7cc`/`0x4fc7ec`. Constructor `0x4fc402` installs
vtable `0x6af3f4` at `X+4`; therefore **`M=X+4`**, not `X`.
That secondary vtable's `+0x0c` entry at `0x6af400` is `0x4fcca0`.
The renderer constructor installs its own vtable at `0x645fda`.

Once manager work `0x4fd060` returns, this bounded manager end method issues
exactly one renderer call. The renderer's normal path issues exactly one final
output API, selected by `R+0x164`. This is a count of output invocations, not a
proof of one scene frame, redraw callback, changed image or scanout per invocation.
`0x4fcc80` is the corresponding manager begin method: it marks `M+0x64`, increments
`M+0x38`, and tail-calls renderer slot `+0x20` through `[M+0x10]`.

At renderer entry `0x647da0`, record entry `ECX=R`, `ESP=S`, `[S]=0x4fcce2`.
After its prologue, `ESI=R` and `ESP=S-0x18`. Its success epilogue restores the
saved registers; at `0x647e8f`, `ESP=S` and `[S]` must still equal the recorded
return address. At actual caller return `0x4fcce2`, require `ESP=S+4`, restored
`ESI=M`, and the same process/thread/instance/lifetime and invocation identity.
Do not require later manager bookkeeping/timing work to finish to count this
bounded output return. Do not treat unrelated `+0x24` calls as this class.

## Results, dirty flushes and reporter behavior

Addresses and structure offsets in the following table are hexadecimal.

| Original edge | Actual behavior and consequence |
| --- | --- |
| `647da9` / `647dbf` | Dirty flags `R+9c` and `R+120` gate helper `649180` with receivers `R+1c` / `R+a0`; normal helper return clears the flags; second flush also clears `R+124`. |
| `649183` / `649187` | A null helper surface skips Unlock; otherwise `64918f` calls surface slot `+80` with null RECT. |
| **`649195`** / `64919a` | Unlock HRESULT is available at `649195`, then discarded by `xor eax,eax`; helper clears its pointer and 31 dwords. There is **no sign check**. A dirty-helper return cannot establish successful Unlock. |
| `647dde` / `647de4` | Nonzero `R+164` selects Flip; zero branches to `647e1e` and Blt. |
| `647def` → **`647df2`** | `[R+8]` surface Flip, slot `+2c`, null target, flags `1` (WAIT). Signed nonnegative EAX branches at `647df4` to `647e84`. Negative EAX calls reporter at `647e0d`; if it returns, a separate epilogue returns at `647e1d`. |
| `647e65` → **`647e68`** | `[R+8]` destination Blt from `[R+c]`, slot `+14`, flags `01000000` (WAIT). Helper `646b90` supplies client/screen rectangle using `R+16c`. Signed nonnegative EAX branches at `647e6a` to `647e84`. Negative EAX calls reporter at `647e7f`; its return falls directly into that same tail. |
| `647e84` → `647e8f` | Clears `R+178`, restores registers/stack and returns, with no intervening call or EAX change. Success branch plus this return is useful; this tail alone is not success. |

Reporter `0x646890` formats the HRESULT and location, then tests its receiver
argument. The renderer supplies `[R+0x180]` (initialized from argument 1 at
`0x64665d`). Null receiver branches at `0x6468ef` to the ordinary `ret 14` at
`0x646904`; nonnull invokes receiver vtable slot `+4` at `0x6468fb` and returns
if that method returns. That indirect method may throw. No particular reporter
implementation or universal throw behavior is assumed. The predicate rejects
entry into this reporter while the invocation is armed, regardless of its later
return, and rejects exception/unwind/abandonment. This excludes both returned Blt
errors and thrown errors without needing a whole-program reporter proof.

Define `completed_output` as a matched, normally returned invocation with signed
nonnegative EAX at **its selected output-result site**. Define the stricter
`completed_clean_output` by also requiring all attempted dirty Unlock results
nonnegative, no reporter, and no exception/unwind. A skipped null-surface flush
is recorded as skipped, not as a fabricated successful Unlock. Neither field
means pixels changed, rendering reached the monitor, or the whole scene callback
succeeded. A nonnegative HRESULT includes successful statuses other than zero.

## Scene cardinality and the actual pacing prerequisite

The callback container at `0x5475f8` can be empty. It iterates from `0x547614`,
advances its iterator before `call [EAX]` at `0x54764c`, consumes AL at `0x54764e`,
and loops at `0x547653`; cardinality is **zero through many callbacks**. The
manager uses a different vtable slot from that callback. This code does not bind
callback identity to the renderer or distinguish map, menu, loading, paused or
encounter scenes. A success predicate for the bounded renderer does not require
one output per callback. To claim a gameplay-frame count later, collect callback
identity/context and actual outputs per callback/loop, and label the visible
busy scene; preserve zero/multiple-output cases instead of dividing by an assumed
constant. Current scene incidence and normal busy counts remain unobserved.

The configuration-to-renderer edges are concrete:

1. The original configuration reader `0x5f4421` zeroes EBX at `0x5f4442`.
   `DisplayMode` key pointer `774ac0→6bfb1c` writes config `+154` through
   `5f44ab..5f44b8`; getter `5f556a` normalizes this byte. `RefreshRate` pointer
   `774ae8→6bfabc` targets `+18c` at `5f460a..5f4617`; getter `5f5c2d` returns it.
   Optional-integer helper `5f5171` writes its supplied default on a failed read.
   `UseDirect3D` pointer `774b38→6bf990` targets `+193` at `5f45de..5f45eb`,
   supplying default zero to optional-bool helper `5f5096`; getter `5f5c36`
   selects the factory. The on-disk INI is thus consistent with fullscreen,
   default refresh and the DirectDraw factory, conditional on successful loading
   through this reader; it is not proof of the effective busy guest configuration.
2. Startup `401f17→5f5cfa` passes these values. `5f5d96` selects the DirectDraw
   factory `6bfc34→645090` when the Direct3D selector is zero. `5f5dd8→5f6fe8`
   forwards the mode; `5f71eb..5f7202` supplies null display descriptor for
   windowed mode and its descriptor otherwise. `5f7206` obtains the reporter
   global through `5f791e`, then `5f720c→4fb4f0→4fc6f0` invokes the factory.
3. `645090→646190` forwards descriptor argument 4 and refresh argument 5.
   `646623..646643` writes `R+164 = (descriptor != null)`; `646650` saves
   refresh into `R+168`, and `64663a` stores HWND into `R+16c`.
   Helper `6467b0` selects cooperative flags `0x8` or `0x13` at `6467f9..646804`,
   calls slot `+50` (`SetCooperativeLevel`) at `64680e`, and only with a nonnull
   descriptor calls slot `+54` (`SetDisplayMode`) at `646839`, passing refresh.
4. Published `$handle_IDirectDraw_SetDisplayMode` in
   [09a8](../../src/09a8-handlers-directx.wat) consumes width/height/bpp and does
   **not read `$arg4`**, the requested refresh. The requested `RefreshRate` is
   therefore not itself an implemented emulator cap. Published
   [01-header](../../src/01-header.wat) initializes `$dx_flip_vsync=1`;
   `$flip_frame_end` queues a pending flip and `$flip_gate` waits/reports busy on
   subsequent relevant Flip/Lock/Blt. The original Flip flags request neither
   NOVSYNC nor a refresh interval override. The Blt path bypasses this Flip queue.

The actionable pacing check is now: authenticate the loaded original/config,
read the actual `R+164/R+168` and surface identities for the busy invocation,
record each instance's `get_flip_vsync`, effective host `presentCap/presentAt`,
and deltas of `get_flip_vsync_stat(0..9)` together with completion counts.
Indices 0/2/4/5/6 are queued/parks/Flip parks/Lock parks/Blt parks; 3 is busy
errors and 8 honored NOVSYNC. A queued flip is not a completion, and aggregate
park deltas alone do not attribute an individual invocation's wait. A universal
60-completed-game-frames/s limit still does not follow; actual cap is UNKNOWN.

## Smallest actionable normal collector (specified, not implemented)

Current published facilities do not implement this predicate. [host.js](../../host.js)
`configurePerf` disables the verifier unless `perfVerify` and HUD are enabled;
`_armPerfCounter` calls `set_count`. [13-exports](../../src/13-exports.wat)
`$dbg_recompute` includes nonzero `$hit_count_n` in global chain/tier guards.
These diagnostic rates cannot be promoted to normal FPS. The ordinary marker
in [09a8](../../src/09a8-handlers-directx.wat) is a single address/count before
execution. [07-decoder](../../src/07-decoder.wat) inserts handler 476 and a
block boundary; [07e](../../src/07e-uop-compiler.wat) excludes that address from
programs. Host polling every 500 ms sums instances; it has no paired receiver,
HRESULT, stack or callback information. These local marker effects also require
later overhead qualification; no normal-observer overhead was measured here.

A separate source-authorized task can implement the following exact minimum:

- Fixed original identity and nine synchronous cutpoints: `4fccdf` (M/R dispatch),
  `647da0` (entry R/S/return/vtable/mode), `649180` (actual flush context and
  whether Unlock is needed), `649195` (signed Unlock result before it is erased),
  `647df2` and `647e68` (signed selected output result), `646890` (reporter reject),
  `647e8f` (matching renderer RET), `4fcce2` (actual caller arrival/finalize).
  At dirty helper entry require `[ESP]` is `647db9` or `647dd2` and ECX is the
  corresponding `R+1c` or `R+a0`; at Unlock return ESI is that helper context.
  Only actual nonnull Unlock calls require a result. Both output-result sites
  must see ESI=R and ESP=S-0x18 and EBX=0 before the comparison. Do not infer success from EAX at the common tail.
- Per-instance/thread/lifetime state, bounded invocation stack, phase checking,
  generation/epoch and fail-closed overflow, reentry, wrong caller, unmatched
  result, exception/unwind or process/instance replacement. Increment only at
  matching `4fcce2`; record negative/aborted/skipped cases separately. Reject any
  epoch containing an unhandled observer fault or lost required coverage.
- Minimal proposed API: `set_disciples_completion(epoch, enabled)` and one atomic
  `readDisciplesCompletionSnapshot()` transport returning `{schema, originalSha,
  epoch, instanceId, threadId, attempts, completedOutput, completedCleanOutput,
  flipErrors, bltErrors, unlockErrors, reported, aborted, unmatched, overflow,
  unknownCaller, modeCounts, records, dropped}`. Keep the first bounded 64 raw
  records `{invocation,M,R,S,returnPC,mode,surface,source,flushResults,outputSite,
  signedHRESULT,normalReturn,reason}` and make dropped/overflow explicit. The
  Wasm snapshot export copies counters/records to reserved observer storage;
  the worker copies it to the response in the same synchronous request. Never
  reconstruct register pairs from asynchronous scalar polls.
- Exact integration sites: decoder `$fuse_stop` and marker emission around
  lines 1405/3097; whole-block fold-poison treatment and micro-op admission at
  `07e` around 2554/2832; synchronous handler beside `$th_logical_frame` in
  `09a8`; exports/configuration in `13-exports`; host `configurePerf`,
  `_setLogicalFrame` and polling transport; [worker-imports](../../lib/worker-imports.js)
  `INHERITED_WASM_GLOBALS`, [thread-manager](../../lib/thread-manager.js)
  `setWasmGlobalAll/readWasmExportAll`; [guest-worker](../../lib/guest-worker.js)
  request dispatch beside `callExport` around 2315 for the atomic snapshot copy.
  Markers must execute at original instruction boundaries with current registers
  across the enabled execution paths. Exclude only necessary marked blocks from
  folding/tiering if needed; do not activate global debug guards or disable tiers.
  Abort armed invocations at [11-seh](../../src/11-seh.wat)
  `$raise_software_exception`, `$raise_exception`, `$rtl_unwind_begin`, and at
  instance/load/exit lifecycle resets. Wire zero/disabled inheritance explicitly.

For scene/cardinality extension only, additionally observe loop entry `5475f8`,
callback dispatch `54764c`, callback return `54764e`, and loop finish `547655`,
retaining callback object, target, ordinal and nesting. Check receiver identity
rather than assuming this loop owns every render. This extension supplies context;
it must not multiply the nine-site completion counter by callback counts.

After separate source ownership, focused real-x86/Wasm tests and required locked
FULL build pass, a future explicitly authorized ordinary-play run can use the
existing corrected retirement/onward caller, with no old endpoint/state injection.
Use one visibly identified busy map/scroll or encounter interval, snapshot the
new observer and pacing census at both bounds, retain raw pairs and all rejects,
and close through the already-qualified ordinary Quit/actual-finish protocol.
Do not repeat victory/Save/audio solely to validate this counter. Until that
collector and actual observation exist, normal counts, scene incidence, cap,
FPS and performance acceptance remain **UNRUN/UNKNOWN**. No boxes were created:
box ID/state/expiry/stop receipt are all null; the ROOT guardian was untouched.

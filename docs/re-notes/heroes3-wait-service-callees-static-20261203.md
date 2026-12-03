# Heroes III wait-service callees, static investigation, 2026-12-03

For **T-44b9e20f-570d-4c4c-b6f4-10e49c062790**: `0x52d8a0` conditionally
services video handles; `0x4c8650` services the cursor, clock-gated palette
changes and other object/timer work. Their bounded dependencies include
**Miles service followed by `Sleep(1)`**, critical-section acquisition, and a
guarded transition that can call the original wait helper recursively. These
are static possibilities, **not observed walk work or causes of a measured
delay**. Handle occupancy, guard values, dispatch targets, actual calls,
wait ownership, time share, FPS and performance remain UNKNOWN.

This disassembly is only Windows 98 emulator compatibility/performance
engineering. Original guest bytes stayed unchanged. No game, emulator,
browser, replay, build, timing, benchmark, download, fixture recovery or box
ran. The prior speed/deadline/redraw mappings and completed MIDI reviews were
read, not repeated. The Dashboard request's historical figures are not new
evidence. Only this note is changed in Git; the concurrently owned game index
is untouched by the task's explicit scope.

Evidence: `scratch/runs/20261203-heroes3-wait-service-callees-static/`.
Registry constants `localDemoInstallerRoot` / `heroes3DemoRoot` and
the `heroes3_demo` executable field in `lib/apps.js` were checked **before**
reading the installed
`test/binaries/candidates/heroes-3-demo-installer/installed-extracted/Program_Files/h3demo.exe`.
It is **2,068,480 bytes**, SHA-256
`fd9e66162d6632abdcfa686188bde15a1fd2a0fba8324da92a25be6cbaf754e3`.
This matches the specified original; it is not a new distribution-authenticity
claim. No stdole32 recovery was attempted.

`collect.cjs` uses maintained `lib/pe.js`, bounded GNU objdump spans and small
original-byte/import assertions. `original-spans.json` retains 28 named spans,
**5,992 original bytes**, with exact hex, exclusive end VA, file offset and
SHA-256; the `.asm` files retain selected listings. `selected-imports.json`
resolves 28 original IAT slots and records their original lookup bytes.
Exploratory reads also used maintained `tools/disasm_fn.js` and
`tools/pe-imports.js`. One initially mid-instruction wait-call-site listing
was corrected to the verified boundary `0x4d233e` before retaining the final
listing; assertions and relative target checks pass. All VAs below are original
image addresses, not emulator-region bases.

## `0x52d8a0`: guarded video service

`video-service.asm` covers the entire function, through `ret` at `0x52d8fd`.

| Original sites | Concrete condition and continuation |
| --- | --- |
| `0x52d8a0..d8ba` | Nonzero DWORD `[0x600578]` returns immediately. Otherwise sets it to 1. This is a guest reentrancy flag, not an atomic mutual-exclusion operation. |
| `0x52d8bc..d8ce` | Calls `0x52e900` only if either `[0x600518]` or `[0x60051c]` is nonzero and `[0x600538]==0`. |
| `0x52d8d3..d8ee` | Then calls `0x4499c0` only if either `[0x5f17c0]` or `[0x5f17c4]` is nonzero and `[0x5f17ec]==0`. These globals are reread after the first callee. |
| `0x52d8f3..d8fd` | Clears `[0x600578]` on ordinary completion and returns. If both families are inactive, this is only guarded load/store work. EAX is not a defined Boolean service result. Exceptional/nonreturning imports are not proven to clear the flag. |

**Smacker, `0x52e900..52ea90`.** Prefers handle `[0x600518]`, otherwise
`[0x60051c]`. No handle, byte `[0x600580]==0`, `_SmackWait(handle)!=0`, or
`[0x60053c]==0` leads to the early return at `0x52e9f9..ea02`. After those
tests it sets byte `[0x600512]=1`, rechecks `[0x600538]`, and can call
`_SmackDoFrame(handle)`. The unsigned comparison of handle fields
`+0x374` and `+0x0c-1` chooses frame advance versus end handling.
Advance reaches `_SmackNextFrame` at `0x52ea04`. End handling depends on
`[0x600534]`, both handles, and bytes of the 20-byte-stride table indexed by
`[0x600530]` at `0x5e1c49/4a`: it can close the first handle and continue the
other, or close/clear both and restore/update the screen. It does not always
decode, advance, close or draw. Internal decoder/audio behavior ends at the
positively identified middleware imports.

**Bink, `0x4499c0..449bc2`.** Selects `[0x5f17c0]`, otherwise
`[0x5f17c4]`; no handle, byte `[0x5f1874]==0`, or `_BinkWait(handle)!=0`
returns through `0x449afa..9b04`. Once due and unpaused it sets
`[0x5f17f4]=1`, calls `_BinkDoFrame`, then `_BinkCopyToBuffer` with the
global buffer/geometry arguments. Equality of handle DWORDs `+0x0c/+0x08`
selects end handling. Nonterminal/continuing paths can call `_BinkNextFrame`.
At end, `[0x5f17e8]` and the two handle values choose chaining or
`_BinkGetSummary`, `_BinkPause(handle,1)`, close and clear. The matching
table index is `[0x5f17e4]`. Screen transitions/updates are conditional.

Newly resolved service and transition edges:

- Both chaining branches call `0x5301f0` (`0x52e9b6`, `0x449a91`).
  It enters the critical section at incoming object `+0x90`, calls
  **MSS32 `_AIL_serve@0`**, conditionally calls
  **`_AIL_service_stream@8(handle,1)`** when `[0x603930]!=0`, byte
  `[[0x5fc828]+0x8c]!=0` and byte `[0x5fcbc0]==0`, then executes
  **`Sleep(1)`** at `0x530232` before leaving the section and returning.
  Thus "no Sleep directly in `0x4d2290`" does not establish no transitive
  sleep. This is Miles middleware service, distinct from the emulator's
  `midi_stream_service` import. No MIDI-stream use or callback execution is
  inferred from its name.
- The table-gated `0x590460(1,4,0/1)` edges select `0x590930` at
  `0x590486`. This transition has memory-copy/fill work and reaches a surface
  vtable boundary through `0x58d9b0` (`call [vtable+0x80]` at `0x58d9fb`).
  Its own clock path sets `now+50` at `0x5909c0..c8`; after work, unsigned
  elapsed `>50` skips the wait/repetition, otherwise `0x590aa6` calls
  **`0x4d2290` recursively**, then increments a phase counter and repeats
  while signed phase `<3`. The counter begins at zero. This is a conditional
  transition deadline, not a walk-substep measurement or a guaranteed 150 ms
  delay. The outer video reentrancy flag is still set across this call;
  the periodic-service flag may also be set if the call was nested there.
- Conditional video publication reaches `0x52db90`: Smacker's
  `_SmackToBufferRect` supplies rectangle iteration; Bink's `_BinkGetRects`
  supplies its rectangle path. These feed the already mapped `0x5903d0`
  screen boundary. The Bink index-`0x10` branch instead uses
  `ClientToScreen`, `OffsetRect`, and surface vtable slots `+0x80/+0x14/+0x64`.
  The ordinary tail `0x52de04` clears both frame-work bytes; the shown
  `+0x80` error branch skips that tail. These bytes are not interchangeable
  with outer `[0x600578]`. Existing screen/renderer leaves are not remapped.

IAT identities used above: Smacker `0x5b43ec` Wait, `43cc` DoFrame,
`43e4` NextFrame, `43c8` Close, `43d4` ToBufferRect; Bink `0x5b432c` Wait,
`4314` DoFrame, `4304` CopyToBuffer, `431c` NextFrame, `4300` GetSummary,
`4328` Pause, `430c` Close, `4330` GetRects; Miles `0x5b433c` serve,
`4360` service_stream; KERNEL32 `0x5b40d4` Sleep. Shortened suffixes retain
the `0x5b` prefix. Imported DLL interiors were not read or recursively traced.

## `0x4c8650`: cursor first, then independent clock gates

`periodic-service.asm` covers the entire function through `0x4c8804`.
Nonzero DWORD `[0x5fcb34]` returns immediately. Otherwise it sets that flag,
calls **`0x4e38e0` with ECX=`[0x5fc838]` before either timer test**, and
only clears the flag at ordinary tail `0x4c87fa`. Reentry is suppressed;
this is not evidence that concurrent guest threads serialize safely.

1. **Cursor/window service `0x4e38e0`.** Enters object `+0x78` critical
   section at `0x4e3908`. Masks 1/2 of byte `[0x5ff6a8]` initialize separate
   next-deadline DWORDs `[0x5ff6a4]=now+33` and `[0x5ff6a0]=now+100` once.
   `IsIconic([0x5fcbb8])` can skip to LeaveCriticalSection and return.
   The signed 33-clock gate and object `+0x74==0` enable `0x4e2f60(0)`;
   then `GetWindowThreadProcessId(hwnd,NULL)==GetCurrentThreadId()` enables
   cursor visibility work. Coordinates `+0x6c/+0x70` inside 800×600 and
   byte `+0x64` control `0x4e3810(0)`/`ShowCursor(FALSE)` versus
   `ShowCursor(TRUE)`/incremented hide nesting. A nested lock wrapper at
   `0x4e3b00` takes the same section. The independent signed 100-clock gate,
   `+0x74==0` and object `+0x4c==3` enable a frame-index update through
   `0x4e3b20`, followed by `0x4e2f60(1)`. Due gates advance their deadline
   by `max(now-oldDeadline, interval)`; they are not sleeps or catch-up loops.
   Ordinary exit releases the section at `0x4e3ada` and returns `0x4e3af2`.
   Cursor copy/frame paths stop at the concrete surface dispatches
   `0x4e319b [vtable+0x58]` and `0x4e3bcc [vtable+0x14]` respectively.
   Hide/show helpers additionally expose `GetCursorPos` and `ScreenToClient`.
   Surface implementations and alternate graphics continuations are outside
   this bounded service graph; no new renderer census is claimed.
2. **Palette gate.** Signed `now-[0x5fbce4]<0` skips it. Otherwise a fresh
   clock sample sets the next value to `now+110` when `[0x5fc080]` is 1 or 3,
   or `now+200` otherwise, **before** testing byte `[0x5de2ac]`. If enabled,
   nonnull object fields `+0x80/+0x7c/+0x8c/+0x94/+0x98` of `[0x5fc834]`
   select fixed ranges passed to `0x46fd90` with third argument **-1**.
   That wrapper passes field `+0x20` to `0x4f10b0`: its negative branch
   shifts WORD array ranges and rotates the saved last WORD to the first.
   This is local palette-array work, not a DirectDraw palette import at this
   site. Its copy helper `0x599390` ends this trace at indexed indirect jump
   `0x5993c5`; no general CRT call graph was pursued.
3. **60-clock gate.** Independently tests signed `now-[0x5fbcdc]`; if due,
   sets `[0x5fbcdc]=freshNow+60`, calls `0x504b10`, then calls `0x507cf0`
   with ECX=`0x5ffa78`. These are threshold checks, not guarantees of cadence.
   `0x504b10` returns early for `[0x5faacc]!=0`, `[0x5fcb08]==0`, or
   `[0x5ffc80]==0`. With a valid `[0x5ff970]` and the previously identified
   Boolean selector `0x49f380` true, it manages `[0x5ffc90]`; elapsed
   `>600000` can build a `0x42f` record and call `0x503830`. Ordinary active
   paths call `0x502fc0`. Boundaries are object vtable `+0x80` at
   `0x50386e` and `+0x88` at `0x502fe4`; their concrete targets and downstream
   work are UNKNOWN. No network/wait behavior is inferred from object names
   or apparent record layout.
4. **Timer/notification object `0x507cf0`.** Requires nonzero fields
   `+0/+4/+8/+0x0c`, byte `[0x5fb004]==0`, valid `[0x5ff970]`, selector
   true, and `+0x10==0`. It compares unsigned elapsed against `+0x0c`,
   computes signed remaining time `+4+8-now`, clears `+0x0c` if negative,
   otherwise selects time-dependent formatting branches and updates its
   next check. Calls to `0x503df0` begin with `0x59aee6` formatting;
   that reaches indexed dispatch at `0x59e137`. **Stop there:** formatter
   cases, notice delivery, any later sound/UI work and their returns remain
   outside the resolved graph. No notice or message was observed.

The two top-level functions do not directly call PeekMessage/GetMessage,
TranslateMessage, DispatchMessage or a guest callback pointer. The enclosing
wait's known message pump remains a separate source of wndproc execution.
Recursive transition waits can reach that same pump; surface/object calls and
middleware imports remain possible further callback/service boundaries. There
is no basis for declaring them callback-free, nonblocking, or executed.

## Emulator relation, limits and smallest remaining observation

Source facts use immutable Git revision
`eae28e0e7641a99e694b695edf7987ad43cc4998`, with blob/SHA-256 identities in
`source-identities.json` and relevant concurrent changes in
`relevant-working.diff`. These are committed-source facts, not qualification
of a built module or the dirty shared tree:

- `src/09a0-handlers-base.wat:4484` implements Sleep by setting `yield_flag`;
  nonzero milliseconds also set `sleep_yielded` and `sleep_timeout`.
  Finding guest `Sleep(1)` therefore identifies an emulator scheduler boundary,
  not a measured one-millisecond host sleep.
- `src/09a-handlers3-sync.wat:1344` acquires/recurses critical sections;
  contention can reach `cs_block` (`:1300`), preserve the API frame and retry
  with yield reason 9. `LeaveCriticalSection` is at `:1508`. Neither outer
  guest flag proves these locks are uncontended or reveals their live owner.
- The existing `timeGetTime` handler at
  `src/09a7-handlers-dispatch.wat:5767` can park, otherwise calls host MIDI
  service before completing EAX. Additional clock reads identified here can
  therefore reach that existing boundary. Its old idempotence comment is not
  used as evidence; the published lifecycle correction and current timing
  markers/review remain authoritative. Miles imports are not this host hook.
- At this revision, `GetWindowThreadProcessId` in
  `src/09a5b-handlers-window-late.wat:1785` queries process ownership but returns
  1 for a valid window, whereas `GetCurrentThreadId` uses the current guest
  thread identity. The cursor equality gate is therefore source-sensitive;
  the actual H3 calling thread and outcome are UNKNOWN. `IsIconic`,
  `GetCursorPos` and `ScreenToClient` use the USER state/host cursor path;
  `ShowCursor` updates the per-thread display count. No new wndproc call is
  established by these query sites.

No live observation is needed to establish this static result. If a separate
task needs to distinguish actual walk work, the smallest useful additions are
ordered entry/return observations for these two helpers with their guard,
handle and due-gate values, plus positive evidence at `0x530232` (Sleep) and
`0x590aa6` (recursive wait). Preserve calling thread/stack and nesting: the
already mapped screen update also calls `0x4c8650`, so an aggregate helper
count cannot assign calls to the wait loop. Resolve a concrete object/surface
target only after observing that dispatch. Existing authenticated clock/walk
correlation gaps and MIDI timing-ring limits still apply. No optimization or
performance conclusion is proposed.

# Spelunky Classic HD 1.1.7 (yancharkin, 2021; GameMaker:Studio 1.4)

App id `spelunky_classic_hd` (local-only, `lib/apps.js`), route
`?app=spelunky_classic_hd` on a localhost dev server. Download, hashes and
licence terms: `test/binaries/SOURCES.md`, sections "Spelunky Classic HD
1.1.7" and "DirectX End-User Runtimes, June 2010". Evidence:
`scratch/runs/20261124-spelunky-hd/` (`final2/` is the run on the committed
build).

Current owner-requested normal-play measurement and separate HD step-counter
validation: [2026-12-20 report](spelunky-normal-play-20261220.md). HD uses the
GMS 1.4 runner; Classic's two-presents-per-step relation does not apply by
assumption. The earlier HD scope canceled for the RAM cap remains closed.
Fresh level 1-1 normal play measured 315 proven completed steps / 24.47469 s
= 12.8704 steps/s on the shared, no-GPU software-rendering Boat box. The
`0x4d4127` marker matches the runner's own `0xa561e4` counter across both
runtime validation windows. Hardware full speed and quiet CPU remain open.

## What the binary is

- `SpelunkyClassicHD.exe` (4,382,208 bytes) is the **GameMaker:Studio 1.4 C++
  runner**; the game is `data.win` (77 MB) beside it. It is yancharkin's
  unofficial HD remake of Derek Yu's Spelunky Classic, not the Game Maker 8
  original (that is `spelunky_classic`, `docs/re-notes/spelunky-classic.md`).
- Rendering is **Direct3D 9** through `d3dx9_43.dll`, which the zip ships
  (byte-identical to the June 2010 redist). `D3DCompiler_43.dll` is added from
  the redist; the manifest mounts both beside the exe.
- Static imports: kernel32, user32, gdi32, advapi32, shell32, ole32, oleaut32,
  comctl32, comdlg32, version, winmm, ws2_32, wininet, dbghelp, gdiplus,
  d3dx9_43. d3d9 itself comes in through D3DX. At startup the runner
  `LoadLibraryW`s `xinput1_3.dll`, `xinput1_4.dll` and `dinput8.dll`.
- The code uses SSE2 throughout (MSVC `/arch:SSE2`): packed and scalar double,
  PSHUFD, 64-bit integer lanes, PMOVMSKB.

## Load bases (headless)

| Module | Runtime base | Original base |
|---|---|---|
| SpelunkyClassicHD.exe | `0x00400000` (entry `0x006b8609`) | same |
| d3dx9_43.dll | `0x00b88000` | `0x10000000` |
| msvcrt.dll | `0x00e87000` | |
| comctl32.dll | `0x00fcb000` | |
| oleaut32.dll | `0x01157000` | |

shell32 and ole32 are not on disk; the WAT stubs answer them.

## Threads

- **Main**: GameMaker's step/draw loop. It paces each frame with a waitable
  timer: `CreateWaitableTimerW(NULL, TRUE, NULL)`, then `SetWaitableTimer`
  (relative due time, period 0) and `WaitForSingleObject(INFINITE)`, called
  from `0x004bf3e8`/`0x004bf3fe`/`0x004bf407`.
- **T1** (`CreateThread` start `0x006a87b0`, param `0x01697784`), created
  before the first window: the **audio mixer**. Its loop at `0x00493834` is a
  float multiply-accumulate, and `0x00493d6e`–`0x00493dcb` clamps floats to
  int16 into `[ecx+eax*2]` with `esi` as the sample count (`0xc80`, `0x1180`
  seen). It makes no API calls and holds critical section `0x012a8594`
  (recursion 2) while it mixes.
- **T2** is the emulator's winmm timer thread (start in the thunk zone), which
  signals the waitable timer.

## Route (headless)

```
node test/run.js --app=spelunky_classic_hd --headless-gl --quiet-api \
  --screen=1024x768 --tick-ms-per-batch=5 --max-batches=181000 --no-close \
  --input=112000:keydown:13,112060:keyup:13,131000:keydown:37,166100:keyup:37,166200:keydown:38,166600:keyup:38,180000:png:out.png
```

- `--screen=1024x768`: the runner asks for an 808x628 window.
- Loading takes about 50k batches; the first `Present` is near batch 51k. The
  story text and the beach scene follow. Enter skips them, and the title room
  (TUTORIAL / START / SCORES doors and the QUIT sign) is up by about batch
  100k.
- Enter at 112000 drops the spelunker down the rope. Holding Left from 131000
  walks him past START to the TUTORIAL door by about 166000, and Up enters
  it. The **tutorial level** is drawn with its HUD (4 hearts, 0 bombs, 2
  ropes, $0) by batch 180000. To start a real game instead, release Left
  around batch 160000, in front of the START door.
- At `--tick-ms-per-batch=20`, frames collapse to about 2 per 5,000 batches
  once the title's player spawns. At 5 ms/batch they keep coming (about 1 per
  80–140 batches). This is not a deadlock. The main thread's
  EnterCriticalSection parks behind T1's mixer section, and how often main
  gets the section depends on how much guest time each batch covers.

## Gameplay route: level 1-1 via START (headless, deterministic)

Run `scratch/runs/20261125-spelunky-hd-gameplay-profile/route/route.sh`. It
drives `run.js --control --frozen` with `tools/ctl.js`. Its `gen-input.js`
emits the same events as one `--input=` string. Both produce byte-identical
PNGs at every checkpoint (ctl and three `--input` replays matched).

Flags: `--screen=1024x768 --tick-ms-per-batch=5 --stuck-after=0 --headless-gl`.

| Batch | Event |
|---|---|
| 112000 | Enter, held 60 batches |
| 131000–160000 | Hold Left; he stops at TUTORIAL |
| 160200–162700 | Right |
| 163200–163900 | Right |
| 164300 | Up, held 400 batches; enters START |
| ~205000 | Level 1-1 is generated |
| 213550 | Player at the entrance door; HUD shows 4 hearts, 4 bombs, 4 ropes, $0 |

- Inside the level, one 6000-batch cycle (`route/cycle.sh`) is:
  - Left 800, then Z (jump) 700 while still holding Left, then a 300 gap.
  - X (whip) 500.
  - The same to the right.
- Keys must be held for at least 400 batches. Shorter presses fall between
  frames.
- Gameplay runs at about 247 batches per present. Presents are counted with
  `ctl eval instance.exports.d3d9_gps_stat(4)`:
  - 1414 at batch 213550.
  - 2021 after 25 cycles, at 363550: 607 gameplay frames, about 20 s at 30 fps.

Browser: Enter twice, about 30 frames apart, skips the intro straight to the
title room by about frame 70. Two attempts with `--guest-script` frame
pacing and wall-clock key holds left the player at the START door without
entering it. The script's hold times are wall seconds, not frames.

## Gameplay profile (2026-11-25, worktree a0bc18145)

Window: batches 225000–345000, 485 presents, inside level 1-1. Load average
was 4–15 throughout, so read the shares, not the times. Evidence is in
`scratch/runs/20261125-spelunky-hd-gameplay-profile/`.

**Headless (run C, V8 cpuprofile).** Wasm is only 37% of samples. The rest
splits into:
- 31%: `run.js` main closure. Self time is reported on its last line (13604)
  and on its `await` lines; more below.
- 25%: `lib/process-desktop.js` `receive`/`rows`/`publish`. `poll()` runs
  every batch; it is CLI only.

Rerunning with `node --no-turbo-inline-js-wasm-calls` (run D) leaves both
buckets the same. So inlined JS-to-wasm calls are not what hides there.

The main closure is one async function about 11,800 lines long. Each batch
crosses about 15 `await`s (nativeFault.wait, mainExecutionSuspended,
mainOwner.run/call, serviceMain*Wait, comInterfaces.drain,
pumpWaveCallbacks, …), and most of them await a value that is already
settled. That is about 0.57 ms of JS per batch. The likely reason, not
verified, is that a function this size is never optimized: its own
bytecode, plus the async resume and suspend V8 reports at the
function-end position, runs as that closure's self time. The browser's
`host.js` `step` is 0.4%.

Inside wasm (gameplay, all shares are % of wasm self time):

| Group | % of wasm |
|---|---|
| Threaded handlers | 38 |
| SSE handlers | 26 |
| Uop tier (`uop_fast` alone is 14) | 18 |
| Memory access (`gs32`, `g2w_slow`) | 5 |
| x87 | 3 |
| Dispatch | 3 |
| D3D9/GPS in wasm | 0.1 (presents go through the GL stream) |

`th_sse_rr` alone is 18% of wasm. It is 11.9% of threaded ops but 40% of
handler self time, at about 231 ns per op against a mean of 68 ns. Next by
self time are `th_push_r` (115 ns), `th_load32_rop`, `th_test_jcc` (134 ns),
`movss_load_ro` and `movss_store_ro` (about 93 ns).

**Guest side (run B).** Threaded counts come from `--handler-hist`, and the
SSE shares from `insn-mix.js` (threaded EXE blocks only).

- Uop blocks are 63% of block executions: 289M uop blocks against 170M
  threaded entries.
- Census:
  - 1544 installs over 950 heads.
  - 100 programs retired as poor.
  - 27.9M enters, which is 10.4 blocks per enter.
- Threaded entries the tier did not take:

  | Reason | Share of threaded entries |
  |---|---|
  | No-backedge | 29 |
  | No verdict | 27 |
  | Live | 17 |
  | Head-unsupported | 10 |
  | Poor | 6 |
  | Call-indirect | 5 |

- SSE is 11.8% of threaded guest instructions. Each SSE row is that
  mnemonic's share of the SSE instructions:

  | Mnemonic | % of SSE |
  |---|---|
  | movss | 24 |
  | cvtps2pd | 15 |
  | cvtss2sd | 13 |
  | comisd | 8 |
  | movq | 8 |
  | cvtsi2ss | 7 |
  | movsd | 4 |
  | addsd, subsd, mulsd | about 7 together |

  This is GML's double-based runtime converting to and from floats.
- x87 is 1%.
- The uop compiler declines most often (forms are weighted by the block
  entries at each head):
  - `ret` and `call`: the runner is call-heavy C++.
  - `rep 0f 10` (movss): 12.2M.
  - `pfx64` (`fs:` SEH prologue and epilogue movs): 6.9M.
  - `rep ret` (the `/GS` cookie check at 0x6aa085): 3.4M.
  - cvtsi2ss: 3.0M.
  - xorps and pxor: 3.9M.

Hot guest code:
- `0x564c40` is the GML bytecode loop. Its per-instruction `call [ebp-0x20]`
  at 0x564c87 is about 7% of threaded entries (0x564c7e, 0x564c8a, 0x564c69).
  It is declined as call-indirect.
- `0x4695c5` walks the instance list through `+0x17c`. It calls 0x453720
  (event-exists: per-object table at `[esi+ebx*8+0x4c/0x50]`) and then
  0x41d620 (perform event).
- `0x4a6dc0` is the instance-id-valid check.
- `0x56a9b0` is the large VM execute frame (0x874 bytes of stack, `/GS`).
- `0x43f830` is a C++ method with SEH and `/GS`.
- `0x6aa07d` is `__security_check_cookie`.

**Browser** (`profile-web-frames.js --headful`, real GPU): the level was not
reached, so the title room was profiled while the player ran, jumped and
whipped. Wasm is 85% of the page with Threads off and 96% of the guest
Worker with Threads on.
- Uop is 28–37% and threaded handlers 33–36%. `th_sse_rr` is only about 3%
  here, because the title room does little GML double math.
- Host costs: WebGL `getError` is 2.5–5.4% of the page with Threads off;
  `_audioSchedulerNow` 1.4%. The `getError` was the check around each of the
  two StretchRect COPYs per frame in `lib/gpu-stream-webgl.js`. One check
  per PRESENT still cost 1.9%, because the price is the GPU sync, not the
  number of calls. The executor now checks once every 120 presents, and
  `getError` is 0.0% (run `20261125-webgl-geterror`).
- Headless Chrome without a GPU falls back to the WAT software D3D9 shader
  VM (`d3d_shader_vm_run`, `d3d_software_step`): about 85% of the page and
  2 presents/s. That number says nothing about the real game.

## SSE in the uop tier and dedicated SSE2 handlers (2026-11-25, branch `uop-sse-bench`)

Two opt-in arms, both off by default. Evidence is in `scratch/runs/20261125-uop-sse/`.

- **`--uop-sse` (variant A).** 07e kind 34 keeps SSE instructions inside a uop program.
  - 07d ops 108–110 call the threaded SSE handler through `call_indirect` with `$steps` at 0, and memory forms are guarded by the window check.
  - Exact by construction: the `sse-*` cases in `test-uop-compiler.js` cover NaN, -0, denormals, unordered compares and out-of-range cvt, and the EA+4 mutation fails them.
- **`--sse-fast` (variant C).** Handlers 502–511 in 06c give the GML double-runtime register forms their own threaded handler, cut from `$th_sse_rr`. Forms: cvtss2sd, cvtps2pd, cvtsd2ss, cvtpd2ps, addsd, mulsd, subsd, comisd/ucomisd, cvtsi2ss and cvtsi2sd.
  - `test-sse-fast-handlers.js` compares each form against `$th_sse_rr` (528 cases) and checks the handler histogram, so a selector that never fires fails.
  - The table is now 512 entries. The 04-cache dispatch guard must move with it: at 502, every fast handler was treated as cache corruption and looped forever.

What we know:
- **Coverage.** Over the gameplay route, `--uop-sse` compiles 7,698 SSE sites and logs 587K window-miss services. The uop tier's installed-instruction count rises from 98K to 128K (one pilot pair).
  - The SSE heads that used to decline are taken: movss had 12.2M declines and cvtsi2ss 3.0M.
- **Per-op cost.** The microbench runs the real hottest loops (`tools/uop-sse-bench.js`; 0x4358b1, 0x438468, 0x4d3bf5, 0x4c78e1). Variant A is neutral to slightly worse than threaded.
  - The handler bodies are the cost: `th_sse_rr` is 33% of the threaded profile, and still 22% inside the sse arm.
  - The call adds about 5 global saves and restores, a sentinel store and a signature check around each SSE op: `$uop_sse_mem` compiles to 400 B in SM Ion and 480 B in V8 TurboFan.
  - So variant B (XMM lanes in locals) was not built, because A showed no per-op win to build on.
- **Native code (arm64).**
  - The dedicated handlers compile to 616–648 B in Ion and 1.5–1.8 KB in TurboFan, including the `(dispatch-next)` expansion.
  - `$th_sse_rr` is 12 KB in Ion and 15.5 KB in TurboFan.
  - Function indices are from the named build (1152 `th_sse_rr`, 1168–1177 for the new handlers). The names `wasm-native.js` prints are about 43 indices off.
- **Frames are identical in every arm:** title `28aa1728c441e8b2`, gameplay `30f0eb81f6ec6291`.
- **Timing, x86_64 box** (ascii.dev `bx_2dcqdnbs`, AMD EPYC 9455, 4 vCPU, node v24.22.1 / V8 13.6; deleted afterwards).
  - Same module, `bc165957…`. Load was 0.8–1.4 throughout.
  - Six alternated rounds per arm, all with the same end frame `f9488982d18e1fa8`. The box's hash differs from the laptop's `30f0eb81…`, so compare frames only within one machine.
  - User CPU in the gameplay window (batches 213550–237550), median and min:

    | Arm | Median (s) | Min (s) | vs pooled off median 11.08 |
    |---|---|---|---|
    | off | 11.20 | 10.77 | |
    | off2 (null) | 11.03 | 10.87 | |
    | `--uop-sse` | 10.57 | 10.39 | −4.6% |
    | `--sse-fast` | 10.63 | 10.45 | −4.1% |
    | both | 10.52 | 10.33 | −5.0% |

  - The null band (off against off2 medians) is 1.5%. Every ssefast run, including its max of 10.73, is under every off and off2 run.
  - Whole-run medians: off 74.4 s and off2 74.7 s; sse −3.9%, fast −2.1%, both −4.1%.
- **Microbench, x86_64 box** (`remote/microbench-x64.log`), ns/iter median:

  | Loop | threaded | `--sse-fast` | `--uop-sse` |
  |---|---|---|---|
  | 0x4358b1 | 649 | 596 | 645 |
  | 0x438468 | 384 | 372 | 431 |
  | 0x4d3bf5 | 101 | 85 | 96 |
  | 0x4c78e1 | 153 | 114 | 135 |

  - `--sse-fast` wins on every loop. `--uop-sse` is mixed per loop and wins in the whole game through coverage.
  - Inside a uop program, kind 34 still calls the generic handler, so ssefast equals sse in these loops.
- **Native code, x86-64 TurboFan** (d8 16.0.124; node runs V8 13.6, so this is a newer V8 than the one timed): `th_sse_rr` is 14.9 KB; the dedicated handlers are 1.3–1.5 KB.
- **Verdict: land both, still opt-in.** Each beats the null band in the whole game, and together they are −5%. They are measured on Spelunky Classic HD only, so neither is on by default. `--sse-fast` is a pure handler swap, the low-risk candidate for a default after a second app.
- The laptop A/B (M1, load 4–27) was inconclusive and is kept only as labelled evidence.

## Fixed gaps (in order of appearance)

1. **SSE2 XMM forms** (decoder gate `src/07-decoder.wat`, `$sse2_form` /
   `$sse2_exec` in `src/06c-mmx.wat`): the subops are listed in the table
   comment there; `test/test-sse2-xmm-forms.js`.
2. **ExpandEnvironmentStringsW**: A and W now share `$env_expand`.
3. **GetConsoleWindow**: returns NULL for this GUI process.
4. **EnumDisplaySettingsW used DEVMODEA offsets.** DEVMODEW doubles
   `dmDeviceName` and `dmFormName`, so its fields are 64 bytes later
   (dmBitsPerPel 168, dmPelsWidth 172, dmPelsHeight 176, dmDisplayFrequency
   184; full size 220). The runner read the bit depth from the wrong field
   and stopped with the MessageBox "requires 16-bit or 32-bit mode". Also
   added: EnumDisplaySettingsExW, ChangeDisplaySettingsW (same offsets) and
   GetMonitorInfoW (MONITORINFOEXW, 104 bytes).
5. **IDirect3DDevice9::QueryInterface / IDirect3D9::QueryInterface.** D3DX9_43
   (at `d3dx+0xc8d64`) asks the device for IID_IDirect3DDevice9Ex before
   creating a texture. These now answer IUnknown plus their own IID; the Ex
   IIDs get E_NOINTERFACE. The crash first showed as `<ord> KERNEL32#18`.
6. **Waitable timers** (CreateWaitableTimerW / SetWaitableTimer /
   CancelWaitableTimer; CloseHandle disarms). These reuse the
   multimedia-timer slots with flag `0x40`, signalling the timer's event
   through the winmm timer thread. A completion routine (an APC) still
   crashes as unimplemented.
7. **WebGL present into a too-small canvas** (`lib/gpu-stream-webgl.js`). The
   canvas was sized from the first RT the ring created: a 604x453 offscreen
   RT the size of the window's first client area. The 640x460 back buffer
   then failed every present. A whole-RT present now resizes the canvas to
   that RT. Growing it only was tried and is wrong: after a larger whole-RT
   present, the tutorial's 640x460 frames sat in a stale black margin
   (`final/tutorial-level.png`).

Tests: `test/test-sse2-xmm-forms.js`, `test/test-spelunky-hd-win32-gaps.js`,
plus updated DEVMODEW offsets in the four display tests.

## Imports that would still trap

WININET (HttpEndRequestW, InternetWriteFile, HttpQueryInfoA,
InternetCrackUrlA, InternetCanonicalizeUrlA, InternetGetConnectedState),
dbghelp (MiniDumpWriteDump, SymInitialize, SymFromAddr), ws2_32
(getaddrinfo, WSAAddressToStringA, freeaddrinfo), RtlCaptureStackBackTrace,
GetRawInputDeviceInfoA, GetRawInputDeviceList. None was reached on the route
above. D3DX also imports GetFileSizeEx and some msvcrt entries.

## Hypotheses ruled out

- "`KERNEL32#18` is a missing ordinal export": it was the unimplemented
  device QueryInterface reached through D3DX's vtable call.
- "The 8-bit desktop is real": it was the DEVMODEA layout written into a
  DEVMODEW.
- "The title stall is a DirectSound deadlock": no DirectSound, waveOut or
  dsound.dll load appears in batches 46k–48.5k, and T1 makes no API calls at
  all. T1 is busy mixing, not blocked. Which output the mixer feeds is still
  unidentified.
- "It depends on the Worker backend": `--threads` shows the same present-rate
  dip around the title.

## Browser slowness: dynamic vertex-buffer ring (2026-12-14, run 20261215T0112Z-gm-perf)

- Room speed is 30 in all 33 rooms of `data.win`.
- The runner draws through one dynamic vertex buffer of 0x60000 bytes, rotated
  over three buffers, once per frame:
  - `Lock(0, 0x60000, DISCARD)` for the first batch, then for every following
    two-triangle sprite `Lock(off, rest of buffer, NOOVERWRITE)` (0x1000),
    a 144-byte write, Unlock, `SetStreamSource`, `DrawPrimitive(TRIANGLELIST, 0, 2)`.
  - About 15 locks and draws per frame in the measured gameplay.
- The d3d9 GPS treated every locked byte as dirty and re-sent the whole locked
  remainder before each draw: ~350 KB per draw, ~5 MB per frame. The box
  Chrome render stats showed 2.7-2.8 GB uploaded in 30 s.
- Fix (`$d9g_buffer_lookup`, src/09akg-d3d9-gps.wat): a cached buffer sends
  only the dirty bytes the draw reads (`[voff, voff + vcount*stride)`, index
  range for the IBUF). The rest stays dirty and the slot's seq stays stale
  until a draw reads it, so it is exact. The executor never reads other bytes
  (`drawBytes`, lib/gpu-stream.js).
  - Box Chrome (SwiftShader, Threads, 30 s, 2 reps): uploadBytes
    2.85 G / 2.76 G -> 59.6 M / 59.7 M; render drain 3.8-5.1 s -> 3.3-3.5 s.
  - Presents/s stayed 17.9-19.2 on the box: there the SwiftShader renderer
    and the 4 vCPUs bound the frame, so this box cannot show the gain a real
    GPU machine gets from 47x fewer bytes per frame.
  - Headless software-executor A/B from the same snapshot: PNG identical
    (fd24f18cfe3b), same API count.
- Headless fixed-work numbers with `--tick-ms-per-batch=5` are a poor model
  of HD gameplay: the guest clock runs ~6x faster than the game renders
  (~214 batches per present), so T1's audio mixing, proportional to guest
  time, dominates (`th_sse_rr` 17%). Use browser numbers for frame cost.

## Real-GPU browser A/B of the VB upload fix (2026-12-14, run 20261215-browser-pass)

M1 laptop, Chrome 158 headful, Threads, load 3.3-5.3. Two worktree builds:
origin/main (with 4164b972f) and 4164b972f~1, each on its own dev server.
Two holds per arm, alternated. Each hold reaches 1-1 through START
(`scripts/sphd.sh`, wall-clock but checked by screenshot): wait for 600
presents, Enter x3 to skip the intro, Enter to drop the player, hold Left
4 s (he stops between TUTORIAL and START), Right 350 ms, Up 1.5 s. Then 50 s
of left/right/jump/whip. Levels are random, so the scene differs per hold.

| Arm | Hold | fps median / p10 | guest ms/present | render uploads MB/s | drain ms/s |
|---|---|---|---|---|---|
| with fix | a | 21.5 / 16.7 | 44.6 | 0.93 | 12.1 |
| with fix | b | 23.0 / 21.9 | 33.5 | 0.83 | 11.9 |
| parent | a | 23.5 / 17.6 | 41.1 | 117.0 | 19.3 |
| parent | b | 25.2 / 21.0 | 37.1 | 127.1 | 19.6 |

The fix works as claimed on a real GPU: uploads fall from 117-127 MB/s to
under 1 MB/s, and render drain falls from 19 to 12 ms/s. Frame rate does not
move, and the arms are inside each other's spread. The guest main Worker is
saturated in every hold (944-960 ms/s), so HD is guest-CPU bound at about
22 fps against room speed 30. Spelunky Classic (non-HD, same route,
1 hold) runs 59.05 / 58.1 presents/s, which is 30 steps/s and full speed.

## Open

- Identify the audio output and why T1 mixes thousands of samples per turn
  under the section main needs. That is the cost behind the slow title at
  coarse ticks.
- Gameplay levers, ranked in the run's report:
  - Dedicated threaded handlers for the hot scalar SSE/SSE2 forms, so they
    leave `th_sse_rr`.
  - Uop support for `fs:` movs, `rep ret` and the scalar SSE moves and
    conversions.
  - Measure `--uop-icall` on the bytecode loop.

## CPU6412 fold/return prototype (2026-12-15; rejected)

The prototype is unlanded. Fresh branch-clock HD gameplay snapshots pass
same-source save/restore verification, and complete-END C/V captures preserve
fixed work, complete APIs, presents, PNG, HOST and register/FP state, plus the
full nonprivate guest projection. Own-source FULL memory/original GHASH and
all prepared mutable globals pass. Raw cross-source translation/global
inequalities are retained; this is not raw whole-state equality or a change
to the published hash policy.

The 213,550..214,550 window has 3,933,486 main blocks, 5,012 APIs and five
presents. It executes **zero Delphi fold services**: its candidate lever is
retention of poor return landings. Main is actual Win32 TID 1. Active audio is
TID 2/internal 1 (3,452,276 blocks); timer TID 3/internal 2 performs 200 blocks.
Classic differs: its active music is Win32 TID 3/internal 2. Audio is never
credited as main-thread improvement.

On the quiet box, source-isolated same-mask C/V/N medians show **−0.1325%
main instructions and −0.1225% whole-window instructions**. Three interleaved
repetitions and nulls are retained. The second variant main repetition is
+0.7281% against its paired control; C/N whole-window peak-to-peak spread is
0.6855%. This is insufficient evidence of a material gain. Classic's
source-isolated whole window regresses +2.1258%, so the two-game candidate is
rejected. Stock-control HD PMU was never started after the local driver hit
its disk guard; no 72-sample complete-matrix claim is made. The already
submitted Classic stock batch was recovered by files only. All unique box
evidence was verified before `bx_gkdakd8j` was archived at 09:44:51 UTC
(stop `stop_c8580db5cd743e78`, expiry 10:22:09).

These are short headless fixed-work assays, not a browser FPS result. The
roughly 22 browser fps/main-CPU bottleneck above remains unresolved. Prepared
V8/SpiderMonkey native captures and negative arms are retained. See the dated
CPU6412 section in [the Classic note](spelunky-classic.md), the reusable
[HD preparation recipe](../perf/recipes/spelunky_classic_hd/folds-6412/README.md),
and ignored run `scratch/runs/spelunky-cpu-20261215T6412/`. The recipe remains
`game-preparation`; five presents do not satisfy the canonical measurement
window. No optimization or private-hash-policy change is enabled.

## 2026-12-15 CPU6596: no HD fold execution; new caller candidate rejected

No optimization, DFOLD activation or new HD speedup landed. CPU6596 verified
CPU6412's sealed replay/native identities and the retained media, then gathered
fresh diagnostic instruction samples from the **original 4bb8cd7f capsules**.
All four Classic/HD common-mask C/V replays preserve their own complete
original END/FULL/GHASH. These five-present HD assays remain preparation,
not current-main active gameplay or a canonical performance window.

HD is a GameMaker Studio 1.4 C++/SSE2 runner. All three instances have zero
DFOLD counters at both original capsule boundaries. Whole-window sampling
across all guest instances instead
finds `$uop_fast` 18.09% self, software shader/output work among the largest
consumers, and `$uop_run` 3.59% control/4.14% old variant; no executed DFOLD
service appears. The busy-box samples are attribution only. The unchanged
return-chain native body and larger entry/validator bodies in paired
TurboFan/Ion captures cannot be presented as an HD helper-fold gain.

The new experiment is confined to recognized Delphi CALLs within caller
regions and single-validation native recovery; no generic link work or HD
GML/SSE fold was added. Corrected source-isolated v2 at **8d1d0dc9** keeps the
same defaults, layout, data and explicit common mask in both arms. It improves
coverage in 78/100 synthetic Classic caller cases and passes 14,157
architectural budget cuts, but fails the stricter host-state gate: a natural
budget-3 decline/continuation cut in a CALL/fold/return fixture leaves
steps253/254 in actual Send frame methods and
across a real COM callback, and production caller diagnostics differ. All raw
512-MiB/global inequalities are retained and classified; no bound/history
mask is accepted. See the [CPU6596 Classic section](spelunky-classic.md) for
the causal evidence and its limits. This proves a strict qualification failure,
not a changed HD output or measured HD regression.

No new HD gameplay capture, candidate quiet C/V/N run, or candidate paired
native qualification was attempted after the exactness failure. The separate
fresh Classic boot closed on an unknown incoming SIGTERM before its requested
save; neither that failed scope nor CPU6412's archived box was retried.
Box/state/expiry/stop receipt for CPU6596 are all **null**. The
[HD recipe](../perf/recipes/spelunky_classic_hd/folds-6412/README.md) remains
`game-preparation`; the HD performance objective is open. Evidence is in
`scratch/runs/spelunky-cpu-20261215T6596/`, with `result.json` sealed last.


## CPU6632 bounded follow-up (2026-12-15)

No HD code, default, renderer or corpus change landed. HD remains GMStudio C++
with zero Delphi-fold activity in the retained preparation evidence. A new
Classic/HD quiet A/B was not earned: this run makes **no HD-neutral or <=1%
regression claim**. The callable-helper objective remains open.

The [Classic CPU6632 diagnosis](spelunky-classic.md) identifies why preserving
guest blocks alone does not preserve host state: cold entries refill the
quantum, cached entries charge it and update history, and threaded RET can
enter a caller landing that the in-program service skips. No global mask,
post-run reset or generic laptop-owned control change was used.

A separate unpromoted `dfold_tick` counter-selection experiment changes only
one Wasm body; every other function/section/default/layout is byte-identical.
It passes 156 direct cases, 14,157 caller cuts, existing focused checks and ten
natural cuts with all 512 MiB/5,150 globals exactly equal, including actual COM
invoke and production Send frame method controls. This is helper/control
evidence, not HD gameplay or full SendMessage/vblank integration. V8/SM native
counter code grows; no CPU conclusion follows from size. Neither candidate is
enabled. Both predecessors' negative evidence remains unchanged.

Evidence/recovery is in `scratch/runs/spelunky-cpu-20261215T6632/` and the dated
recipe addendum. All 325 predecessor artifact pins rehash correctly. The old
unknown-SIGTERM scope remains closed and unretried. No fresh gameplay producer,
snapshot or quiet box was started; ID/state/expiry/stop receipt are null.
Existing 18/5-present preparations remain noncanonical. Both new admitted
finite scopes closed normally with both EOFs. A separate accidental out-of-slot
CLI-help extraction remains an explicit admission negative.

## CPU6652 fresh preparation and bounded HD capture negative (2026-12-15)

The [Classic CPU6652 section](spelunky-classic.md) records a concrete entry and
return repair with exact canonical Classic C/V state and new chain coverage.
It uses stock `0x666ffdb7` in both arms, without legacy DFOLD activation or
generic CALL/RET/compiler changes. Those results do not establish an HD gain.
HD remains the GMStudio C++ runner; zero activity must be checked on its actual
new canonical arms, not inferred from the old five-present preparation.

Fresh source-specific HD snapshots at 213550 produce a black preparation
endpoint. Ordinary unchanged 1,000-batch continuation reaches healthy gameplay
at 214550; verified C/V input snapshots retain exact memory/globals and their
own fingerprints. No fingerprint was edited. A 24,000-batch pilot has only 99
new presents and remains a gate negative. A 26,000-batch pilot has 107 and a
healthy endpoint, but is not a canonical production capsule.

The new control producer `canonical-hd-c-26000-v2` was admitted at
2026-12-15T20:08:57.097Z with independent finite custody, ALL3, original
1,000-block batches/tick5, complete crossings and stock flags. Its requested
window was 214550..240550. CLI max-seconds stopped after 8000 seconds at batch
234156: only 19,606 of 26,000 requested batches. Raw stdout present counters
1484..1565 differ by 81; these are not a complete native-END work qualification.
The selected PNG shows healthy cave gameplay, but no final MARK, complete
recorder index, endpoint state or original END/FULL/GHASH qualification exists.

All eight actual Workers exit; four scanners join with code0 during finite
cleanup. `scanner-joins-negative.json` explicitly fails because the recorder
is incomplete. The CLI remains until its unchanged supervisor deadline:
audited SIGTERM at22:28:57.103Z, SIGKILL at22:29:02.107Z, closed22:29:02.250Z.
Both EOFs are observed, no processes leak, and the independent watchdog confirms
all known identities absent. Minimum available RAM is2886.38MiB and disk is
2,015,846,400 bytes. No resource guard triggers. This deadline has a known owned
sender; no cause is invented for the post-loop wait or for older unknown signals.

The separate unadmitted `canonical-hd-c-26000` queue was deliberately cancelled
and closed before any guest existed. Neither closed scope is retried or contacted.
The old unknown incoming-SIGTERM scope likewise remains closed and unretried.
No HD V producer or quiet measurement was launched. Strict C/V, FP/pages/HOST,
canonical zero-fold activity and instructions:u remain unearned. Incomplete
capture does not establish a game-output bug or a performance regression.

Evidence is in `scratch/runs/spelunky-cpu-20261215T6652/`. No HD-neutral or
<=1% regression claim, CPU gain or enabled source change is made. Publication
is documentation only. CPU6652 box ID/state/expiry/stop receipt are null.
`canonical-hd-c-26000-v2-bounded-negative.json` pins the disposition and
`canonical-hd-c-26000-v2-visual-inspection.json` pins the selected screenshot.
The dated recipe addendum identifies the retained inputs and remaining gates.

## CPU6844 recorder shutdown cause, source-only negative (2026-12-15)

CPU6844 reconstructs the failed producer's actual virtual sources from its
pinned Git and selective-recorder overlay. Their SHA-256 values match
`audit-2404482-0.json`: recorder `98bf6630b587b65b...`, CLI
`674cedd48bb12501...`. The physical stock sources also retain the same
finalization order. No old endpoint was contacted or failed scope restarted.

There are two causes to distinguish. The original CLI's 8000-second bound
stopped at234156, so it never emitted the required240550 MARK. Separately,
`capture-observer-joined-v4.cjs` creates four referenced intervals, clearing
each only when its scanner exits. With no final MARK, the CLI defers
`recorder.finish()` to its process `exit` handler. Finish normally stops the
scanners; the intervals prevent that exit handler from running.

At8100 seconds the observer cleanup writes scanner generation -1. The four
scanners really exit0 at22:23:58.062Z, releasing those intervals. The retained
source-view audit records exit code1; its exit handler was registered before
the CLI's finish handler. Finish then calls the full dirty-chunk scan with
its original four-worker array: it resets done to0 and increments generation
-1 to0, then waits for four workers that have already exited. The scan loop
has no refusal or fallback for this state. This explains the later finite
supervisor TERM/KILL without inventing a game or memory-pressure failure.
The original final main-thread stack/control words were not sampled; the
dead-scan attribution is a causal source reconstruction supported by that
exit audit and real Worker chronology.

`scratch/runs/spelunky-cpu-20261215T6844/recorder-order-model-v2.json` records
four passing source-only Node24 VM controls. They execute the full stock and
exact historical loaded recorder, old observer, and actual CLI exit-handler
registration. Simulated Workers/timers/files reproduce both the dead scan
and successful explicit finish before scanner retirement. These are ordering
controls, not fresh native Worker joins or a qualified producer repair.
`diagnosis.json` pins the inputs and CRC-decoded final retained segment20;
this selected-segment inspection does not qualify whole-stream grammar/END.

The required correction is explicit recorder finalization while scanners are
alive, followed by actual joins before process exit, with failure cleanup and
finite scanner bounds consistent with the fresh declared CLI/supervisor
bounds. Early finalization still needs an explicit incomplete-window failure;
a prefix with an END must never pass the original endpoint requirement.
No such producer repair is adopted or runtime-qualified in CPU6844.

This publication takes the concrete negative-findings path. Work stayed
source-only behind active D3DTex6644; no compiler, guest, native Worker test,
queue, or quiet box was launched. Original214550..240550/26000/batch1000/tick5
and input remain required, as do all512MiB/everyglobal/FP/grammar/END/FULL/GHASH/
HOST gates. No HD C/V pair, <=1% regression result or CPU gain is earned.
The authentic perf suite has no `spelunky_classic_hd` directory; it was not
created or relabeled. Box ID/state/expiry/stop receipt are null.

## CPU6860 recorder completion repair (2026-12-16)

The CLI now explicitly awaits recorder completion in its main promise's
finally path: finish the original stream while scanners are alive, request
scanner stop, await every actual exit (and any requested terminate promise),
then allow process exit. The recorder refuses a missing scanner within a
finite scan bound and has a finite exit-join bound. Repeated finish/close
cannot rearm stopped scanners. Missing the original final MARK records an
error; a valid partial END is not successful completion. Max-seconds remains
failed even if an earlier recorder window completed.

This repair has actual Node24.22.1 qualification in
`scratch/runs/spelunky-cpu-20261215T6860/`: twelve real Worker controls cover
raw/gzip success, early cutoff, producer error, cancellation, unstarted
window and bounded missing-scanner refusal. Each observes four actual
scanner exits; the forced arm awaits the actual terminate promise. Complete
streams replay through FULL and guest checks. Five real CLI controls cover
success, early cutoff, max-seconds, cancellation and producer error with six
actual Worker exits and every requested termination joined. All scopes
require actual close and both pipe EOFs. Referenced observer intervals
recreate the diagnosed keepalive cycle; the four VM models remain simulated
controls, not the qualification.

The maintained real-Worker contract is discovered in the unit tier. All nine
focused recorder tests and the required Node24 flock build passed under
ordinary ALL3 admission after the GL capture closed. The first focused
attempt failed because the absorb-copy test compared serial/worker scanner
IDs as content statistics; its replacement asserts scanner inventory
separately and retains all original WARP/memory/global/endpoint comparisons.
Earlier authored fixture failures and their closed receipts are retained;
they are not successful qualification. No historical final stack is inferred.

The two V16 helper source files remain unapplied and stock. Fresh pinned-Git
C/V compiles and the100+275 caller checks/21752 cuts pass, but these are not a
CPU gain or a qualified original-game pair. The original fold-helper and
chained-return goal, stock flags, full-state/crossing/fault/SMC/callback/Send/
COM gates and strict quiet CPU/null/noise requirements remain in progress.
No compiler-region widening, new global/layout or transport change is added.
No benchmark box has been created at this stage (ID/state/expiry/stop receipt
null), and there is no deployment.

The historical8000-second HD cutoff at19606 batches is still an incomplete
route, separate from the cleanup deadlock. Original214550..240550/26000
batches, batch1000/tick5 and every original input remain required; no prefix
is accepted and no deadline is extended. A fresh complete HD C/V pair and
<=1% exact-state regression check are still required. The authentic perf
suite still has no HD directory; none is created or relabeled here.


### CPU6860 fresh Classic pair and HD preparation (2026-12-16)

The genuinely fresh source cohort is pinned to
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`; subsequent shared-main
commits are not relabeled as this cohort. Classic's original29400..29700
C/V300-batch pair now passes both complete native producers, real Worker
exit/terminate joins and both EOFs, full replay, all512MiB/every raw global,
FP/FULL/GHASH/END, host effects, original crossings/work, grammar and all25
fold-counter-writer gates. Both produce126 new presents and identical final
PNG. Fresh original-payload tracing proves618720 return-helper executions
(instance0/thread1); the untraced control records zero markers. The trace
changes only that helper body and preserves every non-code section and
complete replay state. This is coverage, not timing or proof of every next
S1 selection. Evidence: `fresh-source-ff8f0f9eb993/original-classic-pair-qualified.json`
and `current-canonical-trace-continuation-qualified-v1.json` beneath
`scratch/runs/spelunky-cpu-20261215T6860/`.

All four HD full/bounded four-batch calibration producers and both same-arm
strict comparisons also pass. The original HD control26000-batch producer
was admitted at18:03:46 UTC with its predeclared21400-second native and
21000-second guest bounds; its complete pair remains pending. Original
214550..240550, batch1000/tick5/input, every state/host/fault/SMC/callback/
Send/COM gate and the separate failed historical8000-second cutoff remain
unchanged. No shortened route, deadline extension or old endpoint reuse
is accepted.

V16 is still unapplied. Both original games, native and actual measured-tier
evidence and quiet interleaved instructions:u C/V/EXACT unchanged-null with
strict gain/noise and exact HD<=1% gates are required before a CPU outcome.
No quiet box has been created at this stage (ID/state/expiry/stop receipt
null). The authentic perf-suite Classic entry is still game-preparation at
SHA-256 `42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`;
the HD directory remains absent. These observations do not promote either
recipe or claim CPU-time/FPS gain.

### CPU6860 completed recorder repair and helper CPU qualification (2026-12-17)

Run: `scratch/runs/spelunky-cpu-20261215T6860/`. Recorder repair published as
`2da9200cf` (strict pull/push merge `b2687ae12`). The producer now completes the
original final MARK/hash/GHASH/END before scanner retirement, awaits actual scanner
exit and terminate promises, and only then permits process exit. Twelve real Worker
controls (success/early cutoff/error/cancel/unstarted/missing scanner, raw/gzip), six
real CLI controls, discovered unit coverage, nine focused tests and the full Node24
flock build pass. Incomplete/max-seconds scopes remain failed even if a prefix END
exists. The historical final native stack was not observed; the old four VM models
remain simulated controls, not repair qualification.

Fresh C/V builds and both games were genuinely re-booted at sealed source
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`, with stock `0x666ffdb7`. This is the
experiment's exact source, not a claim that later shared-main commits were measured.
All 375 caller cases/21,752 natural cuts, original fault/SMC/callback/Send-frame/COM
gates, FP observers and 25 guarded counter writers pass; full SendMessage/vblank
integration is not claimed. Classic retains original 29400..29700, 300 batches of
100000 and 126 new presents. HD retains original 214550..240550, 26000 batches of
1000, tick5, original input and 107 new presents. Every original crossing, full
512MiB, every raw global (5151 per instance: Classic4/HD3), FP, HOST, fixed work,
grammar, END/FULL/GHASH and matching named end PNG pass in both C/V pairs. Each
original producer joins all eight actual Workers (four scanner natural exits and
four actual terminate promises), both EOFs, normal0 and no leaks. The earlier HD
8000s/19606-batch cutoff stays failed and separate from the cleanup defect.

The canonical trace-only helper module records 618720 return-helper entries
(diagnostic activity key `0:1`: 618720), with exact final state. This is coverage, not CPU
evidence or proof of a subsequent S1 pick. V16 changes neither globals/layout,
compiler regions nor pending transport.

All 36 predeclared quiet instructions:u samples completed in their original
interleaved C/V/EXACT order: three rotated repetitions for each game and all/main
scope, unchanged-null module and replay. Eight real complete-END local trials were
used only to plan finite bounds. Nine-sample grouping was refused before allocation;
the new twelve three-sample jobs were sealed before launch (90s sample, 550s batch,
600s API; no extension, prefix acceptance or accepted-batch repetition). Raw PMU
receipts prove actual Node PID/start/euid, FIFO ACK, inherited user-only counting,
at least 99.99% running and exact original END/full state/work. Local wall and incidental CPU
fields are not final performance evidence.

| Game | Scope | V16 instruction gain | EXACT-null delta | Largest arm range |
|---|---|---:|---:|---:|
| classic | all | -0.281150% | 0.017247% | 0.042249% |
| classic | main | -0.480757% | 0.019670% | 0.075587% |
| hd | all | -0.016564% | 0.002532% | 0.062531% |
| hd | main | 0.043221% | -0.145973% | 0.277640% |

Strict Classic above-noise/every-round acceptance: **FAIL**.
HD exact-state <=1% every-round/median regression gate: **PASS**.
This is a genuine fixed-work performance negative; **V16 remains unapplied**.
The recorder repair is retained. No CPU-time, FPS, browser or ARM gain is inferred.

Native evidence contains all six fresh forced captures (Node24/V8 TurboFan and
SpiderMonkey Ion, both C/V) and four separate original-game measured-Node captures
with actual observed tiers. Classic return-helper materialized only Liftoff; HD
materialized no new helper functions. Actual entry/opt-entry code grows128 bytes
in both games; these static observations do not assign the measured CPU delta.
Manual native findings are in `manual-native-review-v1.json`;
module hashes, engine versions, code/tier offsets, commands and complete custody
receipts are retained. Forced engine versions: node24 Node v24.22.1 / V8 13.6.233.17-node.58; v8 V8 version 16.2.39; sm JavaScript-C163.0.

Owned quiet box `bx_4ef8k42f` (AMD EPYC,
4 cores) has verified API creation 2026-12-17T00:20:35.970Z, expiry
2026-12-17T03:20:35.970Z, and was verified **archived** at 2026-12-17T00:41:18.557Z, after
SHA/length-verified unique evidence backcopy. Stop receipt: `stop_591896af73027066`.
Independent detached watchdog actually joined with both EOFs and no surviving
process. No foreign box was acted on.

Authentic perf-suite status is unchanged: Classic still has only its historical
`game-preparation` recipe (SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`);
HD has no perf-suite directory. These qualified run-local replays and CPU-negative
measurements do not silently promote either suite. Recovery recipes and exact Git
plus relevant binary diffs/new-file patches remain with the run; no binary or run
artifact is committed.


## 2026-12-17 — CPU6948: CopyRecord continuation bounded negative

Run: `scratch/runs/spelunky-cpu-20261217T6948/`. This is Windows98 emulator
compatibility/performance work; guest code/input/memory observations establish
how the original game runs. The sole new candidate is **unapplied**. V16 remains
a measured CPU negative (+0.281150% Classic all / +0.480757% main instructions),
not an accepted baseline. No second optimization was attempted.

Canonical experiment source is Git `a7e8c94e1f655bea8476d2faae22612799aa7fff`,
strictly pulled before work, plus only the owned explicit patch. Foreign WIP was
excluded by the sealed Git source loader. Later peer main changes are not claimed
as measured. Only `$th_delphi_rtti` changed: successful CopyRecord would return
directly into an existing cached opcode-470 uop head, avoiding the threaded RET
and its second dispatch. No new globals/helpers or broad entry/exit probes.

**Why it fails:** the safety check requires the page's settled no-bump bit and
then a live opcode-470 destination. The only stock `page_nobump_mark` caller
marks nonzero `uop_try` verdicts (settled declines/dead heads); a live map or
successful install returns zero. Installation retires the page entry. The
original Classic300 diagnostic recorded **0 committed continuations**.
Of 760999 probes reaching destination checks, 405771 fail no-bump; the remaining
355228 pass opcode470 but fail the live map lookup. No committed continuation
remains. Detailed stage counts and exact-state receipt are in `trace-coverage.json`;
`causal-review.json` retains canonical source excerpts and hashes. The fresh
natural caller coverage test also failed: all 509 surviving lookups declined at
the no-bump gate, with no committed continuation. Its 738 full-memory/raw-global
comparisons passed, but that is **not positive path coverage**. The earlier 1856
zero-coverage caller comparisons are likewise not seam acceptance. Failed scope
closed exit1 with both EOFs; no old endpoint was reused. No bit, flag, budget or
hotness counter was forced to manufacture coverage.

All four current C/V replays qualify the original CPU6860 Classic 29400..29700
(batch 100000) and HD 214550..240550 (batch 1000/tick5) unchanged inputs. Every
original START/MARK/complete-END/FULL/GHASH, complete 512MiB, every 5151 raw global
in all 4 Classic / 3 HD instances, all original FP crossings, work and API deltas
match. Classic retires 206733083 blocks / 126 presents; HD 191641709 / 107. Original
native HOST/API/GPS/PNG and all original 8-Worker actual exits/awaited joins were
authenticated separately; these are reused producer proofs, not new replay
Workers. Recovery recipes and exact input/module pins remain in the run.

Matching local V8 TurboFan and SpiderMonkey Ion captures precede any performance
claim: helper code grows 21056→21952 / 5923→6450 bytes; entry handlers and RET stay
unchanged. Separate ordinary Node24 `--predictable` C/V captures on both exact
game routes retain **actual** observed tiers, code and spills in
`manual-native-review.json`. Classic actually materializes this helper in Liftoff (9088→10432 bytes)
and TurboFan (15680→15808); HD never materializes it in either arm. Entry/opt-entry,
RET and branch-end code sizes match between C/V in each game. Local forced
engines are V8 15.7.57 and SpiderMonkey JavaScript-C158.0; actual Node is
v24.22.1 / V8 13.6.233.17-node.58. Forced tiers are not actual-tier evidence. Static
size and local wall times are not dynamic CPU results. No quiet box or PMU trial
was allocated: box ID/state/expiry/stop receipt are all null. Thus this is a
coverage/causal negative, not a new measured instruction-regression claim.

The full canonical `test/test-delphi-fold.js` suite passes, including cold,
partial and SMC cases; unit discovery passes. Node24 flock `tools/build.sh`
compiled the candidate, then stopped at callback-census because the changed
helper's lifetime/writes/targets require review (38 later steps not started).
This failed build is retained honestly; no code or test is landed from it.

Next causal target for a separate assignment: inspect the existing
`bx_hot_bump/uop_try` transition **after** its original hotness/page-resolution
effects, and prove a real live destination before designing a fold return
continuation. Do not retry this gate, drop its effects, repeat V16, or infer a
CPU gain from endpoint equality.

Earned perf-suite status is unchanged: Classic remains historical
`game-preparation` (recipe SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`); HD
has no perf-suite directory. These run-local qualifications do not promote
either game. `RECOVERY.md`, owned source/new-file patches, relevant binary diff,
failed scopes and final `result.json` stay ignored in the run.
## 2026-12-17 — CPU6984: HD verification resource stop

Run: `scratch/runs/spelunky-cpu-20261217T6984/`. The one CopyRecord continuation
candidate remains **unapplied and CPU-unqualified**. Its positive natural caller
and actual Classic seam coverage, anchored callback/write/target review, focused
controls, forced V8/SM native captures and passing exact-candidate Node24 flock
build are described in [the Classic dated note](spelunky-classic.md). This is
Windows98 emulator compatibility/performance work; original guest behavior is
observed only to implement the emulator. No second candidate was attempted.

CPU6860 fixture reuse was refused before execution: current module/export and
HOST/importer compatibility differed. Fresh control named-module verification
therefore booted the original HD route, with unchanged214550..240550 window,
26000 batches, batch1000/tick5, stock0x666ffdb7 and original balanced input.
Its canonical source is Git `8f35a35e485e39090e8ce5e356d670e456f422b7`, including
recorder endpoint-drain fix `ed3a520eb`; foreign WIP was excluded. Named module
SHA256 is `225c6d8279a5e95b89492ebf487bad873df234c769fa3c255a17bbc568abcb7d`.
Compiler-name output and raw modules have separate pinned identities. No
fingerprint, layout, importer, executor or META substitution was made.

The enclosing `native-followup-v1` scope was admitted06:20:10.750 UTC with its
original5800-second bound, ALL3 custody,4500MiB/1850MB admission and2500MiB/
1700MB continuous floors. At06:23:46.064 its disk guard measured1677893632 free
bytes, below1700000000, and terminated the process group. Both EOFs, SIGTERM,
no leaks and subsequent absence of all23 tracked PIDs are retained. The HD A/C/R
partial output files and raw all7003-global observations survive, but the outer
scope lacks normal completion, final verification verdict and accepted complete
Worker-join proof. They do **not** qualify the game or a replay input. No stale
endpoint was contacted, bound extended, guard lowered or peer interrupted.

The successful earlier named Classic control snapshot proof is not an HD result
or C/V acceptance. Neither a fresh WARP nor START/MARK/actualEND/FULL/GHASH,
FP99/every-original-crossing two-game proof was completed here. Actual measured
Node tiers and all36 quiet interleaved instructions:u C/V/exact-byte-null samples
remain unperformed. Forced native code size is not a CPU result. There is no
new semantic counterexample, measured instruction regression or HD<=1% claim.

Only own closed HD duplicate outputs S2/C-end were losslessly encoded against
retained S/A-end bases, with actual-file SHA and byte roundtrips before retirement.
This storage proof does not promote the failed scope. Original inputs/modules,
unique output and recovery bases remain. `RECOVERY.md`, owned patches and
`disk-guard-bounded-closure.json` preserve recovery and the exact missing gates.
No box was created: ID/state/expiry/stop receipt are null. The authentic perf
suite still has no HD entry; Classic remains historical game-preparation.

The final custody review separately records a668ms peer handoff for the earlier
focused unit scope: its3500ms retry loop lacked an explicit post-release cooldown.
That scope does not earn fair3500ms compliance. No completed receipt/script is
rewritten or CPU qualification inferred from its passing unit comparisons.

## 2026-12-17 — CPU7148: fresh native C/V passes; no replay/CPU qualification

Run: `scratch/runs/spelunky-cpu-20261217T7148/`. The same sole reachable6984
CopyRecord continuation remains **unapplied and CPU-unqualified**. This work
observes original guest behavior to implement the Windows98 emulator; no second
candidate, generic CALL/RET/SEH/PIC edit or6948/V16 retry was attempted.

Fresh HD control and candidate native A/C/R verification passes the original
214550..240550/26000 window, batch1000/tick5, branch clock, stock0x666ffdb7 and
original input. Canonical Git source
`a2d614fdfeb45241f252b7acfd2e44579db073b1` includes recorder `ed3a520eb`, excludes
foreign WIP and is compatible with the separately pinned6984 modules. This is a
fresh boot/capture/restore proof, not reuse of CPU6984's failed partial HD scope.

Both arms compare all512MiB and every7003 actual mutable/immutable global cell
across three actual instances at START and actualEND, snapshot restore and
roundtrip, original work, META, HOST/GPS and PNG. Complete physical shared-heap
authority graphs have a checked identity bijection; their identity bytes are not
asserted equal or rewritten. Actual A/C API sequences each match C/V byte for
byte:2571386 bytes/89660 lines, SHA256
`f8e97084badaa4e2bfa9c2a81a17b4c64b01ac5ca1c5424bf63a6dcaa7b6c7aa`.
All24 actual Worker exits and24 awaited joins complete; outer exit0, both EOFs,
no leaks. Correct ALL3 admission was07:50:29.399 UTC, release07:59:53.374;
entry5237.75MiB/2293387264 bytes, fixed5800s bound, minimum sampled disk1872125952
bytes above the unchanged1700000000-byte guard. The original CPU6984 HD
partial remains permanently unqualified and is not a semantic/performance negative.

The separate real outgoing SendMessageA/CopyRecord/vblank integration passes
all178 actual crossings in its two-instance controlled caller, with full memory
and actual raw cells including99 FP globals. Synthetic Node automatic LF/TF and
forced V8/SM disassembly also complete; neither substitutes for actual HD game
crossings or measured game tiers. Details and limits are in the Classic7148 note.

Before any HD WARP was launched, the fresh Classic control recorder failed:
inherited6860 `--replay-sync-exports=ranges-heavy` is unsupported by the canonical
recorder. Exit1/BOTH_EOF/noLeaks and PID absence are preserved. Preflight checked
source/module hashes but missed recorder command-grammar incompatibility. No
START/MARK/actualEND WARP boundary was produced. The sole candidate stopped
without retry or adoption; prepared dependent drivers were never executed.
This setup failure supplies no candidate semantic or performance counterexample.

Own closed duplicate envelopes/reports were compacted only after exact-byte
recovery into new files and SHA checks. Raw control recovery bases and protected
old inputs/modules remain; nested recipes are in `RECOVERY.md`. No maintained
code or test changed and no new full build is claimed. Full two-game
WARP/FULL/GHASH/FP99/every-original-crossing qualification, actual game Node tiers
and quiet C/V/exact-byte-null CPU measurements remain missing. No HD<=1% claim
is earned. No Boat box: ID/state/expiry/stop receipt null. The perf suite still
has no HD entry; Classic remains historical `game-preparation`.

## 2026-12-17 — CPU7184: harness repaired, Classic time bound (HD not run)

Run: `scratch/runs/spelunky-canonical-capture-cpu-20261217T7184/`. See the CPU7184 section in
[spelunky-classic.md](spelunky-classic.md) for the complete scoped outcome.
The same sole6984 continuation remains unapplied and eligible. CPU7148's
canonical-constructor rejection of unsupported `ranges-heavy` stays preserved
as a pre-START/SNAP harness error, not a semantic/CPU rejection.

New run-local canonical all/all drivers passed actual constructor oldRED/newGREEN,
full512MiB nested import/export change and missing-sync/coverage controls, plus
existing retained-input and ROOT7088/ed3 MARK/END/clock regressions, before any
original. The fresh Classic control START matched the authenticated7148 native
full512MiB/all7003raw x4 proof exactly. The declared2300-second CLI bound stopped
at29408 rather than the required29700; exit1/no signal/no supervisor cause/no
leaks/BOTH_EOF,8 actual Worker exits and8 actual joins. Original MARK/actualEND
were absent. Partial FULL/GHASH values, crossings and the terminal29408 PNG do
not qualify that original300-batch window. No capture configuration or bound
was changed, and no retry followed the actual stop.

**No fresh HD capture was launched.** Prepared HD214550..240550/26000 drivers,
with fixed7200-second outer bound and2200000000B entry for transient output,
remain unexecuted proposals. The earlier7148 native HD A/C/R/full512MiB/all7003
x3/HOST/API/GPS/PNG/META/24actualWorker-join proof retains its original scope;
source/input/module fingerprints are retained and it is not relabeled as WARP,
FP99/all crossings, game-trained tier or timing acceptance. Old partialHD and
all earlier failures remain unqualified and closed.

`capture-stop-disposition-v2.json` and `RECOVERY.md` retain actual receipts,
original scripts, the explicit launcher-summary metadata correction, source pins
and recovery recipes. All protected inputs/modules/raw bases and foreign WIP
remain; no evidence or media was retired. Missing original exactness, focused
caller/fault/history/SMC, actual game Node/native and quiet C/V/null CPU gates
remain unearned. No maintained code/test patch or new full build, no CPU gain
or HD<=1% claim, no perf-suite HD entry, no deployment/DESKTOP_APPS change.
No Boat box was created: ID/state/expiry/stop receipt are null.

## 2026-12-17 — CPU7228: capture coverage prerequisite, no HD execution

Run: `scratch/runs/spelunky-feasible-capture-cpu-20261217T7228/`. See the
CPU7228 section in [spelunky-classic.md](spelunky-classic.md) for controls,
source review, recorder-cost sample and preserved caller repairs. The same
sole reachable6984 continuation remains eligible/unapplied, with no semantic
or measured CPU rejection. This is Windows98 emulator CPU/input/memory work.

All retained6984/7148 and7184 inventory entries authenticated; the relevant
source owners match the retained canonical producer. Prior7148's native HD
C/V A/C/R remains scoped native evidence. It does not become fresh WARP,
START/MARK/actualEND/FULL/GHASH/FP99/every-crossing or game-tier qualification.
No original HD process was launched, and214550..240550/26000, original input,
clock and module identities were not changed.

Fresh full512MiB authored negatives show why neither heavy/all-imports nor
guest-allocation ranges are automatically complete: nested LIGHT/alias
consumers, direct render-arena reuse/overflow, pre-window retained storage,
one-endpoint mappings and unknown writers require coverage before use.
Matching full-all positives pass. Existing guest-allocation mapping excludes
the actual two-parameter direct arena allocator. Complete lifetime/write-set
authority plus conservative full fallback for unknowns remains missing.
No arbitrary range, experimental alias, unknown-writer trust or hash/checker
weakening was selected. This is a bounded capture-infrastructure blocker;
it does not assert that every possible supported configuration is infeasible.

Original two-game exactness/native and quiet C/V/exact-byte-null CPU gates
remain unearned. No code/test adoption, full build, suite promotion or CPU/HD
regression claim. All own scopes closed with actual EOF/cleanup receipts,
unchanged bounds/floors and fair ALL3 handoff. No evidence unlink or old
endpoint reuse; protected modules/snapshots/recovery bases and peers remain.
No Boat box: ID/state/expiry/stop receipt null.

## 2026-12-17 — CPU7248: original6860 reuse blocked before game execution

Run: `scratch/runs/spelunky-original-reuse-cpu-20261217T7248/`. See the CPU7248
section in [spelunky-classic.md](spelunky-classic.md) for exact identities,
failed maintained invariants, conservative recorder controls and custody.
SAME6984 remains **eligible and unapplied**, with no candidate semantic or
performance rejection.

The genuine finalff8 HD214550..240550/26000 control capsule authenticates:
maintained WARP grammar audit finds26,001contiguous marks,4,367,373exports,
81,868imports,3instances,originalFULL/hash and completeEND at EOF. Its original
seed WASNAP, separate native START/MARK/actualEND host/global records, FP99
receipts and all8 actual producer Worker exits/joins/BOTH_EOF are pinned.
This is retained original authentication, not a fresh HD replay.

The recorded base/twin are unnamed SHA11649e90405f…/36db6dd941a4…;
final6860's named sibling b2b5733c5f21… is only the static lead. Unchanged
preparation adds1,852 immutable-cell exports and fails exact recorded-twin
derivation; raw C/V general edits lack original identity names, direct twins
mismatch export7, and the named sibling fails original WASNAP source/schema.
Six frozen host paths also differ. No identity/export/fingerprint/META/state
migration, checker weakening or new original was used to bypass these gates.

A fresh implementation of H3's conservative exact-module LIGHT proof passes
authored full512MiB alias/nested/allocation/arena/overflow/unknown-write
controls and a deliberate missing-import rejection. Four existing focused
suites pass after preserved caller repairs. Actual Spelunky names still force
107,415 of the closed partial7184's108,505 exports to full scans. The authored
512MiBsample reduces1,195scans/12,546scan-ms to1,033/10,322; this is recorder
instrumentation only, not whole-route feasibility or HD CPU evidence. No HD
original was spent on an unproved efficient policy. More precise complete
source/owner-bound authority and unknown-before-consume fallback remain work.

Required current full7,003-cell/every-crossing/FP99+raw80 qualification, actual
game native tiers and both-engine quiet C/V/exact-null gates remain unearned.
Prior7148 scoped native evidence was not promoted without source/state match.
No maintained code/test change, full build, adoption, perf-suite promotion,
deployment or DESKTOP_APPS change. Box ID/state/expiry/stop receipt are null.
Only dated existing app notes are published; evidence/result.json remains last.


### 2026-12-17 — CPU7280 binary memory effects and complete observer fallback

Windows98 emulator CPU/memory compatibility and recording work only. Evidence:
`scratch/runs/spelunky-bounded-clock-recorder-cpu-20261217T7280/`.
The SAME6984 reachable CopyRecord inside-uop continuation remains eligible and
unapplied. There is no candidate semantic or CPU rejection and no replacement.
Prior6984/7148/7184/7228/7248 inventories were authenticated before reuse;
ROOT7272 supplied a source lead, not binary authority. The7248 unnamed-original
preparation/export7/complete-name/six-host-source failures remain unchanged.

The maintained recorder now has a closed binary complete read+write proof.
It checks actual transitive direct callees/opcodes, module-defined immutable
initializer, atomic width/alignment/bounds and the actual imported Memory.
The production svc_flush closure has scalar global arithmetic/updates and one
aligned64-bit atomic RMW at the compiler SERVICE_CLOCK, with no imported callee.
Unknown instructions/imports/indirect calls/mutable bases/nesting/probes use full
synchronization. Only recorder-owned compilation from private exact bytes gets
bounded authority; same-byte external Modules do not. Import accessors resolve
once into the actual engine bindings. The native Memory buffer getter avoids
an overridable .buffer spoof. Numeric argument/result conversion now matches
native ToNumber/ToBigInt, runs once and publishes its JS effects in order.

A required counterexample changed the observation contract: actual2 C/V each
had344 full-state crossing events with different full-all vs bounded chains,
despite identical MARKs/END. A retained outside host alias is pending before
svc_flush; its binary footprint cannot publish that byte for a full-state
observer. Complete mode therefore defaults to full-memory synchronization at
EVERY crossing. This is the sound fallback for unknown complete host writes.
Explicit MARK-only observation can use the binary footprint, and its crossing
chain mismatch is a retained negative; it cannot qualify a whole original.
Every observed MARK drains pending writes. No canonical comparator was weakened.

The authored full512 matrix covers aliases, middleMARK, nested/import/MIDI,
throw and coercion paths, ring consumer atomics, arena lifetime/overflow/reuse,
wrong module, mutable base, extra opcode and binding/native-buffer authority.
Deliberate missing-sync/incorrect-footprint controls reject. Numeric controls
compare112 native outcomes and8 exactly-once conversions. Actual scanner Workers
exit AND are awaited. Authenticated7228 controls were reauthored on this recorder
and compared with fresh full-all. Old preguest caller failures, coercion rows,
resourceguard v5 closure and its old endpoints remain retained with errata.

Current authored production C/V all+complete-mode acceptance uses four actual
instances, the active service-clock facade, real ring consumer and actual
transient/persistent arenas, overflow, reuse and retirement. It compares native
and replay full512/all7003 raw cells at all344 actual crossing events, alongside
the unchanged maintained crossing comparator and flat512MiB SHA at three MARKs.
All four arms agree, with four actual scanner exits/awaited joins per recording.
These are production-module fixtures, not the requested game originals. The
ordinary snapshot preparation (standard run-depth global/wrapper plus exported
globals) is separately fingerprinted and is never called original identity or used to repair an old META/export/source gate.

The closed7184-weighted full512 census still needs full scans at every observed
crossing in complete mode. MARK-only scan reduction cannot demonstrate feasible
full-state original capture. No new Classic300/HD26000 original was admitted;
the exact routes and ORIGINAL absence of snapshot-retranslate remain pinned.
Authenticated7148 native C/V A/C/R and scoped178 SendMessageA/vblank proofs stay
historical. Current whole-original START/MARK/actualEND, FP99/raw80 EVERY actual
crossing, complete HOST/API/GPS/PNG/work, actual-game Node24 LF/hotTF and V8/SM
native disassembly, and quiet interleaved C/V/exact-null gates remain unearned.
No fold adoption, game CPU/FPS claim, NaN waiver, reset, forced-tier substitute,
perf-suite promotion, DESKTOP_APPS change or deployment. Box ID/state/expiry/
stop receipt are null. Generic recorder/tests and these dated notes are the
publication scope; Node24 focused regressions and locked full build are required.
Original14:13:29Z cap, finite ALL3 phases, resource floors and global plus sampled
3500ms handoff remain unchanged. Recovery/corpus recipe and result.json LAST
are retained in the run.

### 2026-12-17 — CPU7304 private-page observer; actual shared route still blocked

Windows98 emulator compatibility/performance work only. Evidence and recovery:
`scratch/runs/spelunky-complete-writer-cpu-20261217T7304/`. SAME6984 remains the
only eligible candidate, unapplied; no semantic or CPU rejection is earned.

The recorder has an optional Linux native page observer bound by N-API to the
actual private/unshared Memory backing store, after an exact full baseline.
It compares the union of every soft-dirty chunk at every crossing; it never
consumes dirty hints or trusts writer ranges. New baselines invalidate earlier
epochs before resetting process-wide bits. A process-unique abstract socket
refuses another physical native-library copy. Missing support, changed bindings,
invalidated epochs and shared memories retain full scans before consumption.
The normal recorder has no native dependency or runtime compiler invocation.

The discovered unit test and identical512MiB fixture compare exact WARP bytes,
the unchanged complete crossing observer, FULL and GHASH over every byte, two
instances and raw floating globals. Retained/late aliases, Buffer/DataView,
kernel copies, coercions, nested imports, throws, reused ranges, overlapping
observers and growth are covered. The fresh MARK-only negative retains equal
endpoints but different crossing state. Shared scanner Workers actually exit
and are awaited. These authored fixtures are not the games/all7003 acceptance.

A native counterexample changes shared bytes through a second mapping while
the primary mapping's PTE stays clean. Primary-PTE tracking therefore supplies
no complete shared writer/mapping authority. Both authenticated actual6984
modules require shared Memory, and production Host creates shared memory even
in cooperative mode. This implementation deliberately cannot accelerate their
crossings. Whole-original feasibility remains NOT ESTABLISHED; private fixture
scan reduction is not a fit claim. No Classic300 or HD26000 original was admitted.

The first lifecycle assertion failure and its causal epoch repair are retained
in fresh finite scopes. An unrelated untracked scanner-READY test also fails
against canonical Git recorder source; its failure/control are retained without
editing that test. The maintained focused regressions and Node24 locked build
are the publication checks; their actual receipts live in this run.

Historical7148 native A/C/R endpoint and178 SendMessageA/vblank proofs and the
synthetic native-tier disassembly bytes were authenticated, not promoted into
new original acceptance. Old6860 identities,7184 partial capture, failed scopes,
7280 crossing counterexample and recovery bases remain unchanged. Exact original
arguments/clocks/source identities and absence of snapshot-retranslate remain
pinned. Complete shared authority/whole-window fit, original START/every MARK/
actual END, full512/all7003 every instance, FP99/raw80 every crossing, native
HOST/API/GPS/PNG/work/Worker joins, caller/fault/history/SMC/source/tier gates,
actual-game Node24 LF/hotTF and V8/SM, and quiet interleaved C/V/exact-null CPU
gates ALL remain OPEN. No gain, adoption, perf-suite promotion or deployment.
Box ID/state/expiry/stop receipt are null. Original14:13:29Z admission cap,
ALL3/floors/global+sampled3500ms remain unchanged; result.json is written LAST.

### 2026-12-17 — actual shared Host journal prototype (SPELUNKY-CPU7384)

Evidence: `scratch/runs/spelunky-shared-journal-cpu-20261217T7384/`.
This bounded prototype instruments the actual batch-clock, GPU consumer,
generated GPU consumer and ring-fixture source, bound to the real shared
WebAssembly.Memory and native view/method identities. It records 312 writes
in each C/V journal arm. Unknown callbacks, operations and retained external
aliases keep full synchronization BEFORE consumption; source hashes and
observed writes confer no closed-producer authority.

All four production-module comparisons (C/V, baseline/journal) pass strict
FULL plus additive GHASH and independent full512/all7003 raw globals across
four actual instances, FP99/raw80 and all384 observed crossings. Actual arena
reuse/overflow/retirement, rings and clock are exercised. The deliberately
unsafe pending-outside arm passes FULL/GHASH but fails the independent
384-crossing chain, preserving the old-RED/new-GREEN boundary. These are
production-module fixtures, not Classic/HD original-window qualification.
Coercion, property evaluation, exceptions and reentrancy have native versus
instrumented focused controls. Initial caller/observer/source-grammar failures
and their repairs are retained rather than promoted into candidate failures.
An optional offline independent raw-MARK negative comparison was cancelled
while still awaiting resource admission; that additional check is UNEARNED.

Every journal plan still falls back (172/172); all arms perform348 scans,
so zero scans are saved. The authenticated historical full-route census and
local shared-fixture instrumentation give only a planning estimate, not final
CPU timing or proof of fit. Whole-route fit is NOT ESTABLISHED. The useful
unsuccessful mechanism remains run-local; no maintained recorder, producer
or fold change is adopted. SAME6984 remains eligible/unapplied.

No new original, native-tier measurement, quiet benchmark or deployment was
admitted. Unchanged Classic300/HD26000 identities/args/clocks, original
START/every MARK/actual END, all-instance/raw-global/FP/every-crossing,
HOST/API/GPS/PNG/work/Worker joins, caller/fault/history/SMC/source/tier,
actual-game Node24 LF/hotTF and measured V8/SM, and quiet interleaved C/V/
exact-null CPU gates all remain OPEN. Prior7332/7352/7372 scopes remain
readonly; no retired probe or private-memory detour was used. The14:13:29Z
admission cap, ALL3 resource floors and global+sampled3500ms handoff remain
unchanged. Box ID/state/expiry/stop receipt are null.

### 2026-12-17 — birth-bound shared authority prototype (SPELUNKY-CPU7416)

Evidence: `scratch/runs/spelunky-shared-authority-cpu-20261217T7416/`.
The new run-local implementation constructs shared512 memory before producers
exist. Realm-created production clock/GPU/ring code receives CPU capabilities;
the external controller accepts and returns scalar values only. Actual writer
Workers must attest the same backing address/extent and reach an acknowledged
quiescent state. Creation, retirement, failed/unjoined Workers and changed
native memory generations force full synchronization before consumption.
Native page observations accumulate across consumers; an observation does not
revoke existing aliases. The maintained observer's SAB refusal is unchanged.

Node24 native-versus-realm evaluation controls pass, including the actual
clock/GPU/ring producer bodies. The first heavy phase failed before memory
construction because --expose-gc installed a nonconfigurable gc function;
that closed scope is retained. A fresh semantics control explicitly revokes
its writable function value before producers exist and passes with the actual
Node24 executable/version recorded. The prior7384 result's Node20 sealing
field versus its pinned Node24 job remains a recorded discrepancy.

The later actual initialization scope refused a missing beep lifecycle import.
A fresh version executes the original audio host and relative project sources
inside the realm; its small-memory lifecycle control passes without native
capabilities. The next actual run initializes all four production instances
then refuses its writer helper's two WATX implicit runtime globals before
binding. A fresh WATX runtimeBuiltins:false helper validates with zero globals,
but its ordinary ALL3 admission expires at14:37:30Z without a child.
Dependent negative/summary queues are cancelled unadmitted and drained.
The expected old-RED comparison, complete shared C/V correctness and genuine
scan savings remain UNEARNED. Scanner exit/join receipts are retained; the
failed writer's individual exit receipt was not persisted, so its lifecycle
acceptance is also UNEARNED despite the awaited close implementation.

Whole-route authority is NOT ESTABLISHED: the ordinary CLI exposes memory
through ctx._memory, host getMemory callbacks and GuestThreadHost/Worker data.
Those recipients can retain raw aliases outside this new construction domain;
their mapping creation, reuse and writer lifetime are not attested by it.
Passing them through this prototype would break the closed-authority premise.
Unknown coverage must therefore retain full synchronization. A restricted
fixture cannot establish authority for that existing host/Worker contract.

SAME6984 source/history and7148/178 SendMessage proof were authenticated before
reuse; the candidate remains eligible/unapplied. The14:13:29Z original admission
cap passed with zero new originals. All unchanged Classic300/HD26000 original
MARK/END/FULL/GHASH, HOST/API/GPS/PNG/work/raw-global/FP99/raw80, actual-game
Node24 LF/hotTF, measured V8/SM lowering, and quiet interleaved C/V/exact-byte-null
CPU/gain/HD-regression gates remain OPEN. No maintained code, tracked test or
CPU optimization is adopted; no full-build claim, old7332 probe replay,
second CPU lever, benchmark box or deployment. Box fields are null.


### 2026-12-17 — actual helper and shared fixture, ordinary authority still open (SPELUNKY-CPU7444)

Evidence: `scratch/runs/spelunky-authority-integration-cpu-20261217T7444/`.
Fresh scopes preserve the sealed7416 failures and expired queues. Worker
error/exit listeners now attach before bind/await; created/error/exit and the
separate awaited join are appended and fsynced. Fresh1's actual failed writer
exit1/join and four scanner joins survive its pre-bind error. Earlier missing
joins are not reconstructed from supervisor closure.

Node24 makes Wasm SAB wrappers non-extensible, so direct prototype replacement
fails. A privileged V8 helper now creates the realm-local JS wrapper around
the SAME BackingStore, without a new mapping, copy or memory.grow. Its small
control proves shared writes, microtask drain, stable parent buffer and actual
join. The failed grow-zero/first-getter alternatives remain retained; two
failed small wrapper probes lack awaited-join receipts and remain unqualified.
A fresh intentional post-wrapper failure persists exit1 plus awaited join.
Fresh4 hit the unchanged15000ms evaluation cap; fresh5 retains the same cap
and operations but evaluates the synchronous fixture one instance at a time.

All four production-module arms (C/V x full/selective sync) pass strict FULL,
additive GHASH, full512/all7003 raw globals across four instances, FP99/raw
images and all400 crossing observations. Each arm retains two actual writer
exits0/awaited joins and four scanner joins. Every writer uses the corrected
WATX runtimeBuiltins:false helper, parsed0globals, SHA425e06067e933cfb8c9d65490a940efa9d193a82ea3b95644247434d7b708aca.
The marks-only negative passes FULL/GHASH but fails the independent400-crossing
chain, preserving the old-RED boundary. Each selective arm avoids356 full-range
scans in364 queries; eight transitions retain full synchronization. Selected
64KiB chunks total339874 (C) and239634 (V), plus65536 fallback chunks per arm,
versus2981888 for all364 full scans.
These are actual fixture scan counts, not CPU measurements or original games.

Whole-route authority and fit remain NOT ESTABLISHED. Ordinary test/run.js
ctx._memory, h.memory/getMemory, Host and guest Worker constructors still
retain raw aliases outside this construction domain. A closed-loader probe
of the actual60 source bodies refuses an uncovered asynchronous import in
GuestThreadHost; the Host-only probe reaches an uncovered TextDecoder bridge.
These are integration probes, not evidence that Spelunky executes a Drakan
diagnostic. Actual native callback/data bridges, ordinary context creation,
Worker mapping generations/quiescence and retirement remain unimplemented.
No raw-memory broker, source-hash authority, caller opt-in or SAB-guard removal
was adopted; unknown coverage must full-sync BEFORE consumption.

SAME6984 remains authenticated/eligible/unapplied. New unchanged Classic300
and HD26000 windows, actual-game Node24/V8/SM native tiers, and quiet complete
interleaved C/V/exact-byte-null instruction, spread, gain and HD regression
gates remain OPEN. No maintained code, tracked regression-suite addition,
full-build claim, second CPU lever, benchmark box or deployment. Box
ID/state/expiry/stop receipt are null; parent stays OPEN.

The separate actual production unknown/generation/failed-Worker negative phase
expired unadmitted at15:04:47Z: disk samples were below the unchanged2100000000B
entry floor. It created no program child; those negatives remain UNEARNED.
The small actual alias and failed-Worker lifecycle controls passed separately.
All admitted fresh5 supervisor/pipe closure receipts are retained; unadmitted
queues have actual launcher exits but no separate per-pipe EOF receipt.

### 2026-12-17 — ordinary Worker birth/join integration remains WIP (SPELUNKY-CPU7492)

Evidence: `scratch/runs/spelunky-host-authority-cpu-20261217T7492/`.
This changes the ordinary production `GuestThreadHost`/`WorkerLink` path,
not the isolated7444 production-module fixture. A link caches one startup
before observer/broker callbacks can reenter. Physical Node error/exit
listeners attach before registration/init; error, exit and separately awaited
join remain distinct. Both termination paths await the physical exit. A
constructor that creates no Worker reports neither an exit nor a join.
Retiring links stay in the observation inventory and block attachment.
Memory/Module/Worker identity substitution rejects attachment and new
commands; weak-keyed birth tokens retain no extra memory/module alias. These
tokens are identity checks, not complete mapping or producer authority.

Ten new cases use actual ordinary constructors and physical Node Workers:
failed/missing birth, constructor refusal, init clone failure, repeated start,
retiring visibility, rejected attachment, changed generation before init and
before command/attachment, and failed termination retaining its pinned owner.
The original baseline has three causal failures (missing lifecycle twice and
duplicate startup); its fourth case used undersized protocol memory and is
NOT valid old-RED evidence. Both initial test processes were explicitly
closed130; corrected/new test scopes are separate. Seven focused lifecycle
files pass under physical Node24; the existing small page-observer regression
passes with shared-memory full fallback and unknown aliases still visible.
No old7444 failure, missing join or expired queue was retried or relabeled.

The production integration is INCOMPLETE and UNCOMMITTED. CLI ctx._memory,
h.memory/wh.memory/getMemory, Host raw views/native callbacks, async module
transport and closed ordinary Worker bootstrap still need construction-time
authority. No wrapper or identity token revokes an existing raw alias.
The recorder/SAB guard is unchanged; unknown coverage retains full scans.
Whole-route fit, Classic300/HD26000 exact originals, actual-game native V8/SM,
quiet complete C/V/exact-byte-null instruction/null/spread/gain/no-regression
gates remain OPEN. Disk observations are below2100000000B original entry,
above the owner floor; no original queue or benchmark allocation was made.
SAME6984 remains unapplied; no second CPU lever, adoption, deployment or box.
Box ID/state/expiry/stop receipt are null. See the run result for the physical
flock build receipt and exact remaining work; no partial integration commit.

### 2026-12-17 — native callbacks and actual async Worker transport refusal (SPELUNKY-CPU7516)

Evidence: `scratch/runs/spelunky-native-authority-cpu-20261217T7516/`.
Strict pull was already current. All six released7492 source hashes and its
sealed inventory authenticate; ten constructor cases/seven old tests are
historical passes, with initial failed scopes/missing joins preserved.

New UNCOMMITTED recording-boundary WIP loads actual CommonJS bodies through
same-context asynchronous modules, copies offset guest views before native
TextDecoder calls, and keeps native timer callback functions/arguments/views
inside the realm through delivery, cancellation (including already queued
callbacks), exceptions and retirement. Actual ordinary createHostImports and
draw_text now pass the former missing-TextDecoder boundary. A separate bounded
old-loader control retains its actual TextDecoder and async-import failures.
This is emulator recording work, not a general security sandbox.

Actual async import of GuestThreadHost succeeds and its ordinary constructor
and WorkerLink.start create a physical Node Worker. Init then REFUSES the raw
buffer/view/Memory/Module transport before postMessage. Close records physical
exit and a separate awaited join, cancels remaining native callbacks and leaves
no queued deliveries. This is a causal negative, not complete bootstrap or
writer authority. The ordinary init includes nativeHeapContext SAB and guest
Memory/Module; child realm construction, same-backing wrappers, real init and
producer registration/generation/quiescence/retirement still need integration.
The helper is not wired into test/run.js or host.js. Their existing raw aliases
remain outside it; source/module hashes and new wrappers do not revoke them.

A NEW actual fs.read retains an ordinary raw Buffer across an await and later
DataView creation. Unchanged shared-memory recorder fallback gives exact log
bytes and complete crossing equality with all-sync BEFORE a getter consumes
state. Its marks-only old-RED negative differs at the crossing despite equal
FULL/GHASH endpoints. This directly tests native alias lifetime; neither the
successful7444 fixture nor7492 births substitute for it.

All ten focused discovered-unit files pass under physical Node24, including
both new tests, seven inherited lifecycle tests and page observer. Physical
Node24 flock build passes. Initial native-v1 lacks a performance clock bridge;
v2 has an invalid test return-shape access; v3 caught a real post-close queued
exit delivery. Those failures stay retained; v4/v5 are separate corrected
scopes. Only corrected scopes retain explicit physical join receipts.

Whole Classic/HD route fit remains FALSE. SAME6984 source/history/module and
historical original proofs reauthenticate but earn no new acceptance. Original
Classic300/HD26000, actual-game V8/SM native tiers and quiet complete
C/V/exact-byte-null instruction/null/spread/gain/HD regression gates stay OPEN.
No original/benchmark run or allocation; disk remains below the unchanged
2.1GB original entry, and Sam7508's 448MiB reservation is preserved. No second
CPU lever, game-state edits, adoption, partial production commit or deployment.
Inherited and new WIP is persistent and released. Box ID/state/expiry/stop
receipt are null.

## Owner closeout, 2026-12-20

The later [CPU7992 bounded attempt](spelunky-named-gameplay-cpu-7992-20261218.md) did not establish a real-game fixed-work gain. The owner has stopped further fold qualification and custody tooling. P0 review leaves the associated source/tooling proposals uncommitted; passing component tests do not supply the missing game acceptance. These older preparation logs are historical, not authorization to reopen the attempt.

## 2027-01-01: two limits, a late frame timer and the CPU

Evidence: `scratch/runs/20270101-spelunky-hd-perf/` on the development laptop.

**Frame timer.** After each Present the runner creates a one-shot waitable
timer for the rest of the frame, waits on it and closes it (around
`0x4bf3a0`). The winmm timer thread slept in blind 50 ms steps while no timer
was armed, so that wait ended up to 50 ms late. Every frame that had any time
to spare took about 50 ms: 18-20 fps with the main thread 65-85% idle. A
frame with no time left skipped the wait and could run faster (22-24 fps).
The idle thread now waits on an event that `SetWaitableTimer` and
`timeSetEvent` signal.

| Check | Before | After |
|---|---|---|
| 17 ms waits, test clock (`test/test-mm-timer-idle-wake.js`) | 50 ms | 18 ms |
| HD Presents in 40 s of fixed guest clock, headless from boot | 754 | 1122 |
| Real Chrome | not measured | not measured |

Of the GameMaker binaries we hold, only HD and The Curse of Issyos name
`CreateWaitableTimer`. Issyos already ran at 55-59 fps and was not re-measured.

**CPU.** In level 1-1 the main thread is busy 963 ms/s (one Chrome run before
either change, laptop load 22-29: 15.8 fps median, 14.6 p10; about 87% of it
in the x86 engine). Two folds for the runner's event pass and collision scan
(`src/10-helpers-gms-scan-fold.wat`, `--gm-fold` bits 12 and 13) keep guest
state, blocks (59,563,012), Presents and API calls identical and cut executed
uops from 223.2 M to 141.6 M in a fixed 34-Present window. CPU time on the
shared Boat box did not settle it: over ten pairs the median was 11% worse,
the minimum 11% better, and the folds won 6 of 10. They are on branch
`spelunky-hd-perf` only.

Level 1-1 costs about 56 ms of CPU per frame against a 33 ms budget, so the
timer fix alone cannot bring it to 30 fps.

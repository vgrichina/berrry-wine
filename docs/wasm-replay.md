# wasm-replay: one recorded run, every engine

`tools/wasm-replay.js` records a window of a real app run under node and replays
it, crossing for crossing, under d8 (V8), SpiderMonkey, JSC, node and a
**wasm2c** native build. The replay has no host: every import returns its
recorded result, every export the host made is re-issued, and every host write
into guest memory is re-applied at the same point. At the end of the window, all
512 MB are hashed, and the hash must match the recording. Any argument, result
or call-order mismatch fails at once and names the last 16 crossings.

It exists to answer "is this the engine or the code shape?" with the same
guest work on every engine. It is **not** a substitute for an app run: it
times the emulator with the host deleted.

## Quick start

```sh
node tools/wasm-replay.js prep                       # build/wine-assembly.gexp{,.unshared}.wasm
node test/run.js --app=heroes2_demo --wasm=build/wine-assembly.gexp.wasm --no-build \
  --quiet-api --branch-clock --batch-size=20000 --max-batches=2131 --input=... \
  --replay-record=R.warp --replay-window=2030:2130 --replay-sync=heavy
node tools/wasm-replay.js replay --log=R.warp --wasm=build/wine-assembly.gexp.wasm --engine=d8
node tools/wasm-replay.js gen-c --wasm=build/wine-assembly.gexp.unshared.wasm \
  --log-wasm=build/wine-assembly.gexp.wasm --out=build/wr-c --wasm2c=... --wasm2c-rt=... --simde=...
node tools/wasm-replay/bench.js --logs=R.warp --reps=5 --out=DIR \
  --arms=d8=d8@build/wine-assembly.gexp.wasm,sm=sm@build/wine-assembly.gexp.wasm,w2c=wasm2c:build/wr-c
```

Shell paths come from `$WARP_D8`, `$WARP_SM` and `$WARP_JSC`, falling back to
jsvu's `~/.jsvu/bin`. `--taskset=N` pins every replay child (Linux only).

## The log (WARP)

For new captures with limited disk space, the opt-in [gzip recording transport](wasm-replay-gzip.md)
writes bounded compressed chunks directly and provides verified recovery for V8
and SpiderMonkey without changing decoded WARP bytes or validation requirements.

The log is a u32 stream with the header `MAGIC VERSION pagesInit pagesMax
nFuncImports nExports wasmLen wasmFnv`, split across files from v3 (below).
These are its records:

| tag | meaning |
|---|---|
| SNAP | at batch FROM: the non-zero memory pages, plus every instance's mutable globals |
| INST | a guest thread's instance was created (each thread is its own instance) |
| XCALL / XRET / XTHROW | the host called an export; replay calls it and asserts the result |
| ICALL / IRET / ITHROW | wasm called an import; replay asserts the arguments and returns the result |
| MEM | a host write to guest memory, applied at that point |
| MARK | batch boundary; the first and last MARK bound the timed window |
| HASH | at batch TO: a hash of all of memory |
| GHASH | (v2) at batch TO: the guest-state hash — memory outside the emulator-private regions, plus each instance's guest registers/flags/FPU getters and named globals (see "Replaying under another setting") |
| PAGES | (v3) SNAP's pages in chunks of 4096 (16 MB); a SNAP whose page count is `0xffffffff` is followed by PAGES events up to an empty one |
| SEG | (v3) this file ends here; the log continues in segment file `LOG.s<n>` |

### Programmatic observers

Programmatic callers of `WarpReplay.run` can supply
`onComplete(u32, instances, counts)` to inspect memory and each instance's
exported globals at the actual END. It runs once, synchronously, after END
framing and the selected FULL or guest hash have passed. It is skipped on
divergence and when no selected hash was recorded. `instances` contains export
objects; observers must only read these arguments, never call guest exports or
mutate memory, globals or counters. Observer exceptions propagate to the caller.
Its cost is excluded from reported replay timings.

`onEndpoint(kind, value, u32)` still observes MARK records. MARK bounds the timed
window; it need not describe END state, because recorded host writes and export
calls can follow the last MARK. Compare native END captures with `onComplete`,
and retain MARK observers for measurements at batch boundaries.

### Long logs: segments (v3)

A v3 log is a chain of files: `R.warp` (header and events), then `R.warp.s1`,
`R.warp.s2`, and so on. Each continuation file starts with `WSEG n wasmFnv`.

- **Why.** Every shell reads a file whole, and the shells have limits:
  - d8 16.0's `readbuffer()` traps (SIGTRAP, core dump) at exactly 1 GiB. 1023 MiB
    reads; 1024 MiB does not. d8 15.4 on the laptop reads 1.1 GB, so this is a
    16.x limit.
  - node's `readFileSync` stops at 2 GiB.
  - Gameplay recordings reach 1.7–24 GB (Spelunky Classic, StarCraft).
- **How.** The recorder starts a new file at the next event boundary once the
  current file holds `--replay-segment-mb` (default 256; 0 writes one file).
  No event is large: a host write longer than 16 MB is cut into several MEM
  events, and SNAP's pages go out as 16 MB PAGES chunks. So no file is larger
  than the segment size plus 16 MB.
  - Every replayer (replay-core.js in node/d8/sm/jsc, replay-host.c) follows
    SEG into the next file and drops the previous one. A replay holds one
    segment in memory, not the whole log.
  - A missing segment file, or a file from another log, fails the replay and
    names the segment.
- **Old logs.** A v1/v2 log is one file. It still replays where the engine can
  read it. `replay` refuses a one-file log of 1 GiB or more on d8 (2 GiB on node)
  before starting the shell, and prints the command that converts it:

  ```sh
  node tools/wasm-replay.js split --log=R.warp --wasm=<the .gexp.wasm it was recorded with> [--segment-mb=256]
  ```

  `split` rewrites the log in place as a v3 chain. It reads through a small
  window, so a 10 GB log converts in node. It copies every event as is, except
  that it chunks SNAP pages and cuts MEM events over 16 MB, and the end hash is
  unchanged. `--out=` writes to another path.
- `test/test-wasm-replay-segments.js` covers this:
  - a recorded chain;
  - a chain cut before every event (inside imports, between XCALL and XRET,
    among PAGES);
  - a v2 log, then `split`, with the same hash;
  - a missing segment and a foreign segment.

  It runs on every shell present. `--big` repeats it with 1.2 GB logs (about
  3.6 GB of tmp).

`prep` exports every mutable global as `__wrg<idx>` (`tools/wasm-replay/gexport.js`).
That is how the snapshot can restore them. The `.gexp` module is otherwise
byte-identical code. The `.unshared` twin flips only the memory import's shared
flag. A log recorded with one is accepted for the other via
`--log-wasm=<the module it was recorded with>`.

## Finding host memory writes (sync policy)

The host writes into guest memory inside imports (file reads, rects) and
between exports. The recorder finds those writes by comparing memory against a
SharedArrayBuffer shadow, using 4 worker threads (`scan-worker.js`) over 64 KB
chunks and then byte runs. A full 512 MB compare costs 20–50 ms, so where to
scan is the whole cost of recording:

| `--replay-sync=` | exports scanned | imports scanned |
|---|---|---|
| `all` | every crossing | every crossing |
| `exports` | all | every import except the pure list (`impure`) |
| `heavy` (use this) | all except light getters (`--replay-light=REGEX`, default `^(get_\|has_\|wnd_lookup_\|is_\|svc_)`) | every import except the pure list (`impure`) |
| `none` | – | – |

`--replay-sync-exports=` and `--replay-sync-imports=` override either half.
`--replay-sync-imports=writers` is the old opt-in policy: only `KNOWN_WRITERS`
plus `--replay-writers` are scanned.

`--replay-sync-exports=ranges --replay-export-scan-ranges=0xLO-0xHI,...`
scans the named byte ranges before **every** export and absorbs its stores
after return or throw. Bounds are half-open, validated against memory, and
rounded outward to 64 KB chunks; the recorder report lists the effective
chunks. This also captures direct host copies before exports nested inside a
host import, such as a software shader compiler invoked by `gpu_stream_kick`.
An after-import writer scan alone arrives too late for that compiler.
`--replay-scan-ranges` still controls only import scans. Probed pure imports
retain full export scans. Choose export bounds from the host writers' actual
destinations and require strict full replay of a calibration and final log:
a missing range remains a verification failure. Every export/import is logged
in every scan mode, and the final full-memory hash remains mandatory for full
replay. `test/test-wasm-replay-export-ranges.js` covers the nested copy with
writer-only and missing-range negative controls.

For host buffers allocated after calibration, add
`--replay-export-scan-allocations` alongside the bounded export options.
The CLI supplies the allocator contract `guest_alloc` / `guest_map_alloc`
and `guest_to_wasm`; the recorder itself accepts an `exportAllocationMap`
with allocator/map export names, each `(i32)->i32`. It observes successful
allocation sizes and **both** mapping endpoints, verifies their contiguous
in-memory span, and adds its chunks before the next export entry. It makes
no extra guest calls. New chunks are not absorbed with the mapping export's
old bounds, so adding coverage cannot erase pending host bytes. The seed
ranges still cover buffers already present in the starting snapshot; chunks
remain covered after release/reuse. The report names the contract, number
of mapped allocations, and final effective ranges. A one-endpoint mapping
does not establish coverage. Require strict FULL replay of the entire final
window; two-batch calibration alone cannot qualify later allocations.
`test/test-wasm-replay-retained-input.js` covers a third-batch allocation
outside the seed, nested consumption, a missing-input failure, both allocator
names, missing-endpoint failure, and identical full-scan counts/end memory.

**Imports are scanned unless known pure (since 2026-12-01).** The old default
scanned only a list of known writers, so an import nobody had listed lost its
writes silently. That is what broke Red Alert's replay after batch 3144:
`fs_file_size_result` stores GetFileSize's result through a pointer
(`lib/filesystem.js`), was not listed, and the replay read a stale size and
took another path (`voice_get_pos` where the recording had `fs_seek_result`).
Now the recorder scans every import except `PURE_IMPORTS` in
`tools/wasm-replay/record.js`. That list holds the imports called thousands of
times a batch on the gameplay routes (math, clocks, input polls, `voice_get_pos`,
`dx_trace`, GDI surface uploads, logging); each was read in `lib/` and only
returns a value. An import missing from it costs recording time, never a wrong
replay.

The pure list is still checked on every recording: each pure import is scanned
on its first 4 calls and on every power-of-two call. A probe that sees a write
makes the import a writer for the rest of the recording, and the `.json` names
it under `promotedWriters` with the call number. Calls before that call were not
scanned, so take the import out of `PURE_IMPORTS` and record again.
`--replay-pure=a,b` adds imports to the pure list; `--replay-writers=` removes
them from it; `--replay-no-probe` turns the probes off.

A probe scans around every export the probed import calls, light ones included.
Without that, StarCraft's host polls (`get_mouse_position`, `check_input`,
`voice_get_pos`, `dx_trace`) were promoted on their first call: their host
functions call the light `svc_flush`, whose wasm stores the probe took for the
import's own. The replay was still exact, but the extra scans cost 35% of
recording time (11171 s against 8249 s for 800 batches).

StarCraft's reported late divergence (around batch 4993) did not reproduce.
Window 4800–5600 was recorded twice on the same build, once with the old
writer list and once with this policy. Both logs replay to the recorded end hash
on node, d8 and sm, and the new one also on jsc.

`KNOWN_WRITERS` (`get_window_rect`, the `fs_*_result` file imports,
`fs_close_handle`, which clears a StarCraft SYNC_TABLE slot, `wait_single`,
`set_event`, `create_event`, `gpu_stream_kick` for Spelunky Classic's GPS ring,
`fs_file_size_result` and `midi_stream_service`, which sets MHDR_DONE) can never
be on the pure list. The `svc_` getters are light by default: scanning around
them made the StarCraft recording scan-bound (165 scanned exports a batch).

`test/test-wasm-replay-writers.js` records three writing imports: one known
writer, one unlisted, and one wrongly on the pure list. It also records a pure
import whose host calls a storing light export, which must not be promoted. The default policy must
replay to the end hash, and the old `writers` policy must fail.

Two failure modes were seen while building this, and both now fail loudly:

- **Scanning only `run`** missed a host write (the DirectInput mouse state)
  that a later non-`run` export read. The replay then diverged at the end hash,
  and `--replay-page-hashes` (`.pages`/`.final` files) named the page.
- **Thread instances.** A guest thread's host functions delegate to main's
  wrapped ones, so they were recorded twice. Imports called while already in a
  host function are now pass-throughs.

## Timing fields

- `windowMs`: wall time from the first to the last MARK.
- `runMs`: time inside top-level `run` exports.
- `runImportMs`: the part of `runMs` spent back in the host: import returns and
  nested export calls. In a replay this is pure crossing cost plus log reading.
- **`pureMs = runMs − runImportMs`**: the emulator proper. Quote this number.
- `procUserMs`: user CPU of the whole replay process, via `tools/wat-microbench/cpurun.c`.
  This includes compile and tier-up.

JIT engines still tier up inside the window. A short window (h2-w20 below)
therefore partly measures warm-up.

## wasm2c build notes

- wabt 1.0.42 needs two local patches (`scratch/runs/20261127-engine-compare/wabt-1.0.42-local.patch`):
  - `memory.atomic.wait/notify` are emitted as host calls; the replay is
    single-threaded, so they never block.
  - A tail-callee locals bug in `WriteTailCallee` is fixed: the stack-vars
    section was taken before `WriteLocals`.
- wasm2c with **shared memory plus SIMD** lacks
  `v128_load/store_shared_default32`. The C build therefore uses the unshared
  twin. JS engines show no difference between shared and unshared (below).
- On macOS, wasm2c's `wasm_rt_impl_try` is `sigsetjmp(buf, 1)`, which costs one
  `sigprocmask` syscall per export call (~0.4 µs; 5.4 s of a 6.1 s replay).
  `replay-host.c` uses a mask-free `sigsetjmp(…, 0)` and unblocks the trap
  signals itself when a trap fires.
- wasm2c reads the generated code shape directly:
  - A `return_call_indirect` becomes a **trampoline**. Each handler is
    `wasm_tailcall_…(void **inst, void *tail_call_stack, wasm_rt_tailcallee_t *next)`.
    It copies its arguments through `tail_call_stack`, sets `next->fn` and
    *returns* to a `while (next->fn)` loop.
  - The memory base is reloaded after every load, because of `FORCE_READ_INT`
    under guard pages. `-DWASM_RT_NONCONFORMING_ALLOW_OOB_READ_ELIMINATION=1`
    removes that reload (variant `-nfr` below).
- **Memory-check modes** (`--cflags` reach every compile and the link):
  guard pages (default, 64-bit only), `-DWASM_RT_MEMCHECK_BOUNDS_CHECK=1`
  (32-bit hosts today; it also turns on wasm2c's call-depth counter
  unless `-DWASM_RT_NONCONFORMING_UNCHECKED_STACK_EXHAUSTION=1`), and
  `-DWASM_RT_MEMCHECK_MASK=1` from `tools/wasm-replay/wabt-1.0.42-memcheck-mask.patch`
  (apply after the local patch; works with `-m32` and armv7). See
  "Results, 2026-12-13b".

## Results, 2026-11-27 (Heroes II demo)

The evidence is in `scratch/runs/20261127-engine-compare/` (see its `result.json`).

- **Build:** base commit `3d634fa06` plus the bench/engines tools. `build/wine-assembly.wasm`
  sha256 is `c8b038c9…`.
- **Windows:**
  - `h2-g`: gameplay, batches 2030:2130, `--batch-size=20000 --branch-clock`.
    It has 13.4 M export calls (10.8 M `get_blocks_now`, 2.4 M `wnd_lookup_slot`),
    209 k import calls (129 k `get_ticks`) and no host memory writes.
  - `h2-w20`: a loading screen, batches 1200:1220, with 2638 host write runs
    (2.8 MB, file reads).
- **Arms:**
  - `-nouop` was recorded with `--no-uop`.
  - `-nofold` was recorded with `--no-fold=rle-run,aoe-fill,aoe-span,mmx-fill,mmx-copy64,colorkey8,xlat-stosb`.
  - Branch-clock makes the guest work identical, and the crossing counts are
    equal across arms.
  - Each replay matched its recording's hash on every engine:

    | log | hash |
    |---|---|
    | h2-g | `[3445375549, 2563642296]` |
    | h2-g-nofold | `[3445375549, 2563642296]` |
    | h2-g-nouop | `[945404239, 2106792314]` (the uop tier's own state lives in memory) |
    | h2-w20 | `[3641507184, 2651354477]` |

### Box: i9-13900, Gracemont E-core 31, load ~19–21, 5 reps, medians

These are the quotable numbers. Times are `pureMs`; the window is in brackets.

| arm | h2-g (uop on) | h2-g-nouop | h2-g-nofold | uop on/off |
|---|---:|---:|---:|---:|
| d8 16.0.133 (TurboFan) | 704 [2369] | 875 [2535] | 705 | 0.80 |
| d8, unshared memory | 707 | 858 | 704 | – |
| sm 162.0b2 (Ion) | 933 [2782] | 1235 [3083] | 940 | 0.76 |
| jsc 327663 | 885 [4642] | 1060 [4803] | 938 | 0.83 |
| wasm2c + gcc 11.4 -O2 | **433** [866] | 715 [1154] | 441 | 0.61 |
| wasm2c + gcc -O3 | 445 [811] | 658 [1031] | 460 | 0.68 |
| wasm2c + gcc -O2 -nfr (3 reps) | 450 | 720 | – | – |

A separate 3-rep run of the loading window `h2-w20` gave d8 361, wasm2c-O2 120
and -nfr 122. That window is too short for V8 to finish tier-up.

### Laptop: M1, load 15–22, 3 reps (shape only, not quotable)

| arm | h2-g | h2-g-nouop | h2-w20 |
|---|---:|---:|---:|
| d8 15.4.49 | 529 | 886 | 182 |
| sm C155 | 1285 (1100–2076) | 1858 | 269 |
| jsc 305473 | 1013 | 1445 | 366 |
| wasm2c + clang 16 -O2 | 692 | 1239 | 184 |
| wasm2c + clang -O3 | 727 | 1237 | 162 |
| wasm2c + clang -O2 -nfr | 619 | 1200 | 164 |

### What the numbers say

- **AOT is a ceiling only on x86 with gcc.** There, wasm2c's pure time is
  0.61× V8. With clang on arm64 it is 1.2–1.3× V8, because the trampoline
  costs more than V8's real tail call.
  - **V8 is ~1.6× the gcc number.** SM and JSC are 1.26–1.33× V8.
  - Folds are neutral in this window: nofold equals default within noise and
    has the same end hash.
  - The uop tier wins on every engine (×0.76–0.83 on JITs). It wins *most*
    under wasm2c (×0.61): a br_table loop compiles well everywhere, and the
    trampoline is paid less often.
- **The window is crossing-dominated, not emulator-dominated.** On V8,
  `runImportMs` is 1.6 s against 0.7 s pure. On JSC it is 3.6 s, so JSC's
  wasm→JS→wasm round trip is ~2.2× V8's. wasm2c's crossings (a C function call
  plus log reading) cost 0.4 s.
  - `get_blocks_now` is called ~84 times per `get_ticks`, and is the single
    largest cost in the window that is not guest work.
- **Shared and unshared memory perform the same** on all three JS engines.
- **Native code** (`native/`; arm64 only, from `tools/wasm-native.js --index` and clang `-S`):

  | | `$th_add_r_r` (index 580) | `$uop_fast` (index 1597) |
  |---|---|---|
  | V8 TurboFan | 2272 bytes. Inlines `$set_flags_add`. The dispatch tail is ~45 instructions: a steps check, an op-pair load, a table bound, a hook check and a signature check, then `br x17`. | 4190 instructions, 46 calls |
  | SM Ion | 624 bytes. Does **not** inline `$set_flags_add` (a `bl`), and spills the op words to the stack. | 3754 instructions, 20 calls |
  | clang | 193 lines. The flag stores are inline. There are 3 reloads of the memory base for one `add`, because of `FORCE_READ`. It returns to the trampoline. | 2455 instructions, 14 calls, 1424 `FORCE_READ` barriers |

  The x86-64 native captures on the box were not taken.
- **Name drift (another tool's bug).** `tools/func-index.js` and
  `tools/wasm-native.js` map names via `combined.wat` order, and that order no
  longer matches the compiled module. Generated `protected_impl_*` functions
  shift the indices, so both tools call index 580 `$th_store16_ro`. Use
  `--index` with indices from a `build-compile-wat.js --names` build.

### Interpreters (kernels only: `tools/wat-microbench`, `--vs=v8-tf`)

This table is the geomean of ns/op relative to V8 TurboFan on the same module
(`mb/*/report.md` has every module):

| family | JSC IPInt (M1 / box) | wasm3 (0.5.0 M1 / 0.9.2 box) | wabt interp (M1) | wasm2c clang (M1) | SM Ion (M1 / box) |
|---|---:|---:|---:|---:|---:|
| regs | 21 / 53 | 11.9 / 12.6 | 236 | 0.89 | 1.19 / 1.18 |
| flags | 45 / 71 | 19.3 / 22.7 | 353 | 0.48 | 1.58 / 1.75 |
| dispatch | 25 / 33 | n/a | 178 | 0.97 | 0.89 / 0.87 |
| memacc | 68 / 58 | 22.6 / 14.7 | 359 | 1.18 | 1.77 / 1.55 |
| encoding | 31 / 35 | 13.2 / 11.3 | 215 | 1.10 | 1.06 / 1.00 |
| clock | 20 / 39 | 8.0 / 8.2 | 168 | 0.48 | 0.87 / 1.27 |

- **Dispatch under an interpreter.**
  - On JSC IPInt (M1), the threaded `return_call_indirect` form costs 148 ns
    per op, the `loop` + `br_table` form 90 ns, `region-brtable` 20 ns and
    `region-direct` 14 ns.
  - The wabt interpreter gives 844, 610 and 136 ns for threaded, br_table and
    region-direct.
  - **wasm3 cannot run the threaded form at all.** It has no real tail calls,
    so the stack overflows. Its whole dispatch program was skipped, because
    that program's control is the threaded form.
  - So on any no-JIT engine (iOS Lockdown Mode), the uop/br_table tier is not
    an optimisation. **It is the only form that runs everywhere**, and the
    region forms (fewer dispatches) are where the interpreter wins are.
- **Lazy flags and called accessors cost interpreters 2–4× more than the rest.**
  - `flags.alu.lazy-dce` is 148× V8 on IPInt, while `flags.alu.eager` is 39×.
  - `memacc.call-g2w` is 127×, against 60× for `inline`.
  - An interpreter pays per wasm instruction and per call. Lazy-flag recompute
    and helper calls are cheap only under an optimiser.
- **SM Ion's pathology is not inlining small helpers.** It is 3.6–3.8× V8 on
  `call-g2w` and `lazy-dce`, and the same miss shows on `th_add_r_r` (the
  `bl $set_flags_add`).
- **`v8-liftoff` reads within 1.0× of TurboFan on every module.** The d8 builds
  probably do not honour `--no-wasm-tier-up` any more. Treat those columns as
  unverified.

### Recommendations (WAT shape)

Each item gives its expected effect:

1. **Cut `get_blocks_now` / `wnd_lookup_slot` crossings.** One option is to
   batch them per `run`. Another is to have the host read a shared counter
   rather than call an export.
   - Expected effect: up to −1.6 s of a 2.4 s V8 window and −3.6 s on JSC.
   - This is larger than every code-shape change combined.
2. **Keep the uop/br_table tier the default, and make it the no-JIT path.**
   It is −20% on JITs and −39% under AOT. Threaded dispatch does not run at
   all on wasm3.
3. **Inline `set_flags_add`-style helpers in the WAT handlers** rather than
   relying on the engine.
   - Expected effect: SM Ion's 1.3× gap to V8 on handlers.
   - It is neutral on V8, which already inlines them.
4. **Fewer `global.get` of the memory base per handler** (the `-gbase` kernels).
   - This only matters for wasm2c and the interpreters.
   - It is ~−10% on the wasm2c laptop build (`-nfr` 619 vs 692 ms) and
     makes no difference with gcc on the box (450 vs 444 ms).

## Results, 2026-12-13 (four windows, tail-call and compat builds)

The evidence is in `scratch/runs/20261213-w2c-bench/` (see its `result.json`;
`box/bench{1,2}.md` are the full tables, `box/ev/` the recording metadata,
build info and profiles, `scripts/` every driver).

- **Build:** `e8e4bd206` (origin/main 2026-12-13), `wine-assembly.wasm`
  sha256 `775dde39…`, compat `beb03595…`. The "before this week" tree is
  `b4a1604a0` (2026-12-06, before SSE natives, the retry ladder, fused
  PUSH/POP and packed SSE).
- **Box:** Boat, AMD EPYC, 4 vCPU, replays pinned to CPU 3 with the
  recorders moved to CPUs 0-2. d8 16.1.151, sm 163.0b3, wasm2c 1.0.42 plus
  the local patch, gcc 13.3, clang 18.1.3. Arm order rotated per rep,
  3 reps, medians.
- **Windows** (all `--branch-clock`, all replay hash-exact on every arm):

  | id | app, window | crossings | character |
  |---|---|---|---|
  | h2 | Heroes II demo, 2030:2130 ×20k | 101 k imports, 213 k exports | crossing-heavy; the 11-27 route now ends on the hero screen (Knowledge popup), on both trees |
  | sc | StarCraft shareware, 4900:4950 ×100k | 14 k / 64 k | mixed |
  | sp | Spelunky Classic, 28600:28650 ×100k | 0.9 k / 17 k | emulator only; µop compiles are a large share |
  | ut | UT2003 demo benchmark, 1600:1630 ×200k | 9 k / 18 k | emulator only, SSE/x87 |

- **Compat vs tail-call logs.** `--cross-build` cannot map the two builds
  (export count 7202 vs 7204, global 6490 vs 6492), so compat arms replay
  their own recording of the same window. The guest hash of the compat
  recording equals the tail-call one on h2, sc and sp. On ut it differs
  (the extra compat function shifts handler indices kept in guest memory);
  the crossing counts are identical.

### Box: pureMs medians, ratio to d8 on the same window and session

| arm | h2 | sc | sp | ut |
|---|---:|---:|---:|---:|
| d8 (tail-call) | 394 | 950 | 3481 | 1921 |
| d8, compat build | 1.13 | 0.92 | 1.01 | 1.00 |
| sm (tail-call; bench 1) | 1.12 | 0.78 | 1.54 | 1.15 |
| wasm2c clang -O2, compat | **0.52** | **0.53** | **0.81** | **0.68** |
| wasm2c clang -O2, compat, bounds checks | 0.81 | 0.64 | 1.09 | 0.85 |
| wasm2c clang -O3, compat | 0.48 | 0.45 | 0.77 | 0.70 |
| wasm2c gcc -O2, compat | 0.51 | 0.49 | 0.89 | 0.77 |
| wasm2c clang -O2, tail-call | 0.54 | 0.50 | 0.75 | 0.73 |
| wasm2c gcc -O2, tail-call (bench 1) | 0.60 | 0.53 | 1.03 | 0.73 |
| wasm2c gcc -O3, tail-call (bench 1) | 0.49 | 0.48 | 0.73 | 0.74 |

pureMs is wall time inside `run` minus imports, on a pinned CPU with
other work on the box, so single reps spread 5-15%; the ratios are taken
within one session. `cycles:u`/`instructions:u` (perf stat, whole
process including log reading and snapshot restore) are in the bench
tables and agree in direction.

### What the numbers say

- **wasm2c is 0.45-0.55× d8 on crossing-heavy windows and 0.7-0.8× on
  pure emulator windows.** The Nov h2 number (0.61×) sits between. The
  AOT win is largest where V8 pays the wasm→JS→wasm round trip, and
  smallest where the emulator itself runs (Spelunky: 0.75-0.89×).
- **Bounds checks** (`WASM_RT_MEMCHECK_BOUNDS_CHECK`, the 32-bit Kindle /
  iOS-without-guard-pages case) cost **+21% (sc) to +57% (h2) pure time,
  +24% on UT, +35% on Spelunky**, and +55-64% instructions. With them,
  wasm2c is still faster than d8 on three windows but 1.09× d8 on
  Spelunky. The Nov Berrry table said 5-8%; laptop TUNNEL now measures
  +25% (Berrry `docs/berrry-wine.md`).
- **-O3 is 0-15% better than -O2 with clang; gcc -O2 trails clang -O2 on
  emulator windows** (sp 0.89 vs 0.81, ut 0.77 vs 0.68), reversing Nov's
  gcc-first result.
- **Tail calls under wasm2c work now and cost nothing measurable.** 1.0.42
  compiles the tail-call build (642 `instance_ptr_storage` fixes applied
  by gen-c) and the trampolines (`wasm_tailcall_*`) are 5-11% of samples,
  but tail-call clang -O2 is within ±0.06 of compat clang -O2 on every
  window. The compat build is no penalty for AOT hosts either.
- **SpiderMonkey** is 0.78× d8 on sc (fewer, cheaper crossings) but
  1.54× on Spelunky.
- **The gap did not move this week on the windows both trees run.**
  `b4a1604a0` vs `e8e4bd206`, same session: h2 d8 354→370 ms, wasm2c
  clang 195→201; sc d8 862→810, wasm2c gcc 452→428, clang 489→429. The
  ratio stays 0.5-0.6× on both. The week's changes target UT and Spelunky,
  and the old tree cannot run those routes (UT traps `unreachable` at
  boot under `--d3d9-gps=null`; Spelunky crashes at batch 24212 on a
  missing API), so there is no before/after for them.
- **TUNNEL** could not be recorded on the box in time: its 60-batch heavy
  recording ran over an hour (the GPS ring writer is scanned on every
  kick). TUNNEL is covered by the Berrry runner on the laptop.

### Where native time goes (perf, wasm2c tail-call clang -O2)

Shares of all `cycles:u` samples in the replay process; `pump` (the
log reader, snapshot memcpy and memory hash) is harness, not guest work:

| window | top wasm functions |
|---|---|
| ut | `$uop_fast` 35%, trampolines (`branch_end_at` 6%, `th_fpu_mem_ro` 2%, `th_load32_rop` 2%), `$uop_run` 3%, `$next` 2%, `$gl32`/`$gs32`/`$g2w_slow`/`$guest_page_affine_span` ~6% |
| sc | `$uop_fast` 37%, `branch_end_at` 5%, `$next`, `$bx_hot_bump`, `$uop_run` ~1% each |
| h2 | `$uop_fast` 27%, `branch_end_at` 3%, `$clock_spin_step` 1.6% |
| sp | µop compiler ~38% (`$uc_attempt1` 21%, `$d_first` 6%, `$dfold_at` 5%, `$uc_decode1` 5%, `$uc_modrm`, `$uc_hm_put`), `$uop_fast` 15%, FPU trampolines 4.5% |

- `$uop_fast` under clang: one shared dispatch point (`dec; cmp $0x96;
  add table; jmp *%rax`) takes ~23% of the function's samples. The memory
  base stays in a register (`%r9`); there are no `FORCE_READ` reloads on
  the hot path any more. The other visible cost is NaN canonicalisation
  (`ucomiss`/`jp`) around float µops.
- Spelunky's window spends more time compiling µops than running them.
  That is emulator work on every engine, and it is where AOT gains least
  (big branchy functions).

### Recommendations (WAT and build)

1. **Spelunky's µop compile share** (38% native) is the largest single
   item: cut repeat compiles (the 12-13 census classifies them) before
   any code-shape work. It helps every engine.
2. **Keep the compat build for wasm2c hosts.** Tail calls give no gain
   under 1.0.42, and 1.0.37 (Berrry's) cannot build them.
3. **Replicate the `$uop_fast` dispatch** (a `br_table` per µop tail, or
   a few hot pairs fused) only if a V8 A/B also wins: under clang the
   single indirect jump is ~8% of UT's total. *Measured below (12-13b):
   V8 and SpiderMonkey lose; not landed.*
4. **Bounds-check hosts:** the +21-57% is a compare-and-branch on every
   wasm load and store (+55-64% instructions; not profiled per site).
   *Superseded (12-13b): masking needs no memory-layout change, see
   below.*
5. **gen-c:** builds now use `-std=gnu11` (glibc's strict c11 hides
   `siginfo_t`/`sigaction`, which `wasm-rt-impl.c` needs).

## Results, 2026-12-13b (bounds-check hosts, `$uop_fast` dispatch)

Evidence: `scratch/runs/20261213-w2c-bounds/` (`result.json`; `box/ev/`
rows, summaries, recording metadata, build info; `objdump/` and
`native/` the disassembly; `scripts/` every driver). Same four windows
and routes as 12-13, re-recorded at `823961563` on a Boat box (AMD
EPYC, 4 vCPU; d8 16.1.152, sm 163.0, clang 18.1.3, wasm2c 1.0.42 +
local patch + the mask patch). Every replay is pinned to CPU 3, arm
order rotated, 3 reps, medians. Every arm replays hash-exact (full
memory hash) except as noted.

### Masking needs no memory-layout change

The emulator's memory is imported at a fixed size: 8192 pages (512 MB,
a power of two) unless an app asks for more (Spelunky: 2 GB), and it
never grows. A wasm2c host can therefore reserve a power-of-two window
and mask every address into it; no emulator change is involved.

`tools/wasm-replay/wabt-1.0.42-memcheck-mask.patch` (apply over the
local patch; a port of minimal-phone's 1.0.37 `wabt-memcheck-mask.patch`,
now 32-bit capable) adds `-DWASM_RT_MEMCHECK_MASK=1`:

- Every scalar, SIMD and atomic `default32` access becomes
  `base[(addr + offset) & mask]`. The runtime reserves
  pow2(max pages) + 64 bytes (an access straddling the end lands in the
  pad) and maps it all read-write. `replay-host.c` passes the initial
  size as the maximum in these builds (the emulator never grows its
  memory), so a 512 MB window reserves 512 MB, not the module's 2 GB.
  The bench below ran before that change, with 2 GB windows everywhere.
- The mask comes from a const global (default), the memory struct
  (`WASM_RT_MEM_MASK_SOURCE=0`), or an immediate
  (`=2 -DWASM_RT_MEM_MASK_CONST=0x1fffffff` for 512 MB; the runtime
  aborts if the memory's mask differs, so one build serves one size). Bulk ops (`memory.copy/fill/init`) keep their
  range checks. `FORCE_READ` reloads are dropped, as with
  `ALLOW_OOB_READ_ELIMINATION`.
- On 32-bit it turns on the mmap allocator (`WASM_RT_USE_MMAP`), which
  1.0.42 otherwise disables there.
- **Tradeoff:** an out-of-bounds wasm access no longer traps. It wraps
  into the window (or reads the pad) and silently corrupts. The
  emulator never relies on wasm OOB traps (guest faults go through its
  own page tables; no host code catches `memory access out of bounds`),
  so only an emulator bug changes behaviour: a trap becomes corruption.
  The `-nd` arms also drop the call-depth guard (stack overflow is a
  native crash).
- The patch's unit test (`scripts/mt/` in the run) traps for bounds and
  guard, and checks in-range values, the wrap at 0x20000, the pad
  straddle and offset wrap under all three mask sources.

### Box: `cycles:u` / `instructions:u` ratios, whole replay process

Baselines: wasm2c arms against **guard pages** (x86-64), `d8r`/`smr`
against `d8`/`sm` on the same window. `-nd` =
`WASM_RT_NONCONFORMING_UNCHECKED_STACK_EXHAUSTION=1`.

| arm | h2 | sc | sp | ut |
|---|---:|---:|---:|---:|
| guard pages, cycles / insns | 2.68G / 5.69G | 4.08G / 7.12G | 17.3G / 44.7G | 8.52G / 16.9G |
| guard pages, no `FORCE_READ` | 0.92 / 0.96 | 0.94 / 0.96 | 1.01 / 0.96 | 1.04 / 0.97 |
| bounds (stock: + depth counter) | 1.19 / 1.59 | 1.08 / 1.63 | 1.35 / 1.63 | 1.29 / 1.59 |
| bounds -nd | 1.04 / 1.47 | 1.11 / 1.54 | 1.15 / 1.32 | 1.14 / 1.40 |
| **mask -nd** (const global) | 0.98 / 1.25 | 0.95 / 1.29 | 1.11 / 1.17 | 1.07 / 1.22 |
| mask -nd, immediate (0x7fffffff) | 1.04 / 1.23 | 0.91 / 1.26 | 1.06 / 1.13 | 1.05 / 1.18 |
| i386 (`-m32`) bounds -nd | 1.60 / 2.66 | 1.49 / 2.95 | crash† | 1.66 / 2.43 |
| **i386 mask -nd** | 1.03 / 1.34 | 0.93 / 1.40 | 1.30 / 1.40 | 1.16 / 1.38‡ |
| clang tail-dup flags | 0.90 / 0.99 | 0.93 / 0.98 | 1.01 / 1.00 | 0.96 / 0.99 |
| REP, wasm2c | 0.91 / 1.15 | 0.83 / 1.19 | 1.01 / 1.09 | 1.06 / 1.19 |
| REP, d8 | 1.07 / 1.14 | 1.01 / 1.12 | 1.11 / 1.03 | 1.12 / 1.07 |
| REP, sm | 1.21 / 1.03 | 1.13 / 1.05 | 1.09 / 1.01 | 1.05 / 1.03 |

Cycles include node start, log reading and the snapshot/hash pump, so
they dilute the emulator share on the crossing-heavy h2/sc. Two arms
with the same code (tail-dup flags, below) still spread 0.90-1.04, so
read cycle ratios to ±0.1 on h2/sc and ±0.05 on sp/ut; instruction
ratios are exact. pureMs medians are in `box/ev/b-final.summary.json`.

† i386 bounds uses 1.0.42's malloc allocator on 32-bit; Spelunky's 2 GB
memory does not fit and the replay segfaults. The masked build
reserves with mmap and runs it. ‡ One of three ut reps failed to start:
`os_mmap failed: Cannot allocate memory`. A 2 GB + 64 B reservation
fails in 3 of 30 starts of a 32-bit process (ASLR fragments the address
space). With the 512 MB reservation (`replay-host.c` change above),
30 of 30 start.

Rerun with the 512 MB reservation (`box/ev/b-m32.*`, same rotation):

| arm | h2 | sc | sp | ut |
|---|---:|---:|---:|---:|
| bounds -nd | 1.19 / 1.47 | 1.09 / 1.54 | 1.08 / 1.32 | 1.14 / 1.40 |
| mask -nd | 0.99 / 1.25 | 0.95 / 1.29 | 1.04 / 1.17 | 1.02 / 1.22 |
| i386 bounds -nd | 1.59 / 2.65 | 1.52 / 2.95 | crash† | 1.60 / 2.43 |
| i386 mask -nd | 1.06 / 1.33 | 0.94 / 1.40 | 1.25 / 1.40 | 1.10 / 1.38 |

### What the numbers say

- **On i386, masking halves the instructions and cuts ~30-38% of the
  cycles against bounds-nd** (mask/bounds: h2 0.64-0.67, sc 0.62, ut
  0.69-0.70 cycles; 0.47-0.57 instructions). 32-bit codegen is the real reason:
  the bounds check is a 64-bit compare on a 32-bit target. On armv7
  (`--target=armv7a-linux-gnueabihf`, compile-only) `$uop_fast` drops
  from 10628 to 7024 instructions: each access's
  `adds/adc` + `subs/sbcs` + `bcc` (~5 instructions, ~900 sites) becomes
  one `and`.
- **On x86-64 masking costs ~+2-11% cycles over guard pages on the
  emulator windows** (sp 1.04-1.11, ut 1.02-1.07; +17-22% instructions)
  and saves ~5-15% against bounds-nd. The immediate mask is a little cheaper than the global.
  x86-64 hosts keep guard pages.
- **The stock bounds penalty is half call-depth counter** on the
  emulator windows (sp 1.35 → 1.15, ut 1.29 → 1.14 with `-nd`). The 12-13
  "bounds" arm measured both together.
- **The `$uop_fast` objdump** (x86-64; `$uop_fast` is `w2c_wa_f1647` in
  the compat gexp build): guard 3989 instructions, mask 5275 (~900 extra
  `and`), bounds 6682 (~900 `cmp`+`ja`), i386 bounds 13287, i386 mask
  6769. The dispatch load `(i32.load (local.get $pc))` is masked too.

### `$uop_fast` dispatch replication (REP): not landed

- **REP** (`scripts/rep.patch`, generated by `scripts/mkrep.js`) makes
  each of the 117 arm ends `(br $L)` a `br_table` on the next op. Each
  entry goes to the op's arm label when that label encloses the site,
  else to `$L` (56% direct). `$uop_fast_hist` is unchanged. Guest state
  is identical: the REP recordings hash equal to base on h2, sc and sp.
  On ut, registers and crossing counts are equal, but the guest hash is
  build-dependent, as it is for compat against tail-call.
- **V8 loses 1-12% cycles** (pure time +6-30%), and SpiderMonkey loses
  5-21%. Native code grows 7-8×: x86-64 V8 TurboFan 24.6 → 177 KB, Ion
  25.4 → 192 KB; arm64 V8 19.6 → 98 KB, Ion 23.6 → 169 KB. That is 117
  jump tables of 152 entries, plus one indirect branch each (2 → 118
  `jmp *`). The icache cost outweighs the extra branch-target
  history.
- **wasm2c gains on h2/sc (0.83-0.91) and is neutral to worse on sp/ut**
  (1.01/1.06), with +9-19% instructions (44% of tails dispatch twice).
  Per the landing rule (V8 must not lose) it is not landed.
- **No-WAT-change alternative:** clang 18 has no
  `-tail-dup-pred-size`/`-tail-dup-succ-size` (LLVM 19+), and
  `-tail-dup-indirect-size=64 -tail-dup-size=64` leaves the shared
  dispatch alone (still 6 indirect jumps, instructions 0.98-1.00). A
  clang ≥ 19 host could retry it.

### Recommendations

1. **32-bit wasm2c hosts (Kindle armv7, i386 kernel): build with
   `-DWASM_RT_MEMCHECK_MASK=1 -DWASM_RT_NONCONFORMING_UNCHECKED_STACK_EXHAUSTION=1`**
   (plus a native stack-limit check if the host has one) instead of
   `WASM_RT_MEMCHECK_BOUNDS_CHECK`. Pass the memory's real size as
   maximum so the reservation is 512 MB, not pow2(module max = 2 GB):
   a 2 GB + 64 B contiguous reservation is a large share of a 32-bit
   address space. Berrry carries 1.0.37; the 1.0.37 patch on
   minimal-phone's `bench/wasm2c-compat` is 64-bit-only. Port this one's
   32-bit changes (the `WASM_RT_USE_MMAP` default and the 32-bit mask
   type) or move to 1.0.42.
2. **x86-64/arm64 hosts keep guard pages**; add
   `ALLOW_OOB_READ_ELIMINATION` (−3-4% instructions).
3. **Do not replicate the `$uop_fast` dispatch in WAT.** Fusing a few hot
   pairs is still untested, but any fused tail must stay small enough
   not to repeat the 7× code growth.

## Replaying under another setting

Record a gameplay window once, at default settings. Then replay that one log
under every setting, or under another build with the same shape, and check
that the guest did exactly the same thing:

```sh
node tools/wasm-replay.js replay --log=R.warp --wasm=build/wine-assembly.gexp.wasm --engine=d8 \
  --hash=guest --set=set_uop_opt:0
node tools/wasm-replay.js replay ... --hash=guest --set=set_fpu_direct:0
node tools/wasm-replay.js replay --log=R.warp --wasm=ARM.gexp.wasm --log-wasm=BASE.gexp.wasm \
  --cross-build --hash=guest            # an experiment build, the same shape as BASE
```

**`--set=export:value[,...]`** applies settings right after SNAP, on every
instance:

- Each named `(i32)` setter export is called with its value.
- Then `test_arena_flush` and `uop_flush` run, so that no block decoded or
  compiled under the recorded setting survives. These are the existing flush
  exports. `invalidate_code_range` is deliberately not used, because it also
  arms the guest-visible page write-watch.
- A recorded XCALL of the same setter is replayed with the new value. This
  covers a thread spawn re-applying the launch flags.
- A setter or flush that calls an import is a divergence, because that call
  cannot be replayed.

`--flush` alone runs only the flush. Every engine takes these options. The C
host takes them with export names resolved to indices.

**`--hash=guest`** checks the log's GHASH instead of HASH. `--set`, `--flush`
and `--cross-build` require it. GHASH covers:

- All of linear memory **except** the emulator-private regions listed in
  `tools/wasm-replay/guest-state.js`: the decoded-code page directory and
  index, the thread cache and spill, the uop program stores and compiler
  scratch, the block-executor regions, and the census/histogram tables.
  - They are resolved by name from the recording build's `watx-facts.json`
    (`--replay-facts=`), or from the region map.
  - No address is written down.
- Per instance, the `get_eip`, `get_eflags`, `get_fpu_sw`, `get_fpu_top` and
  `get_fpu_tags` results, plus `$fpu_cw`.
  - `get_eflags` is `$build_eflags`. Two lazy-flag encodings of the same
    flags therefore compare equal.
- The guest registers are already covered, because they live in REGFILE,
  which is memory.

The recorder writes GHASH by default. `--replay-no-guest-hash` turns it off,
and `--replay-guest-private=A,B` overrides the region list. A v1 log has no
GHASH and is refused under `--hash=guest`.

**What makes a setting exact:** every crossing still matches crossing for
crossing (import arguments, export results), and the GHASH matches.

**`--loose=a,b`** names exports whose results may differ. Mismatches on them
are counted in `looseMismatches` rather than failing the replay. This is
safe because a replay feeds no export result into anything downstream.

When the replay changes a setting or a build, the default list is
`get_eip` (`get_eip,svc_flush` under `--cross-build`: the service-clock
block ledger differs per build while the guest hash does not), for this reason:
- While a thread is parked mid-block (msgwait), threaded code leaves `$eip`
  at the block entry, but the uop tier leaves it at the instruction itself.
- A flush also re-runs every block cold.
- So on Heroes II, `--set=set_uop:0` returns a different `get_eip` 59 times
  in 100 batches, and every other setting does so 3 times.
- At a batch end both tiers are exact, and GHASH includes `get_eip` there.
  The real `--no-uop` and `--uop-opt=0x7fdb3` runs end every batch on the
  same EIP as the default run.

`--loose=` (empty) turns the default list off. `--trail=N` prints more than
16 crossings on a divergence.

**What a failure prints:**
- A setting that changes something the host sees fails at that crossing. It
  prints the last 16 crossings, with the `S` setter calls among them.
- A setting that changes only guest memory fails at GHASH. With
  `--replay-page-hashes`, it also names the differing hashed pages.

**`--cross-build`** accepts a log recorded with another build. The two builds
must map 1:1:

- equal imports, apart from the memory's shared flag;
- equal exports, name for name and type for type, in order;
- every global equal in type, mutability and init.

A moved region base changes an init and is refused. An arm that adds a global
or an export has to be recorded on its own build.

Validated on 2026-11-29, against a Heroes II log recorded at the defaults
(batches 2030:2130). Evidence: `scratch/runs/20261129-branch-pred/settings/`.
- These replays all pass with the recorded GHASH:
  - `set_uop_opt` at `0`, `0x7fdb3`, `0x7fdb7` and `0x4007fdb3` (R3c);
  - `set_fpu_direct:0`;
  - `set_uop:0`.
- They pass on node, d8, sm and jsc.
- A build with `$eval_cc`'s Z and NZ arms swapped fails under
  `--cross-build` at event 47 (`svc_flush` returned a different value),
  with the trail.

`test/test-wasm-replay-settings.js` covers all of this on a small module:
- a setting that changes only private memory passes;
- a setting that changes a crossing fails with the trail;
- a setting that changes only guest memory fails on GHASH;
- a log without GHASH is refused.

## Not covered

- Full-app replay under wasm3 or wabt interp. These were scoped out: wasm3
  cannot run threaded dispatch, and wabt interp is ~200× slower.
- V8 DrumBrake: it is not compiled into the jsvu d8.
- Threads that actually run concurrently. Replay is one OS thread with
  instances interleaved in recorded order.
- Audio, GL and the renderer: these are host work and are deleted by design.
- x86-64 native disassembly. Some windows are only a few hundred ms, so their
  numbers carry tier-up time.

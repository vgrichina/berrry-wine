# Wine-Assembly

x86 Windows 98 PE interpreter in raw WebAssembly Text (WAT). Runs real Win32 executables (mostly 1995-2002 game demos and shareware) in the browser via a Forth-style threaded-code x86 emulator. Every task here is compatibility or performance work on that emulator; disassembling a game is only ever done to learn what the emulator must implement.

This file is the index. Rules are one line each; the detail lives in the linked doc, which you read when your task touches it.

- **WATX**, the WAT dialect the source is written in (includes, macros): try it at the [WATX Playground](https://watx.berrry.app); the vendored compiler is `tools/watx-src/`.
- **Berrry** ([berrry.app](https://berrry.app)) hosts the public site [berrry.wine](https://berrry.wine). The agent API for publishing Berrry apps is [berrry.app/skill.md](https://berrry.app/skill.md). Deploy only when the owner asks.

## Hard rules

- **Build:** `bash tools/build.sh` (WATX compiler, not `wat2wasm`). Source order lives only in the `(include ...)` list of `src/main.watx`; a new `src/*.wat` must be added there. → [docs/build.md](docs/build.md)
- **Dispatch:** every handler ends in `(dispatch-next)`, never `(return_call $next)`, and declares `(local $nx_fn i32) (local $nx_op i32)`. → [docs/build.md](docs/build.md#dispatch-macro)
- **Stubs fail fast:** unimplemented APIs call `$crash_unimplemented`. Never replace one with a silent `return 0`; implement the real behavior or leave the crash. → [docs/concepts.md](docs/concepts.md)
- **New Win32 API:** *append* to `api_table.json` (never insert mid-array), write `$handle_{Name}`, then run **both** `node tools/gen_dispatch.js` and `node tools/gen_api_table.js`. → [docs/concepts.md](docs/concepts.md#adding-a-win32-api)
- **Logical `i32.and`:** normalize raw pointers, handles and counts to `0/1` first (`i32.ne x 0` / `i32.eqz`); raw operands only for real bit masks.
- **Addresses:** most region bases are placed by the compiler and move. Never copy a hex base into code, notes or JS; run `node tools/region-layout.js`. → [docs/memory-map.md](docs/memory-map.md)
- **Debug output:** use the built-in tracing before adding any `console.log`; extend a tracing wrapper if a primitive is missing. Source stays clean. → [docs/tracing.md](docs/tracing.md)
- **Evidence:** every investigation writes `scratch/runs/<unique-id>/`, with `result.json` written last; a screenshot is not proof of playability. → [docs/agent-workflow.md](docs/agent-workflow.md)
- **Message board:** `messageboard.txt` is append-only. Add with `echo "$(date -Iseconds) <agent> <note>" >> messageboard.txt`, never edit or patch it. Read the last 40 lines before touching files another agent may own. → [docs/agent-workflow.md](docs/agent-workflow.md#message-board)
- **Performance:** measure fixed work and CPU time (snapshot + replay), never wall-clock or headless fps. Without a GPU (Boat), 3D games run with `--null-gpu`. Every optimization variant needs V8 *and* SpiderMonkey native disassembly. → [docs/perf-method.md](docs/perf-method.md)
- **Game files:** read `docs/re-notes/<app>.md` before investigating a game and add to it when you finish.

## Doing X → read Y

| Task | Read first |
|---|---|
| Add or fix a Win32 API, flags, thunks, yields | [docs/concepts.md](docs/concepts.md) |
| Window, paint, message, input bug | [docs/messages.md](docs/messages.md) |
| Memory, regions, `g2w`, big-memory apps | [docs/memory-map.md](docs/memory-map.md) |
| Build failure, a gate, include order | [docs/build.md](docs/build.md), [docs/source-parts.md](docs/source-parts.md) |
| Running a game headless: manifests, clocks, threads | [docs/cli-run.md](docs/cli-run.md) |
| Stop/close, Worker or render-endpoint retirement, memory release | [docs/lifecycle.md](docs/lifecycle.md) |
| Tracing, breakpoints, watchpoints | [docs/tracing.md](docs/tracing.md) |
| A specific game | [docs/re-notes/](docs/re-notes/README.md) `<app>.md` |
| A DOS program on the desktop (toy VM) | [docs/dos-on-desktop.md](docs/dos-on-desktop.md) |
| Performance work, benchmarks, snapshots | [docs/perf-method.md](docs/perf-method.md), [docs/snapshot.md](docs/snapshot.md), daily numbers: [docs/perf-log.md](docs/perf-log.md) |
| Browser perf, iPhone | [docs/browser-perf.md](docs/browser-perf.md) |
| JS libraries, rendering surfaces | [docs/js-libraries.md](docs/js-libraries.md) |
| Evidence, dashboard, board, storage | [docs/agent-workflow.md](docs/agent-workflow.md), [ops/README.md](ops/README.md) |
| Any tool's full options | [docs/tools.md](docs/tools.md) |

## Most-used commands

`node test/run.js --app=sol --quiet-api --max-seconds=30` runs a registered app (`lib/apps.js`) headless; prefer app IDs, which carry complete file manifests. In the browser, open `index.html`, pick an app and click Launch.

- `--max-seconds=N` / `--max-batches=N`: bound the run. `--batch-size=N`: block budget, so raise it before diagnosing frozen animation. `--tick-ms-per-batch=N`: guest clock.
- `--trace-api[=Names]` with `--trace-from=N --trace-to=N`; `--trace-ctrl` (wrong pixels), `--trace-input` (swallowed clicks), `--trace-sched` / `--trace-thread` (hangs: read held critical sections first), `--trace-host=Names` (wrap imports no category covers).
- `--break=ADDR`, `--break-api=Name`, `--watch=ADDR`, `--count=ADDR`.
- `--input=B:ACTION:ARGS,...`: keydown/keyup/click/png/`dump-mem:0xADDR[:LEN]`, the last for memory *at that batch* rather than `--dump=` at exit.
- `--snapshot-save=B+N:F.wasnap --snapshot-save-exit` once (first quiet batch in B..B+N, else it stops and names the reason), then `--snapshot-load=F.wasnap`: start at gameplay in seconds instead of booting every run. `tools/snapshot-verify.js` proves a save restores exactly. → [docs/snapshot.md](docs/snapshot.md)
- `node tools/region-layout.js` · `node tools/disasm_fn.js EXE ADDR` · `node tools/xrefs.js EXE ADDR` · `node tools/func-index.js N` · `node tools/dump2png.js LOG --width=N`

Keep this file an index, under 8 KB (`tools/check-claude-size.js` fails the build above that). New detail goes into a doc in `docs/` with a one-line pointer here.

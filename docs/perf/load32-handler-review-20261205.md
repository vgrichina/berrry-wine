# Packed dword load: register-base reuse already native

T-d77a4343 / T-797f7d86, 2026-12-05. Windows 98 emulator compatibility and
performance engineering. No game tracing or disassembly was needed.

The single hypothesis examined was that an explicit local for `$reg_base`
would remove a repeated global load in `$th_load32_rop`. Fresh native captures
from both optimizing engines disprove it. No emulator variant was created.

The WAT mentions `$reg_base` twice: once for the destination register address,
once for the base register read. The concrete counterexample to the proposed
redundancy is the actual native handler:

| Engine | One global load | Reuse for the two register addresses |
|---|---|---|
| V8 TurboFan | `0x20`: load into `r11d` | `0x32`, `0x3d`: scaled `lea` using the same value |
| SpiderMonkey Ion | `0x26`: load into `eax` | `0x35`, `0x40`: scaled `lea` using the same value |

Both engines also absorb the register-index multiply by four into `lea`.
The signed packed displacement is shifted at V8 `0x45` / Ion `0x49`, then
added with 32-bit wrapping at `0x48` / `0x4e`. Source and destination register
addresses differ in general; their two `lea`s are not duplicate expressions.
Naming a local therefore has no demonstrated native operation to remove.
This conclusion is specific to register-base reuse, not a claim that the
whole handler is optimal.

V8 inlines the `gl32` path into this handler (1920-byte captured segment).
Its direct path retains the shared-address authority check before the direct
span check; it then reaches a dword read without a `gl32` call. Ion retains
the `gl32` call at handler `0x50` and saves the already computed destination
address at `0x3a`, restoring it at `0x5b` before the store at `0x5e`.
Its standalone `gl32` retains the shared-address helper call at `0x2a` before
the direct-span test at `0xb8`. These are native structure observations,
not measurements of internal CPU or call overhead. The corpus's approximately
1.185% V8 enclosing-function CPU and invocation counts do not price these
individual operations.

A concrete next investigation is to attribute Ion CPU to the retained
handler-to-`gl32` call and its destination spill, with V8's already inlined
path as a control, before considering any source inlining. It was not
investigated as a second hypothesis here. Any future change must retain the
shared-first authority, exact four-byte access and wrapping, destination
address evaluation before the possibly faulting load, SEH/remap behavior,
and unchanged dispatch. No direct-window-first proposal is reopened.

Evidence: `scratch/runs/load32-handler-shared-perf-20261205T192150/`.
Run `inspect.cjs` for captures and `native-verdict.cjs` for source-input,
native-hash and single-global-load checks. The locked full build passed.
The frozen module is SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`;
compiler facts, Git commit and binary source diff are retained. The source
hashes match the compiler inputs. Foreign WIP in this control remains
unchanged and is not qualified as an original corpus module.

The captures are x86-64 V8 15.7.57 TurboFan and SpiderMonkey C158.0 Ion,
function 602. `native.json` records exact ranges and binary hashes for the
handler, `gl32`, `g2w`, and `shared_heap_address`. V8 compilation uses
`--perf-prof --no-liftoff --no-wasm-lazy-compilation`; SM uses
`--wasm-compiler=ion` and `wasmExtractCode`, through `tools/wasm-native.js`.
Temporary whole-module native dumps are removed by the capture script.

No semantic change exists to qualify, so no guest tests, replay A/B, FULL
endpoint comparison or final CPU measurement was run. No speedup, 15% target
or per-game regression result is claimed. No Boat box was created; box ID,
state, expiry and stop receipt are null. No game processes or emulator locks
were acquired. All excluded actions, MMX source/commit behavior, historical
UNKNOWN results and closed game scopes remain untouched.

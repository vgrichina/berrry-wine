# Warcraft III `_control87`, 2 December 2026

Task T-121de89c; evidence `scratch/runs/20261202-warcraft3-control87/`.
One CRT API repair passes the original startup call. Current startup now
fails on missing `_ismbcspace` in Game.dll before the menu. No gameplay,
unit movement/actions, snapshot A/C/R, WARP, presentation denominator,
WebGL qualification, CPU result or quiet benchmark queue is claimed.

The predecessor released all CRT/API/generated paths at 10:41:53 UTC after
publishing `_clearfp` in `f94a65276`. Those files were clean before ownership.
The released foreign controller microtask change and its test were inspected
and preserved byte-identical; neither is adopted by this commit. The historical
game note, preparation note and canonical perf recipe also remain unchanged.

`_control87(new, mask)` now translates between FLOAT.H's abstract exception,
precision, rounding and infinity-control bits and the calling instance's
existing `$fpu_cw`. It merges in the abstract domain, returns the updated
abstract state, supports a zero-mask query and preserves unselected hardware
bits. It changes no status flags, TOP, tags, physical registers or sibling
instance state. The cdecl epilogue leaves both arguments to the caller.
Denormal *exception masking* is supported; denormal *flushing* is ignored for
this legacy x87 target, as documented for x86 without SSE2. Modern combined
x87/SSE2 control and `EM_AMBIGUOUS` are outside this Win98 x87 contract.

The primary contract and constants are from
[Microsoft's `_control87` documentation](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/control87-controlfp-control87-2?view=msvc-170).
The emulator's FLDCW/FNSTCW and rounding paths already use the same per-instance
control word in `src/06-fpu.wat`, `src/07b-loop-match.wat` and
`src/07d-uop-engine.wat`. No Wine or reference DLL was executed.

The focused tracked test passed **52,243 public PE/IAT/x86 calls**, covering
all six exception bits, every documented precision/rounding/infinity mode,
individual and combined masks, partial field masks, query, reserved-bit
preservation, updated return, GPR/flags/stack canaries, sticky status flags,
physical payload and sibling isolation. Executed x87 FLDCW/API/FNSTCW round
trips and FISTP of positive/negative 1.5 verify hardware visibility and rounding.
The exact original arguments `new=0x0009001f, mask=0x000fffff` return
`0x0009001f`, with raw CW `0x027f`. Thirteen existing controller tests and the
full `flock /tmp/wine-build.lock bash tools/build.sh` passed. Two initial
fixture runs failed because the test caller omitted argument pushes before
CALL; the corrected caller and expanded-status final test passed. Those failed
logs remain evidence. The predecessor's unrelated `_fpreset` payload failure
was already reproduced with parent sources; this task makes no second repair.

All 12 registered original media files were verified against the predecessor's
size/SHA-256 list before execution and again afterward. No media was downloaded,
changed, patched, copied or replaced. Fresh ordinary supported CLI execution
used `--app=warcraft3_demo`, registered `-opengl -window`, cooperative threads,
20,000 blocks per batch, software GL/GPS, fixed entropy and the maintained
`wc3g` input schedule. Guest keyboard/mouse actions exist solely to implement
the Windows game's input inside the emulator. No scripted input was reached.

The tested base module is SHA-256
`7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679`
(2,623,519 bytes). Compiler input hashes for all 151 WAT fragments match the
launch source inventory exactly. The Git base, dirty source patch, input hashes,
compiler identifier, exact command and retained tested module provide recovery;
there is no source-tree archive. With `--snapshot-control`, the CLI applies
its existing snapshot transform. The deterministically reconstructed twin is
`d19851a9432971c72ccbf610778b8f46bcf1171ee09d5342c5f8fc445f5d4ee9`
(2,679,204 bytes); it is retained with the transform recipe, rather than claimed
as a separately observed per-load hash. This is functional provenance, not a
qualified snapshot/replay module pair.

Original execution returned `0x0009001f` from all three observed `_control87`
calls, then trapped on **missing `_ismbcspace`**, argument `0x74` (`t`):

- Game.dll loaded at runtime `0x00561000`, original base `0x6f000000`.
- Runtime block EIP `0x0059e41d`, original block VA `0x6f03d41d`.
- Original `mov edi,[0x6f4ec14c]` loads the import, then `call edi` at
  `0x6f03d427`; original return `0x6f03d429` (runtime `0x0059e429`).
- Stack ESP `0x074ff928`; return followed by `0x00000074`. Nearby bytes
  spell `Units\MiscData.txt`; static code trims trailing whitespace.

Blocker ID **W3-ISMBCSPACE-STARTUP-20261202**. This is an observed missing API,
not a conclusion about that API's required locale/multibyte implementation.
The exact failing batch is not recorded: the last filesystem activity names
batch 4, while the successful control calls are in the bounded 0..20 trace
window. The requested 2,000-batch step did not complete. A separate fresh,
endpoint-free ordinary run bounded at 30 batches reproduced the same blocker;
its log and native receipt are retained. The API remains fail-fast, unfixed.

The first game scope exited 1 with `leaked:false`; the controller's socket
hangup reflects that crash, not a successful step. Endpoint 18524 was never
contacted again. The diagnostic scope also exited 1 with `leaked:false`.
All test/control/game native scopes and named watcher PIDs were checked closed.
No benchmark box, worker, public deployment or `/dev/shm` scratch was used.
Box ID/state/expiry/create/delete/stop receipt are all null. The perf directory
contains current preparation only and remains ineligible for measurement.

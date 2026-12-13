# Display-list server attribute pair, 5288

Authored public OpenGL emulator rendering compatibility only. No original
game/private binaries, Windows reference runs, or game/art causality claims.
SimGolf, DR2, Requiem and the frozen scopes remain unchanged.

## Contract and repair

Primary references are Khronos [OpenGL 1.1](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf)
section 5.4 and [OpenGL 2.1](https://registry.khronos.org/OpenGL/specs/gl/glspec21.pdf)
sections 5.4, 6.1.15 and appendix A.1 item 9. Server PushAttrib/PopAttrib are
listable. Client PushClientAttrib/PopClientAttrib execute immediately during
compilation. COMPILE records commands; COMPILE_AND_EXECUTE also executes them.
List execution uses the current context/state. Command errors occur at
execution. Unknown mask bits are ignored, rather than producing a mask error.
Stack overflow/underflow and Begin/End errors leave the operation unapplied.

An independently authored PE fixture, loaded through checked load_pe, resolved
the public DLL exports and reproduced the unsupported-command trap at
NewList(COMPILE), PushAttrib(1). The retained 5276 note had explicitly left
this gap unqualified. Production source stayed read-only until this RED.

Three functions change across two source files:

* `gl_list_scalar_command` admits the existing public opcodes 76 and 77 to
  value capture. No opcode is reordered and no host/public ABI changes.
* `gl_list_intercept` rejects server attribute operations within an executing
  Begin/End after list capture. COMPILE returns before this check;
  COMPILE_AND_EXECUTE records once and reaches it once.
* `gl_eval_query` relinquishes its premature server attribute Begin/End check.

Playback already enters the ordinary encoder in the caller's context. Thus
these commands reuse the existing server stack and its selected state-group
snapshots at playback; lists never own attribute frames or compilation-time
state snapshots. The existing pre-observer server stack check handles limits
before any of the state stacks changes. List deletion/redefinition frees
command bytes, independently of live context frames. Client attributes and
all three published 5276 raster/validation functions remain unchanged.

## Independent checks

`test/test-gl-display-list-server-attrib-contract.js` uses a small authored
PE and x86 stdcall stubs through actual DLL exports. It checks caller stack,
callee-preserved registers, immutable code/input guards, query/output guards,
and public context/window/DC/DLL cleanup. The renderer's capture/replay helpers
do not generate expectations. Literal red/green/blue interiors in a 32x32
image and literal GL query values supply the oracle.

Coverage includes two different caller colors; geometry before, inside and
after playback; unchanged geometry/state during COMPILE; single-effect
COMPILE_AND_EXECUTE using deliberately unbalanced lists; nested/selective
current, polygon and enable groups; viewport/depth-range, scissor, fog, alpha,
depth and texture state under ALL_ATTRIB_BITS; zero and unknown masks;
overflow/underflow at execution; immediate and compiled Begin/End errors;
redefinition/deletion with a live frame; immediate client pixel-stack behavior;
and independent list namespaces/live frames in two public WGL contexts.

The fixture ran in the local Node main emulator instance and queried guest
TID 1. This is not browser forwarding, actual Worker execution or a TIDs 1..16
qualification. No additional observer bank was introduced.

## Evidence and limits

Evidence is in `scratch/runs/gl-display-list-server-attrib-contract-20261213T5288/`.
The canonical tested full-build module is
`2289d8e307af25a846698b5e141ef76d92c5cff4812783e52af95a0b69a91395`.
All 160 raw WAT inputs reconstruct from base commit
`d460cb4000b901c634c78b33fc984d732b0a7842` plus `tested-shared.diff`.
The compiler control matches the full module after removing only the
`wine-region-layout` custom section. Shared frozen/foreign WIP is included;
this is not a clean-published-tree module claim.

The initial locked build stopped on a foreign changing callback-census
producer; the later Node 24 locked full build passed. An initial test harness
mistook double API argument counts for stack-word counts, then corrected its
own check without changing production. A run-helper relative import error
occurred before emulator admission. These failed scopes are retained.
An initial source-recovery audit omitted another worker's staged hunks;
combining retained diffs recovers every tested raw input with zero mismatches.

The 21 existing focused GL suites passed: server/client attrib, display lists,
matrix observer/stacks/list isolation, viewport/depthrange (1355 and 1404),
scissor, fog, alpha, front-face restoration, both-face culling, polygon mode
1417, polygon offset, the full 5276 literal fixture, period server state,
software raster/lines/multitexture/ortho-fog. The LoadPE caller gate passed.
Legacy 1500 was not rerun here; its documented identical baseline exact-edge
failure remains outside scope and its assertion is unchanged. No all-suites,
native Windows CI parity, performance or original-game claim is made.

Exact function reversions and semantic mutations are compiled in memory;
no variant overwrites shared source. Their modules, source pins, failing logs,
and finite native process receipts are retained. The final result records
actual failures, artifact hashes and process closure. No Boat box was created;
box identity/state/expiry/create/delete/stop receipt are all null.

Final public coverage passes 643 guarded calls and six pixel observations
(226 literal pixel comparisons). All three exact changed-function reversions
fail. The interception reversion traps at the invalid Begin/End list playback
and subsequently during cleanup; its first failure is logged separately.
Zeroing the captured mask, executing COMPILE and replacing replayed PopAttrib
with an immediate query all fail; the COMPILE mutation also changes literal
pixels. Ten source-compiling controls were rerun with transparent evidence
wrappers retaining their unchanged returned modules and compiler identities;
every module hash and all 160 raw source pins verified. An earlier wrapper
missed the sealed compiler loader, so its successful runs carry no module-pin
claim. A second locked publication build passed and produced the identical
canonical module. Frozen and foreign hunks are excluded from this change.

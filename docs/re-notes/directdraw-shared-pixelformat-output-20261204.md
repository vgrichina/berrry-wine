# DirectDraw surface GetPixelFormat shared output (2026-12-04)

Run: `20261204-refill-directdraw-shared-pixelformat-output`.

This is original-game rendering compatibility work: the guest asks a public
DirectDraw surface for its pixel format in guest-owned memory. No game binary,
renderer, backend, input or audio implementation changes are involved.

Existing `test-directdraw-pixel-format-output.js` exercises direct handler calls,
format variants, guards and split sparse mappings; `test-directdraw-palette-format.js`
also uses helper exports. Neither covers a public x86 surface method writing to
an allocation returned by `HeapCreate(HEAP_SHARED)` / `HeapAlloc`.

The new bounded fixture loads a generated PE, resolves `DirectDrawCreate` through
the public loader, creates one 8x8 offscreen RGB565 surface through slot 6, and
calls its published GetPixelFormat slot 21. Independent 48-byte linear and shared
allocations hold an eight-byte prefix, caller-initialized 32-byte DDPIXELFORMAT,
and eight-byte suffix. Expected DWORDs are exactly
`[32, 0x40, 0, 16, 0xf800, 0x7e0, 0x1f, 0]`. Every public call checks stdcall ESP,
the complete stack frame, four nonvolatile registers and balanced guest spans.
It also checks invalid dwSize=31 and NULL HRESULTs, untouched guards and the
other output buffer. Heap allocations, COM surface/parent and fixture allocations
are released in finally. FreeLibrary is attempted for the synthetic built-in
ddraw handle; the current loader returns zero for that handle.

Baseline module SHA-256
`7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`
passes the linear control but returns `0x80070057` for the genuinely allocated
shared output. The mapping validator only recognizes process-local linear/sparse
backing. The existing guest-span gather/writeback already supports shared authority
reads/stores. The minimal repair permits a shared-heap address past that validator
in **GetPixelFormat only**, retaining dwSize validation and the existing span path.
Authority reads gather all 32 bytes before output writes.

Candidate module SHA-256
`f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`
passes the new fixture (18 public calls including cleanup). The existing output
regression passes all 13,926 assertions. This establishes only the specified
RGB565 shared-output contract, not original-game playability or a format matrix.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes, and test
tier membership validates. All fixture scopes use a free weighted emulator slot,
finite native supervision and a 6 GiB free-disk floor; their receipts report no leaks.

The initial task published this note alone and retained the repair and dependent
fixture uncommitted because the production file contained other owners' work.

Completion run: `20261204-refill-1757-directdraw-pixelformat-repair`.
The successor verified no intervening GetPixelFormat repair and adopted the exact
four-line validation change and byte-identical existing fixture. The literal
pixel format and every guard remain unchanged; no second format matrix was added.
The mandatory locked build passes, with all 152 compiler-input hashes matching
at capture. The existing public fixture passes on canonical and compatibility
modules, 18 calls each including cleanup. The adjacent allocated-shared
GetSurfaceDesc fixture passes 17 calls, including its independent RGB565 literal,
full guards, ABI, span balance and resource cleanup. The canonical module used by
these fixtures is SHA-256
`58955c71e4abc9e453f8e2a5b8ec0784aae6a151b21b347ffeae006778784629`.

Two earlier build scopes were stopped by the 6 GB disk guard and are not passes.
The original extra-export pixel-format regression was stopped during compilation;
a broader descriptor run was stopped after startup; a proposed Git-HEAD-only
isolation scope was refused at its first disk sample. Those scopes are closed,
report no tracked leaks, and remain UNKNOWN. No failed assertion was retried and
no oracle was changed. The historical 13,926-assertion result above belongs to the
initial task, not this completion. Current validation covers the bounded public
shared-output repair and adjacent shared descriptor contract on the mixed tree;
it makes no isolated-commit or original-game claim.

Publication uses a private Git index containing only GetPixelFormat, this note
and the unchanged dependent fixture. All other DirectX work and foreign staged
entries are preserved. Evidence retains the exact handler and fixture patches,
compiler facts, module hashes and every interrupted scope; no source tree or
module copy is retained by the completion run.

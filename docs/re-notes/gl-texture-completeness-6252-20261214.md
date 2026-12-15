# GL 1.1 software texture completeness (6252)

Windows 98 emulator rendering compatibility for guest programs only.

## Primary derivation, before implementation

The [Khronos OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf),
4 March 1997, is pinned in the run: 1008818 bytes, SHA-256
`85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3`.
Section 3.8, pages 88–90, defines legal dimensions as powers of two plus
twice border width (0 or 1). Zero width/height defines a null texture; a null
level zero acts as disabled texturing. A null data pointer with nonzero
dimensions instead allocates an image with unspecified contents.

Section 3.8.1, page 97, requires all levels 0 through p for any of the four
mipmap minification filters, even when the primitive is magnified. With
level-zero interior dimensions 2^n by 2^m, p=max(n,m). Each axis halves to
one and stays one while the other continues halving. Every required level
must have the same internal-format symbolic constant and border width.
Equal base-format classes are insufficient: RGB and RGB8 are distinct
internal-format constants. Levels above p are insignificant. NEAREST and
LINEAR use only level zero. MAG never relaxes the MIN completeness rule.
No BASE_LEVEL/MAX_LEVEL parameters or later-version behavior are implied.

Section 3.8.6, pages 102–105, chooses enabled 2D before 1D. An incomplete
selected 2D texture disables that unit's texture application; it does not
select a lower-priority 1D texture. Disabled texturing passes the incoming
fragment unchanged to the following stage, bypassing its environment.
This is neither a black sample nor a white sample processed by REPLACE/ADD.
The existing multitexture pipeline applies the remaining complete unit in
its established order. ADD is already provided by the separately pinned
original EXT_texture_env_add contract from 6180; no extension is introduced.

## Storage audit

The public 2D object owns a 360-byte slot: base/mip surface handles and sampler
flags, followed at +56 by twelve 24-byte image records containing surface,
width, border, exact internal format, definition status and height. Existing
draw capture copies both slots verbatim, and mutation/deletion fences keep
referenced surfaces alive until consumed. The executing raster can validate
those records without looking up future current context state or extending
the packet. The 1D path already validates its complete chain at capture and
retains the result in its existing 56-byte per-unit record. Its selector
already honors enabled 2D priority. Legacy contextless observer slots retain
surface dimensions but no public internal-format metadata.

Prior 6228/6240 evidence remains historical evidence, including explicit
incomplete-chain compatibility policy; it is not the new conformance oracle.
Evidence: `scratch/runs/gl-texture-completeness-20261214T6252/`.

## Implementation and literal checks

`gl_sw_2d_complete` admits the executing draw's selected 2D slot only when its
base is non-null and, for mipmapped MIN filters, its entire required chain
has the exact dimensions, border and internal-format constant. Unit zero
uses its existing disabled-environment path; unit one skips its own stage.
The sampler then selects the admitted mip directly, removing the descending
missing-level fallback. No packet fields, storage/query acceptance rules,
normal, lighting, texture generation, texture matrix or browser shader code
change.

The new checked-PE fixture constructs independent literal RGBA before any
hash comparison: 605 whole 8x4 buffers per route. It covers six base formats,
REPLACE/MODULATE/existing ADD, 1D/2D priority, both units and mixed units, all
six MIN and both MAG filters, empty/default/deleted/reused textures, missing
middle/final levels, size/format/border disagreement, border-one chains,
insignificant levels, base redefinition, existing NPOT/border rejection,
queued image/filter/deletion mutations, lists, client arrays, two contexts
and actual emulated TIDs 1 through 16. Complete controls precede individual
incomplete mutations and repairs. Direct and actual production RenderWorker
routes compare every output byte, with real acknowledgements and fences and
joined Worker termination.

Two old fixture adjustments follow the literal primary rule. The contextless
software mipmap fixture now expects incoming white for incomplete chains,
and supplies the missing levels for its existing colored complete controls.
The sphere positive control formerly used RGBA at level zero and numeric 4
at level one. Although both map to RGBA components, page 97 requires the same
internal-format constant. Its level-one setup now also uses RGBA; every
existing expected pixel is unchanged. Historical captures remain untouched.

The actual entire owned raster patch was reversed in the shared source while
peer compiler readers were closed. The original source SHA was
`6e788bd0442d102bdef76fd2a20a42e1f4f8a9a6763c3b8069c4e1bafc5ba374`.
The same saved checked PE and texture inputs produced literal missing-middle
and exact-format failures on both direct and actual Worker routes. Restoring
the patch recovered source SHA
`3f0ebfc44a95b0b56bc81223fb5a8a94e977a7f13eff40eac897a4ba0795619e`,
the identical compiled module and all 77440 RGBA bytes on each route.

First unsuccessful author scopes are retained: an unsupported WAT spelling
was corrected before compiling; an unnecessarily quadratic guard loop hit
its fixed deadline and was replaced by whole-input frame guards plus caller
guards; the initial synchronous Worker fixture reached the manager's pending
message limit and now yields between frames so real ACK bookkeeping drains.
The first inherited wrapper incorrectly mapped a deadline's null exit to
zero; its terminal record still shows the failure, and subsequent wrappers
require actual exit, close and both EOFs. None of these failures is counted
as a passing check or a semantic mutant.

Evidence is confined to the ignored run directory. This task makes no new
Windows-oracle, original-game, browser/GPU, CI, performance, clean-module or
full-host-stop claim. The 23 retained Windows oracle files are checked for
identity only. Audio changes present in the shared compiler closure belong
to other workers; their CLOSED hashes are inputs, not accepted audio work.

The first new-module eye-linear (6196) complete-control run exposed the same
RGBA-versus-numeric-4 setup error. Audit found one such mip definition in
6196, two in object-linear 6192 and one in ADD 6180. Only those internal-format
arguments change to RGBA, matching their base images; all expected pixels
remain literal and unchanged. The first 6196 disabled-white failure and
original pre-execution pins remain retained. Revised fixture pins precede
the remaining full controls and standard build; production code and all
160 compiler inputs remain identical.

The broad-gate audit also found a contextless raster positive control with
only a 2x1 RGB base but default/restored mip MIN. It now supplies the required
1x1 RGB mip using its existing blue input, after its upload-count assertion.
This preserves every old expected MAG/environment pixel and filter state;
the primary requires completeness even while magnifying. No runtime source
or metadata acceptance rules change. Pins for this previously unexecuted
fixture are refreshed before its broad-gate execution.

The 77 existing GL assertion executions include the six corrected complete
6196/6192/6180 direct/Worker executions already performed by the comparison
phase. They are counted once and are not redundantly rerun by the remaining
broad-gate driver. All six execute the full fixtures on the pinned candidate
module, with unchanged literal expected buffers.

## Completed checks and closing inputs

All 77 existing GL assertion executions passed, plus the checked-caller audit,
605 literal frames per direct/actual Worker route, twelve meaningful compiled
pixel mutants and the actual whole-owned-raster reversal/restoration proof.
Complete 6240/6228/6208/6196/6192/6180 buffers (120/66/60/60/172/123 frames)
are byte-identical across old/new modules and both routes. The entire 120
production draw packets, including state, descriptors, vertices and textures,
compare equal without excluded fields.

The final exact Node24 PATH/flock standard build passed with unchanged gates
(322.6 MB compiler peak), separately retained 160 input/compiler facts and an
entire module byte-identical to the tested module. All consumers closed at
22:34:43 UTC; every pinned input matched again at the closing check. The
shared IT/audio input-reader hold was then released before archival and Git
publication. Later checks retain all tested input identities from that closed
receipt and check current owned files, Node, run helpers and the 23 oracles;
mutable peer source can progress after release. No state, packet or output
comparison is excluded by this post-close ownership rule.

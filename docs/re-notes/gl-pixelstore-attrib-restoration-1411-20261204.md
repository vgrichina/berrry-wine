# Client pixel-store attribute restoration: stop on existing coverage

Static investigation only; stopped because equivalent semantic coverage already
exists. No new test, production edit, reproduced defect, runtime result or build
pass is claimed. Run: `20261204-refill-1411-gl-pixelstore-attrib-restoration`.

`test/test-opengl-client-attrib.js`, lines 97–109, saves unpack alignment 8,
row length 19, skip rows 2, skip pixels 3 and LSB-first 1; pushes mask 1
(`GL_CLIENT_PIXEL_STORE_BIT`), changes alignment to 2 and the other fields to
zero, then pops. It queries the saved values and uploads a 2×2 RGB/U8 image.
With a 64-byte row pitch, source offsets 137 and 201 select distinct rows.
The entire canonical RGBA payload has this literal oracle:

```
11,23,37,255,41,53,67,255,71,83,97,255,101,113,127,255
```

This is the requested asymmetric tiny upload after restored alignment, row
length and skips. The suite also checks selective masks, overflow/underflow,
begin/end errors, context isolation, pending-frame deletion and immediate
display-list behavior. `test/test-opengl-texture-copy-readback.js` independently
checks literal unpack rows/skips/alignment and client-pop pack offsets, with
guarded readback. The prior alignment investigation
`gl-texture-unpack-alignment-1308-20261204.md` explicitly records this existing
client-attrib coverage.

The existing client-attrib fixture calls `gl_wat_encoder_call` directly. Its
literal stream observer establishes its intended semantic assertion, but this
inspection does not establish public x86 thunk execution, stdcall register/ESP
preservation, full output/stack guards, public texture/context/DC/DLL cleanup,
or current runtime success. Those distinctions are retained rather than
claiming a new public ABI result. Per the task's stop-if-equivalent instruction,
no duplicate public fixture or additional matrix was created.

Read-only contract inspection found API-table stdcall arities 1, 0, 2 and 9
for push, pop, PixelStorei and TexImage2D respectively. Push/pop entries carry
the generic `gl_unimplemented` handler tag; that tag alone is not a runtime
availability verdict. The separate client stack implementation is in
`src/09a8cb-gl-bitmap.wat`: opcodes 134/135 save context unpack words and texture
pack/swap words; pop restores them for mask bit 1. No ownership was taken of
any production function. Server `gl_g1_pop_attrib` and `gl_sw_observe` were not
edited.

Evidence contains inspected-file hashes, relevant uncommitted diffs and this
new note's patch. No module, game media or source-tree copy was made. No emulator
slot, game/browser route, worker, Windows reference, performance measurement or
Boat box was used. Boat ID/state/expiry/create/stop receipt are all null.

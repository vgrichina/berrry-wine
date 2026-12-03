# Captain Claw: original tile projection, 2026-12-03

**Partial proof: the original per-plane tile consumer and its subtraction are identified; a verified Action-plane camera tuple remains incomplete.** The missing edges are the loader's binding of the serialized Action plane to the runtime plane pointer, the producers of its clipping/render rectangle, and destination-surface correspondence to the captured viewport. Historical2198/2204 world coordinates remain UNKNOWN. The later2204 view proves approximately46 pixels of relative LEFT travel with unchanged HUD, not world coordinates or landing.

This is static compatibility engineering for the Windows98 WebAssembly emulator. Disassembly establishes what original game rendering needs. No game run, probe installation, guest write, forced call, descent plan, repeated asset matching or first-Officer analysis occurred. Run: `scratch/runs/20261203-claw-original-camera-projection-static/`.

## Identity and finite scope

The installed `test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe` was read in place:1,227,776 bytes, SHA-256 `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`. ImageBase is0x400000. All selected code is in .text: RVA0x1000, raw offset0x400, virtual size0xf9a65. Thus **fileOffset = originalVA - 0x400c00** for these instructions. These are original guest VAs, never WASM linear addresses; relocation requires the actual module load base and delta.

Existing notes/tools were consulted first. Finite xref search: four string targets (TILES and three plane-toggle messages), then0x4bf8a0,0x429d50 and0x4c4ce0. An exact ASCII Action-NUL search returned no matches and generated no further xrefs. No recursive/general code census followed. Selected disassembly totals61,242 bytes including exploratory spans and padding;1148 listed instructions/pseudo-instructions have exact byte/file-offset readbacks in `instruction-readback.json`. Initial starts0x469b80,0x46a450 and0x4272a0 include misaligned bytes; their leading pseudo-instructions are **not** semantic evidence. Conclusions use clean boundaries reached by selected branches/calls. No REZ read, extraction, media/module/snapshot copy or download was necessary.

## Call path and ownership limits

At0x46a56e..0x46a57f, a caller loads context C from [ESI+0xc], pushes [C+8] and [[C+4]+0x14], loads ECX=[C+0x24], and calls0x4bf8a0. This is a static path, not proof it executed in a retained frame.

At entry0x4bf8a0, ECX is a plane-list owner G. G+0x38 is a dword pointer array and G+0x3c its signed count. Calls0x4bf8e9 and0x4bf964 select array members and invoke0x4c4ce0 with ECX=P and one stack context argument. This path interleaves dynamic objects through virtual slot+0x2c, ordering object+0x64 against plane+0x80. The alternate path at0x4bf991 uses G+0x60 as an inclusive split index and likewise calls the tile consumer. An object's position or sprite frame origin is not this tile camera tuple.

Plane toggles corroborate the owner layout:0x429d50 follows [[this+0x30]+0x24], then owner+0x5c, and toggles bit2 in that pointed object's dword field+8. Its caller's message is Middle Plane Toggled. Other toggles select first/late array members and test flag bit1. **Middle, owner+0x5c, or flag1 alone does not prove serialized Action identity.** No plane-name/flags loader assignment was followed. All planes use the shared tile consumer, so background/parallax origins cannot be substituted for Action origins.

## Original bytes and projection

Offsets below follow the mapping above and are also independently retained per instruction:

| Original VA | File offset | Bytes | Meaning |
| --- | --- | --- | --- |
|0x4bf964|0xbed64|e8 77 53 00 00|call tile consumer0x4c4ce0|
|0x4c4ce9|0xc40e9|8b f1|P=ECX saved in ESI|
|0x4c4cec|0xc40ec|f6 46 08 02|test byte [P+8],2; skip when set|
|0x4c4cf6|0xc40f6|8b 56 40|load32 Cx=[P+0x40]|
|0x4c4cf9|0xc40f9|8b ae 8c 00 00 00|load32 kx=[P+0x8c]|
|0x4c4d03|0xc4103|d3 f8|arithmetic right shift EAX by CL|
|0x4c4d20|0xc4120|2b c2|subtract Cx from shifted next-column boundary|
|0x4c4d22|0xc4122|8b 56 44|load32 Cy=[P+0x44]|
|0x4c4d05|0xc4105|8b be 90 00 00 00|load32 ky=[P+0x90]|
|0x4c4d86|0xc4186|8b 7e 38|load32 horizontal source/step extent|
|0x4c4d8d|0xc418d|2b 7c 24 44|subtract remaining first-column width|
|0x4c4dea|0xc41ea|2b c2|vertical extent minus remaining first-row height|
|0x4c4df6|0xc41f6|8b 5e 50|load32 first clipped destination X|
|0x4c4dcd|0xc41cd|8b 7e 54|load32 first clipped destination Y|
|0x4c4e21|0xc4221|8b 04 88|load32 packed tile at computed grid index|
|0x4c4eae|0xc42ae|e8 1d 8a fe ff|call0x4ad8d0 for first ordinary nonempty tile|
|0x4ad8f8|0xaccf8|ff 51 1c|forward to destination surface virtual slot7|
|0x4c55a2|0xc49a2|c2 04 00|tile consumer callee pops one argument|

Coordinates/fields above are32-bit integers; the initial flag test is8-bit. SAR is signed, SHR for packed tile's high16 is unsigned; x86 shift counts use low5 bits of CL. No floating conversion or camera-scale multiplication occurs in the selected tile path.

Let cx=s32(P+0x40), cy=s32(P+0x44), kx=u32(P+0x8c)&31, ky=u32(P+0x90)&31; c=cx SAR kx, r=cy SAR ky. The first grid selection is the dword at grid [P+0x20], index (dword row-offset-array [P+0x24] at r) + c. Fields P+0x48/+0x4c determine the opposite clipping limits through analogous shifts/remainders, with inclusive +1 handling. Horizontal grid wrap compares P+0x28.

For this first tile, remaining widths are rx=((c+1)<<kx)-cx and ry=((r+1)<<ky)-cy. The source rectangle starts at L=[P+0x38]-rx, T=[P+0x3c]-ry and ends at [P+0x38],[P+0x3c]. Clipped destination begins at X=[P+0x50], Y=[P+0x54]. The next horizontal tile advances destination by rx, then interior iterations advance by [P+0x38] (0x4c4f7e..81). This proves subtraction signs and source-pixel stepping.

The packed tile skips0xffffffff and treats0xeeeeeeee specially. Ordinary tiles use high16 to index P+0xa0's resource array and low16 as an image index, checked by signed comparisons against resource+0x64/+0x68 before fetching resource+0x14's image pointer. Image+0x2c supplies the source wrapper; image+0x28 supplies flags.0x4ad8d0 forwards X,Y,sourceWrapper+8,sourceRect,flags to destinationWrapper+8 virtual slot+0x1c, returning with RET0x14. This is a DirectDraw BltFast-shaped consumer, with no added coordinate transform in this wrapper.

Consequently the algebraic **unclipped source-image origin** is (X-L,Y-T). If a future coherent read proves [P+0x38]=1<<kx and [P+0x3c]=1<<ky, then W=(c<<kx,r<<ky) yields **renderedOrigin = W - (cx,cy) + ([P+0x50],[P+0x54])**, at unit source-pixel scale. The64x64 Action map dimensions from the existing map note do not establish that runtime equality or identify P. The wider meaning/producers of P+0x50/+0x54 (viewport placement versus another render offset), destination identity, and final host-to-capture placement remain unproven.

## Conditional future passive tuple

A normal consumer PC is **0x4c4eae before CALL**, reached naturally for a nonempty first tile. Expected ABI is x86 thiscall: ECX=destination wrapper D; ESI=P remains the tile plane; EBX=X and EDI=Y. At that exact PC stack dwords are X,Y,source wrapper,source RECT pointer,flags. The caller's local stack base S=ESP+20; [S+0x50]=c and r derives from cy SAR ky. At function entry0x4c4ce0 instead, ECX=P and [ESP+4]=context; the epilogue proves RET4. Record the ordinary caller and its G pointer/list membership in the same frame. A random hit at the shared blit wrapper cannot supply plane ownership.

The useful conditional tuple contains module/load/code identity, frame/draw identity, G/P/D/context pointers, **verified Action identity**,32-bit plane fields +0x20,+0x24,+0x28,+0x38,+0x3c,+0x40..+0x54,+0x8c,+0x90, c/r, actual packed tile/resource/image identity, and X/Y plus source rectangle L/T/right/bottom. With dimensions/shifts verified, W=(c*64,r*64) for Action and rendered origin (X-L,Y-T) give one stationary tile correspondence. Animated tile imagery does not change grid coordinates; dynamic sprite origins must not be used. This is a specification candidate, **not an installed probe or a verified minimal Action tuple**.

Require one coherent pre-call observation on the correct guest thread, ordinary caller provenance, mapped readable ranges rather than zero-sentinel reads, valid bounded row/column and resource indices, a nonempty nonspecial tile, stable pointers/fields across the observation, and correlation to that draw's completed destination surface and captured frame. Resolve guest pointers through actual current memory mapping; do not guess WASM bases. Verify original code bytes/relocation, Action level/plane metadata and grid ownership, dimension/shift consistency, source rectangle and matching read widths/arithmetic. Any failed identity, read or frame guard leaves correspondence UNKNOWN. No forced call, guest write or probe installation is authorized by this specification.

**Exact remaining edges:** serialized Action descriptor -> runtime P assignment including parallax rules; producers of P+0x38/+0x3c and P+0x40..+0x54; destination surface -> captured game viewport. The bounded analysis ends here. Historical2198/2204 runtime values and all landing implications remain UNKNOWN.

Only this source-backed note is published. Evidence is below2MB and disassembly below64KB. No source/test edits, builds, emulator/browser/WASM/replay/timings/Boat/controllers/workers, cleanup mutations or external services other than Git publication were used. No processes, locks, slots or temporary resources are held; box ID/state/expiry/creation/deletion/stop receipt are all null. Sampled disk exceeded6GB; intervals between samples are unproved. Hash readbacks, own note patch and exact Git identity are retained; result.json is written last. An initial note-writing JavaScript command had a syntax error before writing; the shell heredoc produced this note.

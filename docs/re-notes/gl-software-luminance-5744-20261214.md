# Software OpenGL luminance internal formats (5744, 2026-12-14)

The requested public software rendering cases are already correct. No production
source was edited or owned. The suspected legacy `gl_sw_tex_image` opacity-only
conversion is bypassed by public 2D image/subimage calls with a current context;
changing it would not repair a demonstrated failure in this task.

This is Windows 98 emulator rendering engineering with an independently authored
PE carrier and guest GL calls. No original game, Wine, Windows VM, host input,
security target, browser, GPU, performance measurement or deployment was used.

## Specification and route

Official source: [OpenGL 1.1 specification, 4 March 1997](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf).
Page numbers below are printed page numbers (PDF page index is printed page + 8).

- Section 3.8, table 3.7, p. 87: select R for stored LUMINANCE and R,A for
  LUMINANCE_ALPHA after client decoding. This is channel selection, not an RGB
  luminance-weighted sum. Table 3.8, p. 88: LUMINANCE8 and LUMINANCE8_ALPHA8 have
  the corresponding base formats. Client GL_RGBA is independent of that choice.
- Section 3.8, alternate image commands, p. 92: TexSubImage2D keeps the array's
  existing internal format and dimensions; it selects components using that
  internal format and preserves texels outside the rectangle.
- Section 3.8.5, table 3.10, p. 103: REPLACE produces RGB=(L,L,L). LUMINANCE
  preserves incoming fragment alpha; LUMINANCE_ALPHA uses texture alpha.
  MODULATE multiplies incoming RGB by L; only LA multiplies incoming alpha by A.
- Chapter 6, table 6.1, p. 147: GetTexImage returning RGBA assigns L to R
  with G=B=0, and returns alpha 1 for L or stored A for LA. Readback expansion
  therefore differs from the expansion used for texture sampling.

`src/09a8c-gl-encoder.wat:gl_wat_encode_call_locked` intercepts public command
45/47 when `gl_current_context` is nonzero and calls `gl_2d_upload` before the
legacy software observer. `src/09a8b-handlers-opengl.wat:gl_2d_store` takes the
image's internal format (the retained image-level record for subimages), then
calls `gl_1d_select`, which delegates to `src/09a8t-gl-texture.wat:gl_g2_select`.
The software raster receives the resulting ARGB surfaces and the draw's base
format/environment state. These conversions already implement the cited rules.
Client ALPHA/LUMINANCE/LA decoding already exists in `gl_sw_texel`; no missing
client-format support is claimed. The no-current-context legacy observer is not
a valid substitute for this public-context test and is not qualified here.

## Added regression

`test/test-gl-software-luminance-5744.cjs` uses render-helper, public DLL loading
and GetProcAddress, and bounded authored x86 stdcall callers. `checkLoadPeEntry`
checks the PE load. It records module, fixture, relevant helper/source hashes
before execution. Each call checks the complete caller stack, callee-saved
registers, all client/code input buffers and guards, and guest span balance.

One generated bound object is redefined as LUMINANCE, LUMINANCE8,
LUMINANCE_ALPHA, LUMINANCE8_ALPHA8, RGB and RGBA. Each 2x2 image has distinct
R/G/B/A values. Vertex color is (0.5,0.25,0.5,0.5). Literal expected texels are
spatially duplicated for a 4x2 framebuffer; no expected value comes from a
converter or a candidate. All framebuffer bytes and readback guards are exact.
Every case draws REPLACE and MODULATE before and after a 1x2 subimage into the
right column. UNPACK_ALIGNMENT=8 gives poisoned four-byte padding between
subimage rows. Full public texture readback and internal-format/width/height,
binding and environment queries accompany the pixel assertions.

Run with Node 24, from the repository root:

```sh
node test/test-gl-software-luminance-5744.cjs
GL5744_QUEUED=1 node test/test-gl-software-luminance-5744.cjs
```

The queued arm copies the real 0x20005 descriptor's state/packed record, consumes
it at the 0x20001 fence through `lib/d3dim-render-worker.js`, and invokes the
existing `gl_sw_worker_draw` entry on a separate Wasm instance sharing memory.
All 24 draws must use that route. This is deterministic render-entry replay,
not an OS Worker or browser/GPU qualification. Texture uploads/subimages still
use the public command route. Direct mode must execute zero queued draws.
Context/DC/window/DLL/texture/input allocations are explicitly retired. Render
instance scratch lasts for its process scope, as with the existing render owner.
No new production or snapshot state was introduced.

Five `GL5744_CONTROL` choices (`red`, `alpha`, `sub-red`, `sub-alpha`,
`sub-internal`) change public inputs while retaining literal expected pixels.
The last deliberately respecifies L as RGBA before subimage and queries that
changed metadata before comparing against L pixels. Every control fails at the
intended full REPLACE pixel buffer, on both direct and queued routes. None
fails merely at metadata, a canary, timeout or setup. These ten controls prove
sensitivity; there is no production hunk to revert.

## Validation and evidence

Evidence: `scratch/runs/gl-software-luminance-20261214T5744/`, with `result.json`
written last. One attempted final rerun collided with an existing receipt; the
supervisor refused before test execution. The original first control log files
were overwritten by that refusal, which is explicitly retained; fresh final
scopes validate the current test. Initial public pixels, added readback, both final direct/queued
arms, ten pixel-failure controls and the Node 24 PATH locked full build pass.
The 15 existing regression commands cover texture allocation, environment,
subimage unpack alignment, filtering, wrap/border, alpha, mipmaps, context
isolation/state queries, texture copy/readback, raster pixels, multitexture,
command stream, snapshot texture matrix and checked load_pe callers. Exact
command list and bounded native receipts are in the evidence.

The canonical tested module's SHA-256 is
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.
Its 160 compiler-input hashes match the current source, including inherited
foreign WIP. This is not a clean-module claim. Git commit plus binary WIP diff,
owned-file patches, source/module hashes and unique gzip modules are retained.
To recover a retained module, use Node's `zlib.gunzipSync` on its `.gz` and write
the original path named by its SHA receipt (or the render-artifact manifest).
The gzip roundtrip must match the receipt before executing it.

The five existing Win98 oracle families and additional clipper captures match
HEAD (23 files across six directories). They were not changed or regenerated.
No Windows parity, CI, real GPU, performance improvement or 5724 result change
is claimed. No remote box was created: box ID/state/expiry/stop receipt/watchdog
are all null. Only this test and note are intended for the local commit;
publication outcome is recorded in `result.json` and the final board entry.

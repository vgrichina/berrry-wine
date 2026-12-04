# Selective GL_SCISSOR_BIT restoration — 2026-12-04

Windows 98 emulator compatibility investigation. No production defect reproduced;
production remained read-only. Added only the missing public x86 behavioral case
in `test/test-gl-scissor-attrib-selective-1417.js`.

Existing coverage inspected first: `test-gl-scissor-coordinate-transition-1404.js`
checks enabled coordinate changes and disabling, using whole images but no
attribute stack; `test-gl-software-raster.js` checks clear/draw scissoring through
internal observers; `test-gl-attrib-stack.js` checks matrix/material stack
behavior; `test-gl-attrib-viewport-depthrange-fix-1404.js` checks viewport mask
restoration. A search of the test tree found no selective scissor-mask push/pop
case. This test adds one route, rather than repeating their matrices.

The contract is `glPushAttrib(GL_SCISSOR_BIT = 0x80000)` followed by
`glPopAttrib()`: restore both `GL_SCISSOR_BOX` and `GL_SCISSOR_TEST`; leave a
subsequently changed `GL_VIEWPORT` live. Public argument counts come from
`src/api_table.json`; `GetProcAddress` resolves every entry and the test checks
its export identity. The implementation already handles this in
`gl_sw_pop_attrib` (`src/09a8g-gl-raster.wat`): caps bit 32 and all four box
components are restored. `gl_copy_values` (`src/09a8c-gl-encoder.wat`) also
selects the box under 524288 and the enable under 532480 (SCISSOR or ENABLE).
`gl_g1_pop_attrib` (`src/09a8e-gl-state.wat`) restores viewport only under
`GL_VIEWPORT_BIT = 0x800`.

The test uses asymmetric boxes A=(1,0,3,2), B=(0,2,2,2) on a 5×4 drawable.
First save A enabled, mutate B disabled and viewport V=(1,1,3,2), then pop.
Next save B disabled, mutate A enabled and viewport W=(0,0,2,3), then pop.
At every stage it checks the enable and all box/viewport query bytes. Each
mutation and restoration gets a clear and a triangle with literal whole-buffer
RGBA expectations, including alpha. An oversized triangle covers the viewport;
clear reaches scissor pixels outside that viewport, making the two state
domains visibly distinguishable. All eight 80-byte images are compared with
16-byte guards on each side, without implementation-derived pixel expectations.

The x86 wrapper verifies bounded return, exact stdcall ESP, EBX/ESI/EDI/EBP,
the complete 4096-byte caller stack, every complete input/code allocation and
its guards, and zero active guest spans. Cleanup unbinds and deletes the GL
context, releases the DC, destroys the window, unloads DLLs and frees guest
allocations, checking public results and zero span overflow.

Evidence: `scratch/runs/20261204-refill-1417-gl-scissor-attrib-selective/`.
The initial test passed 153 calls and eight images with module SHA-256
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
Final build/test receipts and module identities are recorded in that run's
`result.json`, published last. No module, media or source-tree copy is retained;
Git plus relevant patches/hashes provide source recovery.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed;
the post-build selective test passed again (153 calls), and the unchanged
coordinate-transition test passed (113 calls). Both loaded the same module
hash above. All three native scopes exited zero with `leaked:false`. The global
evidence checker exceeded its bounded output buffer (`ENOBUFS`), so no global
evidence-check pass is claimed.

Scope: WAT software GL with the host's WAT-owned WGL mode response (`gps:0`),
ordinary 512 MB harness, no game fixture required. No Windows VM reference,
browser/WebGL/GPU, game acceptance or performance claim. The supervisor's disk
minimum is sampled, not proof about free space between samples. No Boat box
was created (ID, state, expiry, creation and stop receipt are null).

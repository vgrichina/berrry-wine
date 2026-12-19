# 3dfx power-field image

Only image data is retained from the released 3dfx Glide SST1 source:
https://sources.debian.org/src/glide/2002.04.10ds1-12/glide2x/sst1/glide/src/banner.inc/

The 180 by 90 bottom-up RGB565 image is encoded without changing its pixels
in `src/09a8hc-glide-logo.wat`. That file retains the original notice and is
subject to the **3DFX GLIDE Source Code General Public License**, reproduced
in LICENSE with Debian's provenance record. It is not MIT licensed. No 3dfx
renderer implementation is incorporated. Trademark rights are not granted
by the source license. The image identifies the emulated optional vendor logo;
it does not imply vendor endorsement.

The independently written renderer uses the documented SST1 profile, consistent
with this emulator's Voodoo Graphics/Glide 2.43 identity: root-wide nonzero
boolean, disabled at initial library initialization without an environment
override, persistent through window close/reopen, reset on shutdown/init;
bottom-up image at `(width-180, height-91)` before each buffer swap; black
chroma key, constant alpha 90, source-over RGB, ZERO/ZERO alpha factors,
caller color/alpha write masks, no depth writes, and preserved caller state.
The implementation uses the existing RGBA8 executor's rounded blending
precision. Exact native 16-bit quantization/dithering is not claimed.

Glide 3 `grEnable(GR_SHAMELESS_PLUG)` and `grDisable` control the same optional
logo. The Glide 3 reference documents a blended power-shield per displayed
frame, but not a fixed asset or alpha. The emulator deliberately uses its SST1
logo profile for both interfaces. This does not claim H3 plugin output parity.

Primary behavior references are SST1 `diglide.c`, `gpci.c`, `gglide.c`,
`gbanner.c`, and SDK `tests/test16.c` in the same source package; the Glide 3
reference manual's grEnable/grDisable entries describe the related mode.
The later CVG and H3 implementations have different alpha/margins/assets.
A specific 1997 Windows DLL and hardware capture is still required to claim
historical native pixel/default parity. No Wine oracle was used.

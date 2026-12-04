# D3D9 public POINT texture CLAMP versus BORDER

Run: `20261204-refill-0944-d3d9-texture-clamp-border`.

Existing tests were inspected first: public POINT/CLAMP, MIRROR/CLAMP,
alpha-test sprite, texture dirty-rect, texture-state and software tests.
None provided an equivalent public BORDER draw/readback contract.

`test/test-d3d9-texture-clamp-border.js` uses compiled guest x86 COM calls
through published vtables. A managed one-level asymmetric 2×2 A8R8G8B8
texture is locked, populated, bound and POINT sampled into an 8×8 target.
Only ADDRESSU/V change between CLAMP (3) and BORDER (4). Border color is
`D3DCOLOR_ARGB(123,150,58,197)`, exactly `0x7b963ac5`, including alpha.
The software executor is selected; no native Windows, WebGL or game claim.

Integer sample centers produce U = −.75, −.25, .25, .75, 1.25, 1.75 and
V = −.25, .25, .75, 1.25. Coordinates are at least .25 from texture edges
and texel boundaries. Half-integer primitive edges and a diagonal without
integer sample centers avoid coverage ties. Literal independent 64-word
oracles require 20 outside samples to change to the border color, all four
interior texels to stay identical, and 40 exterior target pixels to remain
background. No filtering approximation, sampler matrix or pixel tolerance.

The fixture checks successful HRESULTs, sampler getters, full level
description, exact software pitches, output extents and guards, stdcall
stack cleanup, EBX/EBP/ESI/EDI preservation, EAX, zero guest-span cursor,
unchanged vertex/matrix/source bytes and texture/target/device/parent/window
and guest-allocation cleanup in `finally`. It makes 85 public calls.

Baseline module `f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`
passed CLAMP but returned `0x8876086c` (`D3DERR_INVALIDCALL`) when slot 69
set BORDER=4. Its finite process scope exited 1; final cleanup completed.
The demonstrated defect is solely the address-enum upper bound in
`$d3d9_sampler_state`: 3 → 4. The existing GPU stream and software executor
already implement BORDER. MIRRORONCE and filtering admission are outside
this repair.

Candidate module `937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`
passes both pixel oracles, two draws, two clears, three target readbacks,
one texture upload and zero declined commands. Original public POINT and
MIRROR controls pass. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passes. Runs use one available emulator flock slot at a time, finite native
supervision, and a 6 GiB free-disk floor. No Boat box was created.

The shared resources file contains foreign uncommitted shared-plane,
material, light and transform repairs. Explicit-path commits would capture
those too, so this one-line repair and its dependent new test remain
uncommitted. Evidence retains the exact relevant Git diff, sampler-only
patch, new-file patches, pinned candidate module/compiler facts, receipts
and pixel reports. This note alone is independently publishable.

Primary contracts:

- [D3DTEXTUREADDRESS](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dtextureaddress): CLAMP chooses edge texels; BORDER chooses the border outside [0,1].
- [Border color addressing](https://learn.microsoft.com/en-us/windows/win32/direct3d9/border-color-texture-address-mode): configure with SetSamplerState.
- [D3DSAMPLERSTATETYPE](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dsamplerstatetype): BORDERCOLOR is D3DCOLOR, state 4.
- [D3DCOLOR_ARGB](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dcolor-argb): explicit alpha, red, green and blue components.

Recovery: apply `sampler-only.patch` and `new-test.patch` from the run folder
to the recorded source commit, preserving any foreign work; build with the
required lock and run the test under an available emulator slot. The test
accepts a module path as its first argument and optional
`D3D9_CLAMP_BORDER_EVIDENCE` output directory. It never reads run artifacts.

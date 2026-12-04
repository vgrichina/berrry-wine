# D3D9 software alpha comparison capability — 2026-12-04

Run: `20261204-refill-1422-d3d9-alpha-capability-contract`.
Windows 98 emulator compatibility engineering; no Wine reference used.

`d3d9_fill_caps` zeroed AlphaCmpCaps (DWORD offset 52) although public
software rendering implements alpha testing. Microsoft documents checking
[AlphaCmpCaps before enabling a comparison](https://learn.microsoft.com/en-us/windows/win32/direct3d9/alpha-testing-state),
the [D3DCAPS9 field order](https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9),
[comparison operators](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dcmpfunc),
and [ALPHAREF's low eight bits](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype).
These are the contract, rather than a native Windows measurement.

The new test uses exported DLL entry points and published COM vtables via
bounded compiled x86 calls. Five constant diffuse-alpha tiles (0, 127, 128,
129, 255) cover five distinct samples in a 7×3 A8R8G8B8 target; sixteen
exterior pixels retain the asymmetric background. Blending, depth, fog,
lighting, sRGB and textures are disabled. Each of eight operators is tested
against references 0, 128, 255 and 0xab000080 (the latter must behave like
128). Each of the 32 outputs checks all 21 literal ARGB words, with no
tolerance and no renderer-generated oracle. At reference 128, the passing
alpha masks in the five-column order are:

| Operator | Capability bit | Passing mask |
| --- | --- | --- |
| NEVER | 0x01 | 00000 |
| LESS | 0x02 | 11000 |
| EQUAL | 0x04 | 00100 |
| LESSEQUAL | 0x08 | 11100 |
| GREATER | 0x10 | 00011 |
| NOTEQUAL | 0x20 | 11011 |
| GREATEREQUAL | 0x40 | 00111 |
| ALWAYS | 0x80 | 11111 |

All eight independently pass, so their proven union is 0xff. The exact
owned insertion immediately after DestBlendCaps in `d3d9_fill_caps` is:

```wat
      ;; AlphaCmpCaps: software public COM pixels prove NEVER, LESS, EQUAL,
      ;; LESSEQUAL, GREATER, NOTEQUAL, GREATEREQUAL and ALWAYS at byte boundaries.
      ;; Other profiles retain zero until their comparisons are proven.
      (if (call $d3d9_caps_software (local.get $profile)) (then
        (i32.store offset=52 (local.get $wa) (i32.const 0xff))))
```

The predicate is true only for profile 3 (programmable software). Profiles
0, 1 and 2 receive no new store. Their rendering was not tested. No shared
wrapper, other field, or backend implementation was changed. The concurrent
texture-op worker's separate offset-144 insertion was already present in
the tested baseline and is preserved, outside this task's source ownership.

The baseline module `930077c909895a7021c29cb7f887b39e019ff6d2bb5062471159546c71ed06d4`
passes every pixel/guard/ABI/cleanup check and fails solely on caps 0 versus
255. The candidate module
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`
passes the complete fixture (405 public calls, 32 draws, 32 clears, zero
declines). Both parent and device GetDeviceCaps outputs agree across all
304 bytes. Comparing complete baseline/candidate outputs gives exactly
**byte 52: 00 → ff; all other 303 bytes unchanged**, independently for both
public paths. Bytes 53–55 remain zero. `caps-delta.json` retains the full
outputs and exact byte comparison. Null caps outputs return INVALIDCALL.

The fixture checks every byte outside each output extent, whole code and
input allocations, the entire unused stack, argument preservation, bounded
return, EAX HRESULTs, stdcall ESP, EBX/ESI/EDI/EBP and released guest spans.
Finally cleanup unlocks surfaces, ends any live scene, restores the original
target, checks final COM releases, destroys the window, unloads DLLs and
frees guest allocations; cleanup attempts continue after an individual error.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed;
the new fixture passed; the unchanged alpha-sprite test passed its two whole
8×8 GREATER-128 / disabled images (86 calls); the unchanged shared-devicecaps
test passed both full 304-byte linear/shared outputs (29 calls). No duplicate
sprite, stateblock, or sparse-memory test matrix was added. The historical
`test-d3d9-gps-caps.js` old-oracle comparison already omits the prior
PrimitiveMiscCaps 0x900 change; it was inspected, not edited or claimed passing.

Two preliminary limitations are retained honestly in the run: the first
supervisor invocation used relative instead of epoch deadlines and launched
no child; a preliminary caps-profile control tried the profile setter outside
guest execution, but process-state restore made all four controls the same
software profile. That ineffective control was removed before the final
baseline and candidate runs; it supplies no other-profile runtime proof.

Evidence includes process receipts, logs, owned patches and relevant Git diffs;
no module, source-tree, game-media copies or Boat boxes were made. Build/source
provenance is sampled in the shared dirty tree, not an atomic clean checkout.
No native Windows, WebGL, browser, game, performance or general alpha-precision
claim is made. Local scopes use at most one weighted emulator lock, never
while waiting for the build lock. Disk monitoring enforces the 6000000000-byte
floor during subprocess scopes; it cannot prove the free space between samples.

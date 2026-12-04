# Public D3D9 separate-alpha pixel contract — 2026-12-04

Run: `20261204-refill-0944-d3d9-separate-alpha-blend`.
No production defect demonstrated; production files were neither claimed nor edited.
This is Windows game rendering compatibility coverage.

Coverage inspected first: `test/test-d3d9-valid-alpha-blend.js` already exercises
public COM separate-enable off/on with alpha ONE/ZERO, square targets, a computed
nearest-byte equation and selected one-byte tolerances. The direct software
backend test covers alpha ZERO/ONE without public guest COM; the WebGL scenario
supplies stream raster commands directly. None is equivalent to this tiny
asymmetric, literal full-target, guarded public-call contract.

Primary semantics consulted:

- [Render target alpha](https://learn.microsoft.com/en-us/windows/win32/direct3d9/render-target-alpha)
  defines independent alpha factors/operation when separate alpha is enabled.
- [Render states](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype)
  specifies that disabling state 206 forces alpha to use RGB factors/operation;
  states 207–209 remain stored but do not select the disabled result.
- [D3DBLEND](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dblend)
  defines ZERO and ONE as four-component zero and unit factors.
- [D3DBLENDOP](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dblendop)
  defines ADD as source plus destination.

`test/test-d3d9-separate-alpha-blend.js` creates a 5×3 non-lockable A8R8G8B8
render target and a SYSTEMMEM readback surface. A constant diffuse triangle
pair covers exactly x=1..3, y=1..2. Half-integer edges and a diagonal without
integer sample centers avoid coverage ties. The remaining nine pixels must
retain the destination, including alpha.

| Setting | RGB source/destination | Alpha source/destination | Covered ARGB |
| --- | --- | --- | --- |
| Separate enabled | ONE / ONE | ZERO / ONE | `0x55447755` |
| Separate disabled | ONE / ONE | inherited ONE / ONE | `0x88447755` |

Both operations are ADD. Source is `0x33224411`; destination is `0x55223344`.
RGB is (34+34, 68+51, 17+68) = (68,119,85). Enabled alpha is 51×0+85×1=85;
disabled alpha is 51+85=136. These are exact byte sums or copies below saturation,
so this test invents no fractional rounding rule and applies no tolerance.
The disabled control changes only SEPARATEALPHABLENDENABLE among render states
and clears to the identical destination before drawing again.

All 15 ARGB words are literal assertions for baseline, enabled and disabled
readbacks. Public Set/GetRenderState calls check the complete selected state.
Guest x86 calls traverse published COM vtables for draw and GetRenderTargetData,
then READONLY LockRect reads each row using the returned pitch. Each call checks
HRESULT/result, stdcall ESP, EBX/EBP/ESI/EDI, bounded return and released span
cursor. Output guards protect interface pointers, descriptions, render-state
values and locked rectangles; vertices and matrices stay unchanged. Finally
unlocks/ends any active scene, restores the backbuffer, releases COM references,
destroys the window and frees guest allocations, including generated callers.
The existing calc PE supplies loader context only; no application route runs.

Validation: new contract PASS (97 public calls, two draws, two clears, zero
declines, pitch 20); existing public blend matrix PASS; mandatory locked full
build PASS. Exact commands, native-supervision receipts, tested module hash,
source pins and relevant diffs live in the ignored run folder. Scope is the
compiled public guest COM software renderer; native Windows, WebGL, browsers
and games are untested. No Boat box was created; all box fields are null.

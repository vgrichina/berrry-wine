# JA2 original demo: first Surface2 Lock/Unlock mismatch

2026-12-18. Evidence: `scratch/runs/ja2-surface-8360-20261218/`.
Windows 98 emulator compatibility engineering. No guest patch, host payload
expansion, registry seed, forced unlock, ignored busy result or fabricated
HRESULT was used. The generic cache repair `6dad8c442` remains unchanged.

## First owning-CPU history

The original protected ZIP was installed again through visible SETUP, default
components/destination/program folder, Setup Complete and Finish. The installed
desktop shortcut launched original `ja2.exe` 1.0.0.1. The first scope retained
an installed file inventory and the following synchronous entry/exit copies
from guest Worker endpoint5, slot0, before its first surface Lock. The observer
extends the existing `log_i32` COM marker, `log` and `log_api_exit` hooks in a
run-specific served-source transformation; product files are unchanged.

| Sequence | Original caller return | Call and result |
| --- | --- | --- |
| 5 | `0x44a660` | Surface2 `0x08222018`, slot3, Lock(NULL, `0x074ffde8`, flags0, eventNULL) returns0; descriptor108 gets pitch1280 and pixel `0x7ef60004` |
| 6 | `0x44a6cd` | Same surface Unlock(`0x074ffdec`) returns `0x80070057`; whole lock remains |
| 15 | `0x465753` | Surface2 slot7 Lock(NULL, descriptor108, flags0, eventNULL) returns0, pixel `0x7ed20004` |
| 16 | `0x465789` | Slot7 Unlock(NULL) returns0 and removes its lock |
| 17 | `0x465a37` | Blt destination slot3 from unlocked slot7, both rectangles{0,0,640,480}, flags `0x01000000`, fxNULL returns0 |

The source surface's creation caps are `0x840`:
**OFFSCREENPLAIN|SYSTEMMEMORY**, not video memory. Its wrapper vtable
`0x009319cc` equals registry offset16, identifying IDirectDrawSurface2; this
interface uses the 108-byte DDSURFACEDESC and pixel-pointer Unlock ABI.
The whole lock record has kind1 and the returned pixel pointer. QueryInterface
and later calls preserve the same slot and surface identity.

The original helper at `0x44a630` creates a zeroed local DDSURFACEDESC,
sets dwSize108 and calls Lock through vtable slot25. It returns lpSurface.
The separate original helper at `0x44a6a0` creates another zeroed local
DDSURFACEDESC, sets dwSize108, and passes **that descriptor's address** through
vtable slot32 to Unlock. The captured argument starts `{108,0,0,0}`.
Although it is four bytes above the earlier Lock descriptor address due to
different caller frames, it is the start of the new descriptor, not the earlier
descriptor's flags field. No instruction or memory correction was applied.

The requested IID at original `0x5bb228` is
`57805885-6eec-11cf-9441-a82303c10e27`, IDirectDrawSurface2. There is no
evidence of a Surface4 request being given a Surface2 view.

**Correction to the predecessor:** the retry at `0x44980e` follows
**BltFast**, not Blt. Live vtable slot7 resolves to COM API1008,
IDirectDrawSurface_BltFast; Blt is API1006. The first selection included only
Blt and retained17 calls. It did not demonstrate that API logging stopped.
There were no recorder errors or capacity suppression in that first snapshot.

The second successful browser installed the original package normally again,
launched its installed shortcut, then used ordinary Stop All and the same
installed shortcut to restart the game with BltFast included in the observer.
No installed payload was injected or copied out of a previous browser.
`browser2/13-complete-bltfast-history-read.json` retains the full sequence from
before the first Lock on endpoint7, slot0. Calls1..17 reproduce the history
above. Call18 is the first failing copy:

* original call `0x44980b`, return `0x44980e`;
* destination `0x08222010`, slot2, same Surface2 vtable, no locks;
* x0, y0, source `0x08222018`, slot3, same retained whole lock;
* source RECT at `0x614630` is {0,0,640,480}, flags0;
* HRESULT `0x887601ae` (SURFACEBUSY), ordinary28-byte stdcall cleanup.

Calls19..128 repeat that refusal. The bounded recorder reports2,166,306
selected calls and2,166,178 suppressed after capacity128, with zero errors;
it preserves the beginning instead of overwriting it. No GetDC/ReleaseDC
appears before the first refusal. This establishes that interval only, not
an absence claim over later suppressed execution. The original code and
live thunk identity agree with the captured BltFast argument layout.

## Reference boundary

[Microsoft's legacy Unlock documentation](https://learn.microsoft.com/en-us/previous-versions/ms785098(v=vs.85))
specifies the pixel pointer returned by Lock for pairing. This does not establish
what real Win98 DirectDraw does with this original mismatched whole-surface
argument. Surface4/7 RECT semantics cannot establish Surface2 behavior.
The existing `dx_surface_unlock_pair` already separates those ABIs by native
descriptor size; changing that branch would not explain this call.

Telegram5974 requests a real Win98 test of the exact 640x480x16 system-memory
Surface2 case: whole Lock, Unlock(&fresh zeroed DDSD108), source Blt, then
Unlock(NULL) to establish whether the mismatched call removed the lock.
Independent returned-pixel, NULL and rectangle-lock controls and the actual
DirectX/ddraw.dll version are requested. Telegram5976 corrects the requested
post-Unlock consumer to BltFast(0,0,source,&RECT,flags0). No Wine oracle is used. The coordinator
owns the native reference probe in `tools/v86-reference/probes/surface2-unlock.c`.
Until those results justify a generic semantic change, no emulator repair or
fixedPASS is claimed. Tactical gameplay, owned action/consequence and normal
Quit remain unverified.

## Closure and preparation

The first browser scope closed after an incoming SIGTERM at19:41:57Z; native
supervision reports exit1, no leaks, all25 tracked PIDs absent and profile
removed. The subsequent detached-frame error is retained. The signal sender
is unestablished; the timing near the outer tool boundary is not attribution.
Chrome exit/EOF and host memory retirement were not captured in that scope.
No stale endpoint was contacted after failure. The separate second scope uses
an independently detached supervisor with fixed930/950-second runtime/cleanup
deadlines and the unchanged1.55GB disk floor.

The second browser closes normally through the diagnostic controller: native
exit0/no leaks, Chrome exit0/both EOFs, profile removed and all five retained
hosts report guest retirement and memory release. The final game host reports
forced retirement; this is not normal game Quit. Renderer retirement is not
exposed by those records. The slot is released.

The locked canonical full build passes using pinned9eeb3fa8d source without
foreign WIP. Its module is byte-identical to the retained baseline:
SHA-256 `0829673caf413b483087671cf45779ccfae446f1edaea9497ef9d91e4c4d3f84`.
No product source was changed. A native baselineFAIL/fixedPASS pair cannot be
claimed while the expected native mismatched-Unlock result is unestablished.
Existing `test/test-flip-vsync.js` passes all194 checks, including source-lock
Blt/BltFast exclusion, pointer and RECT pairing, interface aliases, GetDC,
ReleaseDC and recycled-surface lifetime. Its finite native scope exits0 with
no leaks. Run-local assertions validate the original first-call history; these
are retained in the run rather than making tracked tests depend on evidence.
All564 served module/JS/JSON records match pinned Git or the exact retained
observer transformation. Both installations contain138 files/113,269,769 bytes,
with original EXE SHA-256
`1514c873cbfd8242b8f7783c100b80326fb614c1f6f252288da4d6ae604a8f34`.
The final verification checks the original donor SHA and all three scopes'
tracked processes absent. Disk minima are1,899,741,184 bytes in the failed
first scope and1,981,472,768 bytes in the successful second scope, above the
unchanged1,550,000,000-byte running floor.

Performance preparation is UNREADY: no tactical snapshot, WARP, restore proof
or CPU measurement. No benchmark box was created; ID/state/expiry/stop receipt
are all null. All original notices, the protected original ZIP and all cold
snapshot donors/maps remain unchanged.

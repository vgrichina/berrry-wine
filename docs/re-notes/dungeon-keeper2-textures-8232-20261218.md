# Dungeon Keeper II original demo: texture population — 2026-12-18

Task evidence: `scratch/runs/dk2-textures-8232-20261218/`. This is Windows 98
emulator compatibility work: guest graphics, memory and input inspection
identifies the API behavior needed by the original game. No guest patch,
replacement texture/color, synthesized player or external peer/service is used.

## Reproduction and source identity

Pulled `origin/main` first, at `588ee72502bb4cf47bad86ac857c9edae6477dac`.
The canonical source-view preload reads Git blobs, excluding the unrelated
physical D3DIM/GDI/uop/FPU/Delphi WIP. Locked full build passes; retain
`build.log`, compressed actual-source manifests and `module.json` for the
module digest. `candidate.wasm` is the unique module used by both pairs.
The existing indexed-texture rendering regression passes, including
Texture::Load, format conversion and actual GPU-stream software pixels.
The existing 194-check flip/Lock/Unlock/locked-source suite also passes.
These tests establish existing emulator behavior, not a Windows reference.

Reused the 8120 `setup2-vfs` and `setup2-registry.json` directly. All 428 files,
54,309,028 bytes reverify unchanged (`assets.json`); the original executable
SHA-256 remains `856c8f441d5599a0103971d5847f1ed1db99347a956079cb606279382c49343c`.
Each owned process has private writable VFS state and uses existing ProcessHub
local IPC at 10.0.0.1/10.0.0.2. Exact CLI vectors and ordinary input commands
are retained per scope. There are no host asset copies or source-tree snapshots.

`tracepair1/2` reproduces Create → Address Book 10.0.0.1 → discovery → Join →
Creation → both ready → Start. Both enter active 3D rendering and network
traffic, but the world remains black. No visible owned keeper action or normal
pair Quit is established. Control Quit is acknowledged on both, child exit0,
EOF/fsynced logs and native receipt exit0/noLeaks; this is harness closure.
It does not replace the predecessor's separate normal local Leave/Quit proof,
and does not change the predecessor's distinct outer143 fact.

## Corrected measurements and draw state

The predecessor's raw surface scan added GUEST_BASE to DxObject.misc1.
That field is already a WASM linear pointer; its numerical raw-DIB counts
must not be carried forward. The decoded-texture and target observations
remain separate evidence. A corrected live scan in `tracepair1-reply-50.json`
finds 513 allocated 128×128 surfaces: 512 have zero backing bytes; slot1113
has 32,721 nonzero bytes. The pointer is read directly from misc1, and all
pitch×height bytes are examined. Do not equate this raw count with the
predecessor's 510/512 or its system-surface count.

The executor observer records actual uploaded RGBA and copied draw state.
Sampled 128×128 texture uploads are zero. Actual TL vertices contain white
or nonzero gray diffuse colors and nontrivial UVs. Sample raster state has
color mask15, alpha function ALWAYS, no fog and valid triangle/stride layout.
Compiling the actual sampled native PSIR yields clamped texture RGBA × vertex
diffuse RGBA (`sample-shader.json`). Thus a zero texture produces black for
those sampled draws; a zero vertex color or disabled color mask does not
explain them. This is bounded draw sampling, not an exhaustive proof of all
render states.

The early observer also captured Sound Lock/Unlock and reached its 8192-record
cap during menu activity. Its missing later population records are not
absence evidence. The narrowed follow-up observes only 128×128 graphics
surfaces and records API arguments/returns, rectangles, source/destination
bytes, caps and held-lock records.

## Performance preparation

**UNREADY**: no visible world/owned keeper action/normal pair Quit, no gameplay
WASNAP/WARP, restore verification or CPU timings. Live runtime component
eligibility was actually checked on both original processes, not inferred:
`tracepair1-reply-42.json` and `tracepair2-reply-51.json` record network quiesce
refusal `not hermetic (vlan-room)` because peers are outside the snapshot,
and clock refusal `not hermetic (real-ticks)` for the wall clock. No refusal
was bypassed and no fake replay was created. Removing real-ticks alone would
not make the owned network pair hermetic.

No benchmark box was created: box ID/state/expiry/stop receipt are all null.

## Precise first blocker: failed Surface4 Unlock holds the population source

The fresh narrowed `poptrace1/2` pair proves the actual population path. It is
**BltFast**, rather than a demonstrated failure inside Texture::Load. The
actual vtable registry (`poptrace1-reply-34.json`, generated registry offset316)
identifies this face as **IDirectDrawSurface4**; Lock returns DDSURFACEDESC2
size124. In host `poptrace1` the first populated chain is records7372–7378:

1. At original guest return `0058e65f`, Lock on system-memory texture slot1110
   (`DDSCAPS_SYSTEMMEMORY|TEXTURE`, caps0x1800) succeeds for explicit full RECT
   `[0,0,128,128]`, pitch256. The initially zero DIB is returned as a guest
   pixel pointer; its WASM backing pointer is kept distinct.
2. The original guest writes the returned memory. At the next Unlock entry,
   that same source has **20,863 nonzero bytes**.
3. Original return `0058e68e`: `Unlock(NULL)` returns **0x80070057**. The
   rectangle lock remains on the surface; the observer copies the lock list
   before/after rather than assuming release from the call name.
4. Original return `0058e5f7`: `BltFast(0,0,source,NULL,DDBLTFAST_WAIT)` from
   this populated system texture into zero video texture slot1109 returns
   **0x887601ae / DDERR_SURFACEBUSY**. Source hash matches the just-written
   Unlock source. Destination nonzero count and hash remain unchanged/zero.

The second original process independently records the same chain. Retained
video-destination population attempts are323/315, all638 return SURFACEBUSY
and keep zero destinations; 632 have nonzero source data (the other six are
initial zero-source attempts). This is a bounded trace, not an exhaustive
count of all game copies. The follow-up also logs cursor128 blits; its cap
therefore still bounds later coverage, but **both causal chains are retained**.
`population-chain-final.json` retains complete first chains and counts;
`population-verification.json`/`.log` passes assertions over exact pointer,
rectangle, source-hash, HRESULT, lock persistence and destination identities.
The run-dependent check stays in the ignored run, not a tracked test reading
scratch. `guest-lock-wrapper.txt` disassembles only these original graphics
wrapper functions to explain emulator requirements; guest bytes are unchanged.

Canonical `dx_surface_unlock_pair` accepts NULL only for a whole-surface lock
record (kind1), while an explicit RECT creates kind0 even when it covers the
whole surface. The failed pairing leaves that record held. The subsequent
`dx_surface_source_locked` check in BltFast returns SURFACEBUSY before the copy
and before its normal dx-trace transfer event. This explains why a successful
transfer-only trace can miss the attempted population entirely. Correct pixel
writes demonstrably reach the system source; they do not reach the video DIB,
and the later sampled GPU uploads are zero. No cache invalidation repair is
justified by this evidence: the copy was rejected before cache visibility
could matter. `$memcpy` already calls page-watch write tracking.

**No speculative production change was made.** A real Windows98/DirectDraw
Surface4 reference is needed to choose correct generic behavior for this
explicit-full-RECT Lock / NULL Unlock sequence. Microsoft's available
[Surface7 Unlock contract](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-unlock)
restricts NULL to an earlier NULL-RECT Lock; it does not establish the older
Surface4 implementation's tolerance for this exact full-rectangle case.
Do not remove source-lock exclusion, silently force-unlock, or patch the guest
merely to make this game render. Do not use Wine as reference behavior.

Requested Windows check: allocate an ordinary RGB565 128×128 SYSTEMMEMORY|
TEXTURE Surface4; Lock with explicit `[0,0,128,128]`, write distinct pixels,
Unlock(NULL), then BltFast WAIT into a video texture. Record all HRESULTs and
resulting pixels. Include NULL-Lock/NULL-Unlock, explicit-full-RECT/matching-
RECT and partial-RECT/NULL-Unlock controls. If the original game can be run,
capture this exact wrapper/API sequence as well. This is the first unresolved
native compatibility contract, not an external-network dependency.

`poptrace1/2` again enters black active rendering. Escape still leaves only
the hand visible; no visible keeper action or normal pair Quit is earned.
Both control Quit replies acknowledge `quitting:true`, both processes exit0,
EOF/gzip-finished/fsynced logs and native exit0/noLeaks. The native scope
closes at16:52:19Z with sampled minimum1,640,034,304 free bytes. All scope
endpoints are terminal and must never be reused. Emulator slots are released.

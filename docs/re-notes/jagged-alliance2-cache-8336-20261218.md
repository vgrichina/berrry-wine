# Jagged Alliance 2 original demo: generic large async cache read repair

2026-12-18. Evidence: `scratch/runs/ja2-cache-8336-20261218/`.
Windows 98 emulator compatibility engineering for original games.

## Published generic repair

Commit `6dad8c44243d0a6f1641a80b417210fe3157f962` repairs
`ChunkCache.readRange` in `lib/byte-provider.js`. On an asynchronous miss,
it copies each completed chunk into the caller's result before fetching the
next. It holds the fetched result directly instead of filling the entire
LRU and trying to reread it. Concurrent readers can evict each other's cache
entries without invalidating the result being stitched. Shared in-flight
requests, exact-length validation, close rejection and the existing LRU
capacity remain in force. Nothing is pinned for a large read. `fill` and
the synchronous provider interface retain their existing contract.

No ZIP-specific workaround or enlarged cache was needed. The two generated
toy-VM browser bundles were regenerated because they embed this library.
The first build correctly rejected their stale embedded bytes; regeneration
from canonical source plus the owned repair resolved that gate.

`test/test-chunk-cache-large-read.js` is discovered in the unit tier and
uses only generated data. The canonical baseline fails with the original
`fill did not satisfy read` error. Fixed PASS covers capacities 1/3/16,
catalog-first HTTP probe ordering, exact bytes and EOF clamping, concurrent
identical/overlapping reads, bounded LRU/no pins, close with a pending read,
late completion, short-source rejection, and a real ZIP mount containing a
generated deflated member larger than its cache. Existing prefetch, preload,
range-preload launch, ZIP mount and browser inflate-boundary tests pass.
The locked canonical `flock /tmp/wine-build.lock bash tools/build.sh` passes.

The original donor from [8328](jagged-alliance2-original-8328-20261218.md)
is unchanged and was not downloaded again or expanded into host payloads.
Its SHA-256 remains
`81199cb869caadfd4dce12972365a0bffc13d95d21a2e794856572b2c0fa0675`.
The corrected offline original-order read returns all **61,973,342 bytes**
of compressed `data1.cab` at **313,324**, byte-equal to the archive slice,
in 61 responses including the catalog probe. Peak resident cache chunks:
**16**, unchanged capacity. Compressed-range SHA-256:
`24db682221f06aa7bc7f549289f3d254018973c7f084554f2cbbf59dd7d8f234`.

## Original browser continuation

One fresh finite browser scope used `/opt/google/chrome/chrome`, Threads
Auto, normal clocks, Auto slice and app-default quality. It served pinned
Git `6dad8c442` JS and the canonical module SHA-256
`0829673caf413b483087671cf45779ccfae446f1edaea9497ef9d91e4c4d3f84`.
All **258** recorded served module/JS/JSON responses match the pinned Git
bytes or retained module. Foreign WIP was excluded by the existing source-view
mechanism. The coherent admitted run continued when unrelated main advanced.

Route: original ZIP HTTP provider → media-import mounted at `C:\JA2SET` →
visible picker/Launch original `SETUP.EXE` → its original InstallShield child
→ Welcome Next → default component/destination `C:\Program Files\Ja2 Demo`
→ default program folder → **Setup Complete** → Finish. Setup opened Notepad
for the README; this was closed through its normal window close button.
No installed EXE was guessed or seeded. The installer-created desktop shortcut
`lnk:c:\program files\ja2 demo\ja2.exe` launched the game.

The installed inventory contains **138 files / 113,269,769 bytes** beneath
the game directory, including uninstall bookkeeping. Every materialized file
has a size/SHA-256 in `browser1/installed-ja2-identity.json`. Installed
`ja2.exe` is **2,433,024 bytes**, SHA-256
`1514c873cbfd8242b8f7783c100b80326fb614c1f6f252288da4d6ae604a8f34`,
byte identity with the previously inspected cabinet PE version **1.0.0.1**.
The publisher's separate 1.0.0.6 listing remains distinct.

## Next concrete blocker: retained source lock in splash Blt

The installed game renders its **Sirtech splash**, then fails to advance.
Ordinary Escape and a click do not advance it. Read-only samples of the real
main Worker at 19:30:43, 19:31:25 and 19:32:31 UTC repeatedly find original
guest EIP **0x44980e**, immediately after a surface vtable slot-7 `Blt` call.
EAX/ESI are **0x887601ae / DDERR_SURFACEBUSY**, EBP is zero. Original code
at `0x4497f4..0x449847` retries the same nonzero return. The samples' code
bytes compare exactly with the original PE extracted only in memory.
Guest ticks advance **42,555 → 84,168 → 151,025**, and sampled main blocks
advance **224,966,555 → 396,173,555**. This is running retry work, not an
established clock or Miles audio stall. A second Worker is sampled at
`0x4f9470`, a guest timer callback; that does not make it the causal blocker.

The final passive surface census records:

| Object | Guest wrapper | Slot | Vtable | Held locks |
| --- | --- | --- | --- | --- |
| Destination | `0x08222010` | 2 | `0x009319cc` | none |
| Source | `0x08222018` | 3 | `0x009319cc` | one whole-surface lock |

The real shared vtable registry at offset16 identifies that vtable as
**IDirectDrawSurface2**. Source creation caps are `0x840`. Its lock record
is `{next:0, pixel:0x7ef60004, kind:1, left:0, top:0, right:0, bottom:0}`.
Canonical `handle_IDirectDrawSurface_Blt` rejects a locked source through
`dx_surface_source_locked` with the observed HRESULT before copying pixels.
The live source pointer also matches the original call's global at
`0x614660`; destination comes from `0x614658`.

**The origin of the unreleased lock is still open.** No Lock/Unlock call
history was captured in this scope, so a failed Unlock argument, omitted
Unlock, interface mismatch or other lifetime error is not asserted. A future
repair needs the first actual Lock/Unlock chain and returned arguments/results
on this source. No DirectDraw policy was relaxed, no guest bytes/state were
patched, and no success was synthesized. Tactical gameplay, owned action
with consequence and normal game Quit remain **UNVERIFIED**.

## Closure and performance preparation

The scope was stopped after recording the concrete blocker, rather than
counting Stop as game Quit. Native supervisor reports exit0, no leaks; all
25 tracked PIDs are absent. Chrome exit0 and both stream EOFs are recorded,
and the temporary profile is removed. All four retained host objects report
guest retirement and memory release; the final game host reports forced
retirement. Render-retired is not exposed in these records. The outer tool
shell returned143 independently of the supervisor's child exit0; both are
preserved. Neither is proof of a normal game exit.

One small emulator slot (3) was used and released. RAM admission was
4,676,596 KiB available, disk admission 1,684,996,096 bytes free. The unchanged
1,550,000,000-byte running guard sampled a minimum **1,616,023,552 bytes**;
no guard termination occurred. No stale endpoint was contacted after closure.

Performance preparation remains **UNREADY**: installation and splash are now
verified, but no tactical WASNAP, WARP, restore verification or quiet-engine
CPU measurement exists. The new preparation recipe is separate from historical
8328 evidence; zero runnable performance recipes. No benchmark box was created:
box ID/state/expiry/stop receipt are all null. The complete original ZIP remains
the protected critical donor in 8328; browser installation is recovered by the
normal route above, without a duplicate archive or retained host payload tree.

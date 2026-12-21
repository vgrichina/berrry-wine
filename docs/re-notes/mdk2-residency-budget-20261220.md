# MDK2 software residency and allocation budget, 2026-12-20

Evidence: `scratch/runs/P1-mdk2-residency-budget-20261220/`.
Guest input and read-only original inspection serve Windows 98 emulator
compatibility. The original executable, Lua, configuration and media are
unchanged. This investigation does not use a target/Lua-userdata reader.

The authoritative predecessor failed at 18:13:44 during tile `flush`, entered
after draw-setup pressure. Its missing requested/live/resident inventory
prevents attributing that failure to texture lifetime or workspace sizing.
The later controller failure before targets existed and the one-image,
4,096-byte post-delete observation do not establish that cause.

## Source distinctions

GL name deletion detaches a generation from the namespace. Collection scans
both current bindings in every sharing context and saved texture attributes.
Only the last reference permits `gl_texture_storage_free` to release its
native surfaces. Popping attributes can restore a deleted generation even
after its old name has been reused. Simple name deletion is therefore not a
zero-residency oracle.

The GPS producer separately caches sampled images by texel address and size:
512 sets with two single-level ways, plus 256 sets with four mip-chain ways.
Replacement emits `gps_release`; held unit-zero bindings constrain victim
selection. Dirty uploads can invalidate/re-upload the same resource instead
of creating a fresh ID. These entry-count limits alone are not a useful
64 MiB bound for arbitrary image dimensions.

The software executor keeps stream pixel arrays separately from native
resident copies. Native copies are keyed by resource/generation/level and
remain charged until upload invalidation, resource RELEASE or executor close.
RELEASE frees native keys before removing the stream resource. GL surface
collection and GPS replacement are distinct operations.

The tiled backend parks prepared draws with their native charges intact.
`flush` subsequently allocates job/list/bin workspace, then bin runs, against
the same Device budget. Setup failure can invoke this flush under allocation
pressure. The source order suggests a workspace-reservation question; it does
not establish what occupied the predecessor's budget.

## Bounded public-entry results

The scratch reduction uses the real public GL/WGL resolver, WAT producer and
software Executor. It asserts native DRAW admission before each draw in the
single-context phases and checks sampled pixels for replacement and saved
attributes. It does not assert zero residency after name deletion.

| Observation | Stream images | Native image bytes | Total native charged |
| --- | ---: | ---: | ---: |
| One 32x32 image, deleted and finally unbound | 1 | 4,096 | 271,392 |
| 256 further create/upload/draw/delete cycles | 257 | 1,052,672 | 1,319,968 |
| 1,200 simultaneously live unique 32x32 names, after churn | 868 | 3,567,616 | 3,834,912 |
| Further 1,100 complete mip-chain images, after churn | 1,782 | 8,558,056 | 8,825,352 |

Different-size replacement (32 to 64) and another same-size 64 upload each
created a separately cached image in this address-changing fixture. Their
red/green/blue sampled pixels passed. PushAttrib/delete/name reuse/PopAttrib
restored the old red generation after the replacement had sampled green.
Releasing that saved binding did not immediately retire its GPS image.

Unlike the predecessor's one-image probe, this reduction observed actual
texture RELEASE records. At the single-level checkpoint there were 594
RELEASEs; at the mip checkpoint there were 780, with 2,563 admitted native
draws and no producer declines. The retained trace ultimately contains 781
texture-kind RELEASEs, freeing 3,464,968 native bytes and removing every
corresponding stream resource. Render-target/depth RELEASEs are excluded from
that texture count. One concrete RELEASE removed `gps/37/1/0/0`, reducing the
native charge by exactly 4,096 bytes.

These are observed bounds for the stated dimensions and finite sequences,
not an arbitrary-size byte bound or an unbounded-leak result. Mip images own
multiple native level allocations: 1,782 stream images corresponded to 6,352
resident level keys. Resource count and native allocation count are different.

Both exploratory scripts remain **failed**, not passing regressions. The first
changed contexts before its cache-capacity loops; native draws stopped
advancing, invalidating those later assertions. The corrected second script
put the single-level and mip phases before context switching, producing the
valid checkpoints above. It then failed the explicit native DRAW assertion
in the shared-context control (producer software-frame count became one).
The full shared-context/final-context/executor-close control was therefore
not completed. The first script's shared-context red pixel alone is not a
complete changed-color/context oracle. Neither failed script reached its
executor-close zero-byte assertion. Their native process scopes exited 1
without supervisor leaks; process cleanup does not substitute for that missing
in-process lifetime assertion. No growing-image budget result is claimed.

## Native workspace pressure control

A separate authored triangle fixture retained 66,056,144 bytes of padding
under the unchanged 67,108,864-byte Device budget. Five sequential draws and
five tiled draws both succeeded, with identical color SHA-256
`3a2a7910fc117ad5f20d17749a8d6aea19a896e16c947e74da2beb2a9bbcf5a9`.
The tiled arm reached queue length three, performed one pressure flush and
two total flushes, then destroyed to zero charged bytes. Its proposed
expected-failure assertion failed. This rejects that particular attempted
reproduction; setup pressure alone is not proof that flush cannot allocate.
The failed hypothesis and native exit 1 receipt are retained.

## One fresh original and normal full-program Quit

ALL3 admission was 19:05:34 UTC. A fresh strict pull and locked canonical
compile used published Git `3678f1e038301cf488ed73e231a2edf821edbed1`.
The 2,946,661-byte module SHA-256 is
`72d3f9024fdb7d30092536784c7350c2879fda7daee69f9e5c40a29ee8c4b92e`.
The original browser scope ran 19:10:30–19:21:20 UTC with default app settings,
Workers and the real software Executor fallback. Chrome's 15-second bounds
and the 7.5-second evaluate bound were preserved. Only the child DBUS session
variable was omitted.

Initial title idle/reload episodes are not credited as New Game. In particular,
several early command labels said New Game while their screenshots showed
loading instead. Reviewed screenshot24 actually showed Select Difficulty /
Medium; balanced Enter25 confirmed it, followed by the original comic28 and
cinematic. After loading, screenshot38 showed Kurt in the tutorial with
`loadFlag=0`, `pending=null`, `showmenu=0`. Up for one second39 visibly moved
Kurt relative to the lit floor. Pause40 / original Continue41 returned to the
shooting instruction. No target reader was copied or invoked, and no new
target destruction or grenade advancement is claimed.

Ordinary Pause42, Quit43, confirmation44/45/46 returned to the title47.
Left48 selected the visible Quit icon; Enter49 opened its confirmation with
Yes already selected. Enter50 led to original `ExitProcess(0)` at19:21:19.
The resulting lifecycle observations independently show:

- guest exit 0, stopped, **forced=false**;
- guest and render retirement true, no retirement error;
- memory released, no guest Worker, no remaining guest windows;
- native supervisor exit 0, no tracked leaks;
- Chrome exit 0, both stdout/stderr EOF, temporary profile removed.

This is a normal full-program Quit pass for the original under the stated
diagnostic observer. It is not a causal-repair or uninstrumented timing claim.
A subsequent state command was rejected locally because the scope was already
closed; it did not contact the retired endpoint or send new input.

The run logged 237 recoverable setup-pressure events, with charged bytes
ranging from 28,141,354 to 61,414,444. The two highest occurred after tutorial
Continue, at queue length21. The retained error list includes arena exhaustion,
fixed-state/lowering rejection and a native shader implementation refusal;
this task does not clear those focused 3D concerns. It **never hit the
64 MiB allocation-budget guard**. The requested/charged/resident/stream/tile
inventory hook consequently did not fire. These pressure logs cannot supply
the missing inventory of the genuine18:13:44 failure. That failure remains
unresolved; its cause has not been established or fixed.

## Evidence and limits

`audit.json` verifies 307 consumed source paths, 165 compiler WAT inputs, all
178 recorded served JS/JSON/module responses, and all29 unchanged media pins.
Three served library copies contain diagnostic-only logging: allocation guard
inventory, last stream record and tile/setup pressure. Original guard,
lifetime, budget and execution decisions were preserved. Recorded transformed
bytes are verified by reapplying the diagnostic transform to pinned Git bytes.
The HTML response was not included in that served-response hash manifest;
its current on-disk equality to launch Git is checked separately.

The later publication HEAD `cbf7c5c28d35f4486f7a121834fd274c37f5b5df` differs
only outside the consumed sources. The launch result remains attributed to
3678f1e, not relabeled to a later revision. Protected14 tracked foreign diffs,
including mixed07d/07e, remain byte-identical. Laptop-owned libraries and
shader files were read only; no production file was claimed or changed.

Receipts, all50 exact command/ACK/PNG hashes, 28 selected named screenshots, failed
reduction logs and the unique canonical module remain in the run directory.
Recovery uses the recorded Git revision, source-view preload, compile command
and original-media pins; there is no source-tree or media snapshot. All40
native/supervisor/launcher/watcher PIDs were subsequently absent. ALL3 was
released at19:21:20.958 UTC; the owned board watcher was stopped. Native disk
monitor minimum was 10,522,177,536 bytes, above the 8 GB task floor.

There is no production patch, maintained passing regression, before/after
repair, full locked-build result, performance result or cleared 3D failure
claim from this task. Existing full-build evidence does not clear the reported
3D-focused failures. No box was created: box ID/state/expiry/stop receipt are
all null. The overall allocation-cause/fix objective remains incomplete,
despite the scoped original Quit pass.

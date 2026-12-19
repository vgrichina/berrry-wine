# Drakan NULL surface: current source findings, 2026-12-19 (9480)

No compatibility repair or new gameplay is demonstrated. This investigation
uses main `60932ef511b1f3125f4b9facaffb5d44d9b1e066` and the retained
original-game evidence in tasks 9152/9168. Its own evidence is
`scratch/runs/open-tier-playable-9480-20261219/`. One fresh original diagnostic
ended with a worker-authored control-query error before investigating the
loading failure. No build, production edit or remote box was made. No guest
bytes were patched.

## Selection and evidence boundary

The open TODO is `NEW-GAME-DRAKAN-CURRENT-ACTION-20261108`. Its older browser
status and the October demo note are superseded for the current CLI blocker by
[9152](drakan-current-world-9152-20261219.md), the
[9168 API correction](drakan-loading-api-9168-20261219.md), and
[9320's unlaunched producer investigation](drakan-surface-producer-9320-20261219.md).
The current TODO does not assign this entry an explicit tier. Historical
playability is not current acceptance. None of those closed endpoints was
contacted, and 9320's permanently closed launch helpers were not executed.

All 62 existing original cabinet members still match 9168's individual sizes
and SHA-256 values (67,825,497 bytes total). The registered browser manifest
and the unidentified extra member of its historical installed closure remain
unrecovered. No download, extraction, manifest generation, settings seed or
media copy was performed. The prior explicit 62-member VFS route is distinct
from registered-app acceptance.

## Current source narrows the upstream failure

Both `src/09a8-handlers-directx.wat` and
`src/09aa-handlers-d3dim.wat` are byte-identical between failed-run base
`ca85e9882fd6a34b8e1690e1655a1996d0ca626f` and current main, and match the
working files. There is no intervening repair in those fragments to justify
assuming the old surface failure disappeared.

The retained original call at `00439c90` is vtable offset `0x50`, GetPalette.
Its stacked `this` is zero. It never entered the GetPalette handler. The
branch immediately before it establishes only that unsigned `texture+0x2c`
is below 16; it does not establish that the object is a successfully created
8-bit texture. The constructor at `00430df0` clears the surface field `+0x44`
but does not initialize `+0x2c`; the inspected creation routine commits that
bpp field at `00431216`, after CreateSurface, optional SetPalette and optional
texture QueryInterface have succeeded. These static paths must not be used
to invent the missing failing object's bpp or allocation history.

Current CreateSurface initially clears its output after descriptor checks,
rejects failed storage/object/chain allocation with nonzero HRESULTs, and
publishes the allocated nonzero wrapper only after successful initialization
and chain construction. In particular, object allocation has a zero-result
guard before the successful publication. This does not prove runtime memory
integrity, but supplies no source basis for changing it to address a purported
successful zero output.

There is a specific unobserved allocation-error distinction worth preserving:

| Actual path | Current emulator result | Original caller at `0043113d` |
| --- | --- | --- |
| Surface storage allocation fails | `0x8876017c` | Special allocation-error branch |
| COM-object allocation fails | `0x80004005` (`E_FAIL`) | Generic failure return (`1`) |
| Surface state allocation fails | `0x8007000e` | Special allocation-error branch |
| Success | `0`, nonzero output wrapper | Continue palette / texture setup |

This is a difference between the current implementation's failure categories
and the game's recovery branches, not evidence that object exhaustion occurred
or a Windows contract repair is required. Neither the actual failing HRESULT
nor pool occupancy was retained. Changing this error code without observing
that path would be speculative.

SetPalette does not write the guest's surface-output field. Its validation
failures cause the original caller to Release and clear `texture+0x44` at
`00431190`. Texture QueryInterface writes the separate `+0x48` output; failure
likewise causes caller Release/clear at `004311ca`. Current Surface and Texture
Release share the underlying surface lifetime; those handlers do not directly
clear that guest texture field. The independent release/clear and copy paths
identified in 9320 remain alternative producers of NULL. No path is identified
as the cause by static inspection alone.

The missing causal observation is therefore the failing texture's identity
and first creation/clear/copy event, with actual HRESULT, output and lifetime
state. The 111 successful early clones in 9168 do not answer that question.
GetPalette fallback changes, a forced palette, capacity expansion and guest
NULL guards are unsupported by the retained evidence. Essential unknown native
semantics require an owner-provided real Windows VM reference, never Wine.

## Checks and execution limits

`source-audit.json` records eight source-text assertions, the two complete
fragment hash comparisons, and all 62 media hash/size checks. The eight checks
are structural source observations, not compiled API regressions or gameplay
tests. Relevant production diff is empty. No tracked regression or production
code was added because no causal fix was established. Four further structural
checks in `failure-category-check.json` cover the allocation-HRESULT distinction
and bpp commit order; these likewise are not executed API tests.

Disk was already below the 1,500,000,000-byte floor at entry and through initial
source work (1,486,462,976 bytes at 13:24:52 UTC). At 13:26 cleanup worker 9472
reclaimed duplicate-log storage, bringing actual free space above 1.59 GB. This
task did not alter foreign artifacts or storage policy. The initial source-only
closure report (Telegram 6548) was premature and is superseded by this record.

With a complete 16 MiB output reserve admitted, one fresh original was started
at 13:27:39 UTC under the build lock and emulator slot 1, port 19480. All 163
compiler-input hashes matched canonical main; the reused module was 2,918,360
bytes, SHA-256 `18a12004bc0a055325eaba9ef230e13feb35f9b93592d6d3d32bd09840401a6f`.
The established source-view helper excluded foreign WIP. This is reuse of an
identified existing module, not a new build or adoption of foreign changes.

The CLI had explicit `--max-batches=20000000 --max-seconds=600`, 610-second
supervision and a 630-second cleanup deadline. The observed default options
were accepted by ordinary guest mouse input; balanced keyboard input followed.
The last saved image is black during startup, not a reviewed menu or world.
At 13:28:58 the worker sent `JSON.stringify({batch,probes:typeof valueProbe})`
through the diagnostic eval interface. `batch` is not in that eval scope. The
interface returned `ok:false`, and the driver permanently closed the scope.
This avoidable harness error is the reason the intended investigation did not
run. The surface probes had not been armed; no failed texture history exists.

There was no retry or further endpoint contact. The owned supervisor was sent
SIGTERM after identity checking. Its terminal receipt reports signal SIGTERM,
`leaked:false`; both streams reached EOF, and an independent process-identity
check found the guest absent. Its sampled minimum free space was
1,591,136,256 bytes with no disk trigger. This termination is not normal guest
Quit. No focused native regression or full locked build is claimed; earlier
workers' build results are not represented as this task's validation.

World rendering, owned movement/attack, clean guest Quit, snapshot and replay
remain unproved. All box ID/state/create/delete/expiry/stop-receipt fields are
null. This is a source blocker finding and failed diagnostic, not visible
compatibility progress.

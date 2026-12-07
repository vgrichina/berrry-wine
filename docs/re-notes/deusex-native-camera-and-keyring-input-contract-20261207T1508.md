# Deus Ex: native camera and Key Ring contract, 2026-12-07

**Native 0 selects the Key Ring, and small subdivided camera motions work.
The door target remains unqualified at S2798; no unlock or new objective is
claimed.** Four PNGs were personally inspected in one restored original.

This is Windows 98 emulator compatibility engineering using ordinary guest
input. No production change, generic API fix, forced guest call/poll, patch,
right-click, new save, full memory dump, heavy capture, WARP, timed benchmark,
Wine reference or deployment occurred. CPU/FPS are null.

Evidence: `scratch/runs/deus-ex-native-camera-and-keyring-input-contract-20261207T1508/`.
Per-app entry: `scratch/perf-suite/deus_ex_demo/native-camera-and-keyring-input-contract-20261207T1508.json`.

## Native contract findings

The [1492 handoff](deusex-nanokey-door-objective-20261207T1492.md) reported
2400/1200/300 horizontal requests all clipped to client X619. An authored native
renderer control reproduced that projection, while small +12/-12 motions
preserved their displacement. Guest recentering supersedes stale queued mouse
state. Existing relative-mouse tests passed, including presentation scaling and
independent DirectInput counts. This supplies no failing generic API contract,
so no generic implementation was changed.

Historical source inspection covers GetCursorPos's virtual screen point,
SetCursorPos's host warp, the renderer's inverse presentation mapping, cursor
clipping, and the separate DirectInput accumulator. CLI `relmousemove` uses
canvas-relative displacement; optional STEPS delivers subdivisions over ordinary
batches, allowing the guest's own recentering. It does not force guest polls.
The game's `CaptureMouse=True`, `bAlwaysMouseLook=True`, MouseX/Y axis bindings,
`0=ActivateBelt 0`, and `RightMouse=ParseRightClick` were inspected. WinDrv imports
both DirectInput and cursor APIs; imports alone do not identify its active mode.
Exclusive DirectInput acquisition was not measured. Live ordinary Win32 mouse
dispatch and repeated stored recentering establish the cursor path actually
observed here, without asserting that DirectInput was inactive.

The controller explicitly allows VK48 and subdivisions. Native 0 down/up
queued and dequeued correctly before game admission. One offline fixture first
expected message-time key state to clear before WM_KEYUP dequeue; that authoring
error was preserved, corrected to inspect after dequeue, and passed before the
first guest. Initialized finite timing and repeated cached observer installation
also passed before admission.

## Strict input and actual route

The [1424 FIRST](deus-ex-training-nanokey-and-next-door-20261207T1424.md) is
`scratch/runs/deus-ex-training-nanokey-and-next-door-20261207T1424/original/first-earned.wasnap`,
26,083,509 bytes, SHA-256
`75f407e1aa20a270790c56a67962096dccf7cd5da95a16f7cd957f2f1bd1b82a`, S2428.
The historical earning source remains
`51dc50d8595dfd650d06b99d23c4c35ed4347f12`; retained module SHA-256 is
`e88d7fc5fb8bbf15d8487b601c04b2d39b3e6fbdabf6b62c7ec3d76461cc5151`, twin
`6a4d274fffb71116b6ceb68cf081aea1937b788b5c034ea7a5ae3a1a766d8174`.
Exact full paths, sizes and hashes are retained and rechecked. The twin was
compared without recompilation/reminting. Current HEAD equivalence is not claimed.

Actual onRestored, after all serializers and before STEP, proved all512MiB,
including every omitted zero page; all four instance identities and all4×4415
mutable globals with zero run depth; and all19 host parts' versions, complete
canonical JSON, every complete blob and digests. Exactly40 batches then reached
S2468. The equal19-digest/corrupt-run-loop-JSON negative failed before STEP.
The missing original1424 exact+40 endpoint remains open.

| Batch | Personally reviewed consequence |
| --- | --- |
| 2498 | Balanced native 0 press/release: Key Ring held in hand, slot0 highlighted and explicitly labelled KEY RING. No key-list UI opened. |
| 2558 | `(360,-160)` in12 subdivisions, settle60: desk edge, wall and plant. |
| 2658 | `(720,-300)` in24 subdivisions, settle100: stairs, open left passage and closed metal door on right; crosshair on separating wall. |
| 2798 | `(180,30)` in6 subdivisions, settle40; W80/release/settle20: unlabeled wall surface beside door. Key Ring still equipped; Jaime instructs using it to unlock the door. |

Read-only stored renderer samples after motion show the cursor recentered to
screen344,264, with repeated warp observations. Mouse events traversed ordinary
native dequeue/dispatch; some dequeued moves were consumed without a matching
DispatchMessageA line, so equal per-motion dispatch counts are not claimed.
Both 0 and W edges were consumed and dispatched. This proves Key Ring selection
and useful camera movement, not an exact mouse-count-to-angle calibration.
Historical Keys:1 acquisition remains the inventory evidence; no new key list,
door label, collision identity or lock state was measured.

The precise blocker is
`DEUSEX-KEYRING-EQUIPPED-DOOR-TARGET-UNQUALIFIED-AT-2798`.
No use command was sent against the final unlabeled surface. Unlock, traversal,
the next objective and Training completion remain open.

## Closure and limits

The sole original advanced370/600 batches, used5/8 choices and4/4 PNGs, and quit
normally with exit0, queue/buttons0 and balanced released inputs. All native
custody layers, independent detached finite guardian and board watcher joined;
gzip CRC/fsync checks passed. Slot1 was released. Admission was finite900seconds,
followed live latest-Heroes priority without preemption. Minimum sampled native
free home space was1,550,733,312bytes, above1.5GB; no foreign cleanup occurred.

Published Git loading, compiler metadata, descriptor reads and an empty-env/
execArgv Worker passed; all6155 source metadata entries matched historical Git.
All112 media/installer checks passed before and after the game. A postflight
invocation accidentally used the media check's default `media-before` output,
replacing the initial manifest. The preflight native receipt and PASS log remain;
the postflight manifest and explicit limitation are retained. No initial manifest
timestamp was reconstructed. Original installer SHA-1 remains
`750fbda4f77977e5d03d931cd68c273e9968e914`. Hash agreement is not independent
media authentication.

No new build or production fix is claimed. Only this unique note is published;
ignored evidence includes recovery patches, exact Git identities, foreign diff,
artifact seals and result.json last. Foreign WIP and automatic-review rejected
actions **and parts**, including protected UT input handlers, LF20320 and
Disciples1380 closeout, remain untouched. No old finalizer or closed endpoint
was contacted. No box was created: box ID/state/expiry/create/delete/stop receipt
are all null. Browser/audio/renderer qualification, performance, A/C/R, FULL WARP
and distribution remain open. No further emulator admission is authorized by
this completed worker task.

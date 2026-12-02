# Cave Story finite-queue original route, 2026-12-02

**The earned route reproduced through 4811, but external SIGTERM ended the
scope before the doorway approach.** Gunsmith entry, chest interaction and
Polar Star acquisition remain unknown. The requested normal quit/EOF/child-close
acceptance was not achieved. This is a failed runtime lifecycle, without an
established emulator defect or source fix.

Task T-c2/T-5c; evidence:
`scratch/runs/20261202-cavestory-gunsmith-finite-queue/`.
This is Windows 98 emulator compatibility engineering using original Cave Story
and ordinary emulated keyboard controls, not capture of real user input.

Read CLAUDE, Dashboard requests, build, CLI and workflow notes, the relevant
Cave Story preparation/current-execution/route notes, and specifically
`cavestory-weapon-after-headroom-20261202.md` and
`cavestory-doorway-entry-20261202.md`. Personally viewed prior 4515 and 4811.
The installed Shift-JIS manual confirms arrows move, Down examines, Z jumps,
X fires, and X/Z advance dialogue. The failed Left45+LeftZ55 early-spike
shortcut was not repeated.

## Single admission and current build

One native-supervised `flock -w 2400 -E 74 /tmp/wine-build.lock` request
retained its queue place until acquisition at 20:10:34 UTC. There was no
request expiry, replacement, artificial READY dependency or second admission.
The sole admission sample was **1,571,192,832 bytes** free against
**1,509,076,880 required**: actual floor 1,500,000,000, measured replacement
workspace 8,826,880 and retained-evidence allowance 250,000. Measured outputs
were rounded to allocation blocks with directory-block allowance.

The complete `bash tools/build.sh` passed under that same build lock, which
remained held through game closure and postflight. Maintained
`tools/watx-facts.js` verified all 152 compiler inputs and module provenance
before launch and after closure. The tested normal module is 2,624,624 bytes,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 435 installed original-file pins matched before and after; EXE SHA-256
is `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
Runtime source pins and all 96 existing perf-file pins remained unchanged.
This is pre/post provenance, not actual-read instrumentation.

Recovery uses the admission HEAD in `identity-before.json`,
`relevant.diff.gz`, `runtime-new.patch.gz`, `runtime-pins.json.gz`, the
retained launch/input transcripts and original media at its existing pinned
paths. Rebuild and require the recorded module SHA before reproducing.
No media, module, compiler-facts or source-tree copy was made.

## Personally reviewed original gameplay

There was one original boot, one emulator slot (slot 1, weight 1), cooperative
execution, 800×600 viewport, 100,000-block budget, batch clock 20 ms, seed 42,
frozen stdin control and 20,000-batch ceiling. CLI guard was 465 seconds;
native game deadline was 480 seconds, with finite cleanup. Automatic EXE
compatibility patches were disabled with `WA_SKIP_EXE_COMPAT_PATCHES=1`.

Balanced opening Z pulses reached batch 2700. All 151 ordinary control
commands from the earned route through 4811 were replayed unchanged,
including the earlier pillar approaches. Only intermediate PNG requests were
omitted. Two new PNG requests yielded 153 CLI requests and 153 exact ACKs.
Every delivered held key was released by 4811.

| Selected capture | Observation |
| --- | --- |
| `waterpillar4515.png` | Player beyond the water pillar, bat below-right, water and right bank visible; full image HUD showed health 1. |
| `slope4811.png` | Player on the rising stone slope, left of the elevated mouth-shaped doorway; air 100 visible; full HUD showed health 1. |

Both full images and both retained small crops were personally viewed.
Lossless crop readbacks pass; the retained RGBA pixels also equal the prior
4515/4811 crops exactly. `capture-ledger.json` records original image identities,
crop rectangles and pixel hashes. There is no new doorway or room capture.

## Abnormal closure and limits

At 20:12:37 UTC both queue and game supervisors received SIGTERM, before
their deadlines. The sender is **unknown**. Neither disk monitor triggered
or failed: sampled minima were 1,570,983,936 bytes during build and
1,570,291,712 during game, against the correct 1,500,000,000-byte floor.
These are sampled minima, not a continuous-space guarantee. Native receipts
report no leaks; all tracked scope PIDs and the later request adapter were
independently checked absent or non-running. Build lock and slot were released.

There is **no explicit quit ACK, observed output EOF pair, CLI child-close
record or final guest log**: SIGTERM killed the controller before it wrote
those records. The outer tool session and native scope closed with SIGTERM;
successful full build and balanced gameplay ACKs do not satisfy normal closure.

At 20:12:49 the adapter wrote a proposed Right30/Right+Z45 approach request
after native closure, which had not yet been noticed. Its guard checked only
controller-written terminal files, absent after SIGTERM. The request was
never consumed: the CLI transcript ends at the 4811 PNG, with no doorway
keydown or Down. On discovering closure, the adapter was terminated and the
file retained as `unconsumed-request.json`. No further control contact or
original run followed. This adapter limitation is disclosed, not counted as
delivered gameplay or a successful lifecycle.

Focused checks cover control framing, source-only production input hooks,
exact earned-route equality, ACK balance, crop/readback identity, current
source/module/media and perf preservation, process absence and own evidence
schema/containment. Repository-wide historical evidence failures are reported
separately. Only this note is committed with explicit paths and immediate
strict pull/push; ignored evidence stays below 250 KB and `result.json` is last.

No emulator patch, guest state edit, download, snapshot/WARP creation or
execution, performance measurement, worker, Boat box, public deployment or
automatic-review rejection occurred. Box ID/state/expiry/create/delete/stop
receipt are all null. Ownership is released and this single-task worker stops.

# DirectSound queued-ring interruption recovery

The Windows 98 emulator's short DirectSound rings queue PCM acquired by each
Unlock. If the AudioContext becomes suspended or interrupted, its clock freezes:
previously scheduled spans can survive until recovery even after the guest has
rewritten the ring. Stopping and disconnecting every pending span on a frozen
refresh, clearing the pending queue and rebasing its lead to currentTime prevents
that acquired stale PCM from returning. The newest ring snapshot is retained.
The queued path waits for the next Unlock after recovery; it then schedules the
explicit write span at the ordinary 10 ms slack, including an identical write.

This publishes the original nine-line fix from
`scratch/runs/20261202-ring-interruption-refresh/own-host.patch`. The original
8192 Hz sample-sink assertions are unchanged. They cover suspended/interrupted
contexts, future and partially played queue spans, newest PCM, queue timing,
cursor continuity, duplicate events, Stop/Close, ordinary ring splice ordering,
and ready/late/failed worklet modules. The original voice reuse test retains its
20 Stop/replay, Close/ID-reuse, module and promise/event orderings. Source identity
checks in existing ring onended callbacks already belong to HEAD: an old source
can clear only its own currentSrc. The retired voice object cannot mutate a new
voice reusing its numeric ID. No additional ring lifetime repair was necessary.

Publication evidence: `scratch/runs/20261204-ring-stale-pcm-complete-2315/`.
Fresh exact HEAD baseline reproduces line119: expected silence, actual `[0.5]`.
The separately owned snapshot+stream lifecycle feature is published first; the
ring projection adds only these nine lines to that HEAD. All production JS in
the projection is loaded from Git into memory, excluding unrelated working-tree
DS3D, decode and worklet cursor changes. Full logs and native-supervisor receipts
record validation and limitations. These are controlled Web Audio and actual
host/router/processor tests; they establish sample and lifecycle behavior, not
browser audibility, Windows reference behavior or game performance.

Fresh publication proof on `b3dba43e9` plus the original nine ring lines:
interruption 18/18, retirement/reuse 20/20, ring queue, ring splice 17/17,
ring wrap, DSP 30/30, router 36/36 and ring boundary 16/16 pass. The projection
excludes every other uncommitted production hunk. Exact callback review and
mixed 480-boundary census pass with general ownership still pending. The initial
mixed nine-suite batch also passed the full DirectSound duplicate-sharing COM
fixture; that WASM fixture was inadvertently launched without an emulator-slot
wrapper and is disclosed in the board/evidence. It is not claimed as isolated
HEAD proof, and its scope closed without leaks. No further WASM run was needed.

The author's fresh `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The build is of shared main with peer changes; feature attribution comes from
the exact Git projection above. Evidence records both identities separately.

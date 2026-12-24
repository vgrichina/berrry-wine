# Thief II published-helper caller repair, 2026-12-24

The fresh attempt stopped at its first refusal, before runtime. At
2026-12-24T07:00:47.972Z the final launch gate measured 5,999,575,040 bytes
free on `/home`, below the fixed 6,000,000,000-byte floor. Available RAM was
5,052,010,496 bytes. The launcher exited 2 before obtaining leases or starting
native supervision, the controller, browser or original. No gameplay, movement,
look, reachable mission action, mixed audio, balanced runtime input, normal guest
Quit or full client finish was observed; all remain **UNKNOWN**. No retry,
resource polling, floor change or manual recovery followed.

Evidence: `scratch/runs/P3-thief2-published-helper-gameplay-20261224/`.
The task was ACTIVE at 06:58:11.595Z, worker 1541340/start 192153082,
launcher 1541330/start 192153077, assignment deadline 08:13:11.595Z.
ROOT guardian 1526580/start 192081463, actual ROOT tool session 64992,
expiry 09:46:15.516Z was checked read-only and left untouched.

## Corrected preparation and its limits

This task fixes the two predecessor caller defects in a new run namespace:

- It uses published `tools/browser-pinned-media.cjs` APIs directly, without
  requiring, adopting or copying the untracked `browser-static-pins.cjs`.
  The explicit inventory covers every tracked root file and every tracked file
  recursively under `lib/`, `fonts/`, `icons/`, and `assets/`: 641 static pins.
  Canonical paths and per-response byte length/SHA checks remain enforced by
  the published reader/handler. Unauthorized paths remain rejected.
- It validates the actual registry roles separately: one maintained controls
  overlay (`lib/thief2-modern-controls.ini` at `c:\user.bnd`) and 40 external
  manifest members. All 43 parent media pins rehash and match lengths; the
  documented original EXE SHA256 remains
  `5e5f831ba549081c35e592afaa540f336f76c828a996b4fcb74edef46beba942`.
  Other historical per-file comparisons remain UNKNOWN; `DARKINST.CFG` is the
  documented reconstructed installer configuration.

Preparation HEAD was `6b094ef029abe95a71095aff6de179fc9387c3d6`, matching
origin/main. The canonical module was referenced at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
SHA256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All actual 188 compiler reads / 176 distinct paths / 165 WAT facts, compiler
Node binary identity, and 7,785 runtime Git entries matched current published
HEAD. Physical dirty runtime/source was excluded. The module was read by
preflight and HTTP qualification only; it was never compiled or executed by a
browser or guest in this task.

The complete preparation test exercised all 691 inventory entries (static,
media/support and module), 110 declared default browser scripts, actual local
HTTP responses, WAB1 bundle membership, canonical/unauthorized path rejection,
and intentional bad-length/bad-SHA metadata rejection without changing media.
The temporary qualification HTTP server closed. Final qualification checked
all ten authored caller/preparation scripts with Node 24.18.1 and NODE_OPTIONS
unset, froze their hashes, and verified the helper pins and wiring before the
launcher. This is actual preparation/HTTP qualification and static caller
wiring verification; it is **not** browser, independent input-release, runtime
queue or gameplay execution coverage. See `complete-preparation-check.json`,
`wiring-tests.json`, `callers-frozen.json` and `published-equivalence.json`.

No maintained helper change was necessary. No tracked code, test, source,
media or registry change was made; therefore no maintained-code build or
focused runtime suite is claimed. The run-local caller design keeps maintained
native supervision, bounded queue/client finish, disk-backed short TMP,
independent physical input release and natural guest retirement requirements.
Default app renderer/audio/clock/threads were preserved in the unexecuted
browser wiring. No prior roof/ladder route, saves, snapshots, capsules, stale
endpoints, guest-state writes, source/media copies, downloads, benchmarks,
capture/replay work, boxes or public deployment occurred. Guest input/read-only
inspection is solely for Win98 emulator compatibility, never real-user capture.

All 17 foreign tracked WIP files and their exact binary diff were preserved.
Recovery uses the recorded published commit, retained caller scripts, inventory
and original installed paths, and referenced canonical module; no source tree
snapshot is needed. Closure, publication and artifact receipts are retained in
the run. Box ID/state/expiry/stop receipt are all null.

# DX-Ball: paddle return UNKNOWN after a pre-serve helper error

One fresh default browser run reached the first normal playfield. The requested
player-controlled paddle return is **UNKNOWN / unqualified**: the run-only
experiment helper asserted that the presentation canvas was 640×480, while
the actual visible canvas was 937×739 at browser `(0,34)`, with `viewMode=fit`.
That incorrect helper assumption failed before any serve or paddle-placement
input. This is not a reproduced emulator fault. The closed scope was not
retried, repaired or continued through another endpoint.

The shipped README and actual title, bonus/instructions and normal playfield
were reviewed. Ordinary ReadMe Close, the uncovered desktop icon and the
maintained `tools/browser-launch-ui.cjs` helper launched DX-Ball once; no wheel
navigation was needed. Two trusted balanced left clicks at browser `(468,400)`
advanced the title and instructions. The last running renderer sample reported
guest pointer `(319,236)`, buttons zero, all physical keys up and input queue
zero. No pause binding or key was guessed.

The raw `action-counts.json` says `serveCount=1` because it counted the
experiment intent before helper admission. **Actual serves: zero. Actual
paddle-placement moves: zero.** Physical receipts contain only the two
preparation down/up pairs. There is no descending-ball, player alignment,
contact, outgoing-motion or score/lives/brick-continuity proof. Public mapping
samples were retained, but their coordinate conversion was not qualified;
they must not be used as a browser-to-guest mapping recipe.

Before launch the plan fixed 180 seconds primary plus 30 seconds cleanup,
at most eight seconds after one serve, cropped observations at 90 ms (35 ms
near the paddle), and a single placement from two descending pixel observations
followed by observation only. The after-serve stage never started. No speed,
clock, audio, focus-loss, pause, hidden-state, repeated-serve or gameplay-loop
intervention occurred. Defaults remained: 512 MiB Memory, Worker endpoint 1,
deadline clock, DirectDraw, optimizers, isolation and private temporary VFS.
`defaultViewport` was null. AudioContext was running at 22050 Hz; audio quality
was not assessed.

Source was immutable **LOCAL, UNPUBLISHED** committed main
`3f3d0740d6491cc4637dd32169786ce1015845bf`, read directly from Git without
adopting or rewriting shared physical WIP. Node 24.22.1 compiled the canonical
module under the nonblocking build lock. Independent verification matched all
160 WAT/WATX input hashes and compiler/build fingerprints. The actual served
module was 2,840,681 bytes, SHA-256
`f6757e5b71df89049f98aa46180b03fc0ce989c6d39690f0df925fe807692a68`.
All 387 successful HTTP responses and three reconstructed bundles matched
pinned Git/module bytes. Optional 404s were diagnostic; no guest trap,
page/Worker exception or event-collector error occurred.

All 48 retained 4560 original payload paths, sizes and SHA-256 values matched
Git before and after, including `score.dat` and the actually delivered EXE
SHA-256 `191c113582e1f31016a158d40372fa21ea68d9348bf847bbfbc8e7c7bdfe195f`.
The manifest/entry and declared archive identity remained identical to 4560:
`https://archive.org/download/DX-Ball_game/dxball.zip`, SHA-1
`37e3d984366cdd683c3ad509d4df298521ab303b`. The physical archive was not
rehashed. No recovery, installer, download, new terms or score/config/save
copyback occurred.

The original native scope lasted 66.790 seconds and exited 1 on the helper
assertion, without an incoming signal, forced termination or tracked leak.
Chrome exited 0; Chrome and outer observer both reached stdout/stderr EOF.
All 56 recorded outer PID/start identities were absent, the local server
closed and the private profile was removed. Admission used one nonblocking
weighted emulator slot, 5,358,360 KiB available RAM and 2,949,730,304 free bytes
on `/home`; native minimum sampled free space was 2,898,210,816 bytes.

The assertion bypassed the controller's normal Stop path. **Explicit Stop,
guest memory-release and individual renderer/audio retirement ACKs remain
unknown.** Native closure must not be presented as those ACKs. No closed
endpoint was contacted afterward.

Only this note and the DX-Ball index link changed in Git. No production fix,
tracked test, unnecessary full build, Windows parity, CI or performance claim
is warranted. Normal strict-SSH pull/push is attempted once immediately after
the own-notes commit; its receipt records publication status. Foreign/frozen
work is preserved. No Boat box was created: box ID/state/expiry/stop receipt
are null.

Evidence: `scratch/runs/dxball-browser-first-paddle-return-20261214T5580/`,
including selected native UI captures, `paddle-return-state-proof.json`,
source/compiler/module/served/media pins, `closure.json`, publication receipt
and `result.json` written last. This task stops at this bounded UNKNOWN.

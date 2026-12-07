# LF2 current-main verdict: stock CPU combat, incomplete player-response proof

Run: `scratch/runs/little-fighter2-tier-a-current-main-verdict-20261207T1272/`.
Blocker: **LF2-CURRENT-MAIN-PLAYER-RESPONSE-LIFETIME-20261207T1272**.
The requested movement/jump/player-strike proof remains incomplete. The first
fresh original runs a stock Rudolf-versus-Computer-Deep match with visible CPU
contact, knockdown and player health loss. The second fresh original reaches
a two-human stock Template arena, then its guest receives **SIGKILL** before
any arena movement request. The sender and cause are unknown. This is a
reproduction record and release blocker, not a demonstrated emulator defect.

This task exercises ordinary original-game input/rendering as Windows 98
emulator compatibility engineering. No guest patch, trainer, custom animation,
roster reduction, Wine reference or real-user input capture is involved.

## Exact current-main and media identity

The tested main commit is `69afecf2105924b9b3f100acfc62047cdb4a5e9c`.
`preload.cjs` reconstructs 6,152 tracked runtime/compiler blobs in memory with
Git cat-file, serves them at their original paths and refuses unpublished
runtime JS/JSON/WAT. No worktree, clone, source-tree copy or foreign runtime WIP
is used. The production compiler consumes 153 source inputs. The retained
2,645,132-byte module is SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`,
layout `fdcc71c454050a29`. Later main commits through the verdict change no
tracked runtime files relative to that pin. `compile.json` records every Git
blob hash, compiler input and module identity; Git is the source archive.

All 521 retained media checks pass before running and after closure. The
original installer at
`test/binaries/candidates/little-fighter-2-installer/lf2_v19.exe` has SHA-256
`1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819`;
installed `lf2.exe` is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The authentic recovered 3,445-byte stock index is
`scratch/runs/lf2-installer-completion-stock-index-20261205T214825/stock-data.txt`,
SHA-256 `e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
It is mounted only at guest `c:\data\data.txt`; the prepared installed reduced
profile remains unchanged. Its installer-output recovery is documented in
`lf2-installer-completion-stock-index-20261205.md`. No media is missing.
An initial inventory included an unrelated retired fixture and old snapshot;
those ENOENT observations are retained separately. The actual original-media
preflight excludes those unused historical inputs and passes.

## First original: CPU consequence, unsuccessful isolation

Node 24.18.1 runs fixed 512 MiB, 800×600, 100,000-block batches, explicit
`--clock=batch --tick-ms-per-batch=200`, `--control-stdin --frozen`, no snapshot
and no build. `commands.json` contains the exact argv/environment. Reproduce
from the pinned Git sources/module using `game.cjs` and its `next-*.json`
plans under finite weighted admission; the launcher has no automatic retry.
The title uses the maintained hover/mouse-down/up at400,313. At4459 VS is
visible. Enter/Enter joins P3; five Right pulses select Rudolf; Enter/Enter
confirms fighter/Independent. After the selection countdown, one CPU is
confirmed, then its fighter/team. The reviewed settings show Computer Deep,
P3 Rudolf, both Independent, default Difficult. Up/Up/Enter starts Fight.
There are exactly16 setup decisions including the title click.

At4854 the stock CUHK arena, both fighters and HUD are visible. Deep is
already contacting/knocking down Rudolf. A balanced Enter3+release2 ends4859;
P3 remains in the hit sequence, with no CPU bar loss. Neutral15, another
balanced Enter3+2 and Right8+2 end4889. Neutral15, Up10+2, Right10+2 and
Shift2+release0 end4930. These are attempts at attack, movement and jump;
knockdowns prevent isolating the requested responses. In particular,
`attack-contact.png` and `jump-after-movement.png` are command labels, not
proof of a successful player strike or jump.

The bright-red rendered P3 bar at row64 is84 pixels at4854/4859,66 at4889,
and48 at4930; Deep's remains124. These are pixel spans, not guest HP units.
They support autonomous opponent contact/damage, not player-inflicted damage.
The controller sends42 balanced key edges. The consumed-input audit finds
41 dequeued/dispatched keyboard edges: the final Shift16-up is queued at4930
but is never consumed because no guest step precedes Quit. The other keys
are consumed in balanced pairs. **Consumed Shift balance fails**, independently
of the unproved jump. The failed strict-balance audit is retained; no
coordinate sweep or new input transport/family is introduced. Ordinary control
Quit closes original1 at4930, guest/native0, no leak, both EOF/gzip/fsync.

## Second original: exact interruption before isolated controls

A separate authorized fresh boot uses the maintained zero-CPU route from
`lf2-runtime-pinned-stock-player-attack-20261205.md`. After stock loading,
keys13,13,39,13,13 select human P3 Template/Independent;
83,68,83,83 select human P2 Template/Independent. Settle180, Enter confirms
zero computers, Up/Up/Enter starts Fight, settle180 reaches4923. The reviewed
`second/arena-before.png` shows both original Template fighters, numbered3/2,
with full124-pixel bright-red bars in the Hong Kong arena.

Last ACK is `ctl-1023`, PNG at4923. At **2026-12-07T14:13:21.052Z** stderr
reaches EOF; the driver fails closed as UNKNOWN. The OS child-close receipt
reports SIGKILL, exit code null. Cleanup's later SIGTERM attempt at
14:13:21.068Z is recorded and does not identify the initial SIGKILL sender.
No runtime deadline or disk-floor guard fired. No arena movement/jump/attack
ACK, consumed edge or result is claimed for this second scope. The prepared
`second/next-1.json` is unexecuted; no closed endpoint was contacted. Native
exit1/leakedfalse, both actual EOFs, gzip CRC/fsync and process joins are
retained. Slot2 releases14:13:36.222Z. No third boot or endpoint retry occurs.

## Gates, verification and custody

The maintained control-client focused checks and 14 lifecycle cases plus gzip
and native-outer join checks pass on committed source. `offline-audit.json`
verifies first-scope process closure, its explicitly failed consumed-Shift
balance gate, and the explicitly failed second scope,
all gzip CRCs, source/module/media identity and seven selected retained PNGs.
Four redundant setup captures were deselected after recording their identities
and observations; settings retain both selected fighter/team labels. All
runtime/controller/native PIDs are checked nonrunning before finalization.

Both admissions reread the entire current board, case-insensitively track the
latest Heroes OWN, treat pairRELEASED/nowqueue as pending, and fail closed on
uncertainty. Original1 waits for h31260's final RELEASE; original2 sees the
latest h31280 admitted state and takes a free flock. Queue limit900 seconds,
one actual512MiB slot, no preemption, runtime600 seconds,
host-balanced requests, normal process groups and log custody apply; the
first scope fails consumed Shift release as described above. Sampled home space stays above
1.5 GB. The second failure prevents an ordinary second Quit; that gate fails.

A unique per-app entry lives at
`scratch/perf-suite/little_fighter_2/tier-a-current-main-verdict-20261207T1272/little_fighter_2/recipe.json`.
The maintained perf loader accepts it as **preparation** and refuses it as a
measurement. Current-module strict full-memory/all-global/all-instance/
19-host-part restore and replay are unperformed. Browser input/render parity,
audible audio, release/distribution packaging, and quiet-box V8/SpiderMonkey
CPU/performance receipts remain open. CPU and FPS are null. Old earned saves
and runtimes establish no current-main pass. No readiness promotion follows.

No production code changes or full-build claim: there is no causally supported
emulator fix to publish. The historical LF20320 rejected finalization **and
parts**, inherited DirectDraw blit hunk/test ownership, frozen legacy recorder,
qualifier/libgdi audits, old capsules and foreign WIP remain untouched. Only
this standalone note is committed. The core-note link is appended after its
existing foreign prefix and left unstaged. Exact Git identity, excluded-WIP
diff and own-input patches provide recovery. No heavy capture, WARP, full
memory hash, timed benchmark, worker, remote box or deployment occurs. Box
ID/state/expiry/create/delete/stop receipt are all null. `result.json` is
written last after publication, custody and ownership release. Stop after this
one-game blocker verdict.

# HyperBall original diagnostic, bounded9032 — 2026-12-19

**INTERRUPTED during startup; guest outcome UNKNOWN.** One fresh original
installer ran on published `636824b2c2b0c288e18dc36e151c9e9a41e3ed97`.
After enabling the existing Win16 trace, the first public host-state observation
timed out. No destination acceptance, author/licence screen, game board,
paddle/ball control, brick/score consequence or normal guest Quit was verified.
No demonstrated emulator API gap justified a repair or second original.

Evidence: `scratch/runs/hyperball-installer-gameplay-9032-20261219/`.

## Original and bounded route

Initial strict pull passed on main at `636824b2c`. The exact retained
`hyperball-original-8928-20261219/hypersw.zip` and `package/hypersw.exe` were
used read-only, without download, duplicate extraction or alternate package.

| Original | Bytes | SHA-256 |
|---|---:|---|
| `hypersw.zip` | 2799539 | `e9d5d88b7fe5968204908192c259dbafff25edbb51e6d201a40e9c11da96d6cc` |
| `package/hypersw.exe` | 2819250 | `585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555` |

Fresh independent verification passed both original ZIP members' CRC, sizes,
SHA-256, local/central directory agreement, contiguous coverage and exact EOF.
After-run archive/installer hashes still match. Complete **outer** manifest
closure passes; nested installer and installed-payload closure remain UNKNOWN.
Mirror labels do not authenticate publisher bytes. This run reached no
author/licence/README UI; personal author, numeric version and trial terms remain
UNKNOWN. The Xtreme Games LLC copyright title in the
[8968 note](hyperball-installer-first-board-8968-20261219.md) is historical UI
evidence, not a newly observed screen here.

The immutable 600-second resource queue began at 04:02:47.355 UTC, with a
04:12:47.355 deadline. DemonStar9024 finished normally without interruption.
Admission occurred at **04:08:12.937**, with 1951903744 free bytes and
5220768 KiB available RAM. All three emulator locks were acquired in ascending,
nonblocking whole-set order. Admission retained the existing 1.95-GB disk and
2.5-GiB RAM thresholds; the admitted scope had its own fixed 600-second limit.
No peer cleanup or guard reduction occurred.

Chrome 151.0.7922.108 used a fresh disk-backed profile and ordinary browser
defaults. The normal launcher picker/click reported running at 04:08:29.661;
public logs showed a newly created window with a blank title. Before any guest
input, the existing nonempty API filter enabled Worker diagnostic forwarding,
the existing verbose logger was enabled, and `set_win16_trace(1)` returned at
04:08:29.730. These are diagnostic flags, not guest code or CPU/settings changes.

The first scheduled `page.evaluate` of public host lifecycle/window state
failed at **04:08:50.739** with `Runtime.callFunctionOn timed out`, using the
existing 20-second protocol timeout. No public-state sample or screenshot
completed; zero guest input commands were issued. There are 7104 retained
events. Startup trace records contain the actual DOS-entry marker CA16D021
followed by AH=30h and AH=41h, with duplicated console delivery. They do not
establish a blocking call. No unsupported-DOS marker or guest-fatal report was
observed before the interruption; partial logging cannot prove their absence
in guest execution. Broad tracing preceded the timeout, but its causal role
and the reason for the observation failure remain UNKNOWN.

Neither the old AX=3a8f/7160 register leads nor this partial startup trace proves
the original used the services added by
[8992](win16-installer-dos-filesystem-8992-20261219.md). The default-destination
failure was not reached, so there is no original baselineFAIL/fixedPASS claim.
No production change, speculative success stub, unrelated API repair, second
original or stale endpoint contact followed. The failed observation closed this
scope; the task does not authorize an unchanged original retry.

## Build, lifecycle and next evidence

Node **24.18.1** full `flock /tmp/wine-build.lock bash tools/build.sh` passed
on canonical Git HEAD, with no production overlays. Node module loading,
filesystem/stream reads and source/review enumeration excluded foreign WIP and
untracked reviews. Module, map, facts and verification were captured inside the
build lock: **163** compiler inputs passed. All **116** distinct recorded HTTP
source/module/map assets match their canonical pins.

Module SHA-256:
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
Map SHA-256:
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
Facts SHA-256:
`009ec9adc7a7dc317cc6d2b5051fed849ea5bfe540c49370e9a769cfa2e03848`.

The maintained native supervisor exited **1**, `leaked:false`, with no incoming
signal or guard termination. Continuous 250-ms disk sampling recorded a minimum
of **1860001792** bytes, above the 1.75-GB runtime floor. Chrome closed normally
with code 0, close ACK, drained pipes and no cleanup signals. All 28 tracked
processes and the supervisor receiver were independently absent, the profile
was removed, and all three locks were observed free. Normal guest Quit and
unforced guest-memory retirement were not verified before browser cleanup.

The precise blocker is the **public observation timeout during the sole fresh
diagnostic**, not an identified guest API contract. A real Windows VM capture
of this exact original's normal default-install route and author/licence/README
remains needed for the expected UI and terms; no Wine oracle was used. Any
further emulator original investigation needs fresh authorization and an
observation plan that addresses this interruption. Nothing here establishes a
new undocumented contract suitable for implementation.

This was Windows 98 emulator guest compatibility work. No guest disassembly,
code/data inspection, memory dump, patch, installed-state/config/registry/save/
clock/quality seed, real-user capture, desktop/public asset or deployment was
performed. Foreign WIP, released 07d/07e changes, original media, frozen actions,
recovery maps, patches and RAW donors were left intact. No subworkers were used.

Performance preparation is **UNREADY**: one validated preparation, zero
measurement recipes, eligible fixed gameplay windows, snapshots, WARP or CPU/FPS
measurements. No benchmark box was created; box ID/state/expiry/stop receipt are
all null. Git contains only this note. Exact commit, strict pull/push, Telegram
delivery and terminal evidence are recorded in the ignored run; `result.json`
is sealed last.

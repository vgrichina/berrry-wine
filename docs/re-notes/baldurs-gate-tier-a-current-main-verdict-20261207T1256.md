# Baldur’s Gate family: committed-main verdict, 2026-12-07

Neither required variant earns a current-main gameplay or release pass in
`scratch/runs/baldurs-gate-tier-a-current-main-verdict-20261207T1256/`.
Chapters I–II reproduces its original loading assertion. BGII reaches character
generation after correcting the native runtime prerequisite, then receives
SIGKILL before the creation route executes. No title, menu or character panel
is counted as gameplay. This is ordinary Windows 98 emulator compatibility
engineering; no guest executable/resource, save or guest memory was changed.

## Exact main and original media

Both variants use main pinned at
`dd3a0b5b96f9513a40fa590bf02e212da1d59eac`. Its freshly compiled canonical
WATX module is 2,645,132 bytes, SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
The retained Git loader supplies committed compiler/runtime/JSON/font bytes
in memory, including inherited Worker inventory. All 6,152 inventoried Git
blobs were independently recovered and hashed; 153 compiler inputs are pinned
in `compile.json`. Foreign runtime WIP is recorded in
`excluded-foreign-wip.patch` and excluded. No checkout, source-tree copy,
worktree or historical module supplies this verdict. Later main commits are
outside this pinned runtime verdict.

Chapters has all 55 registered files, 653,010,356 bytes. Its original
`BGMain.exe` SHA-256 remains
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
The maintained source is the Chapters I & II ZIP at
`https://archive.org/download/20230723_20230723_0858/Baldur%27s%20Gate%20-%20Chapters%20I%20%26%20II%20%28USA%29%20%28Demo%29.zip`,
SHA-1 `2e5256bc8c418aec51ea39ef1a5bf8640dd3317a`. Installed support hashes
are comparison observations, not newly authenticated publisher pins. No
source package was downloaded or reverified.

BGII has all 645 installed comparison identities, 850,839,386 bytes; the
maintained recovery planner reports `identitiesVerified:true`. Its original
`BGMain.exe` remains
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
The 644-entry browser manifest resolves relative to its own directory. The
planner separately calls browser metadata unverified (`local-partial-sync`),
with no missing/invalid installed identities. Seven source installer parts
are absent under `test/binaries/candidates/baldurs-gate2-demo/source/`;
their exact URLs/sizes/SHA-1/SHA-256 and original assembly chain remain in
`baldurs_gate2_demo-plan.json` and `docs/bg2-recovery-20261015.json`. The
unchanged installed tree sufficed for these native launches. There was no
repack, substitute, download, installation or imported save.

An initial task-local checker resolved BGII manifest URLs from the repository
root and failed. Its failed logs are retained; resolving relative to the
manifest directory checks the actual registered files successfully. This was
a checker error, not missing media. Optional absent `shell32.dll`/`ole32.dll`
warnings remain explicit; neither is attributed as the observed failure.

## Chapters: assertion before creation

One fresh registered `baldurs_gate_chapters_1_2_demo` scope used 640×480,
200,000-block batches, the service clock, `--time-scale=10`, cooperative
threads, ordinary maintained cinematic skips and Single Player/New Game
clicks at batches 205 and 250. Both existing byte-verified transition patches
apply. Personally inspected `chapters-menu.png` at 200 shows the Abridged
Chapters I & II menu; `chapters-after-new-game.png` at 310 shows:

`An Assertion failed in D:\Dev\chitin\ChVidPal.cpp at line number 1122`.

**BGCHAPTERS-CURRENT-MAIN-ASSERT1122-20261207T1256** remains open. This
reproduces the December 2 pre-creation blocker on today's pinned main. The
existing palette-origin investigation narrows it to the loading-progress cap
GTRBPCAP resource/source-rectangle contract; it does not establish a faulty
host palette allocation or justify another guest/resource patch. No repeated
static disassembly or speculative fix was performed. Creation, Prologue and
Candlekeep selection/movement remain unproved. Normal QUIT is acknowledged;
native exit 0 does not turn the guest assertion into acceptance.

## BGII: corrected runtime, then interrupted setup

Both fresh scopes use registered `baldurs_gate2_demo`, 800×600 composite,
100,000-block batches, cooperative threads and explicit 10ms batch clock.
Exact arguments/environment are retained in `bg2-command.json` and
`bg2b-command.json`. No emulator snapshot was loaded.

The first scope used Node 24.22.1. Its batch-2100 capture is grey. The original
log records guest worker 5 crashing at EIP `0x434e62` in
`ThreadManager.waitSingle`, with `Missing or unsupported named wait entry`;
the recorded call is handle `0xe0002`, timeout 100. Committed
`lib/named-event-authority.js:callerClockDomain` admits only Node 24.18.1 /
libuv 1.52.1. `captureWaitEntry` transports `ECLOCKSCOPE` for other runtimes,
which the finite named wait rejects. The failed guest scope was closed with
normal QUIT before any new scope. Its native exit 0 is process closure,
not gameplay success.

The second and final fresh BGII scope uses the installed absolute
`/home/user/.nvm/versions/node/v24.18.1/bin/node`. The same current module
renders the main menu at 2100 and responds to ordinary Single Player and
New Game down/up pairs. `bg2-character-generation.png` at 2700 personally
shows the initial Gender panel. The supported runtime removes the observed
startup crash for this route; it establishes no dungeon claim.

At 13:51:58 UTC, before the next creation command, the guest process receives
SIGKILL. Sender/cause are UNKNOWN. The driver observes EOF before normal
QUIT and closes the failed scope; there is no quit ACK. The native supervisor
exits 1 with `leaked:false`, no deadline/disk trigger, and no surviving owned
process. The unused `bg2b-next-3.json` is a plan file, not sent/acknowledged
creation input. There is no third boot or contact with a failed endpoint.
The earlier shell heredoc syntax error is also retained in the task history;
it made no file edits. All three guests actually loaded the original
`game-scope1.cjs` bytes, preserved before the later unused driver revision.

**BG2-CURRENT-MAIN-VERDICT-INCOMPLETE-20261207T1256** is open at character
generation, before Gender/Accept/dungeon/dialogue/player control. Reproduction
uses the recorded current module, exact original media and supported Node,
then the ordinary acknowledged 2100→2700 menu commands in the retained log.
A fresh authorized scope must complete creation, Imoen dialogue, portrait
selection and reviewed floor movement without interruption. The SIGKILL is
not a diagnosed emulator defect or a repeatable game assertion. No code fix
is supported by this evidence.

## Custody and missing release gates

Each actual 512MiB app takes one global flock slot with finite 900-second
admission and independent native/controller/CLI deadlines. No process was
preempted. The queue's claim of no active Heroes request was stale: Heroes1260
owned work from 13:44:26. This launcher had no live Heroes priority gate, so
**priority compliance is unqualified**, not a pass. The append-only board
correction and `priority-correction.json` retain the admission times.

Both streams for each guest and enclosing native process reached EOF,
completed gzip, passed decompression CRC and were fsynced. The interrupted
BGII scope remains failed despite complete log custody. Native tracking is
sampled pdeathsig custody, not a complete kernel fork journal. Weighted slots
are released and native children joined. Only five selected PNGs are kept;
all five were personally inspected. No frame series, large local WARP,
heavy capture, timed benchmark, Wine reference or additional worker was used.

The unique per-app entries are under
`scratch/perf-suite/{baldurs_gate_chapters_1_2_demo,baldurs_gate2_demo}/tier-a-current-main-verdict-20261207T1256/`.
Each nested app recipe is explicitly `game-preparation`: accepted only with
`allowPreparations:true`, refused as a measurement. `release-blockers.json`
names exact source/module/media/commands and blocked stages. No current quiet
save, strict full-memory/all-globals/all-instances/all-19-host-parts restore,
A/C/R equivalence, complete input-bearing FULL replay or observed replay
guest-time/presentation denominator exists. Browser/default-Worker input,
audible audio, renderer parity, packaging/distribution and repeated quiet
V8/SpiderMonkey CPU receipts also remain untested. Heavy follow-up must use
an owned temporary box. CPU and FPS are null; no release promotion.

Native focused checks pass for the supported caller-clock entry and maintained
byte-verified transition patches. Both registered media inventories remain
byte-identical at postflight. The first suite checker incorrectly inspected
the loader wrapper's `kind` instead of `recipe.kind`; that separate failed
native receipt is preserved. Its corrected fresh check accepts both preparation
schemas and reproduces both measurement refusals. No production defect is
attributed to either task-local checker mistake.

Historical capsules, guest saves, runtimes, canonical recipes, foreign WIP,
and automatic-review rejected actions AND parts remain untouched. No new
automatic-review rejection occurred. This changes documentation only; there
is no emulator-code commit or full working-tree build claim. Git plus the
excluded binary diff and owned new-input patches provide recovery without a
source archive. Box ID/state/expiry/create/delete/stop receipt are all null.
This worker stops after this family verdict.

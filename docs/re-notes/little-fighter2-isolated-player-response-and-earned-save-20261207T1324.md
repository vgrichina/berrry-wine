# LF2: isolated player movement, jump and strike; earned quiet saves

Run: `scratch/runs/little-fighter2-isolated-player-response-and-earned-save-20261207T1324/`.
One fresh authentic-stock original proves player response with two humans and
zero CPU. Player 3 moves with Up, jumps with Shift, and lands one Enter strike
on stationary player 2. The target's bright-red bar changes from124 to119
pixels; player 3's stays124. These are rendered pixel spans, not numeric HP.
The original quits normally at835, within835 total advanced batches,
80 STEP commands, eight personally reviewed PNGs and five minutes of guest
process lifetime. No emulator defect or production fix was demonstrated.

This is Windows98 emulator compatibility engineering using ordinary original
guest menus and input. The original executable, controls, sprites and data
remain unchanged. No Wine reference or guest patch is used.

## Published source and original media

The original source pin is published main
`381f0506f368888cad2fd67c92f7f358706a8a65`. Production compilation consumes153
inputs and yields2,645,132 bytes, module SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`,
layout `fdcc71c454050a29`. The production snapshot twin is2,702,028 bytes,
SHA-256 `c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
`compile.json`, `source-runtime.json`, `source-compiler.json`,
`source-helper.json` and the observed-read audit retain exact Git identities.
The published `tools/h3-scoped-git-source.cjs` is SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
It retains metadata and reads one immutable Git blob at a time. Every actual
read is checked; actual loaded/compiler blobs are rechecked after closure.
There is no eager source-byte map, mutable fallback or source-tree copy.
Published loader checks cover CJS, sync/callback/promise reads, explicit-empty
Worker inheritance, missing/hash refusal and helper/compiler scope isolation.
The original itself uses cooperative scheduling, without `--threads`.

All521 media checks pass before running and after closure. The original
installer is SHA-256
`1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819`;
installed `lf2.exe` is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Only the proven read-only stock index is mounted at guest `c:\data\data.txt`:
`scratch/runs/lf2-installer-completion-stock-index-20261205T214825/stock-data.txt`,
3,445 bytes, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
Its installer-output recovery is documented in
`lf2-installer-completion-stock-index-20261205.md`. The prepared reduced index
and every original medium remain unchanged.

## Grounded response

Node24.18.1 runs fixed512MiB,800×600, frozen stdin control, explicit batch
clock200ms and the maintained100,000-block menu/gameplay budget. The ordinary
published `set-batch-size` command temporarily grants2,000,000 blocks for223
asset-loading batches, then restores100,000 before any selection key. This
keeps the entire fresh boot below the owner's1,000-batch cap. It changes no
guest configuration. `commands.json`, `commands.jsonl`, `responses.jsonl` and
the atomic `plan-*.json` files retain the exact route; shifted batch numbers
must not be substituted into older snapshot recipes.

The installed control file confirms P3 arrows, Enter13 attack, Shift16 jump,
Ctrl17 defend; P2 W/X/A/D, S83 attack and Tab9 jump. After the maintained title
hover/down/up at400,313, the menu sequence13,13,39,13,13,83,68,83,83 selects
P3 and P2 Template/Independent. Settle180 and Enter confirm zero computers.
`zero-cpu-settings.png` at493 shows both human labels and six empty slots.
Up/Up/Enter and settle180 reach the stock CUHK forest arena at697. Both bars
are124 pixels. P2 receives no further controls; there is no AI opponent.

- P3 Up is held8 batches and released for2. At707, `moved-up.png` shows its
  feet move from approximately y518 to458, while P2 stays at approximately424.
  The background does not move vertically. This isolates movement.
- After the first save and40 neutral batches, Up4+release2 and Left2+release2
  align the fighters. `aligned-before-jump.png` at758 puts both feet near424.
  Horizontal camera scrolling is acknowledged and is not movement proof.
- Shift-down758, airborne capture760, Shift-up760+release2, then20 neutral
  batches isolate a jump. P3's airborne feet are approximately379 versus424
  on the ground; P2 remains grounded. The later windup frame shows P3 landed.
- Enter-down782, `isolated-attack-windup.png`783, Enter-up783,
  `isolated-attack-contact.png`784 and settled789 show windup, contact spark,
  P2's hit pose and recovery. The P2 red span is x278..401 before contact and
  x278..396 at contact and recovery:124→119 pixels. P3 stays124. All preceding
  movement/jump/windup captures have both bars124. This isolates player damage
  against the released, stationary second human.

## Earned saves and explicit restore gate

Ordinary production `--snapshot-control` saves at quiet loop tops:

| Save | Batch | Bytes | SHA-256 | Neutral continuation |
|---|---:|---:|---|---|
| `first-earned-movement.wasnap` |708|18,422,849|`c685d637760daae13dbe4b88889da662ad7feea8ab009e35231e18f6e93c9823`|through748|
| `best-earned-isolated-player-strike.wasnap` |790|18,354,074|`b3a299130a2724853d67456d6d7b1c93e014d4c4b87159a11dc6ba929cff470c`|through830|

Both save statuses report done and both files retain their exact identities.
Each continues40 batches with released input. **Neither save was restored.**
The precise open gate is a fresh restore proving, before the first STEP,
all512MiB including zero ranges, every saved mutable global of every instance,
and complete canonical JSON/blobs of all19 host parts, followed by40 batches.
No full-memory/all-global/all-part restore, replay or re-save equivalence is
claimed. Loading must preserve the recorded argv, stock mount, module and
source pin; `BATCH_SIZE` was restored before these saves.

## Input evidence, limitations and custody

All36 requested keyboard edges are actually dequeued and dispatched as18
balanced pairs. Shift-up is consumed/dispatched at760; the final Enter-up at783
precedes normal Quit835. The mouse down/up pair also consumes, with up215 before
selection. Frozen pre-Quit observations show queue0 and all physical and
consumed-message key maps released. Ordered MSG/VK comparisons establish the
edge sequence; dispatch identity correlation remains unavailable.

The preliminary task observer wraps `createHostImports`, but the CLI replaces
those callbacks later. Its empty API/edge counters establish **no actual API
call coverage** and are excluded from the input proof. The actual final CLI
consumer uses the built-in `--trace-input-dispatch` observer. Authored run-local
checks execute those final published callbacks and the production trace:
one underlying poll, exact packed returns, no added clock probe, preserved
arguments/receiver/API returns, and raw-1 classified as fallback rather than
pressed. They pass. Actual direct GetAsyncKeyState call-count/state coverage
remains open; it is unnecessary to infer a fix because visible input responds.
The maintained published tick-input test separately fails on a stale source
marker. That failure is retained, not relabeled as passing. Published loader,
14 control lifecycle cases, native outer joins and input-command checks pass.

One weighted slot2 is admitted after finite900-second waiting with the latest
live Heroes priority honored, including pending pair-release states. The app
uses512MiB, no bigMemory and no preemption. Detached custody includes an
independent finite watchdog, verified ready/identity before first input, native
supervision, a board watcher, bounded logs and fail-closed EOF handling.
Original, native supervisors, keeper, root, watchdog and watcher are joined;
both actual EOFs, gzip CRCs, writer finish/fsync and slot release pass. Sampled
home free space remains above1.5GB. No stale endpoint, second original or retry
is used. The historical1272 SIGKILL sender/cause remains UNKNOWN; no OOM
attribution is made.

Only this standalone note is committed. The game-index addition preserves its
foreign prefix and stays unstaged. Own run inputs and the preparation entry
have recovery patches. No production code change or passing full-build claim
is made. Protected rejected LF20320 actions **and parts**, inherited blit/test,
legacy recorder/scanner/qualification work, BG Lock and Cave CP932/font/region
ownership remain untouched. No heavy capture, WARP, timed benchmark, worker,
box or deployment occurs. Box ID/state/expiry/create/delete/stop receipt are
all null. CPU and FPS are null. The unique per-app perf entry is preparation
only and refuses measurement; browser parity, audible audio, strict restore,
distribution and quiet-box performance gates remain OPEN.

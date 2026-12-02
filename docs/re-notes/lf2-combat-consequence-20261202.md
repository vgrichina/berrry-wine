# Little Fighter 2: bounded combat attempt, 2026-12-02

Task T-c2cdfca7. Evidence: `scratch/runs/20261202-lf2-combat-consequence/`.
This original guest game and keyboard investigation is Windows 98 emulator
compatibility engineering. The installed v1.9 media remains nonpublic.

**Opponent damage remains unproved.** One fresh ordinary VS fight reached
batch 1242. Thirteen personally inspected 800×600 PNGs show the blue CPU
fighter attacking and knocking down the human fighters. Its top-left red
health bar stays full throughout: 124 red pixels on row 64, within x80–204
(x80 is a border). This measures displayed pixels, not numeric guest HP.
No player-caused CPU health loss, CPU knockdown, elimination, victory or
other final match consequence was observed. Poor attack timing, facing and
the CPU's counterattacks are a bounded route blocker, not evidence of an
emulator defect. The requested combat qualification remains open.

## Current identity and scope

The original registered app is `little_fighter_2`; canonical suite alias is
`lf2`. All 519 retained media-inventory records match before and after the
run, including the original installer SHA-256
`1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819`
and installed executable
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The 536-byte object index exactly matches the maintained three-fighter
compatibility profile. No media fetch, guest patch, cheat, forced state,
imported save, snapshot or WARP copy occurred. The full stock roster remains
unqualified.

A fresh `flock /tmp/wine-build.lock bash tools/build.sh` passes. Its 152-input
compiler facts match the recorded source inventory and post-build source check. The
retained actual module is `current.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
compiled during this task, with source HEAD
`68d3c53378a07cb89cad20ca02056f75aa7cc1ab` and retained binary source diff,
new-file patches and compiler facts. DirectX source retains authorized SHA-256
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The explicit module path prevents substitution by later shared builds.
Runtime file identities were inventoried after startup; this task does not
claim an interception audit of actual host-file reads. Historical contaminated
modules and the rejected patch were never executed.

## Ordinary commands and observations

`command.json` preserves the exact `node test/run.js` argument vector:
`--app=little_fighter_2 --no-build --wasm=<run>/current.wasm
--screen=800x600 --batch-size=100000 --tick-ms-per-batch=200
--max-seconds=510 --max-batches=2200 --quiet-api --quiet-blocks
--control-stdin --frozen`, plus the original menu-only scheduled input.
The menu schedule ends at batch 946; it is retained literally in that vector.
All subsequent commands and ACKs are in `commands.jsonl` and `acks.jsonl`.
The controller uses maintained `test/control-session.js` and advances at most
25 batches per ACK, with a finite 20-second ACK limit.

| Actual batches | Ordinary action and reviewed result |
|---|---|
| 1131, 1143 | Live fight; P3 is already knocked down. Twelve idle batches show recovery continuing. CPU health full. |
| 1143–1160 | Right down for 16 batches, release and one batch. P3 approaches the CPU. |
| 1160–1167 | Up three batches, release; Right three batches, release; one batch. P3 and CPU are adjacent before attack. |
| 1167–1177 | Enter down five batches, capture, release, five batches. CPU knocks P3 down; CPU health unchanged. |
| 1177–1203 | Enter held 12 batches, released for one; another 12-batch hold, release and one. Recovery and renewed close combat; CPU health unchanged. |
| 1203–1211 | Left for one batch, release; Enter four batches, capture, release, three batches. P3 is knocked down again. |
| 1211–1242 | P2 S attack held 30 batches, captures after 10 and 30, release and one. P2 is knocked down; CPU health unchanged. |
| 1242 | Quit ACK received; game, controller and native supervisor all exit zero. |

All 96 control requests have matching ACKs; no unknown command or stale
endpoint contact occurred. Every held gameplay key was released before quit.
The ordinary menu key/mouse schedule is balanced too. There was no premature
external SIGTERM in this scope and no restart. Native supervision used
`tools/native-supervise.cjs` with a 540-second runtime deadline and a further
20-second cleanup bound, under one free emulator flock slot. Both tracked
processes are independently nonrunning, with `leaked:false`.

The independent disk/capture guard never triggered: minimum observed free
space was 1,763,950,592 bytes, against the 1.7 GB guard and 1.5 GB floor.
The thirteen selected PNGs total 4,046,094 bytes, below 12 MB. No source
repair, harness modification, rejected action retry, worker, benchmark box,
CPU/FPS measurement or deployment occurred.

## Separate performance preparation

The immutable maintained-schema entry is
`scratch/perf-suite/lf2/combat-consequence-20261202/lf2/recipe.json`.
The default maintained loader refuses it as preparation; explicit
`allowPreparations:true` admits it. No new snapshot, WARP recording, replay,
timing or FPS exists for this attempt, and no older timing is inherited.
The qualified canonical recipe remains unchanged at SHA-256
`8542db7fee82243c89095d71586a2617e70dcc141b3f9af138ce1a5959faef03`
and passes the maintained loader. The historical `little_fighter_2` suite
remains excluded and untouched.

Two author preparation mistakes are retained: the initial index-check regex
omitted `String.raw` and was corrected before the guest launched; the initial
image assertion counted one border pixel as red and was corrected from 125
to the actual 124 without recapture. Neither changes the gameplay conclusion.
No emulator defect is demonstrated and no code fix is proposed. A later
authorized attempt needs better ordinary facing/range/attack timing rather
than an unchanged rerun presented as a compatibility repair.

No test box was created: box ID, state, expiry, creation/deletion times and
stop receipt are all null. Recovery is recorded Git plus the retained binary
diff/new-file patches, compiler facts, unique module, media paths/hashes,
literal commands, ACKs and selected PNGs. `result.json` is written last.

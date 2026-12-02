# Captain Claw: next flag reached, 2026-12-02

Run `scratch/runs/20261202-claw-first-checkpoint/` reaches the next visible
checkpoint flag after the first purple Officer in original La Roca. The
previous Officer defeat at `133505157` is background, not this done condition.
This is ordinary game compatibility testing inside the Windows 98 WebAssembly
emulator; no guest patch, cheat, forced state or imported save was used.

## Observed progression

All twelve retained 640×480 captures were personally inspected. The fresh
route begins at batch 1700 with health 100, ammunition 10 and score zero.
It retraces the prior ordinary approach and sword sequence; at 1824 the
first Officer is absent, health 70, score 19100. This alone is not credited
as new progress.

Left and Up approach the ladder, but Up from the floor does not complete
the climb. Space+Up reaches the ladder top at 1901. Right at 1911 reaches
the upper platform; Jump+Right crosses toward the small stone platforms at
1925. A bare flagpole is visible ahead. Treasure and a health pickup raise
score to 20000 and health to 85 by 1940. The next jump falls short of the
flag platform: at 1955 Claw is in the lower recess with a second Officer,
health 65. Four separated Ctrl presses precede the Officer flying right at
1975, score 24000. This reaction is visible; no numerical enemy HP was read.

Jump vertically for five batches, then hold Right for four, release both
and settle ten: at **1994 Claw stands on the flag ledge beside the barrel,
and the formerly bare pole flies a black skull flag**. After fifteen more
batches, `checkpoint-settled.png` at **2009** retains the raised flag and
living Claw, health **65**, ammunition **10**, score **24000**, two lives.
This establishes visible checkpoint activation and substantial progression
beyond the first Officer. Respawning at that flag was not tested. Level
completion, browser behavior and audio remain unqualified.

## Build, controls and teardown

Full `flock /tmp/wine-build.lock bash tools/build.sh` passed before execution.
`admission.json` pins the exact Git identity, 152 compiler inputs and original
installer-produced media; `source.patch` and `runtime-new.patch` preserve
relevant shared changes without adopting other agents' work. Compressed fresh
compiler facts and the actual fresh module are retained. The module SHA-256
is `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
its equality to the prior build does not mean a historical module was used.
The DirectX input matches allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
All four actual media read buffers, including shared comctl32.dll, match the
clean original fixture and post-run files. The three installed game payloads
were also checked before launch. No media copy or download was needed.

The registered app ran with frozen stdio controls, cooperative threads,
10000-block batches, 100-ms ticks, entropy 42, calendar 946684800000 and
640×480 output. `intents.jsonl`, `commands.jsonl` and `game-command.json`
retain the adaptive route. Every one of **133 requests** has an ACK and a
terminal-state check; all arrows, Space and Ctrl have balanced down/up edges.
Close promises are attached by the maintained session helper at spawn; a
request failure permanently closes the controller scope. No request failed.

Exactly one fresh gameplay scope ran **17:31:16.494–17:33:06.391 UTC**,
about 110 seconds, under finite native supervision and one available global
weighted slot. Ordinary quit, game exit 0, supervisor exit 0, no signal,
`leaked:false`; both tracked PIDs are absent. The slot is released. The
independent game-external 1.56-GB disk guard did not trigger; its minimum was
**1602502656 bytes**, above the 1.5-GB floor. Selected evidence is below
8 MB excluding the one fresh module. No failed scope, stale endpoint,
browser/profile, snapshot, WARP allocation, worker or public deployment.
Box ID/state/expiry/create/delete/stop receipt are all null.

## Perf preservation and validation

All **126** pre-existing files under `scratch/perf-suite/captain_claw_demo/`
remain byte-identical. The canonical measurement recipe still loads.
The established canonical WARP alone exceeds the entire 8-MB evidence cap;
no smaller qualified recording was demonstrated and this task authorizes no
WARP allocation. The new nested
`first-checkpoint-20261202/captain_claw_demo/recipe.json` is immutable
`game-preparation`: default measurement loading refuses it, explicit
`allowPreparations:true` accepts it. It borrows no prior timing.

The maintained control-session test passes. Run-local verification checks
actual loaded module/source/media identities, capture batches, all command
ACKs, balanced input, unchanged prior perf files, disk and native teardown.
The evidence manifest is hashed and checked for local containment;
`result.json` is written last. This is a documentation-only change with no
emulator fix inferred or required.

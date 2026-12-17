# SAME6984 native cost and coverage diagnostic, CPU7552 (2026-12-17)

Evidence: `scratch/runs/spelunky-fold-native-cost-20261217T7552/`.
This is Windows 98 emulator CPU/memory/fault engineering. Guest disassembly,
input and memory evidence describe what the emulator must implement.
SAME6984 remains unapplied. No maintained code changed or original ran here.

## Exact experiment and recovery

The candidate source is Git `1ef245e65ef2a5797f0546cc2a80e5604140f5bf`
plus6984 `candidate.cjs` / `candidate.patch`. The supported7148 native
producer is Git `a2d614fdfeb45241f252b7acfd2e44579db073b1` with its
`native-observation-overlay.cjs`; see `native-cv-source.json` and `native-cv.cjs`.
This is not today's shared WIP module. Raw C/V SHA256:

```
7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6
8e80feead9ef073ffd0db7ce3f916ed03c3e7523e67527b1963cb26d0a2132f5
```

Named C/V SHA256:

```
225c6d8279a5e95b89492ebf487bad873df234c769fa3c255a17bbc568abcb7d
1a85f56ac6dd88c0bf7e104452e86bdc238140e69236c5c2a63f6d0265e9c307
```

7552 rehashes219 consumed pins, regenerates all37 selected native disassemblies
byte-exactly, and checks20 selected segments against four losslessly recovered
native images **in memory**, without staging images or compiling. The raw pair
has identical non-code sections and only body14629 changed; maintained named
compatibility independently reports the same function. Compiler facts identify
14629 `$th_delphi_rtti`, 692 `$th_ret`, 537 `$branch_end_at`, 1714
`$th_uop_enter`, 1723 `$th_uop_enter_opt`. Current installed executable hashes
and versions still match the retained capture binaries.

`exact-original-commands.json` retains all four complete7148 supported argv,
including original inputs. Classic is29400..29700,300×100000; HD is
214550..240550,26000×1000/tick5, branch-clock, entropy6412, stock0x666ffdb7.
Raw control S/A-end snapshot bases for both games rehash against7148 inventory;
candidate bases remain encoded spans. Recover only through7148 `RECOVERY.md`,
`archive-native-cv-duplicates.cjs` then `archive-verifier-outputs-v1.cjs` in that
order; preserve the pinned control bases. No snapshots were materialized here.
6984 `RECOVERY.md` retains candidate/source/diagnostic module recovery.

7148's failed WARP producer used unsupported `ranges-heavy`; it remains failed.
The native snapshot verifier argv above is supported evidence, not a repaired
WARP recipe. No6860V16 or6948 route is substituted.

## Paired x86-64 structure

| Actual capture engine and scope | Helper C→V bytes | Stack reservation C→V | Static stack-reference sites C→V |
|---|---:|---:|---:|
| Node v24.18.1 / V8 13.6.233.17-node.50, synthetic automatic Liftoff | 9088→11776 | 104→104 | 818→967 |
| Same Node, synthetic automatic hot TurboFan | 13824→15424 | 216→216 | 1115→1183 |
| d8 V8 15.7.57, forced TurboFan | 21056→22720 | 376→376 | 1144→1231 |
| SpiderMonkey JavaScript-C158.0, forced Ion | 5923→7537 | 96→112 | 642→750 |

These versions come from actual capture receipts, not an earlier lane's Node
v24.22.1. Counts cover whole functions, including cold/error/diagnostic paths;
stack references include argument/frame traffic. They are not dynamic spills,
cycles or CPU deltas. There are no XMM/YMM/x87-register instruction sites in
these selected glue bodies; this does not prove absence of FP globals or FP
work in their callees/programs. FP state correctness remains required.

The candidate expands the successful CopyRecord dispatch, RET and original
branch resolution. It retains the return guard, checked stack read, ESP/EIP
updates, pending/callback/Send/COM observers, page resolution and original
hot-bump/re-resolution, budget/steps/history and quantum resume bookkeeping.
It bypasses the RET table transition and uses a direct tail only when the
resolved handler is470. Other resolved handlers keep the indirect fallback.
The target owner still checks generation/start/EIP/tier/stamp/variant/window.
This is a threaded-helper return optimization; it does not itself put the
helper inside an already-running uop program or eliminate the uop owner.

7552 maps the7148 Ion candidate's full-image rel32 targets and independently
decodes their signed displacement bytes: helper-relative0x14cb calls
`$th_ret_guard16`,0x14e5 calls `$gl32`,0x1711/0x17a0 call `$page_resolve`,
0x177e calls `$bx_hot_bump`, and0x18ef jumps to `$th_uop_enter`. The last tail
has frame/return-address traffic at0x18c8..0x18ec before the direct jump.
ESP/return-target locals spill at-0x8/-0x28(%rbp); the probe counter at-0x30
survives the hot-bump call. Budget, steps, history and IP stores remain at
0x17c9..0x1818. Enabled observers add calls; disabled observers still have
tests. This is substantial preserved work, not a zero-cost native shortcut.

For both forced engines the RET, branch and uop owner sizes stay unchanged
(Ion467/1042/1358/2414 bytes; d82944/3840/6848/10112). Node automatic Liftoff
owners also match. Neither Node arm captured hot-TurboFan1714; candidate692
also lacks a hot-TurboFan capture. These absences do not prove nonexecution.
External V8 targets are deliberately unmapped: concatenated capture segments
do not preserve their relative layout. See `paired-native.json` and
`critical-sm-targets.json`, not guessed objdump destinations.

## Coverage and remaining gates

| Route / engine | What is actually established |
|---|---|
| Classic / Node | Historical6984 trace selects405177 eligible direct seams, with28812 recycled-header declines; END512MiB/all7003 cells/four instances match. Actual game tier capture for SAME6984 is missing. |
| HD / Node |7148 original native C/V A/C/R endpoints pass; fold-entry count and game helper tier are UNKNOWN. |
| Classic / SpiderMonkey | Paired static Ion structure exists; actual-game entry coverage/tier is UNKNOWN. |
| HD / SpiderMonkey | Paired static Ion structure exists; actual-game entry coverage/tier is UNKNOWN. |

6984's diagnostic marker is **before** the direct call to1714, so it counts
seam selection, not every accepted/running uop landing. Natural synthetic
callers additionally prove3680 markers with live generation/start checks,
718 full-memory/all7002-cell comparisons and142560 actual FP reads.
Those tests do not supply a game denominator or HD coverage.7148's original
native work is126 presents/197519 API calls (Classic),107/164396 (HD), with
START/END512MiB,7003 globals, HOST/GPS/API/PNG and original A/C/R proof. Its
controlled SendMessage/vblank178-crossing proof stays scoped to that caller.

The next exact step is to diagnose the **unchanged** candidate on supported
retained original windows: distinguish completed CopyRecord, resolved470,
owner acceptance, owner decline and actual uop execution per instance/thread,
and capture the executing Node/SM helper and landing tiers. Attribute native
instructions to the preserved return/resolve/bookkeeping path versus removed
dispatches before changing its shape. Keep any trace-only module separately
hashed and prove observer effects/full state; no fabricated hot code from eager
compilation. Only that evidence can justify trimming redundant continuation
glue within this scope. No second candidate is proposed or implemented here.

Original helper-call-inside-uop/correct-return scope, exact memory/globals/FP,
every API crossing, GPS/PNG/blocks, both-game qualification and quiet interleaved
C/V/exact-byte-null/noise/gain/HD≤1% gates remain **OPEN**. §57 is historical
motivation, not this candidate's measured profile. No shared-host timing/FPS,
fixture speedup, adoption or suite promotion is claimed.

## Custody and reproduction

Run7552 `audit.cjs` and `deep-audit.cjs` only inspect retained files; the latter
runs with the pinned Node24 executable. The first mapping draft used an invalid
Number conversion for negative64-bit objdump addresses; retained `v1-*` is
superseded by signed-BigInt mapping plus independent int32-byte checks. An
initial unnamed-pair call to the named qualifier correctly refused missing
identity names; raw structural comparison and named qualification are separate.
Neither diagnostic mistake launched an emulator or supports an adoption claim.

7492/7516/7544 WIP and failed scopes remain untouched; source-diff census only.
7544 launcher1SIGTERM/finalEMPTY/resultABSENT/senderUNKNOWN is preserved; no
explicit automatic-review rejection was observed. No stale endpoint was used.
Sam7536 shared storage/recovery takes priority; no large staging, emulator slot,
new character, boot, worker or benchmark allocation occurred. Box ID/state/
expiry/create/delete/stop receipt are all null. Documentation-only validation
does not claim a new full build. No deployment.

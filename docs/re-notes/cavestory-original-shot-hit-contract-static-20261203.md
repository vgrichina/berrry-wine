# Cave Story original shot → hit contract, 2026-12-03

Static emulator compatibility investigation only. **A projectile is not proof of
enemy damage.** The original contains separate expiry, overlap, health-subtraction
and removal paths. None was observed executing here; gameplay and performance
remain unknown. Evidence: `scratch/runs/20261203-cavestory-original-shot-hit-contract-static/`.

Original inspected in place: `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`,
1,478,656 bytes, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
Identity was checked before disassembly and again in the evidence producer.
PE image base is `0x400000`; every address below is an **original guest VA**,
not an emulator linear-memory region base. `.text` file offset = VA − `0x400000`.
No executable/media copy, game, module, browser, snapshot, replay, timing, download,
box, key access or shared-source/test edit occurred. Note-only: no build required.

Read the index, preparation/current-execution notes, tracing and earned-gun notes.
There is no local `cavestory-demo.md` base note; the existing
[Tier A preparation](cave-story-tier-a-preparation-20261202.md) supplies that context.
[Earned doorway/gun](cavestory-slope-to-gunsmith-20261202.md) already establishes
projectile 7093, not damage. The first-enemy assignment produced **no tracked note**:
`scratch/runs/20261202-cavestory-first-enemy-consequence/result.json` records normal
door exit 7276, ledge 7346, then external SIGTERM (sender unknown), without a hit.
[Earned-gun capture](cavestory-earned-gun-perf-capture-20261202.md) also remains
interrupted/unqualified. Neither closed scope was retried; no acquisition route
was redone.

## Small original-byte contract

`inspect.cjs` retains 12 bounded code spans totaling 2,182 bytes and three data
spans totaling 140 bytes, with original offsets, full hex, SHA-256 and exact
`objdump -d -Mintel --start-address=… --stop-address=… EXE` commands in `spans.json`.
The following names describe inferred roles, not original symbols.

| Discriminator | Original-byte basis and consequence |
| --- | --- |
| Starting-gun shot family | Dispatch table `0x420082 = 27 ff 41 00` leads to `0x41ff27`; call `0x41ff37: e8 24 df ff ff` enters `0x41de60`, returns `0x41ff3c`. Level argument 1/2/3 maps to bullet IDs 4/5/6 at `0x41de80/89/92`. This is consistent with the earned Polar Star; no runtime weapon identity was sampled. |
| Firing gates / creation | `0x41de99` calls active-family count `0x403c40` with 2; signed count >1 exits. Input masks at `0x41dead`, then `0x401fa0(1)` return gate creation. One direction calls allocator at `0x41df12: e8 69 60 fe ff`, return landing `0x41df17`; other directions are outside the retained shot excerpt. Effects alone do not prove allocation. |
| Bullet allocation / damage | `0x403f80` scans 64 slots, stride `0x80`, base B=`0x499c98`; active test B+`0x0c` & `0x80`. No free slot skips to `0x40415c`; no reliable success boolean is defined. It zeroes one slot, writes ID at +4, active=`0x80` at +0xc (`0x403feb: c7 80 a4 9c 49 00 80 00 00 00`), direction at +0x38, coordinates +0x10/+0x14. Table stride `0x2c` from `0x48f048` supplies signed-byte damage +0x58, signed-byte penetration/life +0x5c, DWORD time limit +0x54. |
| Level constants / expiry | Original table records 4/5/6 at `0x48f0f8/124/150`: damage **1/2/4**, penetration **1/1/1**, time limit **8/12/16 update calls**. ID 4 dispatch table `0x40950d = 98 90 40 00`; `0x4090a6: e8 05 b7 ff ff` calls `0x4047b0(B,1)`, return `0x4090ab`. There +0x4c increments, compares against +0x54; strictly greater clears active (`0x4047d6: c7 40 0c 00 00 00 00`) and exits through `0x404af6..f9`. These are update counts, not milliseconds. |
| Enemy overlap / eligibility | `0x471d50` scans 512 NPC slots N=`0x4a6220 + i*0xac`, then 64 bullets. NPC active byte &0x80 and bullet active DWORD &0x80 gate work; damage −1 is skipped. NPC flags word +0x50 &0x20 chooses one overlap path; &4 chooses another box test. At `0x472027`, local `[ebp-8]` must be nonzero. A collision on the nonshootable path can consume the bullet **without** reducing NPC health. |
| Actual health subtraction | Shootable overlap reaches `0x47204a`. `0x472059` loads N+0x40; `0x47205f: 2b 82 f0 9c 49 00` subtracts B+0x58; `0x47206e: 89 81 60 62 4a 00` stores health. Health >=1 branches to `0x472146`; otherwise `0x472093` clamps to zero. `0x4720df` is a post-clamp branch target. Ordinary lethal path ORs NPC condition bit 8 at `0x47213b`; a live-player/flag0x200 branch calls script helper instead. Player HUD HP is a different object and cannot prove enemy damage. |
| Bullet consumption / removal | Successful hit continuation `0x4723a4` decrements B+0x5c; a separate blocked-target path at `0x472395` sets it to zero. Update loop `0x409000..19` clears active when +0x5c <1. After scanning, NPC condition bit 8 at `0x4723c4` calls `0x471b80(N,1)` at `0x4723eb`, return **`0x4723f0`**. Helper's ordinary branch `0x471d40..43` executes `c6 02 00` (clear NPC active byte); flag0x8000 takes special handling instead. Removal entry alone does not establish removal. |

The main-loop excerpt calls map/bullet work `0x403740` at `0x41058c`, NPC/bullet
collision at `0x410591`, another collision helper at `0x410596`, conditional shot
dispatch at `0x4105a6`, then bullet update at `0x4105ab`. This static order allows
expiry/removal independently of a visible projectile. The other collision helper,
special NPC conversion/event behavior, actual encountered enemy kind/health and
exact overlap on the earned route remain unqualified.

## Minimal existing observer plan (not executed)

Committed observer basis: `ee67b8d71ee2afa074e52b2c6d89ad966b004dda`, including
ordered-record implementation `a3e53e153`. `observer-pins.json` pins the five relevant
files; they matched their committed blobs and `relevant.diff` was empty at inspection.
Use the maintained [ValueProbe](../tracing.md) with a late, separately authorized
ordinary gameplay check: arm immediately before one X pulse, with
`--value-probe-records=128`, at most these seven basic-block entry/return sites:

| Site | Values to copy together |
| --- | --- |
| `0x403f80` creation entry | `esp`, `[esp]` caller, `[esp+4]` bullet ID, `[esp+8]` x, `[esp+0xc]` y, `[esp+0x10]` direction. |
| `0x4047b0` bullet update entry | `[esp+4]` B, `[esp+8]` level, `[B+4]`, `[B+0xc]`, `[B+0x4c]`, `[B+0x54]`, `[B+0x58]`, `[B+0x5c]`. |
| `0x47204a` before damage | `ebp`, `[ebp-4]` NPC index i, `[ebp-0xc]` bullet index j, NPC condition/flags/health, bullet ID/active/damage/penetration. |
| `0x472146` surviving / `0x4720df` lethal post-clamp | Same i/j, frame and fields, including resulting NPC health. |
| `0x471b80` removal helper entry | `esp`, `[esp]` caller, `[esp+4]` N, `b[N]`, `[N+0x40]`, `w[N+0x50]`. |
| `0x4723f0` removal helper return | Caller `ebp`, i, derived N, `b[N]`, `[N+0x40]`, `w[N+0x50]`. |

B/N above are notation, **not expression-language variables**. Expand inline:
`[B+0x58]` at update entry is `[[esp+4]+0x58]`; pre/post health is
`[[ebp-4]*0xac+0x4a6260]`, bullet damage is
`[[ebp-0xc]*0x80+0x499cf0]`. Keep all expressions in one tuple per site.
ValueProbe accepts numeric addresses, not `exe+…` in its spec: resolve loaded EXE
delta before arming and relocate every absolute guest-data address too. Normal
`--count=exe+0x…` can first establish entries, but counts alone prove no damage.
Do not arm the interior health store as if it were a guaranteed decoded entry.

Ordered tuples can support a same-slot, same-stack, matching-damage transition
and a later active-byte clear; retain generation, sequence, spec and suppression.
They supply no immutable call token, slot generation/lifetime identity, atomic
whole-simulation snapshot, interior-store proof, cooperative/Worker coverage or
absence proof. Reused slots, missing/unreadable tuples, exhausted cap and abnormal
exit leave the claimed transition unknown. Existing word/byte watch logging on a
selected health/condition address can corroborate changes, but unchanged stores
and object reuse still need care. Pair any supported health/removal evidence with
personally reviewed enemy position/consequence under ordinary input. No current
hit, defeat, renderer correctness, timing or release qualification follows here.

Only this note is committed/published with an explicit path. Small ignored evidence
includes original identity/spans, committed observer pins, relevant diff and owned
new-file patch; `result.json` is written last. No box: ID/state/expiry/create/delete/
stop receipt all null. Ownership is released on completion.

# Cave Story original player contact damage, 2026-12-03

**Preserve health and shoot from separation before the next approach.** Original
player HP is a signed 16-bit word at `0x49e6cc`; accepted contact damage can kill
at HP 1 immediately. Recovery prevents subsequent damage for a counter interval;
it does not protect the first hit. This static investigation identifies no
executed damage actor/batch and demonstrates no emulator defect.

Evidence: `scratch/runs/20261203-cavestory-original-player-contact-damage-static/`.
Read CLAUDE, tracing/workflow/capture guidance, Tier A preparation, the
[shot contract](cavestory-original-shot-hit-contract-static-20261203.md),
[earned hit](cavestory-original-earned-enemy-hit-20261203.md),
[death continuation](cavestory-original-first-enemy-defeat-20261203.md) and
[earlier health loss](cavestory-weapon-after-headroom-20261202.md).
Disassembly here determines Windows 98 emulator compatibility and ordinary
gameplay behavior, not security behavior. No game route or bullet-hit map was
repeated. Only this note changes in Git.

Inspected the existing original `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`
in place: **1,478,656 bytes**, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
PE base `0x400000`; all addresses below are original guest VAs, not emulator
memory-region bases. The ignored `inspect.cjs` parses PE section mappings,
checks 33 exact instruction-byte assertions, retains nine bounded objdump
excerpts (3,253 original bytes, full hex and hashes), and rechecks the EXE hash.

## Correct helper and proven conditions

The requested `0x410596: e8 b5 23 06 00` calls **`0x472950`**. Its loop scans
20 actors at `0x4bba58 + i*0xac` against 64 bullets; subtraction at `0x472c4d`
uses that separate pool's +0x40 HP. It is not the ordinary player/NPC contact
loop. To answer the requested HP/death question, the necessary narrow extension
was the same main-loop dispatch's `0x410578 → 0x419030`, its overlap/damage
helpers, and the player's recovery update. No separate-pool behavior is assigned
to NPC 185 from the retained route.

Let P=`0x49e638`, N=`0x4a6220 + i*0xac`, G=DWORD `0x49e1e8`.
Names below describe inferred roles; the original contains no such symbols.

| Field / condition | Original instruction basis / contract |
| --- | --- |
| Player state and position | `0x41903d..57`: byte P must have `0x80` set and `2` clear to enter contact scanning. P+`0x1c/0x20` (`0x49e654/658`) are x/y used by overlap. |
| NPC eligibility | `0x41906e..95`: 512 slots, stride `0xac`, byte N &`0x80` required. Word N+`0x50` chooses overlap: bit 1 → `0x4187f0`, else bit `0x40` → `0x418c20`, else `0x418b10`. A nonzero overlap result alone is not proof of damage. |
| Ordinary contact damage | `0x41926f..93`: require G &2 and N flags &`0x2000` clear. With N flags &`0x80` clear, `0x41937f..b7` additionally requires nonzero overlap, DWORD N+`0xa4` nonzero and G &4 clear; passes N+`0xa4` to `0x419910`. N+`0x40` is enemy HP, not contact damage. |
| Directional exception | When N flags &`0x80` is set, `0x4192b5..37a` tests contact-result bits `4/1/8/2` with N x-velocity <0/>0 or y-velocity <0/>0 respectively, then calls the same damage routine. Do not apply the ordinary G &4 branch to this exception. |
| Actual HP and invulnerability | `0x419925..30`: nonzero byte P+`0x90` (`0x49e6c8`) returns before subtraction. An accepted hit clears P bit 1, sets that byte to **128**, and normally writes y-velocity `−0x400` unless P+`0x14` equals 1. `0x41996d..97a` subtracts signed low-word damage from signed HP word P+`0x94` (`0x49e6cc`) and stores its low word. |
| Recovery gate duration | Active-player update `0x4168c0`, called before contact in this main-loop path, decrements nonzero recovery byte once at `0x4168fa..905`. This is 128 update calls after an accepted hit, not 128 CLI batches, milliseconds, or a guarantee of immunity to every hazard. It does not heal HP. |
| Death transition | `0x419b03..0c` returns alive only when signed resulting HP >0. Otherwise `0x419b1a` clears **all** of byte P, requests effects, then `0x419b3e..45` calls event helper `0x421990(40)`. This path does not clamp HP to zero. Event-script internals and every other death source are outside this review. |
| Healing storage ceiling | Narrow corroboration `0x419c60..96`: a helper adds signed low-word argument to the same HP word, then caps against signed word P+`0x98` (`0x49e6d0`). No reachable recovery pickup, rest interaction or safe healing route was established. |

One easy misreading matters: at `0x41991b`, the damage helper executes
**`83 c8 02` (OR EAX,2)** followed by JNE, not AND. That branch always proceeds
for this original binary. The actual G &2 gate above belongs to the contact
caller; do not claim a second effective flag gate inside the damage helper,
and do not propose an emulator patch for the original's instruction choice.

The solid overlap helper returns side/top/bottom flags and can adjust player
position/velocity. The ordinary non-solid helper uses strict rectangle overlap
against the player's center ±`0x400`; equality at a boundary is excluded, and
N+`0x4c` selects which horizontal NPC extent is used. Neither sprite-center
distance nor a screenshot alone supplies a safe numerical spacing for all
branches. Exact encountered geometry and the `0x418c20` special solid helper
remain unqualified; the latter was identified as a target, not expanded.

## Minimal later ordinary-input strategy (proposed, untested)

The retained route already arrived at gun acquisition with HP 1. Its earlier
pillar attempts lost health; improving that approach is the first preservation
opportunity. Keep the known successful land approach as guidance, but do not
claim skipping its preceding attempts is equivalent. Check health after the
pillar and before the combat approach. Prefer retaining >1 HP; at HP 1, any
accepted +1 contact hit takes the inspected death branch. No safe heal is known.

At the later combat approach, stop **before** jumping beneath/into the nearby
enemy. Face it from a clear side with the player's feet on a safe surface;
use horizontal fire when aligned. If upward aim is necessary, keep lateral
separation from the enemy's descent. The prior Right+Z alignment followed by
Up+X reached one hit, but its next stationary Up+X/settle reached death: that
is route context, not proof which actor hit. Avoid committing to that same
close continuation merely because the enemy has one HP left.

Use a short **X press 1–2 batches, release X 1–2 batches**, then inspect health,
enemy position and the actual shot consequence before another pulse. These
are conservative proposed control chunks, not a calibrated firing period or
guaranteed shot: rely on the existing shot contract's trigger/count/expiry
gates. Retreat in small ordinary arrow steps toward visibly clear terrain as
the enemy closes; release Z after any necessary alignment jump. Do not idle
near contact just to wait out recovery: waiting does not replenish HP, and
damage can recur as the counter expires. Do not extend spacing beyond observed
weapon reach; level-1 shots are short lived under the existing contract.

If separately authorized, passive samples should copy P condition, signed HP,
recovery byte and x/y alongside current enemy position. A late bounded observer
at damage-helper entry can copy caller and damage, but entry alone still does
not prove subtraction: retain compatible pre/post HP and recovery observations
plus visible consequence. Relocate all absolute code/data VAs by the actual
EXE delta. No absent ordered tuple, reused NPC slot or static branch licenses
a damage-actor, execution-absence or emulator-blame claim.

## Checks and closure

`node scratch/runs/20261203-cavestory-original-player-contact-damage-static/inspect.cjs`
passed all 33 byte checks and both original hash checks. Evidence retains exact
Git identity, the own-note patch, referenced prior-note/readout identities,
publication receipts and artifact readbacks. No shared source/test edit, build,
emulator/browser/WASM execution, snapshot/replay/timing, Wine, Python, media
copy/download, Boat/API/key access, worker, deployment or rejected-action retry.
No runtime result is claimed. Disk observations stayed above 6 GB.
Box ID/state/expiry/create/delete/stop receipt are all null.

Explicit own-note commit and immediate strict-SSH pull/push precede sealing
`result.json` last. The board watcher is closed, ownership released, and this
single-task worker stops. Enemy defeat, exact damaging actor/batch and a tested
safe cadence/route remain unknown.

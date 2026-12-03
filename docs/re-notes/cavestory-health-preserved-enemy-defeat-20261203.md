# Cave Story: improved pillar health, later player-death blocker, 2026-12-03

**One fresh original run crossed the water pillar with 2 HP, earned the Polar
Star, and tested short fire pulses from the right. Health preservation failed
after the crossing; the later combat approach reached player death without an
established enemy hit, defeat or removal.** This is a route blocker, with no
demonstrated emulator defect and no source fix.

Evidence: `scratch/runs/20261203-cavestory-health-preserved-enemy-defeat/`.
Only this note changes in Git. Ordinary guest input and passive original-binary
observations serve Windows 98 emulator compatibility engineering.

Read CLAUDE, CLI/tracing/messages/build/agent-workflow and capture guidance,
the [contact-damage analysis](cavestory-original-player-contact-damage-static-20261203.md),
[prior death](cavestory-original-first-enemy-defeat-20261203.md),
[earned hit](cavestory-original-earned-enemy-hit-20261203.md),
[shot contract](cavestory-original-shot-hit-contract-static-20261203.md) and
the earned gunsmith/pillar route notes. No known healing route was assumed.

## Route and health observations

Opening controls and the retained earned route through batch 3763 were ordinary
input, with the initial 2700 step split into 2000+700. Samples read HP 3 at 3346,
then HP 2/recovery 29 at 3493 and HP 2/recovery 0 at 3763. The exact earlier
damage actor/batch is unknown.

Instead of the previous water-pillar attempts, Left 75 reached 3838, then
Right 51/Right+Z 65/release Z/Right 15/release/settle 1 reached 3970 in water,
still HP 2. That jump fell short. Left 110, then Left 85/release/settle 1
returned to higher land at 4166. Right 96/Right+Z 65/release Z/Right 15/
release/settle 1 crossed to **4343**. Personally inspected
`preserved-crossing.png` shows the player right of the pillar; the sample reads
HP **2**, recovery **0**, player x/y **274547/298512**.

The subsequent retained Right 100/settle 5, Right+Z 90/Right 100/settle 1
reached the door approach at **4639**, but HP was now **1**, recovery 0.
Thus the new crossing preserved an extra HP only through 4343; the next
296 batches lost it. No contact-helper observer was armed there, and no actor
or exact damage batch is assigned. This continuation was too large to preserve
the intended health margin. It supplies no emulator-defect evidence.

The known doorway/chest/dialogue controls then earned the gun at **6921**.
`earned-gun-6921.png` visibly shows the level-1 weapon HUD and projectile.
HP remained 1. Normal Left 50/settle 5, Down 8/settle 120 exited at 7104.

The return stopped at 7279 on the right, then Left+Z 45/settle 2 and Left 28/
settle 2 reached **7356**: player x/y **306347/311296**, HP 1/recovery 0;
NPC 185 sampled active, HP 2, x/y **270336/329216**. The player was on a higher
step, with substantial lateral separation but poor vertical shot alignment.
`fire-position.png` was personally inspected before firing.

Short X presses of two batches followed by release and two-batch inspections
were tested. A straight jump with Z held 18 batches, then released before
another pulse, did not establish a hit on either the lower hopping enemy or
the higher nearby bat. Further falling-position fire and a short rightward
retreat/left-facing pulse also failed to establish damage. The measured player
positions continued leftward across the attempted turn; no input-delivery or
physics defect is inferred from that observation. The retreat did not retain
the intended lateral margin.

At **7415**, player HP was 1 at **286965/320310**, while NPC 185 sampled
**281600/325036**. The final Left+X 2/release/Right 2 reached **7419**:
player HP **0**, condition **0**, x/y **287056/321845**. NPC 185 separately
sampled active `0x80`, HP **2**, x/y **281856/326381**; NPC 198 sampled active,
HP 1. `close-consequence.png` shows the close encounter with the HUD gone.
All six keys were released; 160 batches later, personally inspected
`final-blocker.png` shows the player absent, enemies visible and a dialogue
box opening. Its cropped text is not interpreted. HP 0/condition 0 and the
visible sequence establish player death; the exact cause/actor/batch remains
unproved. There was no gameplay restart or repeated prior Up+X 8 continuation.

## Passive evidence limits

Actual EXE relocation delta was zero. Correct player position fields are
P+`0x1c/0x20`; the initial 2700 sampler mistakenly labeled P+8/+12 as x/y.
That error was caught and corrected before navigation used position readings.
Its raw words remain in the transcript and are not player-position evidence.
HP/recovery/condition offsets were correct throughout.

The same seven maintained shot/hit/removal probes were armed at 7356.
Final ordered generation 1 contains **44/128 records, suppressed 0**:
five creation entries and 39 bullet-update entries, consistent with level 1,
bullet ID 4, limit 8 and damage 1. These prove observed shot creation/update,
not enemy damage. No damage/lethal/removal tuple was retained; this does not
prove absent execution. Parked active/HP samples do not establish continuous
slot lifetime or exclude reuse. Enemy hit, death, defeat and removal remain
unknown for this run. No guest memory edits, forced calls or progress patches.

## Build, evidence and closure

Ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed, followed
by maintained ordered-probe, control-session and source-only CLI input checks.
The lock was released before gameplay. Admission HEAD:
`6de1b0affe36dffa4587e9cdbf4f8fb82b77736f`.
Current canonical module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
2,624,624 bytes, 152 verified compiler inputs. A retained copy of this fresh
build prevented replacement during the run. Original Doukutsu.exe SHA-256:
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
All 435 media pins, runtime/source pins and actual CLI-mounted standard-input
inventory matched pre/post. These are identity observations, not actual-read
coverage. Git identity, relevant binary diff, owned new-source patches and
compiler facts provide recovery without source/media archives.

Qualified Node 24.18.1/libuv 1.52.1, weight-1 slot 2, cooperative execution,
800×600 viewport, 100000-block batches, seed 42, explicit 20 ms guest clock and
`WA_SKIP_EXE_COMPAT_PATCHES=1` were used. Finite bounds: action 1200 s,
ACK 30 s/long-step 120 s, independent quit 1300 s, CLI 1400 s, native 1460 s,
cleanup 1480 s, slot queue 1800 s, max step 2000 and route 14000 batches.
The 30 MB forecast required 6 GB free plus 300 MB headroom. Sampled disk guards
never triggered; minimum free space was **7031472128 bytes**, above 6 GB.

All **399 commands** match actual raw CLI ACKs. All keys balanced, final cleanup
batch **7580**, explicit `quitting: true`, stdin finish, both output EOFs and
CLI PID 3015685 close **0**, null signal are retained. Native build/game scopes
exit 0 with no leaks; outer scope closes 0. Recorded owned PIDs are absent or
non-running, watcher joined, slot independently acquired/released after closure.
No stale endpoint was contacted. Five selected named captures remain, with
original/crop hashes and pixel readbacks; removed navigation captures retain
their ledger identities. Run-specific validation passes. The global evidence
check has foreign historical errors; no global pass is claimed.

No browser, Boat box, replay/snapshot/imported save, timing, historical module,
download, Wine reference, worker, deployment or rejected-action retry occurred.
Box ID/state/expiry/create/delete/stop receipt are all null. Explicit own-note
commit and immediate strict-SSH pull/push precede the artifact readbacks and
`result.json`, written last. Ownership, processes and slots are released; STOP.

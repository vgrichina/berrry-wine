# Heroes III: defending battle resolved in defeat

Evidence: `scratch/runs/heroes3-defending-battle-resolution-20261206T033354/`.
This was rendering and ordinary guest input compatibility work for the original
Windows game inside the emulator. No workers or guest state writes were used.

ONE strict S6806 restore passed: full 512 MiB, **26 actual instances**, all
4,410 saved globals per instance, and 19 host parts. The predecessor's
`result.checkpoint.instances=26` agrees with actual META/GLOB; its prose note
incorrectly says 23 for S6806 (23 was the earlier S6026 instance count).
Expected state was derived from the actual checkpoint before transport;
no equality was weakened. The historical module remains
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`,
with matching historical facts referenced separately from current source,
compiler closure, Git identity and binary/new-file diffs.

The harmless fixture first exercised the exact read expression, read-only
`action:snapshot`, numeric keys 27/68/13/32, balanced left/right mouse,
normal save DONE and ordinary Quit. Exact absolute Node v24.18.1, its SHA,
native zstd, runtime/MIDI/compiler dependencies and `build-compile-wat.js`
were pinned before transport. Two weighted slots and readiness preceded
original request timing. Actual loads were checked against those pins.
Qualification gap: the final audit found that the dynamically required compiler
helper `tools/watx-facts.js` was omitted from those initial pins. Its late audit
does not retroactively meet the requested complete compiler preflight. No
compiler or build ran here; all actual runtime loads were covered. No repeat
restore was made to repair the evidence claim.

Observed route:

- Restored selected archer, one survivor; Orrin also had five pikemen.
  Opponents had 14 pikemen, 16 centaurs, seven griffins and war machines.
- S6816 hover explicitly displayed `Attack Centaurs`. S6826's hover at
  (652,431) instead displayed `Move Archer here`. The following balanced
  click moved the archer; it must not be described as an attack.
- S7029 reports centaurs doing 38 damage and killing four pikemen;
  S7129 reports griffins doing 31 damage and killing the last pikeman.
  The remaining archer was visibly selected. Shield hovers did not establish
  a fresh Defend tooltip. Ordinary numeric D/68 advanced combat; S7322
  showed war-machine activity, and S7442 reported the next round beginning.
- **S7502 battle result:** Gem `Victorious`, Orrin `Defeated`;
  `Your forces suffer a bitter defeat, and Orrin abandons your cause.`
  Battlefield casualties: attacker four centaurs; defender 12 pikemen and
  six archers. The underlying log reports 41 damage killing the archer.
- Only after reading that result, its checkmark at (583,543) was clicked
  normally. S7535 was a black transition. **S7615 returned to the adventure
  map with `You have been eliminated from the game!`** Empty hero lists,
  Month 1 / Week 1 / Day 7 and 24,500 gold were visible. No adventure action,
  End Turn, shipyard route, surrender or forced win was attempted.

A normal checkpoint preserving that actual elimination dialog reported DONE
at **S7616 before Quit**: `game/defending-combat-progress.wasnap`, 26,045,014
bytes, SHA-256
`c35eb9ce94101b9207d4774ea87b72e3591d71be775490dd22f4dd680aa0b20b`.
It is a useful outcome/recovery checkpoint, not continuing playable progress.
Offline verification checked all 23 chunks/trailer, full 512 MiB,
33 actual instances × 4,410 globals, 19 host parts and the exact fingerprint.
`checkpoint-resume-recipe.json` retains exact recovery args. No second live
restore was attempted.

810 original advances including the save, four observation hovers, three
gameplay choices (move, D, result dismissal), and save/Quit stayed within
the limits. All 446 raw sends and 192 immutable requests had matching replies;
each command allowed at most five TOTAL advances. No UNKNOWN, resend, stale
contact, WARP, full dump, module/media copy or box occurred. Both runtimes
quit normally with exit zero and both output EOFs; all six owned runtime
PIDs disappeared, and both slots were released. Minimum sampled free home
space was 2,918,191,104 bytes. Box ID/state/expiry/stop receipt are null.
No maintained code changed; no build was required.

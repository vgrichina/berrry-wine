# LF2 Node24 strict restore and bounded player combat

Run: `scratch/runs/lf2-node24-player-combat-progression-20261206T013935/`.
This is Windows98 guest input/rendering compatibility engineering, with no
real input capture, guest patches, roster substitution or Wine reference.

The sole original restores normal S4755, P3 Rudolf versus Computer Deep on
Difficult. Personally inspected `restored.png` shows Rudolf left of the
airborne opponent, facing right. One balanced Enter13 attack (hold3, release2
batches) produces a star at Deep's head, red contact effect and recoil.
At row64, the bright-red CPU span is x80..203 (124 pixels) before and
x80..197 (118 pixels) at4760. This reproduces the retained checkpoint's
earlier player strike; it does not establish an additional strike beyond that
earlier4760 observation. Later captures show CPU spans119,120,121 and finally
122 pixels, with no further decrease. These are rendered pixels, not guest HP;
numeric HP remains null.

Exactly12 balanced ordinary choices comprise eight attacks (one with Left)
and four movement/turn choices. Each follows personally inspected opponent
position or player recovery. Deep autonomously attacks and knocks Rudolf down
several times. After the last attack at4844, only neutral steps are sent.
The total advance budget, including attack/movement batches, is exactly200:
the run ends at4955. P3's bright-red bar is empty from4949 through4955, with
Rudolf lying down and Deep standing nearby. No Summary, winner or round result
appears within the bound; an empty rendered bar alone is not a verified loss.
The ordinary Quit command then succeeds, child/native exit0, both EOFs.
There is no attack into a menu, UNKNOWN, resend, stale endpoint or second
original/restore. Further player damage and a round result remain unverified.

Before transport, the reused atomic controller regression passes1600 scans
over eight partial and eight complete-but-uncommitted writes, duplicate
publication/consumption, concurrent publisher and simulated UNKNOWN controls.
The harmless numeric39/balanced mouse fixture proves consumption and dispatch,
then ordinarily quits. A separate harmless fixture restore compares all512MiB,
4411 saved globals against4412 live globals, with wrapper depth0; changed
saved-value, depth and extra-global negatives fail. It also ordinarily quits.
No WARP is recorded for either fixture or original.

Absolute Node24.18.1 is selected for launchers and children. Its executable SHA,
version and native zstd availability are recorded before transport. The runtime
closure pins392 files, including MIDI helpers, matching facts/compiler stages
and all153 compiler inputs; all145 actually loaded unique JS/JSON files match.
Postflight has no source or input drift. The sole original's full512MiB hash,
all4411 saved values, live4412/depth0, one instance and19 host-part identities
pass strict S4755 checks. Production restore retains fingerprint/schema/digest
checks. The module and snapshot hashes remain respectively
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801` and
`f88e9233518a7d51dde83391f75df59589cdf4699162723ac49d891cdd073f06`.

`resume-exact.json`, source/input pins and binary diffs provide recovery from
Git bff62d088 plus the retained non-Git inputs; no module or media copies are
made. The existing complete9.6s WARP and canonical0ed recording are untouched.
No new useful normal checkpoint is saved. All nine recorded runtime/launcher
PIDs are absent; owned slot1 is released. Minimum sampled home free space is
4,255,145,984 bytes. The original native scope lasts about256 seconds, below
600. No maintained emulator fix, build, benchmark, worker, box or deployment
is claimed. Box ID/state/expiry/stop receipt are null. The compact result is
written last after cleanup and publication.

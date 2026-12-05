# Pharaoh food supply: retained-save compatibility preparation, 2026-12-05

Evidence: `scratch/runs/pharaoh-food-supply-20261205T003731/`.

Food delivery and further household evolution remain **unobserved**. Read-only
inventory found no retained Pharaoh save compatible with the current host.
No guest was admitted, ordinary food input sent, new checkpoint saved or normal
restore executed. This is a preparation outcome, not a gameplay success.

The requested current qualified historical capsule remains
`scratch/perf-suite/pharaoh_demo/working-well-current/pharaoh_demo/` at
**S8811**, saved December 2 at 22:04 UTC. Its snapshot SHA-256 is
`fe0e9fa2f9b198e3159f60010b3554ee198a60a27e4d53c86095a37dcc156403`;
its retained snapshot module SHA-256 is
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
The production WASNAP reader verified all chunk hashes and trailer digests.
Its module layout stamp is **b4dcd0a277a29ac5**, while the current host mirror
and current built module have **fdcc71c454050a29**. Its saved VFS part is
**v1**, while `lib/snapshot/vfs-part.js` registers **v2**. These reproduce
the predecessor's offline incompatibility findings. No checks were bypassed,
snapshot bytes migrated, historical host substituted or guest patched.

The search covered Pharaoh paths in `scratch/runs/` and
`scratch/perf-suite/pharaoh_demo/`. It found four containers, all hash-valid:
Q8798, S8873, ordinary-end S8923 and the qualified S8811. The higher-numbered
S8873/S8923 captures were saved earlier on December 2 (13:59 UTC) and also
carry VFS v1; they provide no current-host continuation route. Complete
metadata, exact paths, sizes and hashes are retained in `inventory.json`.
All 308 distinct original media paths were present and hashed in place;
manifest file sizes matched. No download or media copy was needed.

The useful historical state remains the ordinary constructed Well and Large
hut requiring food from a local bazaar, as described in
[the prior progression note](pharaoh-food-evolution-20261204.md). That state
was not re-observed here. Recover its matching historical source/module using
the unchanged capsule's `recovery.json`, Git commit and compressed patches;
do not load it into the current host. A future gameplay task needs either a
qualified compatible city save or an explicitly scoped fresh opening or
historical-host recovery. This task did not replace any input, so no archive
or removal was appropriate; current and open-comparison evidence stays intact.

This work concerns Windows 98 emulator compatibility using original game
controls. There were no guest memory writes, cheats, disassembly, Wine,
WARP, CPU measurements, workers or production code changes. No build or
runtime-test success is claimed. The batch reservation was honored without
the obsolete ordinary-progress budget lock. No emulator slots, game process
groups or endpoints were opened; native guest supervision was therefore
unneeded. Owned evidence remains below the 100 MB ceiling and discrete
free-disk samples exceeded the 6,000,000,000-byte floor. These samples do not
prove a continuous disk floor. All retained capsule file hashes were checked
again at closeout. Exact inspection Git/source patch and tooling pins are
retained with the evidence. Box ID, state, expiry and stop receipt are null.

# Two-game census reserve refusal — 2026-12-02

T-cdda2617: **zero trials; zero accepted repetitions of the intended 20
sampled captures.** The single finite preflight refused before allocation.
No CPU-weighted cross-game census progress or ranking was obtained. Both the
two-game cohort and whole suite remain incomplete. Evidence is in
`scratch/runs/20261202-census-clean-two-game-cohort/`.

At **18:45:00.828Z**, actual available space on `/home/user` was
**1,499,426,816 bytes**, already **573,184 bytes below** the owner's
1,500,000,000-byte floor. This is an observed floor breach on the shared
filesystem, not a claim that this worker maintained the floor. No remote
allocation, transfer, compression, cleanup or repeated disk polling followed.
Only small refusal documentation and receipts were retained.

The previously completed compact measurement is 3,258,332 bytes for one
original Pharaoh SM sampled trial (unique-member aggregate xz, 32-MiB
dictionary). Five such profiles budget 16,291,660 bytes. Adding the task's
2,000,000-byte metadata allowance and a 4,096-byte write cushion above the
floor requires exactly **1,518,295,756 available bytes**: a preflight
shortfall of **18,868,940 bytes**. This is only a conservative five-SM-profile
planning threshold. It is neither the exact future cohort size nor a
compression lower bound. The complete two-game/two-engine cohort, matched
controls and current WARPCE archive size remain unmeasured; satisfying this
threshold alone would not establish their fit. Even the hard floor failed,
so no fresh profile was admitted to determine those sizes.

The intended unchanged originals were Pharaoh recipe
`61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2`, module
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`, and
Heroes III modern start recipe
`bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0`, module
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
Recipe hashes were read back locally; module identities above reference the
retained original qualifications, not new runtime admission. No rejected
GetCaps module was executed or copied.

The original [SM163 proof](sm-original-profile-20261202.md),
[compact-input support](census-compact-input-20261202.md), and
[streamed retention report](census-streamed-cohort-20261202.md) were read.
The requested `census-retention-transfer-20261202.md` does not exist in this
checkout; its actual retained `20261202-census-retention-transfer/result.json`
and maintained transfer implementation were inspected instead. The packer
and bounded verified-transfer support are already published; no new defect
was reproduced or tool repair assigned. Existing archives and capsules were
preserved without extracted duplicates, module/media copies or recompression.

There are no new actual engine/tier identities, BOTH-full endpoint observers,
CPU samples, whole user+system denominators, medians or overhead controls.
The prior SM163 optimized qualification is not counted as a repetition here.
UNKNOWN attribution is unavailable rather than zero. No V8 attribution is
substituted for SM. `corpus-hotpaths.md` remains unchanged and its withdrawn
rankings remain withdrawn.

The run pins the read inputs and maintained helper hashes to its exact Git
HEAD, records the single reserve calculation, and checks their readback and
absence of runtime artifacts. This documentation-only change requires no
emulator build; no code was changed. No game/CPU timing ran on the ops box.
Box ID, state, creation, expiry, watchdog, STOP receipt and deletion are all
**null**. No box existed to stop, fetch from or archive. No credentials were
read, old endpoints contacted, agents launched or public deployment made.
No automatic-review rejection occurred. Evidence is sealed with `result.json`
last, ownership is released, and this single-task worker stops.

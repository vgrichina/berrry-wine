# Warcraft III Save/export/Stop ordering, 13 December 2026

Run `warcraft3-banner-checkpoint-save-export-order-20261213T5004` repairs and
finitely tests the actual run-only receiver's Save/export/Stop sequence.
**The original does not produce a completed new export or advance the upriver
banner checkpoint.** It restores unchanged4940, resolves the camp with all four
units alive and learns Chain Lightning. The early new `camp5004` save stays
visibly Saving until the fixed guard. Only4940 remains a verified retained
restore input. There is no new save restore claim or established emulator cause.

This is emulated Windows game/VFS/input compatibility engineering. No production
code changes. In particular,4988's visibly completed save is not reclassified
as a stall: its failure was Stop before export. All frozen actions, including
4840, the entire4896 batch and the newly recorded5008 cleanup rejection, remain
untouched.

## Actual helper and finite tests

`browser.cjs` dispatches `save-export` through `save-live.cjs` and exported
`save-sequence.cjs`: ordinary F10 → Save Game → new name → Save; observe Saving;
await its visible disappearance and three stable samples of the exact expected
file metadata; export those selected files while live; compute page-copy
SHA-256; preserve bytes on the host; reread and verify host length/hash; only
then Stop or resume. Export needs no later manual/model review. The exact
selected paths are `c:\save\profile1\camp5004.w3z`,
`c:\save\profile1\campaigns.w3p` and `c:\save\profile1\campaigns.w3v`.
There is no broad VFS enumeration, memory dump, save decoding/editing or
candidate save write. The ordinary save name must be new.

Six finite mocks cover export-before-Stop, export-and-resume, held Saving,
cancellation, export failure and held export. An integration simulation invokes
the actual live-helper callbacks, including ordinary UI, selected VFS reads,
hashing, host-copy reread and Stop. These pass before original launch. Visual
positive/negative controls use4988's Saving/completed frames; the matcher also
recognizes the current Saving panel. During the original, observed UI latency
leads to increasing menu/dialog settle waits to4seconds; actual integration
is rerun successfully before first Save. The ordering body is unchanged.
Cancellation/deadline/failure releases held input and invokes the proven
exactly-once Stop/cleanup routine. All waits share the primary deadline, with
Stop beginning25seconds before it. This original exercises held-Saving closure;
successful live export is simulation-tested only in5004.

## Original outcome and limits

The exact three4940 files are length/hash checked, copied unchanged and imported
at their exact guest paths into a fresh private VFS. Ordinary Single Player →
Load Saved Game → `prophet4940scout` → Load Game → Space restores the scout road.
The village camera is used only to select three grunts. Two Shift-clicks on the
hero icon do not visibly add Thrall; no causal emulator defect is claimed.
Returning the camera through the revealed scout minimap and Shift-clicking
Thrall's visible world unit produces four portraits. Control+1 assigns them;
one revealed scout-minimap right-click rallies them directly there, avoiding
4988's village-camera movement detour.

Current-frame right-click orders follow the visible road. Automatic group
combat resolves the camp; no attack-move or cast is issued. F12 explicitly says
“Good job” and confirms the level gain. Thrall reaches Level2,550/550HP and
330/330mana, all four alive; individual grunt HP is uninspected. Ordinary Hero
Abilities UI learns Chain Lightning; the retained Save-menu capture shows its
Level1 tooltip and120mana cost. No river, potion, waterfall, next banner,
quest completion or mission completion is reached here.

Command059 starts `camp5004` at10:58:18.341UTC,527.284seconds before primary
deadline, satisfying the two-minute lead. The live helper observes Saving and
an expected new entry of1,880,005bytes. Its length/attributes become stable,
but Saving remains visible through the final reviewed capture and guard.
**This is metadata only, not retained usable save bytes; no completed export
exists.** Stable length alone does not satisfy the helper. The reason for the
incomplete visible Save is unknown; no emulator repair is inferred.

The separate shell waiting for command059 exits143 with unknown cause. The
detached receiver/native/browser stays live and continues the already-issued
sequence, independently documented by timestamped samples. No retry, second
original or contact with closed endpoints occurs.

The one original starts10:47:05.625, with fixed primary deadline11:07:05.625 and
cleanup reserve through11:07:45.625. The helper guard fires11:06:40.717; normal
Stop closes at11:06:41.389. Native1 records `cancel/deadline`, with null signal
and termination cause, `leaked:false`. Stop acknowledges runtime/render
retirement, render completion, null instance/memory and closed audio; no memory
pin or forced retirement. Browser/server/profile cleanup succeeds. All24 tracked
runtime PIDs are absent; final evidence also checks receiver and finite watcher.
Discovery is sampled. Minimum sampled free disk is8,036,327,424bytes. Box
ID/state/expiry/create/delete/stop receipt are all null.

Launch Git `c49d1e2c0d7a5156140384ee30cc5624c3f74099`, canonical module SHA-256
`7691bd679da7a641b94eda09d9fcc8cd2493c83c11f65f42c275a6602128e3e2`:
160 source inputs, compiler/build fingerprints,393 served JS/HTML responses,
12 original media pins and registered manifest verified against launch
provenance. Node24.18.1, Chrome151/SwiftShader, defaultViewport:null,
Worker512MiB/expanded cache and ordinary audio/clock/CPU/backend defaults.
Live audio quality unverified; LoadPE caller gate passes; no new PE test.
Documentation publication with ignored run-only helpers: no fresh production
build, reversion, production fix or postfix original applies; CI unverified.
Evidence retains commands, helper recovery patches, selected named captures,
exact unchanged inputs/module and closure receipts, result.json last. No host
snapshot/WARP/perf/Boat/Wine reference/private-unit or hidden-map inspection/
guest memory write/asset-config patch/forced clock-RAM is used.

# Elasto Mania early-brake return: admission refused, 2026-12-02

**No new ride occurred.** The early-brake/short-clockwise correction remains
untested and flower completion remains unproved. Evidence:
`scratch/runs/20261202-elasto-early-brake-return/`.

The single admission check at **18:24:51.368 UTC** found **1,493,295,104
bytes** available on `/home`: already **6,704,896 bytes below** the owner's
1,500,000,000-byte hard floor. Required admission was **1,504,703,893 bytes**,
a shortfall of **11,408,789 bytes**. This was not the predecessor's arbitrary
1.52 GB guard or 12 MB workspace reservation. The measured current workspace
was one 3,497,802-byte facts temporary, 26,091 bytes for the two current build
metadata files, 1,000,000 bytes conservative workspace slack, and at most
180,000 bytes selected evidence. Existing allocated modules and combined WAT
were excluded from new workspace: the maintained tooling avoids unchanged
module/combined writes. This reserve still did not fit.

I read CLAUDE/current AGENTS, TODOS Dashboard requests, linked build/CLI/tools/
workflow guidance, `elasto-mania.md`, `elasto-first-flower-20261202.md`,
`elasto-apple-flower-return-20261202.md`,
`elasto-controlled-return-20261202.md`, and original `Elma/Readme.txt`.
Only this note and its ignored run folder were claimed. Concat's successful
fullbuild release was read before taking `wine-build.lock`; stable tools were
requested on the board. The lock covered the admission check only and was
released when the launcher exited 75. Caesar and the next build owner were
notified that the reservation was released. The board watcher was terminated
and joined. No resource polling, admission retry, cleanup of foreign files,
build, native supervision, emulator slot, controller or game followed.
The fresh fullbuild and one-ride requirements are therefore **not satisfied**.

## Intended ordinary route, not a tested correction

This is original-game compatibility engineering for the Windows 98 WebAssembly
emulator. Emulated controls operate only the guest game. The original manual
specifies Up rear-wheel acceleration, Down blocking both wheels, Right
clockwise rotation, Left anticlockwise rotation and Space direction reversal.
Food disappears on wheel/helmet contact; the flower completes a level only
when all food has been collected.

The intended single Warm Up ride would reproduce the predecessor's ordinary
menu route, outbound apple collection and braked upright landing, then release
Up and brake while supported before the return crest. Down would be released
before descending, replacing the failed late downhill wheel lock and crest
Left input with a one- or two-batch Right pulse followed by observation.
No fixed safe batch schedule or successful route is claimed.

I personally inspected three **historical**, existing PNGs from
`20261202-elasto-apple-flower-return`: `04-apple.png` shows the bike at the
wall with the apple gone; `11-ridge-crest.png` shows the left-facing bike
with front wheel raised, rear wheel near the crest and a trough toward the
tree; `17-outcome.png` explicitly says **You Failed to Finish!** They were
referenced and hashed without copying them. They are not captures from this
task and do not test the proposed correction. No new apple, flower, failed
position or completion response was generated. Failed riding in the earlier
run does not establish an emulator defect.

## Validation and immutable identities

The maintained control-session focused test passed, including framing,
serialization, exit/signal and spawn-failure handling. A read-only maintained
`tools/watx-facts.js::verifyBuildProvenance` check passed for the existing
canonical module and all **152** compiler inputs. Module:
`build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
2,624,624 bytes. Facts are referenced at `build/watx-facts.json` with their
observed digest in evidence. Neither was copied. This is static validation,
not a fresh build or runtime qualification.

All **513** original media paths match the predecessor's retained inventory
before and after preparation. In particular `state.dat` remains
`d9fc672ccf9a00c9b5270a991d6facbcc8d53825002631abe5a02c6e34128f30`;
EXE remains
`348d1f3480c001956493f67f159d815bbe5bc51d8a16f8805cc2052039c1c44d`;
resource remains
`87a24b8f9e56066b418e78c80e30561235118dbf20344089e94bad1bfea50146`.
Original media were read only. Existing canonical Elasto perf recipes and
files are unchanged. Git HEAD plus relevant compressed binary/new-file
patches record preparation identity while preserving foreign WIP; no source
tree, module, facts or media copy was created. No runtime source was changed.

Small logs, arithmetic checks, media/canonical comparisons, historical pins,
artifact containment/readbacks and publication evidence are retained below
180,000 bytes; `result.json` is written last. Only this note is committed and
published using explicit paths and immediate strict pull/push.

There were zero guest requests, held keys, post-terminal contacts or rides.
No cheats, memory changes, foreign saves, GetCaps variant, snapshot, WARP,
new PREPARATION recipe, performance/FPS/CPU claim, inherited timing promotion,
browser, download, Boat box, worker, Wine reference, deployment or automatic
review rejection occurred. Box ID/state/expiry/create/delete/stop receipt are
all null. Ownership is released and this single task stops after publication.

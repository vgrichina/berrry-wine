# BG2 recruited-party continuation, 2026-12-04

The retained recruited-party checkpoint restores ordinarily on its exact
module and host inputs. The three-member party approached Jaheira, completed
her original conversation, and received the journal objective **Find a way to
release Jaheira from her cell**. A new authentic quicksave reloads through the
normal Load Game menu; its journal still contains that objective and Minsc
remains the third party member. No combat, area transition, or map progress
is inferred from movement.

Evidence: `scratch/runs/20261204-bg2-party-progress/`.
Guest input and read-only inspection implement Windows 98 emulator
compatibility for the original game. No guest patch, forced game call, cheat,
production emulator change, or opening replay was used.

## Recovery and concrete interaction

[The recruitment run](bg2-minsc-recruitment-20261204.md), published in
3c4c1e0f5, established recruitment6398, independent Minsc movement6878 and the
seven-file three-member quicksave. Its separate6.1GB capture queue never
started a controller or guest. That closed queue and all its endpoints remain
untouched.

Offline inspection verified all845 actual runtime-input hashes and all645
original media hashes. The retained canonical module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
its exact snapshot twin is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
The7209 container has19 host parts and six cooperative/main instances. Its
MEMM header represents131072×4096 =536870912 decoded bytes, exactly512MiB;
25709 is the count of stored nonzero4KiB pages. This uses one global weighted
emulator slot.

The supported restore preserved800×600, batch100000, explicit batch clock
and10ms tick, the original six autosave mount paths, and host schema
`e3e00e329920801b`. No admission override was used. The initial restored PNG
is byte-identical to the predecessor's recruited-checkpoint.png, SHA256
`8aa654ec42d98f77a37da8402f91c6aee9581c979f262a2a8359f44b19335896`.
An immediate7209 save/load round trip separately matched every decoded
non-META chunk, including full memory, all six instances' globals and all
host data. `validation/roundtrip-proof.json` retains each chunk's digest.

Ordinary0 selected all three party members. Two reviewed floor destinations
moved them north; Jaheira's conversation appeared at7990. Response1 asked
her to refresh the hero's memory. Each subsequent Continue was reviewed;
response2 accepted rescue and asked about the magical cage. At9190 End Dialog
reported the new journal objective. The following westward movement is only
party positioning in AR0602, not a claimed escape or map transition.

Q produced a new seven-file guest quicksave. Read-only VFS extraction retained
its original bytes in `guest-save/000000001-quick-save/`. GAMEV2.0 reports
partyCount3: hero at3736,2586, Imoen3800,2586, Minsc3736,2634, all in AR0602.
The game time is127 versus104 in the predecessor's quicksave. Original
Options → Load Game → confirmation → Quick-Save Load restored this save.
The reviewed11731 scene retains the three portraits and positions; journal
at11801 explicitly shows the Jaheira quest and its magical-lock/key text.
This verifies actual guest save persistence, not just exported-file presence.

The new emulator checkpoint `ordinary/progress.wasnap` is at10531.
Maintained `tools/snapshot-verify.js` continued it, saved10532, compared
10562 after ordinary restore, and required save(load(S)) == S for every
non-META chunk. PASS: full memory `e4f454fd:c6cbba8c`,4332 guest-caused
import crossings with digest `b589b811:f3851072`, every host-part digest,
and identical PNG. A/C/R each exited0. Superseded verifier snapshots were
removed only after decoded equivalence, SHA/size recording and recovery
commands were retained;10531 and the authentic guest save remain.

## New representative capsule

The new strict capsule is retained separately at
`scratch/perf-suite/baldurs_gate2_demo/party-progress-20261204/baldurs_gate2_demo/`.
It restores7209 and records ordinary party selection, positioning and the
start of Jaheira's conversation through8003. The actual original guest clock
is86851..96851: **10000ms**, with298 presentation events. All six instances
appear in both original boundary ledgers; the five cooperative instances
correctly contribute zero presentation events. This is representative party
interaction, not a combat benchmark.

Strict replay passed full512MiB memory at both endpoints, all332642 export
and115628 import crossings, and4411 raw mutable globals on each of six
instances at BOTH endpoints. The final hash is1364000148:50015503. A changed
global-word negative control is refused. No loose mismatch, settings override,
flush or reduced-memory comparison is used. Original END sparse records and
page hashes reconstruct and validate the entire original memory. The maintained
suite loaded the recipe and independently projected its pinned original WARP,
clock/presentation ledger and all-instance receipts: PASS. Replay timing was
disabled; no CPU measurement, ranking or benchmark box was made.

The first distinct new7209..8209 capture passed those correctness checks but
had actual86851..99651 =12800ms and383 presentation events. Its unchanged
producer correctly refused the strict duration requirement. That closed scope
and its honest refusal remain retained. Read-only inspection of its original
clock crossings selected8003 for the distinct bounded capture above; only the
end boundary changed. No closed endpoint was contacted again.

## Resource and source provenance

This assignment explicitly authorized a distinct4GB-floor scope; the old
closed6.1GB queue was not edited or reopened. Admission reserved1.4GB corpus
output,400MB peer forecasts and180MB ordinary/400MB capture output: thresholds
5.98GB/6.2GB. Native supervision used a4.1GB guard, finite admission/action/
cleanup deadlines, detached file stdio and one weighted global emulator flock.
Every original guest/controller received normal quit acknowledgement and both
stdio EOFs. All native scopes closed without leaked children; the first
validation scope exited1 specifically for its truthful12800ms duration refusal.
The successful strict capture and its validation exited0. No box was created
(box ID/state/expiry/stop receipt are all null).

All845 predecessor runtime inputs and645 media matched at admission. A peer
subsequently published the streaming snapshot writer in32ea2930ce9a71fc9d5eda8c68ecfbed2526db82;
only `lib/snapshot/format.js` changed among actual capture inputs. Its reader
preserved the original7209 container admission/schema and all runtime proofs.
`host-source-drift.json` pins both actual read versions. Canonical build source
is974d1273a6b8f29b5e11ed3366db8fed5f1b3e22 plus the predecessor's binary diff
and new-file patch; `tested-source.patch.gz` additionally records the exact
committed host-format delta used by the final capture. The retained1ed327e
binary was not claimed to be built from today's shared tree. Frozen corpus
recipes and original focused assertions remain unchanged. This publication
changes documentation only; recovery, raw evidence, closure receipts and
checksummed recipe assets are retained under the run and capsule directories.

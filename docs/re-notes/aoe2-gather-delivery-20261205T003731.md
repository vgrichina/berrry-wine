# AoE II ordinary gather/delivery attempt, 2026-12-05

**No gathering, delivery or stock increase occurred.** A fresh ordinary run
restored the completed-production save at 2201, selected an idle villager with
Period, and attempted an ordinary right-button order on a visible tree. The
guest displayed the wood-gathering tooltip, but the original right DOWN/UP
remained host-owned through the new diagnostic save at 2701. Wood remained
200, food 150, gold 100, stone 200 and population 5/5. This is emulator input
compatibility engineering for the unmodified Windows 98 Trial; no cheats,
private guest patches or Wine reference runs were used.

Evidence: `scratch/runs/aoe2-gather-delivery-20261205T003731/`.
The named `selected.png`, `response.png`, `final.png` and `restored.png` were
personally viewed. This task follows the [public input contract audit](aoe2-public-input-contract-20261205.md)
and [native hover evidence](aoe2-native-hover-delivery-20261204.md).

## Actual input and guest response

The retained module is SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The SHA-verifying container reader reports 512 MiB decoded memory, one
instance and 19 host parts. All 96 original media pins pass. Normal restore
accepts the module and configuration without overrides. Browser contain
correction `adecc99` is published; its coordinate conversion does not govern
these CLI canvas events.

`ordinary-command.json` pins the exact command and native supervision:
50,000 blocks/batch, 100 guest ms/batch, repaint every 10, entropy seed 42,
calendar 946684800000. Period DOWN/UP at 2220/2222 selects a villager.
Canvas MOVE (175,130) at 2255 targets the visible tree; right DOWN/UP at
2270/2290 target the same point. Captures bracket the action at 2250, 2400
and 2700. The guest shows “Right-click to gather wood” at the intended tree.
There is no observed walking, chopping, carrying or delivery.

The saved renderer contains exact messages `0x204` and `0x205`, HWND
65551, lParam 13631768, native point (280,208). The originating move remains
pending=true, polled=false, nativePump=true, generation 15, with the same
visible saved window. In the bounded 2250–2320 API trace, all 36 unfiltered
removing PeekMessage calls return messages: 32 timers, one MOVE, two
NCHITTEST and one SETCURSOR. There are zero right-button dispatches in that
trace window. The final queued edges establish that neither edge has been
delivered by the saved boundary. `input-analysis.json` retains the decoded
emulator state and trace counts; no guest player structure was read.

The causal blocker remains host coordinate-button admission waiting for a
native empty-pump acknowledgement. This run adds an actual ordinary right
order after keyboard villager selection; it does not supply the missing
public consumer-completion contract. The preserved counterexample has equal
public calls and callback returns but different authoritative consumer work.
A timeout, timer count, cursor sample or callback-return release would not
preserve that control. No narrow safe emulator repair was demonstrated, so
no production code or original test assertion was changed, and no new full
build or regression execution is claimed.

## Save, restore and retention

`attempt.wasnap` is a **blocked-input diagnostic**, not ordinary gathering
progress. It saved exactly at 2701, 34,495,196 bytes, SHA-256
`19068a8d146ebbfae8cf87f0930d8ba2abc206fceeb685199b5d011dee80db43`.
The separate small normal restore loaded all 19 parts and ran six more
batches to 2707. Its reviewed native 1024×768 frame still shows the selected
villager, tree tooltip and unchanged stocks. Scheduled captures are 640×480;
no cross-size PNG equality, memory/crossing equivalence or semantic input
completion is claimed. Both runtime scopes exit 0 with leaked=false.

Recover with the retained module and common settings above, replacing the
snapshot-load argument with this run's `attempt.wasnap`; `run.cjs restore`
and `restore-command.json` retain the exact normal restore. Source provenance
includes the base commit, relevant binary diff, source pins and four known
host-manifest drifts (browser input, snapshot format/process-tree and VFS
persistence). This is a shared dirty checkout using a retained module, not a
clean current-HEAD runtime. Current qualified production capsule and all
prior pinned inputs remain untouched. No input was replaced or archived.

## Resource closure

The whole-batch reservation assigns 100,000,000 bytes to this task; retained
task evidence is below 40 MB. No obsolete ordinary-budget lock was used.
Each scope acquired one weighted global emulator slot before starting its
guest, with a finite 300-second admission and 180-second runtime limit under
`tools/native-supervise.cjs`. Both native disk guards sampled above
9,014,452,224 bytes, with no 6 GB guard trigger; these are sampled observations,
not a continuous free-space proof. Both process groups and slot holders are
closed. No endpoint, worker, WARP or CPU measurement was created. Boat box
ID/state/expiry/stop receipt are all null. Ownership and the finite board
watcher are released before `result.json` is written last.

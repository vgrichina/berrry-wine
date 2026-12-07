# Caesar III: proven sidebar selection, accepted Prefecture and active service

Run `caesar3-sidebar-construction-state-cause-20261207T0944` achieved the gameplay goal using ordinary guest input. Security category 11 selected Prefecture construction tool 55. A green footprint beside the road accepted placement: treasury **1975 → 1955**, new building record **4**, type **55**, tile **(22,30)**. The later original UI reports **“Our prefect is out patrolling”**, **3 Employees (6 needed)**. Population remains **7**. The first save contains the newly placed record (state 3); the later save contains the active record (state 1). No emulator source defect or source fix is claimed.

This was Windows 98 emulator compatibility engineering through read-only original-game inspection and ordinary guest input. No forced guest calls, guest memory writes, Wine, Python, spawning workers, source-tree copies, WARP/profile/benchmark capture or Boat boxes were used. Protected LF20320/UT work, rejected actions **and parts**, foreign WIP and previous failure records were untouched.

The evidence directory is `scratch/runs/caesar3-sidebar-construction-state-cause-20261207T0944/`. Paths below are relative to it. Only this uniquely named note is committed; ignored evidence is recovered using the retained recipes and patches.

## Checkpoint and exact runtime

The intact preferred 0620/native-v3 S6012 checkpoint remains unchanged: SHA256 `5af0cbf65e3b2c5b96d8ed93acb004934640571790289309a5fd35ef2305e911`, population 14, two tents and Well. For this bounded investigation I chose the separately authorized **0660/native-v4/original-first-milestone.wasnap, S10053**, 10,654,053 bytes, SHA256 `8a659be181627d5c7b20aebd84bef4148f5eed34ca7c23bd8bdd508102463f94`. It retains one live seven-person Large Tent and Well, already exposes Prefecture, and starts with idle tool 0 and no modal. Reaching the first-fire unlock again from S6012 would consume the limited advance allowance. No later zero-population save was used.

`checkpoint-inspection.json` independently reads both sparse snapshots offline. `native-v2/original-restore-qualified.json` proves **all 512 MiB, both instances × 4417 globals, and all 19 native canonical host digests** equal the chosen S10053 save before the first STEP. Saved bytes and metadata were not edited.

Runtime is immutable Git `8608516c04b0bc394c9ad661ff84eb1bd0bc41a3` plus retained 0600 `source.diff.gz`, `runtime-new-files.patch.gz` and 0620/native-v2 `dependency-additions.patch.gz`. Module SHA256 is `e16b50ee4e20e58d9c4d792d97ba0243bbd41f91aa4a7066925ca58266cff9e2` (2,646,292 bytes); matching facts SHA256 `fab439c4c5f51791ffb317c80b81512c94efc02907b5f99032e6072667ee89ee`. Absolute Node24 is `/opt/actions-runner/externals/node24/bin/node`. `native-v2/recipe.json` pins all these inputs. Parent and both Workers receive verified fixed source bytes in memory, including the runner; shared perf0928 runner WIP is not loaded or edited. All 114 media pins were checked; original c3.exe SHA256 `d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.

## Original contract and observed cause

`static-ranges.json`, `static-excerpts.txt` and `static-pause-and-sampled-edge.txt` retain bounded read-only original executable excerpts. Addresses are original PE virtual addresses, image base 0x400000:

- Category handler **0x405df2** enters mode 6, copies the category to `[0x865cdc]`, and computes visible menu count/position.
- Item handler **0x405e84..0x405fcf** checks pointer `[0x57ebac]/[0x57eb04]` against signed-word rectangles at `0x50bc68 + 28*i`, offset by `[0x528ff4]-258` and `[0x865cd8]+110`. It requires sampled left-press byte `[0x580e14]`, then selects the row and calls the construction selection path. The sampled byte is an edge, not the held-button state.
- Selection at **0x407f19..0x407f37** obtains the tool from `0x514614 + 120*(category-1) + 4*selectedRow`, storing `[0x8689f8]`. **0x4081ea** commits map construction mode 1.

The live Security button was **(680,422)**. It exposed category **11**, mode **6**, one Prefecture row bounded **x340..596, y432..452**, priced **20 Dn**. Clicking **(420,441)** entered mode **1**, selected row value **4**, and construction tool **55**. This proves actual guest consumption and tool state beyond transport/hover evidence.

A hover at **(410,505)** showed a **red** footprint on the road. At **(440,520)** the neighboring frontage showed a **green** Prefecture ghost (`original-05-neighboring-frontage.png`). Ordinary left click there created record 4 and deducted 20 Dn (`original-06-prefecture-purchased.png`); selected map index was **14825**, placement fields y30/x22. Ordinary right click cancelled the tool. After bounded continuation, a right click on the building opened its information panel (`original-07-prefecture-labour-state.png`, S11102), which reports the prefect out patrolling and three employees. `offline-v1/buildings.json` independently reads both saved records; `offline-v1/original-state-ledger.json` preserves the qualified live query states.

The supported conclusion is that this route's menu selection and placement work when the correct unlocked category, row and acceptable adjacent footprint are used. Prior health/engineering navigation, hover or selection claims did not establish these conditions. This does not prove a specific cause for every earlier attempt. The panel reports understaffing and gaps of up to a week; no walker path, avoided fire, Market, food supply or new housing evolution is credited.

Two ordinary Space key-down/up attempts did **not** pause: `[0x57eb28]` stayed zero. The first PNG's inherited intent name `resumed-and-paused` is therefore inaccurate. Read-only inspection locates the original Space toggle in **WM_CHAR** handling at 0x416628, whereas the helper submitted key-down/up. Without an independently qualified WM_CHAR contract, no emulator defect is claimed or new input branch tried. Short bounded advances avoided another fire cycle; the final ordinary information modal is mode 9, with tool 0, rather than a claimed manual pause or clock override.

## Native qualification, saves and closure

The new serialized read-only observer was first qualified on actual native decorated, scaled and restored synthetic PE fixtures. Independently authored sentinel fields, menu rectangle and full building bytes at the same image-relative addresses matched its results. Maintained geometry/family, button/key/right edges, actual Dequeue/Dispatch tuples, PNG CRC/ACK8192, partial-temp ignore, fsync/rename/dir-fsync once-only consumption, save/refresh/continue/later-save/quit and restored full-memory/globals/19-part equality passed before original launch. Six fixture containers were validated and six fixture PNGs reviewed in each native attempt. `native-v2/independent-oracle.json`, `native-gate.json`, `fixture-reviewed.json` and pre-native seal record this qualification.

Historical **native-v1** passed its native stages and independent oracle, then failed **EEXIST** attempting to write the same write-once oracle receipt twice. It launched **no original**, closed all three VMs normally, and remains failed. **New native-v2** invokes the oracle once before the gate in a new directory/endpoints, reruns the fixtures, and launches the task's sole original. No closed endpoint was retried.

| Save | Batch | Bytes | SHA256 | Meaning |
| --- | ---: | ---: | --- | --- |
| `native-v2/original-first-milestone.wasnap` | 10662 | 10653496 | `90cfae59f47181ed0a6e7cc0db81060ed412eae436b663a0473e4b9f0fa9200b` | First genuine accepted Prefecture; record 4 state 3 |
| `native-v2/original-best.wasnap` | 11103 | 10709301 | `6f19ebfc721b1e981e47a21999e7c93774949cf33e07916e99318e3507c621d9` | Recommended service-progress checkpoint; record 4 state 1, seven people, Prefecture information open |

Both saves slid exactly +1 batch to a quiet point, refreshed the observer, continued, and subsequently quit normally at **S11108**. The sole original used **1055 advances, 10 choices, 7 reviewed PNGs, 2 saves**, below 2200/18/10 and 50 minutes. `native-v2/original-command.json` retains exact argv/env, inherited batch clock 200 ms, batch-size50000, screen800×600 and disabled compatibility patching; this is not a real-time FPS measurement.

`offline-v1/audit.json` proves seven VM normal quits, all stream EOF/gzip finish/fsync, inputs released, queue zero, 149 recorded PIDs absent, immutable native seals unchanged, and the one weighted slot released. Finite queue timeout was 900 seconds; minimum /home free space was **8,492,441,600 bytes**. `offline-v1/source-recovery.json` reconstructs 464 actually loaded source files across 65 receipts, including Workers. `recover-fixtures.cjs --check` rebuilds all four fixture inputs in a new offline directory and compares bytes. `owned-new-files.patch.gz` and `owned-input-recovery.json` reconstruct task helpers from empty bases. `RECOVERY.txt` gives exact checkpoint/runtime recovery and forbids reusing closed controllers/endpoints.

No production code changed, so no production build was required. CPU/FPS are **null** because no valid performance measurement was taken. Boat ID/state/expiry/create/delete/stop receipt are all **null**. Publication and final cleanup receipts are recorded before `result.json`, which is written last.

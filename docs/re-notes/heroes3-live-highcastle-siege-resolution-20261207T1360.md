# Heroes III: actual Highcastle siege resolves to defeat

The restored siege reaches a genuine Pikeman player turn, accepts three ordinary
**Defend** commands, and finishes with the visible battle result **Gem victorious,
Pikeman defeated**. The results panel reports **12 Centaur casualties and all
14 defending Pikemen lost**. Ten Centaurs survive. This is a completed battle
outcome, not a successful defense. The defended Day 4 **1336 BEST S9545 remains
preferred and unchanged**; no new BEST, victory, safe next day or income is claimed.

Evidence: `scratch/runs/heroes3-live-highcastle-siege-resolution-20261207T1360/`.
This task is Windows 98 emulator compatibility engineering through ordinary
guest inspection and balanced input. No guest patch, forced call, timing change,
blind attack, new campaign, heavy capture, WARP, benchmark or worker spawn.
Predecessors: [1344 actual siege](heroes3-prepared-highcastle-turn-and-defense-outcome-20261207T1344.md)
and [1336 defended town](heroes3-owned-highcastle-defense-before-next-turn-20261207T1336.md).

## Exact initial restoration

Input is 1344's `original/continuation-highcastle-siege-nineteen-centaurs.wasnap`,
**S10881**, 32,797,828 bytes, SHA-256
`d370980b162d16d60caf27f668a9bae82a6879845445f07128ea6afdf5851eaf`.
Before STEP the explicitly imported crypto observer checks all **512 MiB,
including every zero page, all 51 instances × 4,415 globals, and all 19
canonical host-part digests covering complete JSON and blobs**. All pass.
Exactly 40 advances reach S10921: Magic Arrow does 20 damage, leaving
19 Centaurs and 12 Pikemen. PNG01 shows this actual battle.

The retained base module is SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
its snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Runtime Git is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, original
compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Entry HEAD `71bf56848f2c808e877c0d61c302c3d8bbbb4f62` includes BG1320's
published Lock change and is **not the earned module**. No current-HEAD module
restore or reminted-save claim is made. Cave1348, BG1352 and all foreign WIP,
including automatic-review rejected actions and parts, are preserved.

The published scoped Git loader SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
passes fresh native CJS/sync/callback/promise, descriptor/refusal, explicit-empty
Worker inheritance and compiler/helper isolation checks. Sequential one-blob
inspection verifies all 6,152 source pins. Actual runtime/helper reads are audited;
inventories hold metadata only, without eager helper archives, mutable fallback
or source-tree copies. All 24 media pins and the input save match after shutdown.
The 1336 preferred BEST and 1344 fallback FIRST hashes also remain unchanged.
The old diagnostic S9880 is never resumed.

## Live phase, legal choices and result

At S11041 the Centaurs finish moving from hex 86 to 93. The manager has
**side 1, index 0, action 0, auto-combat 0**, with 12 Pikemen at hex 100.
PNG02 shows their yellow selection and enabled controls. This is an actual
player turn; the earlier attacking phase was progressing, not stalled.
The legacy accessible arrays remain empty, so they establish no attack legality.
No attack or movement command is inferred from them.

FIRST saves at quiet **S11042** and continues exactly 40 through S11082.
A balanced mouse move to the visible shield at (771,578), then ten advances,
produces the explicit **Defend** hover text in PNG03. That grounded control is
clicked with balanced down/up at S11094. The same control is used only after
fresh side-1/action-0 queries at S11438 and S11922. Each is a deliberate player
choice, not an automatic attack or a command injected during the AI's action.
Auto-combat stays 0; its ordinary toggle is inspected in the guest handler,
not enabled or patched. Bounded guest disassembly is only to identify the
emulated game's input/update contract.

PNG04 shows 16 Centaurs/12 Pikemen and Gem beginning another spell in round 1.
PNG05 shows the breached wall, 13 Centaurs inside, and Magic Arrow reducing
the defenders to 8. PNG06 displays the actual melee text: Centaurs do 35 damage,
3 Pikemen perish; Pikemen do 10 damage, 1 Centaur perishes. At that boundary
there are 12 Centaurs and 5 Pikemen; another part of the same attacking action
leaves 2 Pikemen by S11922. The third Defend is then accepted.

At **S12226**, PNG07 displays the completed defeat panel and exact casualties.
The manager's `finished` is 1, round index 3, with **10 Centaurs and 0 Pikemen**.
The result remains visible through S12267. Gem's adventure army has already
updated to 10 Centaurs; Highcastle's garrison is empty. The result checkmark
is **not acknowledged**: town ownership still reads 0 at this boundary, so
subsequent capture, calendar progression and income are not claimed. Orrin
remains at (20,28), movement 455, with 12 Pikemen + 6 Archers; player-0 resources
remain 18,160 gold, 20 wood and 15 ore.

## Separate checkpoints and limits

| Checkpoint | Batch | Bytes | Instances | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| `original/first-highcastle-pikemen-player-turn.wasnap` | 11042 | 33285789 | 51 | `cb2571e2ed5495f1fd25588311f8163895a29c57f33dcaca6b304f820d1e0ae0` |
| `original/diagnostic-highcastle-defeat-result.wasnap` | 12227 | 33775839 | 57 | `1fc5ca3c025c7ce8c0dcfc0332da8420c0644ccf87ee8b170e1574f4436d4c87` |

FIRST continues exactly 40 to S11082, then onward. The loss diagnostic continues
exactly 40 to S12267 before normal QUIT, native exit 0. Both save at the next
quiet loop top without refusal. Independent sparse inspection verifies container
hashes/framing, all saved globals, all 19 complete host JSON/blob payloads and
canonical battle/hero/resource literals. These inspections are not fresh native
restores. Any later authorized restore requires FULL512 including zeros, all
51 or 57 × 4,415 globals and ALL19 canonical native parts before STEP, then 40.
Neither new file promotes a successful-defense BEST.

The offline inspector initially omitted the HOST version prefix when decoding
its payload and failed after the game had closed. The failure is retained;
the corrected parser follows the pinned session's `splitHost` contract and
passes both saved containers. No runtime was retried or contacted after closure.

The sole restored game uses **1,386/2,200 advances, four deliberate choices
(one hover and three left clicks), and seven personally reviewed PNGs**.
Six acknowledged edges form three balanced pairs. Seven messages are consumed
and dispatched in order, plus three separate hit tests; final queue/buttons are
zero. Normal QUIT joins the native game, root, keeper, independent finite
watchdog, supervisors and board watcher. BOTH EOF, gzip CRC/finish/fsync,
nonleaking native custody and all-known-PID closure are audited. Weighted
slots 1/2 release, priority clears, and game-sampled minimum free /home is
3,873,402,880 bytes. Admission is finite 900 seconds, with a 40-minute game guard.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push. No production code change or new locked-build claim.
Own note/input recovery patches and the per-app entry are retained;
`result.json` is sealed last. CPU/FPS are null. Current-HEAD module restoration,
new-save strict restores, A/C/R, input-bearing FULL WARP, browser/Worker
input/audio, renderer parity, quiet CPU and distribution remain OPEN.
No temporary box is created: ID/state/expiry/create/delete/stop receipt are all
null. The single-task worker releases ownership and stops after this game.

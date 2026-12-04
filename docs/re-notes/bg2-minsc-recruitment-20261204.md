# BG2 ordinary Minsc recruitment, 2026-12-04

**Minsc joined the party through the original Cell02 dialogue.** A third
portrait, the new 3000 XP message, independent movement after selecting Minsc,
and the game's own three-member quicksave corroborate recruitment. The guest
save and current-module checkpoint7209 are retained. The separate gameplay
WARP never started: its queue's disk guard closed admission before a guest
process existed. The new nested perf-suite entry is preparation only.

Evidence: `scratch/runs/20261204-bg2-minsc-recruitment-2324/`.
Guest input and read-only state inspection here implement Windows 98 emulator
compatibility for the original game. No forced game calls, guest patches,
guest-memory writes or production emulator changes were used.

## Recovery and ordinary route

Read the [previous current-main attempt](bg2-minsc-current-gameplay-20261204.md)
and its result.json, published in7af4451db. Its original endpoint remained
closed and was never contacted. Its claimed current14750 state was not retained
as an emulator snapshot. The old14751 snapshot instead has canonical module
f34cf840 and VFS version1; the current module is1ed327e8 with VFS version2.
It was inspected offline and never restored, retried or overridden.

Recovered the complete six-file, authentic automatic guest save from that
old container's HOST/vfs data. The old GAM differs from the previous worker's
baseline at one byte, offset116 (23 versus20); decoded party, time and position
fields agree. No meaning is assigned to that byte and no file was modified.
Mounted these original save files and used the normal Single Player → Load
Game → Auto-Save menu on the current module. This avoids replaying the302
opening commands. Exact input hashes, mounts and recovery source are recorded
in offline-inventory.json; all645 original media hashes matched before/after.

Every dependent dialogue image was personally reviewed before the next choice.
The initial authored sequence was0→1→8→20→IMOENJ7→43→32→24→11→26;
End Dialog opened Cell02 and reached MINSCA40 at5347. Continue reached41.
Another mouse Continue, and then Space, left41 unchanged. Ordinary Enter13
advanced to42 at5847, without an emulator fix. The image named
`minsca41-enter.png` shows42; the earlier `minsca42.png` and
`minsca42-key.png` labels were prospective and still show41.

Visible responses/Continues then reached22→23→10→29→IMOENJ8→13→15.
At6398 the dialogue closed, the third portrait appeared and the HUD reported
“The Party Has Gained Experience: 3000” (`minsc-joined.png`). Selecting the
third portrait at6448 and directing him to ordinary floor300,260 moved Minsc
away from the cage by6878 (`minsc-walked.png`, tooltip Minsc69/69). The hero
and Imoen remained independently visible. Recruitment and actual party
control are established; combat, browser/audio behavior and logical FPS are
not qualified by this task.

## Retained guest save and checkpoint

Ordinary Q81 produced seven guest quicksave files, extracted read-only without
changing their bytes into `guest-save/000000001-quick-save/`. Inventory hashes
and the exact extraction command are retained. The GAMEV2.0 decoder reports
partyCount3 in AR0602: hero `*HARBASE`/MULTIG, Imoen `*MOEN10`/IMOENJ and
selected Minsc `*INSC7`/MINSCJ at3912,2838. The earlier autosave had two members.
The new BALDUR.GAM SHA256 is
`6c0436d3ab136c4faf746e2e436a16a4f33376ef3b0e06bcc1c99fb69e1c83e4`.
The complete guest save can be loaded through the game's ordinary menu;
its post-save reload has not been executed in this task.

The maintained snapshot writer saved `detached/recruited.wasnap` at7209,
with19 host parts and six cooperative/main instances. The maintained format
reader checked the full container's chunk/trailer digests offline. Metadata
pins the current canonical module, host schemae3e00e329920801b, normal800×600,
batch100000/10ms clock and the exact six autosave mounts. Preserve those
mounts when restoring the emulator checkpoint; the quicksave is also embedded
in its VFS. `restore-recipe.json` records recovery arguments and pins. Actual
post-save emulator restore equivalence remains untested because capture
admission closed before starting the CLI. This is a saved checkpoint, not a
claimed restore round-trip or strict WARP qualification.

Runtime canonical module:
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Maintained snapshot twin:
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
The retained canonical module, facts, Git974d1273 plus tracked binary diff and
new-source patch provide recovery without source-tree or game-media copies.
Initial build-provenance verification passed152 inputs. Runtime was absolute
Node24.18.1/libuv1.52.1. All845 actually read inputs in the successful scope
still matched at postflight. No fresh full build is claimed for this
documentation-only change.

## Process closure and perf limitation

The first90-second slot admission expired without launching a controller or
guest. A distinct scope corrected admission to1500s and total native bounds.
It loaded the autosave normally but received external SIGTERM at23:34:31Z,
before its declared deadline and without a disk trigger; sender UNKNOWN.
All27 commands had successful ACKs and balanced edges. CLI close0 and both
EOFs were observed, but no quit ACK or stdin finish. The scope was closed;
the pending helper refused a later local request without dispatching it.

The successful original used a detached, file-backed root supervisor with
stdin/dev/null, PPID1 and its own process group/session. There were no inherited
tool pipes. Actual finite bounds were45s/ACK,3000s actions,3060s independent
quit,3240s CLI,4920/4950s native deadline/cleanup and5070/5100s outer queue.
The latter bounds include1500s slot admission. The inherited command.json
bounds summary is stale; executed route.config.cjs is authoritative. All273
commands received matching successful raw ACKs; key/mouse edges balance.
Explicit quit ACK, stdin finish, child close0 and both EOFs were observed.
Inner and outer native receipts are exit0/leakedfalse. Original sampled
minimum free disk was6,233,882,624 bytes.

A separate detached capture planned7209..8209, with original virtual guest
clock8..12s required, facts-derived export scan seeds, allocation tracking,
strict FULL memory and all-instance globals proofs. Before any controller,
CLI or endpoint existed, native admission's6.1GB guard triggered at
6,088,982,528 bytes at23:50:29Z. No WARP, replay or timing was produced. Its
pending local request was closed without dispatch. This failed scope was
not retried; no guard or admission requirement was overridden.

The distinct nested entry is
`scratch/perf-suite/baldurs_gate2_demo/minsc-recruitment-20261204/baldurs_gate2_demo/`.
It retains checkpoint/module aliases and recovery instructions, passes the
maintained preparation loader, and is refused as a measurement. It is not
queued for native collection. Frozen corpus recipes were not edited. A strict
representative10s WARP and final performance numbers remain outstanding;
no timing from the busy ops box is presented.

All owned native scopes report leakedfalse and tracked PIDs are absent at
postflight; the board watcher and request helper are closed before final seal.
The app used one global weighted emulator slot. Intermediate superseded
snapshots were removed with hashes and normal-command recovery recorded;
the unique recruitment snapshot/save remain intact. Evidence result.json is
written last. Only this note and the game-note EOF pointer are published.
No worker, benchmark box, download or deployment was created; box ID, state,
expiry and stop receipt are all null. Ownership is released and this worker stops.

# Pharaoh food service: Granary orders changed, delivery still unproved

Evidence: `scratch/runs/pharaoh-food-service-visible-progression-20261205T210736/`.
The food-service goal remains unmet. I personally queried the original demo's
cart and Granary, changed the Granary's ordinary order from **Get up to 3200**
to **Accept up to 3200**, and observed the cart continue around the southern
road. The last Granary query still reports **0 Game Meat, 12/12 employees,
its own cart waiting for instructions**. No Bazaar stock, delivery, food-driven
housing change, or emulator defect was established. No construction, Well
placement, guest state patch, cheat, forced guest call or speed change occurred.
Guest mouse input and read-only inspection implement Windows 98 emulator
compatibility; they do not capture real-user input.

## Observed action and consequence

The second and final game scope used qualified1012 `city.wasnap`, actual
**S60950**, retained0047 module and the exact original overlay/save-output
settings. Its full S60954 PNG (`second/02-city.png`) is byte-identical to the
qualified1012 restore, SHA256
`03d196f10239e40e9c0c1bd51a92e94e6be7068ce7c11861ec6d709297d7c4c2`.
This establishes the inherited city, not new food service.

I viewed the road loop around the Lodge and Granary at S61083
(`05-route.png`). The eastern cart queried at (585,266), S61147
(`06-cart.png`), is **Neshorpakhered**, a Hunting lodge Cart pusher carrying
**100 units of Game Meat**, **Going to Granary from Hunting lodge**. The
Granary query at (440,430), S61275 (`07-granary.png`), still has zero meat.
Its Special orders at S61339 (`08-orders.png`) show **Get up to 3200**.
Ordinary clicks cycle Get → Empty → Accept → Not accepting → Get → Empty →
Accept. These intermediate settings occurred while the panel was open; the
final personally inspected setting at S61723 is **Accept up to 3200**
(`13-orders-accept-final.png`). The earlier Accept image is retained as
`10-orders-change.png`; it was an intermediate setting, not a second action.

After closing the panel and 512 further batches, the S62363 Granary query
(`14-stock.png`) still shows zero meat. The cart is on the southeastern road
in that capture; S62683 (`15-cart-road.png`) and S63001
(`16-record-start.png`) show continued travel around the southern approach.
No missing road link was proved. Population 162→167 is not food evidence.
The ordinary Get/Accept order change is a logistics experiment, not a diagnosis
that the inherited setting prevented delivery. Query panels pause simulation,
so elapsed query/control batches are not claimed as continuous logistics work.

## Finite fixture and two game scopes

Before either game scope, an actual finite CLI fixture saved and normally
restored a checkpoint, consumed balanced key and left/right mouse edges,
matched 28 nonce-prefixed ACKs, rejected six total steps before transport,
and limited each request to at most five total guest steps. Complete END,
both boundary files with all instance globals, and closed WARP/globals writer
FDs were checked **before ordinary quit**, followed by native exit0 and both
EOFs. Strict unchanged-module FULL-memory replays pass on V8 and SpiderMonkey.
Those engine checks cover the fixture; they do not qualify the game or claim
an additional all-global engine comparison. Fixture sidecars contain 4411
mutable globals at both endpoints. Helper syntax and maintained control-session,
control-file-channel and atomic-channel tests pass. No production code change
or full build is claimed.

Two preparation mistakes preceded the actual fixture: a helper used an undefined
path variable, and a final status print referenced an old variable. A shell
continued after the first error and launched a controller under Node20 that
failed before spawning any guest, because its preflight file was absent.
These setup failures remain recorded. All actual fixture and game guests used
absolute Node24.18.1, the retained pinned executable.

Game scope one failed at the normal fingerprint gate before its first ACK:
I had changed `--save-vfs` to a task-local output path. Native exit1, both EOFs,
no leak. This was an orchestration error, not capsule incompatibility. After
checking its terminal receipt, scope two restored normally with the exact
retained setting; no metadata, layout, schema or admission gate was bypassed.
All subsequent physical gestures use separately acknowledged requests of at
most five steps, holding down for24 and continuing40 after release. Initial
shorter edges were consumed but did not close the panel; no input defect is
inferred from that game behavior.

Scope two received **incoming SIGTERM at 21:13:58.231 UTC**, sender unknown,
about356 seconds before its600-second native deadline. The supervisor then
terminated its process group, escalating to SIGKILL after two seconds; native
receipt exit137, leaked:false. The last completed step ACK is S63036. There
are972 matching nonce ACKs and one unacknowledged nonce-read request, published
before terminal detection. Its disposition is UNKNOWN; it was never resent.
No ordinary quit/exit0/both-EOF or writer-before-quit proof exists for this game.
The client was stopped after terminal detection, with no later endpoint contact.
The closed guard was tightened in the owned helper and tested to refuse locally
before creating another request. There was no third game scope or fault fix.

## Checkpoint, performance preparation and recovery

A normal quiet checkpoint saved exactly **S63000**, four instances and19 host
parts, done:true and no refusal. `food-boundary.wasnap` is **unqualified**:
no fresh restore proof was possible within the two-scope limit. The qualified
original1012 capsule is unchanged and remains the recovery starting point.
The attempted representative recording was aligned at63000..65000 (10 guest
seconds at5ms/batch). Recording advanced only to the last ACK63036 before
incoming termination. The WARP has one globals endpoint and **no END**. It is
not a ten-second recording and was not replayed or admitted to the suite.
The separate perf-suite preparation entry is
`scratch/perf-suite/pharaoh_demo/food-service-visible-progression-20261205T210736.json`,
**CPU_NULL**. Existing canonical `recipe.json` SHA256
`61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2`
is preserved. No final CPU numbers were taken on this shared box.

Retained module SHA256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
its normally prepared snapshot twin is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
Current host source differs from the module's source. `preflight.json` records
host HEAD,347 original input pins, module/twin hashes and matching layout stamp;
`runtime.patch.gz`, `untracked-runtime.patch.gz`, host pins and the after-patch
retain current-host recovery. This task did not install a module-load observer
and does not claim independent recovery of every actual runtime dependency.
Historical132 source-load records, media, recipes and recovery patches remain
at their original paths unchanged. `RECOVERY.md` names the exact argv and source
recipe; owned helpers are retained as a new-file patch, not a source archive.

Exactly512MiB uses one of three weighted flock slots with180-second admission,
600-second native runtime and775-second outer guard. Actual sampled minimum
free space in scope two was2,692,300,800 bytes; no disk trigger occurred. Owned
processes and watcher are stopped and slots released before result.json is
written last. No workers, quiet boxes, Wine, SHM or deployment; box ID, state,
expiry, create/delete time and stop receipt are null/NOT_CREATED.

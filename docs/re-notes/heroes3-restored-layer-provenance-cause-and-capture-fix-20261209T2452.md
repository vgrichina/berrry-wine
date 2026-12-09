# Heroes III restored layer provenance: cause and legacy runtime blocker

Run: `scratch/runs/heroes3-restored-layer-provenance-cause-and-capture-fix-20261209T2452/`.
This is Win98 emulator display/snapshot compatibility engineering. The retained
game route uses ordinary emulated mouse scrolling, without deeper gameplay.

The named2448 failure is an observer continuity defect. The original adapter
records actual selected fallback copies in a closure-local `WeakMap`, keyed by
the destination canvas. The renderer snapshot preserves `_dxFrameLayer` and
its pixels, but restores them into a new canvas. The DirectDraw snapshot part
preserves signatures and aggregate allocation/copy counters, without recording
which copy owns that layer. A resumed observer therefore cannot recognize an
unchanged restored layer when the compositor next transfers it. The passive
uninterrupted observer still has its original canvas key and reports the layer.
This is a provenance failure; equal pixels do not qualify it as harmless.

The read-only retained diagnostic verifies all27 retained files against the
2448 manifest, the exact23-chunk own ORIGINAL1966 join, and all8 actual/passive
publication comparisons. ORIGINAL1966 and RECORD1966 both contain an800×600
layer with `writeSeq=coverSeq=1148`, global fallback copy sequence351, explicit
primary slot1, and allocation generation1 for slot1. Neither contains a
per-layer receipt. Its pixel SHA is
`1cef3fccfb13e0b23e9a7bad6459fc54056df7add4ea716c5bd4939d7dbe54fe`,
equal to first new renderer publication368. Only that publication lacks the
passive layer entry; the next7 publications match, including provenance.
At1974 the layer sequences are1190 and the fallback copy counter is358.
Full actual fields remain in the pinned original artifacts; the diagnosis
retains all8 actual/passive event records, all23 chunk summaries for each of
the three inspected endpoints, and the complete DirectDraw state records.

The source hashes in the2448 actual source manifest exactly match Git39f42b1
for the host, renderer, host snapshot parts and DirectDraw adapter. The
maintained renderer, host snapshot parts and prechange adapter are byte exact
to those frozen sources. Current host imports have other prior changes; both
the frozen and maintained prechange host were exercised separately.

The maintained fix records a plain `directDrawCopy` receipt on the layer only
after the actual selected host copy. The existing renderer graph codec saves
and restores that association. The adapter checks the live copy notification
against the receipt, then recognizes it when that layer actually participates
in composition, including after restore. A layer cleared by an empty client
intersection loses its receipt. Previously the observer's WeakMap retained
the old receipt even after that clear. No new guest call, repaint, callback,
timer or asynchronous ownership is introduced by this change.

The regression uses actual production host imports, compositor publications
and host-part restoration. It proves a different restored canvas, unchanged
pixels and copy counter, exact guest memory and all host-part round trips,
legacy unknown-layer exclusion, empty-clip retirement and existing tamper
rejection. Finite native-supervised frozen/current baseline processes both
fail the restored-publication assertion0≠1; the fixed process passes, all with
null signals and no leaks. These are small authored fixtures, not a fresh
game capture. Their memory size is132329472 bytes, not a full512MiB capture.

The state-effect comparison proves exact guest memory and exact GDI,
DirectDraw presenter and keyboard host parts between frozen/current baseline
and fixed fixtures. Renderer state differs only by the genuine receipt;
removing that field and canonically renumbering graph object IDs restores the
baseline encoded digest. The initial comparison omitted that ID normalization
and failed; its logs and failed check are preserved. An intermediate diagnostic
script had a replacement-string syntax error; its three finite failed scopes
are also preserved. Neither failure contacted a game endpoint.

The first locked build correctly rejected the host-file hash until its
synchronous lifetime review was added. That failed log is retained separately
from the final build. Focused checks cover continuation's30 assertions,
snapshot audit adoption, DirectDraw restoration, D3DIM's43 checks and
OpenGL's20 checks. The final locked build result is retained in the run.

**The existing final capture suffix remains blocked.** Newly generated saves
under the fixed source contain additional renderer state. Frozen1966 saves
and the sealed2448 ORIGINAL1974 endpoint do not. The patched adapter explicitly
continues to exclude legacy layers lacking receipts; it cannot manufacture a
canvas-to-copy association from aggregate counters, a matching image or an old
event. A source-compatible live restoration proof binding the absent receipt
to this historical saved layer has not been established. The finite legacy
regression demonstrates that this runtime failure persists for such saves.
This fix is therefore not a corrected game capture or a qualification of1974.
No new ORIGINAL13/14/15 or RECORD13/14/15 was launched; no accepted prefix was
rerun. Promoting1974 or substituting a newly generated save would currently
require an unproved provenance reconstruction or silent source/state migration.
The task preserves the endpoint as diagnostic evidence instead.

The accepted paired prefix remains1966. Frozen39f+2396patch/canonical7c3d/
twin2666/oldmap identity remains explicit and differs from current maintained
source. The historical2448 failed verifier remains closed, unchanged and
unretried. No commands were sent to bx_u3h9rn8h or bx_aavc5sxx; no new box was
created (box ID/state/expiry/stop receipt are all null). Diablo2444 is untouched.
The old box's existing archived receipt is only a pinned historical reference.
No new timing or native d8/SpiderMonkey replay receipt is claimed. Prior2396
timing remains prior evidence; the corpus still requires whole1985 capture
and actual native engine receipts. Unique2452 records the blocked recovery
recipe, distinct from a qualified perf-suite entry.

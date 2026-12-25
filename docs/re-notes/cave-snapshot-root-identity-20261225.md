# Cave Story snapshot live-root identity, 2026-12-25

This Windows 98 emulator state-restoration repair fixes decoded root and
container references when restoring host state in place. It does not establish
restored Cave Story gameplay or repair audio. The original early snapshot
restore remains a failed run; its retained container and metadata are unchanged.

Evidence: `scratch/runs/P2-cave-snapshot-root-identity-20261225/`.

## Defect and repair

The original `P1-cave-early-earned-checkpoint-20261225` restore mismatch summary
names `threads` and `audio`. Its first threads difference removes the
`_eventTreeNamespace` named-mutex holder Map key's root reference `$r:0`;
subsequent aliases and graph IDs diverge.

`registry.state` decodes a graph, then assigns it into the manager created at
boot. The old `assignInPlace` retained top-level live containers but copied
their entries directly from the decoded graph. A nested root reference
therefore remained a decoded ThreadManager. References to retained containers
also continued to point to decoded containers, splitting aliases.

The codec now plans one live destination for the decoded root and each
compatible top-level container before remapping saved edges. It follows Map
keys and values, Sets, arrays and object fields, recording each visited source
before following cycles. A saved alias has one destination. Distinct saved
nodes remain distinct even when boot aliases their containers; conflicting
boot identities yield to the saved graph. Typed views retain compatible live
identities and share the restored backing-buffer graph.

Revived host-resource tokens remain opaque. Weak provenance held by the
decoder keeps graph repair out of their live construction wiring, including
when a caller restores a decoded subtree. Skip-based root field selection
continues to preserve construction wiring; pure state restores delete extra
live keys. Getter-held retained containers need no property reassignment.

There are no format, class-registration, part-version, digest, skip or refusal
changes. Registry and ThreadManager source are unchanged. The coverage census
classifies only new codec bookkeeping: decoded token provenance is derived;
the per-restore destination, claimed-identity and visited indexes are transient.
No guest fields or holder state are excluded.

## Qualification

LIGHT preparation used the actual registry and ThreadManager with a run-owned
in-memory codec patch. All nine authored groups fail on published baseline
`0da97a1a2527510df77c9d331cacd56f7b982aba` and pass with the candidate.
Production files stayed unchanged until Claw's strict publication/RELEASE and
ROOT's serialized handoff. The audio peer kept its source and coverage rows
in run-owned candidates throughout this component's physical qualification.

The regression uses the real ThreadManager constructor with 64 KiB of authored
shared memory, real `registerSnapshot`, mutex creation and acquisition methods,
and authored unowned and owned `Doukutsu` state. No emulator module or game is
loaded. Checks cover live root keys/values, aliases/cycles, retained containers,
contradictory boot aliases, getter-held containers, views/backing buffers, root
field selection, checkpoint rollback, opaque revived resources, real mutex
owner/thread/reference aliases, and exact save/restore graphs and digests.
A separate browser VM exercises the same codec and registry browser exports.

Negatives retain digest sensitivity to wrong roots, split backing-buffer
aliases with equal bytes, holder deletion and mutex ownership changes. Another
thread cannot reenter an owned mutex; part-version drift still refuses. Restore
also leaves its encoded input chunks unchanged.

Against published `b962fe738f66c2c94e6741e2627f49940de74af8` plus the owned
changes, physical focused tests and NORMAL locked FULL pass:

- `test/test-snapshot-live-root-identity.js`: nine groups, discovered in unit.
- `test/test-snapshot-codec.js`: codec/registry and 15 schema-refusal cases.
- `test/test-snapshot-thread-settle.js` and `test/test-snapshot-vfs-order.js`.
- `bash tools/build.sh`, with actual inherited heavy/native/browser/build and
  all three emulator FLOCK leases verified before inventory and compilation.

The build scope had native supervision and independent finite watchdogs;
actual close/native exit 0, no tracked leaks, both output EOF/fsync, and all
60 tracked PIDs absent. Source pins before/after match. No resource guard fired;
sampled minimum available RAM was 3,356,540,928 B and disk 10,784,067,584 B.

Whole Cave Story restore still depends on the independent audio repair and
original-run verification. No gameplay, speed, performance or P1 release result
is claimed here. Boat box ID, state, expiry and stop receipt are all null;
no box was created.

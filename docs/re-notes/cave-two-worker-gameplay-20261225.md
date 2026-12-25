# Cave Story: two-worker restore stops at launch readiness

**Whole restore and onward gameplay remain unproved.** On published
`3038a187c7290847ea4f4d554c5ac8cf07b9f396`, containing root repair
`25d9fe1a1` and audio repair `c641ef088`, a fresh browser fetched the exact
retained early e12 container. The last raw launch state was `booted`, inside
the `beforeRun` restore path. Restore produced neither a return receipt nor a
captured exception before the unchanged 120-second launch-readiness deadline.
The caller failed at 12:56:19.200Z. This is a startup/restore-liveness blocker;
its underlying awaited operation is **unknown**. It is not a successful
restore or evidence of a remaining host-digest mismatch.

Evidence: `scratch/runs/P1-cave-two-worker-gameplay-20261225/` (RUN).
The only browser command was Boot. No onward keys, First Cave/Gunsmith,
Polar Star, combat, restored audio/input verification, ordinary guest Quit,
runtime retirement census or actual `client.finish()` completed. The intended
gameplay objective was not reduced to a menu/restore pass. Busy cap, perf
entry and whole P1 release remain open.

This is Windows 98 emulator compatibility, using authorized local game
material and read-only state inspection. No guest state, weapon, original
media, snapshot, metadata, schema, fingerprint, holder or digest was altered.
All older failed Cave scopes and partial LF2/MDK2 tasks remain read-only.
No old endpoint was contacted and no replacement original was started after
this failure.

## Published inputs and admission

ROOT's explicit 12:51 handoff followed the audio author's final publication,
release and actual model absence. Exactly two task models remained through
preflight and Chrome startup: this Cave task and Claw in LIGHT preparation.
All seven maintained heavy/native/browser/build/emulator FLOCK leases were
verified in the actual child before source, module, media and HTTP preparation.
Strict pull selected HEAD=origin/main at the published commit above. The
maintained Git reader and HTTP handler used pure published source; the failed
historical disk-overlay approach was not reused.

All 167 actual compiler inputs and 11 frontend inputs matched the retained
canonical module, so no rebuild was needed:

```
scratch/runs/P1-P2-lf2-consumer-events-light-20261225/final-candidate.wasm
2993958 bytes
SHA-256 e12cc98a52e3cd4571deb916fc499ce0fe41377c908c259af6d0b611b5e75d5d
```

Preflight pinned 7,834 source entries, 445 local media/dependencies and passed
146 HTTP checks. The final audit rechecked 48 recorded source reads, 441 served
responses, compiler inputs, media and the foreign tracked diffs, all unchanged.
The physical WIP build and foreign17 were excluded. There was no source-tree
or media copy. The browser's post-Boot compiled-twin receipt was never reached;
no separately captured compiled-twin hash is claimed.

The unchanged complete seed was served with HTTP200, checked again after
closure and parsed with the maintained container reader, including all chunk
hashes and the trailer:

```
scratch/runs/P1-cave-early-earned-checkpoint-20261225/attempt2/original/earned.wasnap
2951320 bytes
SHA-256 96017daa0254dcdfa26f805cad592accc98cde25d339e9f76d87d0896fa95ec6
META schema 1cca7c12b4b7d2ef; original module e12 above
```

The Node24.18.1 absolute executable/PATH and unset NODE_OPTIONS were retained.
Before Boot, the actual client returned its fresh nonce, writable stdin/stdout
TTY proof, Node path/version and no-Boot receipt. Eighteen generated expressions
parsed, including the actual restore/error reader and complete census; three
null/unavailable-renderer startup controls passed. Strict census controls passed
42 cases using the actual inspector and independent 16-host/seven-alias lists,
held/pending input, physical keys and windows. Five whole terminal CLI→whole
client controls passed, including exactly one awaited deferred finish, rejection
without false receipt, pre-Boot nonce and local direct-Quit refusal. These are
authored controls, not original runtime completion. An initial authored VM
fixture omitted `process.env`; its failure and correction are retained.

## Failure boundary and closure

`restore/startup-raw.json` preserves the raw `booted` state before assertions;
`restore/browser-error.json` and the queue report preserve the exact readiness
failure. `snapshot-launch.json`, a restore-return receipt, and the explicit
restore-exception record are absent. Logs show guest Workers instantiated and
the exact checkpoint served, but do not identify the last completed restore
subphase. There is no captured digest error or changed-field list. Their absence
cannot prove equality or exclude an error still pending within restore/rollback.

Read-only inspection of the pinned published snapshot owner/audio code ran in
separate seven-lease, finite native scopes after closure, without any browser
contact. Restore contains several awaited Worker/registry/audio operations;
audio worklet restoration and context release can await external completion.
The signal is checked between operations rather than racing every await.
The retained observations do not select a particular wait or prove an autoplay,
audio, Worker, rollback or digest cause. No production fix or new FULL build is
claimed. The concrete observed blocker is that `beforeRun` did not settle by
the finite readiness bound.

The failed original scope permanently closed by 12:56:24.390Z. Native and outer
joined1 with no leaks; the actual client joined1. The controller received TERM
then KILL after its five-second grace. Both controller streams reached actual
EOF, gzip finish and fsync. Its ten-second browser-close path did not finish
before controller termination, so the individual Chrome join is **null**.
Native supervision swept remaining descendants; all 123 recorded owned PIDs
were independently absent. All seven descriptors closed; both temporary roots
were removed. This is physical closure, not normal whole completion.

No resource guard fired. Outer minimum available RAM was 2,930,147,328 bytes;
the inner minimum was 2,974,085,120 bytes, with exactly two task models. Outer
minimum disk was 10,700,472,320 bytes. The 6 GB disk floor, 2.5 GB live RAM floor,
max-two-below-3 GB rule, scoped RSS/output limits and finite watchdogs stayed
unchanged. Fixed upper bounds were runtime14:10Z, cleanup14:15Z, whole14:25Z;
admission12:53 preceded the conservative latest13:10 start. No bound was extended.

The future guardian3754065 remained standby behind exact current3648979; both
PIDs/start tokens/scripts/ready hashes and their common rows/floors were verified,
with successor expiry15:13:30.481Z covering the whole bound. The successor was
verified before lease admission, but the additional exact predecessor SHA/ready
chain check finished **after preflight started**. That procedural late check is
recorded in `guardian-chain.json`, not claimed as preadmission verification.
Neither guard nor global registry was changed.

Only this report and the existing Cave PRIORITIES row are published. Recovery
uses Git, retained run-owned caller scripts/patches and the exact module/seed
references above. No worker, deployment, benchmark box, Wine reference run or
external audio was used. Box ID/state/expiry/stop receipt are all null.
The first publication helper committed and pushed successfully, then failed its
summary assertion because its unchanged-inventory check included the deliberately
edited `TODOS.md`. That failed helper scope is preserved. A fresh bounded final
publication excludes only the two owned documentation paths from that comparison;
all runtime source identities and the browser's original pin checks stay strict.
Publication and final joins precede RUN/result.json, written last, then RELEASE
and STOP.

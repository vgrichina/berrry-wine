# Captain Claw: fresh earned-checkpoint recovery, 2026-12-02

Run `scratch/runs/20261202-claw-earned-respawn-progress/` freshly reproduces
one life loss, return to the earned checkpoint, and responding movement after
recovery. This is original La Roca gameplay using ordinary guest controls in
the Windows 98 WebAssembly emulator. The fatal damage source remains unknown.

The earlier `claw-respawn-finite-queue` request was externally terminated
before admission; its supervisor received SIGTERM from an unknown sender.
It performed no build or game. This assignment used one new supervised,
finite 2400-second build-lock request and never contacted an old endpoint.

The new request acquired the lock and passed its sole admission:
**1,553,272,832 bytes** free against **1,544,035,231 bytes** required. The
requirement includes the actual 1.5-GB floor, **43,785,231 bytes** of measured
build-output replacement plus conservative transient workspace, and a
**250,000-byte** retained-evidence cap. The full build passed under that same
lock, which remained held through gameplay. Maintained provenance verified
152 current compiler inputs and module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.

The existing compact S2010 was used only after its container integrity,
module, compiler inputs, compiler identity, execution fingerprint and 142
historically loaded host-source hashes matched current files. The maintained
runtime then restored it without a schema or compatibility exception. Its
queued Right 2012–2020 is accounted for. The original snapshot, module and
compiler facts were referenced in place; none was copied or rewritten.

All three selected PNGs were personally viewed:

- `before.png`, **2030**: living Claw beside the raised skull flag and barrel,
  **HP 65, two lives**.
- `respawn.png`, **2483**: living Claw back beside the same flag/barrel,
  **HP 100, one life**, following balanced Right/Space traversal and an
  input-free 120-batch interval. Life consumption, restored health and return
  location establish checkpoint recovery. No death animation or intermediate
  explosion capture was retained; neither fatal source nor death batch is
  established by this run.
- `continuation.png`, **2493**: ordinary Left for six batches, release, then
  four settling batches moves Claw left and down onto the lower floor.
  **HP 100, one life** remain, with the checkpoint above/right.

These are fresh captures, reduced from 640×480 to 256×192 by nearest-neighbor
sampling before writing. Indexed palette encoding verifies exact equality of
the reduced RGBA pixels on decode. All 40 requests have matching ACKs; key
edges balance, explicit quit is acknowledged, stdin is ended, and the CLI
closes with exit 0 and both output EOFs. Build, game and queue supervisors
exit 0 with no leaks; every tracked PID is absent. The game scope lasts
36.398 seconds within CLI 300/native 330 bounds. Slot 1 and the stable build
lock are released. The queue's sampled disk minimum is **1,551,462,400 bytes**;
its 100-ms floor monitor and both nested monitors report no trigger or error.
Sampling makes no claim about space between samples.

Control-session lifecycle and production source-input checks pass. Postflight
maintained provenance and host-source checks pass; all 138 original-media,
canonical-perf and prior compact-artifact pins remain unchanged. Exact Git
identity, relevant binary diff, existing untracked-source recovery reference,
commands, receipts and selected images remain in the ignored run, with
`result.json` published last. This is recovery and brief control evidence,
not level completion or performance qualification. No new snapshot, WARP,
guest-state edit, emulator patch, timing measurement, download, worker,
Boat box or deployment. Box ID/state/expiry/create/delete/stop receipt are
all null.

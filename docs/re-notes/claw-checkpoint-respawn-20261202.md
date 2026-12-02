# Captain Claw checkpoint respawn attempt, 2026-12-02

Run `scratch/runs/20261202-claw-checkpoint-respawn/` stopped at disk admission,
before a build or game process. **Normal death, checkpoint respawn position,
flag/lives consequence and subsequent movement remain untested.** This is
Windows 98 emulator compatibility work on the original La Roca demo. No
emulator or guest state was changed.

The first prebuild reservation measured **1,527,508,992 bytes** free and
refused even its initial **1,527,624,624-byte** requirement. That estimate
included 3,000,000 bytes selected evidence, 2,624,624 bytes fresh module and
only 2,000,000 bytes incremental build workspace above the required
1,520,000,000-byte guard. Inspection of `publishArtifact` in
`tools/build-compile-wat.js` then confirmed atomic temporary outputs; the
initial workspace estimate was insufficient. A board update first allowed
7 MB; the final conservative allowance is **12,000,000 bytes**, requiring
**1,537,624,624 bytes** total. Neither estimate was used to admit execution.
A single finite recovery window of at most 60 seconds produced no adequate
reserve; free space declined further. No long storage poll, foreign cleanup,
build retry, slot wait or launch followed. The 1.5-GB hard floor was preserved.

Read-only preflight verified the authorized original S in place:

- `20261202-claw-compact-checkpoint-snapshot/verify/S.wasnap`, **6,551,880 bytes**,
  SHA-256 `643c36b5300190ed0018f3bb9ce5df9eb8673152103de971144621134d19ee27`.
  The maintained reader verified container/chunk integrity; no S was copied
  or restored. META says batch 2010, main plus cooperative instance, schema
  `f239f5bd148618c8`, and required module
  `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- The planned current CLI arguments produce exactly the saved execution
  fingerprint through the maintained `runFingerprint`. The queued balanced
  Right at 2012–2020 must finish before fresh controls; the proposed route
  would first settle to 2030. No new input was issued.
- All four original media files match the predecessor's SHA-256 pins.
  Allowed DirectX input matches
  `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
  All **142** predecessor-loaded source files compared remain byte-identical.

These are metadata/source checks, **not full execution compatibility**. The
required fresh locked build, focused runtime tests, new module identity and
live host-schema validation did not run. No module/source incompatibility was
established; storage prevented completing those prerequisites. No historical
module, retired GetCaps/e5fa source, snapshot bypass, forced death, cheat,
patch or external game save was used. Repeated raised-flag evidence from the
predecessor is not a new checkpoint or respawn result.

The exact Git identity, relevant tracked/new-source patches, planned arguments,
source comparison, media pins, refusal and final reserve are retained. The
board watcher closed and was joined. There is no game/controller/native
supervisor, endpoint, pending request, owned emulator slot or helper left.
No automatic review rejection occurred in this task; the unrelated rejected
census cleanup and watcher were untouched.

The canonical perf recipe and every pre-existing Captain Claw perf file remain
unchanged. The new immutable nested
`checkpoint-respawn-20261202/captain_claw_demo/recipe.json` is **PREPARATION
only**: default measurement loading refuses it, explicit preparation loading
accepts it. There is no new WARP, WARP END, guest-time/presentation denominator,
CPU timing, FPS or inherited measurement. No browser, profile, Boat box,
download, worker or deployment was created. Box ID/state/expiry/create/delete/
stop receipt are all null.

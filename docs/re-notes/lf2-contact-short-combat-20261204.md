# LF2 short contact continuation, 2026-12-04

**ADMISSION_FAILED; no restore attempted.** Evidence:
`scratch/runs/20261204-lf2-contact-short-combat/` (`admission.json`,
`first-failure.json`, `source-current.patch`). This task concerns stock input
to the original Windows game inside the emulator, not real-user input.

The acquisition's source identity no longer matches `src/10-helpers.wat`:
expected SHA-256 `51322a2ef1aa1dcd6043d9313ccdce43f1632c7ef9ef2d38eca1239b0e1de9c6`,
observed `ed228e91df4f347c3f4aa58d0aa6f1a14e036049b7063e166208ef85c060b754`.
The other 391 pinned source files matched. Owner instructions require stopping
on any identity mismatch; no source overlay, alternative module or retry was used.

Read-only admission checks matched the prepared recipe/commands, app registry
(512 MB, no bigMemory), manifest, all 517 media declarations and established
installer/EXE/reduced-index pins. The retained acquisition `base.wasm` matches
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
`combat.wasnap` matches SHA-256
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`;
container/chunk validation passed, META reports batch 1131, schema
`e3e00e329920801b`, 19 parts, and the planned acquisition flags match its
fingerprint. Restored-state part digests were not tested.

Zero game processes, commands, ACKs, captures, released batches or held keys;
no current visual inspection, attack consequence or P2 knockout is claimed.
No emulator locks or runtime watchdog were needed because admission stopped
before process creation. Free disk exceeded 10.4 GB at validation. No build,
media change/copy, download, fresh boot, benchmark or remote box occurred.
Box ID/state/expiry/stop receipt are null. The unique checkpoint/base, canonical
dirty LF2 note/TODOS and other workers' artifacts remain untouched.

# LF2 depth-aligned approach, 2026-12-04

**VISIBLE_UPWARD_MOVEMENT_CONTACT_GATE_STOP.** One newly authorized restore
showed ordinary P2 depth movement. Contact remained outside the required
48-horizontal/12-vertical gate, so no attack was sent. This is original
Windows guest input/rendering compatibility inside the emulator. Evidence:
`scratch/runs/20261204-lf2-depth-aligned-contact/` (`admission.json`,
`commands.ndjson`, `acks.ndjson`, `inspection.json`, `runtime-verification.json`,
`native/receipt.json`, `retirement.json`). Earlier process scopes remained closed.

The exact retained acquisition base was SHA-256
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
`combat.wasnap` was
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`,
batch 1131, schema `e3e00e329920801b`, 19 host parts. The retained snapshot
twin `1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`
matched the production transformation. Production container/trailer,
fingerprint, schema and restored-part checks passed before any guest work.
All 517 media declarations, app manifest, installer/EXE source pins and reduced
index matched. No force, bypass, rewrite, module swap, build, download or fresh
boot route was used.

`recovery-recipe.json` retains actual argv and references the immutable
acquisition recipe. `admission.json` pins that acquisition's manifest,
Git revision `07cb4bd4ab613e49d499057e416c3cc23c8ae227` and both source
patches, with the recorded producing module matching the retained base.
Unused current WAT equality was not required. Current runtime recovery uses
`runtime-current.patch` and `runtime-untracked.patch`, with exact Node identity
and prelaunch hashes. The tracked runtime patch passed reverse application
checking without modifying files. The CommonJS compiler-input observer checked
actual inputs against disk and available prelaunch pins; file watches and
external 200 ms sampling observed zero live changes across 135 consumed files.
Every consumed file also matched after closure. Changed consumed files relative
to acquisition were host.js and lib/filesystem.js; exact hashes and the wider
prelaunch differences are recorded in the runtime receipts. Dynamic /proc
process data was used only for lifecycle tracking, never source identity.
Monitoring cannot exclude an unobserved transient change.

I personally inspected three full 800×600 captures including HUD and tags:

- `before.png`, batch 1131: byte-identical to acquisition restore-before.png.
  P2/tag 2 is occluded in blue Com's cluster; tag 3 tumbles left; all three
  red health bars are nonempty. No input under occlusion.
- `opening-after.png`, batch 1139: eight fully released batches reveal healthy,
  standing P2/tag 2 near (320,480), facing right, and the same grounded blue
  sword-bearing Com near (373,463). Tag 3 is prone. This supports W/up to
  address the depth difference first.
- `w-after.png`, batch 1143: W down for two batches, W up, then two released
  batches leave standing P2 near (333,463). The visible bracket shows about
  17 pixels upward and 13 rightward displacement. The same blue Com moved to
  about (432,450), leaving approximately 99 horizontal/13 vertical separation.
  Com's stride/elevated-looking posture also makes grounded status uncertain.
  Stop; no second direction or attack, further wait or Summary.

Exactly **12 guest batches**: eight opening observation, two W-held, two
released; ten fully released batches total. One balanced direction pulse,
zero S pulses, nine successful matching ACKs including quit. ACKs establish
queue acceptance only; the images establish movement across the pulse bracket,
not delivery of a specific guest event. Contact, attributable opponent damage,
P2 kill and Com Lose (Dead) remain UNKNOWN. No knockout or performance claim.

One 512 MiB cooperative frozen stdin runner held one weighted slot, acquired
with finite nonblocking probes. The 60-second active guard and independent
native-supervise termination at 84 seconds/cleanup at 90 seconds bounded the
38.3-second native scope. Sampled disk minimum was 10,381,082,624 bytes, above
6 GB. The actual runner exited 0 in the native receipt; the supervisor exited
0 in close.json. Stdin finished, both output EOFs arrived, runner 675856 and
slot holder 675838 were absent, and a nonblocking slot probe returned 0.
The owned board watcher was retired. Stdin is permanently closed; no old
endpoint was contacted. The existing optional ole32.dll warning appeared;
no ordinal crash occurred.

No production/media/prior-run edits, workers, browser, benchmark, remote box or
public deployment. Box ID/state/expiry/create/stop receipt are null. The closed
prior review-rejected temporary deletion was not retried; its file was untouched.
Only this owned note is committed; no code build is required. Scoped evidence
schema, containment and retained identities are checked; result.json is last.

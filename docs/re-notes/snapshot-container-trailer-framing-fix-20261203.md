# Snapshot outer trailer framing — 2026-12-03

`readSnapshot` now requires the outer `WEND` marker to have all 32 digest
bytes and end exactly at EOF, independently of `verify`. The checks precede
the optional digest comparison. An incomplete digest reports `truncated
trailer`; a suffix reports `trailing bytes`. A complete wrong digest is still
accepted with `verify:false`. This fixes finding 3 of
[the container review](snapshot-container-size-bounds-code-review-20261203.md).

Before shared edits, tiny authored generic DATA fixtures in
`scratch/runs/20261203-snapshot-container-trailer-framing-fix/` demonstrated
that `damaged-suffix` was accepted in both verification modes and digest
lengths 0 and 31 were accepted with verification disabled. Verification
enabled rejected those short digests as hash mismatches. The same fixtures
are rejected structurally after the fix. No retained game snapshots were read
or restored.

The maintained `node test/test-snapshot-format.js` generates all its fixtures
in a temporary directory. Its 616 new checks cover valid empty containers,
raw and portable codec-2 DATA roundtrips (including empty payloads), every
incomplete trailer prefix, one-byte/text suffixes, concatenated containers
and trailers, each corrupted marker byte, and each corrupted digest byte in
both verification modes. The new maintained tests failed against the unchanged
reader, then passed after the three-line implementation change. Existing
HOST view bounds/exact-consumption checks from d6e78e56c and codec-2 unread
compressed-input refusals remain unchanged and pass. The focused test also
retains its small authored WebAssembly-memory roundtrip; this is not a game
restoration qualification. Node v20.20.2 has no native zstd codec, so the
existing conditional native codec-1 roundtrip was skipped, explicitly.

The full ordinary `bash tools/build.sh` and focused tests run under one
continuous `/tmp/wine-build.lock` lease, acquired only after Heroes III's
01:00:46 UTC explicit source-lease release following terminal prelaunch stop,
scope closure and postflight. No shared source/test edits or lock acquisition
preceded that release. Ownership is limited to the format reader, its test,
this note and the ignored run. Foreign WIP remains untouched.

The change adds no format cap, decompression limit, singleton/session schema
rules or restoration changes. The run preserves before/after logs, input
size/SHA-256 pins, Git identities and owned patches, and verifies artifact
size/SHA-256/physical containment before writing `result.json` last. Initial
discovery reads preceded the first pins; subsequent relevant reads were
checked before/read/after. Prior reviewed evidence is hashed and unchanged.
Evidence is limited to 20 MB and free disk to at least 6 GB. No original game,
browser/emulator route, benchmark/replay, download, worker or deployment ran.
No box was created: box ID/state/expiry/create/delete/stop receipt are null.

Recovery uses the run's `head-before.txt`, `owned.diff`, and `note.patch`,
or the published commit recorded in `result.json`; authored reproduction
scripts and unique tiny inputs remain in the run.

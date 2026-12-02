# Compact archive input for the corpus generator

`tools/corpus-hotpaths.cjs` accepts optional `--archives=DESCRIPTOR.json` (or
`load({ ..., archives: descriptorPath })`). This reads the local WARPCE01
closed-evidence format produced by `wasm-replay-profile.cjs.packClosedEvidence`.
It does not fetch, extract, transfer, stop boxes or qualify collection trials.
`tools/bench-box.js` is unchanged.

The descriptor has this shape (replace the illustrative hashes and sizes with
verified identities):

```json
{
  "schemaVersion": 1,
  "kind": "corpus-closed-evidence",
  "archives": [{
    "path": "retained/closed.warpce",
    "bytes": 1234,
    "sha256": "EXACT_ARCHIVE_SHA256",
    "members": [{
      "path": "profiles/TRIAL_LABEL/samples.txt",
      "member": "/exact/original/closed/path/samples.txt"
    }]
  }]
}
```

Archive paths are contained relative to the descriptor directory. Logical
`members[].path` values are canonical relative identities in the generator's
existing evidence manifest, relative to the analysis directory. `member` is
an exact, opaque name in the archive manifest; no basename guessing occurs.
Every mapped member must match the logical manifest's size and SHA-256.
Duplicate logical mappings and missing or mismatched membership fail closed.
Unmapped inputs retain the existing disk loader. Explicitly mapped inputs
never fall back to disk after a failed archive check.

The maintained verifier first checks the entire archive's expected size and
SHA-256, all compressed/raw objects, member digests and membership. Consumption
then checks each compressed/raw chunk and the complete logical member digest
again. Samples stream through 256 KiB chunks and bounded UTF-8 lines into the
maintained CPU leaf decoder. Lines are limited to 1 MiB, leaf sets to 100,000;
metadata members are limited to 16 MiB and the descriptor to 8 MiB. Existing
verifier archive/manifest limits and finite deadlines also apply. There is no
raw file staging or archive-sized sample buffer. Optional metadata mappings
also support sealed receipts, analysis, plan, mapping, binding and facts;
the external evidence manifest and suite remain explicit inputs.

This path preserves CPU leaf periods, UNKNOWN denominators, edge counts,
engine identity, strict replay receipt checks and planned repetition/engine
coverage. It cannot turn the incomplete clean census into a complete census.
No current census or ranking was regenerated or published by this task.
The withdrawn historical rankings remain withdrawn.

Validation evidence is `scratch/runs/20261202-census-compact-input/`:

- The archive-only regression fails with ENOENT on the prior generator blob
  `840ac761bcfb6347261f92427ef194dfd8f5866b`, loaded directly from Git into
  memory without making a source copy; the new path passes with absent raw
  files and identical reports, UNKNOWN shares and candidate values.
- All 46 focused synthetic tests pass, including archive size/hash corruption,
  missing/wrong membership, unsafe/duplicate identities, missing mappings,
  failed/unknown trial exit, incomplete repetitions/engine coverage, omitted
  UNKNOWN, false attribution, foreign PID, chunk/UTF-8 boundaries, next-line
  leaves, edge samples and output overwrite protection. Fixtures are temporary
  and contain no retained run dependencies.
- Full `flock -w 90 /tmp/wine-build.lock bash tools/build.sh` passes. No resource
  recovery wait was needed. Build admission free space was 1,540,370,432 bytes,
  with 12 MB workspace reserved above the 1.5 GB floor.
- An additional unchanged `test-wasm-replay-profile-retention.cjs` attempt
  refused at its packer's default 1.56 GB disk guard. The combined attempt
  recorded 46 focused passes and that one resource failure; no retry or guard
  override was made for that test.

No game, engine, Boat, network census trial, timing or disassembly was run.
No box was created: box ID/state/expiry/stop receipt are all null. Retained
native evidence, media, other WIP and rejected cleanup targets were untouched.

# stdole32 standard data recovery: exact input missing

Run: `scratch/runs/20261203-stdole32-standard-data-fixture-recovery/`.
This is data extraction for Windows 98 emulator compatibility. No guest,
PE, native game, browser, emulator, Wine reference or replay was executed.
Heroes III PID2796111's missing-file failure before launch remains unchanged;
its released route was neither retried nor contacted.

## Laptop sync request

Deliver the exact ignored file to
`/home/user/wine-assembly/test/binaries/tlbs/stdole32.tlb`:

- Size: **7168 bytes**.
- SHA-256: `308e70310b4707f63095db73e67ba080cb67657abdcba7efe66f0f7f5ce017ed`.
- Source recipe: `scratch/media/win98se-oem-x05-29232.iso`, SHA-256
  `2adfb46df8a9c7bbd2f67bff07461cc2f9d9ec8e01f0e112cb044c9e3e62f607`;
  extract `win98/WIN98_52.CAB`, SHA-256
  `030a67fa5aaf389a1e6eb145f6fe98039acab81d6569249de16fdea74594a306`;
  extract cabinet member `stdole32.tlb`.

Use the maintained `recoverStandard(destination)` export from
`test/test-sims-typelib-native.cjs` on a machine with that exact ISO. Its
`--recover-standard DESTINATION` CLI checks all three hashes and member size,
uses an exclusive destination write, and removes its temporary cabinet.
Send the small final data file, not the ISO. Never substitute `stdole2.tlb`
or overwrite an existing destination. Check board ownership before delivery.

## Local findings and verification limits

Read the maintained CLI exports and both recovery/default qualification
functions before attempting recovery. The named source ISO, cabinet and
destination were absent. An ignored-file-inclusive filename search under
`/home/user` and `/tmp` found no matching source/member name. A size search
there found two regular 7168-byte files; SHA-256 checks rejected both. Their
paths/hashes and search errors are retained in `local-source-search.json`.
Other filesystem roots were not searched. No download was attempted.

Pure JavaScript inspection of the canonical standard-input helper confirms
it includes `test/binaries/tlbs/stdole32.tlb`. With default code page 0, this
is the **only missing canonical required path**; all other enumerated paths
are present regular files. `hashStandardInputs()` correctly refuses this
installation with ENOENT at that path. This does not certify complete CLI
dependencies, other code pages, or actual runtime reads.

No fixture was recovered, so source/member/destination content verification,
type-library data parsing and `qualifyDefaults()` mount/registry checks remain
unperformed. The helper has not admitted a restored installation. No guard,
optionality, source or test was changed, and no build was needed for this
note-only change. The ignored evidence includes canonical enumeration,
missing-file refusal, inspected-source hashes/diff and a final artifact manifest.
No binary or evidence is committed; no box was created (ID/state/expiry/stop
receipt all null).

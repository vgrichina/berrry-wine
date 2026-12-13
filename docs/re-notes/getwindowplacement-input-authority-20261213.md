# GetWindowPlacement input authority at the shared pool end

This is guest Windows 98 API compatibility work in Wine Assembly. The authored
PE calls public USER32 imports in the production module; no game, Wine,
Windows-reference, browser, performance or external-target experiment is used.

The published getter classified the first input-length byte as shared, then
read all four bytes through `gl8`. At the fixed shared pool's exclusive end,
`0x81000000`, a later byte ceased being classified as shared and used the
ordinary unmapped zero sink. A low mismatching length could return FALSE
without the missing-byte fault; a low length of 44 reached the output path
before faulting. Output validation alone therefore did not preserve the input
authority or effect ordering.

The getter-private `getwindowplacement_load_length` now sends all four bytes
directly to shared authority after classifying the starting address. Byte
order and the ordinary `gl32` branch remain intact. Independently live adjacent
allocations can jointly supply a DWORD. No whole-44-byte prevalidation is added;
the eleven output DWORDs keep their existing atomicity and completed-prefix
order. Setter, global memory helpers, allocator, host and census files are
unchanged.

`test/test-getwindowplacement-foreign-whole-api.js` retains its existing full
output and lifetime matrix and adds final 1/2/3-byte inputs with lengths 44, 0
and 43 at both a real allocation end and the whole pool end. Each case proves
the owned prefix and the first missing byte against actual shared authority,
checks invalid HWND before pointer access, then ends its fresh receiver at the
fault. Post-fault inspection uses external authority, retained raw memory and
renderer state only. The ordinary scalar reader is checked in a separate fresh
scope. Ordinary pool-exterior, NULL, sparse/read-only and wraparound source
policies stay separate from valid shared storage. A shared-start length cannot
wrap at 2^32 because the shared pool ends at `0x81000000`.

Evidence: `scratch/runs/getwindowplacement-input-authority-20261213T4872/`.

- Baseline module: `cb8375b9a1ba695fe308ac2b33891132906d67da53ca74e8e15a8c154b5d1e88`.
- Candidate module: `76018fbe64569f4286b8b2fb3a1b1be5b21761a5f7eb58ceabd3f8eea5bae40a`
  (28 bytes larger).
- The baseline passes the positive whole-API matrix, fails the pool-end input
  cases, and faults correctly at ordinary allocation ends. Exact complete
  source reversion reconstructs the baseline module byte for byte and is RED.
- The candidate's whole matrix has 382 cases and 20,579 checks, including 264
  split/rejoin cases, 66 cross-process splits, actual public TIDs 1..16 in two
  independent 512 MiB memories, desktop/local/foreign/child/owned-popup rows,
  show-state, retirement and numeric reuse. The bounded default suite uses 36
  fresh processes, retaining all original output-fault and sparse controls.
- Eight cause mutants are RED: individually reclassifying bytes 1/2/3,
  collapsing the input to a scalar load, skipping the high byte, reversing
  byte reads, eagerly probing byte 43, and reading the pointer before HWND
  admission. Along with exact source reversion this is nine expected REDs.
- The locked Node 24 full build, load-PE caller gate and 18 focused getter,
  setter and window mapping regressions pass. The setter shared-input suite
  includes its own fresh missing-byte/pool-end/sparse controls.

Two preliminary harness issues are retained separately: a renderer snapshot
attempted to serialize a BigInt before the boundary observation, and the first
reversion compiler comparison omitted the canonical layout custom section.
The admitted reproduction uses selected window fields; the admitted reversion
includes the compiler-derived layout stamp and matches every baseline byte.

Run the test with Node 24 and the canonical module path as its first argument.
`--input-boundary --kind=pool --cut=3 --length=43` selects the original early
return regression. `--kind=tail` selects the genuinely unavailable allocation
boundary; `--scalar` selects the independent ordinary scalar baseline.

No Windows invalid-pointer parity is inferred. Native process closure is
sampled supervisor evidence, not a complete fork journal. No Boat box is used.
CI remains unverified without a CI receipt.

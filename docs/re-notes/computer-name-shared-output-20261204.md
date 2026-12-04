# GetComputerName allocated shared outputs

Run: `20261204-refill-1017-computername-shared`.

Guest initialization compatibility only. Existing `test-get-computer-name-w.js`
calls private handlers; `test-computer-name-mapping.cjs` exercises public exports
with direct/sparse/alias mappings but never allocates HEAP_SHARED storage. Neither
establishes this allocated shared buffer and DWORD size-cell contract.

`node test/test-computer-name-shared-output.js [module.wasm]` loads an actual PE
and executes x86 PUSH/CALL/RET sequences through public Kernel32 exports, including
GetModuleHandleA/GetProcAddress and heap lifecycle calls. No extra WAT or private
handler invocation is used. The emulator-configured name is literally `PC`,
independent of the host hostname.

The 32 A/W queries cross linear/shared output buffers with linear/shared size
cells independently. Capacities 3 and 16 succeed with count 2; capacities 2 and 0
fail with required count 3 and unchanged output. Literal ANSI `50 43 00` and UTF16
`50 00 43 00 00 00` include terminators; WCHAR capacity/count is in characters.
All 96 bytes of both allocations are checked after every query, including guards
around the unaligned output and DWORD cell. Every public call checks synchronous
finite return, BOOL where applicable, stdcall ESP, full caller-stack guards,
EBX/EBP/ESI/EDI preservation and zero span cursor/overflow. Last-error values are
also checked. The shared block, heap and all guest allocations are released.

Baseline module SHA-256:
`25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`.
All 113 public calls passed, including resolution and cleanup. No production
defect found; production source was read-only and foreign system handlers were
preserved. The focused run, mandatory locked build, final-module run, module
hashes, exact relevant diff, owned-file patches and cleanup receipts are retained
under the run directory. This fixture establishes API compatibility, not gameplay.

The first build scope reached its deadline after waiting for the shared lock and
starting the checks; it was terminated and cleaned up. Its failed receipt/log
remain in evidence separately from the fresh mandatory build retry.

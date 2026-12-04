# Registry value size-query contract review — 2026-12-04

No concrete defect demonstrated for the requested ordinary, authored, terminated
REG_SZ size-probe / undersized-buffer / adequate-buffer contract. Existing
maintained exact assertions suffice, so no additional fixture, production edit,
test execution or build was performed. This is source review, not a fresh test
pass or an original-game runtime claim. The purpose is emulated Windows registry
compatibility for original games loading settings.

`test/test-reg-query-value-ex-wat.js:9-34` adds only a thin compiled entry calling
the actual public `$handle_RegQueryValueExA/W` functions. It puts the sixth
argument on the guest stack and checks the resulting six-argument stdcall cleanup
at lines 100-105. `test/render-helper.js:54-69,108-150` compiles the production WAT
closure and installs `createHostImports`; `lib/host-imports.js:4431-4436` merges
the actual `createStorageImports(ctx)` implementation. There is no copied query
model or mocked registry host call.

Maintained authored-value assertions in `test/test-reg-query-value-ex-wat.js`:

| Entry / lines | Stored REG_SZ | Required bytes | NULL probe | Short buffer | Adequate buffer |
| --- | --- | --- | --- | --- | --- |
| A / 108-125 | `browser98` with terminator | **10** | status 0, type **1**, size 10 | capacity 3, status **234**, size 10 | capacity 64, status 0, exact string, size 10 |
| W / 127-144 | `wide browser` with terminator | **26** | status 0, type **1**, size 26 | capacity 4, status **234**, size 26 | capacity 64, status 0, exact string, size 26 |

The test expresses those exact sizes as constant-string length arithmetic,
independent of the implementation's returned size. It uses a different ordinary
authored value for each spelling; no extra values or formats were added here.
`test/test-storage-registry.js:79-101,196-199` additionally has literal 4-byte
probe/read assertions for `Ada`. Existing codepage tests
`test/test-file-api-codepage.js` and `test/test-codepage-dbcs.js` were inspected;
they do not supply a reason to expand this ASCII REG_SZ task into a codepage
matrix.

Actual forwarding is in `src/09a-handlers2-runtime.wat:455-474` and
`src/09a7d-handlers-shell-file.wat:1342-1349`. The A/W flag reaches the production
`reg_query_value` host boundary (`src/01-header.wat:334-335`). In
`lib/storage.js:1676-1758`, type is written before the buffer branches; a NULL
data probe returns the required byte count, a short buffer returns 234 and the
required count, and an adequate buffer writes the string and reports that count.
For these terminated ASCII values the branches agree with the maintained tests.

Official contracts consulted:
[RegQueryValueExA](https://learn.microsoft.com/en-us/windows/win32/api/winreg/nf-winreg-regqueryvalueexa)
and [RegQueryValueExW](https://learn.microsoft.com/en-us/windows/win32/api/winreg/nf-winreg-regqueryvalueexw),
parameters `lpType`, `lpData`, `lpcbData`: sizes are bytes; stored terminators
count; a NULL-data probe succeeds; a short buffer reports ERROR_MORE_DATA and
required size. Short-buffer contents are undefined. No assertion about their
unchanged contents was used. The existing fixture's separate missing-value
unchanged-metadata checks are outside this review and are not treated as an API
guarantee. Unterminated strings and other registry formats remain outside scope.

Evidence: `scratch/runs/20261204-registry-value-size-query-contract/` contains
review pins, the exact relevant binary Git diff (foreign WIP preserved and not
adopted), and literal expected sizes. Git plus that diff recovers reviewed source;
the note is archived in Git. `result.json` is written last. No Wine, game,
browser, downloads, benchmark, emulator process or Boat box was used. Box ID,
state, expiry and stop receipt are all null. Only this note is published.

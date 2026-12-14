# Explicit replay-unit invocation (ReplayInvoke5724, 2026-12-14)

The 5712 CPU attempt failed before loading the replay tool: Node eval resolved
`require('./tools/wasm-replay-unit.cjs')` against `/home/user/[eval]`, even after
`process.chdir()` pointed at the remote replay directory. The old failed unit
and its INCONCLUSIVE result remain sealed; it was not retried.

`tools/wasm-replay-invoke.cjs` provides an explicit, maintained entrypoint:

```
node /absolute/tools/wasm-replay-invoke.cjs /absolute/invocation.json SHA256
```

The final argument pins the invocation JSON bytes. Its exact schema is:

```json
{
  "schema": 1,
  "helper": {"path": "/absolute/tools/wasm-replay-unit.cjs", "sha256": "64 lowercase hex characters"},
  "config": {"path": "unit.config.json", "sha256": "64 lowercase hex characters"}
}
```

The helper path must be absolute. The config path resolves relative to the
invocation JSON directory. Within the unit config, engine/module/WARP/WASNAP
paths and the receipt path resolve relative to the **unit config directory**;
absolute paths retain their meaning. Engine argument strings are passed through
unchanged: callers must provide appropriate engine-specific arguments, including
absolute paths where an engine flag itself embeds a filename. Invocation does
not change cwd. It requires the SHA-validated absolute helper and delegates
schema validation and execution to that helper. No shell is involved.

The runner's strict schema2/private CPU counter acceptance, warning-stream
retention, full state/work checks, runtime deadlines and cleanup are unchanged.
The launcher adds no acceptance fallback or counter tolerance.

`test/test-wasm-replay-invoke-5724.cjs` uses real subprocesses and an authored
small WASM/WARP/WASNAP fixture. It recreates the eval/chdir failure, then proves
successful launch from an unrelated cwd, pinned helper/config/actual ELF engine,
config-relative paths with distinct manifest/config directories and literal shell
metacharacters in the launcher cwd, engine exit 9 and zero-exit invalid-row rejection,
separate streams and inner/outer EOF. Missing or wrongly pinned helpers/configs,
a relative helper and a wrongly pinned engine fail closed. Restoring the old
relative require in an isolated copy of the launcher makes the same success
assertion fail; restoring the maintained entrypoint passes.

Evidence is in `scratch/runs/replay-invoke-20261214T5724/`. Local functional tests
are not performance measurements. The task measures only the existing 5712
compiler-only two-caller `nsm_mode` guard candidate for the guest Windows 98
emulator. Production `src/09a5-handlers-window.wat` is unchanged. No optimizer
search, production candidate application, CI or Windows parity claim is made.

The fresh quiet-box queue completed **126/126 accepted schema2 units**: three
profiles, both engines, baseline/null/candidate, seven repeats per arm, one
warmup and three measured full-state/work runs per unit. Each arm selects the
actual middle receipt by whole-engine USER+SYS; USER and SYS medians are not
computed independently. Null-A is the comparison baseline and null-B measures
its repeated-run spread. All samples are retained; none was retried or dropped.

| Profile | Engine | Null-A median ms | Null-B median ms | Candidate median ms | Candidate vs A | Null spread | Max arm range |
|---|---|---:|---:|---:|---:|---:|---:|
| empty-heavy | v8 | 18320 | 19600 | 18960 | 3.49% | 6.99% | 31.77% |
| empty-heavy | sm | 11590 | 10670 | 11150 | -3.80% | 7.94% | 43.02% |
| peek-posted | v8 | 16850 | 16840 | 17240 | 2.31% | 0.06% | 38.23% |
| peek-posted | sm | 9800 | 9930 | 9500 | -3.06% | 1.33% | 31.68% |
| get-posted | v8 | 16990 | 17900 | 18280 | 7.59% | 5.36% | 24.23% |
| get-posted | sm | 10700 | 10220 | 9680 | -9.53% | 4.49% | 64.77% |

**INCONCLUSIVE.** The candidate does not establish a robust gain across all
profiles and engines beyond the measured null spread and variation. It remains
a compiler-only variant. These private counters have 10 ms resolution and cover
the whole engine process (including parse/compile, restore, warmup and final
checks), not isolated guest work or replay-window CPU. The workload is the
retained authored corpus, with no game presentation denominator or broader
gameplay-performance qualification.

Exact consumed modules are baseline
`e5fe6e5147b947c95b21eca7bd1ecfe92382fb687a4f8222b1c1da27342a87b4`
and candidate
`0592b63ce2a4d89a522162afd117b4d3c31d2ea842e5e30fd92e4fa0e55b7799`.
Their public module facts and replay-tool semantic hashes match the retained
four qualified V8 TurboFan / SpiderMonkey Ion captures. The remote engine and
wrapper binaries and versions match too. Actual native-code bytes in the
retained archive were rehashed; existing extraction/relative-target limits
remain as documented in 5712. Early unqualified journals remain unqualified.

The one new box `bx_xgvzuqf9` was verified archived at
`2026-12-14T06:58:43.697Z`, after SHA-verified evidence copyback at
`2026-12-14T06:58:36.569Z`. Stop receipt `stop_6386f87070a82759` completed,
non-forced; deleteAttempt is null. The independent fixed-deadline watchdog
was actually parent-joined with exit/close, both EOFs and its PID/start identity
absent. Local focused tests and final Node 24 PATH locked build passed; named
producer/tool/test hashes were stable across the final build.

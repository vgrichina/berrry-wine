# LF2 / Solitaire bounded native batch: collector fallback

T-797f7d86 remains unmeasured: no native profiles, shared hotpath, native
disassembly, candidate optimization or performance gain were produced.
Run `scratch/runs/lf2-solitaire-bounded-native-profile-batch-20261206T1844/`
initially observed 1,498,038,272 available bytes on `/home`, below the
unchanged 1,500,000,000-byte floor. A positive local retrieval cap could not
be admitted. No benchmark box was created and no emulator ran locally.
The published `59982a71c` planner was exercised against the retained four
LF2/Solitaire trial identities, with remote capacity kept explicitly
hypothetical and actual compressed archive size unknown. No historical
compression estimate established a size requirement. There is no archive,
raw copy or local staging copy. Later headroom recovery permitted the
authorized collector fallback; it did not reopen the initial capture attempt.
The later planner observation at 18:47:21 UTC had 1,551,433,728 bytes free
and derived a 51,106,048-byte cap after metadata and write overhead. That
cap is an observation, not a reservation or a verified archive size. The
requested four native captures remain uncollected.

The concrete limitation is in the maintained postprocessor: `maxBytes`
counts stdout/stderr, while `perf inject -o perf.jitted.data` writes directly
to disk. A synthetic child wrote 16,384 bytes with a 4,096-byte pipe limit,
zero pipe output and a successful receipt. A pipe bound therefore cannot
enforce a remote artifact reservation.

`runBounded` now accepts optional `fileSizeLimitBytes`. It launches through
Linux `prlimit --fsize=N:N -- COMMAND ...`, setting an inherited hard and
soft limit before the command executes. `postProcess` exposes this for the
injection stage as `maxInjectedBytes`. For example:

```js
await profile.postProcess({ output, enginePid, map, maxInjectedBytes: 64000000 });
```

Omitting the option preserves the previous command, defaults and receipt
shape. Opted-in receipts retain the exact launcher arguments and limit.
Missing `prlimit` fails closed. Injection failure retains its closed receipt
and prevents sample processing. This is a per-file bound, not a cumulative
capture reservation or a free-space guard. Callers must still budget all
files, generated JIT artifacts, concurrent writes and collector receipts;
check destination headroom and retrieve only remotely verified archives
within an explicit local cap. A command that ignores its own failed writes
still requires the ordinary artifact validation.

Focused synthetic tests cover the original pipe-bound gap, oversized and
exact-boundary writes, inherited descendant limits, invalid limits, missing
launcher and injection failure stopping the pipeline. No game binaries,
guest state or replay schemas changed. Full 512 MiB/4,412-global endpoint
checks, strict BEGIN/END perf ordering, engine identities and native maps
remain unchanged. Both game supplements exclude CPU/FPS with null values.
Box ID, state, expiry and stop receipt are null.

Validation: the four postprocessor tests and eight compatibility test entries
pass (12 reported tests total), as does the full locked build. The initial
broader test invocation also included the unchanged retention test, which
refused at its default 1,560,000,000-byte disk guard; its failure log is
retained separately. No guard was reduced to make a test pass.

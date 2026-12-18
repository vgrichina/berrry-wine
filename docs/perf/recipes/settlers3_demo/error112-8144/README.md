# Settlers III original bootstrap preparation, 8144

**UNREADY**: no normal installation, responsive local tutorial/mission,
gameplay WASNAP/WARP, restore verification or performance measurement.

The [causal follow-up](../../../../re-notes/settlers3-error112-8144-20261218.md)
proves that the unchanged original bootstrap's 120-second deadline expires
at the default 5000-block/s CLI service budget, then its own callback cancels
decompression (-11 / Error 112). No API/interpreter defect or emulator repair
was established, and no timing waiver was applied.

Actual existing-schema preparation entry:
`scratch/perf-suite/settlers3-error112-8144/settlers3_demo/recipe.json`.
Validate with:

```sh
node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-error112-8144
```

Reuse original `test/binaries/candidates/settlers3-demo/package/` and its
29,703,680-byte archive. Recovery/source identity is documented in
[8136's note](../intake-8136/README.md). Require archive SHA-256
`f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`;
all 81 extracted files were freshly reverified unchanged in this follow-up.
Mount source at `C:\\`, execute `C:\\SETUP.EXE`, cwd `C:\\`; retain
`--no-close` and the real original child path. The exact diagnostic driver,
arguments, ordered probes and ledger samples are retained in
`scratch/runs/settlers3-error112-8144-20261218/`. Its baseline module remains
in closed `scratch/runs/settlers3-8136-20261218/control.wasm`, SHA-256
`83122f21321bec7ae46fccbb69bb08eb2be0a47228383092cad6d9698b70cd04`;
recover it from recorded Git 6ad4330a7 using the existing source-view preload
and normal build if needed. No media or source-tree copies are necessary.

Installation progress requires resolving the demonstrated capacity limitation
within an authorized policy or identifying an independently proven runtime
defect. Do not silently skip extraction, modify guest deadlines or claim the
English tutorial/map files establish working gameplay. Only after an earned
normal installation and responsive local route should a gameplay snapshot be
saved, restore-verified and paired with fixed-work WARP evidence. No benchmark
box was created (ID/state/expiry/stop receipt null).

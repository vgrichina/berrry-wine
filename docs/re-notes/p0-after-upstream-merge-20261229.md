# Current build after the upstream merge, 2026-12-29

The normal Node 24.18.1 locked FULL build passes on `4f4f822eb2b5d912e663ebf4cca7afdbb905c05e`, after the upstream runtime changes imported during Cave Story's report publication. The build completed with exit 0 and unchanged compiler inputs. The earlier `bd92fc70` / `3add67b5` modules describe the preceding source and remain historical evidence.

Evidence is `scratch/runs/P0-after-upstream-merge-20261229/`. The command was `flock /tmp/wine-build.lock bash tools/build.sh`, with the pinned Node 24 binary on PATH. All gates and budgets remained unchanged: 55 processes, compiler peak 287.7 MB, source reads x48.026, compile cost 272.66 calibration units and 32.7 seconds wall time. The ordinary wall-time warning was retained.

The imported changes also pass the four affected tests, run sequentially: `test-wat-winsock.js`, `test-directx-ordinals.js`, `test-debug-game-apps.js` and `test-deploy-ready-games-20261214.js`. Each actual process joined with exit 0 and no signal. These checks cover the synthetic Winsock handlers, ordinal resolution and changed app/deployment declarations; they establish no new original-game or public-deployment result.

| Module | Bytes | SHA-256 |
| --- | ---: | --- |
| `wine-assembly.wasm` | 3001149 | `cce0305e5b769bb1870100aa3e37e2f6ee75b495d1ef1f523fcd1d7443032d57` |
| `wine-assembly.compat.wasm` | 3004229 | `45b0fb9150075b15d98cf42a63298a08cd2f4f2556544b782c98de748b66803f` |

Both modules are retained with the new 167-input compiler manifest and compiler-facts digest. Queued game callers must bind this current release, regenerate their frontend pins and obtain their own fresh runtime handoff. Cave Story's preceding gameplay evidence remains tied to `ebda8a9b`; it does not qualify the imported source. No source, gate, game asset or closed experiment was edited for this build.

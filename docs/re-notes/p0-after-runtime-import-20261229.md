# P0 build after the browser-runtime import — 29 December 2026

The normal Node 24.18.1 locked full build and twelve focused checks pass for the source imported by merge `30b8df598989ef8800b94390141002ec23828c08`. The later SimCity and Claw report commits changed documentation only. This establishes build and focused functional checks; it establishes no new original-game result or performance number.

The required SimCity report pull imported actual changes to the PE loader's KERNEL32 export population, browser runtime, GPU and snapshot paths, static asset enumeration, replay scripts and related tests. The retained `8431564c` / `74a305b1` modules therefore became historical. ROOT suspended fresh native/game handoffs before rebuilding; completed scopes and their evidence were preserved.

Evidence: `scratch/runs/P0-after-runtime-import-20261229T1025/`.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Tail module | 3001460 | `b3c911ef6dac66b3087b414b97dc017899846ce0a6b0c067c456071cdb8dc056` |
| Compat module | 3004543 | `60a735cd466c8f6530964ae96d43aa4b378d4aa5df6e0019f32e6a8d16a3e91d` |
| Compiler facts | 3890182 | `69ec498bef268bc3a9b9b95ec64e69d0357e6125f4ae9c249eda83ac4bb6becc` |

`build-summary.json` and `build-source-closure.json` bind all 167 actual compiler inputs, retained and physical modules/facts, tested source and later documentation boundary. The canonical static inventory contains 196 files; callers must use the current inventory, including the changed replay-script path, rather than reuse an old list merely because its count matches.

The full command was `PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH flock /tmp/wine-build.lock bash tools/build.sh`. Its actual tool session ended with exit 0. The existing budget checks passed: 55 processes, compiler 276 MB, source reads 48.195 passes and 249.03 calibrated units. The 28.5-second wall time emitted the normal warning. No gate, budget or ratchet was changed.

The twelve focused child processes all ended normally with exit 0 and fsynced logs: static pin inventory/HTTP/refusal controls; runtime log toggle; worker-phase HUD; browser snapshot ownership; exclusive GPU-layer mode switch; host import bookkeeping; deployment replay-script completeness (a local test, no deployment); KERNEL32 generator; KERNEL32 export image; PE import/relocation bounds; and the authored SimCity save/list/reopen test against each module. The static-pins test ran its default local controls, without `--live` or Chrome.

The supplemental historical DC-color failure remains open and was not repaired or rerun here. Old game results retain their exact tested source and do not qualify this module. Fresh SimCity, Cave and new-game workers must bind the current physical source/module/static assets and receive fresh remote handoffs. No old remote scope is hot-patched or restarted, and no new original gameplay, sound, Quit, speed or release-ready result is claimed by this build.

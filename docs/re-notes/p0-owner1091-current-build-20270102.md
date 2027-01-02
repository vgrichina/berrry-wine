# Current-main build for owner1091, 2 January 2027

Normal Node24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` passes on tested source `1cc75253688694e083a4e204b78f64b7079d08fb`: all 53 steps pass, exit0, no signal, both output streams reach EOF and logs are fsynced. Compiler peak270.3MB,55processes, source reads x48.536 and276.86calibration units; budgets and gates are unchanged.

The affected Glide-logo test passes for both canonical tail-call and compatibility modules, directly and through the software endpoint (four fresh checks). All 168 compiler-facts input hashes match the tested tree.

| Artifact | Bytes | SHA-256 |
|---|---:|---|
| tail |2982141|`1cb89f24729f36feb19ded793ea077261c3ef3fd18bdb249ffc4751461ef77dd`|
| compatibility |2985223|`187073f7da059f110f45efdc4510de187c4c63733ee9af25cb6055c5f72a6737`|
| compiler facts |3901154|`4e488d497c3731975cca1076b4139de675c074f4ec994e3ff5dd2770da27f255`|

The first evidence wrapper used the wrong compatibility filename after the full build had already passed. Its ENOENT is preserved; a separate continuation used the actual `wine-assembly.compat.wasm` and ran all four checks without repeating the build.

Evidence: `scratch/runs/P0-owner1091-current-main-20270102T0745/`. The foreign staged SimCity report remains unchanged. This publication changes reports only; held scopes remain closed. No Warcraft III gameplay, null-GL throughput, rendered FPS or release-readiness claim follows from this build.

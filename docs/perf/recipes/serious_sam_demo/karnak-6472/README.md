# Serious Sam Karnak gameplay replay — 6472

The runnable suite is `scratch/perf-suite/serious_sam_demo/karnak-6472-20261215/suite/`, with entry `serious_sam_demo/`. This directory tracks the unchanged recipe and its recovery metadata. Original inputs remain in the author run; the canonical entry hardlinks those immutable bytes. Relative recipe paths resolve in the runnable entry.

The published sampler fix is `e164dbb35`. Its measurement uses source `32ed1be866094fb01fbbe4bbf39e439c50cb0b62`, not a later main build. From the verified Karnak S19251, the complete 19251..19701 replay contains 84,654,105 retired blocks, 8,908 run calls and 128 authentic presentations. Its 16,930,821 virtual guest milliseconds use the explicit `active-100-presentations-v1` policy. This is not a legacy 8–12-second window.

The author proved snapshot continuation/round-trip restore, strict complete END, C/V/N whole guest memory and globals, PNG, and all 21 HOST payloads including audio/scheduler. Nine quiet interleaved instructions:u samples show 19.900898% fewer instructions, with null +0.000461%. The measured Node tier was Liftoff; later integration V8 TurboFan/SpiderMonkey captures are separately identified. No ARM64 or browser FPS gain is claimed.

Validate with Node 24 or newer:

```text
node tools/perf-suite.js validate --suite=scratch/perf-suite/serious_sam_demo/karnak-6472-20261215/suite --required-apps=serious_sam_demo
```

All 14 authenticated gzip WARP segments are required. The exact module and snapshot hashes are in `recipe.json`; the source commands, original author result, all input hashes and recovery paths are in `recovery.json`. Use the original supported Karnak producer, never an old closed control endpoint. A newer module may reject this historical snapshot's global layout; current-source captures must be re-earned and labelled separately.

The [published findings](../../../../re-notes/serious-sam.md) retain module identities, semantic controls, raw failed scopes, full-build/test results, native captures and archive receipts for all three quiet boxes. This registration changes discoverability only; it performs no new emulator run and claims no new performance result.

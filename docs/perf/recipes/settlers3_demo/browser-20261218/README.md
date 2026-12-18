# Settlers III browser preparation, 2026-12-18

UNREADY: no responsive local tutorial/mission, gameplay WASNAP/WARP, restore verification or performance measurement.

[The original browser route](../../../../re-notes/settlers3-browser-20261218.md) passes bootstrap, shows the real setup wizard, accepts the normal destination and launches original FileConverter/s3Demo children. The game traps at EIP 0x7b1f38 before gameplay. Final installation/registry and normal game Quit remain unproved. The earlier CLI 5000 blocks/s deadline result is preserved; no clock override was used in the browser.

Actual preparation: scratch/perf-suite/settlers3-browser-20261218/settlers3_demo/recipe.json. Validate with node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-browser-20261218.

Recovery driver, canonical source view, local app configuration, original 81-file inventory and exact input receipts are in scratch/runs/coordinator-settlers3-browser-20261218T1613Z/. Reuse unchanged test/binaries/candidates/settlers3-demo/package/ and retained fixed3.wasm as described in the dated note. Use a fresh bounded browser scope; do not reconnect the closed one. No installed-prefix export exists. Do not count this preparation as a runnable corpus row. No benchmark box or CPU/FPS claim.

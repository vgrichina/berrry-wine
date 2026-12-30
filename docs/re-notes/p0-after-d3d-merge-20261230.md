# Current-main build after the D3D back-buffer merge

Normal Node24.18.1 locked FULL passed on 052db76da511cbebef7d5d22c016da292c331c6a. Imported Direct3D back-buffer heap fallback and GPU host changes are included. Both focused tests passed: D3D8 CreateDevice/Reset/Release with a full DIB arena, and software windowed D3D9 Present stretching.

Existing gates and budgets remained: 55 processes, compiler peak 286.7 MB, source reads x48.586 and 289.31 calibration units. The 29.0-second wall time produced the existing warning only. No budget or source change was made here. All 167 compiler inputs match the working tree and tested commit.

- build/wine-assembly.wasm: 3005733 bytes, SHA-256 80c8ef8a08d1bdffdf73a614c4d7778d4d8be790ed654cee52401a74efb06a17.
- build/wine-assembly.compat.wasm: 3008815 bytes, SHA-256 89f3075ec187d148ee141c380b88682b2ff265f8573cbe2d213ad1ebd16c1dad.
- build/watx-facts.json: 3893575 bytes, SHA-256 4ed14bd3a910ec8335187049d0937f472147db8dd8cd688b234ea0d3bcacc535.
- lib/renderer-input.js: 221027 bytes, SHA-256 16e147c596ee9e4aa3797e4a38ea40cdec62509a27cb72bafb9710a36a977418.

Evidence: scratch/runs/P0-after-d3d-merge-20261230T1449; full log, actual exits, input hashes and matching retained modules/facts. Earlier Cave evidence still tests 2ed5687c5 and module fa535fe1; it does not qualify this new source. Fresh gameplay remains required.

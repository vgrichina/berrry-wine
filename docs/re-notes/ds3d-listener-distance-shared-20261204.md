# Listener GetDistanceFactor shared output

Run: `20261204-refill-1226-ds3d-listener-distance-shared`.

No defect reproduced; production remained read-only. Existing listener tests
cover vtable dispatch, GetAllParameters and orientation, rather than this exact
getter after an immediate distance change with an allocated shared output.

`test/test-ds3d-listener-distance-shared-output.js` initializes an authored PE
and calls published DLL exports and COM thunks through compiled x86. It creates
only a primary CTRL3D buffer and its listener, sets slot 11 DistanceFactor to
FLOAT 2.5 with DS3D_IMMEDIATE, then calls slot 4 GetDistanceFactor once with a
linear destination and once with a real HeapCreate(HEAP_SHARED)/HeapAlloc
destination. Both return DS_OK and independent literal bytes `00002040`.
No Play, secondary buffer, audio clock or AllParameters oracle is used.

Each focused run makes 36 public calls and exactly two getter queries. Checks
cover full active/inactive 64-byte allocations, a 73-byte shared decoy, full
48-byte descriptor and IID allocations, COM output tail, 4096-byte stack,
128-byte code allocation, stdcall cleanup, nonvolatile registers, zero retained
or overflowed spans, unchanged listener state and complete COM/shared heap/DLL/
guest cleanup. Audio and clock calls remain zero.

Validation: mandatory locked build passed; canonical and compatibility modules
both pass the new test. The original listener GetAllParameters shared test passes
16 public calls. All 152 captured compiler-input hashes matched the sampled tree.
The focused test also passes with the already retained committed-WAT module and
host/JSON isolation from `b066b8b2694a9d76981a2d02c0d66a5cc091a1aa`, establishing
independence from foreign WIP. Getter and setter match committed source.
Exact hashes, existing retained-module references, source diff and own-file
patches are recorded in the run; no redundant module copies were made.

Limits: the initial metadata read exceeded Node's default buffer and was
corrected before proceeding. Two preliminary scopes used overescaped shell
arguments; their logs and successful receipts are retained, but final evidence
uses the corrected literal argument vector. Free-space sampling cannot prove
continuous global headroom: neighboring workers reported transient dips below
6 GiB during this task. Our finite emulator scopes sampled above that floor;
the build was not disk-monitored. No native Windows behavior, audible output,
timing, browser/gameplay or broader DirectSound qualification is claimed.
No boxes, workers, Wine reference or deployment were used.

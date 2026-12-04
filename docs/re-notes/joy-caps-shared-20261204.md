# Joystick capability shared-output prerequisite, 2026-12-04

Stopped because the configured emulated joystick prerequisite is absent. This is Windows 98 emulator game/API compatibility work; guest input is emulated and no real host input was accessed.

Inspected existing coverage before authoring: `test/test-joy-get-dev-caps.js` checks no-driver results, invalid ID/null-pointer results, stdcall cleanup and unchanged output. `test/test-joy-get-pos-ex-mapping.cjs` checks JOYINFOEX input mapping with the existing unplugged-device policy; it does not provide configured capability output. Neither test was executed in this static prerequisite stop.

In `src/09a3-handlers-audio.wat`, `handle_joyGetNumDevs` returns zero. `handle_joyGetDevCapsA` returns MMSYSERR_INVALPARAM (11) for invalid arguments or MMSYSERR_NODRIVER (6) otherwise, without writing capability bytes or consulting configuration. `src/api_table.json` registers A, with no W entry. There is no successful configured capability output to compare between linear memory and an actual HeapCreate/HeapAlloc HEAP_SHARED allocation. No capability literals or opaque output expectations were invented.

Production remained read-only; no defect was reproduced, no function ownership claimed, and no new test was created. Full allocation, inactive-buffer, stack, ABI, span and heap/DLL/guest cleanup checks are unexercised because no fixture ran. No build was run and no code commit is proposed. Foreign WIP is preserved.

Evidence: `scratch/runs/20261204-refill-1235-joy-caps-shared/`: inspected source hashes, exact relevant working-tree diff, handler excerpt, prerequisite checks and reverse-checked note patch. No tested module exists; no module copy, emulator slot, worker, browser, game, Wine reference, deployment or box was used. Box ID/state/expiry/create/stop receipt are null.

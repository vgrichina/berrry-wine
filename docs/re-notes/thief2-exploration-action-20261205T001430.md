# Thief II ordinary exploration: budget lock timeout

Evidence: `scratch/runs/20261205T001430-thief2-exploration-action/`.
This was Windows 98 emulator compatibility engineering using ordinary game
controls. **No new gameplay, restore, exploration action or save occurred.**

The single exclusive-budget acquisition used `flock -w 120` on
`/tmp/wine-ordinary-progress-budget.lock`. It expired with exit 1 before
acquisition. At the final holder observation, Commandos owned the lock through
flock PID 3100578 and shell PID 3100954, corroborated by its board ownership.
No Thief II guest, native supervisor, emulator slot or control endpoint started.
No further admission attempt was made. Commandos subsequently reported release;
this closed attempt was not reopened.

Free-space samples of 6,885,441,536 and 6,815,485,952 bytes exceeded the revised
6,500,000,000-byte admission threshold. The blocker was lock availability, not
an assertion that the earlier 1.4 GB corpus forecast still applied. The new
rule serializes that forecast with ordinary work. The runtime disk allocation
was zero. Only small required documentation, preparation and closeout metadata
were written after refusal, without acquiring the budget lock. No continuous
disk monitor ran; sampled free space cannot prove the 6 GB floor at all times.

The retained recovery remains exact-module `1ed327e` S6154 from
`20261204-thief2-objective-progress`: historical dark torch and ammo 8. Its
fingerprint requires the original save-export destination; a future authorized
runtime must protect predecessor exports while retaining normal restore
admission. This task read the recovery notes but did not repeat the offline
container/media/source audit or claim current runtime equivalence. There was
no opening replay, guest patch, cheat or production fix.

The fresh nested perf entry at
`scratch/perf-suite/thief2_demo/exploration-action-20261205T001430/thief2_demo/`
is preparation only. No WARP interval, replay hash, CPU/FPS, browser, audio or
mission-objective result exists. Both prior closed WARP scopes remain untouched.
No benchmark box was created: ID, state, expiry and stop receipt are null.
The failed lock waiter is closed and held no lock; no own guest resources need
cleanup. Documentation-only publication requires no emulator build or runtime
test. The requested visible-progress goal remains unachieved.

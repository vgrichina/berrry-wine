# Original BMG Moto Racer demo recovery

**UNREADY for performance.** No installed gameplay WASNAP or WARP exists.
See the [original installer investigation](../../../../re-notes/moto-racer-original-8296-20261218.md).

Reuse the single retained archive:
`scratch/runs/coordinator-motoracer-intake-20261218T1825Z/MOTORACE.rar`.
Require 20,090,906 bytes and SHA-256
`1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33`.
Recovery source: `https://archive.org/download/MOTORACE/MOTORACE.rar`.
Archive-published MD5 is `b6dc81c3845cc98171085e7e787deede`; SHA-1 is
`84d38bd53f996700989d02a16c8bc861d278f3ef`. This identifies the Archive object;
publisher-original wrapper provenance remains unresolved. The actual BMG
Speed Bay/Dirt Arena demo differs from EA's later Fun Fair/Sea of Sand demo.
Keep the Delphine/BMG notices. This recipe authorizes no public hosting.

Use `lsar -t -j` and `unar`, since this box's 7-Zip lists the RAR but cannot
decode 14 original members. Stage only its original 16 setup members
(21,031,020 bytes); do not pre-expand the 34 MB DATA.Z game payload.
The retained run's `stage.cjs` checks every outer CRC/length and records SHA-256.
Its temporary `setup/` was removed after verification; regenerate only those
16 files with that script before using the retained browser reproducer.
`SETUP.EXE` must be 47,616 bytes, SHA-256
`321f5230b44b427cf691254f16e8b96c9828c39b016d94ee8084b8bdadb8c723`.

Launch that original NE `SETUP.EXE` from `C:\MOTOSET`, with every original
companion at the same guest directory. Use a fresh browser, explicit
`/opt/google/chrome/chrome`, canonical module and matching generated map,
normal Threads Auto/clocks/quality, finite detached native supervision,
actual weighted emulator locks, >=2.5 GB available RAM, >1.5 GB free disk and
the normal 1.55 GB running guard. Honor the live messageboard queue.
The run-local controller serves only these original setup members through
its private HTTP endpoint and a temporary app entry; it seeds no installation.

The original setup must create the installed files, registry and launch icon.
Check installed hashes against intake `files.json`, follow that actual icon,
enter solo race, demonstrate owned acceleration/steering and visible progress,
then normal Quit. None of those outcomes is established by this preparation.
Never repair the stale FallDemo names in SETUP.PKG, bypass the installer,
launch an extracted DEMO.EXE, patch the guest, fake an API result, or seed settings.
A failed scope is terminal; close it and do not reuse its endpoints.

Preparation metadata:
`scratch/perf-suite/moto-racer-original-8296/moto_racer_bmg_demo/recipe.json`.
External benchmark box ID/state/expiry/stop receipt are all null.

Observed first blocker on canonical module SHA-256
`b148c091db626a7628ec161bd60dc3ee74d0c79d68525924b92f0205adc7c323`:
original preparation at 81%, generated Win16 installer task calls
`USER.111 SendMessage(HWND_BROADCAST, 0xC001, 0, 0)`; the explicit
`win16_broadcast_start` foreign-owner guard traps before delivery. The final
run-local passive observer confirms calling-instance module/ordinal and the
Wasm stack. No API fix, normal installation, race or normal Quit is claimed.

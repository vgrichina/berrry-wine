# Original MechCommander demo preparation

**UNREADY.** The normal browser launches the unchanged original InstallShield
wizard and passes its dependency checks without a clock/CPU override. A native
common-dialog input defect discarded clicks on an unfocused button; the generic
modal-pump correction has a baseline-failing/fixed-passing input regression.
The original rerun confirms the repaired No mouse click advances copying.
Installation then failed requesting `DATA\SPRITES\RIGHTARMS.PAK`, which is absent from this ZIP;
its literal names include `RIGHTA~1.PAK` and `RIGHTA~2.PAK`. Do not guess aliases.
No completed installation, mission, owned-mech movement/fire, normal game Quit,
gameplay WASNAP, WARP, runnable benchmark or CPU/FPS claim.

See the [browser investigation](../../../../re-notes/mechcommander-browser-8216-20261218.md)
and [earlier CLI result](../../../../re-notes/mechcommander-original-8200-20261218.md).
The CLI bootstrap deadline result does not describe normal-browser capacity.
Actual schema-valid preparation entry:
`scratch/perf-suite/mechcommander-original-8200/mechcommander_demo/recipe.json`.

Recover unchanged `MCDEMO.zip` from
`https://archive.org/download/MCDEMO/MCDEMO.zip`, 110187888 bytes, SHA-256
`14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519`.
Reuse `scratch/runs/mechcommander-8200-20261218/MCDEMO.zip` while present.
Recheck all 91 member CRCs/paths and complete hashes. This third-party wrapper
includes German INFO.TXT; publisher byte authenticity and public redistribution
permission are not established. No alternate edition or guessed source rename
is a valid original-install result.

The browser harness under `scratch/runs/mechcommander-browser-8216-20261218/`
serves individual original ZIP members lazily and registers its local app only
at runtime. It does not expand the source tree or edit DESKTOP_APPS/public assets.
Use fresh directories/endpoints, finite native supervision, two weighted slots
for installer parent/child, RAM admission and the normal 1.55 GB disk guard.
The failed-copy inventory measured 60 installed-prefix files / 40072727 bytes
in memory; no installed prefix was persisted. Keep more than 1.5 GB actual
free disk and measure output before persisting it.

Ordinary installation and real mission input must succeed before saving and
verifying a gameplay snapshot or capturing fixed WARP work. Final CPU
comparisons require a quiet benchmark box. None was created; box ID, state,
expiry and stop receipt are null.

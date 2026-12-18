# Requiem original-source preparation — 2026-12-18, worker 8584

**UNREADY for performance measurement.** The exact documented original
installer authenticated all 659 installed members by byte comparison, with
no fixture writes. Package/member hashes and the download recovery recipe are
retained in `scratch/runs/requiem-source-gameplay-8584-20261218/`.

No gameplay snapshot, verified restore, WARP replay or CPU measurement is
available. Runtime outcomes are described in the
[game investigation](../../../../re-notes/requiem-demo.md).

The full locked canonical build passed, but the finite 600-second admission
queue expired below the explicit 2.0 GB disk launch threshold. Zero originals
launched; firing/ammo consumption, environment interaction and normal Quit
remain untested. Source authentication is complete and no historical catalog
recovery is required before a future admitted task.

```sh
node tools/perf-suite.js validate --suite=scratch/perf-suite/requiem-source-gameplay-8584
```

Expected: zero measurement recipes and one preparation. Measurement must
refuse this entry. No timing or performance claim follows from source
authentication, a build or a browser observation.

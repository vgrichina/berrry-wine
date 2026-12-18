# Civilization III: memory8112 continuation

Status: **UNREADY for performance**. The host-memory regression fixture is not city/unit gameplay, a gameplay WASNAP or a WARP. No CPU timing or FPS claim follows from it. See [the dated investigation](../../../../re-notes/civ3-wise-memory-8112-20261218.md).

Recover the unchanged 398157168-byte original installer using `node tools/fetch-civ3-installer.cjs` and its documented normal public workflow if necessary. Full SHA-256 must be `d0207027cf0ace1818d299db8c2b65f3a57067867cbe756d4dc6fa6d3aa96aad`; SHA-1 must be `f9dfca4e525df25ce0667588da6fb51246fb3ba1`. The maintained destination is `test/binaries/candidates/civilization-3-demo/Civ3-GameoftheYear.exe`. No host-reconstructed installed tree or modified game/trial/activation bytes are inputs.

Use canonical Git plus the streaming/private-adoption change, matching host JS and WASM, excluding shared peer WIP. The evidence run records the exact source base, owned/relevant patches, selected module and run-local canonical preload. Source recovery is from Git, not a copied checkout.

Run the ordinary installer through its observed Welcome, License, Destination, Program Manager Group and Start Installation controls. Reserve two weighted emulator slots for the original decoder child; check RAM admission and use finite native supervision and the physical disk floor. A partial VFS is a diagnostic/recovery input only. Reinstalling over it can fail the real free-space check. A fresh RAM-only VFS avoids duplicate host writes while testing the handoff; report its durability limitations separately. Preserve all guest file bytes/metadata and normal completion merging. Registry export and full setup completion must be observed before an installation claim.

The run's `closed-log-recovery/recovery-map.jsonl` and `recover.cjs` recover the two losslessly compressed closed diagnostics byte for byte. The run’s `closed-overlay-recovery/` similarly recovers its closed scope-1 overlay index. The preserved predecessor partial overlay remains separately identified; it has no final setup registry and is not installed. Do not mix partial registry exports from different scopes.

After authentic setup and original game startup succeed, prove normal city/unit input before saving gameplay state. Only earned gameplay WASNAP/WARP, verified exact restore, fixed replay work and quiet-box measurements can establish READY. No APPS/DESKTOP_APPS registration or public deployment is part of this support change. No bench box was created; ID/state/expiry/stop receipt are null.

The final candidate passed two unchanged original-decoder handoffs without OOM. The last fresh run converted at least 505 of 635 Ogg inputs before its physical disk guard stopped it at 1,546,506,240 free bytes. This is authentic partial conversion, not completed setup or a playable installation. Provide stable additional headroom before the next fresh run; retain the existing guard and never reuse a closed endpoint.

# Civilization III original trial installer recovery, 2026-12-18

`node tools/fetch-civ3-installer.cjs` recovers the original GOTY trial installer
to the existing preparation destination. `--plan` and `--status` are read-only.
The helper refreshes the normal [Gamepressure download workflow](https://www.gamepressure.com/download/sid-meiers-civilization-iii-game-of-the-year-edition-demo/zfaf8):
open the page, submit its free-download form with the same public session,
wait the advertised countdown, then submit the download form. Generated CDN
links and session cookies are not stored in Git. No page JavaScript is executed.

The full download must match the preparation metadata: **398,157,168 bytes**,
SHA-1 `f9dfca4e525df25ce0667588da6fb51246fb3ba1` and SHA-256
`d0207027cf0ace1818d299db8c2b65f3a57067867cbe756d4dc6fa6d3aa96aad`.
These are retained original-package recovery identities, not publisher
signatures or installed-file identities. The earlier preparation history is
in [the source note](civilization-3-demo.md).

Existing valid media are verified without network access. Existing invalid or
partial files, fetch locks and concurrent sync files are preserved. Downloads
stream into an owned temporary file and publish without replacing a destination.
Page and package byte limits, request deadlines and the host's 1.5GB free-disk
floor apply; a failed fetch removes only its owned temporary state.

The command never extracts, installs or launches the game. A successful exit
verifies only the original installer; the returned preparation still says
`registeredApp: false`, `local.complete: false` and `gameplayReady: false`.
Allow additional physical disk space for installation separately. The existing
`tools/fetch-fixture.js civilization_3_demo_preparation` remains a read-only
planner and now names the separate recovery command.

Validation uses synthetic package identities and streams, never executes guest
bytes, and covers the normal forms/session/wait, both hashes, corrupt/truncated
and oversized responses, source changes, partial media, locks, falling disk
headroom and concurrent sync. Live link resolution and the retained original
package are checked separately without downloading another copy.

The 22 focused checks and 108 existing fixture-recovery checks pass. The
required Node 24 locked full build passes. Earlier interrupted build and
supervisor-argument failure records remain in the evidence directory.

Evidence: `scratch/runs/coordinator-civ3-fetch-tool-20261218T1400Z/`.

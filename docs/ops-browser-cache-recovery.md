# Recover the optional Puppeteer browser cache

On 2026-12-18, the coordinator evicted the unused Chrome-for-Testing
**152.0.7977.42** download cache to recover about409MB while original game
runs were reaching the disk guard. The installed `/opt/google/chrome/chrome`
was unchanged. All active game drivers used that explicit executable.

Default Puppeteer25.7.0 points at
`/home/user/.cache/puppeteer/chrome/linux-152.0.7977.42/chrome-linux64/chrome`.
That optional cache must be restored before relying on its old default binary.
Do not silently substitute another browser version for a retained run.

The [official versioned download](https://storage.googleapis.com/chrome-for-testing-public/152.0.7977.42/linux64/chrome-linux64.zip)
returned HEAD200 with Content-Length193,992,440. Its URL agrees with the
installed `@puppeteer/browsers` URL builder. Google's
[Chrome-for-Testing documentation](https://github.com/GoogleChromeLabs/chrome-for-testing)
describes the versioned download catalog.

Recovery evidence is in
`scratch/runs/coordinator-unused-browser-cache-20261218T1754Z/`:

- `inventory.json`: all303 original file identities/SHA-256 values or symlink
  targets, source URL and observed response metadata.
- `recover.cjs --restore`: installs that exact browser/platform/build, then
  checks every recorded byte digest and symlink target. Run from repository
  root with Node. Without `--restore`, it only verifies an existing cache.
- `README.txt`: recovery instructions. Preserve it, the inventory and script;
  they are recovery dependencies, not disposable old run logs.

Allow space for both the downloaded ZIP and expanded cache while preserving
the1.5GB free-space floor. The recovery script checks this before installation.
No reinstallation was performed during cleanup because it would undo the
space recovery; the existing cache passed the full verifier before eviction.

The eviction checks found no references in privileged process executable,
memory-map or file-descriptor scans, rechecked each file's stat and digest,
and verified the installed system Chrome digest was unchanged afterward.
No game input, tested module, evidence archive or live database was removed.

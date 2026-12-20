# Browser startup session-bus delay, 2026-12-20

P1 Diablo and the existing P0 authored coordinate check both failed before Chrome returned a browser/page, at the unchanged15-second Puppeteer startup limit. The old scopes remain failed and closed. This is host browser setup, not an emulator or game speed result.

Read-only diagnosis used Chrome151.0.7922.108. Its version command completed in15.21s; disabling crash reporting still took15.11s. Omitting only inherited DBUS_SESSION_BUS_ADDRESS from the child environment reduced the same command to0.99s. A fresh ordinary Puppeteer launch with the same15000ms limit then took1045ms, opened about:blank and closed with exit0/no leaked descendants. No timeout, game setting, browser renderer flag, executable or global session environment changed. The address itself is not recorded.

For a new headless automation scope on this box, copy process.env, delete DBUS_SESSION_BUS_ADDRESS in that copy, and pass the copy as puppeteer.launch's env. An equivalent process-local invocation is env -u DBUS_SESSION_BUS_ADDRESS node <owned-harness>. Do not globally remove the desktop session bus or reuse a failed browser endpoint. Diagnostic evidence: scratch/runs/P1-browser-startup-diagnostic-20261220.

## Existing P0 coordinate helper now exercised

A separate fresh authored-only browser scope used that child environment correction, unchanged90s primary/20s cleanup limits and two emulator locks. The39 pure geometry/bridge controls passed. Through the actual DOM input bridge, one movement reached backing/guest231,173; the authored PE set its title to Canvas point231,173 PASS. Stale/covered geometry delivered no input. Normal Stop, memory release, Worker retirement, browser wait and both pipe EOFs passed; native supervisor exit0, no leaks. This proves the coordinate helper in its authored fixture, not a game release or benchmark.

The full locked Node24 build and web-input-probe HTTP/range checks passed. The new maintained test is discovered in the unit tier; --live is its separately bounded authored-browser mode. Evidence: scratch/runs/P0-canvas-env-fixed-20261220. Historical9344 and the first P0 browser startup failures stay recorded. No guest binary was patched, no real user input was captured, no game was run and no benchmark box was created by this check.

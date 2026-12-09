#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TEST_NAME = /^(?:test-[A-Za-z0-9._-]+|[A-Za-z0-9._-]+\.test)\.js$/;

// test-mmx-x87-alias.js and test-mmx-x87-images.js exercise literal opcode
// fixtures against the normal build module; both belong to the default unit tier.
// test-x87-fist-precision-status.js and test-mmx-copy64-alias.js also use
// normal production defaults and belong to the default unit tier.
// test-x87-frndint-image.js, test-x87-image-compare.js and
// test-x87-adjacent-compare.js use embedded literals and production defaults.
// test-x87-sign-exchange.js and test-x87-scale-image.js use literal images
// and production defaults, so the normal unit tier includes both.
// test-x87-fscale-exact-subnormal.js, test-x87-fscale-rounded-subnormal.js,
// test-x87-extract-image.js and test-x87-fxam-image.js likewise use embedded
// literal images and production defaults in the normal unit tier.
// test-x87-extract-subnormal.js and test-x87-compare-subnormal.js use embedded
// masked canonical finite literals and production defaults in the unit tier.
// test-x87-fxam-subnormal.js uses embedded canonical image literals and
// production defaults in the unit tier.
// test-x87-extract-zero.js uses embedded canonical image literals and
// production defaults in the unit tier.
// test-x87-extract-special.js and test-x87-scale-special.js use embedded
// canonical special image literals and production defaults in the unit tier.
// test-x87-sqrt-special.js uses embedded canonical special image literals
// and production defaults in the unit tier.
// test-x87-sqrt-exact.js uses bounded embedded exact-root literals by default;
// selected + sweep explicitly cover the full normal exponent qualification.
// test-x87-fcmov-images.js uses bounded canonical image literals by default;
// an explicit full matrix also covers all retained PC/RC and status seeds.
// test-x87-sqrt-subnormal.js uses bounded exact subnormal literals by default;
// explicit full covers all legal PC/RC modes and retained status seeds.
// test-x87-sqrt-rounded.js uses 13 bounded normal literals in binades 0,1,2,48;
// explicit full covers 2376 rows across legal PC/RC and nine status seeds.
// test-ascii-adjust.js has bounded defaults; full covers AAA/AAS and AAD,
// including same-address cache paths and focused AAM/AAD interaction.
// test-aam-lock.js uses a bounded authored AAM matrix in the unit tier,
// including cold/cached LOCK rejection and unprefixed base-zero exceptions.
// test-xlat-fs.js covers FS decoys, changing cached FS bases, and preserved
// ordinary/code16 execution and unsupported PE32 address67 rejection.
// test-rotate-count.js covers bounded ROL/ROR counts, full-cycle CF,
// defined flags, raw zero-count state, and actual cold/cache execution.
// test-bit-zf.js covers preserved ZF, CF/data, signed bitstring indexes,
// real flag producers and full state guards on actual cold/cache paths.
// test-cmps-fs.js covers FS source/ES destination, repeat termination, DF,
// zero-count state and changed operands at the same cached instruction address.
// test-pop-memory-stack-address.js covers old stack reads, post-increment ESP
// destinations and PUSH/POP ESP controls in the default portable unit tier.
// Most tests are fast, in-process UNIT tests. Browser/application tests use
// test-decimal-adjust.js uses a bounded embedded matrix in the unit tier;
// explicit full/excluded/control modes cover the exhaustive qualification.
// stable filename conventions so adding one does not require a second commit
// to a central manifest. These patterns are deliberately conservative: an
// unmatched test stays in the pre-commit tier instead of silently disappearing
// from it.
const E2E_PATTERNS = Object.freeze([
  /(?:-web|-gameplay|-candidate|-installer|-installers|-installed|-dosbox|-scummvm)\.js$/,
  /^test-(?:wordpad|mspaint|notepad|calc|winamp|pinball|spider|solitaire|freecell|funtris)-/,
  /^test-(?:minesweeper|taskman|web|cli|control|winrar|winhelp|cwordzap|cursor|blobby|empipe|generated)-/,
  /^test-win16-(?:dde|dialog|entertainment|hearts|idlewild|jigsawed|menus|minesweeper|pipe|solitaire|vb|web|wep)/,
  /^test-find-(?:cancel|mouse|typing)/,
  /^test-vlan-(?:browser|loopback|match|tetrinet)/,
  /^test-worker-(?:guest|thread-stuck-detect)/,
]);

// Names caught by an E2E convention whose implementation is intentionally a
// fast structural/in-process check. Keeping this list small and validated is
// the cost of useful broad conventions without evicting unit coverage from
// `run-all.sh quick`.
const UNIT_EXCEPTIONS = Object.freeze([
  'test-cli-fault-lifecycle.js',
  'test-control-variant-gate.js',
  'test-pinball-web-lifecycle.js',
  'test-retina-scale2x-web.js',
  'test-solitaire-web.js',
  'test-web-fullscreen-consent.js',
  'test-web-page-fullscreen.js',
  'test-web-pinball-assets.js',
  'test-web-pwa-metadata.js',
  'test-web-touch-input.js',
  'test-winhelp-wat-parser.js',
]);

// Existing integration tests whose older names predate the conventions. New
// tests should prefer a descriptive -web/-gameplay/-candidate suffix instead
// of growing this compatibility list.
const E2E_EXCEPTIONS = Object.freeze([
  'test-about-cancel.js',
  'test-aoe-menu.js',
  'test-baldurs-gate-demos.js',
  'test-bricks-drag.js',
  'test-caesar3-fullscreen-metrics.js',
  'test-class-menu-from-dll.js',
  'test-combobox-pinball.js',
  'test-cruel-maximized-launch-layout.js',
  'test-cs-owndc-stats-font.js',
  'test-d3d-vs20-loop-glsl.js',
  'test-d3dim-globe-texture-cache.js',
  'test-deus-ex-demo.js',
  'test-diablo-shareware-art.js',
  'test-dos-corpus-live-page.js',
  'test-entertainment-menu-client-layout.js',
  'test-fontview.js',
  'test-gdi-stock-select.js',
  'test-help.js',
  'test-heroes3-demo-launch.js',
  'test-icewind-dale-demo.js',
  'test-les-flat.js',
  // Assigned audit fixture name; full-module public COM and browser pixels.
  'test-legacy-texture-rendered-contract.js',
  // Explicit prebuilt full-module public COM pixels and retained provenance.
  'test-legacy-mirror-uv-contract.js',
  'test-legacy-mirror-gpu-worker-contract.js',
  'test-legacy-public-mip-webgl.js',
  'test-legacy-addressed-mip-cube.js',
  'test-legacy-dimensional-vertex-buffer.js',
  'test-legacy-processvertices-dimensional.js',
  'test-legacy-processed-texture-transform.js',
  'test-legacy-generated-reflection-contract.js',
  'test-legacy-generated-projected-contract.js',
  'test-legacy-generated-normal-reflection-projected.js',
  'test-legacy-strided-dimensions.js',
  'test-listbox-ownerdraw.js',
  'test-local-candidates-playability.js',
  'test-mplay32-dual-mode.js',
  'test-nethack-win32.js',
  'test-notepad.js',
  'test-open-cancel.js',
  'test-pyramid-menu.js',
  // Historical IW names retained for archived commands; require an admitted
  // native module and must not enter the ordinary pre-commit unit tier.
  'test-receiver-retirement-native.js',
  'test-regedit-deep.js',
  'test-scoped-dll-native.js',
  'test-shell-arrange-windows.js',
  'test-skifree-showwindow-startup.js',
  'test-sound-recorder-audio.js',
  'test-statusbar-surface.js',
  'test-sysmon-perfstats.js',
  'test-tapi-line-init.js',
  'test-tetrinet-connect.js',
  'test-tworld-launch.js',
  'test-volume-control-audio.js',
  'test-wat-windowposchanged.js',
  'test-winamp.js',
  'test-window-show-state.js',
  'test-wm-setcursor-on-show.js',
]);

const SMOKE_TESTS = Object.freeze([
  'test-all-exes.js',
  'test-d3dim-globe-go-menu.js',
  'test-d3dim-globe-render-menu.js',
  'test-d3dim-viewer-open-web.js',
  'test-d3dim-viewer-selection.js',
  'test-notepad-dialogs.js',
]);

// A quarantined test remains visible to the manifest gate but is not run. Map
// it to a measured failure reason; an empty reason is rejected. Empty is the
// desired state.
const QUARANTINE_REASONS = Object.freeze({
  'test-legacy-projection-fog-composition.js':
    'Obsolete harness, pending owner decision to delete or rewrite (issue #43): it splices into the queued held-native-Worker ' +
    'block of test-legacy-projected-coordinate-contract.js (seam "await setState({...state,flags:0,selector:0,matrix:identity});"), ' +
    'which 51ca79f5d removed with the old JS D3DIM GPU path, and its --wasm route asserts held-command immutability and ' +
    'queued records only that path produced. test-legacy-variable-q-fog.js reuses this fixture (SKIPs in CI for calc.exe).',
  'test-named-event-reserved-cli.js':
    'Obsolete pre-fix reproducer, pending owner decision (issue #43): its own banner says "BLOCKER reproducer, not reservation/CLI ' +
    'acceptance"; it slices the old wh.wait_single = (handle, timeout) => { adapter, which e4cf85551 replaced (it now takes an entry), ' +
    'and asserts the pre-fix behaviour. Current acceptance: test-named-event-cli-end-to-end.js, test-named-event-cli-reservation-regressions.js.',
  'test-named-event-worker-entry-boundary.js':
    'Obsolete consumer-boundary diagnostic, pending owner decision (issue #43): slices the same pre-e4cf85551 wh.wait_single adapter ' +
    'and asserts the pre-fix behaviour; covered now by test-named-event-cli-end-to-end.js.',
  'test-named-event-finite-single.js':
    'Historical old-ABI suite (issue #43): standalone it slices the pre-e4cf85551 wh.wait_single adapter. Keep the file: ' +
    'test-named-event-cli-reservation-regressions.js loads it as a module and rewrites it for the current ABI, which is where it runs.',
  'test-legacy-count1-texture.js':
    'Obsolete harness, pending owner decision (issue #43): same seam as test-legacy-projection-fog-composition.js ' +
    '("setState({...state,flags:0,selector:0,matrix:identity})"), which no base fixture contains since 51ca79f5d deleted the JS D3DIM GPU path.',
  'test-legacy-generated-coordinate-contract.js':
    'Obsolete harness, pending owner decision (issue #43): same deleted 51ca79f5d seam as test-legacy-count1-texture.js.',
  'test-d3dim-command-wait-handoff-web.js':
    'Obsolete harness, pending owner decision (issue #43): expects a D3DIM flip to open link._renderLegacyEndpoint ("actual render ' +
    'endpoint"), but D3DIM runs only through the GPU stream ($d3dim_gpu_call -> $d3dim_gps_call) and never reaches that endpoint ' +
    '(lib/guest-thread-host.js). host.js armD3dimPublicationObservation still requires it, so that instrumentation is dead for D3DIM.',
  'test-d3dim-publication-live-arm-web.js':
    'Obsolete harness, pending owner decision (issue #43): same legacy render endpoint as test-d3dim-command-wait-handoff-web.js.',
});

const unitExceptions = new Set(UNIT_EXCEPTIONS);
const e2eExceptions = new Set(E2E_EXCEPTIONS);
const smokeTests = new Set(SMOKE_TESTS);

function normalizeTestName(relative) {
  const normalized = String(relative).replace(/\\/g, '/');
  const base = path.posix.basename(normalized);
  return TEST_NAME.test(base) ? base : null;
}

function conventionTier(base) {
  return E2E_PATTERNS.some(pattern => pattern.test(base)) ? 'e2e' : 'unit';
}

function classifyTest(relative) {
  const base = normalizeTestName(relative);
  if (!base) return null;
  if (Object.prototype.hasOwnProperty.call(QUARANTINE_REASONS, base)) return 'quarantine';
  if (smokeTests.has(base)) return 'smoke';
  if (unitExceptions.has(base)) return 'unit';
  if (e2eExceptions.has(base)) return 'e2e';
  return conventionTier(base);
}

function discoverTests(root = ROOT) {
  return fs.readdirSync(path.join(root, 'test'), { withFileTypes: true })
    .filter(entry => entry.isFile() && TEST_NAME.test(entry.name))
    .map(entry => `test/${entry.name}`)
    .sort();
}

function validateTiers(root = ROOT) {
  const errors = [];
  const actual = discoverTests(root);
  const actualBases = new Set(actual.map(file => path.posix.basename(file)));
  const configured = [
    ...UNIT_EXCEPTIONS,
    ...E2E_EXCEPTIONS,
    ...SMOKE_TESTS,
    ...Object.keys(QUARANTINE_REASONS),
  ];
  const seen = new Set();
  for (const base of configured) {
    if (seen.has(base)) errors.push(`${base} appears in more than one explicit tier list`);
    seen.add(base);
    if (!actualBases.has(base)) errors.push(`${base} is an explicit tier entry but no test file exists`);
  }
  for (const base of UNIT_EXCEPTIONS) {
    if (conventionTier(base) !== 'e2e') errors.push(`${base} is a redundant UNIT exception`);
  }
  for (const base of E2E_EXCEPTIONS) {
    if (conventionTier(base) !== 'unit') errors.push(`${base} is a redundant E2E exception`);
  }
  for (const [base, reason] of Object.entries(QUARANTINE_REASONS)) {
    if (!String(reason).trim()) errors.push(`${base} is quarantined without a measured reason`);
  }

  const tiers = { unit: [], e2e: [], smoke: [], quarantine: [] };
  for (const file of actual) {
    const tier = classifyTest(file);
    if (!tier || !tiers[tier]) errors.push(`${file} was not assigned to a known tier`);
    else tiers[tier].push(file);
  }
  const placed = Object.values(tiers).reduce((sum, files) => sum + files.length, 0);
  if (placed !== actual.length) {
    errors.push(`placed ${placed} tier entries for ${actual.length} test files`);
  }
  return { actual, errors, tiers };
}

function main() {
  const command = process.argv[2] || '--check';
  const result = validateTiers();
  if (result.errors.length) {
    for (const error of result.errors) console.error(`test tiers: ${error}`);
    process.exitCode = 1;
    return;
  }
  if (command === '--check') {
    const { unit, e2e, smoke, quarantine } = result.tiers;
    console.log(`test tiers: OK (${result.actual.length} files: ` +
      `${unit.length} unit, ${e2e.length} e2e, ${smoke.length} smoke, ` +
      `${quarantine.length} quarantined)`);
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(result.tiers, command)) {
    console.error('usage: tools/test-tiers.js [--check|unit|e2e|smoke|quarantine]');
    process.exitCode = 2;
    return;
  }
  process.stdout.write(result.tiers[command].join('\n') +
    (result.tiers[command].length ? '\n' : ''));
}

if (require.main === module) main();

module.exports = {
  E2E_EXCEPTIONS,
  E2E_PATTERNS,
  QUARANTINE_REASONS,
  SMOKE_TESTS,
  TEST_NAME,
  UNIT_EXCEPTIONS,
  classifyTest,
  conventionTier,
  discoverTests,
  normalizeTestName,
  validateTiers,
};

'use strict';

// Dashboard consumer of the maintained recovery planner. Never fetch, execute
// installers or infer acquisition from a source page or a distribution hash.
const {loadInputs, plan, PREPARATIONS = {}} = require('../tools/fetch-fixture');
const fs = require('node:fs');
const path = require('node:path');
const INSTALLED_VERIFICATIONS = new Set(['registered-inventory-size-and-sha256',
  'recorded-size-and-sha256-all-three-payloads', 'all-25-historical-installed-size-sha256-identities']);
const quoted = value => "'" + value.replaceAll("'", "'\\''") + "'";
function command(appId, mode = '--plan') {
  return `${quoted(process.execPath)} tools/fetch-fixture.js ${quoted(appId)}${mode ? ' ' + mode : ''}`;
}
function inspect(appId, inputs, candidateId) {
  try {
    const p = plan(appId, inputs);
    const recorded = inputs.manifest.candidates.find(c => c.id === candidateId);
    const packages = (recorded?.packages || []).map(pkg => ({url: pkg.url, size: pkg.size ?? null,
      sha1: pkg.sha1 || null, sha256: pkg.sha256 || null, type: pkg.type || null,
      localState: 'not-assessed', pinProvenance: 'recorded-candidate-package; not installed payload identity'}));
    const verified = p.local?.complete === true && INSTALLED_VERIFICATIONS.has(p.local.verification);
    const invalid = !!p.local?.invalid?.length;
    const absent = !!p.local?.missing?.length || p.local?.missingManifest === true;
    return {appId, plannerStatus: p.status, reason: p.reason || null,
      registeredApp: p.registeredApp ?? true, registeredPreparation: p.registeredPreparation === true,
      payloadVerification: verified ? 'verified' : invalid ? 'invalid' : absent ? 'incomplete' : 'present-unverified',
      installedComplete: p.local?.complete === true, verification: p.local?.verification || null,
      missing: p.local?.missing || [], missingManifest: p.local?.missingManifest === true, invalid: p.local?.invalid || [],
      package: p.recovery?.package || (p.recipe ? {url: p.recipe.url, size: p.recipe.size,
        ...p.recipe.hashes, localState: 'not-assessed'} : packages.length === 1 ? packages[0] : null),
      recordedPackages: packages,
      historicalAcquisition: p.recovery?.historicalAcquisition || null,
      acquisition: p.recovery?.acquisition || null,
      records: p.recovery?.records || [], steps: p.recovery?.steps || [],
      planCommand: command(appId),
      fetchCommand: p.status === 'files-not-local-known-recipe' ? command(appId, '') : null,
      automaticRecovery: p.status === 'files-not-local-known-recipe',
      scope: 'Distribution identity is separate from installed payload verification; neither certifies gameplay.'};
  } catch (error) {
    return {appId, plannerStatus: 'invalid-or-unreadable', payloadVerification: 'invalid',
      installedComplete: false, reason: error.message, planCommand: command(appId),
      fetchCommand: null, automaticRecovery: false, missing: [], invalid: [], records: [], steps: []};
  }
}

function freshInputs(metadataRoot, root) {
  // Match the reader's fresh registry view without retaining an obsolete
  // registry in Node's module cache after another worker updates apps.js.
  const file = require.resolve(path.join(metadataRoot, 'lib/apps.js'));
  const cached = require.cache[file];
  delete require.cache[file];
  try { return {...loadInputs(metadataRoot), root}; }
  finally {
    if (cached) require.cache[file] = cached;
    else delete require.cache[file];
  }
}

function apply(root, snapshot, options = {}) {
  if (!snapshot.releaseReadiness?.entries) return snapshot;
  let inputs;
  try { inputs = options.inputs || freshInputs(snapshot.inventoryRoot || root, root); }
  catch (error) {
    snapshot.warnings ||= [];
    snapshot.warnings.push('Fixture recovery records unavailable: ' + error.message);
  }
  const readiness = snapshot.releaseReadiness;
  let history = options.corpusReview;
  if (!history) try { history = JSON.parse(fs.readFileSync(path.join(root, 'ops/corpus-status.json'), 'utf8')); } catch {}
  for (const entry of readiness.entries) {
    const candidate = snapshot.candidates?.find(c => c.id === entry.id);
    const fixture = entry.fixture ||= {};
    const appIds = entry.appIds || [];
    const registered = candidate?.registeredExecutables?.some(e => e.present === true);
    fixture.localMissing ??= !registered && ['missing', 'partial'].includes(candidate?.fixtureStatus);
    fixture.localStatus ??= registered ? 'registered-executable-present' : candidate?.fixtureStatus || 'unknown';
    const record = history?.entries?.find(r => r.id === entry.id);
    if (!fixture.acquisition || fixture.acquisition.status === 'unknown') {
      const dated = typeof history?.reviewedAt === 'string' && Number.isFinite(Date.parse(history.reviewedAt));
      const observed = record?.fixtureStatus === 'present' || record?.apps?.some(a =>
        a.executablePresent === true && appIds.includes(a.id));
      fixture.acquisition = dated && observed
        ? {status: 'previously-acquired', source: 'ops/corpus-status.json#' + entry.id, recordedAt: history.reviewedAt,
          evidence: record.fixtureStatus === 'present' ? 'Recorded fixture presence' : 'Recorded registered executable presence; full payload acquisition not asserted'}
        : dated && record?.acquisition?.status === 'never-acquired' && typeof record.acquisition.source === 'string' && record.acquisition.source.trim()
          ? {status: 'never-acquired', source: record.acquisition.source, recordedAt: history.reviewedAt}
          : {status: 'unknown', source: null, recordedAt: null};
    }
    // Hash installed bytes only when a release decision would otherwise be
    // ready, or local files need recovery. Ordinary five-second polls of games
    // awaiting review must not rehash the entire installed corpus.
    const check = options.inspectAll || entry.status === 'ready' || fixture.localMissing || fixture.recoveryNeeded;
    const preparationIds = Object.entries(PREPARATIONS).filter(([, id]) => id === entry.id).map(([id]) => id);
    const routeIds = [...new Set([...appIds, ...preparationIds])];
    const routes = check && inputs ? routeIds.map(id => inspect(id, inputs, entry.id)) : [];
    fixture.recovery = {routes, planCommands: routeIds.map(id => command(id)),
      checkedAt: routes.length ? new Date().toISOString() : null};
    const manual = inputs?.manifest?.candidates?.find(c => c.id === entry.id)?.manual;
    if (!appIds.length && typeof manual === 'string' && manual.trim()) {
      fixture.recovery.manual = {source: 'test/candidate-corpus/manifest.json#' + entry.id, instructions: manual};
      entry.next = 'No registered launch or automatic recovery route. Recorded manual recovery: ' + manual;
    }
    const verified = routes.some(r => r.payloadVerification === 'verified');
    const missing = routes.length && routes.every(r => r.missing.length || r.missingManifest);
    const invalid = routes.length && !verified && routes.every(r => r.payloadVerification === 'invalid');
    fixture.payloadVerification = verified ? 'verified' : invalid ? 'invalid'
      : routes.length ? missing ? 'incomplete' : 'present-unverified' : 'not-checked';
    // A maintained manual plan can record an acquired original even when the
    // older corpus snapshot predates that acquisition. It must name records.
    const historical = routes.find(r => r.historicalAcquisition && r.records?.length);
    if (fixture.acquisition?.status !== 'never-acquired' && fixture.acquisition?.status !== 'previously-acquired' && historical) {
      fixture.acquisition = {status: 'previously-acquired', source: historical.records.join('; '),
        recordedAt: historical.acquisition?.recordedAt || null, evidence: historical.historicalAcquisition};
    }
    const acquired = fixture.acquisition?.status === 'previously-acquired';
    fixture.localMissing = verified ? false : !!fixture.localMissing || !!missing;
    fixture.recoveryNeeded = fixture.localMissing && acquired;
    fixture.availability = invalid ? 'invalid' : fixture.localMissing
      ? acquired ? 'missing-after-loss' : fixture.acquisition?.status === 'never-acquired' ? 'never-acquired' : 'acquisition-unknown'
      : fixture.payloadVerification === 'verified' ? 'verified' : 'present-unverified';
    // Remove only the synthetic absence blocker. Tasks, unsupported runtime
    // gates and review blockers survive unchanged.
    if (fixture.recoveryNeeded || verified) entry.blockers = entry.blockers.filter(b => b.code !== 'fixture');
    if (fixture.localMissing && !acquired && !entry.blockers.some(b => b.code === 'fixture')) entry.blockers.push({code: 'fixture',
      summary: fixture.acquisition.status === 'never-acquired' ? 'Fixture was explicitly recorded as never acquired.' : 'Fixture is missing; acquisition provenance is unknown.',
      source: fixture.acquisition.source || 'test/candidate-corpus/manifest.json'});
    if (fixture.acquisition.status === 'never-acquired') for (const blocker of entry.blockers) {
      if (blocker.code === 'fixture') blocker.summary = 'Fixture was explicitly recorded as never acquired.';
    }
    if (invalid && !entry.blockers.some(b => b.code === 'fixture-invalid')) entry.blockers.push({code: 'fixture-invalid',
      summary: 'Local fixture or recovery metadata is invalid; preserve partial sync and inspect the recovery plan.', source: routes[0].planCommand});
    if (entry.status !== 'already-production') {
      if (entry.blockers.length) entry.status = 'blocked';
      else if (entry.productionMembership === 'unknown') entry.status = 'unknown';
      else if (entry.status !== 'ready' || !verified || fixture.localMissing) entry.status = 'review-needed';
    }
    if (entry.status !== 'ready' && entry.prospect === 'evidence-complete') entry.prospect = entry.reviewedGameplay ? 'gameplay-reviewed' : 'needs-evidence';
    if (entry.blockers.length) entry.summary = entry.blockers[0].summary;
    else if (fixture.recoveryNeeded) entry.summary = 'Previously acquired original files are absent or incomplete on this machine; restore before local validation.';
    else if (entry.status === 'review-needed' && !verified) entry.summary = 'Installed payload identity requires verification; file presence and package identity do not establish release readiness.';
    const route = routes.find(r => r.fetchCommand) || routes[0];
    if (route && (fixture.localMissing || !verified)) {
      entry.next = (entry.blockers.length ? entry.next + ' ' : '') +
        (route.fetchCommand ? 'Recover the recorded ZIP: ' + route.fetchCommand : 'Inspect recovery without modifying files: ' + route.planCommand) +
        (route.reason ? '. ' + route.reason : '') +
        (route.steps.length ? ' ' + route.steps.join(' ') : '');
    } else if (!route && appIds.length) {
      entry.next = (entry.next || '') + ' Inspect recovery without modifying files: ' + command(appIds[0]);
    }
    entry.rank = entry.status === 'ready' ? 0 : entry.productionMembership === 'no' && entry.reviewedGameplay && !entry.blockers.length ? 1
      : entry.status === 'review-needed' ? 2 : entry.status === 'unknown' ? 3 : entry.status === 'blocked' ? 4 : 5;
    if (candidate) candidate.releaseReadiness = entry;
  }
  readiness.entries.sort((a,b) => a.rank - b.rank || a.name.localeCompare(b.name));
  const games = readiness.entries.filter(e => e.scope === 'game');
  for (const status of Object.keys(readiness.counts)) readiness.counts[status] = games.filter(e => e.status === status).length;
  readiness.prospects = games.filter(e => e.productionMembership === 'no' && e.reviewedGameplay && !e.blockers.length).length;
  return snapshot;
}
module.exports = {apply, inspect, command};

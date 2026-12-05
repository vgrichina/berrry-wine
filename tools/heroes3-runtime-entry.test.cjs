'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {create, sha, registeredGame, resolveGame} = require('./heroes3-runtime-entry.cjs');

async function run(guard, options = {}) {
  if (typeof guard !== 'function') throw Error('TEST_STORAGE_GUARD_REQUIRED');
  guard(4096);
  const base = fs.mkdtempSync(path.join(path.resolve(options.root || os.tmpdir()), 'h3-'));
  const results = [];
  const children = [];
  const observedChild = child => {
    const row = {pid: child.pid, exit: null, stdoutEOF: false, stderrEOF: false};
    children.push(row);
    child.once('close', (code, signal) => { row.exit = {code, signal}; });
    child.stdout.once('end', () => { row.stdoutEOF = true; });
    child.stderr.once('end', () => { row.stderrEOF = true; });
    return child.pid;
  };
  function diagnostics() {
    const files = {}, errors = [];
    function inspect(dir) {
      for (const item of fs.readdirSync(dir, {withFileTypes: true})) {
        const file = path.join(dir, item.name);
        if (item.isDirectory()) inspect(file);
        else if (/^(stdout\.log|stderr\.log|terminal\.json|entry-terminal\.json)$/.test(item.name))
          try { files[path.relative(base, file)] = fs.readFileSync(file, 'utf8'); }
          catch (error) { errors.push({file: path.relative(base, file), error: String(error)}); }
      }
    }
    try { inspect(base); } catch (error) { errors.push({error: String(error)}); }
    // Recording a cleanup failure must never discard the logs explaining it.
    return {results, diagnostics: files, diagnosticErrors: errors, children: children.map(row => {
      let kill0 = 'alive';
      try { process.kill(row.pid, 0); } catch (error) { kill0 = error.code || String(error); }
      return {...row, independent: {procAbsent: !fs.existsSync('/proc/' + row.pid), kill0}};
    })};
  }
  // Virtual private-loader paths are never materialized. Keep retained run
  // directories out of entry identities, just as production requires.
  const virtual = path.join(os.tmpdir(), path.basename(base));
  const entry = path.join(virtual, 'host.cjs'), dependency = path.join(virtual, 'dependency.cjs');
  const dep = Buffer.from('module.exports = "AUTHENTICATED_PRIVATE_HOST";\n');
  const sourcesFor = code => new Map([[entry, {source: Buffer.from(code), sha256: sha(code)}],
    [dependency, {source: dep, sha256: sha(dep)}]]);
  const absence = pid => {
    assert(!fs.existsSync('/proc/' + pid), 'independent /proc absence');
    assert.throws(() => process.kill(pid, 0), e => e.code === 'ESRCH', 'independent kill0 ESRCH');
    return {procAbsent: true, kill0: 'ESRCH'};
  };
  try {
    guard(16384);
    const mediaFile = path.join(base, 'original.bin'), inputFile = path.join(base, 'input.bin');
    guard(4096); fs.writeFileSync(mediaFile, 'original');
    guard(4096); fs.writeFileSync(inputFile, '1:keydown:13');
    const pin = file => ({path: file, bytes: fs.statSync(file).size, sha256: sha(fs.readFileSync(file))});
    const app = {exe: mediaFile, dlls: [], files: [], requiredFiles: true};
    const registry = Buffer.from('module.exports={APPS:{heroes3_demo:' + JSON.stringify(app) + '}};');
    const registrySources = new Map([[path.resolve(__dirname, '../lib/apps.js'),
      {source: registry, sha256: sha(registry)}]]);
    const game = {manifestSha256: sha(JSON.stringify(registeredGame(registrySources))),
      media: [pin(mediaFile)], dependencies: [{...pin(inputFile), kind: 'input'}]};
    const gameArgs = ['--app=heroes3_demo', '--wasm=' + path.resolve(require('./heroes3-runtime-entry.cjs').identities.module.path),
      '--no-build', '--input-file=' + inputFile];
    assert.equal(resolveGame(registrySources, game, gameArgs).snapshot, 'inactive');
    assert.throws(() => resolveGame(registrySources, {...game, dependencies: []}, gameArgs), /GAME_DEPENDENCY_SET/);
    assert.throws(() => resolveGame(registrySources, game, [...gameArgs, '--exe=' + mediaFile]), /ORIGINAL_GAME_SELECTION/);
    assert.throws(() => resolveGame(registrySources, game, [...gameArgs, '--app=other']), /GAME_ARGUMENT/);
    assert.throws(() => resolveGame(registrySources, {...game, manifestSha256: '0'.repeat(64)}, gameArgs), /GAME_MANIFEST_IDENTITY/);
    assert.throws(() => resolveGame(registrySources, {...game, media: [{...pin(mediaFile), path: mediaFile + '-missing'}]}, gameArgs), /GAME_MEDIA_PATH/);
    assert.throws(() => resolveGame(registrySources, {...game, media: [pin(mediaFile), pin(mediaFile)]}, gameArgs), /DUPLICATE_MEDIA_PIN/);
    const snapshotArgs = [...gameArgs, '--snapshot-load=' + inputFile];
    assert.throws(() => resolveGame(registrySources, game, snapshotArgs), /GAME_DEPENDENCY_SET/);
    assert.equal(resolveGame(registrySources, {...game, dependencies: [...game.dependencies,
      {...pin(inputFile), kind: 'snapshot'}]}, snapshotArgs).snapshot, 'identity-checked-not-restored');
    assert.throws(() => resolveGame(registrySources, {...game, dependencies: [...game.dependencies,
      {...pin(inputFile), kind: 'snapshot', sha256: '0'.repeat(64)}]}, snapshotArgs), /FILE_IDENTITY/);
    assert.throws(() => resolveGame(registrySources, game,
      [...gameArgs, '--input=1:keydown:13']), /GAME_INPUT_CONFLICT/);
    assert.throws(() => resolveGame(registrySources, game,
      [...gameArgs, '--snapshot-save=1:unexpected']), /ORIGINAL_GAME_SELECTION_REQUIRED/);
    assert.throws(() => resolveGame(registrySources, game,
      [...gameArgs, '--vfs-mount=missing-equals']), /GAME_MOUNT_ARGUMENT/);
    const originalPin = pin(mediaFile);
    guard(4096); fs.writeFileSync(mediaFile, 'modified');
    assert.throws(() => resolveGame(registrySources, {...game, media: [originalPin]}, gameArgs), /FILE_IDENTITY/);
    fs.unlinkSync(mediaFile);
    assert.throws(() => resolveGame(registrySources, {...game, media: [originalPin]}, gameArgs), /ENOENT/);
    const inputPin = pin(inputFile);
    // Execute the real production desktop authority/client in native Workers,
    // with an inert CLI fixture: no guest WebAssembly or game boot.
    guard(4096); fs.writeFileSync(mediaFile, 'original');
    const desktopSources = new Map(registrySources);
    function collect(file) {
      if (options.desktopSources) {
        file = [file, file + '.js', file + '.cjs', file + '.json']
          .find(candidate => options.desktopSources.has(candidate));
        assert(file, 'original desktop dependency missing');
      } else file = require.resolve(file);
      if (desktopSources.has(file)) return;
      const source = options.desktopSources
        ? options.desktopSources.get(file)?.source : fs.readFileSync(file);
      assert(source, 'original desktop dependency required: ' + file);
      if (options.desktopSources)
        assert.equal(sha(source), options.desktopSources.get(file).sha256,
          'original desktop dependency identity: ' + file);
      desktopSources.set(file, {source, sha256: sha(source)});
      for (const match of source.toString().matchAll(/require\(['"](\.[^'"]+)['"]\)/g))
        collect(path.resolve(path.dirname(file), match[1]));
    }
    const desktop = path.resolve(__dirname, '../lib/process-desktop.js'); collect(desktop);
    const cli = path.resolve(__dirname, '../test/run.js');
    const desktopGame = {...game, dependencies: [], media: [pin(mediaFile)]};
    const desktopArgs = gameArgs.filter(a => !a.startsWith('--input-file='));
    const absentDirectory = path.join(base, 'optional-dlls');
    const negativeGame = {...desktopGame, absentDirectories: [absentDirectory]};
    assert.deepEqual(resolveGame(registrySources, negativeGame, desktopArgs).absentDirectories,
      [absentDirectory]);
    assert.throws(() => resolveGame(registrySources,
      {...desktopGame, absentDirectories: [base]}, desktopArgs), /ABSENT_DIRECTORY_PATH/);
    assert.throws(() => resolveGame(registrySources,
      {...desktopGame, absentDirectories: ['relative']}, desktopArgs), /ABSENT_DIRECTORY_PATH/);
    assert.throws(() => resolveGame(registrySources,
      {...desktopGame, absentDirectories: [absentDirectory, absentDirectory]}, desktopArgs), /ABSENT_DIRECTORY_SET/);
    assert.throws(() => resolveGame(registrySources,
      {...desktopGame, absentDirectories: false}, desktopArgs), /ABSENT_DIRECTORY_SET/);
    const unpinned = path.join(base, 'unprepared.dat');
    guard(4096); fs.writeFileSync(unpinned, 'not part of the authenticated view');
    for (const mode of ['directory-absent', 'directory-undeclared', 'directory-drift']) {
      const code = Buffer.from(`const fs=require('node:fs'),assert=require('node:assert/strict');
        try {fs.readdirSync(${JSON.stringify(absentDirectory)});throw Error('missing ENOENT');}
        catch(e) {${mode === 'directory-undeclared' ? "console.log(e.message);" :
          `assert.equal(e.code,'ENOENT');assert.equal(e.syscall,'scandir');assert.equal(e.path,${JSON.stringify(absentDirectory)});`}}
        assert(!fs.existsSync(${JSON.stringify(absentDirectory)}));
        assert(!fs.readdirSync(${JSON.stringify(base)}).includes('unprepared.dat'));
        assert.equal(fs.readFileSync(${JSON.stringify(mediaFile)},'utf8'),'original');
        console.log('OPTIONAL_DIRECTORY_SEARCH_CONTINUED');`);
      const sources = new Map(registrySources); sources.set(cli, {source: code, sha256: sha(code)});
      const dir = path.join(base, mode); let pid;
      const result = await create({root: dir, guard, sources,
        game: mode === 'directory-undeclared' ? desktopGame : negativeGame,
        runtime: {desktopDirectory: path.join(dir, 'd'), outputs: []}})
        .run({entry: cli, args: desktopArgs, reportImports: true, onChild: child => {
          pid = observedChild(child);
          if (mode === 'directory-drift') {guard(4096); fs.mkdirSync(absentDirectory);}
        }});
      const r = result.receipt;
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      const out = fs.existsSync(path.join(dir, 'startup-logs/stdout.log'))
        ? fs.readFileSync(path.join(dir, 'startup-logs/stdout.log'), 'utf8') : '';
      const err = fs.existsSync(path.join(dir, 'startup-logs/stderr.log'))
        ? fs.readFileSync(path.join(dir, 'startup-logs/stderr.log'), 'utf8') : '';
      if (mode === 'directory-absent') {
        assert.equal(result.status, 'success'); assert.match(out, /OPTIONAL_DIRECTORY_SEARCH_CONTINUED/);
      } else {
        assert.equal(result.status, 'failed');
        assert.match(out + err, mode === 'directory-drift'
          ? /CHILD_ABSENT_DIRECTORY_PRESENT/ : /UNPREPARED_DIRECTORY/);
      }
      results.push({mode, ...result, independent: absence(pid)});
      if (mode === 'directory-drift') {
        assert.throws(() => resolveGame(registrySources, negativeGame, desktopArgs), /ABSENT_DIRECTORY_PRESENT/);
        fs.rmdirSync(absentDirectory);
      }
    }
    fs.unlinkSync(unpinned);
    const declared = path.join(base, 'declared-dlls');
    fs.mkdirSync(declared); const dll = path.join(declared, 'fixture.dll');
    fs.writeFileSync(dll, 'authenticated DLL fixture');
    const declaredGame = {...desktopGame, directories: [{path: declared,
      entries: [{name: 'fixture.dll', type: 'file'}]}], dllFiles: [pin(dll)]};
    assert.equal(resolveGame(registrySources, declaredGame, desktopArgs).dllFiles.length, 1);
    for (const directories of [[{path: 'relative', entries: []}],
      [{path: declared, entries: [{name: '../escape', type: 'file'}]}],
      [{path: declared, entries: []}], [declaredGame.directories[0], declaredGame.directories[0]]])
      assert.throws(() => resolveGame(registrySources, {...declaredGame, directories}, desktopArgs), /DIRECTORY/);
    assert.throws(() => resolveGame(registrySources, {...declaredGame,
      dllFiles: [{...pin(dll), sha256: '0'.repeat(64)}]}, desktopArgs), /FILE_IDENTITY/);
    assert.throws(() => resolveGame(registrySources, {...declaredGame,
      dllFiles: [pin(mediaFile)]}, desktopArgs), /DIRECTORY_FILE_PATH/);
    for (const mode of ['declared-directory', 'declared-unpinned-read', 'declared-directory-drift', 'declared-bytes-drift', 'self-process-stat', 'foreign-process-stat', 'declared-metadata', 'foreign-metadata']) {
      const code = Buffer.from(`const fs=require('fs'),assert=require('assert/strict');
        assert.deepEqual(fs.readdirSync(${JSON.stringify(declared)}),['fixture.dll']);
        assert.equal(fs.readFileSync(${JSON.stringify(dll)},'utf8'),'authenticated DLL fixture');
        ${mode === 'self-process-stat' ? "assert(fs.readFileSync('/proc/'+process.pid+'/stat','utf8').startsWith(process.pid+' ('));assert(fs.existsSync('/proc/self/stat'));assert(fs.readFileSync('/proc/self/stat','utf8').startsWith(process.pid+' ('));" : ''}
        ${mode === 'foreign-process-stat' ? "try{fs.readFileSync('/proc/1/stat');}catch(e){console.error(e.message);}" : ''}`);
      const metadataCode = Buffer.from(mode === 'declared-metadata'
        ? `const fs=require('fs'),assert=require('assert/strict');
          assert(fs.statSync(${JSON.stringify(declared)}).isDirectory());
          assert(fs.lstatSync(${JSON.stringify(dll)}).isFile());
          assert.equal(fs.statSync(${JSON.stringify(dll)}).size,25);`
        : mode === 'foreign-metadata' ? "try{require('fs').statSync('/proc/1/stat');}catch(e){console.error(e.message);}" : code);
      const sources = new Map(registrySources); sources.set(cli, {source: metadataCode, sha256: sha(metadataCode)});
      const dir = path.join(base, mode); let pid;
      const result = await create({root: dir, guard, sources,
        game: mode === 'declared-unpinned-read' ? {...declaredGame, dllFiles: []} : declaredGame,
        runtime: {desktopDirectory: path.join(dir, 'd'), outputs: []}})
        .run({entry: cli, args: desktopArgs, reportImports: true, onChild: child => {
          pid = observedChild(child);
          if (mode === 'declared-directory-drift') fs.writeFileSync(path.join(declared, 'extra'), 'extra');
          if (mode === 'declared-bytes-drift') fs.writeFileSync(dll, 'changed');
        }});
      const r = result.receipt;
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent);
      const logs = ['stdout', 'stderr'].map(n => {
        const file = path.join(dir, 'startup-logs', n + '.log');
        return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      }).join('\n');
      assert.equal(result.status, ['declared-directory', 'self-process-stat', 'declared-metadata'].includes(mode) ? 'success' : 'failed');
      if (mode === 'foreign-metadata') assert.match(logs, /UNPREPARED_METADATA/);
      if (mode === 'foreign-process-stat') assert.match(logs, /UNPREPARED_FILE/);
      if (mode === 'declared-unpinned-read') assert.match(logs, /UNPREPARED_FILE/);
      if (mode === 'declared-directory-drift') assert.match(logs, /DIRECTORY_IDENTITY/);
      if (mode === 'declared-bytes-drift') assert.match(logs, /CHILD_INPUT_IDENTITY/);
      results.push({mode, ...result, independent: absence(pid)});
      if (mode === 'declared-directory-drift') fs.unlinkSync(path.join(declared, 'extra'));
      if (mode === 'declared-bytes-drift') fs.writeFileSync(dll, 'authenticated DLL fixture');
    }
    let desktopCase = 0;
    const eventModule = path.resolve(__dirname, '../lib/named-event-authority.js'); collect(eventModule);
    for (const mode of ['event-roundtrip', 'event-endpoint', 'event-repeat-authority', 'event-options']) {
      const source = Buffer.from(`const assert=require('assert/strict');
        const {NamedEventAuthority,NamedEventClient}=require(${JSON.stringify(eventModule)});
        const a=new NamedEventAuthority();
        const c=new NamedEventClient(a.endpoint);
        const e=c.create('ordinary-fixture-event',false,false);
        assert.equal(c.acquire(e.handle),false);c.set(e.handle);assert.equal(c.acquire(e.handle),true);
        assert.equal(c.acquire(e.handle),false);c.close(e.handle);
        ${mode !== 'event-roundtrip' ? `try{new (require('worker_threads').Worker)(${JSON.stringify(eventModule)},
          {${mode === 'event-options' ? 'eval:true,' : ''}workerData:{role:${JSON.stringify(mode === 'event-repeat-authority' ? 'authority' : 'client')},
            endpoint:${mode === 'event-endpoint' ? "{path:a.endpoint.path,token:'stale'}" : 'a.endpoint'},
            ${mode === 'event-repeat-authority' ? 'buffer:new SharedArrayBuffer(16392)' : ''}}});}catch(e){console.error(e.message);}` : ''}
        c.shutdown();a.close().then(()=>console.log('EVENT_ROUNDTRIP_CLOSED'));`);
      const sources = new Map(desktopSources); sources.set(cli,{source,sha256:sha(source)});
      const dir = path.join(base,mode); let pid;
      const result = await create({root:dir,guard,sources,game:desktopGame,
        runtime:{desktopDirectory:path.join(dir,'d'),outputs:[]}}).run({entry:cli,args:desktopArgs,
          reportImports:true,onChild:child=>{pid=observedChild(child);}});
      assert.equal(result.status, mode === 'event-roundtrip' ? 'success' : 'failed');
      const out=fs.readFileSync(path.join(dir,'startup-logs/stdout.log'),'utf8');
      if(mode === 'event-roundtrip') {
        assert.match(out,/EVENT_ROUNDTRIP_CLOSED/);
        assert(!fs.existsSync(path.join(dir,'e')));
      } else assert.match(out,/EVENT_WORKER_NOT_PREPARED/);
      assert(result.receipt.stdoutEOF&&result.receipt.stderrEOF&&result.receipt.identityAbsent);
      results.push({mode,...result,independent:absence(pid)});
    }
    for (const mode of ['fresh-context', 'pre-guest-allocation-fence']) {
      const contextFile = path.join(virtual, 'fresh-context');
      const bytes = Buffer.from('fresh explicit context observation');
      const context = new Map([[contextFile, {source: bytes, sha256: sha(bytes)}]]);
      const source = Buffer.from(`const fs=require('fs'),assert=require('assert/strict');
        assert.equal(fs.readFileSync(${JSON.stringify(contextFile)},'utf8'),${JSON.stringify(bytes.toString())});
        const d=new (require(${JSON.stringify(desktop)}).ProcessDesktop)();
        d.close().then(()=>{console.log('ORIGINAL_DESKTOP_CLOSED_BEFORE_MEMORY');
          ${mode === 'pre-guest-allocation-fence' ? 'new WebAssembly.Memory({initial:1});' : ''}});`);
      const sources = new Map(desktopSources); sources.set(cli, {source, sha256: sha(source)});
      const dir = path.join(base, mode); let pid;
      const result = await create({root: dir, guard, sources, context, game: desktopGame,
        runtime: {desktopDirectory: path.join(dir, 'd'), outputs: []}})
        .run({entry: cli, args: desktopArgs, preGuestProbe: mode === 'pre-guest-allocation-fence',
          reportImports: true, onChild: child => {pid = observedChild(child);}});
      assert.equal(result.hostCount, sources.size); assert.equal(result.contextCount, 1);
      assert.equal(result.status, mode === 'fresh-context' ? 'success' : 'failed');
      const out = fs.readFileSync(path.join(dir, 'startup-logs/stdout.log'), 'utf8');
      assert.match(out, /ORIGINAL_DESKTOP_CLOSED_BEFORE_MEMORY/);
      if (mode === 'pre-guest-allocation-fence') assert.match(out, /DEPENDENCY_PROBE_GUEST_REFUSED Memory/);
      assert(result.receipt.stdoutEOF && result.receipt.stderrEOF && result.receipt.identityAbsent);
      results.push({mode, ...result, independent: absence(pid)});
      const badContext = new Map([[contextFile, {source: bytes, sha256: '0'.repeat(64)}]]);
      await assert.rejects(create({root: path.join(dir, 'bad'), guard, sources, context: badContext})
        .run({entry: cli}), /CONTEXT_IDENTITY/);
    }
    for (const mode of ['desktop-roundtrip', 'desktop-cancel', 'desktop-endpoint', 'desktop-repeat-client', 'desktop-options',
      'desktop-worker-options', 'desktop-worker-buffer', 'desktop-worker-entry', 'desktop-repeat-authority',
      'desktop-output', 'desktop-output-cap', 'desktop-output-repeat']) {
      const dir = path.join(base, String(desktopCase++)), output = path.join(dir, 'frame.png');
      const source = Buffer.from(`const {ProcessDesktop}=require(${JSON.stringify(desktop)});
        const d=new ProcessDesktop();
        console.log('DESKTOP='+JSON.stringify(d.snapshot()));
        ${mode === 'desktop-endpoint' ? `try { new (require('node:worker_threads').Worker)(${JSON.stringify(desktop)},
          {workerData:{role:'desktop-client',endpoint:{path:'stale',token:'stale'}}}); } catch(e) { console.error(e.message); }` : ''}
        ${mode === 'desktop-repeat-client' ? `try { new (require('node:worker_threads').Worker)(${JSON.stringify(desktop)},
          {workerData:{role:'desktop-client',endpoint:d.endpoint}}); } catch(e) { console.error(e.message); }` : ''}
        ${mode === 'desktop-options' ? `try { new (require('node:worker_threads').Worker)(${JSON.stringify(desktop)}); }
          catch(e) { console.error(e.message); }` : ''}
        ${['desktop-worker-options', 'desktop-worker-buffer', 'desktop-worker-entry', 'desktop-repeat-authority'].includes(mode) ? `
          try { new (require('node:worker_threads').Worker)(${JSON.stringify(mode === 'desktop-worker-entry' ? cli : desktop)},
            {${mode === 'desktop-worker-options' ? 'eval:true,' : ''}workerData:{role:'desktop-authority',
              endpoint:d.endpoint,buffer:new SharedArrayBuffer(${mode === 'desktop-worker-buffer' ? 8 : 1048584})}}); }
          catch(e) { console.error(e.message); }` : ''}
        ${mode.startsWith('desktop-output') ? `require('fs').writeFileSync(${JSON.stringify(output)},Buffer.alloc(${mode === 'desktop-output-cap' ? 33 : 32}));` : ''}
        ${mode === 'desktop-output-repeat' ? `require('fs').writeFileSync(${JSON.stringify(output)},Buffer.alloc(1));` : ''}
        ${mode === 'desktop-cancel' ? "setInterval(()=>{},100);" : "d.close().then(()=>console.log('DESKTOP_CLOSED'));"}`);
      const sources = new Map(desktopSources); sources.set(cli, {source, sha256: sha(source)});
      let pid;
      const cancellation = new AbortController();
      const result = await create({root: dir, guard, sources, game: desktopGame,
        runtime: {desktopDirectory: path.join(dir, 'd'), outputs: [{path: output, maxBytes: 32}]}})
        .run({entry: cli, args: desktopArgs, reportImports: true, timeoutMs: 10000,
          graceMs: 200, closeMs: 2000, signal: cancellation.signal,
          onChild: child => {pid = observedChild(child);},
          setup(child) {
            if (mode === 'desktop-cancel') child.stdout.on('data', b => {
              if (b.toString().includes('DESKTOP=')) cancellation.abort();
            });
          }});
      const r = result.receipt;
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      assert(r.writerReceipt?.stdoutEOF && r.writerReceipt?.stderrEOF);
      assert((mode === 'desktop-cancel' || !r.writerReceipt?.failure) && !r.writerReceipt?.terminalError,
        JSON.stringify({mode, receipt: r}));
      if (mode === 'desktop-cancel') assert.match(r.writerReceipt.failure, /LAUNCH_CANCELLED/);
      const stdoutFile = path.join(dir, 'startup-logs/stdout.log');
      const out = fs.existsSync(stdoutFile) ? fs.readFileSync(stdoutFile, 'utf8') : '';
      const stderrFile = path.join(dir, 'startup-logs/stderr.log');
      assert.match(out, /DESKTOP=\{"rows":\[\],"foreground":0\}/,
        JSON.stringify({mode, receipt: r,
          stderr: fs.existsSync(stderrFile) ? fs.readFileSync(stderrFile, 'utf8') : ''}));
      const audits = out.split('\n').filter(l => l.startsWith('[authenticated-host] '))
        .map(l => JSON.parse(l.slice(21)));
      const audit = audits.find(a => a.entry === cli);
      if (mode !== 'desktop-cancel') {
        assert(audit, mode + ': ' + out);
        assert.deepEqual(audit.workerRequests.map(w => w.role), ['desktop-authority', 'desktop-client']);
        for (const w of audit.workerRequests) assert.equal(w.sha256, desktopSources.get(desktop).sha256);
      }
      if (mode === 'desktop-roundtrip' || mode === 'desktop-output') {
        assert.equal(result.status, 'success'); assert.match(out, /DESKTOP_CLOSED/);
        assert(!fs.existsSync(path.join(dir, 'd')));
        if (mode === 'desktop-output') assert.equal(fs.statSync(output).size, 32);
      } else {
        assert.equal(result.status, 'failed');
        if (mode === 'desktop-cancel') assert.match(r.failure, /LAUNCH_CANCELLED/);
        if (mode === 'desktop-endpoint') assert.match(out, /WORKER_ENDPOINT_MISMATCH/);
        if (mode === 'desktop-repeat-client') assert.match(out, /WORKER_CLIENT_ALREADY_STARTED/);
        if (mode === 'desktop-options') assert.match(out, /WORKER_REQUEST_NOT_PREPARED/);
        if (mode === 'desktop-worker-options' || mode === 'desktop-worker-buffer') assert.match(out, /WORKER_REQUEST_NOT_PREPARED/);
        if (mode === 'desktop-worker-entry') assert.match(out, /WORKER_ENTRY_NOT_PREPARED/);
        if (mode === 'desktop-repeat-authority') assert.match(out, /WORKER_ENDPOINT_NOT_FRESH/);
        if (mode === 'desktop-output-cap') {assert.match(out, /UNPREPARED_OUTPUT/); assert(!fs.existsSync(output));}
        if (mode === 'desktop-output-repeat') {assert.match(out, /UNPREPARED_OUTPUT/); assert.equal(fs.statSync(output).size, 32);}
      }
      results.push({mode, ...result, audits, independent: absence(pid)});
    }
    {
      const source = Buffer.from(`new (require(${JSON.stringify(desktop)}).ProcessDesktop)();`);
      const sources = new Map(desktopSources); sources.set(cli, {source, sha256: sha(source)});
      let pid;
      const dir = path.join(base, 'p');
      const result = await create({root: dir, guard, sources, game: desktopGame})
        .run({entry: cli, args: desktopArgs, dependencyProbe: true, reportImports: true,
          onChild: child => {pid = observedChild(child);}});
      assert.equal(result.status, 'failed');
      const r = result.receipt;
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      const out = fs.readFileSync(path.join(dir, 'startup-logs/stdout.log'), 'utf8');
      assert.match(out, /DEPENDENCY_PROBE_DESKTOP_LISTEN_FENCE/);
      assert(!fs.existsSync(path.join(dir, 'd')));
      results.push({mode: 'desktop-probe-fence', ...result, independent: absence(pid)});
      const longRoot = path.join(base, 'x'.repeat(108));
      let spawned = false;
      await assert.rejects(create({root: longRoot, guard, sources, game: desktopGame,
        runtime: {desktopDirectory: path.join(longRoot, 'd'), outputs: []}})
        .run({entry: cli, args: desktopArgs, onChild: () => {spawned = true;}}), /DESKTOP_SOCKET_PATH_TOO_LONG/);
      assert.equal(spawned, false);
      assert(!fs.existsSync(longRoot));
    }
    fs.unlinkSync(mediaFile);
    for (const mode of ['fd-authentic', 'fd-unpinned', 'fd-drift']) {
      const code = `const fs=require('fs');const file=${JSON.stringify(inputFile)};
        const read=()=>{try{const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NONBLOCK);
        const b=Buffer.alloc(fs.fstatSync(fd).size);fs.readSync(fd,b,0,b.length,null);fs.closeSync(fd);
        console.log('INPUT='+b.toString());}catch(e){console.error(e.message);}};
        ${mode === 'fd-drift' ? "console.log('READY');process.stdin.once('data',()=>{read();process.stdin.pause();});" : 'read();'}`;
      let pid;
      const result = await create({root: path.join(base, mode), guard, sources: sourcesFor(code),
        inputs: mode === 'fd-unpinned' ? [] : [inputPin]})
        .run({entry, dependencyProbe: true, reportImports: true, onChild: c => {pid = observedChild(c);},
          setup(c) {
            if (mode === 'fd-drift') c.stdout.once('data', () => {
              guard(4096); fs.writeFileSync(inputFile, '2:keydown:13'); c.stdin.end('read');
            });
          }});
      const r = result.receipt;
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      assert(r.writerReceipt?.stdoutEOF && r.writerReceipt?.stderrEOF);
      const out = fs.readFileSync(path.join(base, mode, 'startup-logs/stdout.log'), 'utf8');
      if (mode === 'fd-authentic') {assert.equal(result.status, 'success'); assert.match(out, /INPUT=1:keydown:13/);}
      else {assert.equal(result.status, 'failed'); assert.match(out, mode === 'fd-drift' ? /CHILD_INPUT_DRIFT/ : /UNPREPARED_FILE/);}
      results.push({mode, ...result, output: out, independent: absence(pid)});
    }
    for (const mode of ['success', 'code7', 'setup-failure', 'timeout', 'cancellation']) {
      const controller = new AbortController();
      const code = mode === 'success' || mode === 'code7'
        ? `console.log(require('./dependency'));console.error('stderr');process.exitCode=${mode === 'code7' ? 7 : 0};\n`
        : "process.on('SIGTERM',()=>{});console.log(require('./dependency'));setInterval(()=>{},100);\n";
      const api = create({root: path.join(base, mode), guard, sources: sourcesFor(code)});
      let pid, timer;
      const result = await api.run({entry, signal: controller.signal,
        timeoutMs: mode === 'timeout' ? 150 : 3000, graceMs: 100, closeMs: 2000,
        onChild: child => { pid = observedChild(child); },
        setup(child, logs) {
          if (mode === 'setup-failure') throw Error('EXPECTED_SETUP_FAILURE');
          if (mode === 'cancellation') {
            // Cancel only after authenticated source consumption, independently
            // of host startup speed. This exercises an active real child.
            child.stdout.once('data', () => controller.abort());
          }
          return () => clearTimeout(timer);
        }});
      const r = result.receipt;
      assert(r.exit, 'real close'); assert(r.stdoutEOF); assert(r.stderrEOF);
      assert(r.identityAbsent); assert(!r.cleanupFailure);
      assert(r.writerReceipt, 'launcher awaited writer.done');
      assert(r.writerReceipt.stdoutEOF); assert(r.writerReceipt.stderrEOF);
      assert.equal(r.writerReceipt.terminalError, undefined);
      if (mode === 'success') { assert.equal(result.status, 'success'); assert.equal(r.exit.code, 0); }
      else assert.equal(result.status, 'failed');
      if (mode === 'code7') assert.equal(r.exit.code, 7);
      if (mode === 'setup-failure') assert.match(r.failure, /EXPECTED_SETUP_FAILURE/);
      if (mode === 'timeout') assert.match(r.failure, /LAUNCH_DEADLINE/);
      if (mode === 'cancellation') assert.match(r.failure, /LAUNCH_CANCELLED/);
      assert.equal(api.state(), 'closed');
      await assert.rejects(api.run({entry}), /ENTRY_ALREADY_CLOSED/);
      results.push({mode, ...result, independent: absence(pid)});
    }
    // Missing dependencies stay fatal even when original host code catches them.
    for (const [mode, code, error] of [
      ['caught-package', "try { require('UNPREPARED_PACKAGE_FIXTURE'); } catch {}", /UNPREPARED_PACKAGE/],
      ['late-caught-import', "setImmediate(()=>{try { require('./missing'); } catch {}});", /UNPREPARED_HOST_IMPORT/],
      ['caught-host-read', "try { require('fs').readFileSync(__dirname+'/unprepared.json'); } catch {}", /UNPREPARED_HOST_READ/],
      ['probe-guest', "try { new WebAssembly.Memory({initial:1}); } catch {}", /DEPENDENCY_PROBE_GUEST_REFUSED/],
      ['caught-worker', "try { new (require('node:worker_threads').Worker)(''); } catch {}", /NESTED_HOST_NOT_PREPARED Worker/],
      ['probe-worker', "try { new (require('node:worker_threads').Worker)(__filename,{workerData:{role:'desktop-authority'}}); } catch {}", /NESTED_HOST_NOT_PREPARED Worker/],
    ]) {
      let pid;
      const result = await create({root: path.join(base, mode), guard, sources: sourcesFor(code)})
        .run({entry, dependencyProbe: mode.startsWith('probe-'), reportImports: true,
          onChild: child => { pid = observedChild(child); }});
      const r = result.receipt;
      assert.equal(result.status, 'failed');
      assert(r.exit && r.stdoutEOF && r.stderrEOF && r.identityAbsent && !r.cleanupFailure);
      assert(r.writerReceipt && r.writerReceipt.stdoutEOF && r.writerReceipt.stderrEOF);
      const log = name => {
        const file = path.join(base, mode, 'startup-logs', name + '.log');
        return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      };
      assert.match(log('stdout'), error, JSON.stringify({mode, receipt: r, stderr: log('stderr')}));
      results.push({mode, ...result, independent: absence(pid)});
    }
    const before = new AbortController(); before.abort();
    const cancelled = create({root: path.join(base, 'pre-aborted'), guard, sources: sourcesFor('')});
    await assert.rejects(cancelled.run({entry, signal: before.signal}), /ENTRY_CANCELLED/);
    assert(!fs.existsSync(path.join(base, 'pre-aborted')));
    // Missing/corrupt host inputs fail before child creation. Never weaken a
    // real storage guard to test its first-refusal behavior.
    const corrupt = sourcesFor('console.log(1)'); corrupt.get(entry).sha256 = '0'.repeat(64);
    let spawned = false;
    await assert.rejects(create({root: path.join(base, 'corrupt'), guard, sources: corrupt})
      .run({entry, onChild: () => { spawned = true; }}), /HOST_IDENTITY/);
    assert.equal(spawned, false);
    return {pass: true, fixtureOnly: true, desktopSources: [...desktopSources].map(([file, row]) =>
      ({path: file, sha256: row.sha256})), ...diagnostics(),
      preparationChecks: ['pre-aborted', 'corrupt-host', 'reuse-refused', 'socket-path-pre-spawn', 'manifest-and-input-pins']};
  } catch (error) {
    // Capture diagnostics while the temporary fixture still exists. Empty
    // streams legitimately have no file; retain the receipt and stderr too.
    try { error.fixtureDiagnostics = diagnostics(); }
    catch (diagnosticError) {
      error.fixtureDiagnostics = {results, children, diagnosticError: String(diagnosticError)};
    }
    throw error;
  } finally { fs.rmSync(base, {recursive: true, force: true}); }
}
module.exports = {run};

#!/usr/bin/env node
'use strict';

// Both original Doom Legacy executables must agree that two players are in
// game. The COFF symbol _playeringame is a byte array at 0x72a1a0 in the
// pinned 1.48.18 executable; _gametic at 0x72a1c8 advances during play.
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { ProcessHub } = require('../lib/vlan-wire');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.DOOM_VLAN_OUT || path.join(ROOT, 'build', 'doom-vlan');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function match(app) {
  const dir = path.join(OUT, app);
  fs.mkdirSync(dir, { recursive: true });
  const hub = new ProcessHub();
  const seats = [];
  function launch(name, ip, options) {
    const args = [
      '--app=' + app,
      '--args=-iwad ' + app + '.wad -nomusic -width 640 -height 480' +
        (name === 'host' ? ' +deathmatch 3' : '') + ' ' + options,
      '--vlan-wire', '--vlan-ip=' + ip, '--trace-net', '--real-ticks',
      '--quiet-api', '--quiet-blocks', '--batch-size=20000',
      '--max-batches=100000000', '--max-seconds=110', '--control-stdin',
      '--no-close', '--stuck-after=0',
      // The engine states why it dropped a player only in its stderr file.
      '--save-vfs=' + path.join(dir, name + '-files'), '--save-vfs-suffix=.txt',
    ];
    const child = fork(path.join(ROOT, 'test/run.js'), args,
      { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe', 'ipc'] });
    const log = fs.createWriteStream(path.join(dir, name + '.log'));
    log.write(args.join(' ') + '\n');
    const state = { name, child, text: '', exited: false };
    const collect = data => {
      log.write(data);
      state.text = (state.text + data.toString()).slice(-262144);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('close', () => { state.exited = true; log.end(); });
    child.stdin.on('error', () => {});
    hub.add(child);
    seats.push(state);
    return state;
  }
  function command(seat, cmd) {
    seat.child.stdin.write(JSON.stringify(cmd) + '\n');
  }
  const started = Date.now();
  const deadline = started + 105000;
  async function waitFor(predicate) {
    while (Date.now() < deadline && seats.every(s => !s.exited)) {
      if (predicate()) return;
      await sleep(200);
    }
    throw new Error(app + ': timed out or emulator exited; see ' + dir);
  }
  let observation = 0;
  async function readDword(seat, address) {
    const label = 'observe' + ++observation;
    const pattern = new RegExp('\\[input\\] read-dword:' + label + ' .* = 0x([0-9a-f]+)');
    command(seat, { cmd: 'read-dword:' + address + ':' + label });
    await waitFor(() => pattern.test(seat.text));
    return parseInt(pattern.exec(seat.text)[1], 16);
  }
  async function key(seat, vk) {
    command(seat, { cmd: 'keydown:' + vk });
    await sleep(200);
    command(seat, { cmd: 'keyup:' + vk });
    await sleep(200);
  }
  async function choose(seat, menu, item) {
    // The previous Enter is consumed on the guest's clock, not this one: on a
    // loaded host the old menu can still be current. Wait for the menu itself.
    for (let tries = 0; await readDword(seat, '0x5dab04') !== menu; tries++) {
      if (tries >= 50) throw new Error(app + ': unexpected native menu');
      await sleep(200);
    }
    for (let i = 0; i < 16; i++) {
      if ((await readDword(seat, '0x5daafc') & 0xffff) === item) return;
      await key(seat, 40);
    }
    throw new Error(app + ': native menu item not found');
  }
  try {
    // -server -warp starts the map immediately. Create Server's native
    // Wait Players=2 screen starts both peers from the same initial map.
    const host = launch('host', '10.0.0.1', '');
    await waitFor(() => /SetWindowText.*Doom Legacy/.test(host.text));
    while (await readDword(host, '0x72ea24') === 0) {
      await key(host, 27);
      await sleep(500);
    }
    await choose(host, 0x4fcb74, 0); // Main menu: New Game
    await key(host, 13);
    await choose(host, 0x4fca5c, 2); // Multiplayer
    await key(host, 13);
    await choose(host, 0x4fca24, 5); // Create Server
    await key(host, 13);
    await choose(host, 0x4fbeec, 9); // Start (Wait Players defaults to 2)
    await key(host, 13);
    while (await readDword(host, '0x5e4628') === 0 ||
           await readDword(host, '0x72d9b0') === 0) await sleep(250);
    const guest = launch('guest', '10.0.0.2', '-connect 10.0.0.1');
    await waitFor(() => seats.every(s => /\[net\] <- /.test(s.text)));
    // Observe guest state only once the receiver has actually read packets.
    // Recheck periodically until both engines have admitted two players.
    let joined = null;
    while (Date.now() < deadline) {
      for (const seat of seats) {
        command(seat, { cmd: 'read-dword:0x72a1a0:players' });
        command(seat, { cmd: 'read-dword:0x72a1c8:gametic' });
      }
      await sleep(1000);
      const read = (seat, label) => {
        const matches = [...seat.text.matchAll(new RegExp(
          '\\[input\\] read-dword:' + label + ' .* = 0x([0-9a-f]+)', 'g'))];
        return matches.length ? parseInt(matches.at(-1)[1], 16) : null;
      };
      const players = seats.map(seat => read(seat, 'players'));
      const tics = seats.map(seat => read(seat, 'gametic'));
      if (players.every(count => count === 0x101) && tics.every(tic => tic !== null)) {
        if (!joined) joined = { at: Date.now(), tics };
        if (Date.now() - joined.at < 10000 ||
            !tics.every((tic, i) => tic > joined.tics[i] + 35)) continue;
        for (const seat of seats) command(seat, { action: 'png', path: path.join(dir, seat.name + '.png') });
        await sleep(1000);
        console.log('PASS ' + app + ': two active players, game tics advanced ' +
          tics.map((tic, i) => tic - joined.tics[i]).join('/'));
        return;
      }
      if (joined) throw new Error(app + ': a player disconnected after admission');
      if (seats.some(s => s.exited)) break;
    }
    throw new Error(app + ': two-player state was not observed; see ' + dir);
  } finally {
    for (const seat of seats) if (!seat.exited) command(seat, { action: 'quit' });
    for (let i = 0; i < 40 && seats.some(s => !s.exited); i++) await sleep(250);
    for (const seat of seats) if (!seat.exited) seat.child.kill('SIGKILL');
    for (const seat of seats) {
      const file = path.join(dir, seat.name + '-files', 'stderr.txt');
      if (!fs.existsSync(file) || fs.statSync(file).mtimeMs < started) continue;
      const text = fs.readFileSync(file, 'utf8');
      for (const line of text.split('\n').filter(l => /Kick|Consistency failure/.test(l)).slice(0, 4)) {
        console.log(app + ' ' + seat.name + ': ' + line.trim());
      }
    }
  }
}

(async () => {
  if (!fs.existsSync(path.join(ROOT, 'packages/freedoom/assets/doomlegacy.exe'))) {
    console.log('SKIP Doom Legacy assets missing');
    return;
  }
  const apps = process.argv.slice(2);
  for (const app of apps.length ? apps : ['freedoom2', 'freedm']) {
    await match(app);
  }
})().catch(err => { console.error(err); process.exitCode = 1; });

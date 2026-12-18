// Shared by /compat/, individual reports and the equivalent hosted app pages.
// Each account owns one public ballot. Never trust names or totals from it.
(() => {
  'use strict';
  const votes = 'game-requests-v1';
  const updates = 'game-updates-v1';
  const limit = 100;
  function clean(value) {
    if (typeof value !== 'string' || value.length > limit) return '';
    const title = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (title.length > limit || !/[\p{L}\p{N}]/u.test(title) ||
        /[<>@\p{Cc}\p{Cf}]|https?:|www\./iu.test(title)) return '';
    return title;
  }
  const key = title => title.toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, '-');
  function ballot(value) {
    const titles = new Map();
    if (Array.isArray(value?.titles)) {
      for (const raw of value.titles.slice(0, limit)) {
        const title = clean(raw);
        if (title) titles.set(key(title), title);
      }
    }
    return titles;
  }
  async function api(path, body, optionalStatus) {
    const response = await fetch('/api/' + path, {
      cache: 'no-store', credentials: 'same-origin', redirect: 'error',
      signal: AbortSignal.timeout(15000),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body) }),
    });
    if (response.status === optionalStatus) return null;
    if (!response.ok) throw new Error('Request failed');
    return response.json();
  }
  async function publicBallots() {
    const users = await api('public-data/users/' + votes);
    const rows = users.filter(u => 'value' in u);
    // Some Berrry versions list only authors. Fetch their values in batches.
    const ids = users.filter(u => !('value' in u)).map(u => Number(u.userId));
    for (let i = 0; i < ids.length; i += 100) {
      rows.push(...await api('public-data/batch', { users: ids.slice(i, i + 100), keys: [votes] }));
    }
    return new Map(rows.map(u => [String(u.userId), ballot(u.value)]));
  }
  async function account() {
    const user = await api('auth/user', null, 401);
    return user && { id: String(user.id), hasEmail: Boolean(user.email) };
  }

  const panel = document.querySelector('details#requests');
  const title = panel.dataset.title;
  const input = panel.querySelector('input[type=search]');
  const info = panel.querySelector('.request-account');
  const list = panel.querySelector('.request-list');
  const status = panel.querySelector('[role=status]');
  const catalog = new Map();
  if (input) {
    for (const a of document.querySelectorAll('.compat-list li div > a:first-child')) {
      catalog.set(key(clean(a.textContent)), a.textContent);
    }
  }
  let user, ballots, saving = false, loaded = false;
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  async function preferences() {
    // Ignore public/shared records with the same key. Only explicit consent
    // from this account can enable email for its current and future requests.
    const meta = await api('data/' + updates + '/metadata', null, 404);
    const enabled = meta?.visibility === 'owner' && (await api('data/' + updates)).enabled === true;
    if (!user.hasEmail && !enabled) return;
    const label = element('label', 'Email me about all games I request or vote for.');
    label.append(element('small', 'Includes future votes. Uncheck to unsubscribe.'));
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = enabled;
    label.prepend(box);
    list.after(info);
    info.replaceChildren(label);
    box.onchange = async () => {
      box.disabled = true;
      const previous = !box.checked;
      try {
        if ((await account())?.id !== user.id) throw new Error('Account changed');
        await api('data/' + updates + '?visibility=owner', { enabled: box.checked });
        status.textContent = box.checked ? 'Email updates enabled.' : 'Email updates off.';
      } catch {
        box.checked = previous;
        status.textContent = 'Could not confirm your email setting. Reload to check.';
      } finally {
        box.disabled = false;
      }
    };
  }
  function show() {
    const query = title || clean(input.value);
    const own = ballots.get(user?.id);
    const counts = new Map(), names = new Map();
    for (const choices of ballots.values()) {
      for (const [id, name] of choices) {
        counts.set(id, (counts.get(id) || 0) + 1);
        names.set(id, name);
      }
    }
    const q = key(query);
    if (q) {
      for (const [id, name] of catalog) if (id.includes(q)) names.set(id, name);
      if (!names.has(q)) names.set(q, query);
    }
    const ids = title ? [q] : [...names.keys()].filter(id => id.includes(q)).sort((a, b) =>
      Number(b === q) - Number(a === q) ||
      (counts.get(b) || 0) - (counts.get(a) || 0) || a.localeCompare(b));
    list.replaceChildren();
    if (input?.value.trim() && !q) {
      list.textContent = 'Enter a game name without links or contact details.';
      return;
    }
    if (!ids.length) list.textContent = 'No votes yet. Enter a title to make the first request.';
    for (const id of ids.slice(0, 10)) {
      const name = title || catalog.get(id) || names.get(id);
      const n = counts.get(id) || 0;
      const row = document.createElement('div');
      const isNew = !n && !title && !catalog.has(id);
      const count = isNew ? 'New request' : n + (n === 1 ? ' vote' : ' votes');
      row.append(element('strong', name), element('span', count));
      if (user) {
        const active = own?.has(id);
        const label = active ? 'Remove vote' : isNew ? 'Request game' : 'Vote';
        const button = element('button', label);
        button.setAttribute('aria-label', label + ' — ' + name);
        if (active) button.dataset.voted = '';
        button.dataset.id = id;
        button.disabled = saving;
        button.onclick = () => change(id, name, !active);
        row.append(button);
      }
      list.append(row);
    }
    if (ids.length > 10) list.append(element('small', 'Showing 10 of ' + ids.length + '. Search to narrow the list.'));
  }
  async function change(id, name, add) {
    if (saving) return;
    saving = true;
    status.textContent = 'Saving…';
    for (const b of list.querySelectorAll('button')) b.disabled = true;
    try {
      // Read again before writing so other tabs' recent edits survive.
      if ((await account())?.id !== user.id) throw new Error('Account changed');
      const fresh = await publicBallots();
      const choices = fresh.get(user.id) || new Map();
      if (add) choices.set(id, name);
      else choices.delete(id);
      if (choices.size > limit) {
        status.textContent = 'Limit reached. Remove a previous selection first.';
        return;
      }
      await api('data/' + votes + '?visibility=public', { titles: [...choices.values()] });
      ballots = fresh;
      ballots.set(user.id, choices);
      status.textContent = add ? 'Vote saved.' : 'Vote removed.';
    } catch {
      status.textContent = 'Could not confirm your change. Reload to check and try again.';
    } finally {
      saving = false;
      show();
      const next = [...list.querySelectorAll('button')].find(b => b.dataset.id === id);
      (next || input || panel.querySelector('summary')).focus({ preventScroll: true });
    }
  }
  async function load() {
    if (!panel.open || loaded) return;
    loaded = true;
    status.textContent = 'Loading requests…';
    try {
      [ballots, user] = await Promise.all([publicBallots(), account()]);
      if (user) {
        preferences().catch(() => { info.textContent = 'Email preferences are unavailable right now.'; });
      } else {
        const login = element('a', 'Sign in with Berrry to request games and vote');
        login.href = '/api/auth/login?return=' + encodeURIComponent(location.origin + location.pathname + '#requests');
        info.replaceChildren(login);
      }
      status.textContent = '';
      if (input) {
        input.disabled = false;
        input.oninput = show;
      }
      show();
    } catch {
      loaded = false;
      status.textContent = 'Requests unavailable. Close and reopen to retry on berrry.wine.';
    }
  }
  panel.addEventListener('toggle', load);
  function reveal() {
    if (location.hash === '#requests') panel.open = true;
  }
  window.addEventListener('hashchange', reveal);
  reveal();
  load();
})();

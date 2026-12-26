(function () {
  'use strict';
  const YEAR = 2027, DAYS = 31, FILE = 'dry-january/2027.json';
  const HABITS = [
    { id: 'alcohol', name: 'Alcohol', q: 'Did you drink alcohol?' },
    { id: 'meat', name: 'Red meat', q: 'Did you eat red meat?' },
    { id: 'social', name: 'Social media', q: 'Did you use social media?' }
  ];
  const FOODS = [['snacks', 'Snacks'], ['sweets', 'Sweets'], ['mayo', 'Mayo'], ['fries', 'Fries'], ['tenders', 'Chicken tenders']];
  const ALL = HABITS.concat([{ id: 'food', name: 'Bad food' }]);
  const GOALS = [
    { id: 'save', name: 'Save $1,500', win: '$1,500 saved!', text: 'You set the number and you hit it. That money is yours.' },
    { id: 'girlfriend', name: 'Get a girlfriend', win: 'You got the girl!', text: 'Goal complete. Now go text her back.' }
  ];
  const $ = (s) => document.querySelector(s);
  const view = $('#view');

  /* ---------- saved answers: key -> [value, time changed] ---------- */
  let V = load('dry.v', {});
  let dirty = load('dry.dirty', false);
  function load(k, d) { try { const x = JSON.parse(localStorage.getItem(k)); return x == null ? d : x; } catch (e) { return d; } }
  function store() {
    try { localStorage.setItem('dry.v', JSON.stringify(V)); localStorage.setItem('dry.dirty', JSON.stringify(dirty)); } catch (e) {}
  }
  const val = (k) => (V[k] ? V[k][0] : null);
  function put(changes) {
    const now = Date.now();
    for (const k in changes) V[k] = [changes[k], Math.max(now, V[k] ? V[k][1] + 1 : 0)];
    dirty = true; store(); render(); queueSync(900);
  }
  function newest(a, b) {
    const out = Object.assign({}, a);
    for (const k in b || {}) if (!out[k] || b[k][1] > out[k][1]) out[k] = b[k];
    return out;
  }
  const same = (a, b) => { const ka = Object.keys(a), kb = Object.keys(b || {}); return ka.length === kb.length && ka.every(k => b[k] && a[k][1] === b[k][1]); };

  /* ---------- sync ---------- */
  let state = PrivateData.hasKey() ? 'busy' : 'off', lastError = null, timer = null, running = null, again = false;
  function queueSync(ms) { clearTimeout(timer); timer = setTimeout(sync, ms); }
  function sync() {
    if (!PrivateData.hasKey()) { setState('off'); return Promise.resolve(); }
    if (running) { again = true; return running; }
    clearTimeout(timer); setState('busy');
    running = (async () => {
      try {
        const saved = await PrivateData.update(FILE, (remote) => {
          const merged = newest(V, remote && remote.v);
          return same(merged, remote && remote.v) ? null : { v: merged };
        }, 'Dry January update');
        const before = JSON.stringify(V);
        V = newest(V, saved && saved.v);
        dirty = !same(V, saved && saved.v);
        store(); lastError = null; setState('ok');
        if (JSON.stringify(V) !== before) render();
      } catch (e) { lastError = e; setState('err'); }
      running = null;
      if (again) { again = false; return sync(); }
    })();
    return running;
  }
  function setState(s) {
    state = s;
    const b = $('#sync');
    b.dataset.state = s;
    b.textContent = { off: 'Connect sync', busy: 'Syncing', ok: 'Synced', err: lastError && lastError.code === 'offline' ? 'Offline' : 'Sync problem' }[s];
  }

  /* ---------- dates ---------- */
  const key = (d) => YEAR + '-01-' + String(d).padStart(2, '0');
  const dateOf = (d) => new Date(YEAR, 0, d);
  function dayNow() { // 0 or less before January, 32 or more after it
    const n = new Date();
    return Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(YEAR, 0, 1)) / 864e5) + 1;
  }
  const lastOpen = () => Math.min(dayNow(), DAYS);
  const fmt = (d, o) => dateOf(d).toLocaleDateString('en-US', o || { weekday: 'long', month: 'short', day: 'numeric' });

  /* ---------- reading a day ---------- */
  const foodVals = (d) => FOODS.map(f => val(key(d) + '/' + f[0]));
  const foodSlips = (d) => FOODS.filter(f => val(key(d) + '/' + f[0]) === 'slip').map(f => f[1]);
  function result(d, id) {
    if (id !== 'food') return val(key(d) + '/' + id);
    const v = foodVals(d);
    return v.includes('slip') ? 'slip' : v.every(x => x === 'kept') ? 'kept' : null;
  }
  const complete = (d) => ALL.every(h => result(d, h.id));
  function stats(id) {
    let kept = 0, slip = 0, best = 0, run = 0;
    for (let d = 1; d <= DAYS; d++) {
      const r = result(d, id);
      if (r === 'kept') { kept++; run++; best = Math.max(best, run); } else { if (r === 'slip') slip++; run = 0; }
    }
    let now = 0, d = lastOpen();
    if (d >= 1 && d === dayNow() && !result(d, id)) d--; // today is still open, so it does not break a streak
    while (d >= 1 && result(d, id) === 'kept') { now++; d--; }
    return { kept, slip, best, now, answered: kept + slip };
  }

  /* ---------- screens ---------- */
  let tab = 'today', picked = null;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const word = { kept: 'kept', slip: 'slipped' };

  function questions(d) {
    const slips = foodSlips(d), r = result(d, 'food');
    const box = r === 'kept' ? 'true' : r === 'slip' ? 'mixed' : 'false';
    const label = r === 'slip' ? 'Avoided ' + (FOODS.length - slips.length) + ' of ' + FOODS.length : 'Avoided all of it';
    return HABITS.map(h => {
      const v = result(d, h.id);
      return `<div class="q"><p id="q-${h.id}">${h.q}</p><div class="yn" role="group" aria-labelledby="q-${h.id}">
        <button type="button" data-k="a-${h.id}-slip" data-answer="${h.id}" data-v="slip" aria-pressed="${v === 'slip'}">Yes</button>
        <button type="button" data-k="a-${h.id}-kept" data-answer="${h.id}" data-v="kept" aria-pressed="${v === 'kept'}">No</button></div></div>`;
    }).join('') +
      `<div class="food"><p>Bad food</p>
        <button type="button" class="check" role="checkbox" aria-checked="${box}" data-k="food-all" data-all><span class="box"></span>${label}</button>
        <p class="hint">Had one? Tap it.</p>
        <div class="chips">${FOODS.map(f => {
          const v = val(key(d) + '/' + f[0]);
          return `<button type="button" data-k="f-${f[0]}" data-food="${f[0]}" data-state="${v || ''}" aria-pressed="${v === 'slip'}">${f[1]}</button>`;
        }).join('')}</div></div>`;
  }

  function todayScreen() {
    const now = dayNow();
    if (now < 1) {
      const left = 1 - now;
      return `<section class="wait"><p class="count">${left}</p><h2>${left === 1 ? 'day' : 'days'} until January 1</h2>
        <p>Your first questions show up here on ${fmt(1, { weekday: 'long' })}. Goals already work.</p></section>`;
    }
    const d = picked || lastOpen();
    const missed = [];
    for (let i = 1; i <= lastOpen(); i++) if (i !== now && i !== d && !complete(i)) missed.push(i);
    const over = now > DAYS && !picked;
    let top = '';
    if (over) top = `<div class="note"><p>January is done. Your recap is ready.</p><button type="button" class="btn main" data-go="month" data-k="recap">See recap</button></div>`;
    if (missed.length) top += `<div class="note"><p>${missed.length === 1 ? fmt(missed[0]) + ' is not finished.' : plural(missed.length, 'day') + ' are not finished.'}</p>
      <button type="button" class="btn" data-day="${missed[0]}" data-k="missed">${missed.length === 1 ? 'Fill it in' : 'Start with ' + fmt(missed[0], { month: 'short', day: 'numeric' })}</button></div>`;
    return `${top}<section><div class="dayhead"><h2>${fmt(d)}</h2><p>Day ${d} of ${DAYS}</p></div>
      ${questions(d)}
      <p class="done" role="status">${complete(d) ? 'Day ' + d + ' is saved.' : ''}</p>
      ${d !== lastOpen() ? `<button type="button" class="btn" data-day="0" data-k="back">${now > DAYS ? 'Back to Jan 31' : 'Back to today'}</button>` : ''}</section>`;
  }

  function recap() {
    if (dayNow() <= DAYS) return '';
    const s = ALL.map(h => Object.assign({ name: h.name }, stats(h.id))).filter(x => x.answered);
    if (!s.length) return '';
    const rate = (x) => x.kept / x.answered;
    const names = (f) => s.filter(f).map(x => x.name).join(', ');
    const hi = Math.max(...s.map(rate)), lo = Math.min(...s.map(rate)), run = Math.max(...s.map(x => x.best));
    const counts = FOODS.map(f => { let n = 0; for (let d = 1; d <= DAYS; d++) if (val(key(d) + '/' + f[0]) === 'slip') n++; return [f[1], n]; });
    const top = Math.max(...counts.map(c => c[1]));
    let open = 0, perfect = 0;
    for (let d = 1; d <= DAYS; d++) { if (!complete(d)) open++; if (ALL.every(h => result(d, h.id) === 'kept')) perfect++; }
    const rows = [['Perfect days', perfect + ' of ' + DAYS]];
    if (hi === lo) rows.push(['Best and hardest', 'All tied']);
    else rows.push(['Best habit', names(x => rate(x) === hi)], ['Hardest habit', names(x => rate(x) === lo)]);
    rows.push(['Longest streak', run ? plural(run, 'day') + ' (' + names(x => x.best === run) + ')' : 'None']);
    rows.push(['Most common bad food', top ? counts.filter(c => c[1] === top).map(c => c[0]).join(', ') + ' (' + plural(top, 'day') + ')' : 'None']);
    if (open) rows.push(['Unfinished days', String(open)]);
    return `<section class="recap"><h2>Your January</h2><dl>${rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl></section>`;
  }

  function monthScreen() {
    const now = dayNow();
    let grid = '';
    for (let d = 1; d <= DAYS; d++) {
      const said = ALL.map(h => h.name + ' ' + (word[result(d, h.id)] || 'not answered')).join(', ');
      const slips = foodSlips(d);
      grid += `<button type="button" class="day${d === now ? ' now' : ''}" data-day="${d}" data-k="d-${d}" ${d > now ? 'disabled' : ''}
        aria-label="${fmt(d)}: ${said}${slips.length ? ' (' + slips.join(', ') + ')' : ''}"><span class="num">${d}</span>${
        ALL.map(h => { const r = result(d, h.id); return `<span class="cell ${r || ''}">${r === 'kept' ? '✓' : r === 'slip' ? '×' : ''}</span>`; }).join('')}</button>`;
    }
    return `${recap()}<section><h2>January ${YEAR}</h2>
      <ul class="totals">${ALL.map(h => { const s = stats(h.id); return `<li><span>${h.name}</span><b>${s.kept}<small>/${DAYS}</small></b><em>${s.now ? plural(s.now, 'day') + ' in a row' : 'No streak yet'}</em></li>`; }).join('')}</ul>
      <div class="grid"><div class="day head"><span class="num"></span>${ALL.map(h => `<span class="cell">${h.name}</span>`).join('')}</div>${grid}</div>
      <p class="hint">✓ kept, × slipped. ${now < 1 ? 'Days open up as January goes.' : 'Tap a day to see or change it.'}</p></section>`;
  }

  function goalsScreen() {
    return `<section><h2>Goals</h2><div class="goals">${GOALS.map(g =>
      `<button type="button" class="check goal" role="checkbox" aria-checked="${val('goal/' + g.id) === true}" data-goal="${g.id}" data-k="g-${g.id}"><span class="box"></span>${g.name}</button>`).join('')}</div>
      <p class="hint">Tap again to undo.</p></section>`;
  }

  function render() {
    const focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    view.innerHTML = { today: todayScreen, month: monthScreen, goals: goalsScreen }[tab]();
    document.querySelectorAll('nav button').forEach(b => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (focus) { const el = view.querySelector(`[data-k="${focus}"]`); if (el) el.focus({ preventScroll: true }); }
  }
  function go(t, day) { tab = t; picked = day || null; render(); window.scrollTo(0, 0); }

  document.querySelector('nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });
  view.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const x = b.dataset, d = picked || lastOpen(), k = key(d) + '/';
    if (x.answer) put({ [k + x.answer]: val(k + x.answer) === x.v ? null : x.v });
    else if ('all' in x) {
      const next = result(d, 'food') === 'kept' ? null : 'kept';
      put(Object.fromEntries(FOODS.map(f => [k + f[0], next])));
    } else if (x.food) {
      const ch = { [k + x.food]: val(k + x.food) === 'slip' ? 'kept' : 'slip' };
      FOODS.forEach(f => { if (f[0] !== x.food && !val(k + f[0])) ch[k + f[0]] = 'kept'; }); // only the tapped one is a slip
      put(ch);
    } else if (x.goal) {
      const on = val('goal/' + x.goal) !== true;
      put({ ['goal/' + x.goal]: on });
      if (on) celebrate(GOALS.find(g => g.id === x.goal));
    } else if (x.day) { const n = +x.day; go('today', n && n !== lastOpen() ? n : null); }
    else if (x.go) go(x.go);
  });

  /* ---------- celebration ---------- */
  let hideTimer = null, frame = null, backTo = null;
  function celebrate(g) {
    backTo = 'g-' + g.id;
    $('#party-title').textContent = g.win; $('#party-text').textContent = g.text;
    $('#party').hidden = false; $('#party-close').focus();
    clearTimeout(hideTimer); hideTimer = setTimeout(endParty, 7000);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) confetti();
  }
  function endParty() {
    if ($('#party').hidden) return;
    clearTimeout(hideTimer); $('#party').hidden = true;
    const el = view.querySelector(`[data-k="${backTo}"]`); if (el) el.focus({ preventScroll: true });
  }
  $('#party').addEventListener('click', (e) => { if (e.target.id === 'party' || e.target.id === 'party-close') endParty(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') endParty(); });
  function confetti() {
    const c = $('#confetti'), g = c.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    cancelAnimationFrame(frame);
    const colors = ['#1f8a70', '#f2b441', '#e4572e', '#4a8fe7', '#f4a6c0'], bits = [];
    for (let i = 0; i < 170; i++) {
      const left = i % 2, a = (left ? -1.05 : -2.09) + (Math.random() - .5) * .8, v = H * (.9 + Math.random() * .75);
      bits.push({ x: left ? 0 : W, y: H * .85, vx: Math.cos(a) * v * .75, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * 12, w: 6 + Math.random() * 6, h: 9 + Math.random() * 7, c: colors[i % 5] });
    }
    let last = performance.now(); const start = last;
    (function step(t) {
      const dt = Math.max(0, Math.min(.04, (t - last) / 1000)); last = t;
      g.clearRect(0, 0, W, H);
      let alive = false;
      for (const b of bits) {
        b.vy += H * 1.1 * dt; b.vx *= 1 - .9 * dt; b.vy *= 1 - .5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
        if (b.y > H + 20) continue;
        alive = true;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.r * 1.7)); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore();
      }
      if (alive && t - start < 7000) frame = requestAnimationFrame(step); else g.clearRect(0, 0, W, H);
    })(last);
  }

  /* ---------- sync and backup panel ---------- */
  const dlg = $('#settings'), msg = (t) => { $('#set-msg').textContent = t; };
  function panel() {
    $('#set-body').innerHTML = PrivateData.hasKey()
      ? `<p>${state === 'err' ? PrivateData.explain(lastError) : 'This device is connected. Answers are kept in your private my-data repo.'}</p>
         <div class="row"><button type="button" class="btn main" data-do="link">Copy setup link</button><button type="button" class="btn" data-do="off">Disconnect</button></div>
         <p class="hint">Open the setup link on your other device to connect it. It contains your key, so only send it to yourself.</p>`
      : `<form id="key-form"><label for="key-in">Paste your key or setup link</label>
         <input id="key-in" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required>
         <button class="btn main">Connect</button></form>
         <p class="hint">You do this once per device. Without it, answers stay on this device only.</p>`;
    $('#set-body').innerHTML += `<h3>Backup</h3><div class="row"><button type="button" class="btn" data-do="save">Download</button><button type="button" class="btn" data-do="restore">Restore</button></div>`;
  }
  $('#sync').addEventListener('click', () => { msg(''); panel(); dlg.showModal(); });
  dlg.addEventListener('submit', async (e) => {
    if (e.target.id !== 'key-form') return;
    e.preventDefault(); msg('Checking');
    try { await PrivateData.connect($('#key-in').value); await sync(); panel(); msg(state === 'ok' ? 'Connected.' : ''); }
    catch (err) { msg(PrivateData.explain(err)); }
  });
  dlg.addEventListener('click', async (e) => {
    const what = e.target.dataset.do;
    if (what === 'link') { try { await navigator.clipboard.writeText(PrivateData.setupLink()); msg('Copied.'); } catch (err) { msg('Your browser blocked copying. Try again.'); } }
    if (what === 'off') { PrivateData.disconnect(); setState('off'); panel(); msg('Disconnected. Answers on this device are still here.'); }
    if (what === 'save') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'dry-january', v: V }, null, 1)], { type: 'application/json' }));
      a.download = 'dry-january-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg('Downloaded.');
    }
    if (what === 'restore') $('#restore-file').click();
  });
  $('#restore-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'dry-january' || !j.v || !Object.values(j.v).every(x => Array.isArray(x) && x.length === 2)) throw 0;
      const old = {}; for (const k in j.v) if (val(k) !== j.v[k][0]) old[k] = j.v[k][0];
      put(old); msg('Restored.');
    } catch (err) { msg('That is not a Dry January backup file.'); }
  });

  /* ---------- start ---------- */
  let shownDay = dayNow();
  function wake() { if (document.hidden) return; if (dayNow() !== shownDay) { shownDay = dayNow(); picked = null; render(); } sync(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (dirty) sync(); } else wake(); });
  window.addEventListener('focus', wake);
  window.addEventListener('online', wake);
  setInterval(wake, 120000);
  setState(state); render(); sync();
})();

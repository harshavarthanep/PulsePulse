/* Pulse Pulse · app.js — sign-in, loading, the shell, live updates, premium access, settings, tour and install */
(function () {
  'use strict';
  const PP = window.PP; const { $, $$, esc, h, ic, F, D, LS, IDB, Feel, toast } = PP;
  const cfg = window.PULSE_CONFIG; if (!cfg) { document.body.innerHTML = '<p style="font:16px system-ui;padding:40px">config.js is missing or has an error.</p>'; return; }
  const B = cfg.BRAND;
  const blankWS = () => ({ ann: {}, views: {}, charts: {}, rules: {}, locals: [], report: {} });
  const S = PP.S = {
    cfg, settings: Object.assign({}, cfg.DEFAULTS, { showExplore: B.explore ? B.explore.defaultOn !== false : false }, LS.get('settings:global', {})),
    session: null, premium: false, ws: blankWS(), data: {}, pending: {}, fresh: {}, status: {}, cur: null, page: 'overview',
    rangeKey: '30d', custom: null, installEvt: null,
  };
  F.locale = S.settings.locale || 'en-IN'; F.currency = S.settings.currency ?? '₹';

  /* ================= theme ================= */
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const t = S.settings.theme === 'auto' ? (mq.matches ? 'dark' : 'light') : S.settings.theme;
    document.documentElement.dataset.theme = t;
    document.documentElement.classList.toggle('still', S.settings.motion === false || window.matchMedia('(prefers-reduced-motion: reduce)').matches && S.settings.motion !== true);
    const m = $('meta[name="theme-color"]'); if (m) m.content = t === 'dark' ? '#0D0F12' : '#F4F5F7';
    if (B.accent) document.documentElement.style.setProperty('--accent', B.accent);
  }
  mq.addEventListener && mq.addEventListener('change', () => { if (S.settings.theme === 'auto') { applyTheme(); if (S.session) render(); } });

  /* ================= access & tiers ================= */
  const tierOf = f => (cfg.FEATURES || {})[f] || 'basic';
  function can(f) { const t = tierOf(f); if (t === 'off') return false; if (t === 'basic') return true; return !!S.premium; }
  const exists = f => tierOf(f) !== 'off';
  async function need(f) {
    if (can(f)) return true;
    if (!exists(f)) { toast('This feature is turned off for your account', { icon: 'lock' }); return false; }
    return unlock(f);
  }
  const FEAT_NAMES = { insights: 'Smart insights', predictions: 'Predictions', salesSummary: 'Sales summary', compare: 'Compare periods', reports: 'Reports', exportDoc: 'Word export', exportXlsx: 'Excel export', exportPdf: 'PDF export', exportImage: 'HD image export', savedViews: 'Saved views', conditional: 'Colour rules', notes: 'Notes on entries', folderSave: 'Save to a folder', workspaceFiles: 'Workspace backup files', localFiles: 'Open your own files', alerts: 'System notifications', unlimitedCharts: 'Unlimited charts', anomalies: 'Unusual-day alerts', commandBar: 'Command bar' };
  function unlock(f) {
    return new Promise(res => {
      const prem = Object.keys(cfg.FEATURES).filter(k => cfg.FEATURES[k] === 'premium');
      const body = h(`<div class="unlock"><div class="ul-hero"><span class="ul-ic">${ic('crown')}</span><p>${f ? `<b>${esc(FEAT_NAMES[f] || f)}</b> is a premium feature.` : 'Premium unlocks every advanced feature.'} Enter the premium password you were given to switch everything on.</p></div>
        <ul class="ul-list">${prem.slice(0, 12).map(k => `<li>${ic('check')}${esc(FEAT_NAMES[k] || k)}</li>`).join('')}</ul>
        <label class="fld"><span>Premium password</span><div class="pw"><input class="inp" type="password" autocomplete="off" autofocus placeholder="Premium password"><button type="button" class="ibtn sm" data-eye aria-label="Show password">${ic('eye')}</button></div></label><p class="m-err" hidden></p></div>`);
      let done = false;
      const m = PP.modal({ title: 'Unlock premium', icon: 'key', size: 'sm', body, onClose: () => { if (!done) res(false); }, actions: [{ label: 'Not now' }, { label: 'Unlock', kind: 'primary', icon: 'unlock', fn: async mm => {
        const inp = body.querySelector('input'), err = body.querySelector('.m-err'); const btn = mm.el.querySelector('.m-foot .primary'); btn.disabled = true;
        const ok = await checkPremium(inp.value); btn.disabled = false;
        if (!ok) { err.textContent = 'That password is not right.'; err.hidden = false; const c = mm.el.querySelector('.m-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); Feel.go('error'); return false; }
        done = true; S.premium = true; S.session.premium = true; saveSession(); mm.close(); res(true);
        Feel.go('done'); celebrate(); toast('Premium unlocked — everything is on', { icon: 'crown' }); renderShell(); render();
        return false;
      } }] });
      body.querySelector('[data-eye]').onclick = () => { const i = body.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; };
      body.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') m.el.querySelector('.m-foot .primary').click(); });
    });
  }
  async function checkPremium(pass) {
    if (!pass) return false;
    const acc = (cfg.ACCOUNTS || []).find(a => a.u === S.session.u);
    try { if (acc && acc.p) { await Vault.open(acc.p, pass); return true; } } catch (e) { }
    try { return await Vault.checkHash(pass, cfg.PREMIUM_UNLOCK); } catch (e) { return false; }
  }
  function celebrate() {
    if (S.settings.motion === false) return; const c = h('<div class="confetti" aria-hidden="true"></div>');
    for (let i = 0; i < 36; i++) c.appendChild(h(`<i style="--x:${(Math.random() * 2 - 1) * 46}vw;--r:${Math.random() * 720}deg;--d:${.9 + Math.random() * .8}s;--c:${PP.Charts.PALETTE[i % 6]};left:50%"></i>`));
    document.body.appendChild(c); setTimeout(() => c.remove(), 2200);
  }

  /* ================= session ================= */
  const lockMs = () => (cfg.SECURITY && +cfg.SECURITY.lockAfterHours > 0 ? +cfg.SECURITY.lockAfterHours * 36e5 : 0);
  function saveSession() { LS.set('session', S.session); }
  function loadSession() {
    const s = LS.get('session'); if (!s || !s.u || !s.payload) return null;
    if (!(cfg.ACCOUNTS || []).some(a => a.u === s.u)) return null; // account removed from config.js
    return s;
  }
  async function signIn(user, pass) {
    const u = String(user || '').trim().toLowerCase();
    const list = cfg.SECURITY && cfg.SECURITY.askUsername === false ? cfg.ACCOUNTS : (cfg.ACCOUNTS || []).filter(a => a.u === u);
    for (const acc of list) {
      for (const k of ['p', 'b']) {
        if (!acc[k]) continue;
        try { const payload = await Vault.open(acc[k], pass); return { u: acc.u, payload, premium: k === 'p' || payload.tier === 'premium', at: Date.now(), exp: lockMs() ? Date.now() + lockMs() : 0 }; } catch (e) { }
      }
    }
    return null;
  }

  /* ================= gate (sign in / locked) ================= */
  function logoMarkup(cls = '') {
    const L = B.logo || {};
    if (L.type === 'layers' && L.layers && L.layers.length) return `<div class="ld-logo3d ${cls}" aria-hidden="true"><div class="ld-stack">${L.layers.map((src, i) => `<img src="${esc(src)}" alt="" style="--i:${i};--z:${i * 28}px">`).join('')}</div></div>`;
    return `<div class="ld-logo3d img ${cls}" aria-hidden="true"><img class="ld-single" src="${esc(L.image || 'icons/icon-512.png')}" alt=""></div>`;
  }
  const smallLogo = () => `<img class="brand-mark" src="${esc((B.logo && B.logo.image) || 'icons/icon-192.png')}" alt="${esc(B.company || B.appName)} logo">`;
  function madeBy(cls = '') { const m = B.madeBy; if (!m || m.show === false) return ''; return `<a class="madeby ${cls}" href="${esc(m.url || '#')}" target="_blank" rel="noopener">${esc(m.text)}</a>`; }
  function showGate(locked) {
    const fails = LS.get('fails', { n: 0, until: 0 });
    const g = $('#gate'); g.hidden = false; $('#app').hidden = true;
    const lastU = LS.get('lastUser', '');
    const askU = !(cfg.SECURITY && cfg.SECURITY.askUsername === false);
    g.innerHTML = `<div class="g-bg" aria-hidden="true"></div><main class="g-card ${locked ? 'locked' : ''}">
      <div class="g-mark">${smallLogo()}</div>
      <h1>${locked ? 'Welcome back' : esc(B.appName)}</h1>
      <p class="g-sub">${locked ? `For your security, enter your password again.${S.session && S.session.payload.name ? ' Signed in as ' + esc(S.session.payload.name) + '.' : ''}` : esc(B.tagline || '')}</p>
      <form class="g-form" autocomplete="on" novalidate>
        ${askU ? `<label class="fld ${locked ? 'hide' : ''}"><span>Username</span><input class="inp" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(locked && S.session ? S.session.u : lastU)}" required></label>` : ''}
        <label class="fld"><span>Password</span><div class="pw"><input class="inp" name="p" type="password" autocomplete="current-password" required><button type="button" class="ibtn sm" data-eye aria-label="Show password">${ic('eye')}</button></div></label>
        <p class="g-err" role="alert" hidden></p>
        <button class="btn primary wide g-go" type="submit"><span>${locked ? 'Unlock' : 'Sign in'}</span>${ic('right')}</button>
        ${locked ? `<button type="button" class="link-btn g-out">Sign in as someone else</button>` : ''}
      </form>
      <p class="g-note">${ic('lock')}Read-only. Nothing here can change your Google Sheet.</p>
    </main><footer class="g-foot">${madeBy()}</footer>`;
    const form = $('.g-form', g), err = $('.g-err', g), go = $('.g-go', g);
    $('[data-eye]', g).onclick = () => { const i = form.p; i.type = i.type === 'password' ? 'text' : 'password'; $('[data-eye]', g).innerHTML = ic(i.type === 'password' ? 'eye' : 'eyeOff'); };
    const out = $('.g-out', g); if (out) out.onclick = () => signOut(true);
    setTimeout(() => { const f = (askU && !locked && !form.u.value) ? form.u : form.p; if (f) f.focus(); }, 300);
    const say = (msg) => { err.textContent = msg; err.hidden = false; const c = $('.g-card', g); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); Feel.go('error'); };
    if (!Vault.ready()) say('Open this app from its https:// link (GitHub Pages). Sign-in needs a secure page.');
    form.onsubmit = async e => {
      e.preventDefault();
      const f = LS.get('fails', { n: 0, until: 0 }); if (f.until > Date.now()) return say(`Too many tries. Wait ${Math.ceil((f.until - Date.now()) / 1000)} seconds.`);
      const user = askU ? form.u.value : '', pass = form.p.value;
      if ((askU && !user.trim()) || !pass) return say(askU ? 'Enter your username and password.' : 'Enter your password.');
      go.disabled = true; go.classList.add('busy');
      let s = null; try { s = await signIn(locked && S.session ? S.session.u : user, pass); } catch (er) { say(er.message === 'INSECURE' ? 'Open this app from its https:// link.' : 'Sign-in failed: ' + er.message); }
      go.disabled = false; go.classList.remove('busy');
      if (!s) { const n = (f.n || 0) + 1; const max = (cfg.SECURITY && cfg.SECURITY.maxAttempts) || 5; LS.set('fails', { n: n >= max ? 0 : n, until: n >= max ? Date.now() + ((cfg.SECURITY && cfg.SECURITY.cooldownSeconds) || 30) * 1000 : 0 }); return say(n >= max ? 'Too many tries. Please wait a moment.' : 'That username or password is not right.'); }
      LS.set('fails', { n: 0, until: 0 }); LS.set('lastUser', s.u); Feel.go('done');
      if (locked && S.session && S.session.u === s.u) { s.premium = s.premium || S.session.premium; S.session = s; S.premium = s.premium; saveSession(); g.hidden = true; if (!S.started) { start(false); return; } $('#app').hidden = false; toast('Unlocked', { icon: 'unlock' }); return; }
      S.session = s; saveSession(); g.hidden = true; start(true);
    };
    if (fails.until > Date.now()) say('Too many tries. Please wait a moment.');
  }
  function signOut(silent) {
    Poll.stop(); PP.Export.Auto.timer && clearInterval(PP.Export.Auto.timer);
    LS.del('session'); S.session = null; S.premium = false; S.started = false; S.status = {}; S.fresh = {}; S.data = {}; S.pending = {}; S.ws = blankWS();
    PP.Charts.kill(); $('#view') && ($('#view').innerHTML = ''); setBadge(0);
    if (!silent) toast('Signed out', { icon: 'logout' });
    showGate(false);
  }
  setInterval(() => { if (S.session && S.session.exp && Date.now() > S.session.exp && $('#gate').hidden) { Poll.stop(); showGate(true); Poll.start(); } }, 30e3);

  /* ================= loader (H24 logo assembles, then the screen opens from the centre) ================= */
  function loader() {
    const el = h(`<div id="loader" role="status" aria-live="polite" aria-label="Loading"><div class="sp-half top"></div><div class="sp-half bot"></div>
      <div class="ld-core">${logoMarkup()}<div class="ld-name">${esc(B.appName)}</div><div class="ld-bar"><i></i></div><div class="ld-meta"><span class="ld-msg"><span>${esc((B.loaderText || ['Warming up'])[0])}</span></span><span class="ld-pct">0%</span></div></div></div>`);
    document.body.appendChild(el); if (document.documentElement.classList.contains('still')) el.classList.add('fast');
    let pct = 0, target = 0, raf; const bar = $('.ld-bar i', el), pc = $('.ld-pct', el);
    const step = () => { pct += (target - pct) * .12; bar.style.transform = `scaleX(${pct / 100})`; pc.textContent = Math.round(pct) + '%'; raf = requestAnimationFrame(step); }; step();
    return {
      set(p, msg) { target = Math.max(target, p); if (msg) $('.ld-msg', el).innerHTML = `<span>${esc(msg)}</span>`; },
      async done() {
        target = 100; await PP.sleep(el.classList.contains('fast') ? 150 : 380); cancelAnimationFrame(raf); bar.style.transform = 'scaleX(1)'; pc.textContent = '100%';
        el.classList.add('open'); setTimeout(() => el.remove(), 900);
      },
    };
  }

  /* ================= data sources ================= */
  const sources = () => {
    const base = ((S.session && S.session.payload.sources) || []).map((s, i) => Object.assign({ id: s.id || 's' + i }, s));
    return base.concat((S.ws.locals || []).map(x => Object.assign({ local: true }, x)));
  };
  const src = () => sources().find(s => s.id === S.cur) || sources()[0];
  const ds = () => S.data[S.cur] || null;
  const cacheKey = sid => 'cache:' + S.session.u + ':' + sid;
  function freshLoad(sid) { const keep = (+S.settings.newBadgeHours || 24) * 36e5; const m = LS.get('fresh:' + S.session.u + ':' + sid, {}); const now = Date.now(); for (const k in m) if (now - m[k] > keep) delete m[k]; S.fresh[sid] = m; return m; }
  function freshAdd(sid, rows) { const m = S.fresh[sid] || freshLoad(sid); const now = Date.now(); rows.forEach(r => m[r.k] = now); LS.set('fresh:' + S.session.u + ':' + sid, m); }
  async function fetchBuild(s) {
    const table = await PP.Data.fetchSource(s, { timeout: (cfg.DATA && cfg.DATA.timeoutSeconds) || 20 });
    const built = PP.Data.build(table, { id: s.id, name: s.name, dateOrder: S.settings.dateOrder });
    if (!s.local && s.type !== 'demo') IDB.set(cacheKey(s.id), { table, at: Date.now() });
    return built;
  }
  async function loadCached(s) {
    const c = await IDB.get(cacheKey(s.id)); if (!c || !c.table) return null;
    const d = PP.Data.build(c.table, { id: s.id, name: s.name, dateOrder: S.settings.dateOrder }); d.fetchedAt = c.at; d.cached = true; return d;
  }
  function errText(e) {
    const c = e && e.code;
    if (c === 'PRIVATE' || c === 'BLOCKED') return 'Can’t read the sheet. Share it as “Anyone with the link · Viewer”, publish it to the web, or use the Apps Script link.';
    if (c === 'OFFLINE') return 'You’re offline. Showing the last saved copy.';
    if (c === 'TIMEOUT') return 'Google took too long to answer. Trying again soon.';
    return (e && e.message) || 'Something went wrong while reading the sheet.';
  }

  /* ================= live checking ================= */
  const Poll = {
    t: null, busy: false, next: 0,
    start() { this.stop(); const m = Math.max(.25, +S.settings.checkMinutes || (cfg.DATA && cfg.DATA.checkMinutes) || 2); this.next = Date.now() + m * 6e4; this.t = setInterval(() => { this.next = Date.now() + m * 6e4; if (!document.hidden) this.tick(); else this.missed = true; }, m * 6e4); },
    stop() { clearInterval(this.t); this.t = null; },
    async tick(manual) {
      if (this.busy || !S.session) return; this.busy = true; island('checking');
      let added = 0, failed = null;
      for (const s of sources()) {
        if (s.local) continue;
        try {
          const nd = await fetchBuild(s); const old = S.data[s.id]; const df = PP.Data.diff(old, nd);
          S.status[s.id] = { at: Date.now(), err: null };
          if (!old) { S.data[s.id] = nd; continue; }
          if (!df.added.length && !df.removed && old.rows.length === nd.rows.length && !old.cached) { old.fetchedAt = nd.fetchedAt; continue; }
          if (S.settings.autoUpdate || manual || old.cached) { apply(s.id, nd, df.added); added += s.id === S.cur ? df.added.length : 0; }
          else { S.pending[s.id] = { ds: nd, added: df.added, removed: df.removed }; }
        } catch (e) { failed = e; S.status[s.id] = { at: Date.now(), err: e }; }
      }
      this.busy = false;
      const p = S.pending[S.cur];
      if (p) { island('new', p.added.length, p.removed); notify(p.added.length); }
      else if (failed && (S.status[S.cur] || {}).err) island(failed.code === 'OFFLINE' ? 'offline' : 'error', errText(failed));
      else if (added) { island('applied', added); notify(added, true); }
      else island('live');
      if (manual && !failed && !added && !p) toast('Up to date', { icon: 'check' });
    },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Poll.missed && S.session && $('#gate').hidden) { Poll.missed = false; Poll.tick(); } });
  window.addEventListener('online', () => S.session && Poll.tick());
  window.addEventListener('offline', () => S.session && island('offline', 'You’re offline. Showing the last saved copy.'));
  function apply(sid, nd, added) {
    S.data[sid] = nd; delete S.pending[sid]; if (added && added.length) freshAdd(sid, added);
    if (sid === S.cur) { setBadge(0); render(true); }
  }
  function showPending() { const p = S.pending[S.cur]; if (!p) return; apply(S.cur, p.ds, p.added); island('applied', p.added.length); Feel.go('done'); }
  function notify(n, applied) {
    if (!n) return; Feel.sound('chime');
    if (!applied) setBadge(n);
    if (document.hidden && S.settings.notifySystem && can('alerts') && 'Notification' in window && Notification.permission === 'granted') {
      try { const nn = new Notification(`${F.plural(n, 'new entry', 'new entries')} in ${src().name}`, { body: B.appName + ' · tap to open', icon: 'icons/icon-192.png', tag: 'pp-new', renotify: true }); nn.onclick = () => { window.focus(); nn.close(); }; } catch (e) { }
    }
  }
  function setBadge(n) { try { if (S.settings.appBadge === false) n = 0; if (n && navigator.setAppBadge) navigator.setAppBadge(n); else if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (e) { } document.title = (n ? `(${n}) ` : '') + B.appName; }

  /* ================= island (live status) ================= */
  let islT = null;
  function island(state, a, b) {
    const el = $('#island'); if (!el) return; clearTimeout(islT);
    const d = ds(); const at = d ? d.fetchedAt : 0;
    let html = '';
    if (state === 'checking') html = `<span class="isl-spin"></span><span class="isl-txt">Checking for new entries</span>`;
    else if (state === 'new') html = `<span class="isl-n">+${F.compact(a)}</span><span class="isl-txt">${a ? F.plural(a, 'new entry', 'new entries') : 'The sheet changed'}${b ? ` · ${b} removed` : ''}</span><button class="isl-act" data-a="show">Show</button>`;
    else if (state === 'applied') { html = `<span class="isl-n">${ic('check')}</span><span class="isl-txt">${F.plural(a, 'new entry', 'new entries')} added</span>`; islT = setTimeout(() => island('live'), 4500); }
    else if (state === 'error') html = `<span class="isl-dot bad"></span><span class="isl-txt" title="${esc(a)}">Can’t reach the sheet</span><button class="isl-act" data-a="retry">Retry</button>`;
    else if (state === 'offline') html = `<span class="isl-ic">${ic('offline')}</span><span class="isl-txt">Offline · saved copy</span>`;
    else html = `<span class="isl-pulse">${ic('pulse')}</span><span class="isl-txt">${d && d.cached ? 'Saved copy · ' + F.ago(at) : 'Live · ' + (at ? F.ago(at) : 'starting')}</span>`;
    el.dataset.state = state; el.innerHTML = html; el.title = state === 'error' ? a : '';
  }
  setInterval(() => { const el = $('#island'); if (el && el.dataset.state === 'live') island('live'); }, 30e3);
  function islandMenu(anchor) {
    const d = ds(); const st = S.status[S.cur] || {};
    PP.menu(anchor, [
      { head: src() ? src().name : 'Sheet' },
      { html: `<div class="isl-info"><div><span>Last read</span><b>${d ? F.ago(d.fetchedAt) : '—'}</b></div><div><span>Next check</span><b>${Poll.t ? 'in ' + Math.max(0, Math.round((Poll.next - Date.now()) / 6e4)) + ' min' : 'off'}</b></div><div><span>Entries</span><b>${d ? F.num(d.rows.length) : '—'}</b></div>${st.err ? `<p class="isl-err">${esc(errText(st.err))}</p>` : ''}</div>` },
      { label: 'Check now', icon: 'refresh', fn: () => Poll.tick(true) },
      { label: 'Show new entries automatically', icon: 'zap', on: !!S.settings.autoUpdate, fn: () => { setSetting('autoUpdate', !S.settings.autoUpdate); toast(S.settings.autoUpdate ? 'New entries will appear automatically' : 'You’ll be asked before new entries appear', { icon: 'zap' }); } },
      src() && src().type === 'demo' ? { label: 'Add a test entry (demo)', icon: 'plus', fn: () => { PP.Data.Demo.addOne(); Poll.tick(); } } : null,
    ]);
  }

  /* ================= persistence ================= */
  const save = PP.debounce(() => { if (!S.session) return; if (!LS.set('ws:' + S.session.u, S.ws)) toast('This device is out of storage space for your marks', { icon: 'alert' }); }, 250);
  function setSetting(k, v) {
    S.settings[k] = v; if (S.session) LS.set('settings:' + S.session.u, S.settings);
    LS.set('settings:global', { theme: S.settings.theme, motion: S.settings.motion, haptics: S.settings.haptics, tapSound: S.settings.tapSound });
    if (k === 'theme' || k === 'motion') { applyTheme(); render(); }
    if (k === 'checkMinutes') Poll.start();
    if (k === 'autoUpdate' && v && S.pending[S.cur]) showPending();
    if (['density', 'wrap', 'rowNumbers'].includes(k) && PP.Table.root) PP.Table.refresh(true);
    if (['dateOrder', 'weekStart', 'locale', 'currency', 'excludeHidden', 'smart', 'predictions', 'salesSummary', 'anomalies', 'newBadgeHours'].includes(k)) { applySettings(); if (k === 'dateOrder') Poll.tick(true); else render(); }
    if (k === 'showExplore') renderShell();
  }
  function applySettings() { F.locale = S.settings.locale || 'en-IN'; F.currency = S.settings.currency ?? '₹'; applyTheme(); }

  /* ================= start ================= */
  async function start(fromLogin) {
    S.started = true; const L = loader();
    S.premium = !!S.session.premium;
    S.settings = Object.assign({}, cfg.DEFAULTS, { showExplore: B.explore ? B.explore.defaultOn !== false : false }, LS.get('settings:global', {}), LS.get('settings:' + S.session.u, {}));
    applySettings();
    S.ws = Object.assign(blankWS(), LS.get('ws:' + S.session.u, {}));
    const list = sources();
    S.cur = list.some(s => s.id === S.ws.source) ? S.ws.source : (list[0] && list[0].id);
    const msgs = B.loaderText || ['Warming up', 'Reading your sheet', 'Finding patterns', 'Almost there'];
    L.set(12, msgs[1] || msgs[0]);
    await Promise.all([PP.loadScript('vendor/chart.umd.js').catch(() => null), PP.sleep(document.documentElement.classList.contains('still') ? 200 : 1900)].concat(list.map(async (s, i) => {
      S.fresh[s.id] = freshLoad(s.id);
      const cached = s.local ? null : await loadCached(s).catch(() => null);
      if (cached) S.data[s.id] = cached;
      try {
        const d = await Promise.race([fetchBuild(s), PP.sleep(14000).then(() => { throw Object.assign(new Error('slow'), { code: 'TIMEOUT' }); })]);
        if (cached) { const df = PP.Data.diff(cached, d); freshAdd(s.id, df.added); if (s.id === S.cur && df.added.length) S._since = df.added.length; }
        S.data[s.id] = d; S.status[s.id] = { at: Date.now(), err: null };
      } catch (e) { S.status[s.id] = { at: Date.now(), err: e }; }
      L.set(30 + 60 * (i + 1) / list.length, msgs[2] || msgs[0]);
    })));
    L.set(96, msgs[3] || msgs[msgs.length - 1]);
    PP.Charts.setDefaults();
    renderShell(); $('#app').hidden = false;
    route();
    await L.done();
    const st = S.status[S.cur];
    if (st && st.err && !ds()) island('error', errText(st.err)); else if (st && st.err) island(st.err.code === 'OFFLINE' ? 'offline' : 'error', errText(st.err)); else if (S._since) { island('applied', S._since); toast(`${F.plural(S._since, 'new entry', 'new entries')} since your last visit`, { icon: 'bell' }); S._since = 0; } else island('live');
    Poll.start(); PP.Export.Auto.start();
    if (!LS.get('toured:' + S.session.u)) setTimeout(() => Tour.start(), 700);
    else setTimeout(maybeInstall, 1500);
    if (fromLogin) toast(`Welcome${S.session.payload.name ? ', ' + esc(S.session.payload.name) : ''}`, { icon: 'user' });
  }

  /* ================= shell ================= */
  const PAGES = [['overview', 'Overview', 'overview', null], ['data', 'Data', 'table', null], ['charts', 'Charts', 'chart', null], ['insights', 'Insights', 'sparkles', 'insights'], ['compare', 'Compare', 'compare', 'compare'], ['reports', 'Reports', 'report', 'reports']];
  function renderShell() {
    const app = $('#app'); const list = sources(); const name = S.session.payload.name || S.session.u;
    const showEx = B.explore && B.explore.available !== false && S.settings.showExplore;
    const navItem = ([k, l, i, f]) => !f || exists(f) ? `<a href="#/${k}" class="nv ${S.page === k ? 'on' : ''}" data-page="${k}" ${S.page === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span>${f && !can(f) ? `<em class="pro-tag" title="Premium">${ic('crown')}</em>` : ''}</a>` : '';
    app.innerHTML = `
      <aside id="side" class="${S.settings.sidebarCollapsed ? 'mini' : ''}" aria-label="Main">
        <div class="sb-brand">${smallLogo()}<div class="sb-bt"><b>${esc(B.appName)}</b><small>${esc(B.company || '')}</small></div><button class="ibtn sm sb-col" data-a="collapse" aria-label="Collapse sidebar" data-tip="Collapse">${ic('left')}</button></div>
        ${list.length > 1 ? `<div class="sb-src"><button class="srcbtn" data-a="sources">${ic('database')}<span>${esc(src().name)}</span>${ic('down')}</button></div>` : ''}
        <nav class="sb-nav" data-tour="nav">${PAGES.map(navItem).join('')}</nav>
        <div class="sb-grow"></div>
        <div class="sb-foot">
          ${!S.premium && Object.values(cfg.FEATURES).includes('premium') ? `<button class="sb-pro" data-a="unlock">${ic('crown')}<span>Unlock premium</span></button>` : ''}
          ${showEx ? `<a class="sb-link" href="${esc(B.explore.url)}" target="_blank" rel="noopener">${ic('sparkles')}<span>${esc(B.explore.text)}</span>${ic('external', 'ext')}</a>` : ''}
          <button class="sb-user" data-a="account">${ic('user')}<span><b>${esc(name)}</b><small>${S.premium ? 'Premium' : 'Basic'}</small></span>${ic('more')}</button>
          ${madeBy('sb-made')}
        </div>
      </aside>
      <div id="main">
        <header id="top">
          <button class="ibtn top-menu" data-a="drawer" aria-label="Menu">${ic('menu')}</button>
          <div class="top-title"><h1 id="pgTitle"></h1>${list.length > 1 ? `<button class="srcmini" data-a="sources">${esc(src().name)}${ic('down')}</button>` : `<span class="srcname">${esc(src() ? src().name : '')}</span>`}</div>
          <div id="island" class="isl" role="status" aria-live="polite" tabindex="0" data-tour="island"></div>
          <div class="top-acts">
            <button class="ibtn" data-a="refresh" aria-label="Check for new entries" data-tip="Check now">${ic('refresh')}</button>
            <button class="ibtn" data-a="theme" aria-label="Theme" data-tip="Theme">${ic(document.documentElement.dataset.theme === 'dark' ? 'moon' : 'sun')}</button>
            ${exists('commandBar') ? `<button class="ibtn hide-sm" data-a="palette" aria-label="Command bar" data-tip="Search actions (⌘K)">${ic('search')}</button>` : ''}
            <button class="ibtn" id="btn-settings" data-a="settings" aria-label="Settings" data-tip="Settings" data-tour="settings">${ic('settings')}</button>
          </div>
        </header>
        <main id="view" tabindex="-1"></main>
      </div>
      <nav id="tabbar" aria-label="Pages">${PAGES.slice(0, 4).map(navItem).join('')}<button class="nv" data-a="more">${ic('more')}<span>More</span></button></nav>
      <div class="scrim-side" data-a="drawer"></div>`;
    island(S.pending[S.cur] ? 'new' : 'live', S.pending[S.cur] ? S.pending[S.cur].added.length : 0);
  }
  document.addEventListener('click', e => {
    const isl = e.target.closest('#island');
    if (isl) { const b = e.target.closest('.isl-act'); if (b) { if (b.dataset.a === 'show') showPending(); else Poll.tick(true); return; } return islandMenu(isl); }
    const t = e.target.closest('#app [data-a]'); if (!t || t.closest('.dt') || t.closest('.page')) return;
    const a = t.dataset.a;
    if (a === 'refresh') { t.classList.add('spinning'); Poll.tick(true).finally(() => setTimeout(() => t.classList.remove('spinning'), 400)); }
    else if (a === 'theme') { const order = ['light', 'dark', 'auto']; const nx = order[(order.indexOf(S.settings.theme) + 1) % 3]; setSetting('theme', nx); renderShell(); toast(nx === 'auto' ? 'Theme follows your device' : nx === 'dark' ? 'Dark theme' : 'Paper white theme', { icon: nx === 'dark' ? 'moon' : nx === 'auto' ? 'auto' : 'sun' }); }
    else if (a === 'settings') Settings.open();
    else if (a === 'collapse') { setSetting('sidebarCollapsed', !S.settings.sidebarCollapsed); $('#side').classList.toggle('mini', !!S.settings.sidebarCollapsed); setTimeout(() => window.dispatchEvent(new Event('resize')), 260); }
    else if (a === 'drawer') document.body.classList.toggle('side-open');
    else if (a === 'unlock') need();
    else if (a === 'account') accountMenu(t);
    else if (a === 'sources') sourceMenu(t);
    else if (a === 'palette') Palette.open();
    else if (a === 'more') PP.menu(t, [...PAGES.slice(4).filter(p => !p[3] || exists(p[3])).map(([k, l, i, f]) => ({ label: l, icon: i, badge: f && !can(f), fn: () => go(k) })), '-', { label: 'Settings', icon: 'settings', fn: () => Settings.open() }, { label: 'Take the tour', icon: 'tour', fn: () => Tour.start() }, { label: 'Install app', icon: 'install', fn: () => installSheet() }]);
  });
  document.addEventListener('click', e => { const n = e.target.closest('#side .nv'); if (n) document.body.classList.remove('side-open'); });
  function accountMenu(t) {
    PP.menu(t, [
      { head: (S.session.payload.name || S.session.u) + (S.premium ? ' · Premium' : ' · Basic') },
      !S.premium && Object.values(cfg.FEATURES).includes('premium') ? { label: 'Unlock premium', icon: 'crown', fn: () => need() } : null,
      S.premium && !(S.session.payload.tier === 'premium' || S.session.viaPremium) ? { label: 'Lock premium features', icon: 'lock', fn: () => { S.premium = false; S.session.premium = false; saveSession(); renderShell(); render(); toast('Premium locked', { icon: 'lock' }); } } : null,
      { label: 'Settings', icon: 'settings', fn: () => Settings.open() },
      { label: 'Take the tour', icon: 'tour', fn: () => Tour.start() },
      { label: 'Install app', icon: 'install', fn: () => installSheet() },
      '-',
      { label: 'Lock now', icon: 'lock', fn: () => showGate(true) },
      { label: 'Sign out', icon: 'logout', danger: true, fn: () => signOut() },
    ], { align: 'left' });
  }
  function sourceMenu(t) {
    PP.menu(t, [{ head: 'Sheets' }, ...sources().map(s => ({ label: s.name + (s.local ? ' (file)' : ''), icon: s.local ? 'sheet' : 'database', on: s.id === S.cur, fn: () => switchSource(s.id) })), '-', { label: 'Open a file as data…', icon: 'upload', badge: !can('localFiles'), fn: () => PP.Export.openDataFile() },
      ...(sources().some(s => s.local) ? [{ label: 'Remove a file…', icon: 'trash', danger: true, fn: () => PP.menu(t, sources().filter(s => s.local).map(s => ({ label: 'Remove ' + s.name, icon: 'trash', danger: true, fn: () => removeLocal(s.id) }))) }] : [])], { align: 'left' });
  }
  function switchSource(id) { S.cur = id; S.ws.source = id; save(); PP.Table.sel.clear(); renderShell(); render(); }
  function addLocalSource(s) { S.ws.locals = (S.ws.locals || []).concat(s); save(); fetchBuild(s).then(d => { S.data[s.id] = d; switchSource(s.id); }); }
  function removeLocal(id) { S.ws.locals = S.ws.locals.filter(x => x.id !== id); IDB.del('local:' + id); delete S.data[id]; if (S.cur === id) S.cur = sources()[0].id; save(); renderShell(); render(); }

  /* ================= routing ================= */
  function go(p) { if (location.hash !== '#/' + p) location.hash = '#/' + p; else route(); }
  function route() {
    if (!S.session || !$('#view')) return;
    let p = (location.hash.match(/^#\/(\w+)/) || [])[1] || S.settings.startPage || 'overview';
    if (!PAGES.some(x => x[0] === p)) p = 'overview';
    const f = (PAGES.find(x => x[0] === p) || [])[3]; if (f && !exists(f)) p = 'overview';
    S.page = p; $$('.nv[data-page]').forEach(n => { n.classList.toggle('on', n.dataset.page === p); if (n.dataset.page === p) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current'); });
    render();
  }
  window.addEventListener('hashchange', route);
  function render(soft) {
    if (!S.session || !$('#view')) return;
    const v = $('#view'); const p = S.page; const d = ds();
    $('#pgTitle').textContent = (PAGES.find(x => x[0] === p) || ['', 'Overview'])[1];
    if (!soft) PP.Charts.kill(v);
    if (!d) { v.innerHTML = noData(); return; }
    if (!d.cols.length) { v.innerHTML = `<div class="empty big">${ic('sheet')}<h3>This sheet is empty</h3><p>There are no column headings yet. As soon as the form or website writes its first row, it will appear here.</p><button class="btn ghost" onclick="PP.App.retry()">${ic('refresh')}Check again</button></div>`; return; }
    const sy = soft ? v.scrollTop : 0;
    if (p === 'data') { if (soft && PP.Table.root && PP.Table.root.isConnected && PP.Table.ds && PP.Table.ds.id === d.id) { PP.Table.ds = d; PP.Table.refresh(true); return; } v.innerHTML = '<div class="page pg-data"></div>'; PP.Table.mount($('.pg-data', v), d); }
    else { PP.Charts.kill(v); PP.Pages[p](v, d); }
    if (!soft) { v.scrollTop = 0; v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); } else v.scrollTop = sy;
  }
  function noData() {
    const st = S.status[S.cur] || {}; const s = src();
    if (!s) return `<div class="empty big">${ic('database')}<h3>No sheet is connected to this account</h3><p>Ask whoever set up this dashboard to add a Google Sheet link to your account.</p></div>`;
    return `<div class="empty big">${ic(st.err ? 'alert' : 'database')}<h3>${st.err ? 'The sheet could not be read' : 'Loading your sheet…'}</h3><p>${st.err ? esc(errText(st.err)) : ''}</p>${st.err ? `<button class="btn primary" onclick="PP.App.retry()">${ic('refresh')}Try again</button>` : '<span class="spin"></span>'}</div>`;
  }
  // the date window for analytic pages
  const range = () => PP.A.range(S.rangeKey, ds(), S.custom);
  function rowsIn(rng) { const d = ds(); if (!d) return []; const ann = PP.S.ws.ann[S.cur] || {}; let rows = d.rows; if (S.settings.excludeHidden !== false) rows = rows.filter(r => !(ann[r.k] && ann[r.k].x)); return d.timeCol > -1 && rng ? PP.A.inRange(rows, rng.from, rng.to) : rows; }
  function rangeBar() {
    const d = ds(); if (!d || d.timeCol < 0) return '';
    return `<div class="range" role="tablist" aria-label="Date range" data-tour="range">${PP.A.RANGES.map(([k, l]) => `<button role="tab" class="${S.rangeKey === k ? 'on' : ''}" data-range="${k}" aria-selected="${S.rangeKey === k}">${l.replace(' days', 'D').replace(' months', 'M').replace('All time', 'All')}</button>`).join('')}<button class="${S.rangeKey === 'custom' ? 'on' : ''}" data-range="custom" aria-label="Custom range">${ic('calendar')}<span>${S.rangeKey === 'custom' ? esc(range().label) : ''}</span></button></div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-range]'); if (!b) return;
    if (b.dataset.range === 'custom') return customRange();
    S.rangeKey = b.dataset.range; render(true);
  });
  function customRange() {
    const r = range(); const iso = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const body = h(`<div class="row2"><label class="fld"><span>From</span><input class="inp" type="date" name="f" value="${iso(r.from)}"></label><label class="fld"><span>To</span><input class="inp" type="date" name="t" value="${iso(r.to)}"></label></div>`);
    PP.modal({ title: 'Custom range', icon: 'calendar', size: 'sm', body, actions: [{ label: 'Cancel' }, { label: 'Apply', kind: 'primary', fn: () => { const [y1, m1, d1] = body.querySelector('[name=f]').value.split('-').map(Number), [y2, m2, d2] = body.querySelector('[name=t]').value.split('-').map(Number); if (!y1 || !y2) return false; let a = new Date(y1, m1 - 1, d1).getTime(), z = new Date(y2, m2 - 1, d2, 23, 59, 59).getTime(); if (z < a) [a, z] = [z, a]; S.custom = { from: a, to: z }; S.rangeKey = 'custom'; render(true); } }] });
  }
  function drill(ci, label) {
    const v = PP.S.ws.views[S.cur] || (PP.S.ws.views[S.cur] = { order: null, hidden: [], widths: {}, sort: [], filters: [], search: '', quick: '', saved: [], pinFirst: true });
    const val = String(label).startsWith('Other (') ? null : label === '(blank)' ? null : label;
    v.filters = (v.filters || []).filter(f => f.c !== ci); v.quick = '';
    v.filters.push(val == null ? { c: ci, op: 'empty' } : { c: ci, op: 'in', vals: [val] }); save(); go('data');
    toast(`Showing ${esc(ds().cols[ci].name)}: ${esc(label)}`, { icon: 'filter' });
  }
  function addChart(spec) {
    const list = S.ws.charts[S.cur] || (S.ws.charts[S.cur] = []);
    const limit = +cfg.BASIC_CHART_LIMIT || 4;
    if (!can('unlimitedCharts') && list.length >= limit) { need('unlimitedCharts').then(ok => ok && addChart(spec)); return; }
    list.push(Object.assign({}, spec, { id: PP.uid('c') })); save(); toast('Added to your board', { icon: 'chart', action: { label: 'View', fn: () => go('charts') } }); if (S.page === 'charts') render();
  }

  /* ================= settings ================= */
  const Settings = {
    groups() {
      const tz = [[0, 'Sunday'], [1, 'Monday'], [6, 'Saturday']];
      return [
        { id: 'look', t: 'Appearance', i: 'sun', items: [
          { k: 'theme', l: 'Theme', type: 'seg', o: [['light', 'Paper', 'sun'], ['dark', 'Dark', 'moon'], ['auto', 'Auto', 'auto']] },
          { k: 'motion', l: 'Animations', d: 'Smooth transitions and the opening animation', type: 'tog' },
          { k: 'density', l: 'Table spacing', type: 'seg', o: [['compact', 'Tight'], ['comfortable', 'Normal'], ['spacious', 'Roomy']] },
          { k: 'wrap', l: 'Wrap long text in the table', type: 'tog' },
          { k: 'rowNumbers', l: 'Show sheet row numbers', type: 'tog' },
          { k: 'startPage', l: 'Open on', type: 'sel', o: PAGES.filter(p => !p[3] || exists(p[3])).map(p => [p[0], p[1]]) },
        ] },
        { id: 'live', t: 'Live updates', i: 'pulse', items: [
          { k: 'autoUpdate', l: 'Show new entries automatically', d: 'When off, you get a “Show” button and decide when the screen changes', type: 'tog' },
          { k: 'checkMinutes', l: 'Check the sheet every', type: 'sel', o: [[1, '1 minute'], [2, '2 minutes'], [5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes']] },
          { k: 'notifySound', l: 'Chime when new entries arrive', type: 'tog' },
          { k: 'appBadge', l: 'Count on the app icon', d: 'Shows how many new entries are waiting (installed app)', type: 'tog' },
          { k: 'notifySystem', l: 'System notifications', d: 'Get a notification when the app is in the background', type: 'tog', f: 'alerts', onOn: () => { if ('Notification' in window && Notification.permission !== 'granted') Notification.requestPermission().then(p => { if (p !== 'granted') { setSetting('notifySystem', false); toast('Notifications are blocked in your browser settings', { icon: 'bell' }); Settings.paint(); } }); } },
          { k: 'newBadgeHours', l: 'Mark entries as “New” for', type: 'sel', o: [[6, '6 hours'], [12, '12 hours'], [24, '1 day'], [72, '3 days'], [168, '1 week']] },
          { btn: 'Check now', i: 'refresh', fn: () => Poll.tick(true) },
        ] },
        { id: 'feel', t: 'Sound & touch', i: 'vibrate', items: [
          { k: 'haptics', l: 'Haptic taps', d: D.ios ? 'Light taps on iPhone using the system switch' : 'Short vibrations on supported phones', type: 'tog' },
          { k: 'tapSound', l: 'Click sounds', type: 'tog' },
          { k: 'rollSound', l: 'Roll ticks while scrolling', d: 'A soft tick like turning a dial', type: 'tog' },
        ] },
        { id: 'data', t: 'Numbers & dates', i: 'hash', items: [
          { k: 'currency', l: 'Currency symbol', type: 'sel', o: [['₹', '₹ Rupee'], ['$', '$ Dollar'], ['S$', 'S$ Singapore'], ['€', '€ Euro'], ['£', '£ Pound'], ['AED ', 'AED Dirham'], ['', 'None']] },
          { k: 'locale', l: 'Number style', type: 'sel', o: [['en-IN', '1,23,456 (India)'], ['en-US', '123,456 (US)'], ['en-GB', '123,456 (UK)'], ['en-SG', '123,456 (Singapore)'], ['de-DE', '123.456 (Europe)']] },
          { k: 'dateOrder', l: 'Dates in the sheet are written as', d: 'Only matters when a date like 03/04 could mean either', type: 'sel', o: [['auto', 'Detect automatically'], ['dmy', 'Day / Month / Year'], ['mdy', 'Month / Day / Year']] },
          { k: 'weekStart', l: 'Weeks start on', type: 'sel', o: tz },
          { k: 'excludeHidden', l: 'Leave hidden rows out of charts and numbers', type: 'tog' },
        ] },
        { id: 'smart', t: 'Smart features', i: 'sparkles', pro: true, items: [
          { k: 'smart', l: 'Smart summary', d: 'A plain-language recap at the top of Overview', type: 'tog', f: 'insights' },
          { k: 'salesSummary', l: 'Sales summary', d: 'Totals, averages and changes when the sheet has an amount column', type: 'tog', f: 'salesSummary' },
          { k: 'predictions', l: 'Predictions', d: 'Forecast the next weeks from recent patterns', type: 'tog', f: 'predictions' },
          { k: 'anomalies', l: 'Unusual-day alerts', d: 'Spot spikes and silent days', type: 'tog', f: 'anomalies' },
        ] },
        { id: 'files', t: 'Files & backups', i: 'folder', pro: true, items: [
          { custom: 'folder', f: 'folderSave' },
          { k: 'autosave', l: `Back up my workspace every ${cfg.AUTOSAVE_HOURS || 3} hours`, d: 'Charts, marks, notes, filters and settings', type: 'tog', f: 'folderSave' },
          { custom: 'backup' },
          { btn: 'Export workspace', i: 'download', f: 'workspaceFiles', fn: () => PP.Export.exportWS() },
          { btn: 'Import workspace', i: 'upload', f: 'workspaceFiles', fn: () => PP.Export.importWS() },
          { btn: 'Open a CSV or Excel file as data', i: 'sheet', f: 'localFiles', fn: () => PP.Export.openDataFile() },
        ] },
        { id: 'app', t: 'App', i: 'install', items: [
          { custom: 'install' },
          { btn: 'Take the tour again', i: 'tour', fn: () => { Settings.m && Settings.m.close(); Tour.start(); } },
          { btn: 'Keyboard shortcuts', i: 'hash', fn: () => shortcuts() },
          B.explore && B.explore.available !== false ? { k: 'showExplore', l: 'Show “' + B.explore.text + '”', type: 'tog' } : null,
        ] },
        { id: 'acct', t: 'Account & security', i: 'lock', items: [{ custom: 'account' }] },
        { id: 'about', t: 'About', i: 'info', items: [{ custom: 'about' }] },
      ];
    },
    open(sec) {
      const body = h(`<div class="settings"><nav class="st-nav" aria-label="Settings sections"></nav><div class="st-main"></div></div>`);
      this.m = PP.modal({ title: 'Settings', icon: 'settings', size: 'xl', cls: 'settings-m', body, onClose: () => { this.m = null; } });
      this.body = body; this.paint();
      body.addEventListener('click', e => this.click(e)); body.addEventListener('change', e => this.change(e));
      if (sec) setTimeout(() => { const t = $('#st-' + sec, body); if (t) t.scrollIntoView({ block: 'start' }); }, 80);
    },
    paint() {
      if (!this.body) return; const body = this.body; const gs = this.groups(); const sv = S.settings;
      const st = $('.st-main', body).scrollTop;
      $('.st-nav', body).innerHTML = gs.map(g => `<a href="#st-${g.id}" data-jump="${g.id}">${ic(g.i)}<span>${g.t}</span>${g.pro && !S.premium ? `<em class="pro-tag">${ic('crown')}</em>` : ''}</a>`).join('');
      $('.st-main', body).innerHTML = gs.map(g => `<section class="st-sec" id="st-${g.id}"><h3>${ic(g.i)}${g.t}${g.pro ? `<span class="tier ${S.premium ? 'on' : ''}">${ic('crown')}${S.premium ? 'Premium · on' : 'Premium'}</span>` : `<span class="tier basic">Included</span>`}</h3><div class="st-list">${g.items.filter(Boolean).map(it => this.item(it, sv)).join('')}</div></section>`).join('');
      $('.st-main', body).scrollTop = st;
      Folderline.fill(body);
    },
    item(it, sv) {
      const locked = it.f && !can(it.f); const hidden = it.f && !exists(it.f); if (hidden) return '';
      const lock = locked ? `<em class="pro-tag" title="Premium">${ic('crown')}</em>` : '';
      if (it.btn) return `<button class="st-row st-btn" data-btn="${esc(it.btn)}" ${locked ? 'data-locked="' + it.f + '"' : ''}>${ic(it.i || 'right')}<span>${esc(it.btn)}</span>${lock}${ic('right', 'chev')}</button>`;
      if (it.custom) return this.custom(it.custom, it);
      const v = sv[it.k]; let ctl = '';
      if (it.type === 'tog') ctl = `<label class="tog"><input type="checkbox" data-k="${it.k}" ${v && !locked ? 'checked' : ''} ${locked ? 'data-locked="' + it.f + '"' : ''}><i></i></label>`;
      else if (it.type === 'seg') ctl = `<div class="seg">${it.o.map(([k, l, i]) => `<button data-k="${it.k}" data-v="${k}" class="${String(v) === String(k) ? 'on' : ''}">${i ? ic(i) : ''}${l}</button>`).join('')}</div>`;
      else if (it.type === 'sel') ctl = `<select class="inp sm" data-k="${it.k}">${it.o.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      return `<div class="st-row ${it.type === 'seg' ? 'col' : ''}"><div class="st-l"><b>${esc(it.l)}${lock}</b>${it.d ? `<small>${esc(it.d)}</small>` : ''}</div>${ctl}</div>`;
    },
    custom(kind, it) {
      if (kind === 'folder') return `<div class="st-row"><div class="st-l"><b>Save files into a folder ${can('folderSave') ? '' : `<em class="pro-tag">${ic('crown')}</em>`}</b><small class="fold-state">Exports and backups ask where to save each time.</small></div><div class="st-ctl"><button class="btn ghost sm" data-folder="pick">${ic('folder')}Choose folder</button><button class="btn ghost sm" data-folder="forget" hidden>Disconnect</button></div></div>`;
      if (kind === 'backup') { const at = LS.get('autosave:' + S.session.u, 0), wh = LS.get('autosaveWhere:' + S.session.u, 'device'); return `<div class="st-row"><div class="st-l"><b>Last backup</b><small>${at ? F.ago(at) + (wh === 'folder' ? ' · in your folder' : ' · on this device') : 'Not yet'}</small></div><button class="btn ghost sm" data-backup>${ic('save')}Back up now</button></div>`; }
      if (kind === 'install') { const inst = D.standalone(); return `<div class="st-row"><div class="st-l"><b>Install ${esc(B.appName)}</b><small>${inst ? 'Installed on this device' : 'Use it like an app on ' + esc(D.name) + ' — opens full screen, works offline with the last copy'}</small></div><button class="btn ${inst ? 'ghost' : 'primary'} sm" data-install>${ic(inst ? 'check' : 'install')}${inst ? 'Installed' : 'Install'}</button></div>`; }
      if (kind === 'account') {
        const exp = S.session.exp; const premOn = Object.values(cfg.FEATURES).includes('premium');
        return `<div class="st-row"><div class="st-l"><b>${esc(S.session.payload.name || S.session.u)}</b><small>Signed in as ${esc(S.session.u)} · ${S.premium ? 'Premium — every feature is on' : 'Basic'}</small></div>${premOn ? (S.premium ? (S.session.payload.tier === 'premium' ? `<span class="tier on">${ic('crown')}Premium</span>` : `<button class="btn ghost sm" data-acct="lockpro">${ic('lock')}Lock premium</button>`) : `<button class="btn primary sm" data-acct="unlock">${ic('crown')}Unlock premium</button>`) : ''}</div>
          <div class="st-row"><div class="st-l"><b>Password check</b><small>${exp ? `Asks for your password every ${cfg.SECURITY.lockAfterHours} hours · next ${F.dt(exp)}` : 'Does not ask again on this device'}</small></div><button class="btn ghost sm" data-acct="lock">${ic('lock')}Lock now</button></div>
          <div class="st-row"><div class="st-l"><b>Sign out</b><small>Your marks and charts stay on this device for next time</small></div><button class="btn danger-ghost sm" data-acct="out">${ic('logout')}Sign out</button></div>
          <div class="st-row"><div class="st-l"><b>Clear this device</b><small>Removes saved copies, marks, notes and charts stored by this app on this device</small></div><button class="btn danger-ghost sm" data-acct="wipe">${ic('trash')}Clear</button></div>`;
      }
      if (kind === 'about') return `<div class="about"><img src="${esc((B.logo && B.logo.image) || 'icons/icon-192.png')}" alt=""><div><b>${esc(B.appName)}</b><small>Version ${esc(cfg.VERSION)} · ${esc(B.company || '')}</small>${madeBy('about-made')}</div></div>${B.explore && B.explore.available !== false && S.settings.showExplore ? `<a class="st-row st-btn" href="${esc(B.explore.url)}" target="_blank" rel="noopener">${ic('sparkles')}<span>${esc(B.explore.text)}</span>${ic('external', 'chev')}</a>` : ''}<p class="st-fine">${ic('lock')}Read-only: this dashboard only reads your Google Sheet. Strike-throughs, highlights, hidden rows, notes and charts are saved on this device and in your backups — never in the sheet.</p>`;
      return '';
    },
    async click(e) {
      const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); const t = $('#st-' + j.dataset.jump, this.body); t && t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const seg = e.target.closest('.seg button[data-k]'); if (seg) { setSetting(seg.dataset.k, seg.dataset.v); this.paint(); if (seg.dataset.k === 'theme') renderShell(); return; }
      const b = e.target.closest('[data-btn]'); if (b) { if (b.dataset.locked && !(await need(b.dataset.locked))) return; const it = this.groups().flatMap(g => g.items).find(x => x && x.btn === b.dataset.btn); it && it.fn(); return; }
      const f = e.target.closest('[data-folder]'); if (f) { if (!(await need('folderSave'))) return; if (f.dataset.folder === 'pick') await PP.Export.Folder.pick(); else await PP.Export.Folder.forget(); this.paint(); return; }
      if (e.target.closest('[data-backup]')) { await PP.Export.Auto.tick(true); this.paint(); return; }
      if (e.target.closest('[data-install]')) { installSheet(); return; }
      const a = e.target.closest('[data-acct]'); if (a) {
        const k = a.dataset.acct;
        if (k === 'unlock') { await need(); this.paint(); }
        else if (k === 'lockpro') { S.premium = false; S.session.premium = false; saveSession(); renderShell(); render(); this.paint(); }
        else if (k === 'lock') { this.m.close(); showGate(true); }
        else if (k === 'out') { this.m.close(); signOut(); }
        else if (k === 'wipe' && await PP.confirmBox('Clear this device?', 'Saved copies of the sheet, your marks, notes, charts and settings for this account will be removed from this device. Exported files are not affected.', 'Clear', true)) {
          const u = S.session.u; Object.keys(localStorage).filter(x => x.startsWith('pp:') && x.includes(u)).forEach(x => localStorage.removeItem(x)); for (const s of sources()) await IDB.del('cache:' + u + ':' + s.id); await IDB.del('backups:' + u); await IDB.del('folder:' + u); this.m.close(); signOut(true);
        }
      }
    },
    async change(e) {
      const t = e.target; const k = t.dataset.k; if (!k) return;
      if (t.type === 'checkbox') {
        if (t.dataset.locked) { t.checked = false; if (!(await need(t.dataset.locked))) return; t.checked = true; }
        setSetting(k, t.checked); const it = this.groups().flatMap(g => g.items).find(x => x && x.k === k); if (t.checked && it && it.onOn) it.onOn();
      } else setSetting(k, isNaN(t.value) || t.value === '' || k === 'currency' ? t.value : +t.value);
      if (k === 'showExplore') this.paint();
    },
  };
  const Folderline = { async fill(body) { const s = $('.fold-state', body); if (!s) return; const n = await PP.Export.Folder.name(); if (n) { s.textContent = `Saving into “${n}”. Backups and exports go there without asking.`; $('[data-folder="forget"]', body).hidden = false; $('[data-folder="pick"]', body).innerHTML = ic('folder') + 'Change'; } else if (!PP.Export.Folder.supported()) s.textContent = `${D.name}'s browser can’t save into a folder, so each file asks where to go.`; } };
  function flagFolder() { if (!S._folderFlagged) { S._folderFlagged = true; toast('Reconnect your backup folder to keep saving there', { icon: 'folder', action: { label: 'Reconnect', fn: async () => { const hd = await PP.Export.Folder.handle(); if (hd && await PP.Export.Folder.perm(hd, true)) { toast('Folder reconnected', { icon: 'check' }); PP.Export.Auto.tick(true); } } } }); } }

  /* ================= tour ================= */
  const Tour = {
    steps() {
      const narrow = D.narrow();
      return [
        { t: `Welcome to ${B.appName}`, d: `This is a live window into ${src() ? '“' + src().name + '”' : 'your Google Sheet'}. Everything new that reaches the sheet shows up here. A quick look around?`, page: 'overview' },
        { sel: '#island', t: 'Live status', d: 'It checks the sheet every few minutes. When new entries arrive you’ll see them here — tap Show. Tap it any time to check now or turn on automatic updates.' },
        { sel: narrow ? '#tabbar' : '.sb-nav', t: 'Pages', d: 'Overview for the big picture, Data for every raw entry, Charts for your own visuals, plus Insights, Compare and Reports.' },
        { sel: '[data-tour="range"]', t: 'Time window', d: 'Choose the dates every number and chart uses. Pick the calendar for any custom range.' },
        { sel: '.kpis', t: 'Key numbers', d: 'Each one compares with the previous period of the same length, so you see the direction straight away.' },
        { sel: '.summary', t: 'Summary', d: 'A plain-language recap: what changed today, this week and this month.' },
        { sel: '[data-tour="search"]', page: 'data', t: 'Every entry', d: 'Search across all columns. Links, emails and phone numbers are tappable.' },
        { sel: '[data-tour="filter"]', page: 'data', t: 'Make it yours', d: narrow ? 'Filter, sort and pick columns. Long-press an entry to highlight, strike through, flag or hide it — the real sheet never changes.' : 'Filter, sort, hide and drag columns. Right-click a row to highlight, strike through, flag or hide it — the real sheet never changes.' },
        { sel: '[data-tour="export"]', page: 'data', t: 'Take it with you', d: 'Export what you see as CSV, Excel or PDF. Every page can also be saved as an HD image, PDF or Word file.' },
        { sel: '#btn-settings', t: 'Settings', d: 'Themes, automatic updates, sounds, backups, install and this tour again.' },
        { t: 'You’re all set', d: 'Install the app for one-tap access on this device. You can replay this tour from Settings.', end: true },
      ];
    },
    start() {
      this.i = 0; this.list = this.steps(); this.prevPage = S.page;
      this.el && this.el.remove();
      this.el = h(`<div class="tour" role="dialog" aria-label="Tour"><div class="tr-hole"></div><div class="tr-card"><div class="tr-top"><span class="tr-n"></span><button class="ibtn sm tr-x" aria-label="Skip tour">${ic('x')}</button></div><h3></h3><p></p><div class="tr-dots"></div><div class="tr-acts"><button class="btn ghost sm tr-back">${ic('left')}Back</button><button class="btn primary sm tr-next">Next${ic('right')}</button></div></div></div>`);
      document.body.appendChild(this.el);
      $('.tr-x', this.el).onclick = () => this.end(); $('.tr-back', this.el).onclick = () => this.show(this.i - 1); $('.tr-next', this.el).onclick = () => this.i >= this.list.length - 1 ? this.end(true) : this.show(this.i + 1);
      this.key = e => { if (e.key === 'Escape') this.end(); if (e.key === 'ArrowRight') $('.tr-next', this.el).click(); if (e.key === 'ArrowLeft' && this.i) this.show(this.i - 1); };
      document.addEventListener('keydown', this.key); window.addEventListener('resize', this.re = () => this.place());
      this.show(0);
    },
    async show(i) {
      if (i < 0) return; this.i = i; const s = this.list[i];
      if (s.page && S.page !== s.page) { go(s.page); await PP.sleep(320); }
      let tgt = s.sel ? $(s.sel) : null;
      if (s.sel && (!tgt || !tgt.getClientRects().length)) { if (i < this.list.length - 1 && !s.end) return this.show(i + (i >= this.i ? 1 : -1)); tgt = null; }
      this.tgt = tgt; if (tgt) tgt.scrollIntoView({ block: 'center', behavior: 'smooth' });
      $('.tr-n', this.el).textContent = `${i + 1} of ${this.list.length}`; $('h3', this.el).textContent = s.t; $('p', this.el).textContent = s.d;
      $('.tr-dots', this.el).innerHTML = this.list.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      $('.tr-back', this.el).style.visibility = i ? 'visible' : 'hidden';
      $('.tr-next', this.el).innerHTML = s.end ? (D.standalone() ? 'Done' : `${ic('install')}Install app`) : i === 0 ? `Show me${ic('right')}` : `Next${ic('right')}`;
      if (s.end && !D.standalone()) $('.tr-acts', this.el).dataset.end = '1'; else delete $('.tr-acts', this.el).dataset.end;
      setTimeout(() => this.place(), tgt ? 280 : 0); Feel.go('tick');
    },
    place() {
      if (!this.el) return; const hole = $('.tr-hole', this.el), card = $('.tr-card', this.el);
      if (!this.tgt) { hole.style.cssText = `left:50%;top:50%;width:0;height:0`; card.style.cssText = `left:50%;top:50%;transform:translate(-50%,-50%)`; return; }
      const r = this.tgt.getBoundingClientRect(), p = 8;
      hole.style.cssText = `left:${r.left - p}px;top:${r.top - p}px;width:${r.width + 2 * p}px;height:${r.height + 2 * p}px`;
      const cw = Math.min(340, innerWidth - 24), ch = card.offsetHeight || 200;
      let x = PP.clamp(r.left + r.width / 2 - cw / 2, 12, innerWidth - cw - 12), y = r.bottom + 16;
      if (y + ch > innerHeight - 12) y = r.top - ch - 16; if (y < 12) y = PP.clamp(innerHeight / 2 - ch / 2, 12, innerHeight - ch - 12);
      card.style.cssText = `left:${x}px;top:${y}px;width:${cw}px`;
    },
    end(finished) {
      if (!this.el) return; this.el.classList.add('out'); const el = this.el; this.el = null; setTimeout(() => el.remove(), 260);
      document.removeEventListener('keydown', this.key); window.removeEventListener('resize', this.re);
      LS.set('toured:' + S.session.u, 1);
      if (finished && !D.standalone()) installSheet(); else if (S.page !== 'overview' && this.prevPage === 'overview') go('overview');
    },
  };

  /* ================= install ================= */
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installEvt = e; });
  window.addEventListener('appinstalled', () => { S.installEvt = null; toast(`${B.appName} installed`, { icon: 'check' }); LS.set('installAsk', 'done'); });
  function installSheet() {
    const ua = navigator.userAgent; const inApp = D.standalone();
    let how;
    if (inApp) how = `<p class="m-text">You’re already using the installed app. ${ic('check')}</p>`;
    else if (S.installEvt) how = `<p class="m-text">Install ${esc(B.appName)} on ${esc(D.name)}. It opens in its own window, starts faster and keeps working with the last copy when you’re offline.</p><button class="btn primary wide" data-go>${ic('install')}Install now</button>`;
    else if (D.ios) how = `<ol class="steps"><li>${ic('share')}<span>Tap <b>Share</b> ${/CriOS|FxiOS|EdgiOS/.test(ua) ? 'in the address bar' : 'at the bottom of Safari'}</span></li><li>${ic('plus')}<span>Choose <b>Add to Home Screen</b></span></li><li>${ic('check')}<span>Tap <b>Add</b>. Open it from your Home Screen.</span></li></ol>`;
    else if (D.mac && D.safari) how = `<ol class="steps"><li>${ic('share')}<span>In Safari, open the <b>File</b> menu (or Share)</span></li><li>${ic('plus')}<span>Choose <b>Add to Dock</b></span></li></ol>`;
    else if (/SamsungBrowser/.test(ua)) how = `<ol class="steps"><li>${ic('menu')}<span>Tap the menu</span></li><li>${ic('plus')}<span><b>Add page to</b> → <b>Home screen</b></span></li></ol>`;
    else if (D.firefox && !D.android) how = `<p class="m-text">Firefox on computers can’t install web apps. Open this link in Chrome, Edge, Brave or Safari and choose <b>Install</b> — or keep using it here.</p>`;
    else if (D.android) how = `<ol class="steps"><li>${ic('more')}<span>Open the browser menu (⋮)</span></li><li>${ic('install')}<span>Tap <b>Install app</b> or <b>Add to Home screen</b></span></li></ol>`;
    else how = `<ol class="steps"><li>${ic('install')}<span>Click the <b>install</b> icon at the right end of the address bar</span></li><li>${ic('check')}<span>Or open the browser menu → <b>Install ${esc(B.appName)}</b></span></li></ol>`;
    const body = h(`<div class="inst"><div class="inst-hero"><img src="icons/icon-192.png" alt=""><div><b>${esc(B.appName)}</b><small>${esc(B.company || '')}</small></div></div>${how}
      <div class="devs">${[['monitor', 'Windows'], ['monitor', 'Mac'], ['monitor', 'Linux'], ['phoneDev', 'Android'], ['phoneDev', 'iPhone'], ['phoneDev', 'iPad']].map(([i, n]) => `<span class="${D.name === n ? 'on' : ''}">${ic(i)}${n}</span>`).join('')}</div><p class="st-fine">Works on every device with a modern browser, including foldables and Chromebooks. No app store needed.</p></div>`);
    const m = PP.modal({ title: 'Install the app', icon: 'install', size: 'sm', body, actions: inApp ? [{ label: 'Close' }] : [{ label: 'Don’t ask again', fn: () => LS.set('installAsk', 'never') }, { label: 'Not now', kind: 'primary' }] });
    const gb = body.querySelector('[data-go]'); if (gb) gb.onclick = async () => { S.installEvt.prompt(); const c = await S.installEvt.userChoice.catch(() => ({})); S.installEvt = null; if (c && c.outcome === 'accepted') { LS.set('installAsk', 'done'); m.close(); } };
  }
  function maybeInstall() { const a = LS.get('installAsk'); if (D.standalone() || a === 'never' || a === 'done') return; const n = LS.get('installSeen', 0); if (n >= 3) return; LS.set('installSeen', n + 1); if (n === 0 || n === 2) installSheet(); }

  /* ================= command bar & shortcuts ================= */
  const Palette = {
    open() {
      if (!can('commandBar')) return need('commandBar');
      const d = ds(); const cmds = [
        ...PAGES.filter(p => !p[3] || exists(p[3])).map(([k, l, i]) => ({ l: 'Go to ' + l, i, fn: () => go(k) })),
        { l: 'Check for new entries', i: 'refresh', fn: () => Poll.tick(true) }, { l: 'New chart', i: 'plus', fn: () => PP.Charts.builder(d, null, addChart) },
        { l: 'Switch theme', i: 'sun', fn: () => $('[data-a="theme"]').click() }, { l: 'Settings', i: 'settings', fn: () => Settings.open() }, { l: 'Take the tour', i: 'tour', fn: () => Tour.start() },
        { l: 'Export workspace', i: 'download', fn: () => PP.Export.exportWS() }, { l: 'Lock now', i: 'lock', fn: () => showGate(true) },
        ...(d ? d.cols.map(c => ({ l: 'Chart ' + c.name, i: 'chart', fn: () => PP.Charts.builder(d, { x: c.i, title: c.name, type: PP.Data.isNumType(c.type) ? 'bar' : 'hbar' }, addChart) })) : []),
        ...(d ? d.cols.filter(c => c.type === 'category').map(c => ({ l: 'Filter by ' + c.name, i: 'filter', fn: () => { go('data'); setTimeout(() => PP.Table.filterBox(null, c.i), 300); } })) : []),
      ];
      const body = h(`<div class="pal"><label class="search big"><span>${ic('search')}</span><input placeholder="Type a command or a column name" autofocus></label><ul class="pal-l"></ul></div>`);
      const m = PP.modal({ title: false, size: 'md', cls: 'palette', body });
      let sel = 0; const paint = () => { const q = body.querySelector('input').value.toLowerCase(); const list = cmds.filter(c => c.l.toLowerCase().includes(q)).slice(0, 9); sel = Math.min(sel, Math.max(0, list.length - 1)); body.querySelector('.pal-l').innerHTML = list.map((c, i) => `<li class="${i === sel ? 'on' : ''}" data-i="${cmds.indexOf(c)}">${ic(c.i)}<span>${esc(c.l)}</span></li>`).join('') || '<li class="none">No matches</li>'; };
      body.querySelector('input').addEventListener('input', () => { sel = 0; paint(); });
      body.querySelector('input').addEventListener('keydown', e => { const n = $$('.pal-l li[data-i]', body).length; if (e.key === 'ArrowDown') { sel = (sel + 1) % n; paint(); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = (sel - 1 + n) % n; paint(); e.preventDefault(); } if (e.key === 'Enter') { const li = $$('.pal-l li[data-i]', body)[sel]; if (li) { m.close(); cmds[+li.dataset.i].fn(); } } });
      body.querySelector('.pal-l').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) { m.close(); cmds[+li.dataset.i].fn(); } });
      paint();
    },
  };
  function shortcuts() {
    const k = [['1 – 6', 'Switch pages'], ['/', 'Search entries'], ['R', 'Check for new entries'], ['T', 'Switch theme'], ['N', 'New chart'], ['⌘K / Ctrl K', 'Command bar'], ['?', 'This list'], ['Esc', 'Close'], ['↑ ↓', 'Move between entries in details']];
    PP.modal({ title: 'Keyboard shortcuts', icon: 'hash', size: 'sm', body: `<ul class="keys">${k.map(([a, b]) => `<li><kbd>${a}</kbd><span>${b}</span></li>`).join('')}</ul>` });
  }
  document.addEventListener('keydown', e => {
    if (!S.session || !$('#gate').hidden || document.documentElement.classList.contains('modal-open') || $('.tour')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return Palette.open(); }
    if (e.target.matches('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const visible = PAGES.filter(p => !p[3] || exists(p[3]));
    if (/^[1-6]$/.test(e.key) && visible[+e.key - 1]) go(visible[+e.key - 1][0]);
    else if (e.key === '/') { e.preventDefault(); if (S.page !== 'data') { go('data'); setTimeout(() => PP.Table.focusSearch(), 250); } else PP.Table.focusSearch(); }
    else if (e.key === 'r') Poll.tick(true); else if (e.key === 't') $('[data-a="theme"]').click(); else if (e.key === 'n' && ds()) PP.Charts.builder(ds(), null, addChart); else if (e.key === '?') shortcuts();
  });

  /* ================= service worker ================= */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('A new version is ready', { icon: 'sparkles', ms: 15000, action: { label: 'Reload', fn: () => { w.postMessage('skip'); location.reload(); } } }); }); });
    }).catch(() => { });
  }

  /* ================= boot ================= */
  let booted = false;
  function boot() {
    if (booted) return; booted = true;
    PP.sprite(); applyTheme();
    document.title = B.appName;
    const s = loadSession();
    if (s && (!s.exp || Date.now() < s.exp)) { S.session = s; start(false); }
    else if (s && s.exp) { S.session = s; showGate(true); }
    else showGate(false);
  }
  PP.App = { S, can, need, exists, save, setSetting, applySettings, render, renderShell, range, rowsIn, rangeBar, drill, addChart, go, blankWS, marksChanged: () => { }, flagFolder, addLocalSource, retry: () => Poll.tick(true), src, ds, island, madeBy, smallLogo, Tour, installSheet, Settings, Poll, celebrate, errText };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

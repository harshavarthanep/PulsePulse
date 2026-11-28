/* Pulse Pulse · data.js — reading Google Sheets (read-only), parsing, typing and diffing */
(function () {
  'use strict';
  const PP = window.PP;
  const { hash } = PP;

  /* ---------- CSV ---------- */
  function parseCSV(t) {
    t = String(t || '').replace(/^\uFEFF/, '');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
      else if (c !== '\r') f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }

  /* ---------- where to read from ---------- */
  function resolve(src) {
    const u = String(src.url || '').trim();
    if (src.type === 'demo' || u === 'demo') return { kind: 'demo' };
    if (src.type === 'local') return { kind: 'local' };
    if (!u) throw err('NOURL', 'This source has no link yet.');
    if (/script\.google(usercontent)?\.com/.test(u)) {
      const x = new URL(u); if (src.token) x.searchParams.set('token', src.token); if (src.sheet) x.searchParams.set('sheet', src.sheet);
      return { kind: 'json', url: x.toString() };
    }
    if (/\/spreadsheets\/d\/e\//.test(u)) { // "Publish to web" link
      let x = u.replace(/\/pubhtml.*$/, '/pub').replace(/\/pub\?.*$/, '/pub');
      const gid = (u.match(/[?&#]gid=(\d+)/) || [])[1];
      x += '?output=csv' + (gid ? '&gid=' + gid : '') + (src.sheet ? '&sheet=' + encodeURIComponent(src.sheet) : '');
      return { kind: 'csv', url: x };
    }
    const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (m) {
      const gid = (u.match(/[?&#]gid=(\d+)/) || [])[1];
      let x = `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&headers=1`;
      if (src.sheet) x += '&sheet=' + encodeURIComponent(src.sheet); else if (gid) x += '&gid=' + gid;
      return { kind: 'csv', url: x, gviz: true };
    }
    if (/\.json(\?|$)/i.test(u)) return { kind: 'json', url: u };
    return { kind: 'csv', url: u };
  }
  function err(code, msg) { const e = new Error(msg); e.code = code; return e; }

  async function fetchText(url, ms) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_pp=' + Date.now(), { signal: ac.signal, cache: 'no-store', redirect: 'follow' });
      if (!r.ok) throw err(r.status === 401 || r.status === 403 ? 'PRIVATE' : 'HTTP', 'The sheet answered with error ' + r.status + '.');
      return await r.text();
    } catch (e) {
      if (e.code) throw e;
      if (e.name === 'AbortError') throw err('TIMEOUT', 'The sheet took too long to answer.');
      if (!navigator.onLine) throw err('OFFLINE', 'You are offline.');
      throw err('BLOCKED', 'The sheet could not be read. It may be private, or the link may be wrong.');
    } finally { clearTimeout(t); }
  }

  /** Returns a 2-D table (first row = headers). Never writes to the sheet. */
  async function fetchSource(src, o = {}) {
    const r = resolve(src); const ms = (o.timeout || 20) * 1000;
    if (r.kind === 'demo') return Demo.table();
    if (r.kind === 'local') { const t = await PP.IDB.get('local:' + src.id); if (!t) throw err('NOLOCAL', 'This file is no longer stored on this device.'); return t; }
    const text = await fetchText(r.url, ms);
    if (/^\s*<(!doctype|html)/i.test(text)) throw err('PRIVATE', 'Google returned a sign-in page instead of data. The sheet is private.');
    if (r.kind === 'json' || /^\s*[\[{]/.test(text)) {
      let j; try { j = JSON.parse(text); } catch (e) { throw err('FORMAT', 'The link did not return readable data.'); }
      if (j && j.ok === false) throw err(j.code || 'SCRIPT', j.error || 'The Apps Script returned an error.');
      return fromJSON(j);
    }
    const rows = parseCSV(text);
    if (r.gviz && rows.length === 1 && rows[0].length === 1 && /google\.visualization/.test(text)) throw err('FORMAT', 'Google could not export this tab.');
    return rows;
  }
  function fromJSON(j) {
    if (Array.isArray(j) && j.length && Array.isArray(j[0])) return j.map(r => r.map(cell));
    if (Array.isArray(j)) { const keys = []; j.forEach(o => Object.keys(o || {}).forEach(k => { if (!keys.includes(k)) keys.push(k); })); return [keys, ...j.map(o => keys.map(k => cell(o[k])))]; }
    if (j.headers && j.rows) return [j.headers.map(cell), ...j.rows.map(r => r.map(cell))];
    if (j.values) return j.values.map(r => r.map(cell));
    if (j.data) return fromJSON(j.data);
    throw err('FORMAT', 'The JSON shape was not recognised.');
  }
  const cell = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);

  /* ---------- value parsing ---------- */
  const NUM_RE = /^\(?[-+]?\d*\.?\d+(e[-+]?\d+)?\)?%?$/i;
  function parseNum(s) {
    if (s == null) return null; let t = String(s).trim(); if (!t) return null;
    const neg = /^\(.*\)$/.test(t) || /^-/.test(t.replace(/^[^\d-]+/, ''));
    t = t.replace(/(rs\.?|inr|usd|sgd|aed)/gi, '').replace(/[₹$€£¥,\s]/g, '');
    if (!NUM_RE.test(t)) return null;
    const pc = t.endsWith('%'); let n = parseFloat(t.replace(/[()%+-]/g, ''));
    if (isNaN(n)) return null; if (neg) n = -n; if (pc) n = n / 100;
    return n;
  }
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  function hm(hh, mm, ss, ap) { let H = +(hh || 0); if (ap) { ap = ap.toLowerCase()[0]; if (ap === 'p' && H < 12) H += 12; if (ap === 'a' && H === 12) H = 0; } return [H, +(mm || 0), +(ss || 0)]; }
  function mk(y, mo, d, H = 0, M = 0, S = 0) { if (mo < 0 || mo > 11 || d < 1 || d > 31 || H > 23 || M > 59) return null; const t = new Date(y, mo, d, H, M, S); return t.getMonth() !== mo ? null : t.getTime(); }
  const TIME = '(?:[ T,]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\.\\d+)?\\s*([ap]\\.?m\\.?)?)?';
  const RE_NUMDATE = new RegExp('^(\\d{1,2})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{2,4})' + TIME + '$', 'i');
  const RE_YMD = new RegExp('^(\\d{4})[\\/.](\\d{1,2})[\\/.](\\d{1,2})' + TIME + '$', 'i');
  const RE_TXT1 = new RegExp('^(?:[a-z]+,?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-]+([a-z]{3,9})[\\s\\-,]+(\\d{4})' + TIME + '$', 'i');
  const RE_TXT2 = new RegExp('^(?:[a-z]+,?\\s+)?([a-z]{3,9})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})' + TIME + '$', 'i');
  function parseDate(s, order = 'dmy') {
    if (s == null) return null; s = String(s).trim(); if (!s || s.length > 40) return null;
    let m = s.match(/^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)$/);
    if (m) return mk(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) { const t = Date.parse(s.length === 10 ? s + 'T00:00:00' : s.replace(' ', 'T')); return isNaN(t) ? null : t; }
    if ((m = s.match(RE_NUMDATE))) {
      const a = +m[1], b = +m[2]; let y = +m[3]; if (y < 100) y += 2000; if (y < 1900 || y > 2200) return null;
      let d, mo;
      if (a > 12) { d = a; mo = b; } else if (b > 12) { mo = a; d = b; } else if (order === 'mdy') { mo = a; d = b; } else { d = a; mo = b; }
      const [H, M, S] = hm(m[4], m[5], m[6], m[7]); return mk(y, mo - 1, d, H, M, S);
    }
    if ((m = s.match(RE_YMD))) { const [H, M, S] = hm(m[4], m[5], m[6], m[7]); return mk(+m[1], +m[2] - 1, +m[3], H, M, S); }
    if ((m = s.match(RE_TXT1))) { const mo = MONTHS[m[2].slice(0, 4).toLowerCase()] ?? MONTHS[m[2].slice(0, 3).toLowerCase()]; if (mo == null) return null; const [H, M, S] = hm(m[4], m[5], m[6], m[7]); return mk(+m[3], mo, +m[1], H, M, S); }
    if ((m = s.match(RE_TXT2))) { const mo = MONTHS[m[1].slice(0, 4).toLowerCase()] ?? MONTHS[m[1].slice(0, 3).toLowerCase()]; if (mo == null) return null; const [H, M, S] = hm(m[4], m[5], m[6], m[7]); return mk(+m[3], mo, +m[2], H, M, S); }
    return null;
  }
  function detectOrder(vals, pref) {
    if (pref === 'dmy' || pref === 'mdy') return pref;
    let dmy = 0, mdy = 0;
    for (const v of vals) { const m = String(v).trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.]\d{2,4}/); if (!m) continue; if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++; }
    if (dmy > mdy) return 'dmy'; if (mdy > dmy) return 'mdy';
    return (PP.F.locale || '').startsWith('en-US') ? 'mdy' : 'dmy';
  }
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const URLR = /^(https?:\/\/|www\.)[^\s]+$/i;
  const BOOL = new Set(['yes', 'no', 'true', 'false', 'y', 'n', 'checked', 'unchecked', 'done', 'pending']);
  const PHONE_NAME = /(phone|mobile|whats ?app|contact ?(no|number)|cell|\btel\b|ph\.? ?no)/i;
  const ID_NAME = /(zip|pin ?code|postal|aadhaar|\bpan\b|gstin?|^id$|\bid$|uuid|ref(erence)? ?(no|id)|invoice ?(no|id)|order ?(no|id)|roll ?no|employee ?id)/i;
  const MONEY_NAME = /(amount|price|total|revenue|sales|paid|payment|fee|fees|cost|value|budget|salary|income|₹|inr|\brs\b|order value|deal)/i;
  const TEXT_NAME = /(message|comment|feedback|note|address|description|remark|query|details|requirement|enquiry|inquiry)/i;
  const TIME_NAME = /(timestamp|date|time|created|submitted|updated|registered|joined|when|day)/i;

  function inferType(name, vals) {
    if (!vals.length) return 'text';
    const share = f => { let c = 0; for (const v of vals) if (f(v)) c++; return c / vals.length; };
    if (/e-?mail/i.test(name) || share(v => EMAIL.test(v)) > .7) return 'email';
    if (PHONE_NAME.test(name)) return 'phone';
    if (share(v => URLR.test(v)) > .7) return 'url';
    const order = detectOrder(vals);
    const dshare = share(v => parseDate(v, order) != null);
    if ((TIME_NAME.test(name) && dshare > .6) || dshare > .85) return /^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})$/.test(vals[0]) ? 'date' : 'datetime';
    if (ID_NAME.test(name)) return 'id';
    if (TEXT_NAME.test(name) && share(v => parseNum(v) != null) <= .5) return 'longtext';
    if (share(v => parseNum(v) != null) > .85) {
      if (share(v => /^\+?\d{10,13}$/.test(v.replace(/[\s-]/g, ''))) > .7) return 'phone';
      if (MONEY_NAME.test(name) || share(v => /[₹$€£]|rs\.?/i.test(v)) > .3) return 'money';
      return share(v => /%$/.test(v.trim())) > .6 ? 'percent' : 'number';
    }
    if (share(v => BOOL.has(v.toLowerCase())) > .9) return 'bool';
    const distinct = new Set(vals.map(v => v.toLowerCase())).size;
    let len = 0; for (const v of vals) len += v.length; const avg = len / vals.length;
    if (avg > 60) return 'longtext';
    if (distinct <= 80 && avg < 40 && (distinct <= 6 || distinct <= vals.length * .5)) return 'category';
    return 'text';
  }
  const TYPE_ICON = { number: 'hash', money: 'coins', percent: 'percent', date: 'calendar', datetime: 'clock', email: 'mail', phone: 'phone', url: 'link', bool: 'check', category: 'layers', text: 'text', longtext: 'note', id: 'key' };
  const isNumType = t => t === 'number' || t === 'money' || t === 'percent';
  const isTimeType = t => t === 'date' || t === 'datetime';

  /* ---------- dataset ---------- */
  function build(table, meta = {}) {
    const raw = (table || []).filter(r => Array.isArray(r) && r.some(c => String(c == null ? '' : c).trim() !== ''));
    const ds = { id: meta.id, name: meta.name || 'Sheet', cols: [], rows: [], timeCol: -1, fetchedAt: Date.now(), byKey: new Map(), money: [], nums: [], cats: [] };
    if (!raw.length) return ds;
    let width = 0; for (const r of raw) if (r.length > width) width = r.length;
    const head = raw[0].map(c => String(c == null ? '' : c).trim());
    // drop columns that have no header and no data
    const keep = [];
    for (let c = 0; c < width; c++) { if ((head[c] || '').trim()) { keep.push(c); continue; } for (let r = 1; r < raw.length; r++) if (String(raw[r][c] == null ? '' : raw[r][c]).trim()) { keep.push(c); break; } }
    const seen = {};
    ds.cols = keep.map((c, i) => { let n = head[c] || 'Column ' + (i + 1); const b = n; let k = 2; while (seen[n.toLowerCase()]) n = b + ' (' + k++ + ')'; seen[n.toLowerCase()] = 1; return { i, name: n, type: 'text' }; });
    const occ = {};
    for (let r = 1; r < raw.length; r++) {
      const v = keep.map(c => { const x = raw[r][c]; return x == null ? '' : String(x).trim(); });
      const base = hash(v.join('\u241F')); occ[base] = (occ[base] || 0) + 1;
      ds.rows.push({ k: base + (occ[base] > 1 ? '_' + occ[base] : ''), v, p: new Array(v.length), t: null, i: r - 1 });
    }
    const pref = meta.dateOrder || 'auto';
    ds.cols.forEach(col => {
      const vals = []; for (const row of ds.rows) { const x = row.v[col.i]; if (x !== '') { vals.push(x); if (vals.length >= 1500) break; } }
      col.type = inferType(col.name, vals);
      col.order = isTimeType(col.type) ? detectOrder(vals, pref) : null;
      let filled = 0; const counts = new Map(); let min = Infinity, max = -Infinity, sum = 0, nn = 0;
      for (const row of ds.rows) {
        const x = row.v[col.i]; let p = null;
        if (x !== '') {
          filled++;
          if (isNumType(col.type)) { p = parseNum(x); if (p != null) { nn++; sum += p; if (p < min) min = p; if (p > max) max = p; } }
          else if (isTimeType(col.type)) { p = parseDate(x, col.order); if (p != null) { if (p < min) min = p; if (p > max) max = p; } }
          else if (col.type === 'bool') p = /^(yes|true|y|checked|done)$/i.test(x) ? 1 : 0;
          else p = x.toLowerCase();
          if (!isNumType(col.type) && !isTimeType(col.type) && col.type !== 'longtext') counts.set(x, (counts.get(x) || 0) + 1);
        }
        row.p[col.i] = p;
      }
      col.prof = { filled, empty: ds.rows.length - filled, fill: ds.rows.length ? filled / ds.rows.length : 0, distinct: counts.size, top: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12), min: isFinite(min) ? min : null, max: isFinite(max) ? max : null, sum: nn ? sum : null, avg: nn ? sum / nn : null, n: nn };
    });
    // the column that tells "when" a row arrived
    const dc = ds.cols.filter(c => isTimeType(c.type));
    const pick = dc.find(c => /(timestamp|created|submitted|registered)/i.test(c.name)) || dc.find(c => c.type === 'datetime') || dc[0];
    if (pick) { ds.timeCol = pick.i; for (const row of ds.rows) row.t = row.p[pick.i]; }
    for (const row of ds.rows) ds.byKey.set(row.k, row);
    ds.money = ds.cols.filter(c => c.type === 'money');
    ds.nums = ds.cols.filter(c => isNumType(c.type));
    ds.cats = ds.cols.filter(c => c.type === 'category' || c.type === 'bool');
    return ds;
  }
  function diff(prev, next) {
    if (!prev || !prev.rows) return { added: [], removed: 0 };
    const added = next.rows.filter(r => !prev.byKey.has(r.k));
    let removed = 0; for (const r of prev.rows) if (!next.byKey.has(r.k)) removed++;
    return { added, removed };
  }

  /* ---------- demo data: a realistic website registration sheet ---------- */
  const Demo = (() => {
    const rnd = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const FN = ['Aarav', 'Diya', 'Vihaan', 'Ananya', 'Arjun', 'Isha', 'Karthik', 'Meera', 'Rohan', 'Sneha', 'Aditya', 'Priya', 'Nikhil', 'Kavya', 'Rahul', 'Divya', 'Sanjay', 'Lakshmi', 'Vikram', 'Nila', 'Ethan', 'Sara', 'Omar', 'Mei', 'Lucas', 'Aisha', 'Daniel', 'Zara', 'Harish', 'Pooja'];
    const LN = ['Kumar', 'Sharma', 'Iyer', 'Reddy', 'Nair', 'Menon', 'Patel', 'Rao', 'Gupta', 'Krishnan', 'Das', 'Singh', 'Pillai', 'Joseph', 'Tan', 'Lim', 'Khan', 'Fernandes', 'Varma', 'Subramanian'];
    const CITY = [['Chennai', 24], ['Bengaluru', 18], ['Mumbai', 12], ['Hyderabad', 10], ['Coimbatore', 8], ['Delhi', 8], ['Pune', 6], ['Kochi', 5], ['Singapore', 5], ['Dubai', 4]];
    const PLAN = [['Basic', 50, 499], ['Pro', 35, 1499], ['Premium', 15, 3999]];
    const MSG = ['', '', 'Please call me in the evening.', 'Interested in the yearly plan.', 'Do you offer a student discount?', 'Need an invoice for my company.', 'Can I upgrade later?', 'Saw your Instagram reel!', 'Referred by a friend.', 'Want a demo first.', 'Is there an EMI option?', 'Looking for a team plan for 5 people.'];
    const pick = (r, arr) => { let s = 0; for (const a of arr) s += a[1]; let x = r() * s; for (const a of arr) { x -= a[1]; if (x <= 0) return a; } return arr[0]; };
    const pad = n => String(n).padStart(2, '0');
    const fmt = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    function person(r, i, ts, pool) {
      let fn, ln, email, phone, city;
      if (pool.length > 20 && r() < .06) { const p = pool[Math.floor(r() * pool.length)]; ({ fn, ln, email, phone, city } = p); }
      else { fn = FN[Math.floor(r() * FN.length)]; ln = LN[Math.floor(r() * LN.length)]; email = (fn + '.' + ln + (r() < .5 ? Math.floor(r() * 99) : '')).toLowerCase() + '@' + ['gmail.com', 'outlook.com', 'yahoo.com', 'icloud.com'][Math.floor(r() * 4)]; phone = '+91 9' + String(Math.floor(r() * 1e9)).padStart(9, '0'); city = pick(r, CITY)[0]; pool.push({ fn, ln, email, phone, city }); }
      const prog = i; // 0..1 across the timeline
      const src = pick(r, [['Instagram', 18 + prog * 26], ['Google Search', 26], ['WhatsApp', 14], ['Referral', 12 - prog * 4], ['Facebook', 12 - prog * 6], ['Website', 10]])[0];
      const plan = pick(r, PLAN); const age = (Date.now() - ts) / 864e5;
      const st = age < 2 ? pick(r, [['New', 70], ['Contacted', 25], ['Converted', 5]])[0] : pick(r, [['Converted', 34 + prog * 8], ['Contacted', 18], ['Lost', 26], ['New', 4]])[0];
      const amt = st === 'Converted' ? '₹' + plan[2].toLocaleString('en-IN') : '';
      const web = r() < .22 ? 'https://' + (ln + fn).toLowerCase() + ['.in', '.com', '.co'][Math.floor(r() * 3)] : '';
      return [fmt(new Date(ts)), fn + ' ' + ln, email, phone, city, src, plan[0], amt, st, web, MSG[Math.floor(r() * MSG.length)]];
    }
    function table() {
      const head = ['Timestamp', 'Full Name', 'Email Address', 'Phone Number', 'City', 'How did you hear about us?', 'Plan', 'Amount', 'Status', 'Website', 'Message'];
      const out = [head]; const pool = []; const now = Date.now(); const DAYS = 150;
      const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - DAYS);
      const r = rnd(2026);
      for (let d = 0; d <= DAYS; d++) {
        const day = new Date(start); day.setDate(start.getDate() + d);
        const dr = rnd(day.getFullYear() * 1000 + day.getMonth() * 40 + day.getDate());
        const wd = day.getDay(); const wf = [.55, 1.05, 1.25, 1.2, 1.1, .95, .6][wd];
        let n = Math.round((3 + d / DAYS * 9) * wf + dr() * 3);
        if (dr() < .04) n = Math.round(n * 2.6); // campaign spike
        const times = [];
        for (let k = 0; k < n; k++) { const peak = dr() < .55 ? 19 + dr() * 3.5 : 9.5 + dr() * 6; const t = new Date(day); t.setHours(0, 0, 0, 0); t.setTime(t.getTime() + Math.min(23.9, peak) * 36e5 + Math.floor(dr() * 59) * 1000); times.push(t.getTime()); }
        times.sort((a, b) => a - b).forEach(ts => { if (ts <= now) out.push(person(dr, d / DAYS, ts, pool)); });
      }
      (PP.LS.get('demo:extra', []) || []).forEach(x => out.push(x));
      return out;
    }
    function addOne() {
      const r = rnd(Date.now() % 1e9); const row = person(r, 1, Date.now(), []);
      const ex = PP.LS.get('demo:extra', []) || []; ex.push(row); PP.LS.set('demo:extra', ex.slice(-200));
    }
    return { table, addOne };
  })();

  Object.assign(PP, { Data: { parseCSV, resolve, fetchSource, build, diff, parseNum, parseDate, inferType, TYPE_ICON, isNumType, isTimeType, Demo, fromJSON } });
})();

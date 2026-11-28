/* Pulse Pulse · util.js — shared helpers, icons, feedback, layers (toast / modal / menu) */
(function () {
  'use strict';
  const PP = window.PP = window.PP || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const uid = (p = 'x') => p + Math.random().toString(36).slice(2, 9);
  const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- device ---------- */
  const ua = navigator.userAgent || '';
  const D = {
    ios: /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    android: /Android/i.test(ua),
    mac: /Macintosh/.test(ua) && !(navigator.maxTouchPoints > 1),
    win: /Windows/i.test(ua),
    linux: /Linux/i.test(ua) && !/Android/i.test(ua),
    safari: /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(ua),
    firefox: /firefox|fxios/i.test(ua),
    standalone: () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    touch: () => window.matchMedia('(pointer: coarse)').matches,
    narrow: () => window.innerWidth < 760,
  };
  D.name = D.ios ? (/iPad/.test(ua) || navigator.maxTouchPoints > 1 && !/iPhone/.test(ua) ? 'iPad' : 'iPhone') : D.android ? 'Android' : D.mac ? 'Mac' : D.win ? 'Windows' : D.linux ? 'Linux' : 'this device';

  /* ---------- format ---------- */
  const F = {
    locale: 'en-IN', currency: '₹',
    num(v, d = 0) { if (v == null || isNaN(v)) return '—'; return Number(v).toLocaleString(F.locale, { maximumFractionDigits: d, minimumFractionDigits: 0 }); },
    compact(v) {
      if (v == null || isNaN(v)) return '—'; const a = Math.abs(v);
      if (a < 10000) return F.num(v, a < 10 && v % 1 ? 1 : 0);
      return new Intl.NumberFormat(F.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(v);
    },
    money(v) { return v == null || isNaN(v) ? '—' : (F.currency || '') + F.compact(v); },
    pct(v, d = 0) { if (v == null || !isFinite(v)) return '—'; return (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%'; },
    share(v) { return v == null || !isFinite(v) ? '—' : Math.round(v * 100) + '%'; },
    date(ms, o = { day: 'numeric', month: 'short', year: 'numeric' }) { return ms == null || isNaN(ms) ? '—' : new Date(ms).toLocaleDateString(F.locale, o); },
    dt(ms) { return ms == null || isNaN(ms) ? '—' : new Date(ms).toLocaleString(F.locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); },
    time(ms) { return new Date(ms).toLocaleTimeString(F.locale, { hour: 'numeric', minute: '2-digit' }); },
    ago(ms) {
      if (!ms) return 'never'; const s = Math.round((Date.now() - ms) / 1000);
      if (s < 10) return 'just now'; if (s < 60) return s + 's ago';
      const m = Math.round(s / 60); if (m < 60) return m + ' min ago';
      const hh = Math.round(m / 60); if (hh < 24) return hh + ' h ago';
      return Math.round(hh / 24) + ' d ago';
    },
    plural: (n, w, p) => F.num(n) + ' ' + (n === 1 ? w : (p || w + 's')),
  };

  /* ---------- hashing (row identity) ---------- */
  function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
  }

  /* ---------- storage ---------- */
  const LS = {
    get(k, d = null) { try { const v = localStorage.getItem('pp:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pp:' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem('pp:' + k); } catch (e) { } },
  };
  const IDB = (() => {
    let dbp = null;
    const db = () => dbp || (dbp = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open('pulsepulse', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const s = t.objectStore('kv'); const q = fn(s); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
    return {
      get: k => tx('readonly', s => s.get(k)).catch(() => null),
      set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => null),
      del: k => tx('readwrite', s => s.delete(k)).catch(() => null),
    };
  })();

  /* ---------- icons (one inline sprite, 24px stroke set) ---------- */
  const ICONS = {
    overview: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M3 15h18M9 9.5V20"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    compare: '<path d="M8 3L4 7l4 4"/><path d="M4 7h16"/><path d="M16 21l4-4-4-4"/><path d="M20 17H4"/>',
    report: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    filter: '<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>',
    columns: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15 4v16"/>',
    sortUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    sortDown: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    sort: '<path d="M7 4v16M3 8l4-4 4 4M17 20V4M21 16l-4 4-4-4"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    up: '<path d="M18 15l-6-6-6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 15.5h1.2a1.3 1.3 0 0 0 0-2.6H8.5V17M13 12.9V17h1a2 2 0 0 0 0-4.1z"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8 13l1.2 4 1.3-3 1.3 3L13 13"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 9h16M4 15h16M10 9v12"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    unlock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 7.6-1.7"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.9 12.1L20 3M17 6l3 3M15 8l2 2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" stroke="none"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A16.8 16.8 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    strike: '<path d="M16 4H9a3 3 0 0 0 0 6h6M4 12h16M15 12a3 3 0 0 1 0 6H8"/>',
    highlight: '<path d="M9 11l-6 6v3h9l3-3"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    flag: '<path d="M4 22V4M4 4h13l-2 4.5L17 13H4"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 3v3M16 3v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    trendUp: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
    trendDown: '<path d="M3 7l6 6 4-4 8 8"/><path d="M14 17h7v-7"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    offline: '<path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 4.2-2.4M19 12.9a10 10 0 0 0-2-1.5M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8A15 15 0 0 0 10.7 5M12 20h.01"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 5 3 3v2H7v-2l3-3z"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/><path d="M12 21a2.5 2.5 0 0 1 0-5h2a3 3 0 0 0 3-3"/>',
    wand: '<path d="M15 4V2M15 10V8M11 6h2M17 6h2M4 20L14 10"/><path d="M18.5 13.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>',
    text: '<path d="M4 7V5h16v2M9 19h6M12 5v14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    phoneDev: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path d="M8 21h8M12 17v4"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9a3 3 0 0 1 5.6 1c0 2-3 3-3 3M12 17h.01"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
    forecast: '<path d="M3 17l5-5 4 3 4-6"/><path d="M16 9l5-3" stroke-dasharray="2 2.5"/><path d="M3 21h18"/>',
    layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 12l10 5 10-5M2 17l10 5 10-5"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    pulse: '<path d="M2 12h4l2.5-6 4 12 3-9 1.5 3H22"/>',
    percent: '<path d="M19 5L5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 9.3a6 6 0 1 1-6.2 6.2"/><path d="M9 6v6M7 8h3.5a1 1 0 0 1 0 2H7.5"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/>',
    pie: '<path d="M21 15.5A9.5 9.5 0 1 1 8.5 3"/><path d="M21.5 12A9.5 9.5 0 0 0 12 2.5V12z"/>',
    line: '<path d="M3 3v18h18"/><path d="M6 15l4-5 4 3 5-7"/>',
    area: '<path d="M3 3v18h18"/><path d="M6 17l4-6 4 3 5-7v10z"/>',
    barH: '<path d="M3 3v18M7 6h8M7 11h12M7 16h5"/>',
    scatter: '<path d="M3 3v18h18"/><circle cx="8" cy="15" r="1.2"/><circle cx="12" cy="10" r="1.2"/><circle cx="16" cy="13" r="1.2"/><circle cx="18" cy="6" r="1.2"/><circle cx="10" cy="16" r="1.2"/>',
    radar: '<path d="M12 2l9 6.5-3.5 10.5h-11L3 8.5z"/><path d="M12 7l4.5 3.2-1.7 5.3H9.2l-1.7-5.3z"/>',
    grid: '<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>',
    kpi: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 15V12M11 15V9M15 15v-4"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    tour: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    install: '<rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M12 7v7M9 11l3 3 3-3"/>',
    volume: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    vibrate: '<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3 9v6M21 9v6"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    rows: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M3 15h18"/>',
    cards: '<rect x="3" y="3" width="18" height="7.5" rx="2"/><rect x="3" y="13.5" width="18" height="7.5" rx="2"/>',
    print: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/>',
    gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M12 21L8.5 9 12 3l3.5 6z"/>',
    dot: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  };
  function sprite() {
    if ($('#pp-sprite')) return;
    const s = Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('');
    const el = h(`<svg id="pp-sprite" xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">${s}</svg>`);
    document.body.prepend(el);
  }
  // Inline (not <use>) so html2canvas exports render the icons correctly.
  const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.dot}</svg>`;

  /* ---------- feel: haptics + sounds (pattern from Tune Tune) ---------- */
  const Feel = {
    s: () => (PP.S && PP.S.settings) || {},
    el: null, ctx: null,
    tap(ms = 8) {
      if (this.s().haptics === false) return;
      try {
        if (navigator.vibrate) { navigator.vibrate(ms); return; }
        if (!D.ios) return;
        if (!this.el) { const l = document.createElement('label'); l.className = 'hapt'; l.setAttribute('aria-hidden', 'true'); l.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.appendChild(l); this.el = l; }
        this.el.click();
      } catch (e) { }
    },
    sound(kind) {
      const s = this.s();
      if (!s.tapSound && !(kind === 'tick' && s.rollSound) && !(kind === 'chime' && s.notifySound)) return;
      try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        if (!this.ctx || this.ctx.state === 'closed') this.ctx = new C();
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
        const c = this.ctx, now = c.currentTime;
        const note = (f, at, dur, vol, type = 'sine') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, now + at); g.gain.setValueAtTime(0.0001, now + at); g.gain.exponentialRampToValueAtTime(vol, now + at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur); o.connect(g); g.connect(c.destination); o.start(now + at); o.stop(now + at + dur + 0.02); };
        if (kind === 'tick') note(3200, 0, 0.014, 0.035, 'triangle');
        else if (kind === 'done') { note(1046.5, 0, 0.16, 0.07); note(1568, 0.07, 0.22, 0.06); }
        else if (kind === 'chime') { note(880, 0, 0.2, 0.06); note(1318.5, 0.09, 0.3, 0.05); note(1760, 0.18, 0.35, 0.04); }
        else if (kind === 'error') { note(320, 0, 0.12, 0.06, 'triangle'); note(240, 0.1, 0.16, 0.05, 'triangle'); }
        else { note(1318.5, 0, 0.06, 0.06); note(2637, 0, 0.03, 0.02, 'triangle'); }
      } catch (e) { }
    },
    go(kind = 'tap') { this.tap(kind === 'done' ? 18 : kind === 'tick' ? 4 : kind === 'error' ? [10, 40, 10] : 9); this.sound(kind); },
  };
  // scroll "crown" roll ticks
  let crownPos = new WeakMap(), crownAt = 0;
  document.addEventListener('scroll', e => {
    if (!Feel.s().rollSound) return;
    const el = e.target === document ? document.scrollingElement : e.target; if (!el || !el.classList) return;
    const horiz = el.scrollWidth > el.clientWidth + 4 && el.scrollHeight <= el.clientHeight + 4;
    const pos = Math.round((horiz ? el.scrollLeft : el.scrollTop) / (horiz ? 120 : 56));
    if (crownPos.get(el) !== pos) { const had = crownPos.has(el); crownPos.set(el, pos); if (had && Date.now() - crownAt > 45) { crownAt = Date.now(); Feel.tap(4); Feel.sound('tick'); } }
  }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Feel.ctx && Feel.ctx.state !== 'running') Feel.ctx.resume().catch(() => { Feel.ctx = null; }); });
  // every button press gets a light tap
  document.addEventListener('pointerdown', e => { const b = e.target.closest('button,.tap,[role="button"],a.btn,label.tog'); if (b && !b.disabled) Feel.go('tap'); }, { passive: true });

  /* ---------- layer: toasts ---------- */
  function layer() { let l = $('#layer'); if (!l) { l = h('<div id="layer"></div>'); document.body.appendChild(l); } return l; }
  function toast(msg, o = {}) {
    let box = $('#toasts'); if (!box) { box = h('<div id="toasts" role="status" aria-live="polite"></div>'); layer().appendChild(box); }
    const t = h(`<div class="toast ${o.tone || ''}">${o.icon ? ic(o.icon) : ''}<span>${msg}</span>${o.action ? `<button class="t-act">${esc(o.action.label)}</button>` : ''}</div>`);
    box.appendChild(t);
    if (o.action) t.querySelector('.t-act').onclick = () => { o.action.fn(); kill(); };
    const kill = () => { if (!t.isConnected) return; t.classList.add('out'); setTimeout(() => t.remove(), 260); };
    setTimeout(kill, o.ms || (o.action ? 6000 : 3200));
    while (box.children.length > 3) box.firstElementChild.remove();
    return kill;
  }

  /* ---------- layer: modal / sheet ---------- */
  const stack = [];
  function modal(o) {
    const id = uid('m');
    const el = h(`<div class="modal ${o.size || ''} ${o.cls || ''}" role="dialog" aria-modal="true" aria-labelledby="${id}t">
      <div class="m-scrim"></div>
      <div class="m-card">
        <div class="m-grab" aria-hidden="true"></div>
        ${o.title !== false ? `<header class="m-head">${o.icon ? `<span class="m-ic">${ic(o.icon)}</span>` : ''}<div class="m-tt"><h2 id="${id}t">${esc(o.title || '')}</h2>${o.sub ? `<p>${o.sub}</p>` : ''}</div><button class="ibtn m-x" aria-label="Close" data-tip="Close">${ic('x')}</button></header>` : ''}
        <div class="m-body"></div>
        ${o.actions && o.actions.length ? `<footer class="m-foot"></footer>` : ''}
      </div></div>`);
    const body = el.querySelector('.m-body');
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    const foot = el.querySelector('.m-foot');
    (o.actions || []).forEach(a => {
      const b = h(`<button class="btn ${a.kind || 'ghost'}">${a.icon ? ic(a.icon) : ''}${esc(a.label)}</button>`);
      b.onclick = async () => { const r = a.fn ? await a.fn(api) : undefined; if (r !== false && !a.keep) api.close(); };
      foot.appendChild(b);
    });
    const api = {
      el, body,
      close(v) {
        if (!el.isConnected) return; el.classList.remove('in'); el.classList.add('out');
        const i = stack.indexOf(api); if (i > -1) stack.splice(i, 1);
        setTimeout(() => el.remove(), 280); document.removeEventListener('keydown', key);
        if (!stack.length) document.documentElement.classList.remove('modal-open');
        o.onClose && o.onClose(v); if (api._prev && api._prev.focus) try { api._prev.focus(); } catch (e) { }
      },
    };
    api._prev = document.activeElement;
    const key = e => { if (e.key === 'Escape' && stack[stack.length - 1] === api && o.dismiss !== false) api.close(); };
    document.addEventListener('keydown', key);
    if (o.dismiss !== false) { el.querySelector('.m-scrim').onclick = () => api.close(); const x = el.querySelector('.m-x'); if (x) x.onclick = () => api.close(); }
    else { const x = el.querySelector('.m-x'); if (x) x.remove(); }
    // swipe down to close on touch sheets
    const card = el.querySelector('.m-card'); let sy = null, dy = 0;
    el.querySelector('.m-grab').addEventListener('pointerdown', e => { sy = e.clientY; card.setPointerCapture(e.pointerId); });
    card.addEventListener('pointermove', e => { if (sy == null) return; dy = Math.max(0, e.clientY - sy); card.style.transform = `translateY(${dy}px)`; });
    card.addEventListener('pointerup', () => { if (sy == null) return; sy = null; card.style.transform = ''; if (dy > 90 && o.dismiss !== false) api.close(); dy = 0; });
    layer().appendChild(el); stack.push(api);
    document.documentElement.classList.add('modal-open');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
    setTimeout(() => { const f = el.querySelector('[autofocus]') || el.querySelector('.m-body input:not([type=checkbox]),.m-body select'); if (f && !D.touch()) f.focus(); }, 60);
    o.onOpen && o.onOpen(api);
    return api;
  }
  const confirmBox = (title, text, ok = 'Confirm', danger = false) => new Promise(res => {
    modal({ title, size: 'sm', body: `<p class="m-text">${text}</p>`, onClose: v => res(!!v), actions: [{ label: 'Cancel' }, { label: ok, kind: danger ? 'danger' : 'primary', fn: m => { m.close(true); return false; } }] });
  });
  const promptBox = (title, label, val = '', o = {}) => new Promise(res => {
    const m = modal({ title, size: 'sm', icon: o.icon, sub: o.sub, body: `<label class="fld"><span>${esc(label)}</span><input class="inp" type="${o.type || 'text'}" value="${esc(val)}" autofocus ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} autocomplete="${o.type === 'password' ? 'current-password' : 'off'}"></label><p class="m-err" hidden></p>`, onClose: v => res(v == null ? null : v),
      actions: [{ label: 'Cancel' }, { label: o.ok || 'Save', kind: 'primary', fn: async mm => { const v = mm.body.querySelector('input').value; if (o.check) { const er = await o.check(v); if (er) { const p = mm.body.querySelector('.m-err'); p.textContent = er; p.hidden = false; mm.el.querySelector('.m-card').classList.remove('shake'); void mm.el.offsetWidth; mm.el.querySelector('.m-card').classList.add('shake'); Feel.go('error'); return false; } } mm.close(v); return false; } }] });
    m.body.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') m.el.querySelector('.m-foot .primary').click(); });
  });

  /* ---------- layer: popover menu ---------- */
  let openMenu = null;
  function menu(anchor, items, o = {}) {
    closeMenu();
    const el = h(`<div class="menu" role="menu"></div>`);
    items.filter(Boolean).forEach(it => {
      if (it === '-') return el.appendChild(h('<div class="mn-sep"></div>'));
      if (it.head) return el.appendChild(h(`<div class="mn-head">${esc(it.head)}</div>`));
      if (it.html) { const x = h(`<div class="mn-html">${it.html}</div>`); el.appendChild(x); it.bind && it.bind(x); return; }
      const b = h(`<button class="mn-it ${it.danger ? 'danger' : ''} ${it.on ? 'on' : ''}" role="menuitem" ${it.disabled ? 'disabled' : ''}>${ic(it.icon || 'dot')}<span>${esc(it.label)}</span>${it.badge ? `<em class="pro-tag">${ic('crown')}</em>` : ''}${it.on ? ic('check', 'mn-ck') : ''}${it.hint ? `<kbd>${esc(it.hint)}</kbd>` : ''}</button>`);
      b.onclick = e => { e.stopPropagation(); if (!it.stay) closeMenu(); it.fn && it.fn(b); };
      el.appendChild(b);
    });
    layer().appendChild(el);
    const r = anchor.getBoundingClientRect(), mw = el.offsetWidth, mh = el.offsetHeight;
    let x = o.align === 'left' ? r.left : r.right - mw, y = r.bottom + 6;
    if (o.at) { x = o.at.x; y = o.at.y; }
    if (y + mh > innerHeight - 8) y = Math.max(8, (o.at ? o.at.y : r.top) - mh - 6);
    x = clamp(x, 8, innerWidth - mw - 8);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    requestAnimationFrame(() => el.classList.add('in'));
    openMenu = el;
    setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', escK); }, 0);
    return el;
  }
  const outside = e => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); };
  const escK = e => { if (e.key === 'Escape') closeMenu(); };
  function closeMenu() { if (!openMenu) return; const m = openMenu; openMenu = null; m.classList.remove('in'); setTimeout(() => m.remove(), 150); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escK); }
  window.addEventListener('resize', closeMenu);

  /* ---------- lazy scripts ---------- */
  const loaded = {};
  const loadScript = src => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load ' + src)); }; document.head.appendChild(s); }));

  /* ---------- misc ---------- */
  const copyText = async t => { try { await navigator.clipboard.writeText(t); toast('Copied', { icon: 'copy' }); } catch (e) { const a = h('<textarea style="position:fixed;opacity:0"></textarea>'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast('Copied', { icon: 'copy' }); } catch (er) { toast('Copy is blocked on this browser'); } a.remove(); } };
  const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const safeName = s => String(s || 'export').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
  const stamp = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');

  Object.assign(PP, { $, $$, esc, h, clamp, uid, debounce, sleep, D, F, hash, LS, IDB, ICONS, sprite, ic, Feel, toast, modal, confirmBox, promptBox, menu, closeMenu, loadScript, copyText, cssVar, safeName, stamp, layer });
})();

/* Pulse Pulse · analytics.js — the maths behind charts, insights, predictions and comparisons */
(function () {
  'use strict';
  const PP = window.PP; const { F } = PP;
  const DAY = 864e5, HOUR = 36e5;
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ws = () => (PP.S && PP.S.settings && PP.S.settings.weekStart != null ? +PP.S.settings.weekStart : 1);

  function startOf(ms, unit) {
    const d = new Date(ms);
    switch (unit) {
      case 'hour': d.setMinutes(0, 0, 0); break;
      case 'day': d.setHours(0, 0, 0, 0); break;
      case 'week': { d.setHours(0, 0, 0, 0); const diff = (d.getDay() - ws() + 7) % 7; d.setDate(d.getDate() - diff); break; }
      case 'month': d.setHours(0, 0, 0, 0); d.setDate(1); break;
      case 'quarter': d.setHours(0, 0, 0, 0); d.setDate(1); d.setMonth(Math.floor(d.getMonth() / 3) * 3); break;
      case 'year': d.setHours(0, 0, 0, 0); d.setMonth(0, 1); break;
    }
    return d.getTime();
  }
  function add(ms, unit, n = 1) {
    const d = new Date(ms);
    switch (unit) {
      case 'hour': return ms + n * HOUR;
      case 'day': d.setDate(d.getDate() + n); break;
      case 'week': d.setDate(d.getDate() + 7 * n); break;
      case 'month': d.setMonth(d.getMonth() + n); break;
      case 'quarter': d.setMonth(d.getMonth() + 3 * n); break;
      case 'year': d.setFullYear(d.getFullYear() + n); break;
    }
    return d.getTime();
  }
  function label(ms, unit, span) {
    const d = new Date(ms);
    switch (unit) {
      case 'hour': return d.toLocaleString(F.locale, span > DAY ? { day: 'numeric', month: 'short', hour: 'numeric' } : { hour: 'numeric' });
      case 'day': return d.toLocaleDateString(F.locale, { day: 'numeric', month: 'short' });
      case 'week': return 'Wk ' + d.toLocaleDateString(F.locale, { day: 'numeric', month: 'short' });
      case 'month': return d.toLocaleDateString(F.locale, { month: 'short', year: '2-digit' });
      case 'quarter': return 'Q' + (Math.floor(d.getMonth() / 3) + 1) + ' ' + d.getFullYear();
      case 'year': return String(d.getFullYear());
    }
    return F.date(ms);
  }
  function autoUnit(span) { return span <= 2 * DAY ? 'hour' : span <= 95 * DAY ? 'day' : span <= 400 * DAY ? 'week' : 'month'; }

  /* ---------- ranges ---------- */
  const RANGES = [['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['12m', '12 months'], ['all', 'All time']];
  function range(key, ds, custom) {
    const now = Date.now(), today = startOf(now, 'day');
    if (key === 'custom' && custom && custom.from) return { from: custom.from, to: custom.to || now, key, label: F.date(custom.from) + ' – ' + F.date(custom.to || now) };
    const map = { '7d': 7, '30d': 30, '90d': 90 };
    if (map[key]) return { from: today - (map[key] - 1) * DAY, to: now, key, label: 'Last ' + map[key] + ' days' };
    if (key === '12m') return { from: add(startOf(now, 'month'), 'month', -11), to: now, key, label: 'Last 12 months' };
    let min = now; if (ds) for (const r of ds.rows) if (r.t != null && r.t < min) min = r.t;
    return { from: startOf(min, 'day'), to: now, key: 'all', label: 'All time' };
  }
  const inRange = (rows, from, to) => rows.filter(r => r.t != null && r.t >= from && r.t <= to);

  /* ---------- time series ---------- */
  function series(rows, unit, from, to, val) {
    const out = []; const idx = new Map();
    for (let t = startOf(from, unit), guard = 0; t <= to && guard < 5000; t = add(t, unit), guard++) { idx.set(t, out.length); out.push({ t, v: 0, n: 0 }); }
    for (const r of rows) {
      if (r.t == null || r.t < from || r.t > to) continue;
      const i = idx.get(startOf(r.t, unit)); if (i == null) continue;
      if (val) { const x = val(r); if (x != null) { out[i].v += x; out[i].n++; } } else { out[i].v++; out[i].n++; }
    }
    return out;
  }

  /* ---------- generic aggregation for charts ---------- */
  function aggVals(vals, agg) {
    if (agg === 'count') return vals.length;
    const nums = vals.filter(v => v != null && !isNaN(v));
    if (agg === 'distinct') return new Set(vals.filter(v => v != null && v !== '')).size;
    if (!nums.length) return 0;
    if (agg === 'sum') return nums.reduce((a, b) => a + b, 0);
    if (agg === 'avg') return nums.reduce((a, b) => a + b, 0) / nums.length;
    if (agg === 'min') return Math.min(...nums);
    if (agg === 'max') return Math.max(...nums);
    if (agg === 'median') { const s = nums.slice().sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
    return nums.length;
  }
  function groupKey(row, col) { const v = row.v[col]; return v === '' ? '(blank)' : v; }
  /**
   * spec: { x:'time'|colIdx, bucket, y:colIdx|null, agg, series:colIdx|null, top, sort, cumulative, blanks }
   * returns { labels, sets:[{name,data}], xs (time starts), kind }
   */
  function aggregate(ds, rows, spec, rng) {
    const agg = spec.y == null || spec.y === '' ? 'count' : (spec.agg || 'sum');
    const yv = r => agg === 'count' ? 1 : agg === 'distinct' ? r.v[spec.y] : r.p[spec.y];
    const top = +spec.top || 10;
    // which series (split)
    let splitVals = null;
    if (spec.series != null && spec.series !== '') {
      const c = new Map(); for (const r of rows) { const k = groupKey(r, spec.series); c.set(k, (c.get(k) || 0) + 1); }
      splitVals = [...c.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
      if (splitVals.length > 8) splitVals = splitVals.slice(0, 7).concat('Other');
    }
    const sname = r => { if (!splitVals) return 'all'; const k = groupKey(r, spec.series); return splitVals.includes(k) ? k : 'Other'; };
    let labels = [], xs = null, buckets = [];
    if (spec.x === 'time' || spec.x === 'weekday' || spec.x === 'hourOfDay') {
      const tr = rows.filter(r => r.t != null);
      if (spec.x === 'weekday' || spec.bucket === 'weekday') {
        const order = [0, 1, 2, 3, 4, 5, 6].map(i => (i + ws()) % 7);
        labels = order.map(i => WD[i].slice(0, 3)); buckets = order.map(i => tr.filter(r => new Date(r.t).getDay() === i));
      } else if (spec.x === 'hourOfDay' || spec.bucket === 'hourOfDay') {
        labels = Array.from({ length: 24 }, (_, i) => (i % 12 || 12) + (i < 12 ? 'a' : 'p'));
        buckets = labels.map((_, i) => tr.filter(r => new Date(r.t).getHours() === i));
      } else {
        let from = rng ? rng.from : Infinity, to = rng ? rng.to : -Infinity;
        if (!rng || rng.key === 'all') for (const r of tr) { if (r.t < from) from = r.t; if (r.t > to) to = r.t; }
        if (!isFinite(from)) return { labels: [], sets: [], kind: 'time' };
        const unit = !spec.bucket || spec.bucket === 'auto' ? autoUnit(to - from) : spec.bucket;
        const map = new Map(); xs = [];
        for (let t = startOf(from, unit), g = 0; t <= to && g < 3000; t = add(t, unit), g++) { map.set(t, xs.length); xs.push(t); labels.push(label(t, unit, to - from)); buckets.push([]); }
        for (const r of tr) { const i = map.get(startOf(r.t, unit)); if (i != null) buckets[i].push(r); }
        spec._unit = unit;
      }
    } else if (spec.x != null && spec.x !== '') {
      const col = ds.cols[spec.x];
      if (col && PP.Data.isNumType(col.type) && spec.bins !== false) {
        const vals = rows.map(r => r.p[col.i]).filter(v => v != null);
        if (!vals.length) return { labels: [], sets: [], kind: 'cat' };
        const mn = Math.min(...vals), mx = Math.max(...vals); const n = Math.min(12, Math.max(4, Math.round(Math.sqrt(vals.length))));
        const w = (mx - mn) / n || 1;
        for (let i = 0; i < n; i++) { labels.push(F.compact(mn + i * w) + '–' + F.compact(mn + (i + 1) * w)); buckets.push([]); }
        for (const r of rows) { const v = r.p[col.i]; if (v == null) continue; buckets[Math.min(n - 1, Math.floor((v - mn) / w))].push(r); }
      } else {
        const m = new Map();
        for (const r of rows) { const k = groupKey(r, spec.x); if (k === '(blank)' && !spec.blanks) continue; let g = m.get(k.toLowerCase()); if (!g) m.set(k.toLowerCase(), g = { k, rows: [] }); g.rows.push(r); }
        let groups = [...m.values()].map(g => ({ k: g.k, rows: g.rows, val: aggVals(g.rows.map(yv), agg) }));
        groups.sort(spec.sort === 'label' ? (a, b) => a.k.localeCompare(b.k, undefined, { numeric: true }) : (a, b) => b.val - a.val);
        if (groups.length > top) { const rest = groups.slice(top - 1); groups = groups.slice(0, top - 1); groups.push({ k: 'Other (' + rest.length + ')', rows: rest.flatMap(g => g.rows) }); }
        labels = groups.map(g => g.k); buckets = groups.map(g => g.rows);
      }
    }
    const names = splitVals || ['all'];
    const sets = names.map(nm => ({ name: nm === 'all' ? (agg === 'count' ? 'Entries' : agg[0].toUpperCase() + agg.slice(1) + ' of ' + ds.cols[spec.y].name) : nm, data: buckets.map(b => aggVals(b.filter(r => sname(r) === nm).map(yv), agg)) }));
    if (spec.cumulative) sets.forEach(s => { let a = 0; s.data = s.data.map(v => (a += v)); });
    return { labels, sets, xs, kind: xs ? 'time' : 'cat', unit: spec._unit };
  }

  /* ---------- period stats & comparisons ---------- */
  function stats(ds, rows) {
    const o = { count: rows.length, money: null, orders: 0, avgOrder: null };
    const mc = ds.money && ds.money[0];
    if (mc) { let s = 0, n = 0; for (const r of rows) { const v = r.p[mc.i]; if (v != null) { s += v; n++; } } o.money = s; o.orders = n; o.avgOrder = n ? s / n : null; o.moneyCol = mc.name; }
    return o;
  }
  const change = (a, b) => b ? (a - b) / b : (a ? null : 0);
  function presets() {
    const now = Date.now(), d0 = startOf(now, 'day'), w0 = startOf(now, 'week'), m0 = startOf(now, 'month'), q0 = startOf(now, 'quarter'), y0 = startOf(now, 'year');
    const el = now - d0;
    return [
      { id: 'today', label: 'Today vs yesterday', a: [d0, now], b: [d0 - DAY, d0 - DAY + el] },
      { id: 'week', label: 'This week vs last week', a: [w0, now], b: [add(w0, 'week', -1), add(w0, 'week', -1) + (now - w0)] },
      { id: 'month', label: 'This month vs last month', a: [m0, now], b: [add(m0, 'month', -1), Math.min(m0 - 1, add(m0, 'month', -1) + (now - m0))] },
      { id: 'l7', label: 'Last 7 days vs 7 before', a: [d0 - 6 * DAY, now], b: [d0 - 13 * DAY, d0 - 6 * DAY - 1] },
      { id: 'l30', label: 'Last 30 days vs 30 before', a: [d0 - 29 * DAY, now], b: [d0 - 59 * DAY, d0 - 29 * DAY - 1] },
      { id: 'quarter', label: 'This quarter vs last quarter', a: [q0, now], b: [add(q0, 'quarter', -1), Math.min(q0 - 1, add(q0, 'quarter', -1) + (now - q0))] },
      { id: 'year', label: 'This year vs last year', a: [y0, now], b: [add(y0, 'year', -1), add(y0, 'year', -1) + (now - y0)] },
    ];
  }
  function compare(ds, A, B, catCol) {
    const ra = inRange(ds.rows, A[0], A[1]), rb = inRange(ds.rows, B[0], B[1]);
    const sa = stats(ds, ra), sb = stats(ds, rb);
    const res = { A, B, sa, sb, dCount: change(sa.count, sb.count), dMoney: sa.money != null ? change(sa.money, sb.money) : null, dAov: sa.avgOrder != null ? change(sa.avgOrder, sb.avgOrder) : null };
    const span = Math.max(A[1] - A[0], B[1] - B[0]); const unit = span <= 2 * DAY ? 'hour' : span <= 120 * DAY ? 'day' : 'week';
    const step = unit === 'hour' ? HOUR : unit === 'day' ? DAY : 7 * DAY;
    const n = Math.max(1, Math.ceil(span / step));
    const lineOf = (rows, s) => { const arr = new Array(n).fill(0); for (const r of rows) { const i = Math.floor((r.t - s) / step); if (i >= 0 && i < n) arr[i]++; } return arr; };
    res.lineA = lineOf(ra, A[0]); res.lineB = lineOf(rb, B[0]); res.unit = unit;
    res.labels = Array.from({ length: n }, (_, i) => unit === 'hour' ? (i % 12 || 12) + (i % 24 < 12 ? 'a' : 'p') : unit === 'day' ? 'Day ' + (i + 1) : 'Wk ' + (i + 1));
    if (catCol != null && catCol !== '') {
      const ca = new Map(), cb = new Map();
      ra.forEach(r => { const k = groupKey(r, catCol); ca.set(k, (ca.get(k) || 0) + 1); });
      rb.forEach(r => { const k = groupKey(r, catCol); cb.set(k, (cb.get(k) || 0) + 1); });
      const keys = new Set([...ca.keys(), ...cb.keys()]);
      res.byCat = [...keys].map(k => ({ k, a: ca.get(k) || 0, b: cb.get(k) || 0 })).map(x => ({ ...x, d: change(x.a, x.b) })).sort((x, y) => (y.a + y.b) - (x.a + x.b)).slice(0, 20);
    }
    return res;
  }

  /* ---------- prediction ---------- */
  function forecast(daily, days = 14) {
    const hist = daily.slice(-56); if (hist.length < 10) return null;
    const avg = hist.reduce((a, b) => a + b.v, 0) / hist.length; if (!avg) return { points: [], next7: 0, next30: 0, perDay: 0 };
    const wf = new Array(7).fill(0), wc = new Array(7).fill(0);
    hist.forEach(p => { const d = new Date(p.t).getDay(); wf[d] += p.v; wc[d]++; });
    const fac = wf.map((s, i) => wc[i] ? Math.max(.15, (s / wc[i]) / avg) : 1);
    const ys = hist.map(p => p.v / fac[new Date(p.t).getDay()]);
    const n = ys.length, xm = (n - 1) / 2, ym = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0; ys.forEach((y, i) => { num += (i - xm) * (y - ym); den += (i - xm) ** 2; });
    let b = den ? num / den : 0; const a = ym - b * xm;
    b = Math.max(-ym / n, Math.min(b, ym / 7)); // keep the trend sensible
    const resid = Math.sqrt(ys.reduce((s, y, i) => s + (y - (a + b * i)) ** 2, 0) / Math.max(1, n - 2));
    const last = hist[hist.length - 1].t; const pts = [];
    for (let k = 1; k <= Math.max(days, 30); k++) { const t = add(last, 'day', k); const f = fac[new Date(t).getDay()]; const v = Math.max(0, (a + b * (n - 1 + k)) * f); pts.push({ t, v, lo: Math.max(0, v - 1.28 * resid * f), hi: v + 1.28 * resid * f }); }
    const sum = k => pts.slice(0, k).reduce((s, p) => s + p.v, 0);
    return { points: pts.slice(0, days), all: pts, next7: sum(7), next30: sum(30), perDay: sum(30) / 30, slope: b, fac };
  }
  function anomalies(daily) {
    const h = daily.slice(-90); if (h.length < 14) return [];
    const vals = h.map(p => p.v).slice().sort((a, b) => a - b); const med = vals[vals.length >> 1];
    const mad = (h.map(p => Math.abs(p.v - med)).sort((a, b) => a - b)[h.length >> 1]) || 1;
    const out = [];
    h.forEach((p, i) => {
      const z = .6745 * (p.v - med) / mad;
      if (z > 3.5 && p.v >= med + 3) out.push({ t: p.t, v: p.v, kind: 'spike', x: med ? p.v / med : null });
      else if (p.v === 0 && med >= 3 && i < h.length - 1) out.push({ t: p.t, v: 0, kind: 'drop' });
    });
    return out.slice(-6);
  }

  /* ---------- insights ---------- */
  const lc = s => String(s).toLowerCase();
  function insights(ds, rng, o = {}) {
    const out = []; if (!ds || !ds.rows.length) return out;
    const all = ds.rows; const timed = ds.timeCol > -1;
    const now = Date.now(), d0 = startOf(now, 'day');
    const push = (x) => out.push(x);
    if (timed) {
      const l7 = inRange(all, d0 - 6 * DAY, now).length, p7 = inRange(all, d0 - 13 * DAY, d0 - 6 * DAY - 1).length;
      const c = change(l7, p7);
      push({ id: 'trend7', icon: c >= 0 ? 'trendUp' : 'trendDown', tone: c > .05 ? 'up' : c < -.05 ? 'down' : 'flat', title: c == null ? `${F.plural(l7, 'new entry', 'new entries')} this week` : `${c >= 0 ? 'Up' : 'Down'} ${F.share(Math.abs(c))} in the last 7 days`, text: `${F.plural(l7, 'entry', 'entries')} in the last 7 days against ${F.num(p7)} the week before.`, metric: F.pct(c) });
      const rr = rng ? inRange(all, rng.from, rng.to) : all;
      const daily = series(all, 'day', startOf(Math.max(rng ? rng.from : 0, (all.reduce((m, r) => r.t != null && r.t < m ? r.t : m, now))), 'day'), now);
      // weekday pattern
      if (rr.length >= 14) {
        const wd = new Array(7).fill(0); rr.forEach(r => wd[new Date(r.t).getDay()]++);
        const best = wd.indexOf(Math.max(...wd)), worst = wd.indexOf(Math.min(...wd)); const tot = rr.length;
        push({ id: 'weekday', icon: 'calendar', tone: 'flat', title: `${WD[best]}s are the busiest`, text: `${F.share(wd[best] / tot)} of entries arrive on ${WD[best]}s. ${WD[worst]}s are the quietest at ${F.share(wd[worst] / tot)}.`, metric: F.share(wd[best] / tot) });
      }
      // peak hours
      const tc = ds.cols[ds.timeCol];
      if (tc && tc.type === 'datetime' && rr.length >= 20) {
        const hrs = new Array(24).fill(0); rr.forEach(r => hrs[new Date(r.t).getHours()]++);
        let bi = 0, bs = 0; for (let i = 0; i < 24; i++) { const s = hrs[i] + hrs[(i + 1) % 24] + hrs[(i + 2) % 24]; if (s > bs) { bs = s; bi = i; } }
        const fmtH = x => { x = x % 24; return (x % 12 || 12) + (x < 12 ? ' AM' : ' PM'); };
        push({ id: 'hours', icon: 'clock', tone: 'flat', title: `Peak time is ${fmtH(bi)} – ${fmtH(bi + 3)}`, text: `${F.share(bs / rr.length)} of entries land in this 3-hour window. Reply or call back around then for the best response.`, metric: F.share(bs / rr.length) });
      }
      // forecast
      if (o.predictions !== false) {
        const fc = forecast(daily, 14);
        if (fc && fc.perDay) {
          push({ id: 'forecast', icon: 'forecast', tone: fc.slope >= 0 ? 'up' : 'down', title: `About ${F.num(Math.round(fc.next7))} entries expected next week`, text: `At the current pace you can expect around ${F.num(Math.round(fc.next30))} in the next 30 days (${F.num(fc.perDay, 1)} a day). This is an estimate from recent weeks, not a promise.`, metric: '~' + F.compact(Math.round(fc.next7)) });
          const total = all.length; const steps = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 1e6];
          const goal = steps.find(s => s > total);
          if (goal && fc.perDay > 0) { const days = Math.ceil((goal - total) / fc.perDay); if (days <= 365) push({ id: 'milestone', icon: 'target', tone: 'up', title: `${F.num(goal)} entries around ${F.date(now + days * DAY, { day: 'numeric', month: 'short' })}`, text: `You have ${F.num(total)} now. ${F.num(goal - total)} more to go, roughly ${F.plural(days, 'day')} at this pace.`, metric: F.plural(days, 'day') }); }
        }
      }
      if (o.anomalies !== false) {
        anomalies(daily).slice(-3).reverse().forEach(a => push({ id: 'anom' + a.t, icon: a.kind === 'spike' ? 'zap' : 'alert', tone: a.kind === 'spike' ? 'up' : 'alert', title: a.kind === 'spike' ? `Unusual spike on ${F.date(a.t, { weekday: 'short', day: 'numeric', month: 'short' })}` : `No entries on ${F.date(a.t, { weekday: 'short', day: 'numeric', month: 'short' })}`, text: a.kind === 'spike' ? `${F.num(a.v)} entries, about ${a.x ? a.x.toFixed(1) + '×' : 'well above'} a normal day. Check what happened that day — a post, an ad or an offer often explains it.` : 'A normally active day had nothing. Check the form or website was working.', metric: a.kind === 'spike' ? F.num(a.v) : '0' }));
      }
      // streak
      let streak = 0; for (let i = daily.length - 1; i >= 0; i--) { if (daily[i].v > 0) streak++; else if (i < daily.length - 1) break; }
      if (streak >= 5) push({ id: 'streak', icon: 'bolt', tone: 'up', title: `${streak}-day streak`, text: `Entries have arrived every day for ${streak} days in a row.`, metric: streak + 'd' });
      // category movers (last 30 vs previous 30)
      const a30 = inRange(all, d0 - 29 * DAY, now), b30 = inRange(all, d0 - 59 * DAY, d0 - 29 * DAY - 1);
      if (a30.length >= 20 && b30.length >= 20) {
        let best = null;
        ds.cats.filter(c => c.type === 'category' && c.prof.distinct >= 2 && c.prof.distinct <= 30).slice(0, 5).forEach(c => {
          const sh = rows => { const m = new Map(); rows.forEach(r => { const k = r.v[c.i]; if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
          const ma = sh(a30), mb = sh(b30);
          for (const [k, va] of ma) { const sa = va / a30.length, sb = (mb.get(k) || 0) / b30.length; const d = sa - sb; if (va >= 5 && (!best || Math.abs(d) > Math.abs(best.d))) best = { c, k, sa, sb, d }; }
        });
        if (best && Math.abs(best.d) >= .04) push({ id: 'mover', icon: best.d > 0 ? 'trendUp' : 'trendDown', tone: best.d > 0 ? 'up' : 'down', title: `${best.k} is ${best.d > 0 ? 'rising' : 'falling'} in ${best.c.name}`, text: `${best.k} went from ${F.share(best.sb)} to ${F.share(best.sa)} of entries over the last 30 days.`, metric: (best.d > 0 ? '+' : '') + Math.round(best.d * 100) + ' pts' });
      }
    }
    // leaders
    ds.cats.filter(c => c.type === 'category' && c.prof.top.length > 1).slice(0, 2).forEach(c => {
      const [k, n] = c.prof.top[0]; const tot = c.prof.filled || 1;
      push({ id: 'lead' + c.i, icon: 'crown', tone: 'flat', title: `${k} leads ${c.name}`, text: `${F.share(n / tot)} of filled answers. Next is ${c.prof.top[1][0]} at ${F.share(c.prof.top[1][1] / tot)}.`, metric: F.share(n / tot) });
    });
    // repeat people
    const idc = ds.cols.find(c => c.type === 'email') || ds.cols.find(c => c.type === 'phone');
    if (idc) {
      const m = new Map(); all.forEach(r => { const k = lc(r.v[idc.i]).replace(/\s/g, ''); if (k) m.set(k, (m.get(k) || 0) + 1); });
      const reps = [...m.values()].filter(v => v > 1); const extra = reps.reduce((a, b) => a + b - 1, 0);
      if (reps.length) push({ id: 'repeat', icon: 'repeat', tone: 'flat', title: `${F.plural(reps.length, 'person', 'people')} came back more than once`, text: `Matched by ${idc.name}. ${F.plural(extra, 'entry', 'entries')} are repeats — they may be duplicates or returning customers. Filter "Repeats" in Data to review them.`, metric: F.num(reps.length), action: 'repeats' });
    }
    // money
    if (o.sales !== false && ds.money && ds.money.length && timed) {
      const w0 = startOf(now, 'week');
      const a = stats(ds, inRange(all, w0, now)), b = stats(ds, inRange(all, add(w0, 'week', -1), add(w0, 'week', -1) + (now - w0)));
      const c = change(a.money, b.money);
      push({ id: 'sales', icon: 'coins', tone: c == null ? 'flat' : c >= 0 ? 'up' : 'down', title: `${F.money(a.money)} in ${ds.money[0].name.toLowerCase()} this week`, text: `From ${F.plural(a.orders, 'paid entry', 'paid entries')}${c == null ? '' : `, ${c >= 0 ? 'up' : 'down'} ${F.share(Math.abs(c))} on the same days last week`}. Average ${F.money(a.avgOrder)} each.`, metric: F.pct(c) });
    }
    // conversion
    const stc = ds.cats.find(c => /status|stage|result|outcome/i.test(c.name));
    if (stc) {
      const good = /(convert|paid|won|closed|success|complete|enrolled|confirmed|booked|done)/i;
      const n = all.filter(r => good.test(r.v[stc.i])).length; const tot = all.filter(r => r.v[stc.i]).length;
      if (tot >= 10 && n) push({ id: 'conv', icon: 'percent', tone: 'flat', title: `${F.share(n / tot)} conversion`, text: `${F.num(n)} of ${F.num(tot)} entries reached a successful ${stc.name.toLowerCase()}.`, metric: F.share(n / tot) });
    }
    // data quality
    const weak = ds.cols.filter(c => c.prof.fill < .6 && ds.rows.length >= 10);
    if (weak.length) push({ id: 'quality', icon: 'info', tone: 'alert', title: `${F.plural(weak.length, 'field is', 'fields are')} often left empty`, text: weak.slice(0, 3).map(c => `${c.name} (${F.share(c.prof.fill)} filled)`).join(', ') + '. Consider making them required or removing them from the form.', metric: F.share(Math.min(...weak.map(c => c.prof.fill))) });
    // correlation
    const nums = ds.nums.filter(c => c.prof.n >= 10);
    for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) {
      const xs = [], ys = []; all.forEach(r => { const x = r.p[nums[i].i], y = r.p[nums[j].i]; if (x != null && y != null) { xs.push(x); ys.push(y); } });
      const r = corr(xs, ys); if (r != null && Math.abs(r) >= .6) push({ id: 'corr' + i + j, icon: 'scatter', tone: 'flat', title: `${nums[i].name} and ${nums[j].name} move together`, text: `${r > 0 ? 'When one goes up, the other usually does too' : 'When one goes up, the other usually goes down'} (correlation ${r.toFixed(2)}).`, metric: r.toFixed(2) });
    }
    return out;
  }
  function corr(x, y) { const n = x.length; if (n < 8) return null; const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n; let s = 0, sx = 0, sy = 0; for (let i = 0; i < n; i++) { s += (x[i] - mx) * (y[i] - my); sx += (x[i] - mx) ** 2; sy += (y[i] - my) ** 2; } return sx && sy ? s / Math.sqrt(sx * sy) : null; }

  /** One paragraph a person can read in 5 seconds. */
  function summary(ds, o = {}) {
    if (!ds || !ds.rows.length) return null;
    if (ds.timeCol < 0) return { lines: [`${F.plural(ds.rows.length, 'entry', 'entries')} in ${ds.name}.`], kpis: [] };
    const now = Date.now(), d0 = startOf(now, 'day'), w0 = startOf(now, 'week'), m0 = startOf(now, 'month');
    const today = inRange(ds.rows, d0, now), yest = inRange(ds.rows, d0 - DAY, d0 - DAY + (now - d0));
    const wk = inRange(ds.rows, w0, now), lwk = inRange(ds.rows, add(w0, 'week', -1), add(w0, 'week', -1) + (now - w0));
    const mo = inRange(ds.rows, m0, now), lmo = inRange(ds.rows, add(m0, 'month', -1), Math.min(m0 - 1, add(m0, 'month', -1) + (now - m0)));
    const lines = [];
    const cw = change(wk.length, lwk.length), cm = change(mo.length, lmo.length);
    lines.push(`${today.length ? F.plural(today.length, 'new entry', 'new entries') + ' today' : 'No new entries yet today'}${yest.length || today.length ? ` (${F.num(yest.length)} by this time yesterday)` : ''}. ${F.num(wk.length)} this week${cw == null ? '' : `, ${cw >= 0 ? 'up' : 'down'} ${F.share(Math.abs(cw))} on last week`}.`);
    let sales = null;
    if (o.sales !== false && ds.money.length) {
      const a = stats(ds, wk), b = stats(ds, lwk), am = stats(ds, mo), bm = stats(ds, lmo);
      sales = { week: a, lastWeek: b, month: am, lastMonth: bm, cw: change(a.money, b.money), cm: change(am.money, bm.money), col: ds.money[0].name };
      lines.push(`${F.money(a.money)} in ${ds.money[0].name.toLowerCase()} this week from ${F.plural(a.orders, 'sale')}${sales.cw == null ? '' : ` (${F.pct(sales.cw)})`}. ${F.money(am.money)} so far this month${sales.cm == null ? '' : ` (${F.pct(sales.cm)} vs the same days last month)`}.`);
    }
    const cat = ds.cats.find(c => c.type === 'category' && /(source|hear|channel|campaign|medium|referr|platform)/i.test(c.name)) || ds.cats.find(c => c.type === 'category');
    if (cat && wk.length >= 3) { const m = new Map(); wk.forEach(r => { const k = r.v[cat.i]; if (k) m.set(k, (m.get(k) || 0) + 1); }); const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0]; if (top) lines.push(`Most of this week's came from ${top[0]} (${F.share(top[1] / wk.length)}) — ${cat.name.toLowerCase().replace(/\?$/, '')}.`); }
    return { lines, today, wk, lwk, mo, lmo, cw, cm, sales };
  }

  PP.A = { DAY, HOUR, WD, startOf, add, label, autoUnit, RANGES, range, inRange, series, aggregate, aggVals, stats, change, presets, compare, forecast, anomalies, insights, summary };
})();

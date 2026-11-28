/* Pulse Pulse · charts.js — every visual: auto charts, heatmap, the chart builder and your board */
(function () {
  'use strict';
  const PP = window.PP; const { $, $$, esc, h, ic, F, A } = PP;
  // fire & water — taken from the H24 Creationz mark
  const PALETTE = ['#1F7BFF', '#FF5B2E', '#13B0C6', '#F2A516', '#6E56CF', '#E5484D', '#2BA471', '#D6409F', '#64748B', '#A0703C'];
  const live = new Map();
  const tone = () => ({ text: PP.cssVar('--text') || '#121419', muted: PP.cssVar('--muted') || '#5D6573', line: PP.cssVar('--line') || '#E3E6EB', surface: PP.cssVar('--surface') || '#fff', accent: PP.cssVar('--accent') || PALETTE[0] });
  const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

  function kill(root) { for (const [cv, ch] of live) if (!cv.isConnected || (root && root.contains(cv))) { try { ch.destroy(); } catch (e) { } live.delete(cv); } }
  function setDefaults() {
    if (!window.Chart) return; const t = tone();
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 12; Chart.defaults.color = t.muted; Chart.defaults.borderColor = t.line;
    Chart.defaults.animation.duration = PP.S && PP.S.settings.motion === false ? 0 : 650;
    Chart.defaults.plugins.tooltip.backgroundColor = t.text; Chart.defaults.plugins.tooltip.titleColor = t.surface; Chart.defaults.plugins.tooltip.bodyColor = t.surface;
    Chart.defaults.plugins.tooltip.padding = 10; Chart.defaults.plugins.tooltip.cornerRadius = 10; Chart.defaults.plugins.tooltip.boxPadding = 4; Chart.defaults.plugins.tooltip.displayColors = true;
    Chart.defaults.plugins.legend.labels.usePointStyle = true; Chart.defaults.plugins.legend.labels.boxWidth = 8; Chart.defaults.plugins.legend.labels.boxHeight = 8; Chart.defaults.plugins.legend.labels.pointStyleWidth = 10; Chart.defaults.plugins.legend.labels.padding = 14;
    Chart.defaults.maintainAspectRatio = false;
  }

  /** Draw an aggregate onto a canvas. type: bar|hbar|stacked|line|area|pie|doughnut|polar|radar|scatter */
  const LIGHT = { text: '#121419', muted: '#5D6573', line: '#E3E6EB', surface: '#FFFFFF', accent: PALETTE[0] };
  function draw(canvas, agg, o = {}) {
    if (!window.Chart) { if (canvas.parentElement) canvas.parentElement.innerHTML = `<p class="empty-s">${ic('offline')}Charts need an internet connection the first time the app opens.</p>`; return null; }
    const old = live.get(canvas); if (old) { old.destroy(); live.delete(canvas); }
    const t = o.light ? LIGHT : tone(); const type = o.type || 'bar';
    const round = ['pie', 'doughnut', 'polar'].includes(type);
    const multi = agg.sets.length > 1;
    const base = o.color || PALETTE[0];
    const fmt = o.money ? F.money : F.compact;
    const sets = agg.sets.map((s, i) => {
      const c = o.compare && i === 1 ? '#9AA3AF' : multi ? PALETTE[i % PALETTE.length] : base;
      const d = { label: s.name, data: s.data, borderColor: round ? t.surface : c, backgroundColor: round ? s.data.map((_, j) => PALETTE[j % PALETTE.length]) : c, borderWidth: round ? 2 : 0, borderRadius: 6, borderSkipped: false, maxBarThickness: 46 };
      if (type === 'line' || type === 'area') Object.assign(d, { borderWidth: 2.2, tension: .35, pointRadius: s.data.length > 40 ? 0 : 2.5, pointHoverRadius: 5, pointBackgroundColor: c, fill: type === 'area' ? 'origin' : false, backgroundColor: type === 'area' ? grad(canvas, c) : c });
      if (o.compare && i === 1) d.borderDash = [5, 5];
      if (type === 'radar') Object.assign(d, { borderWidth: 2, backgroundColor: alpha(c, .18), pointRadius: 2 });
      return d;
    });
    (o.extra || []).forEach(x => sets.push(x));
    const cfgType = { hbar: 'bar', stacked: 'bar', area: 'line', polar: 'polarArea' }[type] || type;
    const grid = { color: t.line, drawTicks: false }, noGrid = { display: false };
    const opts = {
      responsive: true, maintainAspectRatio: false, interaction: { mode: round ? 'nearest' : 'index', intersect: round },
      plugins: { legend: { display: multi || round || !!(o.extra && o.extra.length), position: round ? 'right' : 'bottom', labels: { color: t.muted } }, tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${round ? fmt(c.parsed) : type === 'hbar' ? fmt(c.parsed.x) : fmt(c.parsed.y)}` } } },
      scales: round ? {} : type === 'radar' ? { r: { grid: { color: t.line }, angleLines: { color: t.line }, pointLabels: { color: t.muted }, ticks: { display: false } } } : {
        x: { grid: type === 'hbar' ? grid : noGrid, border: { display: false }, stacked: type === 'stacked', ticks: Object.assign({ color: t.muted, maxRotation: 0, autoSkip: true, autoSkipPadding: 14 }, type === 'hbar' ? { callback: v => fmt(v) } : {}) },
        y: { grid: type === 'hbar' ? noGrid : grid, border: { display: false }, stacked: type === 'stacked', beginAtZero: true, ticks: { color: t.muted, padding: 8, maxTicksLimit: 6, callback: type === 'hbar' ? function (v) { const l = this.getLabelForValue(v); return l && l.length > 18 ? l.slice(0, 17) + '…' : l; } : v => fmt(v) } },
      },
      indexAxis: type === 'hbar' ? 'y' : 'x', animation: o.anim === false || o.light ? false : undefined,
      onClick: o.onClick ? (e, els) => { if (els[0]) o.onClick(agg.labels[els[0].index], els[0].index); } : undefined,
    };
    if (round && type !== 'polar') opts.cutout = type === 'doughnut' ? '68%' : 0;
    if (type === 'polar') opts.scales = { r: { grid: { color: t.line }, ticks: { display: false } } };
    if (PP.D.narrow() && round) opts.plugins.legend.position = 'bottom';
    const ch = new Chart(canvas, { type: cfgType, data: { labels: agg.labels, datasets: sets }, options: opts });
    live.set(canvas, ch); return ch;
  }
  function grad(canvas, c) { const g = canvas.getContext('2d').createLinearGradient(0, 0, 0, canvas.parentElement ? canvas.parentElement.clientHeight || 260 : 260); g.addColorStop(0, alpha(c, .28)); g.addColorStop(1, alpha(c, 0)); return g; }
  function scatter(canvas, ds, rows, xi, yi, color) {
    if (!window.Chart) return null;
    const old = live.get(canvas); if (old) old.destroy();
    const pts = []; rows.forEach(r => { const x = r.p[xi], y = r.p[yi]; if (x != null && y != null) pts.push({ x, y }); });
    const t = tone();
    const ch = new Chart(canvas, { type: 'scatter', data: { datasets: [{ label: ds.cols[yi].name + ' by ' + ds.cols[xi].name, data: pts.slice(0, 5000), backgroundColor: alpha(color || PALETTE[0], .55), pointRadius: 3.5 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { grid: { color: t.line }, title: { display: true, text: ds.cols[xi].name } }, y: { grid: { color: t.line }, title: { display: true, text: ds.cols[yi].name } } } } });
    live.set(canvas, ch); return ch;
  }

  /* ---------- tiny visuals (pure SVG/HTML so they export crisply) ---------- */
  function spark(vals, color = 'var(--accent)') {
    if (!vals || vals.length < 2) return '';
    const w = 120, hh = 34, mx = Math.max(...vals, 1), mn = Math.min(...vals, 0);
    const pts = vals.map((v, i) => [i / (vals.length - 1) * w, hh - 3 - ((v - mn) / (mx - mn || 1)) * (hh - 6)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    return `<svg class="spark" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${w} ${hh}L0 ${hh}Z" fill="${color}" opacity=".12"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function heatmap(rows) {
    const g = Array.from({ length: 7 }, () => new Array(24).fill(0)); let mx = 0;
    rows.forEach(r => { if (r.t == null) return; const d = new Date(r.t); const v = ++g[d.getDay()][d.getHours()]; if (v > mx) mx = v; });
    const ws = PP.S.settings.weekStart != null ? +PP.S.settings.weekStart : 1; const order = [0, 1, 2, 3, 4, 5, 6].map(i => (i + ws) % 7);
    const cells = order.map(di => `<div class="hm-row"><span class="hm-d">${A.WD[di].slice(0, 3)}</span>${g[di].map((v, hi) => `<i style="--a:${mx ? (v / mx).toFixed(3) : 0}" title="${A.WD[di]} ${(hi % 12 || 12) + (hi < 12 ? ' AM' : ' PM')}: ${v}"></i>`).join('')}</div>`).join('');
    const hrs = `<div class="hm-row hm-h"><span class="hm-d"></span>${Array.from({ length: 24 }, (_, i) => `<b>${i % 6 === 0 ? (i % 12 || 12) + (i < 12 ? 'a' : 'p') : ''}</b>`).join('')}</div>`;
    return `<div class="heat">${cells}${hrs}<div class="hm-key"><span>Fewer</span><i style="--a:.08"></i><i style="--a:.3"></i><i style="--a:.55"></i><i style="--a:.8"></i><i style="--a:1"></i><span>More</span></div></div>`;
  }
  function bars(items, total, o = {}) {
    if (!items.length) return `<p class="empty-s">No values yet</p>`;
    const mx = Math.max(...items.map(x => x[1]), 1);
    return `<ul class="hbars">${items.map(([k, v], i) => `<li ${o.filter ? `class="tap" data-filter="${esc(o.filter)}" data-val="${esc(k)}" role="button" tabindex="0"` : ''}><div class="hb-top"><span class="hb-k">${esc(k || '(blank)')}</span><span class="hb-v">${o.money ? F.money(v) : F.num(v)}${total ? `<em>${F.share(v / total)}</em>` : ''}</span></div><div class="hb-track"><i style="width:${(v / mx * 100).toFixed(1)}%;background:${o.color || PALETTE[i % PALETTE.length]}"></i></div></li>`).join('')}</ul>`;
  }

  /* ---------- the chart board ---------- */
  const TYPES = [['bar', 'Bars', 'chart'], ['hbar', 'Side bars', 'barH'], ['stacked', 'Stacked', 'layers'], ['line', 'Line', 'line'], ['area', 'Area', 'area'], ['doughnut', 'Donut', 'pie'], ['pie', 'Pie', 'pie'], ['polar', 'Polar', 'target'], ['radar', 'Radar', 'radar'], ['scatter', 'Scatter', 'scatter'], ['kpi', 'Number', 'kpi'], ['table', 'Table', 'table']];
  const SIZES = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['f', 'Full width']];
  const AGGS = [['sum', 'Sum'], ['avg', 'Average'], ['median', 'Median'], ['min', 'Lowest'], ['max', 'Highest'], ['distinct', 'Unique count']];
  const BUCKETS = [['auto', 'Auto'], ['hour', 'Hour'], ['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year']];

  function describe(ds, s) {
    const what = s.y == null || s.y === '' ? 'Entries' : (AGGS.find(a => a[0] === s.agg) || ['', 'Sum'])[1] + ' of ' + (ds.cols[s.y] ? ds.cols[s.y].name : '?');
    const by = s.x === 'time' ? 'over time' : s.x === 'weekday' ? 'by day of week' : s.x === 'hourOfDay' ? 'by hour of day' : ds.cols[s.x] ? 'by ' + ds.cols[s.x].name : '';
    return what + ' ' + by + (s.series != null && s.series !== '' && ds.cols[s.series] ? ', split by ' + ds.cols[s.series].name : '');
  }
  function suggest(ds) {
    const out = []; const cat = ds.cats.filter(c => c.type === 'category');
    if (ds.timeCol > -1) out.push({ id: PP.uid('c'), title: 'Entries by month', type: 'bar', x: 'time', bucket: 'month', size: 'm' });
    if (cat[0]) out.push({ id: PP.uid('c'), title: cat[0].name, type: 'doughnut', x: cat[0].i, top: 6, size: 'm' });
    if (ds.money[0] && cat.length) { const c = cat.find(x => /(plan|product|item|service|package|course|category)/i.test(x.name)) || cat[0]; out.push({ id: PP.uid('c'), title: ds.money[0].name + ' by ' + c.name, type: 'hbar', x: c.i, y: ds.money[0].i, agg: 'sum', top: 8, size: 'm' }); }
    if (ds.timeCol > -1) out.push({ id: PP.uid('c'), title: 'Day of week', type: 'bar', x: 'weekday', size: 'm' });
    if (cat[1] && ds.timeCol > -1) out.push({ id: PP.uid('c'), title: cat[1].name + ' over time', type: 'stacked', x: 'time', bucket: 'week', series: cat[1].i, size: 'f' });
    return out;
  }
  function renderSpec(card, ds, rows, s, rng) {
    const box = card.querySelector('.cc-body'); PP.Charts.kill(box); box.innerHTML = '';
    const money = s.y != null && s.y !== '' && ds.cols[s.y] && ds.cols[s.y].type === 'money' && s.agg !== 'distinct';
    try {
      if (s.type === 'scatter') {
        const nums = ds.nums; const xi = s.x !== 'time' && ds.cols[s.x] && PP.Data.isNumType(ds.cols[s.x].type) ? s.x : nums[0] && nums[0].i; const yi = s.y != null && s.y !== '' ? s.y : nums[1] ? nums[1].i : nums[0] && nums[0].i;
        if (xi == null || yi == null) { box.innerHTML = `<p class="empty-s">${ic('info')}Scatter needs two number columns.</p>`; return; }
        box.innerHTML = '<div class="cv"><canvas></canvas></div>'; scatter(box.querySelector('canvas'), ds, rows, xi, yi, s.color); return;
      }
      if (s.type === 'kpi') {
        const agg = s.y == null || s.y === '' ? 'count' : s.agg || 'sum'; const vals = rows.map(r => agg === 'count' ? 1 : agg === 'distinct' ? r.v[s.y] : r.p[s.y]);
        const v = A.aggVals(vals, agg); let prev = null;
        if (rng && rng.key !== 'all' && ds.timeCol > -1) { const span = rng.to - rng.from; const pr = A.inRange(ds.rows, rng.from - span, rng.from - 1); prev = A.aggVals(pr.map(r => agg === 'count' ? 1 : agg === 'distinct' ? r.v[s.y] : r.p[s.y]), agg); }
        const c = prev != null ? A.change(v, prev) : null;
        box.innerHTML = `<div class="kpi-big"><b>${money ? F.money(v) : F.compact(v)}</b>${c != null ? `<span class="delta ${c >= 0 ? 'up' : 'down'}">${ic(c >= 0 ? 'trendUp' : 'trendDown')}${F.pct(c)} vs previous period</span>` : ''}</div>`; return;
      }
      const agg = A.aggregate(ds, rows, s, rng);
      if (!agg.labels.length) { box.innerHTML = `<p class="empty-s">${ic('info')}Nothing to show for this range.</p>`; return; }
      if (s.type === 'table') {
        box.innerHTML = `<div class="mini-table"><table><thead><tr><th>${esc(s.x === 'time' ? 'Period' : (ds.cols[s.x] || {}).name || 'Group')}</th>${agg.sets.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${agg.labels.map((l, i) => `<tr><td>${esc(l)}</td>${agg.sets.map(x => `<td>${money ? F.money(x.data[i]) : F.num(x.data[i], 2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; return;
      }
      box.innerHTML = '<div class="cv"><canvas></canvas></div>';
      draw(box.querySelector('canvas'), agg, { type: s.type, color: s.color, money, light: s.light, onClick: s.x !== 'time' && s.x !== 'weekday' && s.x !== 'hourOfDay' && ds.cols[s.x] && !PP.Data.isNumType(ds.cols[s.x].type) ? (lab) => PP.App.drill(s.x, lab) : null });
    } catch (e) { console.error(e); box.innerHTML = `<p class="empty-s">${ic('alert')}This chart could not be drawn: ${esc(e.message)}</p>`; }
  }

  function builder(ds, spec, onSave) {
    const s = Object.assign({ id: PP.uid('c'), title: '', type: 'bar', x: ds.timeCol > -1 ? 'time' : (ds.cats[0] ? ds.cats[0].i : 0), bucket: 'auto', y: '', agg: 'sum', series: '', top: 10, sort: 'value', cumulative: false, size: 'm', color: PALETTE[0] }, spec || {});
    const opt = (arr, v) => arr.map(([k, l]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const xOpts = [...(ds.timeCol > -1 ? [['time', 'Time (when entries arrived)'], ['weekday', 'Day of week'], ['hourOfDay', 'Hour of day']] : []), ...ds.cols.filter(c => c.type !== 'longtext').map(c => [c.i, c.name])];
    const yOpts = [['', 'Number of entries'], ...ds.cols.filter(c => PP.Data.isNumType(c.type)).map(c => [c.i, c.name]), ...ds.cols.filter(c => !PP.Data.isNumType(c.type) && c.type !== 'longtext').map(c => [c.i, c.name + ' (unique count)'])];
    const sOpts = [['', 'No split'], ...ds.cats.map(c => [c.i, c.name])];
    const body = h(`<div class="builder">
      <div class="b-ctl">
        <label class="fld"><span>Title</span><input class="inp" name="title" value="${esc(s.title)}" placeholder="${esc(describe(ds, s))}"></label>
        <div class="fld"><span>Chart</span><div class="type-grid">${TYPES.map(([k, l, i]) => `<button type="button" class="tg ${s.type === k ? 'on' : ''}" data-type="${k}" aria-pressed="${s.type === k}">${ic(i)}<small>${l}</small></button>`).join('')}</div></div>
        <label class="fld"><span>Group by</span><select class="inp" name="x">${opt(xOpts, s.x)}</select></label>
        <label class="fld f-bucket"><span>Time step</span><select class="inp" name="bucket">${opt(BUCKETS, s.bucket)}</select></label>
        <label class="fld"><span>Measure</span><select class="inp" name="y">${opt(yOpts, s.y)}</select></label>
        <label class="fld f-agg"><span>Calculate</span><select class="inp" name="agg">${opt(AGGS, s.agg)}</select></label>
        <label class="fld f-series"><span>Split by</span><select class="inp" name="series">${opt(sOpts, s.series)}</select></label>
        <div class="row2"><label class="fld"><span>Show top</span><select class="inp" name="top">${opt([[5, '5'], [8, '8'], [10, '10'], [15, '15'], [20, '20'], [50, '50']], s.top)}</select></label>
        <label class="fld"><span>Order</span><select class="inp" name="sort">${opt([['value', 'Biggest first'], ['label', 'A → Z']], s.sort)}</select></label></div>
        <label class="tog-row f-cum"><span>Running total</span><label class="tog"><input type="checkbox" name="cumulative" ${s.cumulative ? 'checked' : ''}><i></i></label></label>
        <div class="fld"><span>Colour</span><div class="swatches">${PALETTE.map(c => `<button type="button" class="sw ${s.color === c ? 'on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
        <div class="fld"><span>Size on the board</span><div class="seg">${SIZES.map(([k, l]) => `<button type="button" class="${s.size === k ? 'on' : ''}" data-size="${k}">${l}</button>`).join('')}</div></div>
      </div>
      <div class="b-prev"><div class="chart-card prev"><div class="cc-head"><div><h3 class="cc-t"></h3><p class="cc-s"></p></div></div><div class="cc-body"></div></div><p class="b-hint">${ic('info')}Preview uses the dashboard's date range.</p></div>
    </div>`);
    const m = PP.modal({ title: spec ? 'Edit chart' : 'New chart', icon: 'chart', size: 'xl', body, actions: [{ label: 'Cancel' }, { label: spec ? 'Save chart' : 'Add to board', kind: 'primary', icon: 'check', fn: () => { onSave(clean()); } }], onClose: () => PP.Charts.kill(body) });
    const clean = () => { const o = { ...s }; ['x', 'y', 'series'].forEach(k => { if (o[k] !== '' && o[k] != null && !isNaN(o[k])) o[k] = +o[k]; }); o.top = +o.top; if (!o.title) o.title = describe(ds, o); return o; };
    const upd = () => {
      const c = clean(); const xIsTime = c.x === 'time';
      body.querySelector('.f-bucket').hidden = !xIsTime; body.querySelector('.f-cum').hidden = !xIsTime;
      body.querySelector('.f-agg').hidden = c.y === '' || c.y == null || !PP.Data.isNumType((ds.cols[c.y] || {}).type);
      if (c.y !== '' && c.y != null && !PP.Data.isNumType((ds.cols[c.y] || {}).type)) s.agg = 'distinct';
      body.querySelector('.f-series').hidden = ['pie', 'doughnut', 'polar', 'kpi', 'scatter'].includes(c.type);
      body.querySelector('[name=title]').placeholder = describe(ds, c);
      const card = body.querySelector('.prev'); card.querySelector('.cc-t').textContent = s.title || describe(ds, c); card.querySelector('.cc-s').textContent = describe(ds, c);
      const rng = PP.App.range(); renderSpec(card, ds, PP.App.rowsIn(rng), clean(), rng);
    };
    body.addEventListener('input', e => { const n = e.target.name; if (!n) return; s[n] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; upd(); });
    body.addEventListener('click', e => {
      const t = e.target.closest('[data-type],[data-color],[data-size]'); if (!t) return;
      if (t.dataset.type) { s.type = t.dataset.type; $$('.tg', body).forEach(b => { b.classList.toggle('on', b === t); b.setAttribute('aria-pressed', b === t); }); }
      if (t.dataset.color) { s.color = t.dataset.color; $$('.sw', body).forEach(b => b.classList.toggle('on', b === t)); }
      if (t.dataset.size) { s.size = t.dataset.size; $$('.seg button', body).forEach(b => b.classList.toggle('on', b === t)); }
      upd();
    });
    setTimeout(upd, 30);
    return m;
  }

  PP.Charts = { PALETTE, live, kill, setDefaults, draw, scatter, spark, heatmap, bars, TYPES, SIZES, describe, suggest, renderSpec, builder, alpha };
})();

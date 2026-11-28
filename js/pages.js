/* Pulse Pulse · pages.js — Overview, Charts, Insights, Compare and Reports */
(function () {
  'use strict';
  const PP = window.PP; const { $, $$, esc, h, ic, F, A, D } = PP;
  const App = () => PP.App, S = () => PP.S, C = () => PP.Charts;
  const DAY = 864e5;

  const head = (title, sub, extra = '') => `<header class="pg-head"><div class="pg-ht"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="pg-hx">${App().rangeBar()}${extra}<button class="btn ghost sm" data-a="pgexport" data-tour="pgexport" aria-label="Export this page" data-noexport>${ic('share')}<span>Export</span></button></div></header>`;
  const delta = (c, inverse) => c == null || !isFinite(c) ? '<span class="delta flat">new</span>' : `<span class="delta ${(c >= 0) !== !!inverse ? 'up' : 'down'} ${Math.abs(c) < .005 ? 'flat' : ''}">${ic(c >= 0 ? 'trendUp' : 'trendDown')}${F.pct(c)}</span>`;
  const prevRange = rng => rng && rng.key !== 'all' ? { from: rng.from - (rng.to - rng.from) - 1, to: rng.from - 1 } : null;
  const greet = () => { const hr = new Date().getHours(); return hr < 5 ? 'Working late' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; };
  const mainCat = ds => ds.cats.find(c => c.type === 'category' && /(source|hear|channel|campaign|medium|referr|platform)/i.test(c.name)) || ds.cats.find(c => c.type === 'category' && c.prof.distinct <= 12) || ds.cats.find(c => c.type === 'category');
  const statusCol = ds => ds.cats.find(c => /status|stage|result|outcome/i.test(c.name));
  const GOOD = /(convert|paid|won|closed|success|complete|enrolled|confirmed|booked|done)/i;
  function locked(v, f, title, text, icon, bullets) {
    v.innerHTML = `<div class="page"><div class="locked-pg"><div class="lp-art">${ic(icon)}<span class="lp-crown">${ic('crown')}</span></div><h2>${title}</h2><p>${text}</p><ul class="ul-list">${bullets.map(b => `<li>${ic('check')}${b}</li>`).join('')}</ul><button class="btn primary" data-unlock="${f}">${ic('unlock')}Unlock premium</button></div></div>`;
    $('[data-unlock]', v).onclick = () => App().need(f).then(ok => ok && App().render());
  }
  function bindPage(v, title) {
    const pg = $('.page', v);
    pg.addEventListener('click', e => {
      const t = e.target.closest('[data-a="pgexport"]'); if (t) return PP.Export.pageMenu(t, pg, title + ' · ' + App().src().name);
      const d = e.target.closest('[data-filter]'); if (d) return App().drill(+d.dataset.filter, d.dataset.val);
      const r = e.target.closest('[data-row]'); if (r) { PP.Table.ds = App().ds(); PP.Table.compute(); return PP.Table.drawer(r.dataset.row); }
    });
    return pg;
  }

  /* ================= Overview ================= */
  function overview(v, ds) {
    if (!ds.rows.length) {
      v.innerHTML = `<div class="page pg-ov">${head(`${greet()}`, `${esc(ds.name)} is connected`)}<div class="empty big">${ic('pulse')}<h3>Waiting for the first entry</h3><p>The sheet has its headings (${ds.cols.slice(0, 4).map(c => esc(c.name)).join(', ')}${ds.cols.length > 4 ? '…' : ''}) but no rows yet. New entries will appear here automatically.</p></div></div>`;
      bindPage(v, 'Overview'); return;
    }
    const s = S().settings, rng = App().range(), rows = App().rowsIn(rng), timed = ds.timeCol > -1;
    const pr = prevRange(rng); const prev = timed && pr ? App().rowsIn(pr) : null;
    const now = Date.now(), d0 = A.startOf(now, 'day');
    const allRows = App().rowsIn(null);
    const today = timed ? A.inRange(allRows, d0, now).length : null, yest = timed ? A.inRange(allRows, d0 - DAY, d0 - DAY + (now - d0)).length : null;
    const days = timed ? Math.max(1, Math.round((Math.min(rng.to, now) - rng.from) / DAY)) : 1;
    const unit = timed ? A.autoUnit(rng.to - rng.from) : null;
    const sparkSeries = timed ? A.series(rows, unit === 'hour' ? 'hour' : unit, rng.from, rng.to).map(p => p.v) : null;
    const st = A.stats(ds, rows), sp = prev ? A.stats(ds, prev) : null;
    const sc = statusCol(ds); const conv = sc ? (() => { const f = rows.filter(r => r.v[sc.i]); return f.length ? rows.filter(r => GOOD.test(r.v[sc.i])).length / f.length : null; })() : null;
    const convPrev = sc && prev ? (() => { const f = prev.filter(r => r.v[sc.i]); return f.length ? prev.filter(r => GOOD.test(r.v[sc.i])).length / f.length : null; })() : null;
    const idc = ds.cols.find(c => c.type === 'email') || ds.cols.find(c => c.type === 'phone');
    const people = idc ? new Set(rows.map(r => r.v[idc.i].toLowerCase()).filter(Boolean)).size : null;

    const kpis = [
      { l: timed ? 'Entries' : 'Total entries', v: F.num(rows.length), d: prev ? A.change(rows.length, prev.length) : undefined, sp: sparkSeries, i: 'rows', sub: timed ? rng.label : '' },
      timed ? { l: 'Today', v: F.num(today), d: A.change(today, yest), sub: `${F.num(yest)} by now yesterday`, i: 'clock' } : null,
      st.money != null ? { l: ds.money[0].name, v: F.money(st.money), d: sp ? A.change(st.money, sp.money) : undefined, sub: `${F.num(st.orders)} with a value · avg ${F.money(st.avgOrder)}`, i: 'coins', money: true, sp: timed ? A.series(rows, unit === 'hour' ? 'hour' : unit, rng.from, rng.to, r => r.p[ds.money[0].i]).map(p => p.v) : null, color: '#FF5B2E' } : null,
      conv != null ? { l: 'Conversion', v: F.share(conv), d: convPrev != null && convPrev ? (conv - convPrev) / convPrev : undefined, sub: `${sc.name} reached a win`, i: 'percent' } : null,
      timed ? { l: 'Per day', v: F.num(rows.length / days, 1), d: prev && pr ? A.change(rows.length / days, prev.length / Math.max(1, Math.round((pr.to - pr.from) / DAY))) : undefined, sub: 'average', i: 'calendar' } : null,
      people != null ? { l: 'People', v: F.num(people), sub: `unique ${idc.type === 'email' ? 'emails' : 'phones'}`, i: 'users' } : null,
    ].filter(Boolean).slice(0, 5);

    const sum = A.summary(ds, { sales: App().can('salesSummary') && s.salesSummary !== false });
    const smart = App().can('insights') && s.smart !== false;
    const topIns = smart ? A.insights(ds, rng, { predictions: App().can('predictions') && s.predictions !== false, anomalies: App().can('anomalies') && s.anomalies !== false, sales: false }).filter(x => ['forecast', 'hours', 'mover', 'weekday'].includes(x.id)).slice(0, 3) : [];
    const name = (S().session.payload.name || '').split(' ')[0];
    const mc = mainCat(ds), cats = ds.cats.filter(c => c.type === 'category').slice(0, 6);
    const moneyBy = ds.money[0] ? (ds.cats.find(c => c.type === 'category' && /(plan|product|item|service|package|course|category|type)/i.test(c.name)) || mc) : null;
    const recent = timed ? allRows.slice().sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 6) : allRows.slice(-6).reverse();
    const fresh = S().fresh[S().cur] || {};
    const titleC = ds.cols.find(c => c.type === 'text' && /name/i.test(c.name)) || ds.cols.find(c => c.type === 'text') || ds.cols[0];
    const sub2 = mc ? ds.cols.find(c => c === mc) : null;

    v.innerHTML = `<div class="page pg-ov">
      ${head(`${greet()}${name ? ', ' + esc(name) : ''}`, `${F.plural(ds.rows.length, 'entry', 'entries')} in ${esc(ds.name)}${ds.fetchedAt ? ' · read ' + F.ago(ds.fetchedAt) : ''}`)}
      <section class="summary" aria-label="Summary">
        <div class="sm-pulse" aria-hidden="true"><svg viewBox="0 0 220 60" preserveAspectRatio="none"><path class="pl" d="M0 30 H58 L70 30 L78 12 L90 50 L100 22 L108 34 L116 30 H220"/></svg></div>
        <div class="sm-text">${sum ? sum.lines.map((l, i) => `<p class="${i ? '' : 'lead'}">${esc(l)}</p>`).join('') : '<p class="lead">No entries yet.</p>'}
        ${topIns.length ? `<div class="sm-chips">${topIns.map(x => `<span class="chip soft">${ic(x.icon)}${esc(x.title)}</span>`).join('')}</div>` : ''}
        ${!App().can('insights') && App().exists('insights') ? `<button class="link-btn" data-unlock-smart>${ic('crown')}Unlock smart insights and predictions</button>` : ''}</div>
      </section>
      <section class="kpis" aria-label="Key numbers">${kpis.map(k => `<article class="kpi"><div class="k-top">${ic(k.i)}<span>${esc(k.l)}</span></div><div class="k-v">${k.v}</div><div class="k-sub">${k.d !== undefined ? delta(k.d) : ''}<small>${esc(k.sub || '')}</small></div>${k.sp ? C().spark(k.sp, k.color || 'var(--accent)') : ''}</article>`).join('')}</section>
      ${!timed ? `<p class="note">${ic('info')}No date column was found, so time-based charts are hidden. Add a Timestamp column to the sheet to unlock them.</p>` : ''}
      <section class="grid">
        ${timed ? `<article class="panel span8" id="p-activity"><div class="p-head"><h3>Activity</h3>${ds.money[0] ? `<div class="seg sm" role="tablist"><button class="on" data-metric="count">Entries</button><button data-metric="money">${esc(ds.money[0].name)}</button></div>` : ''}</div><div class="cv tall"><canvas></canvas></div><p class="p-foot"></p></article>` : ''}
        ${mc ? `<article class="panel ${timed ? 'span4' : 'span6'}" id="p-donut"><div class="p-head"><h3>${esc(mc.name)}</h3></div><div class="cv"><canvas></canvas></div></article>` : ''}
        ${timed && ds.cols[ds.timeCol].type === 'datetime' ? `<article class="panel span6"><div class="p-head"><h3>When entries arrive</h3><small>Day and hour</small></div>${C().heatmap(rows)}</article>` : ''}
        ${cats.length ? `<article class="panel span6" id="p-top"><div class="p-head"><h3>Top values</h3><div class="tabs-s" role="tablist">${cats.map((c, i) => `<button role="tab" class="${i ? '' : 'on'}" data-tab="${c.i}">${esc(c.name.length > 22 ? c.name.slice(0, 21) + '…' : c.name)}</button>`).join('')}</div></div><div class="tb-body"></div></article>` : ''}
        ${moneyBy ? `<article class="panel span6"><div class="p-head"><h3>${esc(ds.money[0].name)} by ${esc(moneyBy.name)}</h3></div>${(() => { const m = new Map(); rows.forEach(r => { const v = r.p[ds.money[0].i]; if (v != null) m.set(r.v[moneyBy.i] || '(blank)', (m.get(r.v[moneyBy.i] || '(blank)') || 0) + v); }); const it = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8); return C().bars(it, it.reduce((a, b) => a + b[1], 0), { money: true, filter: moneyBy.i }); })()}</article>` : ''}
        ${timed ? `<article class="panel span6" id="p-week"><div class="p-head"><h3>Day of week</h3></div><div class="cv"><canvas></canvas></div></article>` : ''}
        <article class="panel span6"><div class="p-head"><h3>Latest entries</h3><button class="link-btn" data-go="data">See all${ic('right')}</button></div><ul class="recent">${recent.map(r => `<li class="tap" data-row="${r.k}" role="button" tabindex="0"><span class="rc-av" style="--c:${C().PALETTE[PP.hash(r.v[titleC.i] || 'x').charCodeAt(1) % 8]}">${esc((r.v[titleC.i] || '?').trim().slice(0, 1).toUpperCase())}</span><div><b>${esc(r.v[titleC.i] || '—')}</b><small>${sub2 ? esc(r.v[sub2.i] || '') : ''}${r.t ? ' · ' + F.ago(r.t) : ''}</small></div>${fresh[r.k] ? '<span class="new-pill">New</span>' : ''}${ic('right', 'chev')}</li>`).join('') || '<li class="empty-s">No entries yet</li>'}</ul></article>
        <article class="panel span6"><div class="p-head"><h3>Form completeness</h3><small>How often each field is filled</small></div>${C().bars(ds.cols.map(c => [c.name, Math.round(c.prof.fill * 100)]).sort((a, b) => a[1] - b[1]).slice(0, 8), 0, { color: 'var(--accent)' }).replace(/<span class="hb-v">(\d+)/g, '<span class="hb-v">$1%')}</article>
      </section></div>`;
    const pg = bindPage(v, 'Overview');
    $$('[data-go]', pg).forEach(b => b.onclick = () => App().go(b.dataset.go));
    const us = $('[data-unlock-smart]', pg); if (us) us.onclick = () => App().need('insights').then(ok => ok && App().render());
    // activity
    if (timed) {
      const act = $('#p-activity', pg); let metric = 'count';
      const paint = () => {
        const spec = { x: 'time', bucket: 'auto', y: metric === 'money' ? ds.money[0].i : '', agg: 'sum' };
        const agg = A.aggregate(ds, rows, spec, rng); const extra = [];
        let foot = `${rng.label} · by ${agg.unit || 'day'}`;
        if (metric === 'count' && agg.unit === 'day' && App().can('predictions') && s.predictions !== false && rng.to >= now - DAY) {
          const daily = A.series(allRows, 'day', A.startOf(now - 70 * DAY, 'day'), now); const fc = A.forecast(daily, 14);
          if (fc && fc.points.length) {
            const n = agg.labels.length; fc.points.forEach(p => agg.labels.push(A.label(p.t, 'day')));
            agg.sets[0].data = agg.sets[0].data.concat(fc.points.map(() => null));
            const last = agg.sets[0].data[n - 1];
            extra.push({ type: 'line', label: 'Forecast', data: new Array(n - 1).fill(null).concat([last], fc.points.map(p => +p.v.toFixed(1))), borderColor: '#FF5B2E', borderDash: [5, 5], borderWidth: 2, pointRadius: 0, tension: .35, fill: false });
            extra.push({ type: 'line', label: 'Likely range', data: new Array(n).fill(null).concat(fc.points.map(p => +p.hi.toFixed(1))), borderWidth: 0, pointRadius: 0, backgroundColor: C().alpha('#FF5B2E', .1), fill: '+1' });
            extra.push({ type: 'line', label: '', data: new Array(n).fill(null).concat(fc.points.map(p => +p.lo.toFixed(1))), borderWidth: 0, pointRadius: 0, fill: false });
            foot += ` · dashed line: about ${F.num(Math.round(fc.next7))} expected next 7 days`;
          }
        }
        const ch = C().draw($('canvas', act), agg, { type: 'area', money: metric === 'money', color: metric === 'money' ? '#FF5B2E' : undefined, extra });
        if (ch && extra.length) { ch.options.plugins.legend.labels.filter = it => it.text; ch.update('none'); }
        $('.p-foot', act).textContent = foot;
      };
      paint();
      act.addEventListener('click', e => { const b = e.target.closest('[data-metric]'); if (!b) return; metric = b.dataset.metric; $$('[data-metric]', act).forEach(x => x.classList.toggle('on', x === b)); paint(); });
      const wk = $('#p-week canvas', pg); if (wk) C().draw(wk, A.aggregate(ds, rows, { x: 'weekday' }), { type: 'bar' });
    }
    if (mc) { const cv = $('#p-donut canvas', pg); C().draw(cv, A.aggregate(ds, rows, { x: mc.i, top: 6 }), { type: 'doughnut', onClick: lab => App().drill(mc.i, lab) }); }
    const tb = $('#p-top', pg);
    if (tb) {
      const show = ci => { const c = ds.cols[ci]; const m = new Map(); rows.forEach(r => { const k = r.v[ci]; if (k) m.set(k, (m.get(k) || 0) + 1); }); const it = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7); $('.tb-body', tb).innerHTML = C().bars(it, rows.filter(r => r.v[ci]).length, { filter: ci }); };
      show(cats[0].i);
      tb.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; $$('[data-tab]', tb).forEach(x => x.classList.toggle('on', x === b)); show(+b.dataset.tab); });
    }
  }

  /* ================= Charts (your board) ================= */
  function charts(v, ds) {
    const ws = S().ws; const sid = S().cur;
    if (!ws.charts[sid]) { ws.charts[sid] = C().suggest(ds).slice(0, App().can('unlimitedCharts') ? 5 : (+S().cfg.BASIC_CHART_LIMIT || 4)); App().save(); }
    const list = ws.charts[sid]; const rng = App().range(); const rows = App().rowsIn(rng);
    const limit = App().can('unlimitedCharts') ? null : (+S().cfg.BASIC_CHART_LIMIT || 4);
    v.innerHTML = `<div class="page pg-charts">${head('Your board', `${F.plural(list.length, 'chart')}${limit ? ` of ${limit} on Basic` : ''} · drag the handle to rearrange`, `<button class="btn primary sm" data-b="new">${ic('plus')}<span>New chart</span></button>`)}
      ${list.length ? `<section class="board">${list.map(sp => `<article class="chart-card sz-${sp.size || 'm'}" data-id="${sp.id}"><div class="cc-head"><button class="grip" data-b="grip" aria-label="Drag to move" data-noexport>${ic('grip')}</button><div><h3 class="cc-t">${esc(sp.title || C().describe(ds, sp))}</h3><p class="cc-s">${esc(C().describe(ds, sp))}</p></div><button class="ibtn sm" data-b="menu" aria-label="Chart options" data-noexport>${ic('more')}</button></div><div class="cc-body"></div></article>`).join('')}</section>`
        : `<div class="empty big">${ic('chart')}<h3>Your board is empty</h3><p>Build any chart from your sheet — bars, lines, donuts, radar, scatter, tables and big numbers.</p><div class="row-btns"><button class="btn primary" data-b="new">${ic('plus')}New chart</button><button class="btn ghost" data-b="suggest">${ic('wand')}Suggest charts</button></div></div>`}
      ${list.length ? `<div class="row-btns center"><button class="btn ghost sm" data-b="suggest">${ic('wand')}Add suggested charts</button></div>` : ''}</div>`;
    const pg = bindPage(v, 'Charts');
    $$('.chart-card', pg).forEach(card => { const sp = list.find(x => x.id === card.dataset.id); C().renderSpec(card, ds, rows, sp, rng); });
    const edit = sp => C().builder(ds, sp, ns => { Object.assign(sp, ns); App().save(); App().render(); });
    pg.addEventListener('click', e => {
      const b = e.target.closest('[data-b]'); if (!b) return; const card = b.closest('.chart-card'); const sp = card && list.find(x => x.id === card.dataset.id);
      const k = b.dataset.b;
      if (k === 'new') return C().builder(ds, null, ns => App().addChart(ns));
      if (k === 'suggest') { const have = new Set(list.map(x => x.title)); C().suggest(ds).filter(x => !have.has(x.title)).forEach(x => { if (!limit || list.length < limit) list.push(x); }); App().save(); App().render(); if (limit && list.length >= limit) PP.toast(`Basic boards hold ${limit} charts`, { icon: 'crown', action: { label: 'Unlock', fn: () => App().need('unlimitedCharts') } }); return; }
      if (k === 'menu') PP.menu(b, [
        { label: 'Edit chart', icon: 'edit', fn: () => edit(sp) },
        { label: 'Duplicate', icon: 'copy', fn: () => App().addChart(Object.assign({}, sp, { title: sp.title + ' copy' })) },
        { html: `<div class="mn-size">${C().SIZES.map(([z, l]) => `<button class="${(sp.size || 'm') === z ? 'on' : ''}" data-z="${z}">${l}</button>`).join('')}</div>`, bind: x => x.addEventListener('click', ev => { const zb = ev.target.closest('[data-z]'); if (!zb) return; PP.closeMenu(); sp.size = zb.dataset.z; App().save(); App().render(true); }) },
        { label: 'Move up', icon: 'up', fn: () => { const i = list.indexOf(sp); if (i > 0) { list.splice(i, 1); list.splice(i - 1, 0, sp); App().save(); App().render(true); } } },
        { label: 'Move down', icon: 'down', fn: () => { const i = list.indexOf(sp); if (i < list.length - 1) { list.splice(i, 1); list.splice(i + 1, 0, sp); App().save(); App().render(true); } } },
        '-',
        { label: 'Save as HD image', icon: 'image', fn: () => PP.Export.png(card, sp.title) },
        { label: 'Save as PDF', icon: 'pdf', badge: !App().can('exportPdf'), fn: async () => { if (await App().need('exportPdf')) PP.Export.pdf(card, sp.title); } },
        { label: 'Delete', icon: 'trash', danger: true, fn: () => { const i = list.indexOf(sp); list.splice(i, 1); App().save(); App().render(true); PP.toast('Chart deleted', { icon: 'trash', action: { label: 'Undo', fn: () => { list.splice(i, 0, sp); App().save(); App().render(true); } } }); } },
      ]);
    });
    // drag to reorder (pointer events → works with touch, mouse and pen)
    pg.addEventListener('pointerdown', e => {
      const g = e.target.closest('[data-b="grip"]'); if (!g) return; e.preventDefault();
      const card = g.closest('.chart-card'), board = card.parentElement; card.classList.add('lifting'); g.setPointerCapture(e.pointerId);
      const mv = ev => { const over = document.elementFromPoint(ev.clientX, ev.clientY); const t = over && over.closest('.chart-card'); if (t && t !== card && t.parentElement === board) { const r = t.getBoundingClientRect(); const after = ev.clientY > r.top + r.height / 2 || (ev.clientX > r.left + r.width / 2 && ev.clientY > r.top); board.insertBefore(card, after ? t.nextSibling : t); PP.Feel.go('tick'); } };
      const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); card.classList.remove('lifting'); const order = $$('.chart-card', board).map(c => c.dataset.id); list.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); App().save(); };
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
    });
  }

  /* ================= Insights ================= */
  function insights(v, ds) {
    if (!App().can('insights')) return locked(v, 'insights', 'Insights that explain your sheet', 'Patterns, predictions and alerts written in plain language — so you know what is happening without building a single chart.', 'sparkles', ['Busiest days and peak hours', 'Forecast for the next 7 and 30 days', 'Rising and falling sources', 'Repeat people and possible duplicates', 'Unusual spikes and silent days', 'Sales summary and conversion']);
    const s = S().settings; const rng = App().range();
    const opts = { predictions: App().can('predictions') && s.predictions !== false, anomalies: App().can('anomalies') && s.anomalies !== false, sales: App().can('salesSummary') && s.salesSummary !== false };
    const list = A.insights(ds, rng, opts); const timed = ds.timeCol > -1; const now = Date.now();
    const daily = timed ? A.series(App().rowsIn(null), 'day', A.startOf(now - 59 * DAY, 'day'), now) : null; const fc = timed && opts.predictions ? A.forecast(daily, 14) : null;
    const idc = ds.cols.find(c => c.type === 'email') || ds.cols.find(c => c.type === 'phone');
    const reps = idc ? (() => { const m = new Map(); ds.rows.forEach(r => { const k = r.v[idc.i].toLowerCase().replace(/\s/g, ''); if (!k) return; const o = m.get(k) || { k: r.v[idc.i], n: 0, last: 0 }; o.n++; o.last = Math.max(o.last, r.t || 0); m.set(k, o); }); return [...m.values()].filter(x => x.n > 1).sort((a, b) => b.n - a.n).slice(0, 8); })() : [];
    v.innerHTML = `<div class="page pg-ins">${head('Insights', `Found in ${F.plural(ds.rows.length, 'entry', 'entries')} · updates with every new entry`)}
      ${fc ? `<article class="panel" id="p-fc"><div class="p-head"><h3>${ic('forecast')} Forecast</h3><small>Last 60 days and the next 14</small></div><div class="fc-nums"><div><b>${F.num(Math.round(fc.next7))}</b><span>next 7 days</span></div><div><b>${F.num(Math.round(fc.next30))}</b><span>next 30 days</span></div><div><b>${F.num(fc.perDay, 1)}</b><span>a day</span></div><div><b>${fc.slope >= 0 ? 'Growing' : 'Slowing'}</b><span>trend</span></div></div><div class="cv tall"><canvas></canvas></div><p class="p-foot">${ic('info')}Estimated from your recent weekly rhythm. Big one-off days (ads, offers) can make the real number differ.</p></article>` : ''}
      <section class="ins-grid">${list.map(x => `<article class="ins ${x.tone}"><div class="ins-ic">${ic(x.icon)}</div><div class="ins-b"><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>${x.action === 'repeats' ? '<button class="link-btn" data-rep>Review repeats' + ic('right') + '</button>' : ''}</div>${x.metric ? `<span class="ins-m">${esc(x.metric)}</span>` : ''}</article>`).join('') || `<div class="empty">${ic('sparkles')}<h3>Not enough data yet</h3><p>Insights appear once a few dozen entries have arrived.</p></div>`}</section>
      ${reps.length ? `<article class="panel"><div class="p-head"><h3>${ic('repeat')} People who came back</h3><small>Matched by ${esc(idc.name)}</small></div><ul class="reps">${reps.map(r => `<li><span>${esc(r.k)}</span><b>${r.n}×</b><small>${r.last ? 'last ' + F.ago(r.last) : ''}</small></li>`).join('')}</ul></article>` : ''}
      ${ds.nums.length ? `<article class="panel"><div class="p-head"><h3>${ic('hash')} Number columns</h3></div><div class="mini-table"><table><thead><tr><th>Column</th><th>Filled</th><th>Lowest</th><th>Average</th><th>Highest</th><th>Total</th></tr></thead><tbody>${ds.nums.map(c => { const fm = c.type === 'money' ? F.money : x => F.num(x, 2); return `<tr><td>${esc(c.name)}</td><td>${F.share(c.prof.fill)}</td><td>${fm(c.prof.min)}</td><td>${fm(c.prof.avg)}</td><td>${fm(c.prof.max)}</td><td>${fm(c.prof.sum)}</td></tr>`; }).join('')}</tbody></table></div></article>` : ''}
    </div>`;
    const pg = bindPage(v, 'Insights');
    const rb = $('[data-rep]', pg); if (rb) rb.onclick = () => { const vs = S().ws.views[S().cur]; if (vs) vs.quick = 'rep'; else S().ws.views[S().cur] = { order: null, hidden: [], widths: {}, sort: [], filters: [], search: '', quick: 'rep', saved: [], pinFirst: true }; App().save(); App().go('data'); };
    if (fc) {
      const labels = daily.map(p => A.label(p.t, 'day')).concat(fc.points.map(p => A.label(p.t, 'day')));
      const n = daily.length;
      const agg = { labels, sets: [{ name: 'Entries', data: daily.map(p => p.v).concat(fc.points.map(() => null)) }] };
      const ch = C().draw($('#p-fc canvas', pg), agg, { type: 'bar', extra: [
        { type: 'line', label: 'Forecast', data: new Array(n).fill(null).concat(fc.points.map(p => +p.v.toFixed(1))), borderColor: '#FF5B2E', backgroundColor: '#FF5B2E', borderDash: [5, 4], borderWidth: 2, pointRadius: 2, tension: .3 },
        { type: 'line', label: 'Likely high', data: new Array(n).fill(null).concat(fc.points.map(p => +p.hi.toFixed(1))), borderWidth: 0, pointRadius: 0, backgroundColor: C().alpha('#FF5B2E', .12), fill: '+1' },
        { type: 'line', label: 'Likely low', data: new Array(n).fill(null).concat(fc.points.map(p => +p.lo.toFixed(1))), borderWidth: 0, pointRadius: 0, fill: false }] });
      if (ch) { ch.options.plugins.legend.labels.filter = it => it.text === 'Entries' || it.text === 'Forecast'; ch.update('none'); }
    }
  }

  /* ================= Compare ================= */
  function compare(v, ds) {
    if (!App().can('compare')) return locked(v, 'compare', 'Compare any two periods', 'See exactly what changed between this week and last, this month and last, or any two date ranges — down to every source and plan.', 'compare', ['Today vs yesterday, week vs week, month vs month', 'Quarter and year comparisons', 'Any two custom date ranges', 'Change for every category value', 'Compare two groups over time']);
    if (ds.timeCol < 0) { v.innerHTML = `<div class="page"><div class="empty big">${ic('calendar')}<h3>Comparisons need a date column</h3><p>Add a Timestamp column to the sheet and periods can be compared here.</p></div></div>`; return; }
    const st = S().cmp || (S().cmp = { p: 'week', cat: (mainCat(ds) || {}).i ?? '', g1: '', g2: '', gc: (mainCat(ds) || {}).i ?? '' });
    const pres = A.presets(); let A0, B0, lab;
    if (st.p === 'custom' && st.A) { A0 = st.A; B0 = st.B; lab = 'Custom'; } else { const p = pres.find(x => x.id === st.p) || pres[1]; A0 = p.a; B0 = p.b; lab = p.label; }
    const r = A.compare(ds, A0, B0, st.cat);
    const fr = ([a, b]) => F.date(a, { day: 'numeric', month: 'short' }) + (b - a > DAY ? ' – ' + F.date(Math.min(b, Date.now()), { day: 'numeric', month: 'short' }) : '');
    const dA = Math.max(1, (A0[1] - A0[0]) / DAY), dB = Math.max(1, (B0[1] - B0[0]) / DAY);
    const cards = [['Entries', F.num(r.sa.count), F.num(r.sb.count), r.dCount, 'rows'], ['Per day', F.num(r.sa.count / dA, 1), F.num(r.sb.count / dB, 1), A.change(r.sa.count / dA, r.sb.count / dB), 'calendar']];
    if (r.sa.money != null) { cards.push([ds.money[0].name, F.money(r.sa.money), F.money(r.sb.money), r.dMoney, 'coins']); cards.push(['Average sale', F.money(r.sa.avgOrder), F.money(r.sb.avgOrder), r.dAov, 'cart']); }
    const cats = ds.cats.filter(c => c.type === 'category');
    const gcol = ds.cols[st.gc]; const gvals = gcol ? gcol.prof.top.map(x => x[0]) : [];
    v.innerHTML = `<div class="page pg-cmp"><header class="pg-head"><div class="pg-ht"><h2>Compare</h2><p>${esc(lab)}</p></div><div class="pg-hx"><button class="btn ghost sm" data-a="pgexport" data-noexport>${ic('share')}<span>Export</span></button></div></header>
      <div class="presets">${pres.map(p => `<button class="chip ${st.p === p.id ? 'on' : ''}" data-p="${p.id}">${esc(p.label)}</button>`).join('')}<button class="chip ${st.p === 'custom' ? 'on' : ''}" data-p="custom">${ic('calendar')}Pick two ranges</button></div>
      <div class="vs-legend"><span class="la"><i></i>${fr(A0)}</span><span class="lb"><i></i>${fr(B0)}</span></div>
      <section class="kpis cmp">${cards.map(([l, a, b, d, i]) => `<article class="kpi"><div class="k-top">${ic(i)}<span>${esc(l)}</span></div><div class="k-v">${a}</div><div class="k-sub">${delta(d)}<small>vs ${b}</small></div></article>`).join('')}</section>
      <article class="panel"><div class="p-head"><h3>Side by side</h3><small>by ${r.unit}</small></div><div class="cv tall"><canvas id="cmpLine"></canvas></div></article>
      ${cats.length ? `<article class="panel"><div class="p-head"><h3>What changed in</h3><select class="inp sm" data-cat>${cats.map(c => `<option value="${c.i}" ${c.i === +st.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="mini-table"><table class="cmp-t"><thead><tr><th>${esc((ds.cols[st.cat] || {}).name || '')}</th><th>${fr(A0)}</th><th>${fr(B0)}</th><th>Change</th><th class="bar-th"></th></tr></thead><tbody>${(r.byCat || []).map(x => { const mx = Math.max(...(r.byCat || []).map(y => Math.max(y.a, y.b)), 1); return `<tr class="tap" data-filter="${st.cat}" data-val="${esc(x.k)}"><td>${esc(x.k)}</td><td>${F.num(x.a)}</td><td>${F.num(x.b)}</td><td>${delta(x.d)}</td><td><div class="dbar"><i class="a" style="width:${x.a / mx * 100}%"></i><i class="b" style="width:${x.b / mx * 100}%"></i></div></td></tr>`; }).join('')}</tbody></table></div></article>
      <article class="panel"><div class="p-head"><h3>Compare two groups</h3><div class="g-pick"><select class="inp sm" data-gc>${cats.map(c => `<option value="${c.i}" ${c.i === +st.gc ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><select class="inp sm" data-g="g1">${gvals.map((x, i) => `<option ${x === (st.g1 || gvals[0]) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><span>vs</span><select class="inp sm" data-g="g2">${gvals.map((x, i) => `<option ${x === (st.g2 || gvals[1]) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></div><div class="cv"><canvas id="grpLine"></canvas></div><p class="p-foot">${esc(App().range().label)}</p></article>` : ''}
    </div>`;
    const pg = bindPage(v, 'Compare');
    C().draw($('#cmpLine', pg), { labels: r.labels, sets: [{ name: fr(A0), data: r.lineA }, { name: fr(B0), data: r.lineB }] }, { type: 'line', compare: true });
    const gl = $('#grpLine', pg);
    if (gl && gcol) {
      const g1 = st.g1 || gvals[0], g2 = st.g2 || gvals[1]; const rng = App().range(); const rows = App().rowsIn(rng); const u = A.autoUnit(rng.to - rng.from) === 'hour' ? 'day' : A.autoUnit(rng.to - rng.from);
      const ser = val => A.series(rows.filter(r2 => r2.v[gcol.i] === val), u, rng.from, rng.to);
      const s1 = ser(g1), s2 = ser(g2);
      C().draw(gl, { labels: s1.map(p => A.label(p.t, u)), sets: [{ name: g1 || '—', data: s1.map(p => p.v) }, { name: g2 || '—', data: s2.map(p => p.v) }] }, { type: 'line' });
    }
    pg.addEventListener('click', e => {
      const p = e.target.closest('[data-p]'); if (!p) return;
      if (p.dataset.p !== 'custom') { st.p = p.dataset.p; return App().render(true); }
      const iso = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      const body = h(`<div><p class="m-text">Period A</p><div class="row2"><label class="fld"><span>From</span><input class="inp" type="date" name="a1" value="${iso(A0[0])}"></label><label class="fld"><span>To</span><input class="inp" type="date" name="a2" value="${iso(A0[1])}"></label></div><p class="m-text">Period B</p><div class="row2"><label class="fld"><span>From</span><input class="inp" type="date" name="b1" value="${iso(B0[0])}"></label><label class="fld"><span>To</span><input class="inp" type="date" name="b2" value="${iso(B0[1])}"></label></div></div>`);
      const dv = (n, end) => { const [y, m, d] = body.querySelector(`[name=${n}]`).value.split('-').map(Number); return y ? new Date(y, m - 1, d, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0).getTime() : null; };
      PP.modal({ title: 'Pick two ranges', icon: 'compare', size: 'sm', body, actions: [{ label: 'Cancel' }, { label: 'Compare', kind: 'primary', fn: () => { const a = [dv('a1'), dv('a2', 1)], b = [dv('b1'), dv('b2', 1)]; if (a.includes(null) || b.includes(null)) { PP.toast('Fill in all four dates'); return false; } st.A = a; st.B = b; st.p = 'custom'; App().render(true); } }] });
    });
    pg.addEventListener('change', e => { if (e.target.dataset.cat != null) { st.cat = +e.target.value; App().render(true); } if (e.target.dataset.gc != null) { st.gc = +e.target.value; st.g1 = st.g2 = ''; App().render(true); } if (e.target.dataset.g) { st[e.target.dataset.g] = e.target.value; App().render(true); } });
  }

  /* ================= Reports ================= */
  const SECTIONS = [['summary', 'Summary'], ['kpis', 'Key numbers'], ['activity', 'Activity chart'], ['breakdowns', 'Breakdowns'], ['insights', 'Insights'], ['compare', 'This period vs the one before'], ['board', 'Charts from your board'], ['table', 'Latest entries table']];
  function reports(v, ds) {
    if (!App().can('reports')) return locked(v, 'reports', 'One-tap reports', 'A clean, branded report of your sheet — ready to send as PDF, Word or an image.', 'report', ['Summary and key numbers', 'Charts, insights and comparisons', 'Your own notes', 'PDF, Word (.docx), HD image or print']);
    const ws = S().ws; const sid = S().cur;
    const R = ws.report[sid] || (ws.report[sid] = { title: ds.name + ' report', note: '', rows: 25, on: { summary: 1, kpis: 1, activity: 1, breakdowns: 1, insights: 1, compare: 1, board: 0, table: 1 } });
    v.innerHTML = `<div class="page pg-rep">${head('Reports', 'Build a report, then save or share it')}
      <div class="rep">
        <aside class="rep-ctl panel">
          <label class="fld"><span>Title</span><input class="inp" name="title" value="${esc(R.title)}"></label>
          <div class="fld"><span>Include</span>${SECTIONS.map(([k, l]) => `<label class="tog-row sm"><span>${l}</span><label class="tog"><input type="checkbox" data-sec="${k}" ${R.on[k] ? 'checked' : ''}><i></i></label></label>`).join('')}</div>
          <label class="fld"><span>Rows in the table</span><select class="inp" name="rows">${[10, 25, 50, 100].map(n => `<option ${+R.rows === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="fld"><span>Your note</span><textarea class="inp" name="note" rows="3" placeholder="Add context for whoever reads this">${esc(R.note)}</textarea></label>
          <div class="rep-btns"><button class="btn primary" data-r="pdf">${ic('pdf')}PDF</button><button class="btn ghost" data-r="docx">${ic('doc')}Word</button><button class="btn ghost" data-r="png">${ic('image')}Image</button><button class="btn ghost" data-r="print">${ic('print')}Print</button></div>
        </aside>
        <div class="rep-prev"><div class="paper" id="paper"></div></div>
      </div></div>`;
    const pg = $('.page', v);
    $('[data-a="pgexport"]', pg).onclick = e => PP.Export.pageMenu(e.currentTarget, $('#paper', pg), R.title);
    const paper = $('#paper', pg);
    const model = paint();
    function paint() {
      PP.Charts.kill(paper);
      const rng = App().range(), rows = App().rowsIn(rng), timed = ds.timeCol > -1; const B = S().cfg.BRAND;
      const pr = prevRange(rng); const prev = timed && pr ? App().rowsIn(pr) : null; const st = A.stats(ds, rows), sp = prev ? A.stats(ds, prev) : null;
      const sum = A.summary(ds, { sales: App().can('salesSummary') });
      const ins = A.insights(ds, rng, { predictions: App().can('predictions'), anomalies: App().can('anomalies'), sales: App().can('salesSummary') }).slice(0, 8);
      const kp = [['Entries', F.num(rows.length), prev ? F.pct(A.change(rows.length, prev.length)) : '']].concat(st.money != null ? [[ds.money[0].name, F.money(st.money), sp ? F.pct(A.change(st.money, sp.money)) : ''], ['Payments', F.num(st.orders), ''], ['Average', F.money(st.avgOrder), '']] : []);
      const cats = ds.cats.filter(c => c.type === 'category').slice(0, 2);
      const board = (ws.charts[sid] || []).slice(0, 6);
      const tcols = ds.cols.filter(c => c.type !== 'longtext').slice(0, 6);
      const latest = (timed ? rows.slice().sort((a, b) => b.t - a.t) : rows.slice().reverse()).slice(0, +R.rows);
      const m = { kp, sum, ins, cats, board, tcols, latest, rng, prev };
      paper.innerHTML = `<header class="pp-head"><img src="${esc((B.logo && B.logo.image) || 'icons/icon-192.png')}" alt=""><div><h1>${esc(R.title)}</h1><p>${esc(rng.label)} · generated ${F.dt(Date.now())}</p></div></header>
        ${R.note ? `<p class="pp-note">${esc(R.note)}</p>` : ''}
        ${R.on.summary && sum ? `<section><h2>Summary</h2>${sum.lines.map(l => `<p>${esc(l)}</p>`).join('')}</section>` : ''}
        ${R.on.kpis ? `<section class="pp-kpis">${kp.map(([l, val, d]) => `<div><small>${esc(l)}</small><b>${val}</b>${d ? `<em>${d} vs previous</em>` : ''}</div>`).join('')}</section>` : ''}
        ${R.on.activity && timed ? `<section><h2>Activity</h2><div class="cv"><canvas data-k="activity"></canvas></div></section>` : ''}
        ${R.on.breakdowns && cats.length ? `<section class="pp-two">${cats.map(c => `<div><h2>${esc(c.name)}</h2><div class="cv"><canvas data-k="cat" data-c="${c.i}"></canvas></div></div>`).join('')}</section>` : ''}
        ${R.on.insights && ins.length ? `<section><h2>Insights</h2><ul class="pp-ins">${ins.map(x => `<li><b>${esc(x.title)}.</b> ${esc(x.text)}</li>`).join('')}</ul></section>` : ''}
        ${R.on.compare && prev ? `<section><h2>Compared with the previous period</h2><table><thead><tr><th></th><th>This period</th><th>Previous</th><th>Change</th></tr></thead><tbody><tr><td>Entries</td><td>${F.num(rows.length)}</td><td>${F.num(prev.length)}</td><td>${F.pct(A.change(rows.length, prev.length))}</td></tr>${st.money != null ? `<tr><td>${esc(ds.money[0].name)}</td><td>${F.money(st.money)}</td><td>${F.money(sp.money)}</td><td>${F.pct(A.change(st.money, sp.money))}</td></tr>` : ''}</tbody></table></section>` : ''}
        ${R.on.board && board.length ? `<section><h2>Charts</h2><div class="pp-board">${board.map(b => `<div class="chart-card" data-id="${b.id}"><div class="cc-head"><div><h3 class="cc-t">${esc(b.title)}</h3></div></div><div class="cc-body"></div></div>`).join('')}</div></section>` : ''}
        ${R.on.table && latest.length ? `<section><h2>Latest entries</h2><table class="pp-table"><thead><tr>${tcols.map(c => `<th>${esc(c.name)}</th>`).join('')}</tr></thead><tbody>${latest.map(r => `<tr>${tcols.map(c => `<td>${esc(r.v[c.i])}</td>`).join('')}</tr>`).join('')}</tbody></table></section>` : ''}
        <footer class="pp-foot"><span>${esc(B.appName)}</span>${B.madeBy && B.madeBy.show !== false ? `<span>${esc(B.madeBy.text)}</span>` : ''}</footer>`;
      const light = true;
      $$('canvas[data-k="activity"]', paper).forEach(cv => C().draw(cv, A.aggregate(ds, rows, { x: 'time', bucket: 'auto' }, rng), { type: 'area', light, anim: false }));
      $$('canvas[data-k="cat"]', paper).forEach(cv => C().draw(cv, A.aggregate(ds, rows, { x: +cv.dataset.c, top: 6 }), { type: 'doughnut', light, anim: false }));
      $$('.pp-board .chart-card', paper).forEach(card => C().renderSpec(card, ds, rows, Object.assign({}, board.find(b => b.id === card.dataset.id), { light: true }), rng));
      return m;
    }
    const sv = PP.debounce(() => { App().save(); }, 300);
    let mdl = model;
    $('.rep-ctl', pg).addEventListener('input', e => { const n = e.target.name; if (n) { R[n] = e.target.value; sv(); mdl = paint(); } });
    $('.rep-ctl', pg).addEventListener('change', e => { const k = e.target.dataset.sec; if (k) { R.on[k] = e.target.checked ? 1 : 0; sv(); mdl = paint(); } });
    $('.rep-btns', pg).addEventListener('click', async e => {
      const b = e.target.closest('[data-r]'); if (!b) return; const k = b.dataset.r;
      if (k === 'print') return window.print();
      if (k === 'png') return PP.Export.png(paper, R.title);
      if (k === 'pdf') { if (await App().need('exportPdf')) PP.Export.pdf(paper, R.title); return; }
      if (k === 'docx') {
        if (!(await App().need('exportDoc'))) return;
        PP.Export.busy('Making Word report', async () => {
          const imgs = cv => ({ src: cv.toDataURL('image/png'), w: cv.width, h: cv.height });
          const blocks = [{ h1: R.title, sub: `${mdl.rng.label} · generated ${new Date().toLocaleString(F.locale)}` }];
          if (R.note) blocks.push({ p: R.note });
          if (R.on.summary && mdl.sum) blocks.push({ h2: 'Summary' }, { bullets: mdl.sum.lines });
          if (R.on.kpis) blocks.push({ h2: 'Key numbers' }, { table: { head: ['Measure', 'Value', 'Change'], rows: mdl.kp } });
          const act = $('canvas[data-k="activity"]', paper); if (act) blocks.push({ h2: 'Activity' }, { img: imgs(act) });
          $$('canvas[data-k="cat"]', paper).forEach(cv => blocks.push({ h2: ds.cols[+cv.dataset.c].name }, { img: imgs(cv) }));
          if (R.on.insights && mdl.ins.length) blocks.push({ h2: 'Insights' }, { bullets: mdl.ins.map(x => x.title + '. ' + x.text) });
          $$('.pp-board .chart-card', paper).forEach(card => { const cv = $('canvas', card); if (cv) blocks.push({ h2: $('.cc-t', card).textContent }, { img: imgs(cv) }); });
          if (R.on.table && mdl.latest.length) blocks.push({ h2: 'Latest entries' }, { table: { head: mdl.tcols.map(c => c.name), rows: mdl.latest.map(r => mdl.tcols.map(c => r.v[c.i])) } });
          return PP.Export.saveFile(await PP.Export.docx(blocks, R.title), PP.Export.fname(R.title, 'docx'));
        });
      }
    });
  }

  PP.Pages = { overview, charts, insights, compare, reports };
})();

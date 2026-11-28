/* Pulse Pulse · table.js — the raw data grid. Every mark you make stays on this device; the Google Sheet is never changed. */
(function () {
  'use strict';
  const PP = window.PP; const { $, $$, esc, h, ic, F, Feel } = PP;
  const HL = [['yellow', 'Yellow'], ['green', 'Green'], ['blue', 'Blue'], ['pink', 'Pink'], ['orange', 'Orange'], ['purple', 'Purple']];
  const TEXT_OPS = [['has', 'contains'], ['not', 'does not contain'], ['eq', 'is'], ['neq', 'is not'], ['sw', 'starts with'], ['in', 'is any of'], ['empty', 'is empty'], ['filled', 'is not empty']];
  const NUM_OPS = [['eq', '='], ['neq', '≠'], ['gt', '>'], ['gte', '≥'], ['lt', '<'], ['lte', '≤'], ['btw', 'between'], ['empty', 'is empty'], ['filled', 'is not empty']];
  const DATE_OPS = [['last', 'in the last … days'], ['on', 'on'], ['before', 'before'], ['after', 'after'], ['btw', 'between'], ['empty', 'is empty'], ['filled', 'is not empty']];
  const QUICK = [['', 'All', 'rows'], ['new', 'New', 'dot'], ['hl', 'Highlighted', 'highlight'], ['st', 'Struck', 'strike'], ['fl', 'Flagged', 'flag'], ['nt', 'Notes', 'note'], ['rep', 'Repeats', 'repeat'], ['hid', 'Hidden', 'eyeOff']];
  const W = { text: 180, longtext: 280, email: 230, phone: 160, url: 210, number: 110, money: 120, percent: 100, date: 130, datetime: 175, category: 150, bool: 100, id: 130 };
  const RH = { compact: 34, comfortable: 44, spacious: 56 };
  const isNum = t => PP.Data.isNumType(t), isTime = t => PP.Data.isTimeType(t);
  const opsFor = c => isNum(c.type) ? NUM_OPS : isTime(c.type) ? DATE_OPS : TEXT_OPS;
  const dayStart = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

  function test(row, f, col) {
    const raw = row.v[f.c] == null ? '' : row.v[f.c], p = row.p[f.c], s = raw.toLowerCase(), v = String(f.v == null ? '' : f.v).toLowerCase();
    switch (f.op) {
      case 'empty': return raw === '';
      case 'filled': return raw !== '';
      case 'in': return (f.vals || []).includes(raw);
      case 'has': return s.includes(v);
      case 'not': return !s.includes(v);
      case 'sw': return s.startsWith(v);
    }
    if (col && isNum(col.type)) {
      const a = +f.v, b = +f.v2; if (p == null) return f.op === 'neq';
      return { eq: p === a, neq: p !== a, gt: p > a, gte: p >= a, lt: p < a, lte: p <= a, btw: p >= Math.min(a, b) && p <= Math.max(a, b) }[f.op] ?? true;
    }
    if (col && isTime(col.type)) {
      if (p == null) return false;
      if (f.op === 'last') return p >= Date.now() - (+f.v || 0) * 864e5;
      const a = f.v ? dayStart(f.v) : null, b = f.v2 ? dayStart(f.v2) + 864e5 - 1 : null;
      return { on: a != null && p >= a && p < a + 864e5, before: a != null && p < a, after: a != null && p >= a + 864e5, btw: a != null && b != null && p >= a && p <= b }[f.op] ?? true;
    }
    if (f.op === 'eq') return s === v; if (f.op === 'neq') return s !== v;
    return true;
  }
  const fLabel = (ds, f) => { const c = ds.cols[f.c]; if (!c) return 'Filter'; const op = (opsFor(c).find(o => o[0] === f.op) || ['', f.op])[1]; let val = f.op === 'in' ? (f.vals || []).slice(0, 2).join(', ') + ((f.vals || []).length > 2 ? ' +' + ((f.vals || []).length - 2) : '') : f.op === 'btw' ? `${f.v} – ${f.v2}` : f.op === 'last' ? `${f.v} days` : ['empty', 'filled'].includes(f.op) ? '' : f.v; return `${c.name} ${op.replace(' … days', '')} ${val}`.trim(); };

  const T = {
    ds: null, root: null, rows: [], sel: new Set(), last: null, shown: 60,
    get sid() { return PP.S.cur; },
    vs() {
      const all = PP.S.ws.views; let v = all[this.sid];
      if (!v) v = all[this.sid] = { order: null, hidden: [], widths: {}, sort: [], filters: [], search: '', quick: '', mode: null, saved: [], pinFirst: true };
      if (!v.order || v.order.length !== this.ds.cols.length || v.order.some(i => i >= this.ds.cols.length)) v.order = this.ds.cols.map(c => c.i);
      return v;
    },
    ann() { const a = PP.S.ws.ann; return a[this.sid] || (a[this.sid] = {}); },
    rules() { const r = PP.S.ws.rules; return r[this.sid] || (r[this.sid] = []); },
    fresh() { return (PP.S.fresh && PP.S.fresh[this.sid]) || {}; },
    cols() { const v = this.vs(); return v.order.filter(i => !v.hidden.includes(i)).map(i => this.ds.cols[i]); },
    width(c) { const v = this.vs(); return v.widths[c.i] || Math.max(W[c.type] || 160, Math.min(260, c.name.length * 8.4 + 52)); },
    rh() { const d = PP.S.settings.density || 'comfortable'; return Math.round((RH[d] || 44) * (PP.S.settings.wrap ? 1.75 : 1)); },
    mode() { const v = this.vs(); return v.mode || (PP.D.narrow() ? 'cards' : 'table'); },
    save: PP.debounce(() => PP.App.save(), 300),

    /* ---------- pipeline ---------- */
    compute() {
      const ds = this.ds, v = this.vs(), ann = this.ann(), fresh = this.fresh();
      let rows = ds.rows;
      if (v.quick !== 'hid') rows = rows.filter(r => !(ann[r.k] && ann[r.k].x));
      const q = v.quick;
      if (q === 'hid') rows = rows.filter(r => ann[r.k] && ann[r.k].x);
      else if (q === 'new') rows = rows.filter(r => fresh[r.k]);
      else if (q === 'hl') rows = rows.filter(r => ann[r.k] && (ann[r.k].h || (ann[r.k].c && Object.keys(ann[r.k].c).length)));
      else if (q === 'st') rows = rows.filter(r => ann[r.k] && ann[r.k].s);
      else if (q === 'fl') rows = rows.filter(r => ann[r.k] && ann[r.k].f);
      else if (q === 'nt') rows = rows.filter(r => ann[r.k] && ann[r.k].n);
      else if (q === 'rep') { const set = this.repeats(); rows = rows.filter(r => set.has(r.k)); }
      if (v.search.trim()) {
        const toks = v.search.toLowerCase().split(/\s+/).filter(Boolean);
        rows = rows.filter(r => { const s = r._s || (r._s = r.v.join(' \u2002 ').toLowerCase() + ' ' + (ann[r.k] && ann[r.k].n ? ann[r.k].n.toLowerCase() : '')); return toks.every(t => s.includes(t)); });
      }
      for (const f of v.filters) { const c = ds.cols[f.c]; if (c) rows = rows.filter(r => test(r, f, c)); }
      const sorts = v.sort.length ? v.sort : ds.timeCol > -1 ? [{ c: ds.timeCol, d: -1 }] : [];
      if (sorts.length) {
        const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
        rows = rows.slice().sort((a, b) => {
          for (const s of sorts) {
            const c = ds.cols[s.c]; if (!c) continue; let r;
            if (isNum(c.type) || isTime(c.type) || c.type === 'bool') { const x = a.p[s.c], y = b.p[s.c]; if (x == null && y == null) r = 0; else if (x == null) return 1; else if (y == null) return -1; else r = x - y; }
            else { const x = a.v[s.c], y = b.v[s.c]; if (!x && !y) r = 0; else if (!x) return 1; else if (!y) return -1; else r = coll.compare(x, y); }
            if (r) return r * s.d;
          }
          return a.i - b.i;
        });
      }
      this.rows = rows;
      for (const k of [...this.sel]) if (!ds.byKey.has(k)) this.sel.delete(k);
      return rows;
    },
    repeats() {
      const ds = this.ds; const c = ds.cols.find(x => x.type === 'email') || ds.cols.find(x => x.type === 'phone'); const out = new Set(); if (!c) return out;
      const m = new Map(); ds.rows.forEach(r => { const k = r.v[c.i].toLowerCase().replace(/\s/g, ''); if (!k) return; (m.get(k) || m.set(k, []).get(k)).push(r.k); });
      for (const arr of m.values()) if (arr.length > 1) arr.forEach(k => out.add(k));
      return out;
    },
    ruleColor(row, col) {
      for (const r of this.rules()) { const c = this.ds.cols[r.c]; if (!c) continue; if ((r.scope === 'row' || r.c === col) && test(row, r, c)) return r.color; }
      return null;
    },

    /* ---------- mount ---------- */
    mount(el, ds) {
      this.ds = ds; this.root = el; const v = this.vs();
      el.innerHTML = `<section class="dt" aria-label="Raw data">
        <div class="dt-tools">
          <label class="search"><span>${ic('search')}</span><input type="search" placeholder="Search all ${F.num(ds.rows.length)} entries" value="${esc(v.search)}" aria-label="Search entries" data-tour="search"><kbd>/</kbd></label>
          <div class="dt-acts">
            <button class="btn ghost sm" data-a="filter" data-tour="filter">${ic('filter')}<span>Filter</span></button>
            <button class="btn ghost sm" data-a="columns">${ic('columns')}<span>Columns</span></button>
            <button class="btn ghost sm" data-a="sort">${ic('sort')}<span>Sort</span></button>
            <button class="btn ghost sm ${PP.App.can('conditional') ? '' : 'locked'}" data-a="rules">${ic('palette')}<span>Colour rules</span>${PP.App.can('conditional') ? '' : `<em class="pro-tag">${ic('crown')}</em>`}</button>
            <button class="btn ghost sm ${PP.App.can('savedViews') ? '' : 'locked'}" data-a="views">${ic('layers')}<span>Views</span>${PP.App.can('savedViews') ? '' : `<em class="pro-tag">${ic('crown')}</em>`}</button>
            <span class="grow"></span>
            <div class="seg sm" role="group" aria-label="Layout"><button data-a="mode" data-m="table" aria-label="Table" data-tip="Table">${ic('rows')}</button><button data-a="mode" data-m="cards" aria-label="Cards" data-tip="Cards">${ic('cards')}</button></div>
            <button class="btn ghost sm" data-a="export" data-tour="export">${ic('download')}<span>Export</span></button>
          </div>
        </div>
        <div class="quick" role="tablist" aria-label="Quick filters">${QUICK.map(([k, l, i]) => `<button role="tab" class="chip" data-q="${k}">${ic(i)}${l}<b></b></button>`).join('')}</div>
        <div class="fchips"></div>
        <div class="dt-meta"><span class="cnt"></span><span class="grow"></span><span class="ro">${ic('lock')}Read-only view of your sheet — marks stay on this device</span></div>
        <div class="dt-stage"></div>
        <div class="bulk" hidden></div>
      </section>`;
      const inp = $('.search input', el);
      inp.addEventListener('input', PP.debounce(() => { v.search = inp.value; this.refresh(); this.save(); }, 140));
      el.addEventListener('click', e => this.onClick(e));
      this.refresh();
    },
    refresh(keepScroll) {
      if (!this.root || !this.root.isConnected) return;
      const st = $('.dt-wrap', this.root); const top = st ? st.scrollTop : 0, left = st ? st.scrollLeft : 0;
      this.compute(); this.paintChrome();
      const stage = $('.dt-stage', this.root); const mode = this.mode();
      $$('[data-a="mode"]', this.root).forEach(b => b.classList.toggle('on', b.dataset.m === mode));
      if (mode === 'cards') this.paintCards(stage); else this.paintTable(stage);
      if (keepScroll) { const w = $('.dt-wrap', this.root); if (w) { w.scrollTop = top; w.scrollLeft = left; this.paintRows(true); } }
      this.paintBulk();
    },
    paintChrome() {
      const v = this.vs(), ds = this.ds, ann = this.ann(), fresh = this.fresh();
      let hid = 0, hl = 0, st = 0, fl = 0, nt = 0; for (const k in ann) { const a = ann[k]; if (!ds.byKey.has(k)) continue; if (a.x) hid++; if (a.h || (a.c && Object.keys(a.c).length)) hl++; if (a.s) st++; if (a.f) fl++; if (a.n) nt++; }
      const counts = { '': ds.rows.length - hid, new: Object.keys(fresh).filter(k => ds.byKey.has(k)).length, hl, st, fl, nt, rep: null, hid };
      $$('.quick .chip', this.root).forEach(b => { const k = b.dataset.q; b.classList.toggle('on', v.quick === k); b.setAttribute('aria-selected', v.quick === k); const n = counts[k]; b.querySelector('b').textContent = n == null ? '' : F.compact(n); b.hidden = k && k !== v.quick && n === 0; });
      const fc = $('.fchips', this.root);
      fc.innerHTML = v.filters.map((f, i) => `<span class="fchip">${ic('filter')}<button class="fc-l" data-a="editf" data-i="${i}">${esc(fLabel(ds, f))}</button><button class="fc-x" data-a="rmf" data-i="${i}" aria-label="Remove filter">${ic('x')}</button></span>`).join('') + (v.sort.length ? `<span class="fchip sortc">${ic('sort')}<button class="fc-l" data-a="sort">${esc(v.sort.map(s => (ds.cols[s.c] || {}).name + (s.d > 0 ? ' ↑' : ' ↓')).join(', '))}</button><button class="fc-x" data-a="clrsort" aria-label="Clear sort">${ic('x')}</button></span>` : '') + (v.filters.length > 1 ? `<button class="link-btn" data-a="clrf">Clear all</button>` : '');
      fc.hidden = !fc.innerHTML;
      $('.cnt', this.root).innerHTML = `<b>${F.num(this.rows.length)}</b> of ${F.num(ds.rows.length)} entries${this.sel.size ? ` · <b>${F.num(this.sel.size)}</b> selected` : ''}`;
      $('.search input', this.root).placeholder = `Search all ${F.num(ds.rows.length)} entries`;
    },

    /* ---------- table (virtual) ---------- */
    paintTable(stage) {
      const cols = this.cols(), v = this.vs(), rh = this.rh();
      const tw = 44 + 68 + cols.reduce((a, c) => a + this.width(c), 0);
      if (!this.rows.length) { stage.innerHTML = this.empty(); return; }
      const allSel = this.rows.length && this.rows.every(r => this.sel.has(r.k));
      stage.innerHTML = `<div class="dt-wrap ${v.pinFirst ? 'pin' : ''} ${PP.S.settings.wrap ? 'wrap' : ''} ${PP.S.settings.rowNumbers === false ? 'nonum' : ''}" tabindex="0" style="--rh:${rh}px">
        <div class="dt-inner" style="width:${tw}px">
          <div class="dt-head" role="row">
            <div class="hc sel"><label class="ck"><input type="checkbox" data-a="selall" ${allSel ? 'checked' : ''} aria-label="Select all"><i></i></label></div>
            <div class="hc num">#</div>
            ${cols.map((c, j) => { const s = v.sort.find(x => x.c === c.i); return `<div class="hc ${j === 0 ? 'first' : ''} ${isNum(c.type) ? 'r' : ''}" data-c="${c.i}" style="width:${this.width(c)}px" role="columnheader" aria-sort="${s ? (s.d > 0 ? 'ascending' : 'descending') : 'none'}">
              <button class="hc-l" data-a="hsort" data-c="${c.i}" title="${esc(c.name)}">${ic(PP.Data.TYPE_ICON[c.type] || 'text', 'tyi')}<span>${esc(c.name)}</span>${s ? ic(s.d > 0 ? 'sortUp' : 'sortDown', 'sorti') : ''}</button>
              <button class="hc-m" data-a="hmenu" data-c="${c.i}" aria-label="Column options">${ic('more')}</button><i class="rsz" data-c="${c.i}"></i></div>`; }).join('')}
          </div>
          <div class="dt-body" style="height:${this.rows.length * rh}px"></div>
        </div></div>`;
      const wrap = $('.dt-wrap', stage);
      this._start = -1;
      wrap.addEventListener('scroll', () => { if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = null; this.paintRows(); }); }, { passive: true });
      this.bindGrid(wrap);
      this.paintRows(true);
    },
    paintRows(force) {
      const wrap = $('.dt-wrap', this.root); if (!wrap) return;
      const rh = this.rh(), body = $('.dt-body', wrap); const headH = 42;
      const top = Math.max(0, wrap.scrollTop - headH), vh = wrap.clientHeight || 600;
      const start = Math.max(0, Math.floor(top / rh) - 8), end = Math.min(this.rows.length, Math.ceil((top + vh) / rh) + 8);
      if (!force && start === this._start && end === this._end) return; this._start = start; this._end = end;
      const cols = this.cols(), ann = this.ann(), fresh = this.fresh(), rules = this.rules().length; let html = '';
      for (let n = start; n < end; n++) {
        const r = this.rows[n], a = ann[r.k] || {}; const rc = rules ? this.ruleColor(r, -1) : null;
        html += `<div class="dr ${a.s ? 'st' : ''} ${a.x ? 'hid' : ''} ${this.sel.has(r.k) ? 'sel' : ''} ${a.h ? 'hl-' + a.h : rc ? 'hl-' + rc : ''}" data-k="${r.k}" data-n="${n}" style="transform:translateY(${n * rh}px)" role="row">
          <div class="dc sel"><label class="ck"><input type="checkbox" data-a="sel" ${this.sel.has(r.k) ? 'checked' : ''} aria-label="Select row"><i></i></label></div>
          <div class="dc num">${fresh[r.k] ? '<span class="newdot" title="New"></span>' : ''}${a.f ? ic('flag', 'flagi') : ''}${a.n ? ic('note', 'notei') : ''}<span>${r.i + 2}</span></div>
          ${cols.map((c, j) => { const cc = (a.c && a.c[c.i]) || (rules ? this.ruleCell(r, c.i) : null); return `<div class="dc ${j === 0 ? 'first' : ''} ${isNum(c.type) ? 'r' : ''} ${cc ? 'chl-' + cc : ''}" data-c="${c.i}" style="width:${this.width(c)}px">${this.cell(r, c)}</div>`; }).join('')}
        </div>`;
      }
      body.innerHTML = html;
    },
    ruleCell(r, ci) { for (const x of this.rules()) { if (x.scope === 'cell' && x.c === ci && test(r, x, this.ds.cols[x.c])) return x.color; } return null; },
    cell(r, c) {
      const v = r.v[c.i]; if (v === '') return '<span class="blank">—</span>';
      const e = esc(v);
      switch (c.type) {
        case 'email': return `<a href="mailto:${e}" class="lnk" data-stop>${ic('mail')}${e}</a>`;
        case 'phone': return `<a href="tel:${esc(v.replace(/[^\d+]/g, ''))}" class="lnk" data-stop>${ic('phone')}${e}</a>`;
        case 'url': { const u = /^https?:/i.test(v) ? v : 'https://' + v; return `<a href="${esc(u)}" target="_blank" rel="noopener" class="lnk" data-stop>${ic('link')}${esc(v.replace(/^https?:\/\/(www\.)?/i, ''))}</a>`; }
        case 'category': return `<span class="tag" style="--tc:${this.tagColor(c, v)}">${e}</span>`;
        case 'bool': return r.p[c.i] ? `<span class="tag yes">${ic('check')}${e}</span>` : `<span class="tag no">${e}</span>`;
        case 'money': case 'number': case 'percent': return `<span class="nm">${e}</span>`;
      }
      if (/^https?:\/\/\S+$/i.test(v)) return `<a href="${e}" target="_blank" rel="noopener" class="lnk" data-stop>${ic('link')}${esc(v.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 60))}</a>`;
      return e;
    },
    tagColor(c, v) { const top = c.prof.top.map(x => x[0]); const i = top.indexOf(v); return PP.Charts.PALETTE[(i < 0 ? PP.hash(v).charCodeAt(0) : i) % PP.Charts.PALETTE.length]; },
    empty() {
      const v = this.vs(); const filtered = v.search || v.filters.length || v.quick;
      return `<div class="empty">${ic(filtered ? 'search' : 'database')}<h3>${filtered ? 'No entries match' : 'No entries yet'}</h3><p>${filtered ? 'Try fewer filters or a different search.' : 'New form or website submissions will appear here as soon as they reach the sheet.'}</p>${filtered ? '<button class="btn ghost" data-a="reset">Clear search and filters</button>' : ''}</div>`;
    },

    /* ---------- cards (phones) ---------- */
    paintCards(stage) {
      if (!this.rows.length) { stage.innerHTML = this.empty(); return; }
      const ds = this.ds, cols = this.cols(), ann = this.ann(), fresh = this.fresh();
      const titleC = cols.find(c => c.type === 'text' && /name/i.test(c.name)) || cols.find(c => c.type === 'text') || cols[0];
      const rest = cols.filter(c => c !== titleC && c.i !== ds.timeCol && c.type !== 'longtext').slice(0, 5);
      const list = this.rows.slice(0, this.shown);
      stage.innerHTML = `<div class="cards">${list.map(r => { const a = ann[r.k] || {}; return `<article class="rc tap ${a.s ? 'st' : ''} ${a.h ? 'hl-' + a.h : ''} ${this.sel.has(r.k) ? 'sel' : ''}" data-k="${r.k}" tabindex="0">
        <header><label class="ck" data-stop><input type="checkbox" data-a="sel" ${this.sel.has(r.k) ? 'checked' : ''} aria-label="Select"><i></i></label><div class="rc-t"><b>${esc(r.v[titleC.i] || '—')}</b>${r.t ? `<small>${F.dt(r.t)}</small>` : ''}</div>${fresh[r.k] ? '<span class="new-pill">New</span>' : ''}${a.f ? ic('flag', 'flagi') : ''}<button class="ibtn sm" data-a="rowmenu" aria-label="Row options">${ic('more')}</button></header>
        <dl>${rest.map(c => `<div><dt>${esc(c.name)}</dt><dd>${this.cell(r, c)}</dd></div>`).join('')}</dl>${a.n ? `<p class="rc-note">${ic('note')}${esc(a.n)}</p>` : ''}</article>`; }).join('')}</div>
        ${this.rows.length > this.shown ? `<button class="btn ghost wide more" data-a="more">Show ${F.num(Math.min(60, this.rows.length - this.shown))} more of ${F.num(this.rows.length - this.shown)}</button>` : ''}`;
      this.bindPress(stage, '.rc');
    },

    /* ---------- events ---------- */
    bindGrid(wrap) {
      const head = $('.dt-head', wrap);
      // resize
      head.addEventListener('pointerdown', e => {
        const rz = e.target.closest('.rsz'); if (rz) { e.preventDefault(); const ci = +rz.dataset.c, hc = rz.parentElement, x0 = e.clientX, w0 = hc.offsetWidth; rz.setPointerCapture(e.pointerId);
          const mv = ev => { const w = Math.max(70, w0 + ev.clientX - x0); hc.style.width = w + 'px'; this.vs().widths[ci] = w; };
          const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); this.save(); this.refresh(true); };
          rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); return; }
        const hc = e.target.closest('.hc[data-c]'); if (!hc || e.target.closest('.hc-m') || e.button) return;
        // drag to reorder
        const x0 = e.clientX; let drag = null; const ci = +hc.dataset.c;
        const mv = ev => {
          if (!drag && Math.abs(ev.clientX - x0) > 8) { drag = h(`<div class="col-ghost">${esc(this.ds.cols[ci].name)}</div>`); document.body.appendChild(drag); hc.classList.add('dragging'); }
          if (!drag) return; drag.style.left = ev.clientX + 'px'; drag.style.top = ev.clientY + 'px';
          $$('.hc[data-c]', head).forEach(x => x.classList.remove('drop-l', 'drop-r'));
          const over = document.elementFromPoint(ev.clientX, ev.clientY); const t = over && over.closest('.hc[data-c]');
          if (t && t !== hc) { const r = t.getBoundingClientRect(); t.classList.add(ev.clientX < r.left + r.width / 2 ? 'drop-l' : 'drop-r'); }
          const wr = wrap.getBoundingClientRect(); if (ev.clientX > wr.right - 40) wrap.scrollLeft += 12; else if (ev.clientX < wr.left + 140) wrap.scrollLeft -= 12;
        };
        const up = ev => {
          document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
          if (!drag) return; drag.remove(); hc.classList.remove('dragging'); this._dragged = true; setTimeout(() => this._dragged = false, 50);
          const t = $('.hc.drop-l,.hc.drop-r', head); if (!t) return;
          const o = this.vs().order; const from = o.indexOf(ci); o.splice(from, 1); let to = o.indexOf(+t.dataset.c); if (t.classList.contains('drop-r')) to++; o.splice(to, 0, ci);
          Feel.go('done'); this.save(); this.refresh(true);
        };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      });
      this.bindPress(wrap, '.dr');
      wrap.addEventListener('dblclick', e => { const c = e.target.closest('.dc[data-c]'); const r = e.target.closest('.dr'); if (c && r) PP.copyText(this.ds.byKey.get(r.dataset.k).v[+c.dataset.c]); });
      wrap.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { wrap.scrollTop += (e.key === 'ArrowDown' ? 1 : -1) * this.rh(); e.preventDefault(); } });
    },
    bindPress(scope, sel) {
      let tm = null, moved = false;
      scope.addEventListener('contextmenu', e => { const r = e.target.closest(sel); if (!r) return; e.preventDefault(); const c = e.target.closest('.dc[data-c]'); const a = e.target.closest('a[href]'); this.rowMenu(r.dataset.k, { x: e.clientX, y: e.clientY }, c ? +c.dataset.c : null, null, a ? a.getAttribute('href') : null); });
      scope.addEventListener('touchstart', e => { const r = e.target.closest(sel); if (!r) return; moved = false; const t = e.touches[0]; tm = setTimeout(() => { if (!moved) { Feel.go('done'); const c = e.target.closest('.dc[data-c]'); this.rowMenu(r.dataset.k, { x: t.clientX, y: t.clientY }, c ? +c.dataset.c : null); this._pressed = true; } }, 520); }, { passive: true });
      scope.addEventListener('touchmove', () => { moved = true; clearTimeout(tm); }, { passive: true });
      scope.addEventListener('touchend', () => { clearTimeout(tm); setTimeout(() => this._pressed = false, 80); }, { passive: true });
    },
    onClick(e) {
      const t = e.target.closest('[data-a],[data-q]');
      if (e.target.closest('a[data-stop]')) return;
      if (t && t.dataset.q != null && t.classList.contains('chip')) { this.vs().quick = t.dataset.q; this.shown = 60; this.save(); this.refresh(); return; }
      const a = t && t.dataset.a;
      if (a === 'sel') { e.stopPropagation(); const r = t.closest('[data-k]'); this.toggleSel(r.dataset.k, e.shiftKey, +(r.dataset.n ?? -1)); return; }
      if (a === 'selall') { if (t.checked) this.rows.forEach(r => this.sel.add(r.k)); else this.sel.clear(); this.refresh(true); return; }
      if (a === 'hsort') { if (this._dragged) return; this.cycleSort(+t.dataset.c, e.shiftKey); return; }
      if (a === 'hmenu') { this.colMenu(t, +t.dataset.c); return; }
      if (a === 'rowmenu') { e.stopPropagation(); const r = t.closest('[data-k]'); this.rowMenu(r.dataset.k, null, null, t); return; }
      if (a) return this.act(a, t, e);
      const row = e.target.closest('.dr,.rc'); if (row && !e.target.closest('label.ck') && !this._pressed) this.drawer(row.dataset.k);
    },
    act(a, t) {
      const v = this.vs();
      switch (a) {
        case 'filter': return this.filterBox();
        case 'editf': return this.filterBox(+t.dataset.i);
        case 'rmf': v.filters.splice(+t.dataset.i, 1); this.save(); return this.refresh();
        case 'clrf': v.filters = []; this.save(); return this.refresh();
        case 'clrsort': v.sort = []; this.save(); return this.refresh();
        case 'reset': v.filters = []; v.search = ''; v.quick = ''; $('.search input', this.root).value = ''; this.save(); return this.refresh();
        case 'columns': return this.columnsBox();
        case 'sort': return this.sortBox();
        case 'rules': return PP.App.need('conditional').then(ok => ok && this.rulesBox());
        case 'views': return PP.App.need('savedViews').then(ok => ok && this.viewsMenu(t));
        case 'mode': v.mode = t.dataset.m; this.save(); return this.refresh();
        case 'more': this.shown += 60; return this.refresh(true);
        case 'export': return PP.Export.dataMenu(t, this.rows, this.cols(), this.ds);
      }
      if (a.startsWith('b-')) return this.bulk(a.slice(2), t);
    },
    toggleSel(k, shift, n) {
      if (shift && this.last != null && n >= 0) { const [a, b] = [Math.min(this.last, n), Math.max(this.last, n)]; for (let i = a; i <= b; i++) this.sel.add(this.rows[i].k); }
      else if (this.sel.has(k)) this.sel.delete(k); else this.sel.add(k);
      if (n >= 0) this.last = n; this.refresh(true);
    },
    cycleSort(ci, add) {
      const v = this.vs(); const s = v.sort.find(x => x.c === ci);
      if (!add) v.sort = v.sort.filter(x => x.c === ci);
      if (!s) v.sort.push({ c: ci, d: PP.Data.isNumType(this.ds.cols[ci].type) || PP.Data.isTimeType(this.ds.cols[ci].type) ? -1 : 1 });
      else if (s.d === (PP.Data.isNumType(this.ds.cols[ci].type) || PP.Data.isTimeType(this.ds.cols[ci].type) ? -1 : 1)) s.d = -s.d; else v.sort = v.sort.filter(x => x !== s);
      this.save(); this.refresh();
    },

    /* ---------- marks ---------- */
    mark(keys, fn) { const ann = this.ann(); keys.forEach(k => { const a = ann[k] || (ann[k] = {}); fn(a); if (!a.s && !a.h && !a.x && !a.f && !a.n && !(a.c && Object.keys(a.c).length)) delete ann[k]; }); this.save(); this.refresh(true); PP.App.marksChanged(); },
    rowMenu(k, at, ci, anchor, href) {
      const a = this.ann()[k] || {}; const row = this.ds.byKey.get(k); if (!row) return;
      PP.menu(anchor || document.body, [
        { head: 'Row ' + (row.i + 2) + ' in the sheet' },
        { html: `<div class="hl-pick">${HL.map(([c, l]) => `<button class="hlb hl-${c} ${a.h === c ? 'on' : ''}" data-c="${c}" aria-label="${l}"></button>`).join('')}<button class="hlb none" data-c="" aria-label="No highlight">${ic('x')}</button></div>`, bind: x => x.addEventListener('click', e => { const b = e.target.closest('.hlb'); if (!b) return; PP.closeMenu(); this.mark([k], o => { o.h = b.dataset.c || undefined; if (!o.h) delete o.h; }); Feel.go('done'); }) },
        ci != null ? { label: 'Highlight this cell', icon: 'highlight', fn: () => this.cellPick(k, ci, at) } : null,
        { label: a.s ? 'Remove strike-through' : 'Strike through', icon: 'strike', fn: () => this.mark([k], o => { o.s = !o.s || undefined; if (!o.s) delete o.s; }) },
        { label: a.f ? 'Unflag' : 'Flag', icon: 'flag', fn: () => this.mark([k], o => { o.f = !o.f || undefined; if (!o.f) delete o.f; }) },
        { label: a.n ? 'Edit note' : 'Add note', icon: 'note', badge: !PP.App.can('notes'), fn: () => this.noteBox(k) },
        { label: a.x ? 'Show row' : 'Hide row', icon: a.x ? 'eye' : 'eyeOff', fn: () => { this.mark([k], o => { o.x = !o.x || undefined; if (!o.x) delete o.x; }); if (!a.x) PP.toast('Row hidden', { icon: 'eyeOff', action: { label: 'Undo', fn: () => this.mark([k], o => { delete o.x; }) } }); } },
        '-',
        href ? { label: /^mailto:/.test(href) ? 'Send email' : /^tel:/.test(href) ? 'Call' : 'Open link', icon: /^mailto:/.test(href) ? 'mail' : /^tel:/.test(href) ? 'phone' : 'external', fn: () => window.open(href, /^https?:/.test(href) ? '_blank' : '_self', 'noopener') } : null,
        ci != null ? { label: 'Copy cell', icon: 'copy', fn: () => PP.copyText(row.v[ci]) } : null,
        { label: 'Copy row', icon: 'copy', fn: () => PP.copyText(this.ds.cols.map(c => c.name + ': ' + row.v[c.i]).join('\n')) },
        { label: 'Open details', icon: 'expand', fn: () => this.drawer(k) },
        (a.s || a.h || a.f || a.n || a.c) ? { label: 'Clear all marks', icon: 'x', danger: true, fn: () => this.mark([k], o => { delete o.s; delete o.h; delete o.f; delete o.c; delete o.n; }) } : null,
      ], { at: at || null, align: 'left' });
    },
    cellPick(k, ci, at) {
      const cur = ((this.ann()[k] || {}).c || {})[ci];
      PP.menu(document.body, [{ head: 'Highlight cell' }, { html: `<div class="hl-pick">${HL.map(([c, l]) => `<button class="hlb hl-${c} ${cur === c ? 'on' : ''}" data-c="${c}" aria-label="${l}"></button>`).join('')}<button class="hlb none" data-c="" aria-label="Remove">${ic('x')}</button></div>`, bind: x => x.addEventListener('click', e => { const b = e.target.closest('.hlb'); if (!b) return; PP.closeMenu(); this.mark([k], o => { o.c = o.c || {}; if (b.dataset.c) o.c[ci] = b.dataset.c; else delete o.c[ci]; if (!Object.keys(o.c).length) delete o.c; }); }) }], { at: at || { x: innerWidth / 2 - 100, y: innerHeight / 2 } });
    },
    async noteBox(k) {
      if (!(await PP.App.need('notes'))) return;
      const a = this.ann()[k] || {}; const v = await PP.promptBox(a.n ? 'Edit note' : 'Add a note', 'Only people using this dashboard on this device see notes. The sheet is not changed.', a.n || '', { icon: 'note', ph: 'Called back, interested in Pro…' });
      if (v == null) return; this.mark([k], o => { if (v.trim()) o.n = v.trim().slice(0, 2000); else delete o.n; }); PP.toast(v.trim() ? 'Note saved' : 'Note removed', { icon: 'note' });
    },
    paintBulk() {
      const b = $('.bulk', this.root); if (!b) return; const n = this.sel.size;
      b.hidden = !n; if (!n) return;
      b.innerHTML = `<span class="bk-n"><b>${F.num(n)}</b> selected</span>
        <div class="hl-pick inline">${HL.slice(0, 4).map(([c, l]) => `<button class="hlb hl-${c}" data-a="b-hl" data-c="${c}" aria-label="Highlight ${l}" data-tip="${l}"></button>`).join('')}</div>
        <button class="ibtn" data-a="b-hlmore" aria-label="More colours" data-tip="Colours">${ic('palette')}</button>
        <button class="ibtn" data-a="b-st" aria-label="Strike through" data-tip="Strike">${ic('strike')}</button>
        <button class="ibtn" data-a="b-fl" aria-label="Flag" data-tip="Flag">${ic('flag')}</button>
        <button class="ibtn" data-a="b-hide" aria-label="${this.vs().quick === 'hid' ? 'Show' : 'Hide'}" data-tip="${this.vs().quick === 'hid' ? 'Show' : 'Hide'}">${ic(this.vs().quick === 'hid' ? 'eye' : 'eyeOff')}</button>
        <button class="ibtn" data-a="b-clear" aria-label="Clear marks" data-tip="Clear marks">${ic('x')}</button>
        <span class="bk-sep"></span>
        <button class="ibtn" data-a="b-copy" aria-label="Copy" data-tip="Copy">${ic('copy')}</button>
        <button class="ibtn" data-a="b-export" aria-label="Export selected" data-tip="Export">${ic('download')}</button>
        <button class="btn ghost sm" data-a="b-none">Done</button>`;
    },
    bulk(op, t) {
      const keys = [...this.sel];
      if (op === 'hl') { this.mark(keys, o => { o.h = t.dataset.c; }); Feel.go('done'); }
      else if (op === 'hlmore') PP.menu(t, [{ html: `<div class="hl-pick">${HL.map(([c, l]) => `<button class="hlb hl-${c}" data-c="${c}" aria-label="${l}"></button>`).join('')}<button class="hlb none" data-c="" aria-label="Remove">${ic('x')}</button></div>`, bind: x => x.addEventListener('click', e => { const b = e.target.closest('.hlb'); if (!b) return; PP.closeMenu(); this.mark(keys, o => { if (b.dataset.c) o.h = b.dataset.c; else delete o.h; }); }) }]);
      else if (op === 'st') { const all = keys.every(k => (this.ann()[k] || {}).s); this.mark(keys, o => { if (all) delete o.s; else o.s = 1; }); }
      else if (op === 'fl') { const all = keys.every(k => (this.ann()[k] || {}).f); this.mark(keys, o => { if (all) delete o.f; else o.f = 1; }); }
      else if (op === 'hide') { const show = this.vs().quick === 'hid'; this.mark(keys, o => { if (show) delete o.x; else o.x = 1; }); this.sel.clear(); this.refresh(true); PP.toast(show ? F.plural(keys.length, 'row') + ' shown' : F.plural(keys.length, 'row') + ' hidden', { icon: 'eyeOff', action: { label: 'Undo', fn: () => this.mark(keys, o => { if (show) o.x = 1; else delete o.x; }) } }); }
      else if (op === 'clear') this.mark(keys, o => { delete o.s; delete o.h; delete o.f; delete o.c; });
      else if (op === 'copy') { const cols = this.cols(); PP.copyText([cols.map(c => c.name).join('\t'), ...keys.map(k => this.ds.byKey.get(k)).filter(Boolean).map(r => cols.map(c => r.v[c.i]).join('\t'))].join('\n')); }
      else if (op === 'export') PP.Export.dataMenu(t, this.rows.filter(r => this.sel.has(r.k)), this.cols(), this.ds);
      else if (op === 'none') { this.sel.clear(); this.refresh(true); }
    },

    /* ---------- boxes ---------- */
    colMenu(btn, ci) {
      const c = this.ds.cols[ci], v = this.vs();
      PP.menu(btn, [
        { head: c.name },
        { label: 'Sort ascending', icon: 'sortUp', fn: () => { v.sort = [{ c: ci, d: 1 }]; this.save(); this.refresh(); } },
        { label: 'Sort descending', icon: 'sortDown', fn: () => { v.sort = [{ c: ci, d: -1 }]; this.save(); this.refresh(); } },
        { label: 'Filter this column…', icon: 'filter', fn: () => this.filterBox(null, ci) },
        { label: 'Chart this column', icon: 'chart', fn: () => PP.Charts.builder(this.ds, { x: ci, type: isNum(c.type) ? 'bar' : 'hbar', title: c.name }, s => PP.App.addChart(s)) },
        '-',
        { label: 'Move left', icon: 'left', fn: () => this.move(ci, -1) },
        { label: 'Move right', icon: 'right', fn: () => this.move(ci, 1) },
        { label: 'Fit width', icon: 'expand', fn: () => { delete v.widths[ci]; this.save(); this.refresh(true); } },
        { label: 'Hide column', icon: 'eyeOff', fn: () => { v.hidden.push(ci); this.save(); this.refresh(true); PP.toast(c.name + ' hidden', { icon: 'eyeOff', action: { label: 'Undo', fn: () => { v.hidden = v.hidden.filter(x => x !== ci); this.save(); this.refresh(true); } } }); } },
      ]);
    },
    move(ci, d) { const o = this.vs().order; const vis = o.filter(i => !this.vs().hidden.includes(i)); const k = vis.indexOf(ci), j = k + d; if (j < 0 || j >= vis.length) return; const a = o.indexOf(ci), b = o.indexOf(vis[j]); [o[a], o[b]] = [o[b], o[a]]; this.save(); this.refresh(true); },
    columnsBox() {
      const v = this.vs(), ds = this.ds;
      const body = h(`<div><label class="search"><span>${ic('search')}</span><input type="search" placeholder="Find a column"></label>
        <label class="tog-row"><span>Keep the first column in view while scrolling sideways</span><label class="tog"><input type="checkbox" name="pin" ${v.pinFirst ? 'checked' : ''}><i></i></label></label>
        <ul class="colist">${v.order.map(i => { const c = ds.cols[i]; return `<li data-c="${i}" draggable="false"><span class="grip" aria-label="Drag to reorder">${ic('grip')}</span>${ic(PP.Data.TYPE_ICON[c.type] || 'text', 'tyi')}<span class="cl-n">${esc(c.name)}</span><small>${esc(c.type)} · ${F.share(c.prof.fill)} filled</small><label class="tog"><input type="checkbox" ${v.hidden.includes(i) ? '' : 'checked'} aria-label="Show ${esc(c.name)}"><i></i></label></li>`; }).join('')}</ul></div>`);
      const m = PP.modal({ title: 'Columns', icon: 'columns', sub: 'Show, hide and drag to reorder', body, actions: [{ label: 'Show all', fn: () => { v.hidden = []; this.save(); this.refresh(true); } }, { label: 'Reset order', fn: () => { v.order = ds.cols.map(c => c.i); v.widths = {}; this.save(); this.refresh(true); } }, { label: 'Done', kind: 'primary' }] });
      body.querySelector('input[type=search]').addEventListener('input', e => { const q = e.target.value.toLowerCase(); $$('.colist li', body).forEach(li => li.hidden = !ds.cols[+li.dataset.c].name.toLowerCase().includes(q)); });
      body.querySelector('[name=pin]').addEventListener('change', e => { v.pinFirst = e.target.checked; this.save(); this.refresh(true); });
      body.querySelector('.colist').addEventListener('change', e => { const li = e.target.closest('li'); if (!li) return; const i = +li.dataset.c; v.hidden = v.hidden.filter(x => x !== i); if (!e.target.checked) v.hidden.push(i); if (v.hidden.length >= ds.cols.length) { v.hidden.pop(); e.target.checked = true; PP.toast('At least one column stays visible'); } this.save(); this.refresh(true); });
      // pointer drag reorder (works with touch)
      const list = body.querySelector('.colist');
      list.addEventListener('pointerdown', e => {
        const g = e.target.closest('.grip'); if (!g) return; e.preventDefault(); const li = g.closest('li'); li.classList.add('lifting'); g.setPointerCapture(e.pointerId);
        const mv = ev => { const over = document.elementFromPoint(ev.clientX, ev.clientY); const t = over && over.closest('.colist li'); if (t && t !== li) { const r = t.getBoundingClientRect(); list.insertBefore(li, ev.clientY < r.top + r.height / 2 ? t : t.nextSibling); Feel.go('tick'); } };
        const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); li.classList.remove('lifting'); v.order = $$('li', list).map(x => +x.dataset.c); this.save(); this.refresh(true); };
        g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
      });
      return m;
    },
    sortBox() {
      const v = this.vs(), ds = this.ds; const list = v.sort.map(s => ({ ...s }));
      const body = h('<div class="sortbox"></div>');
      const paint = () => { body.innerHTML = `${list.length ? '' : '<p class="m-text">Newest entries come first by default. Add levels to sort your way.</p>'}<ol class="sortlist">${list.map((s, i) => `<li><span class="sl-n">${i === 0 ? 'Sort by' : 'then by'}</span><select class="inp" data-i="${i}" data-k="c">${ds.cols.map(c => `<option value="${c.i}" ${c.i === s.c ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><div class="seg sm"><button data-i="${i}" data-d="1" class="${s.d > 0 ? 'on' : ''}">${ic('sortUp')}Up</button><button data-i="${i}" data-d="-1" class="${s.d < 0 ? 'on' : ''}">${ic('sortDown')}Down</button></div><button class="ibtn" data-rm="${i}" aria-label="Remove level">${ic('trash')}</button></li>`).join('')}</ol><button class="btn ghost sm" data-add>${ic('plus')}Add level</button>`; };
      paint();
      body.addEventListener('change', e => { const s = e.target.closest('select'); if (s) list[+s.dataset.i].c = +s.value; });
      body.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.add != null) list.push({ c: ds.cols.find(c => !list.some(x => x.c === c.i)).i, d: 1 }); else if (t.dataset.rm != null) list.splice(+t.dataset.rm, 1); else if (t.dataset.d) list[+t.dataset.i].d = +t.dataset.d; paint(); });
      PP.modal({ title: 'Sort', icon: 'sort', size: 'md', body, actions: [{ label: 'Clear', fn: () => { v.sort = []; this.save(); this.refresh(); } }, { label: 'Apply', kind: 'primary', fn: () => { v.sort = list; this.save(); this.refresh(); } }] });
    },
    filterBox(idx, preCol) {
      const v = this.vs(), ds = this.ds; const f = idx != null ? { ...v.filters[idx] } : { c: preCol != null ? preCol : (ds.cats[0] || ds.cols[0]).i, op: null };
      const body = h('<div class="fbox"></div>');
      const paint = () => {
        const c = ds.cols[f.c]; const ops = opsFor(c); if (!f.op || !ops.some(o => o[0] === f.op)) f.op = c.type === 'category' || c.type === 'bool' ? 'in' : ops[0][0];
        let val = '';
        if (f.op === 'in') { const opts = c.prof.top.length >= c.prof.distinct ? c.prof.top : [...new Map(ds.rows.map(r => [r.v[c.i], 0])).keys()].filter(Boolean).slice(0, 300).map(k => [k, ds.rows.filter(r => r.v[c.i] === k).length]); f.vals = f.vals || []; val = `<div class="checks">${opts.map(([k, n]) => `<label class="cbx"><input type="checkbox" value="${esc(k)}" ${f.vals.includes(k) ? 'checked' : ''}><span>${esc(k)}</span><em>${F.num(n)}</em></label>`).join('')}</div>`; }
        else if (['empty', 'filled'].includes(f.op)) val = '';
        else if (isTime(c.type)) val = f.op === 'last' ? `<label class="fld"><span>Days</span><input class="inp" type="number" min="1" name="v" value="${esc(f.v || 7)}"></label>` : `<div class="row2"><label class="fld"><span>${f.op === 'btw' ? 'From' : 'Date'}</span><input class="inp" type="date" name="v" value="${esc(f.v || '')}"></label>${f.op === 'btw' ? `<label class="fld"><span>To</span><input class="inp" type="date" name="v2" value="${esc(f.v2 || '')}"></label>` : ''}</div>`;
        else if (isNum(c.type)) val = `<div class="row2"><label class="fld"><span>${f.op === 'btw' ? 'From' : 'Value'}</span><input class="inp" type="number" step="any" name="v" value="${esc(f.v ?? '')}" placeholder="${c.prof.min ?? ''}"></label>${f.op === 'btw' ? `<label class="fld"><span>To</span><input class="inp" type="number" step="any" name="v2" value="${esc(f.v2 ?? '')}" placeholder="${c.prof.max ?? ''}"></label>` : ''}</div>`;
        else val = `<label class="fld"><span>Text</span><input class="inp" name="v" value="${esc(f.v || '')}" autofocus></label>`;
        body.innerHTML = `<label class="fld"><span>Column</span><select class="inp" name="c">${ds.cols.map(x => `<option value="${x.i}" ${x.i === f.c ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <label class="fld"><span>Condition</span><select class="inp" name="op">${ops.map(([k, l]) => `<option value="${k}" ${k === f.op ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${val}`;
      };
      paint();
      body.addEventListener('change', e => { const n = e.target.name; if (n === 'c') { f.c = +e.target.value; f.op = null; f.vals = []; f.v = ''; paint(); } else if (n === 'op') { f.op = e.target.value; paint(); } else if (e.target.type === 'checkbox') { f.vals = $$('.checks input:checked', body).map(x => x.value); } });
      body.addEventListener('input', e => { if (e.target.name === 'v' || e.target.name === 'v2') f[e.target.name] = e.target.value; });
      PP.modal({ title: idx != null ? 'Edit filter' : 'Add filter', icon: 'filter', size: 'md', body, actions: [...(idx != null ? [{ label: 'Remove', kind: 'danger-ghost', fn: () => { v.filters.splice(idx, 1); this.save(); this.refresh(); } }] : []), { label: 'Cancel' }, { label: 'Apply filter', kind: 'primary', fn: () => {
        if (f.op === 'in' && !(f.vals || []).length) { PP.toast('Pick at least one value'); return false; }
        if (!['empty', 'filled', 'in'].includes(f.op) && (f.v === '' || f.v == null)) { PP.toast('Enter a value'); return false; }
        if (idx != null) v.filters[idx] = f; else v.filters.push(f); this.shown = 60; this.save(); this.refresh(); Feel.go('done');
      } }] });
    },
    rulesBox() {
      const ds = this.ds; const rules = this.rules();
      const body = h('<div class="rules"></div>');
      const paint = () => {
        body.innerHTML = `<p class="m-text">Colour rows or cells automatically when a condition is true. Your own highlights always win.</p>
        ${rules.length ? '' : '<div class="empty sm">' + ic('palette') + '<p>No rules yet</p></div>'}
        <ol class="rulelist">${rules.map((r, i) => { const c = ds.cols[r.c] || ds.cols[0]; const ops = opsFor(c); return `<li data-i="${i}"><select class="inp" data-k="c">${ds.cols.map(x => `<option value="${x.i}" ${x.i === r.c ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><select class="inp" data-k="op">${ops.filter(o => o[0] !== 'in').map(([k, l]) => `<option value="${k}" ${k === r.op ? 'selected' : ''}>${l}</option>`).join('')}</select>${['empty', 'filled'].includes(r.op) ? '' : `<input class="inp" data-k="v" value="${esc(r.v || '')}" placeholder="value" ${isNum(c.type) ? 'type="number" step="any"' : isTime(c.type) && r.op !== 'last' ? 'type="date"' : ''}>`}${r.op === 'btw' ? `<input class="inp" data-k="v2" value="${esc(r.v2 || '')}" ${isNum(c.type) ? 'type="number"' : 'type="date"'}>` : ''}
          <div class="seg sm"><button data-k="scope" data-v="row" class="${r.scope !== 'cell' ? 'on' : ''}">Row</button><button data-k="scope" data-v="cell" class="${r.scope === 'cell' ? 'on' : ''}">Cell</button></div>
          <div class="hl-pick inline">${HL.map(([cc]) => `<button class="hlb hl-${cc} ${r.color === cc ? 'on' : ''}" data-k="color" data-v="${cc}" aria-label="${cc}"></button>`).join('')}</div><button class="ibtn" data-rm aria-label="Delete rule">${ic('trash')}</button></li>`; }).join('')}</ol>
        <button class="btn ghost sm" data-add>${ic('plus')}Add rule</button>`;
      };
      paint();
      const upd = () => { this.save(); this.refresh(true); };
      body.addEventListener('change', e => { const li = e.target.closest('li'); if (!li) return; const r = rules[+li.dataset.i]; const k = e.target.dataset.k; r[k] = k === 'c' ? +e.target.value : e.target.value; if (k === 'c') { r.op = opsFor(ds.cols[r.c])[0][0]; r.v = ''; } if (k === 'c' || k === 'op') paint(); upd(); });
      body.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.add != null) { const c = ds.cats[0] || ds.cols[0]; rules.push({ c: c.i, op: c.type === 'category' ? 'eq' : opsFor(c)[0][0], v: c.prof.top[0] ? c.prof.top[0][0] : '', color: 'green', scope: 'row' }); paint(); upd(); return; } const li = t.closest('li'); if (!li) return; const r = rules[+li.dataset.i]; if (t.dataset.rm != null) rules.splice(+li.dataset.i, 1); else if (t.dataset.k) r[t.dataset.k] = t.dataset.v; paint(); upd(); });
      PP.modal({ title: 'Colour rules', icon: 'palette', size: 'lg', body, actions: [{ label: 'Done', kind: 'primary' }] });
    },
    viewsMenu(btn) {
      const v = this.vs();
      const snap = () => JSON.parse(JSON.stringify({ order: v.order, hidden: v.hidden, widths: v.widths, sort: v.sort, filters: v.filters, search: v.search, quick: v.quick }));
      PP.menu(btn, [
        { head: 'Saved views' },
        ...(v.saved.length ? v.saved.map((s, i) => ({ label: s.name, icon: 'layers', fn: () => { Object.assign(v, JSON.parse(JSON.stringify(s.state))); this.save(); this.refresh(); PP.toast('Showing ' + s.name, { icon: 'layers' }); } })) : [{ label: 'No saved views yet', icon: 'info', disabled: true }]),
        '-',
        { label: 'Save current view…', icon: 'save', fn: async () => { const n = await PP.promptBox('Save view', 'Name', 'My view', { icon: 'layers', ok: 'Save view' }); if (n && n.trim()) { v.saved = v.saved.filter(x => x.name !== n.trim()); v.saved.push({ name: n.trim(), state: snap() }); this.save(); PP.toast('View saved', { icon: 'check' }); } } },
        v.saved.length ? { label: 'Delete a view…', icon: 'trash', danger: true, fn: () => PP.menu(btn, v.saved.map((s, i) => ({ label: 'Delete ' + s.name, icon: 'trash', danger: true, fn: () => { v.saved.splice(i, 1); this.save(); } }))) } : null,
        { label: 'Reset to default view', icon: 'refresh', fn: () => { Object.assign(v, { order: null, hidden: [], widths: {}, sort: [], filters: [], search: '', quick: '' }); this.save(); this.mount(this.root, this.ds); } },
      ]);
    },
    drawer(k) {
      const ds = this.ds; let idx = this.rows.findIndex(r => r.k === k); let row = ds.byKey.get(k); if (!row) return;
      const body = h('<div class="drw"></div>');
      const paint = () => {
        const a = this.ann()[row.k] || {}; const fresh = this.fresh()[row.k];
        body.innerHTML = `<div class="drw-top">${row.t ? `<span class="pill">${ic('clock')}${F.dt(row.t)} · ${F.ago(row.t)}</span>` : ''}${fresh ? '<span class="new-pill">New</span>' : ''}<span class="pill soft">Row ${row.i + 2} in sheet</span></div>
          <div class="drw-acts">
            <div class="hl-pick inline">${HL.map(([c, l]) => `<button class="hlb hl-${c} ${a.h === c ? 'on' : ''}" data-h="${c}" aria-label="${l}"></button>`).join('')}</div>
            <button class="btn ghost sm ${a.s ? 'on' : ''}" data-m="s">${ic('strike')}${a.s ? 'Struck' : 'Strike'}</button>
            <button class="btn ghost sm ${a.f ? 'on' : ''}" data-m="f">${ic('flag')}${a.f ? 'Flagged' : 'Flag'}</button>
            <button class="btn ghost sm ${a.x ? 'on' : ''}" data-m="x">${ic(a.x ? 'eye' : 'eyeOff')}${a.x ? 'Hidden' : 'Hide'}</button>
          </div>
          <dl class="fields ${a.s ? 'st' : ''}">${ds.cols.map(c => `<div class="fd ${(a.c && a.c[c.i]) ? 'chl-' + a.c[c.i] : ''}"><dt>${ic(PP.Data.TYPE_ICON[c.type] || 'text', 'tyi')}${esc(c.name)}</dt><dd>${row.v[c.i] === '' ? '<span class="blank">Empty</span>' : this.cell(row, c)}${row.v[c.i] ? `<button class="ibtn xs" data-copy="${c.i}" aria-label="Copy ${esc(c.name)}">${ic('copy')}</button>` : ''}</dd></div>`).join('')}</dl>
          <div class="drw-note"><label class="fld"><span>${ic('note')} Note ${PP.App.can('notes') ? '' : `<em class="pro-tag">${ic('crown')}Premium</em>`}</span><textarea class="inp" rows="3" placeholder="${PP.App.can('notes') ? 'Add a private note for this entry' : 'Unlock premium to add notes'}" ${PP.App.can('notes') ? '' : 'readonly'}>${esc(a.n || '')}</textarea></label></div>`;
        m.el.querySelector('h2').textContent = row.v[(ds.cols.find(c => c.type === 'text' && /name/i.test(c.name)) || ds.cols.find(c => c.type === 'text') || ds.cols[0]).i] || 'Entry';
        const nav = m.el.querySelector('.drw-nav'); if (nav) { nav.querySelector('[data-nav="-1"]').disabled = idx <= 0; nav.querySelector('[data-nav="1"]').disabled = idx < 0 || idx >= this.rows.length - 1; nav.querySelector('span').textContent = idx >= 0 ? `${F.num(idx + 1)} of ${F.num(this.rows.length)}` : ''; }
      };
      const m = PP.modal({ title: 'Entry', icon: 'user', cls: 'drawer', body, actions: [] });
      const nav = h(`<div class="drw-nav"><button class="ibtn" data-nav="-1" aria-label="Previous">${ic('up')}</button><span></span><button class="ibtn" data-nav="1" aria-label="Next">${ic('down')}</button></div>`);
      m.el.querySelector('.m-head').insertBefore(nav, m.el.querySelector('.m-x'));
      nav.addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (!b) return; idx = PP.clamp(idx + +b.dataset.nav, 0, this.rows.length - 1); row = this.rows[idx]; paint(); });
      const keyNav = e => { if (!m.el.isConnected) return document.removeEventListener('keydown', keyNav); if (e.target.matches('textarea,input')) return; if (e.key === 'ArrowDown' || e.key === 'j') nav.querySelector('[data-nav="1"]').click(); if (e.key === 'ArrowUp' || e.key === 'k') nav.querySelector('[data-nav="-1"]').click(); };
      document.addEventListener('keydown', keyNav);
      body.addEventListener('click', e => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.copy) return PP.copyText(row.v[+t.dataset.copy]);
        if (t.dataset.h) { this.mark([row.k], o => { if (o.h === t.dataset.h) delete o.h; else o.h = t.dataset.h; }); paint(); }
        if (t.dataset.m) { const f = t.dataset.m; this.mark([row.k], o => { if (o[f]) delete o[f]; else o[f] = 1; }); paint(); }
      });
      body.addEventListener('change', e => { if (e.target.tagName === 'TEXTAREA' && PP.App.can('notes')) { const v = e.target.value.trim(); this.mark([row.k], o => { if (v) o.n = v.slice(0, 2000); else delete o.n; }); PP.toast('Note saved', { icon: 'note' }); } });
      body.addEventListener('focusin', e => { if (e.target.tagName === 'TEXTAREA' && !PP.App.can('notes')) { e.target.blur(); PP.App.need('notes').then(ok => ok && paint()); } });
      paint();
    },
    focusSearch() { const i = this.root && $('.search input', this.root); if (i) { i.focus(); i.select(); } },
  };
  PP.Table = T; PP.Table.HL = HL; PP.Table.test = test;
})();

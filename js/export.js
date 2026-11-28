/* Pulse Pulse · export.js — images, PDFs, Word, spreadsheets, folder saving and backups */
(function () {
  'use strict';
  const PP = window.PP; const { $, $$, esc, h, ic, F, D, IDB, toast } = PP;
  const LIB = { canvas: 'vendor/html2canvas.min.js', pdf: 'vendor/jspdf.umd.min.js', xlsx: 'vendor/xlsx.full.min.js', docx: 'vendor/docx.iife.min.js', chart: 'vendor/chart.umd.js' };
  const need = k => PP.loadScript(LIB[k]);
  const user = () => (PP.S.session && PP.S.session.u) || 'guest';

  /* ---------- where files go ---------- */
  const Folder = {
    _h: null,
    supported: () => !!window.showDirectoryPicker,
    async handle() { if (this._h) return this._h; this._h = await IDB.get('folder:' + user()); return this._h; },
    async name() { const hd = await this.handle(); return hd ? hd.name : null; },
    async pick() {
      if (!this.supported()) { toast(`${D.name} can't save into a chosen folder from the browser. Files will download or open the share sheet instead.`, { icon: 'info', ms: 6000 }); return null; }
      try { const hd = await window.showDirectoryPicker({ id: 'pulsepulse', mode: 'readwrite' }); this._h = hd; await IDB.set('folder:' + user(), hd); toast(`Saving to “${esc(hd.name)}”`, { icon: 'folder' }); PP.Feel.go('done'); return hd; }
      catch (e) { if (e.name !== 'AbortError') toast('That folder could not be used: ' + esc(e.message), { icon: 'alert' }); return null; }
    },
    async perm(hd, ask) {
      try { const o = { mode: 'readwrite' }; if ((await hd.queryPermission(o)) === 'granted') return true; if (!ask) return false; return (await hd.requestPermission(o)) === 'granted'; } catch (e) { return false; }
    },
    async write(hd, name, blob) { const fh = await hd.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(blob); await w.close(); },
    async forget() { this._h = null; await IDB.del('folder:' + user()); toast('Folder disconnected', { icon: 'folder' }); },
  };
  const TYPES = { png: ['image/png', 'PNG image'], pdf: ['application/pdf', 'PDF document'], docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word document'], csv: ['text/csv', 'CSV file'], xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel workbook'], json: ['application/json', 'JSON file'] };
  /** Folder (if connected) → "Save as" picker → share sheet (iPhone/iPad) → plain download. */
  async function saveFile(blob, name, o = {}) {
    const ext = name.split('.').pop().toLowerCase();
    if (PP.App.can('folderSave')) {
      const hd = await Folder.handle();
      if (hd && await Folder.perm(hd, !o.silent)) {
        try { await Folder.write(hd, name, blob); if (!o.silent) toast(`Saved to ${esc(hd.name)} · ${esc(name)}`, { icon: 'folder' }); return 'folder'; }
        catch (e) { if (o.silent) return false; toast('Saving to the folder failed, choose where instead', { icon: 'alert' }); }
      }
    }
    if (o.silent) return false;
    if (window.showSaveFilePicker && !D.ios) {
      try {
        const t = TYPES[ext]; const fh = await window.showSaveFilePicker({ suggestedName: name, types: t ? [{ description: t[1], accept: { [t[0]]: ['.' + ext] } }] : undefined });
        const w = await fh.createWritable(); await w.write(blob); await w.close(); toast('Saved ' + esc(fh.name || name), { icon: 'check' }); PP.Feel.go('done'); return 'picker';
      } catch (e) { if (e.name === 'AbortError') return false; /* gesture expired or blocked → fall through */ }
    }
    if (D.ios && navigator.canShare) {
      try { const file = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'share'; } } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000); toast('Downloaded ' + esc(name), { icon: 'download' }); PP.Feel.go('done'); return 'download';
  }
  const fname = (base, ext) => PP.safeName(`${PP.S.cfg.BRAND.appName} - ${base} - ${PP.stamp()}`) + '.' + ext;

  /* ---------- capture ---------- */
  async function capture(el, o = {}) {
    await need('canvas');
    const r = el.getBoundingClientRect(); const w = Math.max(1, el.scrollWidth || r.width), hgt = Math.max(1, el.scrollHeight || r.height);
    const want = o.scale || 3; const maxArea = D.ios ? 15e6 : 110e6; const maxDim = 16000;
    const scale = Math.max(1, Math.min(want, Math.sqrt(maxArea / (w * hgt)), maxDim / w, maxDim / hgt));
    document.documentElement.classList.add('exporting');
    try {
      return await window.html2canvas(el, { scale, backgroundColor: PP.cssVar('--bg') || '#fff', useCORS: true, logging: false, windowWidth: Math.max(document.documentElement.clientWidth, w), width: w, height: hgt,
        onclone: doc => { doc.documentElement.classList.add('exporting'); $$('[data-noexport]', doc).forEach(x => x.remove()); } });
    } finally { document.documentElement.classList.remove('exporting'); }
  }
  const toBlob = (cv, type = 'image/png', q) => new Promise(res => cv.toBlob(b => res(b), type, q));
  async function busy(label, fn) {
    const t = toast(`<span class="spin"></span>${esc(label)}…`, { ms: 120000 });
    try { return await fn(); } catch (e) { console.error(e); toast('Export failed: ' + esc(e.message || e), { icon: 'alert', tone: 'bad', ms: 6000 }); PP.Feel.go('error'); } finally { t(); }
  }
  async function png(el, base) { return busy('Making HD image', async () => { const cv = await capture(el); return saveFile(await toBlob(cv), fname(base, 'png')); }); }
  async function pdfFrom(canvases, base, o = {}) {
    await need('pdf'); const { jsPDF } = window.jspdf;
    const land = o.landscape != null ? o.landscape : canvases[0].width > canvases[0].height * 1.15;
    const doc = new jsPDF({ orientation: land ? 'l' : 'p', unit: 'pt', format: 'a4', compress: true });
    const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), m = 28, top = 40, bot = 30; let page = 0;
    const brand = PP.S.cfg.BRAND;
    const head = () => { doc.setFontSize(9); doc.setTextColor(120); doc.text(`${brand.appName} · ${base}`.replace(/[^\x20-\x7E·–]/g, ''), m, 24); doc.text(new Date().toLocaleString('en-GB'), pw - m, 24, { align: 'right' }); };
    for (const cv of canvases) {
      const iw = pw - 2 * m; const scale = iw / cv.width; const sliceH = Math.floor((ph - top - bot) / scale);
      for (let y = 0; y < cv.height; y += sliceH) {
        if (page++) doc.addPage(); head();
        const hh = Math.min(sliceH, cv.height - y); const part = document.createElement('canvas'); part.width = cv.width; part.height = hh;
        part.getContext('2d').drawImage(cv, 0, y, cv.width, hh, 0, 0, cv.width, hh);
        doc.addImage(part.toDataURL('image/jpeg', o.q || .9), 'JPEG', m, top, iw, hh * scale, undefined, 'FAST');
        doc.setFontSize(8); doc.text(String(page), pw / 2, ph - 14, { align: 'center' });
      }
    }
    return doc.output('blob');
  }
  async function pdf(el, base) { return busy('Making PDF', async () => { const cv = await capture(el, { scale: 2.4 }); return saveFile(await pdfFrom([cv], base), fname(base, 'pdf')); }); }

  /* ---------- Word (.docx) ---------- */
  const dataUrlBytes = u => { const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  /** blocks: [{h1|h2|p|bullets|kpis|table|img}] */
  async function docx(blocks, base) {
    await need('docx'); const X = window.docx;
    const kids = [];
    const P = (t, o = {}) => new X.Paragraph({ children: [new X.TextRun({ text: String(t), bold: o.bold, size: o.size, color: o.color })], spacing: { after: o.after ?? 120 }, heading: o.heading, alignment: o.align });
    const cellP = (t, bold, shade) => new X.TableCell({ children: [new X.Paragraph({ children: [new X.TextRun({ text: String(t == null ? '' : t), bold, size: 18 })] })], shading: shade ? { type: X.ShadingType.CLEAR, color: 'auto', fill: shade } : undefined, margins: { top: 60, bottom: 60, left: 90, right: 90 } });
    const table = (head, rows) => new X.Table({ width: { size: 100, type: X.WidthType.PERCENTAGE }, rows: [new X.TableRow({ tableHeader: true, children: head.map(c => cellP(c, true, 'EEF0F3')) }), ...rows.map(r => new X.TableRow({ children: r.map(c => cellP(c)) }))] });
    for (const b of blocks) {
      if (b.h1) kids.push(P(b.h1, { heading: X.HeadingLevel.TITLE, after: 80 }));
      if (b.sub) kids.push(P(b.sub, { color: '5D6573', after: 240 }));
      if (b.h2) kids.push(P(b.h2, { heading: X.HeadingLevel.HEADING_2, after: 120 }));
      if (b.p) kids.push(P(b.p));
      if (b.bullets) b.bullets.forEach(t => kids.push(new X.Paragraph({ children: [new X.TextRun(t)], bullet: { level: 0 }, spacing: { after: 80 } })));
      if (b.table) { kids.push(table(b.table.head, b.table.rows)); kids.push(P('', { after: 200 })); }
      if (b.img) { const w = 600, hh = Math.round(w * b.img.h / b.img.w); kids.push(new X.Paragraph({ children: [new X.ImageRun({ type: 'png', data: dataUrlBytes(b.img.src), transformation: { width: w, height: Math.min(hh, 860) } })], spacing: { after: 200 } })); }
    }
    const brand = PP.S.cfg.BRAND;
    const doc = new X.Document({ creator: brand.company || brand.appName, title: base, styles: { default: { document: { run: { font: 'Calibri', size: 21 } } } },
      sections: [{ properties: { page: { margin: { top: 900, bottom: 900, left: 900, right: 900 } } }, footers: { default: new X.Footer({ children: [new X.Paragraph({ alignment: X.AlignmentType.CENTER, children: [new X.TextRun({ text: `${brand.appName}${brand.madeBy && brand.madeBy.show ? ' · ' + brand.madeBy.text : ''}`, size: 16, color: '8A919C' })] })] }) }, children: kids }] });
    return X.Packer.toBlob(doc);
  }
  async function docxOfElement(el, base) {
    return busy('Making Word document', async () => {
      const cv = await capture(el, { scale: 2 }); const sliceH = Math.round(cv.width * 1.3); const imgs = [];
      for (let y = 0; y < cv.height; y += sliceH) { const hh = Math.min(sliceH, cv.height - y); const p = document.createElement('canvas'); p.width = cv.width; p.height = hh; p.getContext('2d').drawImage(cv, 0, y, cv.width, hh, 0, 0, cv.width, hh); imgs.push({ src: p.toDataURL('image/png'), w: p.width, h: hh }); }
      const blob = await docx([{ h1: base, sub: `${PP.S.cfg.BRAND.appName} · ${new Date().toLocaleString(F.locale)}` }, ...imgs.map(img => ({ img }))], base);
      return saveFile(blob, fname(base, 'docx'));
    });
  }

  /* ---------- data files ---------- */
  // guard against spreadsheet formula injection, but keep phone numbers (+91…) and negatives (-5) as they are
  const risky = s => /^[=@\t\r]/.test(s) || /^[+\-][^\d\s.]/.test(s);
  const csvCell = v => { const s = String(v == null ? '' : v); const r = risky(s); return /[",\n\r]/.test(s) || r ? '"' + (r ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
  function csv(rows, cols) { return '\uFEFF' + [cols.map(c => csvCell(c.name)).join(','), ...rows.map(r => cols.map(c => csvCell(r.v[c.i])).join(','))].join('\r\n'); }
  async function xlsx(rows, cols, name, marks) {
    await need('xlsx'); const X = window.XLSX;
    const aoa = [cols.map(c => c.name).concat(marks ? ['Marks', 'Note'] : []), ...rows.map(r => { const a = (PP.Table.ann()[r.k]) || {}; return cols.map(c => PP.Data.isNumType(c.type) && r.p[c.i] != null ? r.p[c.i] : r.v[c.i]).concat(marks ? [[a.s && 'Struck', a.h && 'Highlight ' + a.h, a.f && 'Flagged'].filter(Boolean).join(', '), a.n || ''] : []); })];
    const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = aoa[0].map((_, i) => ({ wch: Math.min(40, Math.max(10, ...aoa.slice(0, 200).map(r => String(r[i] ?? '').length))) }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, PP.safeName(name).slice(0, 30) || 'Data');
    return new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: TYPES.xlsx[0] });
  }
  async function tablePdf(rows, cols, ds) {
    return busy('Making table PDF', async () => {
      const max = 1500; const list = rows.slice(0, max); const per = 32; const canvases = [];
      const host = h(`<div class="print-host" aria-hidden="true"></div>`); document.body.appendChild(host);
      try {
        for (let i = 0; i < list.length || i === 0; i += per) {
          host.innerHTML = `<div class="print-sheet"><h3>${esc(ds.name)} <small>${F.num(rows.length)} entries${rows.length > max ? ` (first ${F.num(max)})` : ''} · rows ${F.num(i + 1)}–${F.num(Math.min(i + per, list.length))}</small></h3><table><thead><tr>${cols.map(c => `<th>${esc(c.name)}</th>`).join('')}</tr></thead><tbody>${list.slice(i, i + per).map(r => { const a = PP.Table.ann()[r.k] || {}; return `<tr class="${a.s ? 'st' : ''} ${a.h ? 'hl-' + a.h : ''}">${cols.map(c => `<td>${esc(r.v[c.i]).slice(0, 120)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
          canvases.push(await capture(host.firstElementChild, { scale: 1.6 }));
          if (!list.length) break;
        }
        return saveFile(await pdfFrom(canvases, ds.name, { landscape: true, q: .78 }), fname(ds.name, 'pdf'));
      } finally { host.remove(); }
    });
  }
  function dataMenu(anchor, rows, cols, ds) {
    const base = ds.name + (rows.length !== ds.rows.length ? ' (filtered)' : '');
    PP.menu(anchor, [
      { head: `Export ${F.plural(rows.length, 'entry', 'entries')}` },
      PP.App.can('exportCsv') ? { label: 'CSV (opens in any spreadsheet)', icon: 'sheet', fn: () => saveFile(new Blob([csv(rows, cols)], { type: 'text/csv;charset=utf-8' }), fname(base, 'csv')) } : null,
      { label: 'Excel workbook with marks', icon: 'sheet', badge: !PP.App.can('exportXlsx'), fn: async () => { if (!(await PP.App.need('exportXlsx'))) return; busy('Making Excel file', async () => saveFile(await xlsx(rows, cols, ds.name, true), fname(base, 'xlsx'))); } },
      { label: 'PDF table', icon: 'pdf', badge: !PP.App.can('exportPdf'), fn: async () => { if (await PP.App.need('exportPdf')) tablePdf(rows, cols, ds); } },
      PP.App.can('exportCsv') ? { label: 'JSON', icon: 'hash', fn: () => saveFile(new Blob([JSON.stringify(rows.map(r => Object.fromEntries(cols.map(c => [c.name, r.v[c.i]]))), null, 2)], { type: 'application/json' }), fname(base, 'json')) } : null,
      '-',
      { label: 'Copy as table', icon: 'copy', fn: () => PP.copyText([cols.map(c => c.name).join('\t'), ...rows.slice(0, 5000).map(r => cols.map(c => r.v[c.i]).join('\t'))].join('\n')) },
    ]);
  }
  function pageMenu(anchor, el, base) {
    PP.menu(anchor, [
      { head: 'Export this page' },
      { label: 'HD image (PNG)', icon: 'image', badge: !PP.App.can('exportImage'), fn: async () => { if (await PP.App.need('exportImage')) png(el, base); } },
      { label: 'PDF', icon: 'pdf', badge: !PP.App.can('exportPdf'), fn: async () => { if (await PP.App.need('exportPdf')) pdf(el, base); } },
      { label: 'Word document', icon: 'doc', badge: !PP.App.can('exportDoc'), fn: async () => { if (await PP.App.need('exportDoc')) docxOfElement(el, base); } },
      '-',
      { label: 'Print', icon: 'print', fn: () => window.print() },
    ]);
  }

  /* ---------- workspace (your customisations) ---------- */
  function snapshot() { return { app: 'pulse-pulse', kind: 'workspace', v: 1, user: user(), savedAt: new Date().toISOString(), version: PP.S.cfg.VERSION, settings: PP.S.settings, ws: PP.S.ws }; }
  async function exportWS() { if (!(await PP.App.need('workspaceFiles'))) return; return saveFile(new Blob([JSON.stringify(snapshot(), null, 1)], { type: 'application/json' }), fname('workspace', 'json')); }
  function pickFile(accept) { return new Promise(res => { const i = h(`<input type="file" accept="${accept}" hidden>`); document.body.appendChild(i); i.onchange = () => { res(i.files[0] || null); i.remove(); }; window.addEventListener('focus', () => setTimeout(() => { if (i.isConnected && !i.files.length) { res(null); i.remove(); } }, 1200), { once: true }); i.click(); }); }
  async function importWS(file) {
    if (!(await PP.App.need('workspaceFiles'))) return;
    file = file || await pickFile('application/json,.json'); if (!file) return;
    let j; try { j = JSON.parse(await file.text()); } catch (e) { return toast('That file is not a workspace export', { icon: 'alert' }); }
    if (!j || j.app !== 'pulse-pulse' || !j.ws) return toast('That file is not a Pulse Pulse workspace', { icon: 'alert' });
    const m = PP.modal({ title: 'Import workspace', icon: 'upload', size: 'sm', sub: `Saved ${F.dt(Date.parse(j.savedAt))}${j.user ? ' by ' + esc(j.user) : ''}`, body: `<p class="m-text">Bring in the charts, marks, notes, filters, colour rules and settings from this file. Your Google Sheet is not touched.</p>`, actions: [
      { label: 'Cancel' },
      { label: 'Merge', fn: () => apply('merge') },
      { label: 'Replace mine', kind: 'primary', fn: () => apply('replace') }] });
    function apply(mode) {
      const S = PP.S;
      if (mode === 'replace') { S.ws = Object.assign(PP.App.blankWS(), j.ws); }
      else { for (const k of ['ann', 'views', 'charts', 'rules']) { S.ws[k] = S.ws[k] || {}; for (const sid in (j.ws[k] || {})) { if (k === 'ann') S.ws.ann[sid] = Object.assign({}, S.ws.ann[sid], j.ws.ann[sid]); else if (k === 'charts') { const have = new Set((S.ws.charts[sid] || []).map(c => c.id)); S.ws.charts[sid] = (S.ws.charts[sid] || []).concat((j.ws.charts[sid] || []).filter(c => !have.has(c.id))); } else S.ws[k][sid] = j.ws[k][sid]; } } }
      if (j.settings) Object.assign(S.settings, j.settings);
      PP.App.save(); PP.App.applySettings(); PP.App.render(); toast('Workspace imported', { icon: 'check' }); PP.Feel.go('done');
    }
    return m;
  }
  const Auto = {
    timer: null, hours: () => +PP.S.cfg.AUTOSAVE_HOURS || 0,
    start() { clearInterval(this.timer); if (!this.hours()) return; this.timer = setInterval(() => this.tick(), 5 * 60e3); setTimeout(() => this.tick(), 20e3); },
    async tick(force) {
      if (!PP.S.session || (!force && PP.S.settings.autosave === false)) return;
      const last = PP.LS.get('autosave:' + user(), 0); if (!force && Date.now() - last < this.hours() * 36e5) return;
      const snap = snapshot(); const list = (await IDB.get('backups:' + user())) || []; list.unshift({ at: Date.now(), snap }); await IDB.set('backups:' + user(), list.slice(0, 5));
      let where = 'device';
      if (PP.App.can('folderSave')) { const r = await saveFile(new Blob([JSON.stringify(snap, null, 1)], { type: 'application/json' }), PP.safeName(PP.S.cfg.BRAND.appName + ' workspace') + '.json', { silent: true }); if (r === 'folder') where = 'folder'; else if (await Folder.handle()) PP.App.flagFolder(); }
      PP.LS.set('autosave:' + user(), Date.now()); PP.LS.set('autosaveWhere:' + user(), where);
      if (force) toast(where === 'folder' ? 'Backed up to your folder' : 'Backed up on this device', { icon: 'save' });
    },
    async restoreList() { return (await IDB.get('backups:' + user())) || []; },
  };

  /* ---------- open a local data file (CSV / Excel / JSON) ---------- */
  async function openDataFile() {
    if (!(await PP.App.need('localFiles'))) return;
    const f = await pickFile('.csv,.tsv,.xlsx,.xls,.json,text/csv,application/json'); if (!f) return;
    return busy('Reading ' + f.name, async () => {
      let table; const ext = f.name.split('.').pop().toLowerCase();
      if (ext === 'xlsx' || ext === 'xls') { await need('xlsx'); const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true }); table = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }); }
      else if (ext === 'json') table = PP.Data.fromJSON(JSON.parse(await f.text()));
      else if (ext === 'tsv') table = (await f.text()).split(/\r?\n/).map(l => l.split('\t'));
      else table = PP.Data.parseCSV(await f.text());
      if (!table || table.length < 1) throw new Error('The file is empty');
      const id = 'local-' + PP.uid(''); await IDB.set('local:' + id, table);
      PP.App.addLocalSource({ id, name: f.name.replace(/\.[^.]+$/, ''), type: 'local' });
      toast(`Opened ${esc(f.name)} · ${F.plural(table.length - 1, 'row')}`, { icon: 'check' });
    });
  }

  PP.Export = { saveFile, capture, png, pdf, pdfFrom, docx, docxOfElement, csv, xlsx, tablePdf, dataMenu, pageMenu, Folder, snapshot, exportWS, importWS, Auto, openDataFile, need, fname, busy, toBlob };
})();

/**
 * Pulse Pulse · Apps Script bridge (optional, best for private sheets)
 * ------------------------------------------------------------------
 * Your sheet stays PRIVATE. This script reads it as you and hands the rows
 * to the dashboard only when the right token is sent. It never edits the sheet.
 *
 * Setup (5 minutes):
 *  1. Open your Google Sheet → Extensions → Apps Script.
 *  2. Delete what's there, paste this whole file, change TOKEN below to a long random text.
 *  3. Deploy → New deployment → type "Web app".
 *       Execute as: Me        Who has access: Anyone
 *  4. Authorise, then copy the Web app URL (ends with /exec).
 *  5. In setup.html, paste that URL as the sheet link and the TOKEN in the token box.
 *  After editing this script later: Deploy → Manage deployments → Edit → Version: New version.
 */
const TOKEN = 'change-me-to-a-long-random-text-1234567890';
const SHEET_ID = ''; // leave empty when this script was opened from the sheet itself

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (TOKEN && p.token !== TOKEN) return json_({ ok: false, code: 'TOKEN', error: 'Wrong or missing token' });
  try {
    const cache = CacheService.getScriptCache();
    const key = 'pp:' + (p.sheet || '');
    const hit = cache.get(key);
    if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);

    const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
    const sh = p.sheet ? ss.getSheetByName(p.sheet) : ss.getSheets()[0];
    if (!sh) return json_({ ok: false, code: 'NOSHEET', error: 'No tab called ' + p.sheet });

    const tz = ss.getSpreadsheetTimeZone();
    const values = sh.getDataRange().getValues().map(r => r.map(v =>
      v instanceof Date ? Utilities.formatDate(v, tz, "yyyy-MM-dd'T'HH:mm:ss") : v));
    const body = JSON.stringify({ ok: true, sheet: sh.getName(), headers: values[0] || [], rows: values.slice(1), updated: new Date().toISOString() });
    if (body.length < 90000) cache.put(key, body, 20); // 20-second cache keeps Google quotas low with many viewers
    return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return json_({ ok: false, code: 'SCRIPT', error: String(err) });
  }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

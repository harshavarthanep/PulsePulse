# Pulse Pulse — live Google Sheet dashboard

**By H24 Creationz.** A read-only, live control panel for everything a website or form saves into Google Sheets.
It's a 100% free static site on GitHub Pages and installs as an app on every device.

---

## 1. Put it online (10 minutes)

1. Create a new GitHub repo (for example `pulsepulse`, or one repo per client).
2. Upload **everything in this folder** except `setup.html` (keep that one for yourself).
3. Repo → **Settings → Pages** → Source: *Deploy from a branch* → `main` / root → Save.
4. Open `https://YOUR-NAME.github.io/pulsepulse/` and sign in with a demo account:

| Username | Password | What you get |
|---|---|---|
| `demo` | `demo1234` | Basic |
| `demo` | `premium1234` | Premium (this account's premium password) |
| `admin` | `h24admin2026` | Premium |
| any account → "Unlock premium" | `unlock2026` | Premium for that session |

> **Delete the demo accounts and change `PREMIUM_UNLOCK` before you give a link to a client.**

---

## 2. Add a client

1. Open `setup.html` (open it locally at `http://localhost`, or on your own Pages site — it never sends anything anywhere).
2. Fill in the username, the name shown in the app, and a **basic** password and/or a **premium** password.
3. Paste the Google Sheet link, then press **Test link** to confirm it reads.
4. Press **Create account**, copy the line, and paste it inside `ACCOUNTS: [ … ]` in `config.js`.
5. Upload `config.js`. That's the only file that changes.

Logging in with the **premium password** unlocks everything straight away.
A basic user can also tap any crown 👑 feature and enter the premium password.

---

## 3. Connecting a Google Sheet — three ways

| Way | Sheet stays private? | How fast new rows appear | Steps |
|---|---|---|---|
| **Apps Script link** (recommended for client data) | ✅ yes | ~20 seconds | Follow the comments in `apps-script/Code.gs`, deploy as a Web app, then paste the `/exec` link and the token in setup.html |
| Normal sheet link | ❌ anyone with the link can view | near-live | Share → General access → *Anyone with the link · Viewer*, then paste the address-bar link |
| Publish to web | ❌ public | ~5 minutes (Google's delay) | File → Share → Publish to web → choose the tab → CSV |

Multiple sheets or tabs per account are fine. Use **Add another sheet** in setup.html, and the app shows a sheet switcher.
The dashboard **only reads**. Strikes, highlights, hidden rows, notes, charts and filters are saved on the viewer's device and in their backups, never in the sheet.

---

## 4. Things you can change in `config.js`

- **Branding / white-label:** `BRAND.appName`, `company`, `tagline`, `logo`, `loaderText`, `madeBy` (text and link), `explore` (show/hide and default), and `accent` colour.
  - For another brand: set `logo.type: 'image'` and `logo.image: 'assets/brand/their-logo.png'`. Replace the PNGs in `icons/` and the names in `manifest.webmanifest`.
- **Password check every N hours:** `SECURITY.lockAfterHours` (default **12**, `0` = never).
- **Password-only login:** `SECURITY.askUsername: false`.
- **Defaults for every user:** the `DEFAULTS` block. For example, set `autoUpdate: true` so new entries appear automatically (default **off**), or change `checkMinutes`, `theme`, `currency` or `haptics`.
- **Who gets what:** the `FEATURES` block. Set each feature to `'basic'`, `'premium'` or `'off'`.
- **Backups:** `AUTOSAVE_HOURS` (default 3). **Basic chart limit:** `BASIC_CHART_LIMIT`.

---

## 5. Updating later

- Change only the files you need and upload just those.
- When you change anything other than `config.js`, also open `sw.js` and bump `VERSION` (e.g. `pp-1.0.1`). This makes every installed app pick up the update; users see a **"New version is ready · Reload"** toast.
- `config.js` always loads fresh, so new accounts work immediately.

---

## 6. What's inside

| Path | What it is |
|---|---|
| `index.html`, `app.css` | The app |
| `config.js` | **Your settings + accounts** |
| `js/vault.js` | Password encryption (PBKDF2 + AES-GCM) |
| `js/data.js` | Reads the sheet, detects column types, spots new rows |
| `js/analytics.js` | Trends, forecasts, patterns, comparisons |
| `js/charts.js`, `js/table.js`, `js/pages.js` | Charts, data grid, pages |
| `js/export.js` | PNG / PDF / Word / Excel / CSV, folder saving, backups |
| `js/app.js` | Sign-in, loader, live updates, settings, tour, install |
| `vendor/` | Chart.js, jsPDF, html2canvas, SheetJS, docx (stored locally, so no third-party servers are needed) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app + offline |
| `setup.html` | Owner tool (keep private) |
| `apps-script/Code.gs` | Private-sheet bridge |

---

## 7. Honest notes

- **Security level:** passwords are never stored in the code. Each account and its sheet link are encrypted, and a wrong password simply can't decrypt them. Even so, on any free static site the check runs in the browser, so treat it as a strong lock on the door, not a bank vault. For sensitive client data, use the **Apps Script** option so the sheet itself stays private behind a token.
- **Saving into a folder** works in Chrome, Edge, Brave and Opera on computers. On iPhone/iPad, files open the share sheet; elsewhere they download, and the app asks each time.
- **Installing:** Chrome/Edge/Android show an **Install** button. On iPhone/iPad use Safari → Share → *Add to Home Screen*. On Mac Safari use File → *Add to Dock*. Firefox on computers can't install web apps, but works fine in the browser.
- **Background checks:** phones pause web apps in the background. Pulse Pulse catches up the moment it is opened again.
- **Predictions** are estimates from recent weekly rhythm, and the app says so.

Made by H24 Creationz · Think Different Be Different

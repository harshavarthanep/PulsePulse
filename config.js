/* =====================================================================
   Pulse Pulse · config.js — the ONLY file you normally edit.
   Change anything below, save, upload this one file to GitHub. Done.
   ===================================================================== */
window.PULSE_CONFIG = {
  VERSION: '1.0',

  /* ---------- Branding (white-label) ----------
     To brand it for another company: change the names, put their logo in assets/brand/
     and set logo.type to 'image' with logo.image pointing at it (a square PNG works best).
     Also replace the PNGs in icons/ and the names in manifest.webmanifest. */
  BRAND: {
    appName: 'Pulse Pulse',
    company: 'H24 Creationz',
    tagline: 'Everything your website collects, live from your Google Sheet.',
    logo: {
      type: 'layers',                       // 'layers' = H24 3D assembling logo · 'image' = any single logo
      layers: ['assets/brand/layer-paper.webp', 'assets/brand/layer-frame.webp', 'assets/brand/layer-ink.webp', 'assets/brand/layer-fire.webp', 'assets/brand/layer-water.webp'],
      image: 'assets/brand/h24-logo.png',   // used for the small logo everywhere, and for the loader when type is 'image'
    },
    loaderText: ['Warming up', 'Opening your workspace', 'Reading your sheet', 'Finding patterns'],
    madeBy: { show: true, text: 'Made by H24 Creationz', url: 'https://harshavarthanep.github.io/h24creationz/' },
    explore: { available: true, defaultOn: true, text: 'Explore more products', url: 'https://harshavarthanep.github.io/products/' },
    accent: null,                           // e.g. '#0A84FF' to recolour buttons/links for a client. null = H24 blue
  },

  /* ---------- Security ---------- */
  SECURITY: {
    lockAfterHours: 12,   // asks for the password again after this many hours. 0 = never asks again
    askUsername: true,    // false = password only (it tries every account)
    maxAttempts: 5,       // wrong tries before a short wait
    cooldownSeconds: 30,
  },

  /* ---------- Data ---------- */
  DATA: { checkMinutes: 2, timeoutSeconds: 20 },
  AUTOSAVE_HOURS: 3,      // workspace backup interval. 0 = off
  BASIC_CHART_LIMIT: 4,   // charts a Basic user can keep on the board

  /* ---------- Defaults for every user (each person can change their own in Settings) ---------- */
  DEFAULTS: {
    theme: 'auto',            // 'light' (paper white) · 'dark' · 'auto'
    autoUpdate: false,        // true = new entries appear without pressing "Show"
    checkMinutes: 2,
    notifySound: true, appBadge: true, notifySystem: false, newBadgeHours: 24,
    haptics: true, tapSound: false, rollSound: false, motion: true,
    density: 'comfortable', wrap: false, rowNumbers: true, startPage: 'overview',
    currency: '₹', locale: 'en-IN', dateOrder: 'auto', weekStart: 1, excludeHidden: true,
    smart: true, salesSummary: true, predictions: true, anomalies: true,
    autosave: true, sidebarCollapsed: false,
  },

  /* ---------- Who gets what ----------
     'basic'   = everyone
     'premium' = needs a premium login or the premium password
     'off'     = hidden for everyone */
  FEATURES: {
    exportImage: 'basic', exportCsv: 'basic', exportPdf: 'basic', commandBar: 'basic',
    insights: 'premium', predictions: 'premium', salesSummary: 'premium', anomalies: 'premium',
    compare: 'premium', reports: 'premium',
    exportDoc: 'premium', exportXlsx: 'premium',
    savedViews: 'premium', conditional: 'premium', notes: 'premium', unlimitedCharts: 'premium',
    folderSave: 'premium', workspaceFiles: 'premium', localFiles: 'premium', alerts: 'premium',
  },

  /* ---------- Premium password (unlocks premium for ANY account) ----------
     Make a new one with setup.html → "Premium password". Demo value unlocks with: unlock2026 */
  PREMIUM_UNLOCK: {"s":"ncLzyf9yUVc4efJZs0JLNg==","n":210000,"h":"YLzWtKCbOaHC9O5bPEludTngKDf51mWASYIkOBbtXQA="},

  /* ---------- Accounts ----------
     Create each one with setup.html and paste it here. Every account is encrypted with its own
     password, so the sheet link and the password are never readable in this file.
     b = basic password · p = premium password (logging in with it unlocks everything)
     DEMO ACCOUNTS — delete before giving this to a client:
       demo  / demo1234      (basic)   · premium password for this account: premium1234
       admin / h24admin2026  (premium) */
  ACCOUNTS: [
     {"u":"demo1","b":{"s":"wcjZnKKbJJLsUYGi+8cFnA==","i":"18gNsRmI7tkOFPFg","n":210000,"d":"IuL5Tq78hjuKkp0mRTo9wgc1y2as81+WFvAhbeGj5bPnzhj+ooucr0yEZEJxZ+K6VyPJWv0p/IlVNGYGJo1GHwNIzCSgi/t/jnkRZDoh5pOUwR+guwk1Bo8yF50IEEnLQIA4Za80BO4wqyOVZJU/Jb4/hASp/iwZl455FaHSXPZcGdyiyeNjHb7Xj6+DWzToZZQsAfxGGEMxzVD75+FsYggZwqrOXxFC5Kg="}},
    {"u":"demo","b":{"s":"vzZLD0Nn9/O/Nrseq7YpHg==","i":"AwcORfT3dTpmZVKz","n":210000,"d":"ISficAw/6z5Dp/dNjvfZwCnSYWajY1v8ZNhmLieiLp6MlpOiWbhfAyf5MPoTnEfZRPsz9auusnUxaB1mZTFRt9Eve0uMEnF4OkiDyBwJACvRlDuhhKHH+7wUtqwrPIMZPJlxbu7ovWLqeXEo3DdT/A=="},"p":{"s":"TPyzddG0ADRPiEkwAh97yA==","i":"a/RtUOXGYUU3hdCt","n":210000,"d":"tGugqfKsQx9F649qD5nA11zdTfDWJR7rgdVPWAKWa9pe2MpTffBV6wPq+YMriy7AYMbqpf41AHUgI7lE/GQmsWR/CuvcbElkHGeILQDR3buY2T1pBryKUA85nHM9UNOoiMk8W3kwEtFLkAR72pGtG3YJ"}},
    {"u":"admin","p":{"s":"YJyVsTin2RE3xV+tbnhh5A==","i":"00V3aMgBTy1ny7VB","n":210000,"d":"5favhMTM5p5wqK0Y4NVAsk1cArTz98RcVMkxinpbKQDMDYjgwh3zM7xlXRSxlMHzcEbstE5jFSnGaJUH4ztDZGAWfag6TldjUfQoxL0Psftt3M0PR/EMl1mLeXh9H8aZwt5YV1b8YjKJJQ6jfA=="}},
  ],
};

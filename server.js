#!/usr/bin/env node
// Firefly Dashboard – kleiner Server ohne Framework.
// Liefert die Weboberfläche aus und reicht lesende API-Aufrufe an Firefly III
// weiter. Der Access Token bleibt dabei ausschließlich auf dem Server.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createActions } from './lib/actions.js';
import { createFirefly } from './lib/firefly.js';
import { startWarmer } from './lib/warmer.js';
import { createAutomation } from './lib/automation.js';
import { createVersion } from './lib/version.js';
import { createGroups } from './lib/groups.js';
import { createAi } from './lib/ai.js';
import { createCsvSync } from './lib/csvsync.js';
import { createCsvArchive } from './lib/csvarchive.js';
import { createSyncJob } from './lib/syncjob.js';
import { createCleanup } from './lib/cleanup.js';
import { createAuth } from './lib/auth.js';
import { createExcluded } from './lib/excluded.js';
import { createMqtt } from './lib/mqtt.js';
import { createAutoCat } from './lib/autocat.js';
import { createLocalState } from './lib/localstate.js';
import { createRefs } from './lib/refs.js';
import { createCompanion } from './lib/companion.js';
import { createLedger } from './lib/ledger.js';
import { createImportReport } from './lib/importreport.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  // keine .env-Datei – Umgebungsvariablen werden direkt verwendet
}

const FIREFLY_URL = (process.env.FIREFLY_URL || '').replace(/\/+$/, '');
const FIREFLY_TOKEN = process.env.FIREFLY_TOKEN || '';
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DASHBOARD_USER = process.env.DASHBOARD_USER || '';
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD || '';
const CACHE_SECONDS = Number(process.env.CACHE_SECONDS ?? 60);
const CACHE_HISTORY_HOURS = Number(process.env.CACHE_HISTORY_HOURS ?? 12);
const FIREFLY_CONCURRENCY = Number(process.env.FIREFLY_CONCURRENCY ?? 4);
const WARM_MINUTES = Number(process.env.WARM_MINUTES ?? 10);
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPDATE_REPO = process.env.UPDATE_REPO ?? 'stabmaster1985/firefly-dashboard';
const UPDATE_CHECK = process.env.UPDATE_CHECK !== '0';

if (!FIREFLY_URL || !FIREFLY_TOKEN) {
  console.error('FIREFLY_URL und FIREFLY_TOKEN müssen gesetzt sein (siehe .env.example).');
  process.exit(1);
}


// Nur diese Firefly-Endpunkte dürfen gelesen werden – in Firefly wird nie geschrieben.
const ALLOWED = [
  /^about(\/user)?$/,
  /^summary\/basic$/,
  /^accounts(\/\d+(\/transactions)?)?$/,
  /^transactions(\/\d+)?$/,
  /^search\/transactions$/,
  /^insight\/(expense|income)\/(category|no-category|total|budget|no-budget|expense|revenue|asset|tag|bill)$/,
  /^chart\/account\/overview$/,
  /^categories(\/\d+(\/transactions)?|\/auto:[^/]+)?$/,
  /^tags(\/[^/]+(\/transactions)?)?$/,
  /^currencies(\/default|\/primary)?$/,
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

const STATIC_FILES = {
  '/vendor/chart.umd.js': path.join(ROOT, 'node_modules/chart.js/dist/chart.umd.js'),
};

const firefly = createFirefly({
  baseUrl: FIREFLY_URL,
  token: FIREFLY_TOKEN,
  ttl: CACHE_SECONDS,
  historyTtl: CACHE_HISTORY_HOURS * 3600,
  concurrency: Math.max(1, FIREFLY_CONCURRENCY),
  persistDir: path.join(DATA_DIR, 'cache'), // abgeschlossene Monate überstehen Neustarts und Updates
});

// Ausgeblendete Buchungen: zählen in Auswertungen nicht mit (Firefly bleibt unverändert).
// Alles, was auswertet (Oberfläche, Fragen, KI, Berichte), liest über diese Schicht.
const excluded = createExcluded(DATA_DIR, { firefly });

// Automatische Kategorien (Händler → Kategorie) und das Monatsbuch: Summen und Buchungslisten rechnet der
// Server selbst aus den einmal geladenen Monaten – schnell für jeden Zeitraum. LEDGER=0 schaltet es ab
// (dann fragt wieder jede Summe Firefly).
const autocat = createAutoCat(DATA_DIR);
const view = createLedger({ firefly, excluded, autocat, enabled: process.env.LEDGER !== '0' });

// Home Assistant per MQTT (optional, MQTT_ENABLED) – rechnet über dieselbe Schicht wie die Oberfläche
const mqtt = createMqtt({ dataDir: DATA_DIR, firefly: view });

// Daten in Firefly geändert (Automation, Abgleich): Zwischenspeicher verwerfen, Kennzahlen bald neu senden
const dataChanged = ({ trigger, context } = {}) => {
  // Kategorie/Tags einer Buchung geändert: nur Buchungslisten (und nur ihr Monat) sind überholt – sonst alles
  if (trigger === 'categorize' || trigger === 'tags') firefly.invalidate({ scope: 'meta', day: context?.datum || context?.daten?.datum || null });
  else firefly.invalidate();
  mqtt.soon();
  setTimeout(() => warmNow?.(), 3000); // überholte Monate gleich im Hintergrund erneuern
  // Regeln rückwirkend anwenden: Firefly arbeitet das nach der Antwort noch ab (bei vielen Buchungen Minuten) –
  // später noch zweimal neu laden, sonst bliebe ein Zwischenstand bis zu 12 Stunden stehen
  if (trigger === 'rules') {
    for (const ms of [90_000, 6 * 60_000]) {
      setTimeout(() => {
        firefly.invalidate();
        mqtt.soon();
        warmNow?.();
      }, ms).unref?.();
    }
  }
};

// Automationen (Webhooks) – eigene, lokal gespeicherte Konfiguration.
// Ändert eine Automation Buchungen in Firefly, ist der Zwischenspeicher veraltet.
const handleActions = createActions(DATA_DIR, { onDataChange: dataChanged });

// Gruppen aus dem Kategorien-Labor (längere Arbeit, über Geräte und Updates hinweg)
const handleGroups = createGroups(DATA_DIR);

// CSV-Abgleich: welche CSV-Zeilen schon übertragen wurden
const handleCsvSync = createCsvSync(DATA_DIR);
const handleCsvArchive = createCsvArchive(DATA_DIR);
const handleSyncJob = createSyncJob(DATA_DIR, { firefly: { ...firefly, invalidate: dataChanged }, actions: handleActions, csvMemory: (items) => handleCsvSync.remember(items.filter((i) => i.fp).map((i) => ({ fp: i.fp, j: i.j, name: i.name }))) }); // ohne Fingerabdruck: kein CSV-Gedächtnis (z. B. Gegenkonten korrigieren)

// Import-Bericht: nach dem Import (n8n) CSV ins Archiv und Daten prüfen – Kontostand, Duplikate, Gegenkonten
const importReport = createImportReport({ dataDir: DATA_DIR, firefly: { ...firefly, invalidate: () => dataChanged() }, view, archive: handleCsvArchive, actions: handleActions });

// Daten aufräumen: vorbereitete Pläne (Regeln aus der Import-Konfiguration, Konten zusammenführen)
const handleCleanup = createCleanup(DATA_DIR);

// „Nur im Dashboard“: was nur in DATA_DIR liegt, Sicherung herunterladen/zurückspielen
const handleLocalState = createLocalState({ dataDir: DATA_DIR, view, autocat });
// Aufräumen: Regeln/Import-Konfiguration auf alte Kategorien prüfen, leere Gegenkonten und Tags
const handleRefs = createRefs({ dataDir: DATA_DIR, firefly, autocat });
// Paperless Companion: anstehende Zahlungen (offene Rechnungen, Nachzahlungen, Vorauszahlungen) – nur lesen
const handleCompanion = createCompanion({ dataDir: DATA_DIR });

// KI-Analyse mit einem lokalen Ollama (optional, Labor)
const handleAi = createAi({ dataDir: DATA_DIR, firefly: view });

// Laufende Version und Prüfung auf neue Commits (GitHub)
const version = createVersion({ root: ROOT, repo: UPDATE_REPO, enabled: UPDATE_CHECK });

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  res.end(body);
}

// Gehaltstage, die Browser melden (X-Month-Start) – für das Vorladen der Stichtage von Gehaltsmonaten
const paydays = new Set();
let warmNow = null;
function notePayday(req) {
  const day = Number(req.headers['x-month-start']);
  if (!(day >= 2 && day <= 28) || paydays.has(day)) return;
  if (paydays.size >= 3) paydays.delete(paydays.values().next().value);
  paydays.add(day);
  setTimeout(() => warmNow?.(), 5000);
}

async function proxy(req, res, url) {
  notePayday(req);
  const apiPath = url.pathname.replace(/^\/api\//, '');
  if (req.method !== 'GET') {
    return send(res, 405, JSON.stringify({ message: 'Nur lesender Zugriff erlaubt.' }), {
      'Content-Type': MIME['.json'],
    });
  }
  if (!ALLOWED.some((re) => re.test(apiPath))) {
    return send(res, 403, JSON.stringify({ message: `Endpunkt nicht freigegeben: ${apiPath}` }), {
      'Content-Type': MIME['.json'],
    });
  }

  try {
    const result = await view.get(apiPath, url.searchParams, { fresh: req.headers['x-no-cache'] === '1', alle: ['1', 'auto'].includes(req.headers['x-ffd-alle']), auto: req.headers['x-ffd-alle'] === 'auto' });
    const gzip = result.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    send(res, result.status, gzip ? result.gz : result.body, {
      'Content-Type': result.type,
      'X-Cache': result.state,
      'Cache-Control': 'no-store',
      ...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
    });
  } catch (err) {
    console.error(`Firefly nicht erreichbar (${apiPath}):`, err.message);
    send(res, 502, JSON.stringify({ message: `Firefly III nicht erreichbar: ${err.message}` }), {
      'Content-Type': MIME['.json'],
    });
  }
}

// Statische Dateien einmal komprimiert vorhalten; ETag spart Übertragungen
const staticCache = new Map();

function serveStatic(req, res, url) {
  let file = STATIC_FILES[url.pathname];
  if (!file) {
    const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    file = path.join(ROOT, 'public', rel || 'index.html');
    if (!file.startsWith(path.join(ROOT, 'public'))) return send(res, 403, 'Forbidden');
  }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      // Unbekannte Pfade landen in der App (Hash-Routing)
      file = path.join(ROOT, 'public', 'index.html');
      stat = fs.statSync(file);
    }
    const etag = `"${stat.size.toString(36)}-${Math.round(stat.mtimeMs).toString(36)}"`;
    const headers = {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ETag: etag,
    };
    if (req.headers['if-none-match'] === etag) return send(res, 304, '', headers);
    let entry = staticCache.get(file);
    if (!entry || entry.etag !== etag) {
      const body = fs.readFileSync(file);
      entry = { etag, body, gz: body.length > 1024 ? zlib.gzipSync(body) : null };
      staticCache.set(file, entry);
    }
    const gzip = entry.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    send(res, 200, gzip ? entry.gz : entry.body, gzip ? { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : headers);
  });
}

const auth = createAuth({ dataDir: DATA_DIR, user: DASHBOARD_USER, password: DASHBOARD_PASSWORD });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!(await auth.handle(req, res, url))) return;
  if (url.pathname.startsWith('/api/')) return proxy(req, res, url);
  if (url.pathname === '/local/actions' || url.pathname.startsWith('/local/actions/')) return handleActions(req, res, url);
  if (['/local/settings', '/local/goals', '/local/alerts', '/local/rules', '/local/dismissed', '/local/recurring'].includes(url.pathname)) return handleAutomation(req, res, url);
  if (url.pathname.startsWith('/local/ai/')) return handleAi(req, res, url);
  if (url.pathname === '/local/csvsync') return handleCsvSync(req, res);
  if (url.pathname === '/local/syncjob' || url.pathname.startsWith('/local/syncjob/')) return handleSyncJob(req, res, url);
  if (url.pathname === '/local/csvarchive' || url.pathname.startsWith('/local/csvarchive/')) return handleCsvArchive(req, res, url);
  if (url.pathname === '/local/importbericht') return importReport(req, res, url);
  if (url.pathname === '/local/nurdashboard') return handleLocalState(req, res, url);
  if (url.pathname === '/local/bezuege') return handleRefs(req, res, url);
  if (url.pathname === '/local/companion') return handleCompanion(req, res, url);
  if (url.pathname === '/local/excluded') {
    if (req.method !== 'GET') res.on('finish', () => mqtt.soon(2000)); // Summen ändern sich
    return excluded.handle(req, res, url);
  }
  if (url.pathname === '/local/autocat' || url.pathname === '/local/ledger' || url.pathname === '/local/kategorien') {
    if (req.method !== 'GET') res.on('finish', () => mqtt.soon(2000)); // Kategorien-Summen ändern sich
    return view.handle(req, res, url);
  }
  if (url.pathname === '/local/mqtt') return mqtt.handle(req, res, url).catch((err) => send(res, 500, JSON.stringify({ message: err.message }), { 'Content-Type': MIME['.json'] }));
  if (url.pathname.startsWith('/local/cleanup/')) return handleCleanup(req, res, url);
  if (url.pathname === '/local/groups' || url.pathname.startsWith('/local/groups/')) return handleGroups(req, res, url);
  if (url.pathname === '/local/version') {
    return version.get({ force: url.searchParams.get('refresh') === '1' }).then((v) =>
      send(res, 200, JSON.stringify(v), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }));
  }
  if (url.pathname === '/local/stats') {
    return send(res, 200, JSON.stringify(firefly.summary()), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  }
  if (url.pathname === '/config.json') {
    const config = { fireflyUrl: process.env.FIREFLY_PUBLIC_URL || FIREFLY_URL, login: auth.enabled };
    return send(res, 200, JSON.stringify(config), { 'Content-Type': MIME['.json'] });
  }
  serveStatic(req, res, url);
});

// Ziele, Einstellungen, Monatsabschluss und Warnungen
const handleAutomation = createAutomation({ dataDir: DATA_DIR, firefly: view, actions: handleActions, companion: handleCompanion });
// „Testen“ bei Automationen mit Auslöser „Import-Bericht“: den letzten Bericht senden
{
  const preview = handleActions.hooks.preview;
  handleActions.hooks.preview = async (action) => {
    if (action.trigger !== 'import-report') return preview ? preview(action) : undefined;
    const b = importReport.last() || { status: 'ok', titel: 'Import-Prüfung: Beispiel', text: 'Noch kein Bericht – das ist ein Beispiel.', konten: [] };
    return { typ: 'import_bericht', test: true, ...b, daten: { typ: 'import_bericht', test: true, ...b } };
  };
}

if (WARM_MINUTES > 0) warmNow = startWarmer(firefly, { minutes: WARM_MINUTES, ledger: view, paydays: () => [...paydays] });

server.listen(PORT, HOST, () => {
  console.log(`Firefly Dashboard läuft auf http://localhost:${PORT}`);
  console.log(`Firefly III: ${FIREFLY_URL}`);
  const v = version.current();
  if (v.commit) console.log(`Version: ${v.commit.slice(0, 7)}${v.branch ? ` (${v.branch})` : ''}`);
  if (!DASHBOARD_PASSWORD) {
    console.log('Hinweis: Kein DASHBOARD_PASSWORD gesetzt – jeder im Netzwerk kann das Dashboard öffnen.');
  }
});

// Beim Beenden (docker stop) Home Assistant „offline“ melden
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    Promise.race([mqtt.stop(), new Promise((r) => setTimeout(r, 1500))]).finally(() => process.exit(0));
  });
}

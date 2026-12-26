// Einstieg: Routing, Zeitraum, Theme und Verbindungsprüfung.

import './session.js'; // zuerst: leitet bei abgelaufener Anmeldung zur Anmeldeseite
import './combo.js'; // eigene Auswahlliste für alle Felder mit Vorschlägen (Kategorien, Tags …)
import * as api from './api.js';
import * as views from './views.js';
import { categories, categoryDetail, tags, tagDetail, forecastEnabled } from './categories.js';
import { recurring } from './recurring.js';
import { accountDetail } from './account.js';
import { actions, versionBadge } from './actions.js';
import { yearReview } from './year.js';
import { monthReport } from './report.js';
import { lab } from './lab.js';
import { check } from './check.js';
import { csvSync } from './csvsync.js';
import { cleanup } from './cleanup.js';
import { merchants } from './merchants.js';
import { askPage } from './ask.js';
import { partyDetail } from './party.js';
import { assignPage } from './zuordnen.js';
import { tasksPage } from './tasks.js';
import { localStatePage } from './localstate.js';
import { settingsPage } from './settings.js';
import { initActivity } from './activity.js';
import { initNav, navRendered, resetSheet } from './nav.js';
import { openHelp, helpPage } from './helpui.js';
import { PAGES, CARDS, pageOfCard } from './help.js';
import { applyCardFilter, setFolded } from './common.js';
import { destroyCharts } from './charts.js';
import { PERIODS, SALARY_PERIODS, periodById, customPeriodId, parseDate, isoDate, debounce, storage, store, esc, payday } from './util.js';

const ROUTES = {
  '': { view: views.overview, title: 'Übersicht', nav: 'overview', help: 'overview' },
  kategorien: { view: categories, title: 'Kategorien', nav: 'categories', help: 'categories' },
  tags: { view: tags, title: 'Tags', nav: 'tags', help: 'categories' },
  wiederkehrend: { view: recurring, title: 'Wiederkehrend', nav: 'recurring', noPeriod: true, help: 'recurring' },
  buchungen: { view: views.transactions, title: 'Buchungen', nav: 'transactions', help: 'transactions' },
  konten: { view: views.accounts, title: 'Konten', nav: 'accounts', help: 'accounts' },
  automationen: { view: actions, title: 'Automationen', nav: 'actions', help: 'actions' },
  jahr: { view: yearReview, title: 'Jahresrückblick', nav: 'year', noPeriod: true, help: 'year' },
  bericht: { view: monthReport, title: 'Monatsbericht', nav: 'report', noPeriod: true, help: 'report' },
  labor: { view: lab, title: 'Kategorien-Labor', nav: 'lab', noPeriod: true, help: 'lab' },
  aufgaben: { view: tasksPage, title: 'Aufgaben', nav: 'tasks', noPeriod: true, help: 'tasks' },
  zuordnen: { view: assignPage, title: 'Kategorien zuordnen', nav: 'assign', noPeriod: true, help: 'assign' },
  pruefen: { view: check, title: 'Prüfen', nav: 'check', noPeriod: true, help: 'check' },
  abgleich: { view: csvSync, title: 'CSV-Abgleich', nav: 'csvsync', noPeriod: true, help: 'csvsync' },
  aufraeumen: { view: cleanup, title: 'Daten aufräumen', nav: 'cleanup', noPeriod: true, help: 'cleanup' },
  empfaenger: { view: merchants, title: 'Händler', nav: 'merchants', noPeriod: true, help: 'merchants' },
  fragen: { view: askPage, title: 'Fragen', nav: 'ask', noPeriod: true, help: 'ask' },
  datenstand: { view: localStatePage, title: 'Nur im Dashboard', nav: 'localdata', noPeriod: true, help: 'localdata' },
  einstellungen: { view: settingsPage, title: 'Einstellungen', nav: 'settings', noPeriod: true, help: 'settings' },
  hilfe: { view: helpPage, title: 'Hilfe', nav: 'help', noPeriod: true },
};
const DETAIL = {
  kategorien: { view: categoryDetail, title: 'Kategorie', nav: 'categories', help: 'detail' },
  tags: { view: tagDetail, title: 'Tag', nav: 'tags', help: 'detail' },
  konten: { view: accountDetail, title: 'Konto', nav: 'accounts', help: 'account' },
  empfaenger: { view: partyDetail, title: 'Empfänger', nav: 'merchants', noPeriod: true, help: 'party' },
};

const viewEl = document.getElementById('view');
const titleEl = document.getElementById('page-title');
// Bereiche mit eigener Farbe: Auswerten (blau), Daten pflegen (türkis), Labor (violett), Einstellungen (grau)
const AREA = {
  overview: 'auswerten', categories: 'auswerten', tags: 'auswerten', merchants: 'auswerten', recurring: 'auswerten', transactions: 'auswerten',
  accounts: 'auswerten', year: 'auswerten', report: 'auswerten', ask: 'auswerten', assign: 'pflegen', tasks: 'pflegen', check: 'pflegen', csvsync: 'pflegen', cleanup: 'pflegen', lab: 'labor', actions: 'system', localdata: 'system', settings: 'system', help: 'system',
};
document.querySelectorAll('.nav a[data-route]').forEach((a) => (a.dataset.area = AREA[a.dataset.route] || 'auswerten'));
const periodSelect = document.getElementById('period-select');
const refreshBtn = document.getElementById('refresh-btn');
const themeBtn = document.getElementById('theme-btn');
const forecastBtn = document.getElementById('forecast-btn');

let connectionError = null;

// ---- Zeitraum ---------------------------------------------------------------

let currentPeriod = storage('ffd-period', 'this-month');

function fillPeriodOptions() {
  const current = periodById(currentPeriod);
  const known = PERIODS.some((p) => p.id === currentPeriod) || SALARY_PERIODS.some((p) => p.id === currentPeriod);
  if (!current.custom && !known) currentPeriod = 'this-month';
  const opt = (id, label) => `<option value="${esc(id)}">${esc(label)}</option>`;
  periodSelect.innerHTML =
    `<optgroup label="Kalendermonate">${PERIODS.map((p) => opt(p.id, p.label)).join('')}</optgroup>` +
    `<optgroup label="Gehaltsmonate (ab dem ${payday()}.)">${SALARY_PERIODS.map((p) => opt(p.id, periodById(p.id).label)).join('')}</optgroup>` +
    `<optgroup label="Weitere">${current.custom ? opt(currentPeriod, current.label) : ''}${opt('custom', 'Eigener Zeitraum …')}${opt('payday', 'Gehaltstag ändern …')}</optgroup>`;
  periodSelect.value = currentPeriod;
  periodSelect.title = periodById(currentPeriod).label;
}
fillPeriodOptions();

function parseHash() {
  const [path, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { path: path.replace(/\/$/, ''), params: new URLSearchParams(qs) };
}

async function render() {
  tooltip.hidden = true;
  const { path, params } = parseHash();
  const [section, id] = path.split('/');
  const route = (id && DETAIL[section]) || ROUTES[path] || ROUTES[''];
  destroyCharts();
  titleEl.textContent = route.title;
  // Bereichsfarbe und Seitensymbol (aus dem Menü übernommen)
  document.body.dataset.area = AREA[route.nav] || 'auswerten';
  const navIcon = document.querySelector(`.nav a[data-route="${route.nav}"] svg`);
  document.getElementById('page-icon').innerHTML = navIcon ? navIcon.outerHTML : '';
  document.title = `${route.title} · Firefly Dashboard`;
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === route.nav));
  // Handy: „Mehr“ markieren, wenn die aktuelle Seite nur im ausgeklappten Menü steht; Menü schließen
  const activeLink = document.querySelector('.nav a.active');
  document.getElementById('nav-more').classList.toggle('active', Boolean(activeLink && !activeLink.hasAttribute('data-primary')));
  navRendered();
  setNavOpen(false);
  document.querySelector('.period-wrap').hidden = Boolean(route.noPeriod);
  forecastBtn.hidden = Boolean(route.noPeriod);
  const helpBtn = document.getElementById('help-btn');
  helpBtn.hidden = !route.help;
  if (route.help) helpBtn.dataset.help = `page:${route.help}`;

  if (connectionError) return showConnectionError(connectionError);
  const period = periodById(currentPeriod);
  periodSelect.title = period.label;
  api.setMonthStart(period.model.day);
  window.scrollTo({ top: 0 });
  // Jede Seite bekommt einen frischen Container: Listener früherer Aufrufe verschwinden mit
  // ihm, und eine Seite, die noch lädt, merkt am fehlenden isConnected, dass sie ersetzt wurde.
  const page = document.createElement('div');
  page.className = 'page';
  viewEl.replaceChildren(page);
  const shown = route.view(page, { period, params, id: id && decodeURIComponent(id) });
  if (params.get('karte')) jumpToCard(page, params.get('karte'));
  await shown;
}

/** Aus der Suche: Karte aufklappen, hinscrollen und kurz hervorheben (sobald sie da ist). */
function jumpToCard(page, id) {
  let tries = 0;
  const go = () => {
    if (!page.isConnected) return;
    const sec = page.querySelector(`[data-fold="${CSS.escape(id)}"]`);
    if (!sec) {
      if (tries++ < 40) setTimeout(go, 150);
      return;
    }
    if (sec.classList.contains('folded')) setFolded(sec, false);
    setTimeout(() => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); // Inhalt kurz laden lassen
    sec.classList.add('card-flash');
    setTimeout(() => sec.classList.remove('card-flash'), 2600);
  };
  go();
}

function showConnectionError(err) {
  const hint =
    err.status === 401
      ? 'Der Access Token wurde abgelehnt. Prüfe <code>FIREFLY_TOKEN</code> – erstellen kannst du ihn in Firefly unter <em>Optionen → Profil → OAuth → Persönliche Zugangs-Tokens</em>.'
      : err.status === 502 || err.status === 0
        ? 'Firefly III ist nicht erreichbar. Prüfe <code>FIREFLY_URL</code> und ob die Instanz läuft.'
        : 'Unerwartete Antwort von Firefly III.';
  viewEl.innerHTML = `<section class="card error-card">
    <h2>Keine Verbindung zu Firefly III</h2>
    <p>${hint}</p>
    <p><small>Details: ${esc(err.message)}</small></p>
    <button class="btn primary" id="retry">Erneut versuchen</button>
  </section>`;
  viewEl.querySelector('#retry').addEventListener('click', () => connect());
}

async function connect() {
  try {
    const [about, user, config, settings] = await Promise.all([
      api.get('about'),
      api.get('about/user').catch(() => null),
      fetch('/config.json').then((r) => r.json()).catch(() => ({})),
      fetch('/local/settings').then((r) => r.json()).catch(() => null),
    ]);
    // Gehaltstag kommt vom Server (gilt so auf allen Geräten)
    if (settings?.payday && String(settings.payday) !== storage('ffd-payday', '')) {
      store('ffd-payday', String(settings.payday));
      fillPeriodOptions();
    }
    window.FFD_CONFIG = config;
    connectionError = null;
    const email = user?.data?.attributes?.email;
    document.getElementById('instance-info').innerHTML =
      `Firefly III ${esc(about?.data?.version || '')}${email ? `<br>${esc(email)}` : ''}<div id="version-info"></div><div id="perf-info" class="perf"></div>`;
    updatePerf();
    versionBadge(document.getElementById('version-info'));
    initActivity(document.getElementById('activity'));
    if (config.login && !document.querySelector('.nav-logout')) {
      // Abmelden: am Rechner unten in der Seitenleiste, am Handy im „Mehr“-Raster
      document.getElementById('instance-info').insertAdjacentHTML('beforeend', '<a href="logout" class="logout-link">Abmelden</a>');
      document.getElementById('nav-more').insertAdjacentHTML('beforebegin', '<a href="logout" class="nav-logout"><svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/></svg><span>Abmelden</span></a>');
    }
  } catch (err) {
    connectionError = err;
  }
  render();
}

// ---- Tooltips für Elemente mit data-tip ------------------------------------

const tooltip = document.getElementById('tooltip');
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest('[data-tip]');
  if (!el) return (tooltip.hidden = true);
  tooltip.textContent = el.dataset.tip;
  tooltip.hidden = false;
});
document.addEventListener('pointermove', (e) => {
  if (tooltip.hidden) return;
  const x = Math.min(e.clientX + 14, innerWidth - tooltip.offsetWidth - 8);
  const y = e.clientY + 18 + tooltip.offsetHeight > innerHeight ? e.clientY - tooltip.offsetHeight - 12 : e.clientY + 18;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
});
window.addEventListener('scroll', () => (tooltip.hidden = true), { passive: true });

// ---- Ladezeit-Anzeige (Seitenleiste) -------------------------------------------

async function updatePerf() {
  const el = document.getElementById('perf-info');
  if (!el) return;
  try {
    const s = await fetch('/local/stats').then((r) => r.json());
    const ms = s.upstream.medianMs;
    el.innerHTML = `${ms !== null ? `Firefly ⌀ ${ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s`}` : 'Firefly –'}`
      + `${s.cache.hitRate !== null ? ` · Cache ${s.cache.hitRate} %` : ''}`;
    el.title = `Antwortzeit von Firefly (Median der letzten Abfragen) und Anteil der Antworten aus dem Zwischenspeicher.\n`
      + `Langsamste: ${s.upstream.slowest.map((x) => `${x.path} ${x.ms} ms`).join(', ') || '–'}\n`
      + `${s.cache.entries} Einträge, ${s.cache.megabytes} MB · Warteschlange: ${s.upstream.queued}`;
  } catch {
    el.textContent = '';
  }
}
setInterval(updatePerf, 30_000);

// ---- Bedienelemente -------------------------------------------------------

// Handy-Navigation: vier selbst gewählte Punkte + „Mehr“ (alle Punkte nach Gruppen, mit Suche) – kein
// seitliches Wischen am unteren Bildschirmrand nötig, das dort mit der Gesten-Steuerung kollidiert
initNav({ onNavigate: () => setNavOpen(false) });
function setNavOpen(open) {
  document.querySelector('.sidebar').classList.toggle('nav-open', open);
  if (!open) resetSheet();
  const btn = document.getElementById('nav-more');
  btn.setAttribute('aria-expanded', String(open));
  btn.querySelector('span').textContent = open ? 'Schließen' : 'Mehr';
}
document.getElementById('nav-more').addEventListener('click', (e) => {
  e.stopPropagation();
  setNavOpen(!document.querySelector('.sidebar').classList.contains('nav-open'));
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.sidebar')) setNavOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setNavOpen(false);
});
// Karten ein-/ausklappen: Pfeil bzw. Titel – und „alle“ in der Kopfzeile
document.addEventListener('click', (e) => {
  const fold = e.target.closest('.card-fold');
  if (fold) {
    const section = fold.closest('[data-fold]');
    if (section) setFolded(section, !section.classList.contains('folded'));
  }
});
document.getElementById('fold-btn').addEventListener('click', () => {
  const cards = [...document.querySelectorAll('.page [data-fold]')].filter((c) => !c.hidden);
  const fold = cards.some((c) => !c.classList.contains('folded'));
  cards.forEach((c) => setFolded(c, fold));
});
window.addEventListener('hashchange', render);
// Buchung aus- oder eingeblendet: Summen und Listen der Seite neu berechnen
window.addEventListener('ffd-excluded', () => {
  const y = scrollY;
  render().then(() => setTimeout(() => scrollTo(0, y), 300));
});
window.addEventListener('ffd-rerender', () => {
  const y = scrollY;
  render().then(() => setTimeout(() => scrollTo(0, y), 300));
});

const rangeForm = document.getElementById('custom-range');
const rangeFrom = document.getElementById('cr-from');
const rangeTo = document.getElementById('cr-to');

periodSelect.addEventListener('change', () => {
  if (periodSelect.value === 'payday') {
    periodSelect.value = currentPeriod;
    paydayInput.value = payday();
    rangeForm.hidden = true;
    paydayForm.hidden = false;
    paydayInput.focus();
    return;
  }
  if (periodSelect.value === 'custom') {
    const p = periodById(currentPeriod);
    rangeFrom.value = isoDate(p.start);
    rangeTo.value = isoDate(p.end);
    periodSelect.value = currentPeriod;
    rangeForm.hidden = false;
    rangeFrom.focus();
    return;
  }
  currentPeriod = periodSelect.value;
  store('ffd-period', currentPeriod);
  fillPeriodOptions();
  render();
});

rangeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  let from = parseDate(rangeFrom.value);
  let to = parseDate(rangeTo.value);
  if (!from || !to) return;
  if (from > to) [from, to] = [to, from];
  currentPeriod = customPeriodId(from, to);
  store('ffd-period', currentPeriod);
  rangeForm.hidden = true;
  fillPeriodOptions();
  render();
});
document.getElementById('cr-cancel').addEventListener('click', () => (rangeForm.hidden = true));

const paydayForm = document.getElementById('payday-form');
const paydayInput = document.getElementById('pd-day');
paydayForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const day = Math.round(Number(paydayInput.value));
  if (!(day >= 2 && day <= 28)) return;
  store('ffd-payday', String(day));
  // auch dem Server mitteilen – der Monatsabschluss nutzt denselben Gehaltstag
  fetch('/local/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'firefly-dashboard' },
    body: JSON.stringify({ payday: day }),
  }).catch(() => {});
  paydayForm.hidden = true;
  fillPeriodOptions();
  render();
});
document.getElementById('pd-cancel').addEventListener('click', () => (paydayForm.hidden = true));

// ---- Prognose-Schalter (Standard: aus) -----------------------------------------

function syncForecastBtn() {
  const on = forecastEnabled();
  forecastBtn.setAttribute('aria-pressed', String(on));
  forecastBtn.title = on ? 'Prognose ausblenden' : 'Prognose einblenden (Hochrechnung für laufende Zeiträume)';
}
syncForecastBtn();
forecastBtn.addEventListener('click', () => {
  store('ffd-forecast', forecastEnabled() ? '0' : '1');
  syncForecastBtn();
  render();
});

// ---- Filterfelder in Karten ----------------------------------------------------

viewEl.addEventListener('input', (e) => {
  if (e.target.matches('.card-filter')) applyCardFilter(e.target);
});
// Inhalte, die nachgeladen oder neu sortiert werden, sofort wieder filtern
new MutationObserver((mutations) => {
  // eigene Hinweis-Änderungen („Nichts gefunden“) ignorieren
  const relevant = mutations.some((m) => !(m.target.classList?.contains('filter-empty') ||
    [...m.addedNodes, ...m.removedNodes].every((n) => n.classList?.contains('filter-empty'))));
  if (!relevant) return;
  viewEl.querySelectorAll('.card-filter').forEach((input) => input.value.trim() && applyCardFilter(input));
}).observe(viewEl, { childList: true, subtree: true });

// ---- Globale Suche ------------------------------------------------------------

const searchInput = document.getElementById('global-search');
const resultsEl = document.getElementById('search-results');
let searchIndex = null;
let activeResult = -1;

function loadSearchIndex() {
  searchIndex ??= Promise.all([
    api.getAll('categories').catch(() => []),
    api.getAll('accounts', { type: 'asset' }).catch(() => []),
    api.getAll('accounts', { type: 'expense' }).catch(() => []),
    api.getAll('accounts', { type: 'revenue' }).catch(() => []),
    api.getAll('tags').catch(() => []),
  ]).then(([cats, assets, expense, revenue, tagList]) => ({
    categories: cats.map((c) => ({ id: c.id, name: c.attributes.name })),
    tags: tagList.map((t) => ({ id: t.id, name: t.attributes.tag })),
    assets: assets.map((a) => a.attributes.name),
    payees: expense.map((a) => a.attributes.name),
    payers: revenue.map((a) => a.attributes.name),
  }));
  return searchIndex;
}

// ---- Funktionen finden: Seiten und Karten (aus der Hilfe) samt Stichwörtern ------------------------------
// Zusätzliche Suchwörter für Aufgaben, die man anders nennt als die Karte heißt
const EXTRA_WORDS = {
  'a-catmerge': 'kategorien zusammenlegen vereinen doppelte kategorie umbenennen',
  'a-merge': 'gegenkonten konten zusammenlegen doppelte händler empfänger vereinen',
  'a-wrong': 'falsches konto verschieben empfänger gegenkonto korrigieren iban payone elv',
  'a-import': 'import konfiguration data importer json regeln',
  'a-rulebook': 'regel regeln finden suchen überschreibt falsche kategorie wer setzt widerspruch konflikt firefly',
  'a-refs': 'alte kategorie regel firefly regeln import konfiguration data importer zusammengeführt gelöscht neu angelegt',
  'a-empty': 'leere gegenkonten konten tags löschen ungenutzt',
  'z-open': 'kategorie zuordnen ohne kategorie händler',
  'z-auto': 'aufteilen versicherung mandatsreferenz passt bestätigen ändern',
  'z-ff': 'regeln firefly übertragen übernehmen künftig import',
  'r-contracts': 'kündigen kündigungsfrist vertrag',
  'r-forecast': 'kontostand vorschau gehalt monatsende minus',
  'c-compare': 'monate vergleichen gegenüberstellen mehr weniger ausgegeben vormonat vorjahr quartal',
  'c-dup': 'doppelt duplikat dubletten',
  'c-excl': 'ausblenden durchgangskonto ignorieren',
  'c-backup': 'sicherung backup',
  's-archive': 'bank csv kontostand saldo abgleich',
  'd-suggest': 'vorschläge ohne kategorie kategorisieren',
};
const TASKS = [ // Aktionen ohne eigene Karte
  ['Buchungen in ein anderes Gegenkonto verschieben', 'buchungen', 'transactions', 'verschieben empfänger gegenkonto ändern sammelaktion'],
  ['Kategorie für mehrere Buchungen setzen', 'buchungen', 'transactions', 'sammelaktion mehrere kategorie setzen tag hinzufügen'],
  ['Automation einrichten (n8n)', 'automationen', 'actions', 'webhook n8n automation regeln anlegen kategorie übernehmen'],
  ['Einstellungen: Gehaltstag, Update, Verbindungen', 'einstellungen', 'settings', 'einstellungen gehaltstag update version große ausgabe schwelle companion verbindung'],
  ['Sicherung herunterladen / zurückspielen', 'datenstand', 'localdata', 'sicherung backup export import neu installieren umzug verloren daten wiederherstellen'],
];
const fold = (x) => String(x || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
let functionIndex = null;
function functions() {
  if (functionIndex) return functionIndex;
  const pathOf = Object.fromEntries(Object.entries(ROUTES).filter(([, r]) => r.help).map(([path, r]) => [r.help, path]));
  const out = [];
  for (const [key, page] of Object.entries(PAGES)) {
    if (!(key in pathOf)) continue; // Detailseiten brauchen eine Kategorie/ein Konto
    out.push({ name: page.title, where: 'Seite', href: `#/${pathOf[key]}`, hay: fold(`${page.title} ${page.what}`) });
  }
  for (const [id, c] of Object.entries(CARDS)) {
    const page = pageOfCard(id);
    if (!page || !(page in pathOf)) continue;
    out.push({ name: c.title, where: PAGES[page].title, href: `#/${pathOf[page]}?karte=${id}`, hay: fold(`${c.title} ${c.what} ${PAGES[page].title} ${EXTRA_WORDS[id] || ''}`) });
  }
  for (const [name, path, help, words] of TASKS) out.push({ name, where: PAGES[help]?.title || '', href: `#/${path}`, hay: fold(`${name} ${words}`) });
  functionIndex = out;
  return out;
}
function findFunctions(term) {
  const words = fold(term).split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length || fold(term).length < 3) return [];
  return functions()
    .filter((f) => words.every((w) => f.hay.includes(w)))
    .sort((a, b) => Number(words.every((w) => fold(b.name).includes(w))) - Number(words.every((w) => fold(a.name).includes(w))))
    .slice(0, 6);
}

function highlight(name, term) {
  const i = name.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return esc(name);
  return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, i + term.length))}</mark>${esc(name.slice(i + term.length))}`;
}

async function updateSearch() {
  const term = searchInput.value.trim();
  if (!term) return closeSearch();
  const idx = await loadSearchIndex();
  if (searchInput.value.trim() !== term) return;
  const find = (list, key = (x) => x) =>
    list.filter((x) => key(x).toLowerCase().includes(term.toLowerCase()))
      .sort((a, b) => key(a).toLowerCase().indexOf(term.toLowerCase()) - key(b).toLowerCase().indexOf(term.toLowerCase()) || key(a).localeCompare(key(b), 'de'));
  const q = (op, name) => `#/buchungen?q=${encodeURIComponent(`${op}:"${name}"`)}`;
  const groups = [
    ['Funktionen', findFunctions(term).map((f) => [f.name, f.href, f.where])],
    ['Kategorien', find(idx.categories, (c) => c.name).slice(0, 6).map((c) => [c.name, `#/kategorien/${encodeURIComponent(c.id)}`, 'Analyse'])],
    ['Tags', find(idx.tags, (t) => t.name).slice(0, 4).map((t) => [t.name, `#/tags/${encodeURIComponent(t.id)}`, 'Analyse'])],
    ['Empfänger', find(idx.payees).slice(0, 5).map((n) => [n, `#/empfaenger/${encodeURIComponent(n)}`, 'Analyse'])],
    ['Zahler', find(idx.payers).slice(0, 3).map((n) => [n, `#/empfaenger/${encodeURIComponent(n)}`, 'Analyse'])],
    ['Konten', find(idx.assets).slice(0, 3).map((n) => [n, q('account_is', n), 'Buchungen'])],
  ].filter(([, items]) => items.length);
  const fulltext = [`Alle Buchungen mit „${term}“`, `#/buchungen?q=${encodeURIComponent(term)}`, 'Volltext'];
  resultsEl.innerHTML = groups
    .map(([label, items]) => `<div class="sr-group">${label}</div>${items
      .map(([name, href, hint]) => `<a class="sr-item" role="option" href="${href}"><span>${highlight(name, term)}</span><small>${hint}</small></a>`)
      .join('')}`)
    .join('') + `<a class="sr-item sr-all" role="option" href="${fulltext[1]}"><span>${esc(fulltext[0])}</span><small>${fulltext[2]}</small></a>`;
  activeResult = groups.length ? 0 : resultsEl.querySelectorAll('.sr-item').length - 1;
  markActive();
  resultsEl.hidden = false;
  searchInput.setAttribute('aria-expanded', 'true');
}

function markActive() {
  resultsEl.querySelectorAll('.sr-item').forEach((el, i) => el.classList.toggle('active', i === activeResult));
}

function closeSearch() {
  resultsEl.hidden = true;
  searchInput.setAttribute('aria-expanded', 'false');
}

searchInput.addEventListener('focus', () => {
  loadSearchIndex();
  if (searchInput.value.trim()) updateSearch();
});
searchInput.addEventListener('input', debounce(updateSearch, 120));
searchInput.addEventListener('keydown', (e) => {
  const items = [...resultsEl.querySelectorAll('.sr-item')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!items.length) return;
    activeResult = (activeResult + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    markActive();
    items[activeResult].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const target = items[activeResult] || items.at(-1);
    if (target) location.hash = target.getAttribute('href');
    else if (searchInput.value.trim()) location.hash = `#/buchungen?q=${encodeURIComponent(searchInput.value.trim())}`;
    finishSearch();
  } else if (e.key === 'Escape') {
    closeSearch();
    searchInput.blur();
  }
});
resultsEl.addEventListener('click', (e) => e.target.closest('.sr-item') && finishSearch());

function finishSearch() {
  closeSearch();
  searchInput.value = '';
  searchInput.blur();
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.search')) closeSearch();
  if (!e.target.closest('.period-wrap')) {
    rangeForm.hidden = true;
    paydayForm.hidden = true;
  }
});
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) {
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
  if (e.key === 'Escape') {
    rangeForm.hidden = true;
    paydayForm.hidden = true;
  }
});

refreshBtn.addEventListener('click', async () => {
  refreshBtn.classList.add('spinning');
  api.setFresh(true);
  searchIndex = null;
  try {
    if (connectionError) await connect();
    else await render();
  } finally {
    // Nachzügler-Anfragen der Karten noch ungecacht laufen lassen
    setTimeout(() => {
      api.setFresh(false);
      refreshBtn.classList.remove('spinning');
    }, 1500);
  }
});

function isDark() {
  const forced = document.documentElement.dataset.theme;
  if (forced) return forced === 'dark';
  return matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Statusleiste (installierte App, Browser am Handy) in der Farbe der Seite – auch bei fest gewähltem Modus. */
function syncThemeColor() {
  const forced = document.documentElement.dataset.theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || '';
    if (forced) {
      m.removeAttribute('media');
      m.content = forced === 'dark' ? '#0d0d0d' : '#f6f6f3';
    } else {
      m.setAttribute('media', m.dataset.media);
      m.content = m.dataset.media.includes('dark') ? '#0d0d0d' : '#f6f6f3';
    }
  });
}
syncThemeColor();

themeBtn.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store('ffd-theme', next);
  syncThemeColor();
  render();
});

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (!document.documentElement.dataset.theme) render();
});

// ---- App-Installation & Offline-Hinweis -----------------------------------------

// App-Oberfläche: startet sofort aus dem Speicher und holt Neues im Hintergrund. Übernimmt danach eine neue
// Version (neuer Service Worker), läuft die offene Seite noch mit der alten – dann Hinweis bzw. selbst neu laden.
if ('serviceWorker' in navigator && window.isSecureContext) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const check = () => reg.update().catch(() => {});
    // nach einem Update schnell merken: beim Zurückkehren zur App und alle 30 Minuten nachsehen
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    setInterval(check, 30 * 60_000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true; // allererste Installation – die Seite ist schon aktuell
      return;
    }
    // im Hintergrund (Tab/App nicht sichtbar): gleich neu laden; sonst fragen, damit keine Eingabe verloren geht
    if (document.visibilityState === 'hidden') return location.reload();
    showUpdateBanner();
  });
}
function showUpdateBanner() {
  if (document.getElementById('update-banner')) return;
  const el = document.createElement('div');
  el.id = 'update-banner';
  el.className = 'update-banner';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span>Eine neue Version des Dashboards ist da.</span> <button class="btn small primary" type="button">Jetzt neu laden</button> <button class="link-btn" type="button" aria-label="Später">später</button>';
  el.querySelector('.btn').addEventListener('click', () => location.reload());
  el.querySelector('.link-btn').addEventListener('click', () => el.remove());
  document.body.append(el);
}
const offlineBanner = document.getElementById('offline-banner');
window.addEventListener('ffd-offline', () => (offlineBanner.hidden = false));
window.addEventListener('online', () => (offlineBanner.hidden = true));

connect();

// ---- Hilfe: jeder Knopf mit data-help öffnet die passende Erklärung -------------
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-help]');
  if (!btn) return;
  e.preventDefault();
  openHelp(btn.dataset.help);
});


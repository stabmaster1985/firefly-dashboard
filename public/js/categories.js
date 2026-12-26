// Analyse nach Kategorien bzw. Tags: Vergleich, Monatsmatrix, Prognose
// und Detailseite. Beide Sichten teilen sich denselben Code (DIMS).

import * as api from './api.js';
import { barChart, legend, seriesColor, cssVar } from './charts.js';
import { money, percent, esc, fmtDate, fmtMonth, today, isoDate, addDays, storage, store, debounce, CALENDAR } from './util.js';
import { actionFor, setCategory } from './txedit.js';
import { merchantOf } from './rules.js';
import { skeleton, fill, card, stat, signedAmount, mainCurrency, sum, counterparty, downloadCsv, termsMatcher, multiSelect, txAttrs, bindTxDetails } from './common.js';
import { shareStrip, weekdayChart, sizeChart } from './dist.js';
import { loadGoals, saveGoal, goalStatus, goalBar } from './goals.js';
import { previousRange, yearAgoRange, remainderWindows, forecastTotalWith } from './periods.js';
import { spendCalendar } from './year.js';

export const NO_CATEGORY = '0';

const KINDS = {
  expense: { label: 'Ausgaben', param: 'ausgaben', txType: 'withdrawal', partner: 'Top-Empfänger' },
  income: { label: 'Einnahmen', param: 'einnahmen', txType: 'deposit', partner: 'Top-Quellen' },
};

/** Unterschiede zwischen Kategorie- und Tag-Auswertung. */
const DIMS = {
  category: {
    base: '#/kategorien',
    plural: 'Kategorien',
    singular: 'Kategorie',
    insight: 'category',
    noneInsight: 'no-category',
    noneLabel: 'Ohne Kategorie',
    query: (r) => (r.id === NO_CATEGORY ? 'has_no_category:true' : `category_is:"${r.name}"`),
    belongs: (t, id, name) => (t.category_id == null ? t.category_name === name : String(t.category_id) === String(id)),
    lookupName: (id) => api.get(`categories/${encodeURIComponent(id)}`).then((r) => r?.data?.attributes?.name),
  },
  tag: {
    base: '#/tags',
    plural: 'Tags',
    singular: 'Tag',
    insight: 'tag',
    noneInsight: null, // „ohne Tag“ wäre meist fast alles – weggelassen
    query: (r) => `tag_is:"${r.name}"`,
    belongs: (t, id, name) => (t.tags || []).includes(name),
    lookupName: (id) => api.get(`tags/${encodeURIComponent(id)}`).then((r) => r?.data?.attributes?.tag),
  },
};

const kindFrom = (params) => (params.get('art') === 'einnahmen' ? 'income' : 'expense');
const capToday = (d) => (d > today() ? today() : d);

// ---------------------------------------------------------------------------
// Daten

/** Summen je Kategorie/Tag für einen Zeitraum, nur Beträge > 0. */
export async function dimTotals(dimKey, kind, start, end) {
  const D = DIMS[dimKey];
  const [items, none] = await Promise.all([
    api.get(`insight/${kind}/${D.insight}`, { start, end }),
    D.noneInsight ? api.get(`insight/${kind}/${D.noneInsight}`, { start, end }).catch(() => []) : [],
  ]);
  const value = (x) => Math.abs(Number(x.difference_float ?? x.difference));
  return [
    ...(items || []).map((c) => ({ id: String(c.id), name: c.name ?? c.tag, value: value(c), code: c.currency_code })),
    ...(none || []).map((c) => ({ id: NO_CATEGORY, name: D.noneLabel, value: value(c), code: c.currency_code })),
  ].filter((c) => c.value > 0);
}

export const categoryTotals = (kind, start, end) => dimTotals('category', kind, start, end);

/** Monatsmodell des Zeitraums: Kalendermonat oder Gehaltsmonat. */
const modelOf = (period) => period.model || CALENDAR;
export { previousRange, yearAgoRange };

/** Hochrechnung der Gesamtsumme (Einnahmen oder Ausgaben). */
export const forecastTotal = (kind, period) => forecastTotalWith((s, e) => api.get(`insight/${kind}/total`, { start: s, end: e }), period);

/** Vergleich nach Einstellung: Vorperiode (Standard) oder Vorjahr. */
export function compareRange(period) {
  const mode = storage('ffd-compare', 'prev');
  const [s, e] = mode === 'year' ? yearAgoRange(period) : previousRange(period);
  return { start: s, end: e, mode, label: mode === 'year' ? 'Vorjahr' : 'Vorperiode' };
}

/**
 * Monate für Matrix und Verläufe: mindestens 12 bis zum Ende des Zeitraums,
 * bei längeren Zeiträumen alle. Jeder Eintrag: [Beginn, Ende] mit .label.
 */
export function analysisMonths(period) {
  const M = modelOf(period);
  const kLast = M.keyOf(capToday(period.end));
  const count = Math.max(12, M.monthsBetween(M.keyOf(period.start), kLast) + 1);
  return Array.from({ length: count }, (_, i) => M.range(kLast, i - count + 1));
}

/** Ausgeschriebener Monat für Überschriften, z. B. „Oktober 2026 (24.09.–22.10.)“. */
const monthLong = (m) => {
  const name = fmtDate(m.label || m[0], { month: 'long', year: 'numeric' });
  return m.label && m.label === m[1] ? `${name} (${fmtDate(m[0], { day: '2-digit', month: '2-digit' })}–${fmtDate(m[1], { day: '2-digit', month: '2-digit' })})` : name;
};

/** Beschriftung eines Monats; bei Gehaltsmonaten mit Datumsbereich als Hinweis. */
export const monthTitle = (m) => `${fmtMonth(m.label)}${m.label === m[1] ? ` (${fmtDate(m[0], { day: '2-digit', month: '2-digit' })}–${fmtDate(m[1], { day: '2-digit', month: '2-digit' })})` : ''}`;

function onlyCurrency(list, code) {
  return list.filter((x) => x.code === code);
}

// ---------------------------------------------------------------------------
// Prognose (per Schalter oben rechts, standardmäßig aus)

export const forecastEnabled = () => storage('ffd-forecast', '0') === '1';
/** Prognose ist nur sinnvoll, solange vom Zeitraum noch Tage übrig sind. */
export const isRunning = ({ start, end }) => start <= today() && end > today();
export const forecastActive = (period) => forecastEnabled() && isRunning(period);

/**
 * Hochrechnung je Eintrag: bisher + Ø dessen, was früher im restlichen Teil
 * des Zeitraums noch dazukam. Fixkosten, die schon gebucht sind (Miete am 3.),
 * werden so nicht doppelt gezählt.
 */
export async function forecastRemainder(dimKey, kind, period) {
  const windows = remainderWindows(period);
  const lists = await Promise.all(windows.map(([s, e]) => dimTotals(dimKey, kind, s, e)));
  const acc = new Map();
  const names = new Map();
  for (const list of lists) {
    for (const c of list) {
      const key = `${c.id}|${c.code}`;
      acc.set(key, (acc.get(key) || 0) + c.value / windows.length);
      names.set(key, c.name);
    }
  }
  const get = (id, code) => acc.get(`${id}|${code}`) || 0;
  // Einzelposten für die Prognose im Detail
  get.items = [...acc].map(([key, value]) => {
    const [id, code] = key.split('|');
    return { id, code, name: names.get(key), value };
  });
  return get;
}

// ---------------------------------------------------------------------------
// Darstellung

const intFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const pctSigned = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });

/** Veränderung ggü. Vergleichszeitraum – Pfeil + Zahl, Farbe nur als Zusatz. */
export function delta(cur, prev, kind, code) {
  if (!prev && !cur) return '<span class="delta">–</span>';
  if (!prev) return '<span class="delta">neu</span>';
  const d = cur - prev;
  const rel = d / prev;
  const arrow = d > 0 ? '▲' : d < 0 ? '▼' : '';
  const worse = kind === 'expense' ? d > 0 : d < 0;
  const cls = Math.abs(rel) < 0.05 ? '' : worse ? 'bad' : 'good';
  return `<span class="delta ${cls}" title="${money(d, code, { signed: true })}">${arrow} ${pctSigned.format(rel)}</span>`;
}

/** Üblicher Monatswert (Median der Monate mit Buchungen) für die Ausreißer-Erkennung. */
function typicalMonth(values) {
  const v = values.filter((x) => x > 0).sort((a, b) => a - b);
  if (v.length < 4) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** Auffällig: mindestens 50 % und 20 Einheiten über dem üblichen Monat. */
const isOutlier = (v, typical) => typical !== null && v >= typical * 1.5 && v - typical >= 20;

function sparkline(values) {
  const max = Math.max(...values, 0) || 1;
  const w = 6;
  const gap = 2;
  const h = 24;
  const bars = values
    .map((v, i) => {
      const bh = v > 0 ? Math.max(2, (v / max) * h) : 1;
      return `<rect x="${i * (w + gap)}" y="${h - bh}" width="${w}" height="${bh}" rx="1.5"${v > 0 ? '' : ' class="zero"'}/>`;
    })
    .join('');
  return `<svg class="spark" viewBox="0 0 ${values.length * (w + gap) - gap} ${h}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
}

const kindChips = (kind, base) => `
  <div class="chips" role="group" aria-label="Art">
    ${Object.entries(KINDS)
      .map(([k, v]) => `<a class="chip" href="${base}${k === 'income' ? '?art=einnahmen' : ''}" aria-pressed="${k === kind}">${v.label}</a>`)
      .join('')}
  </div>`;

const detailHref = (D, id, kind) => `${D.base}/${encodeURIComponent(id)}${kind === 'income' ? '?art=einnahmen' : ''}`;

// ---------------------------------------------------------------------------
// Aufklappbare Buchungsliste unter Diagramm/Matrix

let panelSeq = 0;

/** Gehört eine Buchung zu einem Eintrag (Kategorie bzw. Tag)? */
function belongsTo(dimKey, r) {
  if (dimKey === 'tag') return (t) => (t.tags || []).includes(r.name);
  if (r.id === NO_CATEGORY) return (t) => !t.category_name;
  return (t) => (t.category_id != null ? String(t.category_id) === String(r.id) : t.category_name === r.name);
}

/**
 * Zeigt die Buchungen eines Monats für einen oder mehrere Einträge direkt
 * unter dem angeklickten Diagramm – ohne die Seite zu wechseln.
 */
async function showMonthPanel(panel, { dimKey, kind, rows, month, title, link }) {
  const K = KINDS[kind];
  const [start, end] = month;
  const listId = `mp-${++panelSeq}`;
  const tests = rows.map((r) => belongsTo(dimKey, r));
  panel.hidden = false;
  panel.innerHTML = `
    <div class="mp-head">
      <div><h3>${esc(title)}</h3><span class="mp-sub" id="${listId}-sub">${monthLong(month)} · lädt …</span></div>
      <div class="card-tools">
        <input class="card-filter" type="search" placeholder="Filtern …" aria-label="Buchungen filtern" data-target="${listId}">
        <span class="mp-sort"><button class="link-btn" data-order="amount" aria-pressed="true">Größte</button> · <button class="link-btn" data-order="date" aria-pressed="false">Datum</button></span>
        ${link ? `<a class="link-btn" href="${link}">Auf Buchungsseite ↗</a>` : ''}
        <button class="icon-btn mp-close" aria-label="Liste schließen" title="Schließen">✕</button>
      </div>
    </div>
    <div id="${listId}">${skeleton(4)}</div>`;
  panel.querySelector('.mp-close').addEventListener('click', () => {
    panel.hidden = true;
    panel.innerHTML = '';
  });
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

  let list;
  try {
    const groups = await api.getAll('transactions', { start, end, type: K.txType });
    list = api.flattenTransactions(groups).filter((t) => t.type === K.txType && tests.some((test) => test(t)));
  } catch (err) {
    panel.querySelector(`#${listId}`).innerHTML = `<div class="empty">Konnte nicht geladen werden: ${esc(err.message)}</div>`;
    return;
  }
  if (!panel.querySelector(`#${listId}`)) return; // inzwischen anderer Balken gewählt

  const code = mainCurrency(list);
  const total = sum(list.filter((t) => t.currency_code === code), (t) => t.amount);
  panel.querySelector(`#${listId}-sub`).textContent =
    `${monthLong(month)} · ${list.length} Buchungen · ${money(total, code)}`;
  const fireflyUrl = window.FFD_CONFIG?.fireflyUrl;
  let order = 'amount';
  const render = () => {
    const rows = [...list].sort((a, b) => (order === 'date' ? String(b.date).localeCompare(String(a.date)) : b.amount - a.amount));
    panel.querySelector(`#${listId}`).innerHTML = rows.length
      ? `<div class="table-wrap scroll"><table><tbody>${rows
        .map((t, i) => `<tr ${txAttrs(i)}>
          <td class="date">${fmtDate(t.date, { day: '2-digit', month: '2-digit' })}</td>
          <td><div class="desc">${esc(t.description)}</div>
            <div class="flow">${esc(counterparty(t))}${t.category_name ? ` · ${esc(t.category_name)}` : ''}${(t.tags || []).map((tag) => ` <span class="tag">${esc(tag)}</span>`).join('')}</div>
            ${t.notes ? `<div class="flow note">${esc(t.notes)}</div>` : ''}</td>
          <td class="num">${signedAmount(t)}${fireflyUrl ? `<div><a class="link-btn" href="${esc(fireflyUrl)}/transactions/show/${encodeURIComponent(t.groupId)}" target="_blank" rel="noopener" title="In Firefly öffnen">↗</a></div>` : ''}</td>
        </tr>`)
        .join('')}</tbody></table></div>
        <div class="legend" style="margin-top:10px"><span>Summe: <b>&nbsp;${money(total, code)}</b>&nbsp;in ${list.length} Buchungen</span></div>`
      : '<div class="empty">Keine Buchungen in diesem Monat.</div>';
    bindTxDetails(panel.querySelector(`#${listId}`), (i) => rows[Number(i)]);
  };
  render();
  panel.querySelector('.mp-sort').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-order]');
    if (!btn) return;
    order = btn.dataset.order;
    panel.querySelectorAll('.mp-sort [data-order]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    render();
  });
}

// ---------------------------------------------------------------------------
// Seite: alle Kategorien / Tags

export const categories = (view, ctx) => analysis(view, { ...ctx, dimKey: 'category' });
export const tags = (view, ctx) => analysis(view, { ...ctx, dimKey: 'tag' });

async function analysis(view, { period, params, dimKey }) {
  const D = DIMS[dimKey];
  const kind = kindFrom(params);
  const K = KINDS[kind];
  const { start, end } = period;
  const cmp = compareRange(period);
  const months = analysisMonths(period);
  const monthsLabel = `${fmtMonth(months[0].label)} – ${fmtMonth(months.at(-1).label)}${months[0].label === months[0][1] ? ' · Gehaltsmonate' : ''}`;
  const showForecast = forecastActive(period);
  let filter = params.get('filter') || '';
  let selection = new Set((params.get('sel') || '').split(',').filter(Boolean));

  view.innerHTML = `
    <div class="toolbar">${kindChips(kind, D.base)}
      <div class="chips" role="group" aria-label="Vergleich">
        <button class="chip" data-compare="prev" aria-pressed="${cmp.mode === 'prev'}">ggü. Vorperiode</button>
        <button class="chip" data-compare="year" aria-pressed="${cmp.mode === 'year'}">ggü. Vorjahr</button>
      </div>
      <div id="c-pick"></div>
      <input class="input" id="c-filter" type="search" placeholder="${D.plural} filtern … (mehrere mit Komma)" value="${esc(filter)}" aria-label="${D.plural} filtern">
      <span class="meta-line">Vergleich mit ${fmtDate(cmp.start)} – ${fmtDate(cmp.end)}</span></div>
    <div class="grid">
      <section class="card span-3" id="c-total"></section>
      <section class="card span-3" id="c-avg"></section>
      <section class="card span-3" id="c-top"></section>
      <section class="card span-3" id="c-none"></section>
      ${card('c-table', `${D.plural} im Vergleich`, { link: '<button class="link-btn" data-csv="table">CSV ↓</button>' })}
      ${card('c-dist', 'Verteilung', { meta: esc(period.label) })}
      ${card('c-stack', 'Top 5 im Monatsverlauf', { meta: monthsLabel })}
      ${card('c-compare', 'Monate vergleichen', { meta: '<span id="c-compare-meta"></span>', link: '<button class="link-btn" data-csv="compare">CSV ↓</button>' })}
      ${card('c-matrix', 'Monatsmatrix', { link: `<span class="meta">${monthsLabel} · <button class="link-btn" data-csv="matrix">CSV ↓</button></span>` })}
    </div>`;
  const $ = (id) => view.querySelector(`#${id}`);
  $('c-stack').insertAdjacentHTML('afterend', '<div class="month-panel" hidden></div>');
  $('c-matrix').insertAdjacentHTML('afterend', '<div class="month-panel" hidden></div>');
  $('c-compare').insertAdjacentHTML('afterend', '<div class="month-panel" hidden></div>');
  const comparePanel = $('c-compare').nextElementSibling;
  const stackPanel = $('c-stack').nextElementSibling;
  const matrixPanel = $('c-matrix').nextElementSibling;

  view.querySelectorAll('[data-compare]').forEach((btn) =>
    btn.addEventListener('click', () => {
      store('ffd-compare', btn.dataset.compare);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }));

  const data = Promise.all([
    dimTotals(dimKey, kind, start, end),
    dimTotals(dimKey, kind, cmp.start, cmp.end),
    Promise.all(months.map(([s, e]) => dimTotals(dimKey, kind, s, e))),
    showForecast ? forecastRemainder(dimKey, kind, period) : null,
    dimKey === 'category' && kind === 'expense' ? loadGoals() : {},
  ]).then(([cur, prev, matrix, remainder, goals]) => {
    const code = mainCurrency([...cur, ...prev, ...matrix.flat()], 'code');
    cur = onlyCurrency(cur, code);
    prev = onlyCurrency(prev, code);
    matrix = matrix.map((m) => onlyCurrency(m, code));
    const byId = new Map();
    const entry = (c) => {
      if (!byId.has(c.id)) byId.set(c.id, { id: c.id, name: c.name, value: 0, prev: 0, months: months.map(() => 0) });
      return byId.get(c.id);
    };
    cur.forEach((c) => (entry(c).value = c.value));
    prev.forEach((c) => (entry(c).prev = c.value));
    matrix.forEach((m, i) => m.forEach((c) => (entry(c).months[i] = c.value)));
    const rows = [...byId.values()];
    rows.forEach((r) => {
      r.total = sum(r.months, (x) => x);
      r.avg = r.total / months.length;
      r.typical = typicalMonth(r.months);
      r.forecast = remainder ? r.value + remainder(r.id, code) : null;
      r.goal = goals[r.id]?.amount ?? null;
      r.goalSt = r.goal ? goalStatus(r.value, r.goal, period, r.forecast) : null;
    });
    rows.sort((a, b) => b.total - a.total);
    return { code, rows, hasGoals: rows.some((r) => r.goal), total: sum(rows, (r) => r.value), prevTotal: sum(rows, (r) => r.prev) };
  });

  const tile = (id, render) => fill($(id), () => data, render, skeleton(2, 22));
  tile('c-total', (el, d) => {
    const fc = showForecast ? sum(d.rows, (r) => r.forecast) : null;
    el.innerHTML = stat(`${K.label} gesamt`, money(d.total, d.code),
      `${delta(d.total, d.prevTotal, kind, d.code)} ggü. ${cmp.label} (${money(d.prevTotal, d.code)})${fc !== null ? `<br><span class="forecast">≈ ${money(fc, d.code)} bis ${fmtDate(end, { day: 'numeric', month: 'short' })}</span>` : ''}`);
  });
  tile('c-avg', (el, d) => {
    const avg = sum(d.rows, (r) => r.avg);
    el.innerHTML = stat('Ø pro Monat', money(avg, d.code), `über ${months.length} Monate`);
  });
  tile('c-top', (el, d) => {
    const top = [...d.rows].filter((r) => r.id !== NO_CATEGORY).sort((a, b) => b.value - a.value)[0];
    el.innerHTML = top
      ? stat(`Größte${dimKey === 'tag' ? 'r Tag' : ' Kategorie'}`, `<a class="plain" href="${detailHref(D, top.id, kind)}">${esc(top.name)}</a>`, `${money(top.value, d.code)} · ${percent(top.value / d.total)} vom Gesamt`)
      : stat(`Größte${dimKey === 'tag' ? 'r Tag' : ' Kategorie'}`, '–');
  });
  tile('c-none', (el, d) => {
    if (dimKey === 'tag') {
      const used = d.rows.filter((r) => r.value > 0).length;
      el.innerHTML = stat('Tags im Zeitraum', intFmt.format(used), `${d.rows.length} Tags in ${months.length} Monaten`);
      return;
    }
    const none = d.rows.find((r) => r.id === NO_CATEGORY);
    const share = none && d.total ? none.value / d.total : 0;
    el.innerHTML = stat('Ohne Kategorie', none ? `<a class="plain" href="${detailHref(D, NO_CATEGORY, kind)}">${money(none.value, d.code)}</a>` : money(0, d.code),
      share > 0.05 ? `<span class="down">${percent(share)}</span> noch nicht kategorisiert` : `${percent(share)} – gut kategorisiert`);
  });

  // Auswahl (Häkchen) und Textfilter wirken auf Tabelle, Diagramm und Matrix
  const matches = (r) => (!selection.size || selection.has(r.id)) && termsMatcher(filter)(r.name);
  const syncHash = () => {
    const qs = new URLSearchParams(params);
    if (filter) qs.set('filter', filter);
    else qs.delete('filter');
    if (selection.size) qs.set('sel', [...selection].join(','));
    else qs.delete('sel');
    history.replaceState(null, '', `${D.base}${qs.toString() ? `?${qs}` : ''}`);
  };
  const filtered = () => Boolean(filter || selection.size);

  // Vergleichstabelle, per Klick auf die Spaltenköpfe sortierbar
  let sortKey = 'value';
  let sortDir = -1;
  const baseCols = [
    ['name', D.singular, ''],
    ['value', 'Betrag', 'num'],
    ...(showForecast ? [['forecast', 'Prognose', 'num']] : []),
    ['share', 'Anteil', 'hide-sm'],
    ['prev', cmp.label, 'num hide-sm'],
    ['change', 'Veränderung', 'num'],
    ['avg', 'Ø / Monat', 'num hide-sm'],
    [null, 'Verlauf', 'hide-sm'],
  ];
  const keyOf = (r, k) => (k === 'name' ? r.name.toLowerCase() : k === 'change' ? r.value - r.prev : k === 'share' ? r.value : k === 'goal' ? (r.goalSt?.used ?? -1) : r[k]);
  const goalCell = (r, code) => (r.goalSt
    ? `<td class="num" title="Ziel ${money(r.goal, code)} pro Monat · ${money(r.goalSt.limit, code)} im Zeitraum"><span class="badge ${r.goalSt.cls}">${percent(r.goalSt.used)}</span></td>`
    : `<td class="num"><a class="link-btn" href="${detailHref(D, r.id, kind)}?ziel=1" title="Monatsziel festlegen">+ Ziel</a></td>`);

  function renderTable(el, d) {
    const cols = d.hasGoals ? [...baseCols.slice(0, showForecast ? 3 : 2), ['goal', 'Ziel', 'num'], ...baseCols.slice(showForecast ? 3 : 2)] : baseCols;
    const rows = d.rows.filter(matches).sort((a, b) => (keyOf(a, sortKey) > keyOf(b, sortKey) ? 1 : -1) * sortDir);
    const max = Math.max(...rows.map((r) => r.value), 1);
    const fv = sum(rows, (r) => r.value);
    const fp = sum(rows, (r) => r.prev);
    const fc = (r) => `<td class="num forecast" title="Hochrechnung bis ${fmtDate(end)}">≈ ${money(r.forecast, d.code)}</td>`;
    el.innerHTML = rows.length
      ? `<div class="table-wrap"><table class="sortable"><thead><tr>${cols
        .map(([k, label, cls]) => `<th class="${cls}" ${k ? `data-sort="${k}" aria-sort="${k === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}"` : ''}>${label}${k === sortKey ? (sortDir > 0 ? ' ↑' : ' ↓') : ''}</th>`)
        .join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr data-href="${detailHref(D, r.id, kind)}">
          <td><a class="plain desc" href="${detailHref(D, r.id, kind)}">${esc(r.name)}</a></td>
          <td class="num"><b>${money(r.value, d.code)}</b></td>
          ${showForecast ? fc(r) : ''}
          ${d.hasGoals ? goalCell(r, d.code) : ''}
          <td class="hide-sm"><div class="share"><div class="track"><div class="fill" style="width:${(r.value / max) * 100}%"></div></div><span>${percent(d.total ? r.value / d.total : 0)}</span></div></td>
          <td class="num hide-sm muted">${money(r.prev, d.code)}</td>
          <td class="num">${delta(r.value, r.prev, kind, d.code)}</td>
          <td class="num hide-sm">${money(r.avg, d.code)}</td>
          <td class="hide-sm" data-tip="${esc(r.months.map((v, i) => `${monthTitle(months[i])}: ${money(v, d.code)}`).join('\n'))}">${sparkline(r.months)}</td>
        </tr>`)
        .join('')}</tbody>${filtered() ? `<tfoot><tr><td><b>Summe Auswahl (${rows.length})</b></td><td class="num"><b>${money(fv, d.code)}</b></td>
          ${showForecast ? `<td class="num forecast">≈ ${money(sum(rows, (r) => r.forecast), d.code)}</td>` : ''}
          ${d.hasGoals ? '<td></td>' : ''}
          <td class="hide-sm"><span class="muted">${percent(d.total ? fv / d.total : 0)} vom Gesamt</span></td><td class="num hide-sm muted">${money(fp, d.code)}</td>
          <td class="num">${delta(fv, fp, kind, d.code)}</td><td class="num hide-sm">${money(sum(rows, (r) => r.avg), d.code)}</td><td class="hide-sm"></td></tr></tfoot>` : ''}
        </table></div>`
      : `<div class="empty">${filtered() ? `Keine ${D.plural} passen zur Auswahl.` : `Keine ${K.label} im Zeitraum.`}</div>`;
  }

  let stackChart = null;
  function renderStack(el, d) {
    stackChart?.destroy();
    stackChart = null;
    const ranked = d.rows.filter(matches);
    const top = ranked.slice(0, 5);
    const rest = ranked.slice(5);
    const series = top.map((r, i) => ({ label: r.name, data: r.months, color: seriesColor(i) }));
    if (rest.length) {
      series.push({ label: `Sonstige (${rest.length})`, data: months.map((_, i) => sum(rest, (r) => r.months[i])), color: cssVar('--axis') });
    }
    if (!series.length) return (el.innerHTML = '<div class="empty">Keine Daten.</div>');
    el.innerHTML = `${legend(series)}<div class="chart-box" style="margin-top:12px"><canvas aria-label="${D.plural} je Monat"></canvas></div>`;
    stackChart = barChart(el.querySelector('canvas'), {
      labels: months.map((m) => m.label), series, currency: d.code, stacked: true,
      onClick: (i, ds) => {
        // Segment getroffen → nur diese Kategorie; daneben geklickt → alle gezeigten
        const picked = ds === null ? ranked : ds < top.length ? [top[ds]] : rest;
        const title = ds === null ? (filtered() ? 'Auswahl' : `Alle ${D.plural}`) : ds < top.length ? top[ds].name : `Sonstige (${rest.length})`;
        showMonthPanel(stackPanel, {
          dimKey, kind, rows: picked, month: months[i], title,
          link: picked.length === 1 ? drillLink(picked[0], i) : null,
        });
      },
    });
    el.insertAdjacentHTML('beforeend', '<div class="legend" style="margin-top:8px"><span>Balken oder Segment anklicken zeigt die Buchungen darunter</span></div>');
  }

  /** Link zu den Buchungen eines Eintrags in einem Monat. */
  const drillLink = (r, i) => {
    const [s, e] = months[i];
    return `#/buchungen?q=${encodeURIComponent(D.query(r))}&type=${K.txType}&von=${isoDate(s)}&bis=${isoDate(e)}`;
  };

  function renderMatrix(el, d) {
    const rows = d.rows.filter(matches);
    if (!rows.length) return (el.innerHTML = '<div class="empty">Keine Daten für diese Auswahl.</div>');
    const colTotals = months.map((_, i) => sum(rows, (r) => r.months[i]));
    let outliers = 0;
    const cell = (r, v, i) => {
      const rowMax = Math.max(...r.months) || 1;
      const t = v / rowMax;
      const odd = isOutlier(v, r.typical);
      const overGoal = r.goal && v > r.goal;
      if (odd) outliers += 1;
      const tip = `${r.name} · ${monthTitle(months[i])}: ${money(v, d.code)}${r.avg ? ` (${pctSigned.format(v / r.avg - 1)} ggü. Ø)` : ''}${odd ? `\n▲ Auffällig: ${pctSigned.format(v / r.typical - 1)} über dem üblichen Monat (${money(r.typical, d.code)})` : ''}${overGoal ? `\n✕ Über dem Ziel von ${money(r.goal, d.code)}` : ''}\nKlicken für Buchungen`;
      return v
        ? `<td class="heat${t > 0.6 ? ' strong' : ''}${odd ? ' outlier' : ''}${overGoal ? ' over-goal' : ''}" style="--t:${t.toFixed(3)}" data-tip="${esc(tip)}" data-row="${esc(r.id)}" data-month="${i}">${intFmt.format(v)}</td>`
        : '<td class="heat empty-cell">·</td>';
    };
    const body = rows
      .map((r) => `<tr><th scope="row"><a class="plain" href="${detailHref(D, r.id, kind)}">${esc(r.name)}</a></th>${r.months.map((v, i) => cell(r, v, i)).join('')}
        <td class="num muted">${intFmt.format(r.avg)}</td><td class="num"><b>${intFmt.format(r.total)}</b></td></tr>`)
      .join('');
    el.innerHTML = `<div class="table-wrap"><table class="matrix">
      <thead><tr><th>${D.singular}</th>${months.map((m) => `<th class="num"${m.label === m[1] ? ` title="${esc(monthTitle(m))}"` : ''}>${fmtMonth(m.label)}${m.label === m[1] ? `<small class="th-range">${m[0].getDate()}.${m[0].getMonth() + 1}.</small>` : ''}</th>`).join('')}<th class="num">Ø</th><th class="num">Summe</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><th>${filtered() ? 'Summe Auswahl' : 'Summe'}</th>${colTotals.map((v) => `<td class="num"><b>${intFmt.format(v)}</b></td>`).join('')}
        <td class="num muted">${intFmt.format(sum(colTotals, (x) => x) / months.length)}</td><td class="num"><b>${intFmt.format(sum(colTotals, (x) => x))}</b></td></tr></tfoot>
    </table></div>
    <div class="legend" style="margin-top:12px"><span>Beträge in ${esc(d.code)} · Farbintensität je Zeile relativ zum stärksten Monat</span>
      ${outliers ? `<span><i class="outlier-key"></i>auffällig hoher Monat (${outliers}×)</span>` : ''}
      ${rows.some((r) => r.goal) ? '<span><i class="goal-key"></i>über dem Monatsziel</span>' : ''}<span>Feld anklicken zeigt die Buchungen darunter</span></div>`;
  }

  // Einzelbuchungen des Zeitraums – für Wochentage und Betragsklassen
  const periodTxs = api.getAll('transactions', { start, end, type: K.txType })
    .then((groups) => api.flattenTransactions(groups).filter((t) => t.type === K.txType));
  let distCharts = [];
  function renderDist(el, d, txs) {
    distCharts.forEach((c) => c.destroy());
    distCharts = [];
    const rows = d.rows.filter(matches);
    const tests = rows.map((r) => belongsTo(dimKey, r));
    const own = txs.filter((t) => t.currency_code === d.code && tests.some((test) => test(t)));
    el.innerHTML = `${shareStrip(rows.map((r) => ({ id: r.id, name: r.name, value: r.value })), { code: d.code, hrefFor: (p) => detailHref(D, p.id, kind) })}
      <div class="dist-grid">
        <div><h3 class="sub-h">Nach Wochentag</h3><div class="chart-box short"><canvas aria-label="${K.label} nach Wochentag"></canvas></div></div>
        <div><h3 class="sub-h">Nach Betragshöhe <span class="muted">(Anzahl Buchungen)</span></h3><div class="chart-box short"><canvas aria-label="Buchungen nach Betragshöhe"></canvas></div></div>
      </div>`;
    const [c1, c2] = el.querySelectorAll('canvas');
    const color = seriesColor(kind === 'income' ? 2 : 0);
    distCharts = [weekdayChart(c1, own, d.code, color), sizeChart(c2, own, d.code, color)];
  }

  const rerender = (d) => {
    periodTxs.then((txs) => renderDist($('c-dist'), d, txs)).catch(() => {});
    renderTable($('c-table'), d);
    renderStack($('c-stack'), d);
    renderMatrix($('c-matrix'), d);
    renderCompare();
  };

  fill($('c-table'), () => data, (el, d) => {
    renderTable(el, d);
    el.addEventListener('click', (e) => {
      const th = e.target.closest('th[data-sort]');
      if (th) {
        const k = th.dataset.sort;
        sortDir = k === sortKey ? -sortDir : k === 'name' ? 1 : -1;
        sortKey = k;
        return renderTable(el, d);
      }
      const tr = e.target.closest('tr[data-href]');
      if (tr && !e.target.closest('a')) location.hash = tr.dataset.href;
    });
  }, skeleton(8));
  fill($('c-dist'), () => Promise.all([data, periodTxs]), (el, [d, txs]) => renderDist(el, d, txs), skeleton(3, 60));
  fill($('c-stack'), () => data, renderStack, skeleton(1, 280));
  fill($('c-matrix'), () => data, (el, d) => {
    renderMatrix(el, d);
    el.addEventListener('click', (e) => {
      const td = e.target.closest('td[data-row]');
      if (!td) return;
      const r = d.rows.find((x) => x.id === td.dataset.row);
      const i = Number(td.dataset.month);
      el.querySelectorAll('td.heat.selected').forEach((x) => x.classList.remove('selected'));
      td.classList.add('selected');
      showMonthPanel(matrixPanel, { dimKey, kind, rows: [r], month: months[i], title: r.name, link: drillLink(r, i) });
    });
  }, skeleton(8));

  // ---- Monate vergleichen: 2–6 frei gewählte Monate nebeneinander (Matrix), Veränderung erster → letzter ----
  const M = modelOf(period);
  const kLast = M.keyOf(capToday(end));
  const keyStr = (k) => `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
  const choices = Array.from({ length: 36 }, (_, i) => M.range(kLast, -i)); // neuester zuerst
  const choiceKey = (m) => keyStr(M.keyOf(m[0]));
  // laufender Monat ist noch nicht vollständig → Vorauswahl nimmt die abgeschlossenen Monate davor
  const running = (m) => m[1] >= today();
  const o0 = running(choices[0]) ? 1 : 0;
  const PRESETS = [['3', 'Letzte 3', () => [2, 1, 0]], ['6', 'Letzte 6', () => [5, 4, 3, 2, 1, 0]], ['vj', 'wie Vorjahr', () => [12, 0]], ['q', 'Quartal ggü. Vorjahr', () => [14, 13, 12, 2, 1, 0]]]
    .map(([k, l, offs]) => [k, l, () => offs().map((o) => o + o0)]);
  const monthName = (m) => `${monthTitle(m)}${running(m) ? ' (bis heute)' : ''}`;
  const fromParam = (params.get('monate') || storage('ffd-compare-months', '')).split(',').filter((x) => /^\d{4}-\d{2}$/.test(x));
  let cmpMonths = fromParam.length >= 2 ? fromParam.map((k) => choices.find((m) => choiceKey(m) === k)).filter(Boolean) : [];
  if (cmpMonths.length < 2) cmpMonths = PRESETS[0][2]().map((o) => choices[o]);
  let cmpSort = storage('ffd-compare-sort', 'change');
  const cmpCache = new Map(); // Monat → Promise der Summen je Eintrag
  const totalsOf = (m) => {
    const k = choiceKey(m);
    if (!cmpCache.has(k)) cmpCache.set(k, dimTotals(dimKey, kind, m[0], m[1]));
    return cmpCache.get(k);
  };
  let cmpData = null; // { code, rows: [{ id, name, values }] }
  const saveCmp = () => {
    const keys = cmpMonths.map(choiceKey).sort();
    store('ffd-compare-months', keys.join(','));
    params.set('monate', keys.join(','));
    const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    qs.set('monate', keys.join(','));
    history.replaceState(null, '', `${D.base}?${qs}`);
  };
  async function loadCompare() {
    cmpMonths.sort((a, b) => a[0] - b[0]);
    const el = $('c-compare');
    el.querySelector('.cmp-body')?.insertAdjacentHTML('afterbegin', '<div class="cmp-loading muted">lädt …</div>');
    const lists = await Promise.all(cmpMonths.map(totalsOf));
    const code = mainCurrency(lists.flat(), 'code');
    const byId = new Map();
    lists.forEach((list, i) => onlyCurrency(list, code).forEach((c) => {
      if (!byId.has(c.id)) byId.set(c.id, { id: c.id, name: c.name, values: cmpMonths.map(() => 0) });
      byId.get(c.id).values[i] = c.value;
    }));
    cmpData = { code, rows: [...byId.values()] };
    renderCompare();
  }
  function renderCompare() {
    const el = $('c-compare');
    if (!cmpData) return;
    const { code } = cmpData;
    const rows = cmpData.rows.filter(matches).map((r) => ({ ...r, diff: r.values.at(-1) - r.values[0], total: sum(r.values, (x) => x) }));
    rows.sort(cmpSort === 'change' ? (a, b) => Math.abs(b.diff) - Math.abs(a.diff) || b.total - a.total : (a, b) => b.total - a.total);
    const worse = (d) => (kind === 'expense' ? d > 0 : d < 0);
    const cls = (d, base) => (Math.abs(d) < Math.max(5, Math.abs(base) * 0.05) ? '' : worse(d) ? 'bad' : 'good');
    const first = monthName(cmpMonths[0]);
    const last = monthName(cmpMonths.at(-1));
    const moves = rows.filter((r) => r.id !== NO_CATEGORY && Math.abs(r.diff) >= 5);
    const more = moves.filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 4);
    const less = moves.filter((r) => r.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 4);
    const chip = (r) => `<a class="plain" href="${detailHref(D, r.id, kind)}"><b>${esc(r.name)}</b> <span class="${cls(r.diff, r.values[0])}">${money(r.diff, code, { signed: true })}</span></a>`;
    const colTotals = cmpMonths.map((_, i) => sum(rows, (r) => r.values[i]));
    const totalDiff = colTotals.at(-1) - colTotals[0];
    $('c-compare-meta').textContent = `${first} → ${last}`;
    const cell = (r, v, i) => {
      const max = Math.max(...r.values) || 1;
      const t = v / max;
      const step = i ? v - r.values[i - 1] : 0;
      const tip = `${r.name} · ${monthTitle(cmpMonths[i])}: ${money(v, code)}${i ? `\n${money(step, code, { signed: true })} ggü. ${monthTitle(cmpMonths[i - 1])}` : ''}\nKlicken für Buchungen`;
      return v
        ? `<td class="heat${t > 0.6 ? ' strong' : ''}" style="--t:${t.toFixed(3)}" data-tip="${esc(tip)}" data-cmp-row="${esc(r.id)}" data-cmp-month="${i}">${intFmt.format(v)}${i && Math.abs(step) >= 1 ? `<small class="cmp-step ${cls(step, r.values[i - 1])}">${step > 0 ? '▲' : '▼'}${intFmt.format(Math.abs(step))}</small>` : ''}</td>`
        : `<td class="heat empty-cell">·${i && r.values[i - 1] ? `<small class="cmp-step ${cls(-r.values[i - 1], r.values[i - 1])}">▼${intFmt.format(r.values[i - 1])}</small>` : ''}</td>`;
    };
    const diffCell = (d, base) => `<td class="num cmp-diff hide-sm"><b class="${cls(d, base)}">${Math.abs(d) < 0.5 ? '±0' : money(d, code, { signed: true })}</b>${base ? `<small class="muted">${pctSigned.format(d / base)}</small>` : d ? '<small class="muted">neu</small>' : ''}</td>`;
    const selected = new Set(cmpMonths.map(choiceKey));
    el.innerHTML = `<div class="cmp-tools">
        <span class="chips small" role="group" aria-label="Vorauswahl">${PRESETS.map(([k, l, offs]) => {
          const keys = offs().map((o) => choiceKey(choices[o])).sort().join(',');
          return `<button type="button" class="chip" data-cmp-preset="${k}" aria-pressed="${keys === [...selected].sort().join(',')}">${l}</button>`;
        }).join('')}</span>
        <span class="cmp-picked">${cmpMonths.map((m) => `<span class="badge${running(m) ? ' warn' : ''}"${running(m) ? ' title="Laufender Monat – noch nicht vollständig, Beträge fallen daher kleiner aus"' : ''}>${esc(monthName(m))}${cmpMonths.length > 2 ? ` <button type="button" class="link-btn" data-cmp-del="${choiceKey(m)}" aria-label="${esc(monthTitle(m))} entfernen">✕</button>` : ''}</span>`).join('')}</span>
        ${cmpMonths.length < 6 ? `<select class="input select small-select" data-cmp-add aria-label="Monat hinzufügen"><option value="">+ Monat …</option>${choices.filter((m) => !selected.has(choiceKey(m))).map((m) => `<option value="${choiceKey(m)}">${esc(monthName(m))}</option>`).join('')}</select>` : ''}
        <span class="chips small" role="group" aria-label="Sortierung"><button type="button" class="chip" data-cmp-sort="change" aria-pressed="${cmpSort === 'change'}">größte Veränderung</button><button type="button" class="chip" data-cmp-sort="total" aria-pressed="${cmpSort === 'total'}">größte Beträge</button></span>
      </div>
      ${rows.length ? `<div class="cmp-summary">
        <div><span class="muted">${kind === 'expense' ? 'Gesamt' : 'Einnahmen gesamt'} ${esc(first)} → ${esc(last)}</span> <b class="${cls(totalDiff, colTotals[0])}">${money(totalDiff, code, { signed: true })}</b></div>
        ${more.length ? `<div><span class="muted">${kind === 'expense' ? 'Mehr ausgegeben' : 'Mehr eingenommen'}:</span> ${more.map(chip).join(' · ')}</div>` : ''}
        ${less.length ? `<div><span class="muted">${kind === 'expense' ? 'Weniger ausgegeben' : 'Weniger eingenommen'}:</span> ${less.map(chip).join(' · ')}</div>` : ''}
      </div>
      <div class="table-wrap"><table class="matrix cmp-matrix">
        <thead><tr><th>${D.singular}</th>${cmpMonths.map((m) => `<th class="num"${m.label === m[1] ? ` title="${esc(monthTitle(m))}"` : ''}>${fmtMonth(m.label)}${m.label.getFullYear() !== today().getFullYear() || cmpMonths.some((x) => x.label.getFullYear() !== m.label.getFullYear()) ? ` ${String(m.label.getFullYear()).slice(2)}` : ''}${running(m) ? '<small class="th-range">bis heute</small>' : ''}</th>`).join('')}<th class="num hide-sm" title="${esc(last)} ggü. ${esc(first)}">Veränderung</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><th scope="row"><a class="plain" href="${detailHref(D, r.id, kind)}">${esc(r.name)}</a><small class="cmp-diff-sm ${cls(r.diff, r.values[0])}">${Math.abs(r.diff) < 0.5 ? '±0' : money(r.diff, code, { signed: true })}</small></th>${r.values.map((v, i) => cell(r, v, i)).join('')}${diffCell(r.diff, r.values[0])}</tr>`).join('')}</tbody>
        <tfoot><tr><th>${filtered() ? 'Summe Auswahl' : 'Summe'}<small class="cmp-diff-sm ${cls(totalDiff, colTotals[0])}">${money(totalDiff, code, { signed: true })}</small></th>${colTotals.map((v) => `<td class="num"><b>${intFmt.format(v)}</b></td>`).join('')}${diffCell(totalDiff, colTotals[0])}</tr></tfoot>
      </table></div>
      <div class="legend" style="margin-top:12px"><span>Beträge in ${esc(code)} · ▲▼ ggü. dem Monat links davon · Veränderung: ${esc(last)} ggü. ${esc(first)} · ${kind === 'expense' ? 'rot = mehr ausgegeben, grün = weniger' : 'grün = mehr eingenommen, rot = weniger'}</span>${cmpMonths.some(running) ? '<span>Laufender Monat: erst bis heute – zählt daher weniger</span>' : ''}<span>Feld anklicken zeigt die Buchungen darunter</span></div>`
      : `<div class="empty">Keine ${K.label} in diesen Monaten${filtered() ? ' für die Auswahl' : ''}.</div>`}`;
  }
  $('c-compare').innerHTML = skeleton(6);
  loadCompare().catch((err) => ($('c-compare').innerHTML = `<div class="empty">Konnte nicht geladen werden: ${esc(err.message)}</div>`));
  $('c-compare').addEventListener('click', (e) => {
    const preset = e.target.closest('[data-cmp-preset]');
    const del = e.target.closest('[data-cmp-del]');
    const sortBtn = e.target.closest('[data-cmp-sort]');
    const td = e.target.closest('td[data-cmp-row]');
    if (preset) {
      cmpMonths = PRESETS.find(([k]) => k === preset.dataset.cmpPreset)[2]().map((o) => choices[o]);
    } else if (del) {
      cmpMonths = cmpMonths.filter((m) => choiceKey(m) !== del.dataset.cmpDel);
    } else if (sortBtn) {
      cmpSort = sortBtn.dataset.cmpSort;
      store('ffd-compare-sort', cmpSort);
      return renderCompare();
    } else if (td) {
      const r = cmpData.rows.find((x) => x.id === td.dataset.cmpRow);
      const m = cmpMonths[Number(td.dataset.cmpMonth)];
      $('c-compare').querySelectorAll('td.heat.selected').forEach((x) => x.classList.remove('selected'));
      td.classList.add('selected');
      return showMonthPanel(comparePanel, { dimKey, kind, rows: [r], month: m, title: r.name,
        link: `#/buchungen?q=${encodeURIComponent(D.query(r))}&type=${K.txType}&von=${isoDate(m[0])}&bis=${isoDate(m[1])}` });
    } else return;
    saveCmp();
    loadCompare();
  });
  $('c-compare').addEventListener('change', (e) => {
    if (!e.target.matches('[data-cmp-add]') || !e.target.value) return;
    const m = choices.find((x) => choiceKey(x) === e.target.value);
    if (m) cmpMonths = [...cmpMonths, m];
    saveCmp();
    loadCompare();
  });

  data.then((d) => {
    multiSelect($('c-pick'), {
      label: D.plural,
      items: d.rows.map((r) => ({ id: r.id, name: r.name, hint: intFmt.format(r.total) })),
      selected: selection,
      onChange: (next) => {
        selection = next;
        syncHash();
        rerender(d);
      },
    });

    $('c-filter').addEventListener('input', debounce((e) => {
      filter = e.target.value;
      syncHash();
      rerender(d);
    }, 200));

    view.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-csv]');
      if (!btn) return;
      const rows = d.rows.filter(matches);
      const stamp = `${isoDate(start)}_${isoDate(end)}`;
      const name = dimKey === 'tag' ? 'tags' : 'kategorien';
      if (btn.dataset.csv === 'compare') {
        if (!cmpData) return;
        downloadCsv(`monate-vergleichen-${name}-${K.param}-${cmpMonths.map(choiceKey).join('_')}.csv`, [
          [D.singular, ...cmpMonths.map(choiceKey), `Veränderung (${cmpData.code})`],
          ...cmpData.rows.filter(matches).map((r) => [r.name, ...r.values, r.values.at(-1) - r.values[0]]),
        ]);
      } else if (btn.dataset.csv === 'table') {
        downloadCsv(`${name}-${K.param}-${stamp}.csv`, [
          [D.singular, `Betrag (${d.code})`, ...(showForecast ? [`Prognose (${d.code})`] : []), 'Anteil %', `${cmp.label} (${d.code})`, 'Veränderung %', `Ø pro Monat (${d.code})`],
          ...rows.map((r) => [r.name, r.value, ...(showForecast ? [r.forecast] : []), d.total ? (r.value / d.total) * 100 : 0, r.prev, r.prev ? ((r.value - r.prev) / r.prev) * 100 : '', r.avg]),
        ]);
      } else {
        downloadCsv(`monatsmatrix-${name}-${K.param}-${stamp}.csv`, [
          [D.singular, ...months.map(([s]) => isoDate(s).slice(0, 7)), 'Ø', 'Summe'],
          ...rows.map((r) => [r.name, ...r.months, r.avg, r.total]),
        ]);
      }
    });
  }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Seite: eine Kategorie / ein Tag im Detail

export const categoryDetail = (view, ctx) => detail(view, { ...ctx, dimKey: 'category' });
export const tagDetail = (view, ctx) => detail(view, { ...ctx, dimKey: 'tag' });

async function detail(view, { period, params, id, dimKey }) {
  const D = DIMS[dimKey];
  const kind = kindFrom(params);
  const K = KINDS[kind];
  const { start, end } = period;
  const cmp = compareRange(period);
  const months = analysisMonths(period);
  const titleEl = document.getElementById('page-title');
  const showForecast = forecastActive(period);
  const isNone = String(id) === NO_CATEGORY && dimKey === 'category';
  const withGoals = dimKey === 'category' && kind === 'expense';

  view.innerHTML = `
    <div class="toolbar"><a class="back" href="${D.base}${kind === 'income' ? '?art=einnahmen' : ''}">← Alle ${D.plural}</a>
      ${withGoals ? '<div id="goal-edit" class="goal-edit"></div>' : ''}
      <span class="meta-line">${K.label} · Vergleich mit ${fmtDate(cmp.start)} – ${fmtDate(cmp.end)}</span></div>
    <div class="grid">
      <section class="card span-3" id="d-total"></section>
      <section class="card span-3" id="d-avg"></section>
      <section class="card span-3" id="d-count"></section>
      <section class="card span-3" id="d-per"></section>
      ${dimKey === 'tag' ? card('d-project', 'Als Projekt: alles mit diesem Tag', { meta: 'gesamte Zeit, unabhängig vom Zeitraum' }) : ''}
      ${card('d-chart', 'Monatsverlauf', { meta: `${fmtMonth(months[0].label)} – ${fmtMonth(months.at(-1).label)}${months[0].label === months[0][1] ? ' · Gehaltsmonate' : ''}` })}
      ${isNone && kind === 'expense' ? card('d-suggest', 'Vorschläge zum Kategorisieren', { filter: true, meta: '<span id="d-suggest-meta"></span>' }) : ''}
      ${card('d-dist', 'Verteilung', { meta: esc(period.label) })}
      ${card('d-cal', 'Kalender', { meta: '<span id="d-cal-meta">letzte 12 Monate</span>' })}
      ${card('d-partners', K.partner, { span: 'span-5', filter: true })}
      ${card('d-tx', 'Buchungen', { span: 'span-7', filter: true, meta: '<span id="d-sort"></span>' })}
    </div>`;
  const $ = (sel) => view.querySelector(`#${sel}`);
  $('d-chart').insertAdjacentHTML('afterend', '<div class="month-panel" hidden></div>');
  const detailPanel = $('d-chart').nextElementSibling;

  const totals = Promise.all([
    dimTotals(dimKey, kind, start, end),
    dimTotals(dimKey, kind, cmp.start, cmp.end),
    Promise.all(months.map(([s, e]) => dimTotals(dimKey, kind, s, e))),
    showForecast ? forecastRemainder(dimKey, kind, period) : null,
    withGoals ? loadGoals() : {},
  ]).then(([cur, prev, matrix, remainder, goals]) => {
    const all = [...cur, ...prev, ...matrix.flat()];
    const own = all.filter((c) => c.id === String(id));
    const code = mainCurrency(own, 'code');
    const value = (list) => list.find((c) => c.id === String(id) && c.code === code)?.value || 0;
    const v = value(cur);
    const monthsV = matrix.map(value);
    return {
      code, name: own[0]?.name, value: v, prev: value(prev), months: monthsV,
      typical: typicalMonth(monthsV), forecast: remainder ? v + remainder(String(id), code) : null,
      goal: goals[String(id)]?.amount ?? null,
    };
  });

  // Name früh bestimmen – für Titel und Buchungsfilter
  const nameP = totals.then(async (d) => d.name || (isNone ? 'Ohne Kategorie' : await D.lookupName(id).catch(() => null)) || String(id));

  // Buchungen des Zeitraums (der Server hält sie je Monat bereit) – hier nur nach Kategorie bzw. Tag filtern.
  // So erscheinen auch automatisch zugeordnete Buchungen bei ihrer Kategorie.
  if (dimKey === 'tag') projectCard($('d-project'), id, nameP);
  const txs = nameP.then((name) =>
    api.getAll('transactions', { start, end, type: K.txType }).then((groups) =>
      api.flattenTransactions(groups).filter((t) => t.type === K.txType && (isNone ? !t.category_name : D.belongs(t, id, name)))));

  // Kalender der letzten 12 Monate (unabhängig vom Zeitraum): an welchen Tagen fällt das an?
  const calEnd = today();
  const calStart = new Date(calEnd.getFullYear(), calEnd.getMonth() - 11, 1);
  fill($('d-cal'), () => nameP.then((name) => api.getAll('transactions', { start: calStart, end: calEnd, type: K.txType }).then((groups) =>
    api.flattenTransactions(groups).filter((t) => t.type === K.txType && (isNone ? !t.category_name : D.belongs(t, id, name))))), (el, list) => {
    const info = spendCalendar(el, list, { first: calStart, last: new Date(calEnd.getFullYear(), calEnd.getMonth() + 1, 0), end: calEnd, noun: K.label });
    const active = info.days - info.freeDays;
    const meta = view.querySelector('#d-cal-meta');
    if (meta) meta.textContent = `letzte 12 Monate · an ${active} von ${info.days} Tagen`;
  }, skeleton(3, 30));

  nameP.then((name) => {
    if (view.contains($('d-total'))) {
      titleEl.textContent = name;
      document.title = `${name} · Firefly Dashboard`;
    }
  }).catch(() => {});

  // Monatsziel festlegen / ändern
  if (withGoals) {
    const host = $('goal-edit');
    Promise.all([loadGoals(), nameP, totals]).then(([goals, name, t]) => {
      const goal = goals[String(id)];
      const show = (editing) => {
        host.innerHTML = editing
          ? `<form class="goal-form"><label>Monatsziel <input type="number" min="1" step="1" inputmode="decimal" value="${goal ? goal.amount : Math.round((sum(t.months, (x) => x) / months.length) / 10) * 10 || ''}"> €</label>
              <button class="btn primary">Speichern</button>${goal ? '<button type="button" class="btn" data-remove>Entfernen</button>' : ''}<button type="button" class="btn" data-cancel>Abbrechen</button></form>`
          : `<button class="chip" data-edit>${goal ? `Ziel: ${money(goal.amount, t.code)} / ${period.model?.isSalary ? 'Gehaltsmonat' : 'Monat'} ✎` : '+ Monatsziel festlegen'}</button>`;
        if (editing) host.querySelector('input').select();
      };
      show(params.get('ziel') === '1');
      // nach dem Speichern ohne ?ziel=1 neu anzeigen, sonst öffnet sich der Editor wieder
      const done = () => {
        const qs = new URLSearchParams(params);
        qs.delete('ziel');
        history.replaceState(null, '', `${detailHref(D, id, kind).split('?')[0]}${qs.toString() ? `?${qs}` : ''}`);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
      host.addEventListener('click', async (e) => {
        if (e.target.closest('[data-edit]')) show(true);
        if (e.target.closest('[data-cancel]')) show(false);
        if (e.target.closest('[data-remove]')) {
          await saveGoal(String(id), name, 0);
          done();
        }
      });
      host.addEventListener('submit', async (e) => {
        e.preventDefault();
        const amount = Number(host.querySelector('input').value);
        if (amount > 0) {
          await saveGoal(String(id), name, amount);
          done();
        }
      });
    }).catch(() => {});
  }

  // Vorschläge für Buchungen ohne Kategorie: ähnliche, bereits kategorisierte Buchungen
  if (isNone && kind === 'expense') {
    const catNames = api.getAll('categories').then((l) => l.map((c) => ({ id: c.id, name: c.attributes.name }))).catch(() => []);
    fill($('d-suggest'), () => Promise.all([txs, loadReference(), categorizeAction(), catNames]), (el, [list, ref, action, cats]) => {
      const suggestions = suggestCategories(list, ref);
      $('d-suggest-meta').textContent = `${suggestions.filter((x) => x.category).length} von ${list.length} mit Vorschlag`;
      if (!list.length) return (el.innerHTML = '<div class="empty">Alles kategorisiert. 🎉</div>');
      const ff = window.FFD_CONFIG?.fireflyUrl;
      // gleiche Händler zusammen anbieten („alle 5 von REWE“) – nicht für PayPal & Co. ohne Händler im Text
      const groups = new Map();
      suggestions.forEach((x, i) => {
        const m = merchantOf(x.t);
        x.group = m.key && !m.key.startsWith('via:') ? m.key : `#${i}`;
        x.merchant = m.name;
        groups.set(x.group, [...(groups.get(x.group) || []), i]);
      });
      const idOf = (name) => cats.find((c) => c.name.toLowerCase() === name.toLowerCase());
      const done = new Set();
      el.innerHTML = `<datalist id="d-suggest-cats">${cats.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist>
        <div class="table-wrap scroll"><table class="suggest-table"><tbody>${suggestions
        .map((x, i) => {
          const same = groups.get(x.group);
          return `<tr ${txAttrs(i)} data-row="${i}">
          <td class="date">${fmtDate(x.t.date)}</td>
          <td><div class="desc">${esc(x.t.description)}</div><div class="flow">${esc(counterparty(x.t))} · ${money(x.t.amount, x.t.currency_code)}</div>
            ${x.category
              ? `<div class="flow"><span class="badge ${x.confidence >= 80 ? 'good' : 'warn'}">${esc(x.category)}</span> <span class="muted">${x.confidence} % · ${esc(x.reason)}</span></div>`
              : '<div class="flow muted">kein Vorschlag</div>'}</td>
          <td class="suggest-actions">${action
            ? `<form class="sug-form" data-apply="${i}">
                <div class="sug-line"><input class="input" name="cat" list="d-suggest-cats" value="${esc(x.category || '')}" placeholder="Kategorie wählen …" aria-label="Kategorie für ${esc(x.t.description)}" required>
                <button class="btn small">Setzen</button></div>
                ${same.length > 1 ? `<label class="sug-all"><input type="checkbox" name="all" checked> alle ${same.length} von „${esc(x.merchant)}“</label>` : ''}
              </form>`
            : ''}
            ${ff ? `<a class="link-btn" href="${esc(ff)}/transactions/edit/${encodeURIComponent(x.t.groupId)}" target="_blank" rel="noopener">In Firefly ↗</a>` : ''}
          </td></tr>`;
        })
        .join('')}</tbody></table></div>
        <div class="legend" style="margin-top:12px"><span>${action
          ? `„Setzen“ startet die Automation „${esc(action.name)}“ – sie setzt die Kategorie in Firefly, bei „alle … von“ für alle gleichen Buchungen dieser Liste. Beim Tippen zeigt die Liste, welche Kategorien es schon gibt.`
          : 'Tipp: Mit einer Automation „Kategorie übernehmen“ (n8n) lassen sich Vorschläge per Klick in Firefly eintragen.'}
          Damit auch künftige Buchungen eines Händlers automatisch eine Kategorie bekommen: <a href="#/zuordnen">Zuordnen</a> (dort auch als Firefly-Regel). Zeile anklicken zeigt alle Details.</span></div>`;
      bindTxDetails(el, (i) => suggestions[Number(i)]?.t);
      // Klicks im Formular sollen nicht die Buchungsdetails öffnen
      el.querySelectorAll('.sug-form').forEach((f) => f.addEventListener('click', (e) => e.stopPropagation()));
      el.addEventListener('submit', async (e) => {
        const form = e.target.closest('[data-apply]');
        if (!form) return;
        e.preventDefault();
        const x = suggestions[Number(form.dataset.apply)];
        const name = form.cat.value.trim();
        if (!name) return;
        const known = idOf(name);
        const label = known ? known.name : name;
        const rows = (form.all?.checked ? groups.get(x.group) : [Number(form.dataset.apply)]).filter((i) => !done.has(i));
        const btn = form.querySelector('button');
        btn.disabled = true;
        let ok = 0;
        for (const i of rows) {
          btn.textContent = rows.length > 1 ? `${ok + 1}/${rows.length} …` : 'Sende …';
          try {
            const res = await setCategory(action, suggestions[i].t, label, known?.id ?? null);
            if (!res.ok) continue;
            ok += 1;
            done.add(i);
            // erledigte Buchung verschwindet – so sieht man, dass es weniger werden
            el.querySelector(`tr[data-row="${i}"]`)?.remove();
          } catch { /* nächste Buchung */ }
        }
        const left = suggestions.length - done.size;
        $('d-suggest-meta').textContent = left ? `noch ${left} offen · ${done.size} erledigt` : `${done.size} erledigt`;
        if (!left) el.querySelector('.table-wrap').outerHTML = `<div class="empty">Alle ${done.size} kategorisiert. 🎉 Firefly übernimmt die Änderungen gleich – die Seite zeigt sie beim nächsten Laden.</div>`;
        if (ok < rows.length) {
          btn.disabled = false;
          btn.textContent = ok ? `${ok}/${rows.length} – nochmal` : 'Fehler – nochmal';
        }
        if (!known && ok) {
          cats.push({ id: null, name: label });
          el.querySelector('#d-suggest-cats')?.insertAdjacentHTML('beforeend', `<option value="${esc(label)}">`);
        }
      });
    }, skeleton(5));
  }

  const tile = (sel, loader, render) => fill($(sel), loader, render, skeleton(2, 22));
  tile('d-total', () => totals, (el, d) =>
    (el.innerHTML = stat(`${K.label} im Zeitraum`, money(d.value, d.code),
      `${delta(d.value, d.prev, kind, d.code)} ggü. ${cmp.label} (${money(d.prev, d.code)})${d.forecast !== null ? `<br><span class="forecast">≈ ${money(d.forecast, d.code)} bis ${fmtDate(end, { day: 'numeric', month: 'short' })}</span>` : ''}`)
      + (d.goal ? goalBar(d.value, d.goal, period, d.code, d.forecast) : '')));
  tile('d-avg', () => totals, (el, d) => {
    const avg = sum(d.months, (x) => x) / months.length;
    const odd = d.months.map((v, i) => [v, i]).filter(([v]) => isOutlier(v, d.typical));
    const max = Math.max(...d.months);
    const sub = odd.length
      ? `Auffällig: ${odd.slice(-3).map(([v, i]) => `${fmtMonth(months[i].label)} (${pctSigned.format(v / d.typical - 1)})`).join(', ')}`
      : max ? `Spitze: ${fmtMonth(months[d.months.indexOf(max)].label)} mit ${money(max, d.code)}` : `über ${months.length} Monate`;
    el.innerHTML = stat('Ø pro Monat', money(avg, d.code), sub);
  });
  tile('d-count', () => txs, (el, list) =>
    (el.innerHTML = stat('Buchungen', intFmt.format(list.length), esc(period.label))));
  tile('d-per', () => txs, (el, list) => {
    const code = mainCurrency(list);
    const own = list.filter((t) => t.currency_code === code);
    const biggest = [...own].sort((a, b) => b.amount - a.amount)[0];
    el.innerHTML = stat('Ø pro Buchung', money(own.length ? sum(own, (t) => t.amount) / own.length : 0, code),
      biggest ? `Größte: ${money(biggest.amount, code)} (${fmtDate(biggest.date, { day: 'numeric', month: 'short' })})` : '');
  });

  fill($('d-chart'), () => Promise.all([totals, nameP]), (el, [d, name]) => {
    const avg = sum(d.months, (x) => x) / months.length;
    const base = seriesColor(kind === 'income' ? 2 : 0);
    const inPeriod = months.map(([s, e]) => e >= start && s <= end);
    const series = [{ label: K.label, data: d.months, color: inPeriod.map((p) => (p ? base : `${base}55`)) }];
    // Prognose als heller Aufsatz auf den laufenden Monat
    const extra = d.forecast !== null ? Math.max(0, d.forecast - d.value) : 0;
    if (extra) series.push({ label: 'Prognose (noch erwartet)', data: months.map((_, i) => (i === months.length - 1 ? extra : 0)), color: `${base}33` });
    el.innerHTML = `<div class="legend"><span><i style="background:${base}"></i>im gewählten Zeitraum</span><span><i style="background:${base}55"></i>davor</span>
      ${extra ? `<span><i style="background:${base}33;outline:1px dashed ${base}"></i>Prognose</span>` : ''}
      ${d.months.some((v) => isOutlier(v, d.typical)) ? '<span><i class="outlier-key"></i>auffälliger Monat</span>' : ''}
      ${d.goal ? `<span><i class="line-key goal"></i>Ziel ${money(d.goal, d.code)}</span>` : ''}<span>Ø <b>&nbsp;${money(avg, d.code)}</b> pro Monat</span></div>
      <div class="chart-box" style="margin-top:12px"><canvas aria-label="${esc(K.label)} je Monat"></canvas></div>
      <div class="legend" style="margin-top:8px"><span>Balken anklicken zeigt die Buchungen des Monats darunter</span></div>`;
    const q = D.query({ id: String(id), name });
    const chart = barChart(el.querySelector('canvas'), {
      labels: months.map((m) => m.label), series, currency: d.code, average: avg, goal: d.goal, stacked: Boolean(extra),
      onClick: (i) => showMonthPanel(detailPanel, {
        dimKey, kind, rows: [{ id: String(id), name }], month: months[i], title: name,
        link: `#/buchungen?q=${encodeURIComponent(q)}&type=${K.txType}&von=${isoDate(months[i][0])}&bis=${isoDate(months[i][1])}`,
      }),
    });
    // Auffällige Monate mit Rahmen in Warnfarbe markieren (zusätzlich zum Text oben)
    const ds = chart.data.datasets[0];
    ds.borderColor = d.months.map((v) => (isOutlier(v, d.typical) ? cssVar('--status-warning') : 'transparent'));
    ds.borderWidth = d.months.map((v) => (isOutlier(v, d.typical) ? 2 : 0));
    ds.borderSkipped = false;
    chart.update('none');
  }, skeleton(1, 280));

  fill($('d-dist'), () => txs, (el, list) => {
    const code = mainCurrency(list);
    const own = list.filter((t) => t.currency_code === code);
    if (!own.length) return (el.innerHTML = '<div class="empty">Keine Buchungen im Zeitraum.</div>');
    el.innerHTML = `<div class="dist-grid">
      <div><h3 class="sub-h">Nach Wochentag</h3><div class="chart-box short"><canvas></canvas></div></div>
      <div><h3 class="sub-h">Nach Betragshöhe <span class="muted">(Anzahl Buchungen)</span></h3><div class="chart-box short"><canvas></canvas></div></div></div>`;
    const [c1, c2] = el.querySelectorAll('canvas');
    const color = seriesColor(kind === 'income' ? 2 : 0);
    weekdayChart(c1, own, code, color);
    sizeChart(c2, own, code, color);
  }, skeleton(1, 200));

  fill($('d-partners'), () => txs, (el, list) => {
    const code = mainCurrency(list);
    const groups = new Map();
    for (const t of list.filter((x) => x.currency_code === code)) {
      const key = counterparty(t) || '–';
      const g = groups.get(key) || { name: key, value: 0, count: 0 };
      g.value += t.amount;
      g.count += 1;
      groups.set(key, g);
    }
    const items = [...groups.values()].sort((a, b) => b.value - a.value);
    if (!items.length) return (el.innerHTML = '<div class="empty">Keine Buchungen im Zeitraum.</div>');
    const total = sum(items, (x) => x.value);
    const max = items[0].value;
    el.innerHTML = `<div class="bars scroll">${items
      .map((g) => `<div class="bar-row"><a class="name" href="#/empfaenger/${encodeURIComponent(g.name)}" title="${esc(g.name)}">${esc(g.name)}</a>
        <div class="track"><div class="fill" style="width:${(g.value / max) * 100}%"></div></div>
        <div class="val">${money(g.value, code)}<small>${g.count}× · ${percent(g.value / total)}</small></div></div>`)
      .join('')}</div>`;
  });

  let order = 'date';
  fill($('d-tx'), () => txs, (el, list) => {
    const render = () => {
      const rows = [...list].sort((a, b) => (order === 'date' ? String(b.date).localeCompare(String(a.date)) : b.amount - a.amount));
      $('d-sort').innerHTML = `<button class="link-btn" data-order="date" aria-pressed="${order === 'date'}">Neueste</button> · <button class="link-btn" data-order="amount" aria-pressed="${order === 'amount'}">Größte</button>`;
      el.innerHTML = rows.length
        ? `<div class="table-wrap scroll"><table><tbody>${rows
          .slice(0, 300)
          .map((t, i) => `<tr ${txAttrs(i)}><td class="date">${fmtDate(t.date)}</td>
            <td><div class="desc">${esc(t.description)}</div><div class="flow">${esc(counterparty(t))}${dimKey === 'tag' && t.category_name ? ` · ${esc(t.category_name)}` : ''}</div></td>
            <td class="num">${signedAmount(t)}</td></tr>`)
          .join('')}</tbody></table></div>${rows.length > 300 ? `<div class="legend" style="margin-top:12px"><span>Die ersten 300 von ${rows.length} Buchungen</span></div>` : ''}`
        : '<div class="empty">Keine Buchungen im Zeitraum.</div>';
      bindTxDetails(el, (i) => rows[Number(i)]);
    };
    render();
    view.querySelector('#d-sort').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-order]');
      if (!btn) return;
      order = btn.dataset.order;
      render();
    });
  }, skeleton(6));
}

// ---------------------------------------------------------------------------
// Kategorisierungshilfe

/** Kategorisierte Ausgaben der letzten 24 Monate als Vergleichsbasis (gleicher Cache wie „Wiederkehrend“). */
function loadReference() {
  const t0 = today();
  const from = new Date(t0.getFullYear(), t0.getMonth() - 24, 1);
  return api.getAll('transactions', { start: from, end: t0, type: 'withdrawal' })
    .then((groups) => api.flattenTransactions(groups).filter((t) => t.category_name));
}

const categorizeAction = () => actionFor('categorize');

const normName = (s) => String(s || '').toLowerCase().replace(/[0-9]+/g, ' ').replace(/[^\p{L} ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/**
 * Schlägt je Buchung eine Kategorie vor: zuerst nach gleichem Empfänger,
 * sonst nach den ersten Wörtern des Buchungstexts. Sicherheit = Anteil der
 * passenden früheren Buchungen mit dieser Kategorie.
 */
function suggestCategories(list, reference) {
  const index = (keyOf) => {
    const map = new Map();
    for (const t of reference) {
      const key = keyOf(t);
      if (!key) continue;
      const m = map.get(key) || new Map();
      const c = m.get(t.category_name) || { n: 0, id: t.category_id };
      c.n += 1;
      m.set(t.category_name, c);
      map.set(key, m);
    }
    return map;
  };
  const byParty = index((t) => normName(t.destination_name));
  const firstWords = (t) => normName(t.description).split(' ').slice(0, 2).join(' ');
  const byText = index((t) => (firstWords(t).length > 3 ? firstWords(t) : ''));
  const best = (m) => {
    if (!m) return null;
    const total = [...m.values()].reduce((a, c) => a + c.n, 0);
    const [name, c] = [...m].sort((a, b) => b[1].n - a[1].n)[0];
    return { name, id: c.id, n: c.n, total, share: c.n / total };
  };
  return list
    .map((t) => {
      const party = best(byParty.get(normName(t.destination_name)));
      const text = best(byText.get(firstWords(t)));
      const pick = party && party.n >= 2 && party.share >= 0.6 ? { ...party, how: `${party.n}× bei „${t.destination_name}“` }
        : text && text.n >= 2 && text.share >= 0.6 ? { ...text, how: `${text.n}× ähnlicher Text „${firstWords(t)}“` } : null;
      return {
        t,
        category: pick?.name || null,
        categoryId: pick?.id ?? null,
        confidence: pick ? Math.round(pick.share * 100) : 0,
        reason: pick ? `bisher ${pick.how}` : '',
      };
    })
    .sort((a, b) => b.confidence - a.confidence || String(b.t.date).localeCompare(String(a.t.date)));
}

// ---------------------------------------------------------------------------
// Tag als Projekt („Urlaub Italien“, „Renovierung Bad“): alle Buchungen mit dem Tag über die ganze Zeit

/** Kennzahlen eines Projekts aus seinen Buchungen. Rein rechnerisch. */
export function projectSummary(txs, code) {
  const own = txs.filter((t) => t.currency_code === code && (t.type === 'withdrawal' || t.type === 'deposit'));
  const out = own.filter((t) => t.type === 'withdrawal');
  const back = own.filter((t) => t.type === 'deposit');
  const dates = own.map((t) => String(t.date).slice(0, 10)).sort();
  const cats = new Map();
  for (const t of out) {
    const k = t.category_name || 'Ohne Kategorie';
    cats.set(k, (cats.get(k) || 0) + Number(t.amount));
  }
  const months = new Map();
  for (const t of out) {
    const k = String(t.date).slice(0, 7);
    months.set(k, (months.get(k) || 0) + Number(t.amount));
  }
  return {
    spent: sum(out, (t) => Number(t.amount)),
    refunded: sum(back, (t) => Number(t.amount)),
    count: own.length,
    first: dates[0] || null,
    last: dates.at(-1) || null,
    categories: [...cats].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    months: [...months].sort((a, b) => a[0].localeCompare(b[0])),
    biggest: [...out].sort((a, b) => b.amount - a.amount).slice(0, 5),
  };
}

function projectCard(el, id, nameP) {
  fill(el, () => api.getAll(`tags/${encodeURIComponent(id)}/transactions`, { start: '1970-01-01', end: today() }).then(api.flattenTransactions), (box, txs) => {
    const code = mainCurrency(txs);
    const p = projectSummary(txs, code);
    if (!p.count) return (box.innerHTML = '<div class="empty">Keine Ein- oder Ausgaben mit diesem Tag.</div>');
    const days = p.first ? Math.round((new Date(p.last) - new Date(p.first)) / 86_400_000) + 1 : 0;
    const span = p.first === p.last ? fmtDate(p.first) : `${fmtDate(p.first)} – ${fmtDate(p.last)}`;
    const net = p.spent - p.refunded;
    nameP.then((name) => {
      const h = el.closest('.card')?.querySelector('h2 .card-fold span');
      if (h && name) h.textContent = `Projekt „${name}“: alles mit diesem Tag`;
    }).catch(() => {});
    box.innerHTML = `<div class="legend worth-stats">
        <span>Kosten gesamt <b>&nbsp;${money(net, code)}</b>${p.refunded ? `&nbsp;(${money(p.spent, code)} ausgegeben, ${money(p.refunded, code)} zurück)` : ''}</span>
        <span>Zeitraum <b>&nbsp;${span}</b>${days > 1 ? `&nbsp;(${days} Tage)` : ''}</span>
        <span>Buchungen <b>&nbsp;${p.count}</b></span>
        ${p.months.length > 1 ? `<span>verteilt auf <b>&nbsp;${p.months.length} Monate</b></span>` : ''}
      </div>
      ${p.categories.length ? `<h3 class="sub-h" style="margin-top:14px">Wofür</h3>${shareStrip(p.categories, { code })}` : ''}
      ${p.biggest.length ? `<h3 class="sub-h" style="margin-top:14px">Größte Posten</h3><div class="list">${p.biggest.map((t) => `<div class="row" ${txAttrs(`${t.groupId}|${t.transaction_journal_id}`)}>
          <div style="min-width:0"><div class="title">${esc(t.description)}</div><div class="subtitle">${fmtDate(t.date)} · ${esc(counterparty(t) || '')}${t.category_name ? ` · ${esc(t.category_name)}` : ''}</div></div>
          <div class="amount">${money(t.amount, code)}</div></div>`).join('')}</div>` : ''}`;
    const byKey = new Map(txs.map((t) => [`${t.groupId}|${t.transaction_journal_id}`, t]));
    bindTxDetails(box, (key) => byKey.get(key));
  }, skeleton(3));
}

// Monatsbericht: ein Monat auf einer Seite – zum Lesen, Drucken oder als PDF speichern.
// Einnahmen, Ausgaben, Sparquote, Vergleich mit Vormonat und Vorjahresmonat, Kategorien gegen
// den Schnitt, Auffälliges, größte Ausgaben, Preisänderungen und neue feste Zahlungen.

import * as api from './api.js';
import { money, percent, esc, fmtDate, today, isoDate, monthModel, payday, storage, store } from './util.js';
import { sum, mainCurrency, skeleton } from './common.js';
import { categoryTotals } from './categories.js';
import { loadRecurring } from './recurring.js';
import { priceChanges } from './prices.js';

const MONTH_NAME = (d) => d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });

/** Summen je Währung (insight/…/total). */
const totalOf = (kind, start, end) => api.get(`insight/${kind}/total`, { start, end })
  .then((list) => new Map((list || []).map((x) => [x.currency_code, Math.abs(Number(x.difference_float ?? x.difference))])));

export async function monthReport(view, { params }) {
  const salary = params.has('gehalt') ? params.get('gehalt') === '1' : storage('ffd-report-salary', '0') === '1';
  store('ffd-report-salary', salary ? '1' : '0');
  const M = monthModel(salary ? payday() : 1);
  const t0 = today();
  // Standard: der letzte abgeschlossene Monat
  const curKey = M.keyOf(t0);
  const lastDone = M.range(curKey, -1);
  const wanted = /^\d{4}-\d{2}$/.test(params.get('monat') || '') ? new Date(`${params.get('monat')}-01T00:00:00`) : null;
  const key = wanted ? new Date(wanted.getFullYear(), wanted.getMonth(), 1) : M.keyOf(lastDone[0]);
  const [start, end] = M.range(key);
  const running = t0 <= end;
  const label = M.range(key).label;
  const title = salary ? `Gehaltsmonat ${MONTH_NAME(label)}` : MONTH_NAME(label);
  const choices = Array.from({ length: 25 }, (_, i) => M.range(curKey, -i));
  const href = (changes) => {
    const qs = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => qs.set(k, v));
    return `#/bericht?${qs}`;
  };
  const ym = (d) => isoDate(d).slice(0, 7);

  document.getElementById('page-title').textContent = 'Monatsbericht';
  view.innerHTML = `
    <div class="toolbar report-tools">
      <select id="rp-month" class="input select" aria-label="Monat">${choices.map((r) => `<option value="${ym(r[0])}"${ym(r[0]) === ym(key) ? ' selected' : ''}>${esc(MONTH_NAME(r.label))}${t0 <= r[1] ? ' (läuft)' : ''}</option>`).join('')}</select>
      <div class="chips" role="group" aria-label="Monatsart">
        <a class="chip" href="${href({ gehalt: '0', monat: '' })}" aria-pressed="${!salary}">Kalendermonat</a>
        <a class="chip" href="${href({ gehalt: '1', monat: '' })}" aria-pressed="${salary}">Gehaltsmonat</a>
      </div>
      <button class="btn small" type="button" id="rp-print">Drucken / als PDF</button>
    </div>
    <article class="card report" id="rp">${skeleton(8)}</article>`;
  view.querySelector('#rp-month').addEventListener('change', (e) => (location.hash = href({ monat: e.target.value })));
  view.querySelector('#rp-print').addEventListener('click', () => window.print());

  const prev = M.range(key, -1);
  const yearAgo = M.range(key, -12);
  const last12 = Array.from({ length: 12 }, (_, i) => M.range(key, -i - 1));
  const [inc, out, pInc, pOut, yInc, yOut, cats, yCats, histCats, txGroups, rec, net] = await Promise.all([
    totalOf('income', start, end), totalOf('expense', start, end),
    totalOf('income', ...prev), totalOf('expense', ...prev),
    totalOf('income', ...yearAgo), totalOf('expense', ...yearAgo),
    categoryTotals('expense', start, end), categoryTotals('expense', ...yearAgo),
    Promise.all(last12.map(([s, e]) => categoryTotals('expense', s, e))),
    api.getAll('transactions', { start, end, type: 'withdrawal' }),
    loadRecurring('expense').catch(() => null),
    api.get('summary/basic', { start: end > t0 ? t0 : end, end: end > t0 ? t0 : end }).catch(() => null),
  ]).catch((err) => {
    view.querySelector('#rp').innerHTML = `<div class="empty">Bericht konnte nicht geladen werden: ${esc(err.message)}</div>`;
    return [];
  });
  if (!inc || !view.isConnected) return;

  const txs = api.flattenTransactions(txGroups).filter((t) => t.type === 'withdrawal');
  const code = mainCurrency([...cats, ...txs.map((t) => ({ code: t.currency_code }))], 'code');
  const vIn = inc.get(code) || 0;
  const vOut = out.get(code) || 0;
  const saved = vIn - vOut;
  const rate = vIn > 0 ? saved / vIn : null;
  const pctChange = (a, b) => (b ? (a - b) / b : null);
  const deltaTxt = (a, b, kind) => {
    const p = pctChange(a, b);
    if (p === null) return '<span class="muted">–</span>';
    const bad = kind === 'expense' ? p > 0.05 : p < -0.05;
    const good = kind === 'expense' ? p < -0.05 : p > 0.05;
    return `<span class="${bad ? 'bad' : good ? 'good' : 'muted'}">${p > 0 ? '+' : ''}${Math.round(p * 100)} %</span>`;
  };
  const netWorth = net ? Object.entries(net).find(([k]) => k === `net-worth-in-${code}`)?.[1]?.monetary_value : null;

  // Kategorien: Monat ggü. Ø der 12 Monate davor und dem Vorjahresmonat
  const val = (list, name) => list.find((c) => c.name === name && c.code === code)?.value || 0;
  const names = [...new Set(cats.filter((c) => c.code === code).map((c) => c.name))];
  const rows = names.map((name) => {
    const v = val(cats, name);
    const hist = histCats.map((l) => val(l, name));
    const avg = sum(hist, (x) => x) / hist.length;
    return { name, id: cats.find((c) => c.name === name)?.id, v, avg, y: val(yCats, name), share: vOut ? v / vOut : 0 };
  }).sort((a, b) => b.v - a.v);
  // auffällig: mind. 50 % über dem Schnitt und mind. 30 € mehr
  const unusual = rows.filter((r) => r.avg > 0 && r.v > r.avg * 1.5 && r.v - r.avg >= 30).slice(0, 5);
  const fresh = rows.filter((r) => r.avg === 0 && r.v >= 30).slice(0, 3);
  const biggest = [...txs].filter((t) => t.currency_code === code).sort((a, b) => b.amount - a.amount).slice(0, 10);

  // feste Zahlungen: Preisänderungen und neue im Monat
  const s = isoDate(start);
  const e = isoDate(end);
  const priced = rec ? priceChanges(rec.items, end > t0 ? t0 : end).changes.flatMap((c) => c.steps.filter((st) => st.date >= s && st.date <= e).map((st) => ({ name: c.item.name, ...st }))) : [];
  const newFixed = rec ? rec.items.filter((r) => r.history?.length && r.history[0][0] >= s && r.history[0][0] <= e) : [];

  const avgOut = sum(histCats, (l) => sum(l.filter((c) => c.code === code), (c) => c.value)) / histCats.length;
  const stat = (lbl, value, sub = '') => `<div class="rp-kpi"><span>${lbl}</span><b>${value}</b><small>${sub}</small></div>`;
  const insights = [
    rate !== null && `${rate >= 0 ? 'Gespart' : 'Mehr ausgegeben als eingenommen'}: <b>${money(Math.abs(saved), code)}</b> (${percent(Math.abs(rate))} der Einnahmen).`,
    avgOut > 0 && `Ausgaben ${Math.abs(pctChange(vOut, avgOut)) < 0.05 ? 'im üblichen Rahmen' : `${vOut > avgOut ? '+' : '−'}${Math.round(Math.abs(pctChange(vOut, avgOut)) * 100)} % ggü. dem Schnitt`} der letzten 12 Monate (Ø ${money(avgOut, code)}).`,
    rows[0] && `Größter Posten: <b>${esc(rows[0].name)}</b> mit ${money(rows[0].v, code)} (${percent(rows[0].share)}).`,
    ...unusual.map((r) => `<b>${esc(r.name)}</b> deutlich über dem Schnitt: ${money(r.v, code)} statt Ø ${money(r.avg, code)}.`),
    ...fresh.map((r) => `Neu in diesem Monat: <b>${esc(r.name)}</b> (${money(r.v, code)}).`),
    ...priced.map((p) => `Preisänderung <b>${esc(p.name)}</b>: ${money(p.from, code)} → ${money(p.to, code)} (${fmtDate(p.date)}).`),
    ...newFixed.slice(0, 3).map((r) => `Neue feste Zahlung: <b>${esc(r.name)}</b>, ${money(r.amount, r.code)} ${esc(r.rhythm.label)}.`),
  ].filter(Boolean);

  view.querySelector('#rp').innerHTML = `
    <header class="rp-head">
      <div><h2>${esc(title)}</h2><div class="muted">${fmtDate(start)} – ${fmtDate(end)}${running ? ' · läuft noch' : ''}</div></div>
      <div class="muted rp-stamp">Firefly Dashboard · erstellt am ${fmtDate(t0)}</div>
    </header>
    <section class="rp-kpis">
      ${stat('Einnahmen', `<span class="good">${money(vIn, code)}</span>`, `Vormonat ${deltaTxt(vIn, pInc.get(code) || 0, 'income')} · Vorjahr ${deltaTxt(vIn, yInc.get(code) || 0, 'income')}`)}
      ${stat('Ausgaben', money(vOut, code), `Vormonat ${deltaTxt(vOut, pOut.get(code) || 0, 'expense')} · Vorjahr ${deltaTxt(vOut, yOut.get(code) || 0, 'expense')}`)}
      ${stat('Saldo', money(saved, code, { signed: true }), rate === null ? '' : `Sparquote <span class="${rate >= 0 ? 'good' : 'bad'}">${percent(rate)}</span>`)}
      ${netWorth !== null && netWorth !== undefined ? stat('Nettovermögen', money(Number(netWorth), code), `Stand ${fmtDate(end > t0 ? t0 : end)}`) : ''}
    </section>
    ${insights.length ? `<section><h3 class="sub-h">Das Wichtigste</h3><ul class="rp-list">${insights.map((x) => `<li>${x}</li>`).join('')}</ul></section>` : ''}
    <section><h3 class="sub-h">Ausgaben nach Kategorie</h3>
      ${rows.length ? `<div class="table-wrap"><table class="rp-table"><thead><tr><th>Kategorie</th><th class="num">Betrag</th><th class="num">Anteil</th><th class="num hide-sm">Ø 12 Monate</th><th class="num">ggü. Ø</th><th class="num hide-sm">Vorjahresmonat</th></tr></thead><tbody>
        ${rows.slice(0, 15).map((r) => `<tr style="cursor:default"><td>${r.id ? `<a class="plain" href="#/kategorien/${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : esc(r.name)}</td><td class="num"><b>${money(r.v, code)}</b></td>
          <td class="num">${percent(r.share)}</td><td class="num hide-sm muted">${money(r.avg, code)}</td><td class="num">${deltaTxt(r.v, r.avg, 'expense')}</td><td class="num hide-sm muted">${r.y ? money(r.y, code) : '–'}</td></tr>`).join('')}
        ${rows.length > 15 ? `<tr style="cursor:default"><td class="muted">${rows.length - 15} weitere</td><td class="num">${money(sum(rows.slice(15), (r) => r.v), code)}</td><td colspan="4"></td></tr>` : ''}
      </tbody></table></div>` : '<div class="empty">Keine Ausgaben in diesem Monat.</div>'}
    </section>
    ${biggest.length ? `<section><h3 class="sub-h">Größte Ausgaben</h3><div class="table-wrap"><table class="rp-table"><tbody>
      ${biggest.map((t) => `<tr style="cursor:default"><td class="date">${fmtDate(t.date)}</td><td>${esc(t.description)}<div class="flow">${esc(t.destination_name || '')}${t.category_name ? ` · ${esc(t.category_name)}` : ''}</div></td><td class="num"><b>${money(t.amount, code)}</b></td></tr>`).join('')}
    </tbody></table></div></section>` : ''}
    <footer class="muted rp-foot">${txs.length} Ausgaben · ausgeblendete Buchungen zählen nicht · Vergleich: Vormonat ${fmtDate(prev[0])} – ${fmtDate(prev[1])}, Vorjahresmonat ${fmtDate(yearAgo[0])} – ${fmtDate(yearAgo[1])}</footer>`;
}

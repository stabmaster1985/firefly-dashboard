// Einstellungen, Ziele, Monatsabschluss und Warnungen.
//
//   GET/PUT /local/settings   { payday, alertThreshold }
//   GET/PUT /local/goals      { goals: { <kategorieId>: { name, amount } } }
//   GET     /local/alerts     aktuelle Hinweise (auch für die Übersicht)
//
// Der Zeitplan prüft regelmäßig, ob ein (Gehalts-)Monat abgeschlossen ist
// oder es neue Warnungen gibt, und startet die passenden Automationen.
// Für Gehaltsmonate und Abo-Erkennung wird derselbe Code wie in der
// Oberfläche verwendet (public/js), damit beide gleich rechnen.

import path from 'node:path';
import { monthModel, isoDate, fmtDate, parseDate } from '../public/js/util.js';
import { detectRecurring, stepDate, applyOverrides, contractDeadline, RHYTHM_LABELS, applyCompanionContracts, companionContractsActive } from '../public/js/recurring.js';
import { PAGE_SIZE } from './warmer.js';
import { priceChanges } from '../public/js/prices.js';
import { monthChunks, isTxList } from '../public/js/chunks.js';
import { jsonFile } from './store.js';

const DAY = 86400000;
const DEFAULT_SETTINGS = { payday: 24, alertThreshold: 250 };

const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
const round = (n) => Math.round(n * 100) / 100;
const fmtEur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n);

export function createAutomation({ dataDir, firefly, actions, companion = null, log = console.log }) {
  const settingsFile = jsonFile(path.join(dataDir, 'settings.json'), DEFAULT_SETTINGS);
  const goalsFile = jsonFile(path.join(dataDir, 'goals.json'), { goals: {} });
  const rulesFile = jsonFile(path.join(dataDir, 'rules.json'), { rev: 0, rules: [], autoTags: ['abo', 'online', 'bargeld'] }, { snapshots: true, log });
  const dismissedFile = jsonFile(path.join(dataDir, 'dismissed.json'), { duplicates: [], structure: [], reviewed: [], parties: [] }, { snapshots: true, log });
  // Wiederkehrend: ausgeblendete Fehlerkennungen, von Hand angelegte Verträge, Vertragsdaten
  const recurringFile = jsonFile(path.join(dataDir, 'recurring.json'), { hidden: [], manual: [], vertraege: {} }, { snapshots: true, log });
  const stateFile = jsonFile(path.join(dataDir, 'state.json'), { reports: {}, alertsSent: [], alertsInitialized: false });

  // --- Firefly-Daten (über den gemeinsamen Zwischenspeicher) ---------------
  const getJson = async (apiPath, params = {}, priority = 'warm') => {
    const r = await firefly.get(apiPath, params, { priority });
    if (r.status >= 400) throw new Error(`Firefly ${apiPath}: HTTP ${r.status}`);
    return JSON.parse(r.body.toString('utf8'));
  };
  // Buchungslisten je Monat wie die Oberfläche (gleiche Cache-Einträge, abgeschlossene Monate lange gültig),
  // Seiten parallel – die Warteschlange begrenzt die gleichzeitigen Anfragen an Firefly
  const getAll = async (apiPath, params, priority = 'warm') => {
    if (isTxList(apiPath) && params.start && params.end) {
      const chunks = monthChunks(params.start, params.end);
      if (chunks.length > 1) return (await Promise.all(chunks.map(([start, end]) => getAll(apiPath, { ...params, start, end }, priority)))).flat();
    }
    const first = await getJson(apiPath, { ...params, limit: PAGE_SIZE, page: 1 }, priority);
    const pages = first?.meta?.pagination?.total_pages || 1;
    const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => getJson(apiPath, { ...params, limit: PAGE_SIZE, page: i + 2 }, priority)));
    return [first, ...rest].flatMap((r) => r?.data || []);
  };
  const flatten = (groups) =>
    groups.flatMap((g) => (g.attributes?.transactions || []).map((t) => ({ groupId: g.id, ...t, amount: Number(t.amount) })));
  const valueOf = (x) => Math.abs(Number(x.difference_float ?? x.difference));
  const total = async (kind, s, e) => {
    const list = await getJson(`insight/${kind}/total`, { start: isoDate(s), end: isoDate(e) });
    return (list || []).filter((x) => x.currency_code === 'EUR' || list.length === 1).reduce((a, x) => a + valueOf(x), 0);
  };
  const categories = async (s, e) => {
    const range = { start: isoDate(s), end: isoDate(e) };
    const [cats, none] = await Promise.all([
      getJson('insight/expense/category', range),
      getJson('insight/expense/no-category', range).catch(() => []),
    ]);
    return [
      ...(cats || []).map((c) => ({ id: String(c.id), name: c.name, value: valueOf(c) })),
      ...(none || []).map((c) => ({ id: '0', name: 'Ohne Kategorie', value: valueOf(c) })),
    ].filter((c) => c.value > 0);
  };

  // --- Monatsabschluss ------------------------------------------------------
  const modelFor = (kind) => monthModel(kind === 'report-salary' ? settingsFile.read().payday : 1);

  /** Bericht über einen abgeschlossenen Monat (Kalender- oder Gehaltsmonat). */
  async function buildReport(trigger, monthOffset = -1) {
    const model = modelFor(trigger);
    const key = model.keyOf(today());
    const [s, e] = model.range(key, monthOffset);
    const [ps, pe] = model.range(key, monthOffset - 1);
    const salary = model.isSalary;
    const label = `${salary ? 'Gehaltsmonat ' : ''}${fmtDate(salary ? e : s, { month: 'long', year: 'numeric' })}`;
    const [ys, ye] = model.range(key, monthOffset - 12);
    const t0 = today();
    const from24 = new Date(t0.getFullYear(), t0.getMonth() - 24, 1);
    const [inc, out, pinc, pout, yinc, yout, hist, cats, pcats, txs, all24] = await Promise.all([
      total('income', s, e), total('expense', s, e), total('income', ps, pe), total('expense', ps, pe),
      total('income', ys, ye).catch(() => 0), total('expense', ys, ye).catch(() => 0),
      Promise.all(Array.from({ length: 12 }, (_, i) => model.range(key, monthOffset - 1 - i)).map(([hs, he]) => total('expense', hs, he).catch(() => null))),
      categories(s, e), categories(ps, pe),
      getAll('transactions', { start: isoDate(s), end: isoDate(e), type: 'withdrawal' }),
      // 24-Monats-Cache (wie Warnungen): feste Zahlungen für Preisänderungen und neue Abos
      getAll('transactions', { start: isoDate(from24), end: isoDate(t0), type: 'withdrawal' }).catch(() => []),
    ]);
    const histOk = hist.filter((v) => v !== null);
    const avg12 = histOk.length ? histOk.reduce((a, v) => a + v, 0) / histOk.length : null;
    const fixed = applyOverrides(detectRecurring(flatten(all24).filter((t) => t.type === 'withdrawal'), 'expense', 'normal').items, recurringFile.read(), 'expense', t0).items;
    const from = isoDate(s);
    const to = isoDate(e);
    const preisaenderungen = priceChanges(fixed, e < t0 ? e : t0).changes
      .flatMap((c) => c.steps.filter((st) => st.date >= from && st.date <= to).map((st) => ({ name: c.item.name, datum: st.date, vorher: round(st.from), jetzt: round(st.to) })));
    const neue_feste_zahlungen = fixed.filter((r) => r.history?.length && r.history[0][0] >= from && r.history[0][0] <= to)
      .map((r) => ({ name: r.name, betrag: round(r.amount), rhythmus: r.rhythm.label }));
    const goals = goalsFile.read().goals;
    const prevById = new Map(pcats.map((c) => [c.id, c.value]));
    const kategorien = cats.sort((a, b) => b.value - a.value).map((c) => {
      const prev = prevById.get(c.id) || 0;
      return {
        name: c.name,
        betrag: round(c.value),
        vormonat: round(prev),
        veraenderung_prozent: prev ? Math.round(((c.value - prev) / prev) * 100) : null,
        ziel: goals[c.id] ? goals[c.id].amount : null,
      };
    });
    const ziele = Object.entries(goals).map(([id, g]) => {
      const ist = cats.find((c) => c.id === id)?.value || 0;
      return { kategorie: g.name, ziel: g.amount, ist: round(ist), eingehalten: ist <= g.amount };
    });
    const auffaellig = kategorien
      .filter((k) => k.vormonat && k.betrag - k.vormonat >= 30 && k.veraenderung_prozent >= 30)
      .map((k) => `${k.name}: ${fmtEur(k.betrag)} (${k.veraenderung_prozent > 0 ? '+' : ''}${k.veraenderung_prozent} % ggü. Vormonat)`);
    const groesste = flatten(txs).sort((a, b) => b.amount - a.amount).slice(0, 5).map((t) => ({
      datum: String(t.date).slice(0, 10), beschreibung: t.description, empfaenger: t.destination_name, kategorie: t.category_name, betrag: round(t.amount),
    }));
    const saldo = inc - out;
    const quote = inc ? Math.round((saldo / inc) * 100) : null;
    const zielText = ziele.length ? ` Ziele: ${ziele.filter((z) => z.eingehalten).length} von ${ziele.length} eingehalten.` : '';
    return {
      typ: 'monatsabschluss',
      modell: salary ? 'gehaltsmonat' : 'kalendermonat',
      zeitraum: { von: isoDate(s), bis: isoDate(e), bezeichnung: label },
      waehrung: 'EUR',
      einnahmen: round(inc),
      ausgaben: round(out),
      saldo: round(saldo),
      sparquote_prozent: quote,
      vormonat: { von: isoDate(ps), bis: isoDate(pe), einnahmen: round(pinc), ausgaben: round(pout), saldo: round(pinc - pout) },
      vorjahresmonat: { von: isoDate(ys), bis: isoDate(ye), einnahmen: round(yinc), ausgaben: round(yout), saldo: round(yinc - yout) },
      ausgaben_schnitt_12_monate: avg12 === null ? null : round(avg12),
      preisaenderungen,
      neue_feste_zahlungen,
      kategorien,
      ziele,
      groesste_buchungen: groesste,
      auffaellig,
      text: `${label}: Einnahmen ${fmtEur(inc)}, Ausgaben ${fmtEur(out)}, ${saldo >= 0 ? 'gespart' : 'Minus'} ${fmtEur(Math.abs(saldo))}`
        + `${quote !== null ? ` (Sparquote ${quote} %)` : ''}.`
        + `${avg12 ? ` Ausgaben ${Math.abs(out - avg12) < avg12 * 0.05 ? 'im üblichen Rahmen' : `${out > avg12 ? '+' : '−'}${Math.round(Math.abs(out - avg12) / avg12 * 100)} % ggü. Ø`} (Ø 12 Monate ${fmtEur(avg12)}).` : ''}`
        + `${yout ? ` Vorjahresmonat: ${fmtEur(yout)} ausgegeben.` : ''}`
        + ` Größte Kategorie: ${kategorien[0]?.name || '–'}.${zielText}`
        + `${auffaellig.length ? ` Auffällig: ${auffaellig.join('; ')}.` : ''}`
        + `${preisaenderungen.length ? ` Preisänderung: ${preisaenderungen.map((p) => `${p.name} ${fmtEur(p.vorher)} → ${fmtEur(p.jetzt)}`).join('; ')}.` : ''}`
        + `${neue_feste_zahlungen.length ? ` Neu fest: ${neue_feste_zahlungen.slice(0, 3).map((n) => `${n.name} (${fmtEur(n.betrag)} ${n.rhythmus})`).join('; ')}.` : ''}`,
    };
  }

  // --- Wochenrückblick ------------------------------------------------------
  /** Montag der Woche, in der d liegt. */
  const mondayOf = (d) => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
    return m;
  };
  /** Welche Woche fällig ist: sonntags ab 18 Uhr die laufende, sonst die letzte abgeschlossene. */
  const dueWeek = (now = new Date()) => {
    const monday = mondayOf(now);
    return now.getDay() === 0 && now.getHours() >= 18 ? monday : new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7);
  };

  async function buildWeekReport(monday = dueWeek()) {
    const s = monday;
    const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
    const t0 = today();
    // Ausgaben aus dem 24-Monats-Cache (wie Warnungen und „Wiederkehrend“)
    const from = new Date(t0.getFullYear(), t0.getMonth() - 24, 1);
    const all = flatten(await getAll('transactions', { start: isoDate(from), end: isoDate(t0), type: 'withdrawal' }))
      .filter((t) => t.type === 'withdrawal' && (t.currency_code || 'EUR') === 'EUR');
    const day = (t) => parseDate(t.date);
    const inWeek = (t, ws) => day(t) >= ws && day(t) < new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 7);
    const week = all.filter((t) => inWeek(t, s));
    const prevWeeks = Array.from({ length: 8 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() - 7 * (i + 1)));
    const sumOf = (list) => list.reduce((a, t) => a + t.amount, 0);
    const out = sumOf(week);
    const avg = prevWeeks.reduce((a, ws) => a + sumOf(all.filter((t) => inWeek(t, ws))), 0) / prevWeeks.length;
    const inc = await total('income', s, e);

    // Kategorien der Woche im Vergleich zur Ø-Woche
    const byCat = (list) => list.reduce((m, t) => m.set(t.category_name || 'Ohne Kategorie', (m.get(t.category_name || 'Ohne Kategorie') || 0) + t.amount), new Map());
    const cur = byCat(week);
    const prevAll = byCat(all.filter((t) => prevWeeks.some((ws) => inWeek(t, ws))));
    const kategorien = [...cur].sort((a, b) => b[1] - a[1]).map(([name, betrag]) => {
      const usual = (prevAll.get(name) || 0) / prevWeeks.length;
      return { name, betrag: round(betrag), durchschnitt_woche: round(usual), veraenderung_prozent: usual ? Math.round(((betrag - usual) / usual) * 100) : null };
    });
    const auffaellig = kategorien
      .filter((k) => k.betrag >= 30 && k.betrag >= 2 * k.durchschnitt_woche)
      .map((k) => `${k.name}: ${fmtEur(k.betrag)} (sonst ~${fmtEur(k.durchschnitt_woche)} pro Woche)`);
    const ohne = week.filter((t) => !t.category_name);
    const groesste = [...week].sort((a, b) => b.amount - a.amount).slice(0, 5).map((t) => ({
      datum: String(t.date).slice(0, 10), beschreibung: t.description, empfaenger: t.destination_name, kategorie: t.category_name, betrag: round(t.amount),
    }));

    // Ziele: Stand im Monat des Wochenendes
    const goals = goalsFile.read().goals;
    const mStart = new Date(e.getFullYear(), e.getMonth(), 1);
    const monthCats = Object.keys(goals).length ? await categories(mStart, e < t0 ? e : t0) : [];
    const ziele = Object.entries(goals).map(([id, g]) => {
      const ist = monthCats.find((c) => c.id === id)?.value || 0;
      return { kategorie: g.name, ziel: g.amount, ist_monat: round(ist), verbleibend: round(g.amount - ist), ueberschritten: ist > g.amount };
    });

    const diff = avg ? Math.round(((out - avg) / avg) * 100) : null;
    const label = `Woche ${fmtDate(s, { day: '2-digit', month: '2-digit' })}–${fmtDate(e)}`;
    const lines = [
      `${label}: ${fmtEur(out)} ausgegeben${diff !== null ? ` (${diff > 0 ? '+' : ''}${diff} % ggü. Ø der letzten 8 Wochen, ${fmtEur(avg)})` : ''}, Einnahmen ${fmtEur(inc)}.`,
      kategorien.length ? `Top: ${kategorien.slice(0, 3).map((k) => `${k.name} ${fmtEur(k.betrag)}`).join(', ')}.` : 'Keine Ausgaben.',
      ...(groesste[0] ? [`Größte Ausgabe: ${groesste[0].beschreibung} (${fmtEur(groesste[0].betrag)}).`] : []),
      ...(auffaellig.length ? [`Auffällig: ${auffaellig.join('; ')}.`] : []),
      ...(ohne.length ? [`${ohne.length} Buchung${ohne.length === 1 ? '' : 'en'} ohne Kategorie (${fmtEur(sumOf(ohne))}).`] : []),
      ...(ziele.filter((z) => z.ueberschritten).length ? [`Ziel überschritten: ${ziele.filter((z) => z.ueberschritten).map((z) => z.kategorie).join(', ')}.`] : []),
    ];
    return {
      typ: 'wochenrueckblick',
      zeitraum: { von: isoDate(s), bis: isoDate(e), bezeichnung: label },
      waehrung: 'EUR',
      ausgaben: round(out),
      einnahmen: round(inc),
      durchschnitt_8_wochen: round(avg),
      veraenderung_prozent: diff,
      anzahl_buchungen: week.length,
      kategorien,
      groesste_buchungen: groesste,
      ohne_kategorie: { anzahl: ohne.length, betrag: round(sumOf(ohne)) },
      ziele,
      auffaellig,
      text: lines.join('\n'),
    };
  }

  // --- Warnungen ------------------------------------------------------------
  let alertCache = { at: 0, alerts: [] };

  async function computeAlerts(priority = 'warm') {
    if (Date.now() - alertCache.at < 10 * 60 * 1000) return alertCache.alerts;
    const t0 = today();
    const settings = settingsFile.read();
    const from = new Date(t0.getFullYear(), t0.getMonth() - 24, 1); // wie „Wiederkehrend“ → gleicher Cache
    const txs = flatten(await getAll('transactions', { start: isoDate(from), end: isoDate(t0), type: 'withdrawal' }, priority))
      .filter((t) => t.type === 'withdrawal');
    const alerts = [];

    // 1) große Einzelbuchungen der letzten 14 Tage
    for (const t of txs) {
      const d = parseDate(t.date);
      if ((t0 - d) / DAY <= 14 && t.amount >= settings.alertThreshold) {
        alerts.push({
          key: `gross:${t.groupId}:${t.transaction_journal_id}`,
          art: 'grosse_buchung',
          titel: `Große Ausgabe: ${fmtEur(t.amount)}`,
          text: `${t.description} (${t.destination_name || '–'}) am ${fmtDate(d)} – ${fmtEur(t.amount)}`,
          datum: isoDate(d),
          details: { betrag: round(t.amount), beschreibung: t.description, empfaenger: t.destination_name, kategorie: t.category_name, group_id: t.groupId },
        });
      }
    }

    // „Ausgeblieben“ nur, wenn die Zahlung auch nicht anders gebucht wurde: gleicher Betrag (±1 %), gleiches Konto,
    // im erwarteten Zeitraum – aber an ein anderes Gegenkonto (nach „Empfänger korrigieren“) oder als Umbuchung
    // (doppelt importierte Umbuchung, bei der die Ausgaben-Fassung gelöscht wurde)
    let transfers = null;
    const paidOtherwise = async (r, expected) => {
      transfers ??= getAll('transactions', { start: isoDate(from), end: isoDate(t0), type: 'transfer' }, priority).then(flatten).catch(() => []);
      const pool = [...txs, ...(await transfers)];
      const from2 = expected - (r.rhythm.tol + 5) * DAY;
      // eng: auf den Cent bzw. ±1 % – sonst würde jede andere Zahlung ähnlicher Höhe eine echte Lücke verdecken
      const near = (a) => [r.amount, r.lastAmount].some((x) => x && Math.abs(a - x) <= Math.max(0.005, x * 0.01));
      const party = String(r.party || '').trim().toLowerCase();
      return pool.some((t) => {
        const d = parseDate(t.date);
        return d >= from2 && d <= t0 && near(t.amount) && String(t.destination_name || '').trim().toLowerCase() !== party
          && (!r.account || String(t.source_id) === String(r.account.id));
      });
    };

    // 2) Abos: Preisänderung oder ausgeblieben
    // Companion verbunden: Verträge kommen von dort – an Kündigungsfristen erinnert der Companion selbst
    const cc = companion ? await companion.load(false, 'vertraege').catch(() => null) : null;
    const viaCompanion = companionContractsActive(cc);
    const items = applyCompanionContracts(applyOverrides(detectRecurring(txs, 'expense', 'normal').items, recurringFile.read(), 'expense', t0).items, cc, 'expense', t0);
    for (const r of items) {
      // 3) Kündigungsfrist naht (Vertragsdaten von der Seite „Wiederkehrend“): ab 30 Tage vorher
      const dl = viaCompanion ? null : contractDeadline(r.vertrag, t0);
      if (dl && dl.tage >= 0 && dl.tage <= 30) {
        alerts.push({
          key: `frist:${r.id}:${isoDate(dl.frist)}`,
          art: 'kuendigungsfrist',
          titel: `Kündigungsfrist: ${r.name}`,
          text: `${r.name} (${fmtEur(r.amount)}, ${r.rhythm.label}) – kündigen bis ${fmtDate(dl.frist)}${dl.tage === 0 ? ' (heute)' : ` (in ${dl.tage} Tagen)`}, sonst läuft der Vertrag über den ${fmtDate(dl.ende)} hinaus weiter.${r.vertrag.notiz ? ` Notiz: ${r.vertrag.notiz}` : ''}`,
          datum: isoDate(t0),
          details: { name: r.name, betrag: round(r.amount), kuendigen_bis: isoDate(dl.frist), vertragsende: isoDate(dl.ende), notiz: r.vertrag.notiz || null },
        });
      }
      if (r.manual || r.fromCompanion || !r.last) continue; // von Hand/aus dem Companion: keine Buchungen, nichts zu vergleichen
      if (r.changed && (t0 - r.last) / DAY <= 45) {
        alerts.push({
          key: `preis:${r.name}:${isoDate(r.last)}`,
          art: 'preisaenderung',
          titel: `Neuer Betrag: ${r.name}`,
          text: `${r.name} kostet jetzt ${fmtEur(r.lastAmount)} statt üblich ${fmtEur(r.amount)} (${r.rhythm.label}).`,
          datum: isoDate(r.last),
          details: { name: r.name, bisher: round(r.amount), neu: round(r.lastAmount), rhythmus: r.rhythm.label },
        });
      }
      const expected = stepDate(r.last, r.rhythm, r.anchorDay);
      const overdue = (t0 - expected) / DAY;
      if (r.rhythm.days <= 92 && overdue > r.rhythm.tol && overdue <= r.rhythm.days && !(await paidOtherwise(r, expected))) {
        alerts.push({
          key: `fehlt:${r.name}:${isoDate(expected)}`,
          art: 'ausgeblieben',
          titel: `Ausgeblieben: ${r.name}`,
          text: `${r.name} (${fmtEur(r.amount)}, ${r.rhythm.label}) wäre um den ${fmtDate(expected)} fällig gewesen – gekündigt oder nur verspätet?`,
          datum: isoDate(expected),
          details: { name: r.name, betrag: round(r.amount), erwartet: isoDate(expected) },
        });
      }
    }
    alerts.sort((a, b) => b.datum.localeCompare(a.datum));
    alertCache = { at: Date.now(), alerts };
    return alerts;
  }

  // --- Zeitplan ---------------------------------------------------------------
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const list = actions.list();
      const state = stateFile.read();
      let dirty = false;

      // Monatsabschluss: einmal pro abgeschlossenem Monat; beim ersten Mal nur merken
      for (const a of list.filter((x) => x.trigger === 'report-calendar' || x.trigger === 'report-salary')) {
        const model = modelFor(a.trigger);
        const lastStart = isoDate(model.range(model.keyOf(today()), -1)[0]);
        const sent = state.reports[a.id];
        if (!sent) {
          state.reports[a.id] = lastStart;
          dirty = true;
        } else if (sent < lastStart) {
          const report = await buildReport(a.trigger);
          const result = await actions.run(a.id, { ...report, daten: report });
          log(`Monatsabschluss an „${a.name}“: ${result.ok ? 'ok' : `Fehler ${result.status}`}`);
          if (result.ok) {
            state.reports[a.id] = lastStart;
            dirty = true;
          }
        }
      }

      // Wochenrückblick: sonntags ab 18 Uhr (sonst nachgeholt); beim ersten Mal nur merken
      for (const a of list.filter((x) => x.trigger === 'report-week')) {
        const week = isoDate(dueWeek());
        const sent = state.reports[a.id];
        if (!sent) {
          state.reports[a.id] = week;
          dirty = true;
        } else if (sent < week) {
          const report = await buildWeekReport(dueWeek());
          const result = await actions.run(a.id, { ...report, daten: report });
          log(`Wochenrückblick an „${a.name}“: ${result.ok ? 'ok' : `Fehler ${result.status}`}`);
          if (result.ok) {
            state.reports[a.id] = week;
            dirty = true;
          }
        }
      }

      // Warnungen: jede nur einmal; beim allerersten Lauf alle bestehenden nur merken
      const alertActions = list.filter((x) => x.trigger === 'alerts');
      if (alertActions.length) {
        alertCache.at = 0;
        const alerts = await computeAlerts();
        const sent = new Set(state.alertsSent);
        const fresh = alerts.filter((x) => !sent.has(x.key));
        if (!state.alertsInitialized) {
          state.alertsInitialized = true;
        } else {
          for (const alert of fresh) {
            const payload = { typ: 'warnung', ...alert };
            for (const a of alertActions) await actions.run(a.id, { ...payload, daten: payload });
          }
          if (fresh.length) log(`${fresh.length} Warnung(en) verschickt`);
        }
        fresh.forEach((x) => sent.add(x.key));
        state.alertsSent = [...sent].slice(-500);
        dirty = true;
      }
      if (dirty) stateFile.write(state);
    } catch (err) {
      log(`Zeitplan: ${err.message}`);
    } finally {
      running = false;
    }
  }

  // Monatsabschluss „jetzt testen“ aus der Oberfläche: letzter Monat als Bericht
  actions.hooks.preview = async (action) => {
    if (action.trigger === 'report-calendar' || action.trigger === 'report-salary') {
      const report = await buildReport(action.trigger);
      return { ...report, daten: report };
    }
    if (action.trigger === 'alerts') {
      const alerts = await computeAlerts();
      const payload = alerts[0]
        ? { typ: 'warnung', test: true, ...alerts[0] }
        : { typ: 'warnung', test: true, art: 'test', titel: 'Testwarnung', text: 'So sieht eine Warnung aus.' };
      return { ...payload, daten: payload };
    }
    if (action.trigger === 'categorize') {
      const payload = { typ: 'kategorie_setzen', test: true, transaction_group_id: '0', transaction_journal_id: '0', kategorie: 'Lebensmittel', beschreibung: 'Testbuchung', betrag: 12.34 };
      return { ...payload, daten: payload };
    }
    if (action.trigger === 'update') return { typ: 'update', test: true };
    // „Testen“ beim Backup fragt nur den Stand ab, statt eine Sicherung zu starten
    if (action.trigger === 'backup') return { typ: 'status', test: true };
    if (action.trigger === 'report-week') {
      const report = await buildWeekReport();
      return { ...report, daten: report };
    }
    if (action.trigger === 'rules') {
      const payload = { typ: 'regeln_anlegen', test: true, gruppe: 'Firefly Dashboard (Labor)', regeln: [], anwenden: null };
      return { ...payload, daten: payload };
    }
    if (action.trigger === 'import') {
      const payload = { typ: 'import', test: true, konten_ueberfaellig: [] };
      return { ...payload, daten: payload };
    }
    if (action.trigger === 'tags') {
      const payload = { typ: 'tags_setzen', test: true, transaction_group_id: '0', transaction_journal_id: '0', tags: ['Urlaub', 'Test'], tag_hinzugefuegt: 'Test', tag_entfernt: null, beschreibung: 'Testbuchung', betrag: 12.34 };
      return { ...payload, daten: payload };
    }
    return {};
  };

  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, 15 * 60 * 1000).unref();

  // --- HTTP-Endpunkte -----------------------------------------------------------
  const readJson = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        } catch {
          reject(new Error('Ungültiges JSON.'));
        }
      });
      req.on('error', reject);
    });

  return async function handle(req, res, url) {
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'firefly-dashboard') return json(403, { message: 'Anfrage abgelehnt.' });
    try {
      if (url.pathname === '/local/settings') {
        if (req.method === 'PUT') {
          const input = await readJson(req);
          const cur = settingsFile.read();
          const payday = Math.round(Number(input.payday ?? cur.payday));
          const threshold = Number(input.alertThreshold ?? cur.alertThreshold);
          settingsFile.write({
            payday: payday >= 2 && payday <= 28 ? payday : cur.payday,
            alertThreshold: threshold > 0 ? threshold : cur.alertThreshold,
          });
          alertCache.at = 0;
        }
        return json(200, settingsFile.read());
      }
      if (url.pathname === '/local/goals') {
        if (req.method === 'PUT') {
          const input = await readJson(req);
          const goals = {};
          for (const [id, g] of Object.entries(input.goals || {})) {
            const amount = Number(g?.amount);
            if (/^[\w-]{1,40}$/.test(id) && amount > 0) goals[id] = { name: String(g.name || '').slice(0, 80), amount: round(amount) };
          }
          goalsFile.write({ goals });
        }
        return json(200, goalsFile.read());
      }
      // Wiederkehrend: eigene Angaben (alle Geräte)
      if (url.pathname === '/local/recurring') {
        if (req.method === 'POST') {
          const input = await readJson(req);
          const data = recurringFile.read();
          const t = (v, n = 120) => String(v ?? '').trim().slice(0, n);
          const id = t(input.id, 300);
          const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
          if (input.action === 'hide') {
            if (!id) return json(400, { message: 'Eintrag fehlt.' });
            data.hidden = [...new Set([...(data.hidden || []).filter((x) => x !== id), ...(input.hidden === false ? [] : [id])])].slice(-2000);
          } else if (input.action === 'vertrag') {
            if (!id) return json(400, { message: 'Eintrag fehlt.' });
            data.vertraege ||= {};
            const v = input.vertrag;
            if (!v || (!v.ende && !v.notiz)) delete data.vertraege[id];
            else {
              if (v.ende && !isDate(v.ende)) return json(400, { message: 'Vertragsende als Datum angeben.' });
              data.vertraege[id] = { ende: v.ende || null, frist: Math.min(36, Math.max(0, Number(v.frist) || 0)), verlaengerung: Math.min(60, Math.max(0, Number(v.verlaengerung) || 0)), notiz: t(v.notiz, 300) };
            }
          } else if (input.action === 'add') {
            const m = input.manual || {};
            const amount = Math.round(Number(String(m.amount).replace(',', '.')) * 100) / 100;
            if (!t(m.name)) return json(400, { message: 'Name fehlt.' });
            if (!(amount > 0)) return json(400, { message: 'Betrag fehlt.' });
            if (!RHYTHM_LABELS.includes(m.rhythm)) return json(400, { message: 'Rhythmus wählen.' });
            if (!isDate(m.next)) return json(400, { message: 'Nächsten Termin als Datum angeben.' });
            data.manual = [...(data.manual || []), {
              id: `m:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind: m.kind === 'income' ? 'income' : 'expense', name: t(m.name, 80), amount,
              rhythm: m.rhythm, next: m.next, category: t(m.category, 80), code: 'EUR',
              account: m.account?.id ? { id: t(m.account.id, 20), name: t(m.account.name, 80) } : null,
            }].slice(-500);
          } else if (input.action === 'remove') {
            data.manual = (data.manual || []).filter((m) => m.id !== id);
            if (data.vertraege) delete data.vertraege[id];
          } else return json(400, { message: 'Unbekannte Aktion.' });
          recurringFile.write(data);
          alertCache.at = 0; // Warnungen neu berechnen
        }
        return json(200, recurringFile.read());
      }
      // Ausgeblendete Vorschläge („Kein Duplikat“, „Ignorieren“) – gelten auf allen Geräten
      if (url.pathname === '/local/dismissed') {
        if (req.method === 'POST') {
          const input = await readJson(req);
          const data = dismissedFile.read();
          // reviewed = im Labor als „passt so“ markierte Buchungen (Journal-IDs)
          const LIMITS = { duplicates: 1000, structure: 1000, reviewed: 50000, parties: 5000 }; // parties = „passt so“ bei Gegenkonten prüfen
          const list = LIMITS[input.list] ? input.list : null;
          if (!list) return json(400, { message: 'Unbekannte Liste.' });
          const add = (Array.isArray(input.add) ? input.add : [input.add]).map((x) => String(x ?? '').slice(0, 300)).filter(Boolean);
          const remove = new Set((Array.isArray(input.remove) ? input.remove : [input.remove]).map(String));
          data[list] = [...new Set([...(data[list] || []).filter((x) => !remove.has(x)), ...add])].slice(-LIMITS[list]);
          dismissedFile.write(data);
        }
        return json(200, dismissedFile.read());
      }
      if (url.pathname === '/local/rules') {
        if (req.method === 'PUT') {
          const input = await readJson(req);
          const current = rulesFile.read();
          // Revision: Wurde auf einem anderen Gerät inzwischen gespeichert, nicht überschreiben
          if (input.rev !== undefined && Number(input.rev) !== Number(current.rev || 0)) {
            return json(409, { message: 'Die Regeln wurden inzwischen auf einem anderen Gerät geändert.', ...current });
          }
          const text = (v, n = 120) => String(v ?? '').slice(0, n);
          // bewusst tolerant: auch Felder/Vergleiche, die erst spätere Versionen kennen, bleiben erhalten
          const rules = (Array.isArray(input.rules) ? input.rules : []).slice(0, 1000).map((r) => ({
            id: text(r.id, 40) || `r${Math.random().toString(36).slice(2)}`,
            enabled: r.enabled !== false,
            when: (Array.isArray(r.when) ? r.when : []).slice(0, 8)
              .filter((c) => /^[a-z]{2,20}$/i.test(c.field) && /^[a-z]{2,20}$/i.test(c.op))
              .map((c) => ({ field: c.field, op: c.op, value: text(c.value, c.field === 'journal' ? 60000 : 2000), value2: text(c.value2, 40) })),
            setCategory: text(r.setCategory, 80),
            addTags: (Array.isArray(r.addTags) ? r.addTags : []).slice(0, 10).map((x) => text(x, 60)).filter(Boolean),
            ...(r.groupId ? { groupId: text(r.groupId, 40) } : {}),
          })).filter((r) => r.when.length);
          const autoTags = (Array.isArray(input.autoTags) ? input.autoTags : []).map((x) => text(x, 20)).slice(0, 10);
          rulesFile.write({ ...current, rev: Number(current.rev || 0) + 1, rules, autoTags });
        }
        return json(200, rulesFile.read());
      }
      if (url.pathname === '/local/alerts') {
        // jemand wartet auf die Übersicht → Vorrang vor dem Vorwärmen
        return json(200, { alerts: await computeAlerts('user'), threshold: settingsFile.read().alertThreshold });
      }
      return json(404, { message: 'Unbekannt.' });
    } catch (err) {
      return json(400, { message: err.message });
    }
  };
}


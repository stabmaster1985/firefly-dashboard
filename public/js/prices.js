// Preise von Abos & Verträgen: Wann ist eine feste Zahlung teurer (oder billiger) geworden?
// Grundlage sind die erkannten wiederkehrenden Ausgaben (recurring.js, 24 Monate) mit ihren
// Beträgen im Zeitverlauf. Rein rechnerisch, ohne DOM.

/** Gilt ein Betragswechsel als Preisänderung? (nicht bei Cent-Rundungen oder schwankenden Beträgen) */
const differs = (a, b) => Math.abs(a - b) > Math.max(0.05, Math.min(a, b) * 0.01);

/**
 * Preisänderungen einer Zahlung: Stufen, nach denen der neue Betrag mindestens zweimal (bzw. bis heute) bleibt.
 * history: [[JJJJ-MM-TT, Betrag], …] aufsteigend → [{ date, from, to }]
 */
export function priceSteps(history) {
  const h = [...(history || [])].sort((a, b) => a[0].localeCompare(b[0]));
  const steps = [];
  let level = h[0]?.[1];
  for (let i = 1; i < h.length; i++) {
    const [date, v] = h[i];
    if (!differs(v, level)) continue;
    // neuer Betrag muss sich halten: nächste Buchung gleich – oder es ist die letzte
    const next = h[i + 1]?.[1];
    if (next !== undefined && differs(next, v)) return null; // schwankt (Strom-Abschlag nach Verbrauch, Einkäufe) → keine Preisstufen
    steps.push({ date, from: level, to: v });
    level = v;
  }
  return steps;
}

/**
 * Feste Zahlungen mit Preisänderung, neueste zuerst.
 * items: erkannte wiederkehrende Ausgaben (mit history, perYear, rhythm); t0: heute (Date)
 * → { changes: [{ item, steps, first, now, since, pct, perYearDiff }], yearAgo: Summe/Jahr vor 12 Monaten, current: Summe/Jahr jetzt }
 */
export function priceChanges(items, t0 = new Date()) {
  const ago = new Date(t0.getFullYear() - 1, t0.getMonth(), t0.getDate()).toISOString().slice(0, 10);
  const changes = [];
  let yearAgo = 0;
  let current = 0;
  for (const item of items) {
    if (!item.active || !item.history?.length || item.history.length < 3) continue;
    const steps = priceSteps(item.history);
    if (!steps) continue; // schwankende Beträge
    const factor = item.perYear / (item.amount || 1); // Zahlungen pro Jahr
    const now = item.history.at(-1)[1];
    // Betrag vor 12 Monaten: letzter Stand bis dahin (sonst der erste bekannte)
    const before = [...item.history].reverse().find(([d]) => d <= ago)?.[1] ?? item.history[0][1];
    // feste Kosten insgesamt: nur Zahlungen, die es vor einem Jahr schon gab
    if (item.history[0][0] <= ago) {
      yearAgo += before * factor;
      current += now * factor;
    }
    if (!steps.length) continue;
    const first = steps[0].from;
    changes.push({
      item, steps, first, now,
      since: steps.at(-1).date,
      pct: first ? (now - first) / first : 0,
      perYearDiff: (now - first) * factor,
    });
  }
  changes.sort((a, b) => b.since.localeCompare(a.since));
  return { changes, yearAgo, current };
}

/**
 * Fest verplant je Monat: für jede erkannte wiederkehrende Ausgabe, die im Monat lief, ihr Betrag
 * (zu der Zeit) aufs Monatsmittel gerechnet – Jahreszahlungen verteilen sich so auf 12 Monate.
 * months: [[Start, Ende], …] (Date) → [Betrag je Monat]
 */
export function fixedByMonth(items, months) {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return months.map(([s, e]) => {
    const from = iso(s);
    const to = iso(e);
    let total = 0;
    for (const item of items) {
      const h = item.history;
      if (!h?.length || !item.rhythm?.days) continue;
      const first = h[0][0];
      // läuft bis eine Rhythmus-Länge nach der letzten Buchung (danach gilt sie als beendet)
      const lastDay = new Date(`${h.at(-1)[0]}T00:00:00`);
      const until = iso(new Date(lastDay.getTime() + item.rhythm.days * 86_400_000));
      if (first > to || until < from) continue;
      const amount = [...h].reverse().find(([d]) => d <= to)?.[1] ?? h[0][1];
      total += (amount * 365.25) / item.rhythm.days / 12;
    }
    return total;
  });
}

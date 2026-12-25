// CSV-Abgleich: Bank-CSV lesen und ihre Zeilen den vorhandenen Firefly-
// Buchungen zuordnen – um Angaben nachzutragen, die beim Import verloren
// gingen (z. B. „Name Zahlungsbeteiligter“, wenn diese Spalte nicht als
// Gegenkonto zugeordnet war). Rein rechnerisch, ohne DOM – im Browser und
// in Tests nutzbar. Geschrieben wird hier nichts.

import { counterpartyOf, cleanText, isGenericText } from './rules.js';

/** Bytes → Text: UTF-8, sonst Windows-1252 (viele Bank-Exporte). */
export function decodeCsv(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/** CSV (Trennzeichen ; oder ,) mit Anführungszeichen und Zeilenumbrüchen in Feldern. */
export function parseCsv(text) {
  const firstLine = text.slice(0, text.indexOf('\n') >>> 0);
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const fold = (s) => String(s ?? '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Spaltennamen verschiedener Banken (VR-Banken, Sparkassen, …) → Bedeutung. */
const COLUMNS = {
  book: ['buchungstag', 'buchungsdatum'],
  valuta: ['valutadatum', 'valuta', 'wertstellung'],
  name: ['name zahlungsbeteiligter', 'beguenstigter zahlungspflichtiger', 'zahlungsempfaenger', 'auftraggeber empfaenger', 'empfaenger', 'auftraggeber', 'name'],
  iban: ['iban zahlungsbeteiligter', 'kontonummer iban', 'iban gegenkonto', 'iban'],
  bic: ['bic swift code zahlungsbeteiligter', 'bic swift code', 'bic'],
  text: ['buchungstext', 'umsatzart'],
  purpose: ['verwendungszweck'],
  amount: ['betrag', 'umsatz', 'betrag eur'],
  own: ['iban auftragskonto', 'auftragskonto'],
  ci: ['glaeubiger id', 'glaeubiger identifikation'],
  mref: ['mandatsreferenz'],
  saldo: ['saldo nach buchung', 'saldo'],
};
/** Spaltenpositionen im Standard-Export der VR-Banken (falls die Kopfzeile fehlt). */
const VR_POSITIONS = { own: 1, book: 4, valuta: 5, name: 6, iban: 7, bic: 8, text: 9, purpose: 10, amount: 11, saldo: 13, ci: 17, mref: 18 };

/** Kopfzeile → { feld: index }; fehlt eine Kopfzeile, die VR-Positionen. */
export function detectColumns(header) {
  const names = header.map(fold);
  const cols = {};
  for (const [key, aliases] of Object.entries(COLUMNS)) {
    for (const alias of aliases) {
      const i = names.findIndex((n, idx) => n === alias && !Object.values(cols).includes(idx));
      if (i >= 0) {
        cols[key] = i;
        break;
      }
    }
  }
  const hasHeader = cols.amount !== undefined && (cols.book !== undefined || cols.valuta !== undefined);
  return hasHeader ? { cols, hasHeader } : { cols: { ...VR_POSITIONS }, hasHeader: false };
}

/** „-1.234,56“ → -1234.56 */
export const parseAmount = (s) => {
  const x = String(s ?? '').replace(/\s|€|EUR/gi, '');
  if (!x) return NaN;
  return Number(/,\d{1,2}$/.test(x) ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, ''));
};
/** „03.10.2026“ / „03.10.26“ / „2026-10-03“ → „2026-10-03“ */
export const parseDay = (s) => {
  const v = String(s ?? '').trim();
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(v);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};

/** Datei(en) → einheitliche Zeilen { file, line, date, book, amount, name, iban, bic, text, purpose, own }. */
export function readRows(text, file = '') {
  const rows = parseCsv(text);
  if (!rows.length) return { rows: [], hasHeader: false, cols: {} };
  const { cols, hasHeader } = detectColumns(rows[0]);
  const get = (r, k) => (cols[k] === undefined ? '' : String(r[cols[k]] ?? '').trim());
  const out = [];
  rows.slice(hasHeader ? 1 : 0).forEach((r, i) => {
    const amount = parseAmount(get(r, 'amount'));
    const date = parseDay(get(r, 'valuta')) || parseDay(get(r, 'book'));
    if (!date || !Number.isFinite(amount) || amount === 0) return;
    out.push({
      file, line: i + (hasHeader ? 2 : 1), date, book: parseDay(get(r, 'book')) || date, amount,
      name: get(r, 'name'), iban: get(r, 'iban').replace(/\s+/g, ''), bic: get(r, 'bic'),
      text: get(r, 'text'), purpose: get(r, 'purpose'), own: get(r, 'own').replace(/\s+/g, ''),
      saldo: Number.isFinite(parseAmount(get(r, 'saldo'))) ? parseAmount(get(r, 'saldo')) : null, // „Saldo nach Buchung“
      raw: r, // Originalfelder – für den Import neuer Zeilen
    });
  });
  return { rows: out, hasHeader, cols, header: hasHeader ? rows[0] : null };
}

/**
 * Zeilen aus überlappenden Dateien zusammenführen: eine Zeile so oft, wie sie in einer Datei
 * höchstens vorkommt (zweimal 2,50 € beim Bäcker in derselben Datei bleiben zwei Zeilen).
 */
export function uniqueRows(rows) {
  const keyOf = (r) => [r.date, r.amount, r.name, r.purpose, r.text].join('|');
  const max = new Map();
  for (const f of new Set(rows.map((r) => r.file))) {
    const perFile = new Map();
    rows.filter((r) => r.file === f).forEach((r) => perFile.set(keyOf(r), (perFile.get(keyOf(r)) || 0) + 1));
    perFile.forEach((n, k) => max.set(k, Math.max(max.get(k) || 0, n)));
  }
  return rows.filter((r) => {
    const k = keyOf(r);
    if (!max.get(k)) return false;
    max.set(k, max.get(k) - 1);
    return true;
  });
}

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const cents = (x) => Math.round(Math.abs(Number(x)) * 100);
const dayNum = (iso) => Math.round(Date.parse(`${String(iso).slice(0, 10)}T12:00:00Z`) / 86400000);
/** Steht bei Firefly kein echter Empfänger (leer, „(no name)“, nur „Kartenzahlung“ …)? */
export const hasNoParty = (t) => {
  const p = String(counterpartyOf(t) ?? '').trim();
  return !p || /^\(.*\)$/.test(p) || !/\p{L}/u.test(cleanText(p));
};

/** Status einer Zeile, wenn sie dieser Firefly-Buchung zugeordnet ist. */
export function statusFor(row, t) {
  if (t.type === 'transfer') return { status: 'umbuchung', reason: 'Umbuchung zwischen eigenen Konten – bleibt, wie sie ist' };
  if (!row.name) return { status: 'ohne-name', reason: 'in der CSV steht kein Name' };
  if (hasNoParty(t)) return { status: 'neu', reason: 'Firefly kennt keinen Empfänger' };
  if (norm(counterpartyOf(t)) === norm(row.name)) return { status: 'vorhanden', reason: 'steht schon so in Firefly' };
  return { status: 'abweichend', reason: `Firefly: „${counterpartyOf(t)}“` };
}

/**
 * CSV-Zeilen den Firefly-Buchungen zuordnen. Jede Buchung höchstens einmal.
 * Reihenfolge: gleicher Betrag + Datum (Valuta, sonst Buchungstag) + gleicher
 * Text; dann Betrag + Datum; dann ±3 Tage nur mit gleichem Text.
 * Ergebnis je Zeile: { row, t, status, reason, how, sure, candidates }
 *   status: neu | abweichend | vorhanden | ohne-name | umbuchung | mehrdeutig | nicht-gefunden
 *   how: worüber zugeordnet wurde; sure: Betrag, Datum und Text stimmen überein
 *   candidates: bei „mehrdeutig“/„nicht gefunden“ mögliche Buchungen zum Auswählen
 */
export function matchRows(rows, txs) {
  const byAmount = new Map();
  for (const t of txs) {
    const k = cents(t.amount);
    if (!byAmount.has(k)) byAmount.set(k, []);
    byAmount.get(k).push(t);
  }
  const used = new Set();
  const idOf = (t) => String(t.transaction_journal_id);
  const sign = (t) => (t.type === 'deposit' ? 1 : -1);
  const sameText = (row, t) => {
    const a = norm(row.purpose);
    const b = norm(t.notes);
    const c = norm(row.text);
    const d = norm(t.description);
    return (a && (a === b || a === d)) || (c && c === d && (!a || !b || a === b));
  };
  const ownOk = (row, t) => {
    if (!row.own) return true;
    // eigenes Konto: bei Eingängen das Ziel – auch bei Umbuchungen, die hier ankommen (Gutschrift vom eigenen anderen Konto)
    const incoming = t.type === 'deposit' || (t.type === 'transfer' && row.amount > 0);
    const own = String((incoming ? t.destination_iban : t.source_iban) || '').replace(/\s+/g, '');
    return !own || own === row.own;
  };
  // Zeilen mit eindeutigem Text zuerst – dann bleiben für gleichartige Zeilen die passenden übrig
  const order = rows.map((row, i) => ({ row, i })).sort((a, b) => Number(Boolean(b.row.purpose)) - Number(Boolean(a.row.purpose)));
  const out = new Array(rows.length);
  const fits = (row, t) => ownOk(row, t) && (t.type === 'transfer' || sign(t) === Math.sign(row.amount));
  const near = (row, days) => (byAmount.get(cents(row.amount)) || []).filter((t) => fits(row, t) && Math.abs(dayNum(t.date) - dayNum(row.date)) <= days)
    .sort((x, y) => Math.abs(dayNum(x.date) - dayNum(row.date)) - Math.abs(dayNum(y.date) - dayNum(row.date)));
  for (const { row, i } of order) {
    const pool = (byAmount.get(cents(row.amount)) || []).filter((t) => !used.has(idOf(t)) && fits(row, t));
    const d = dayNum(row.date);
    const b = dayNum(row.book);
    const onDay = pool.filter((t) => [d, b].includes(dayNum(t.date)) || (t.book_date && [d, b].includes(dayNum(t.book_date))));
    let found = onDay.filter((t) => sameText(row, t));
    let how = 'Betrag, Datum und Verwendungszweck gleich';
    if (!found.length && onDay.length === 1) {
      found = onDay;
      how = 'Betrag und Datum gleich, Text weicht ab – bitte prüfen';
    }
    if (!found.length && onDay.length > 1) {
      out[i] = { row, t: null, status: 'mehrdeutig', reason: `${onDay.length} Buchungen mit gleichem Betrag und Datum – bitte wählen`, candidates: onDay };
      continue;
    }
    if (!found.length) {
      found = pool.filter((t) => Math.abs(dayNum(t.date) - d) <= 3 && sameText(row, t));
      how = 'Betrag und Verwendungszweck gleich, Datum bis 3 Tage verschoben';
    }
    if (found.length > 1) {
      // gleiche Buchungen (z. B. zweimal 2,50 € beim Bäcker): in Reihenfolge zuordnen
      const identical = found.every((t) => norm(t.notes) === norm(found[0].notes) && norm(t.description) === norm(found[0].description));
      if (!identical) {
        out[i] = { row, t: null, status: 'mehrdeutig', reason: `${found.length} passende Buchungen – bitte wählen`, candidates: found };
        continue;
      }
      found = [found.sort((x, y) => Number(x.transaction_journal_id) - Number(y.transaction_journal_id))[0]];
      how += ' (gleichartige Buchungen der Reihe nach)';
    }
    const t = found[0];
    if (!t) {
      // Vorschläge zum Auswählen: gleicher Betrag bis 7 Tage daneben
      out[i] = { row, t: null, status: 'nicht-gefunden', reason: 'keine Buchung mit diesem Betrag und Datum', candidates: near(row, 7).slice(0, 5) };
      continue;
    }
    used.add(idOf(t));
    out[i] = { row, t, how, sure: !how.includes('bitte prüfen'), ...statusFor(row, t) };
  }
  // Kandidaten, die inzwischen anderen Zeilen zugeordnet sind, kennzeichnen
  for (const r of out) if (r.candidates) r.candidates = r.candidates.map((t) => ({ t, used: used.has(idOf(t)) }));
  return out;
}

/** CSV-Datei aus Kopfzeile und Originalfeldern bauen (Trennzeichen ;, Anführungszeichen nur wo nötig). */
export function buildCsv(header, rows) {
  const cell = (v) => (/[;"\r\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
  return [header, ...rows].filter(Boolean).map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

/** Kurzer Hash (cyrb53) – auch ohne crypto.subtle (das fehlt bei http im LAN). */
function hash(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/**
 * Fingerabdruck je Zeile – gleich, egal aus welcher Datei sie stammt. Gleichartige
 * Zeilen (zweimal 2,50 € beim Bäcker) werden durchnummeriert.
 */
export function fingerprints(rows) {
  const seen = new Map();
  return rows.map((r) => {
    const key = [r.date, r.amount.toFixed(2), r.name, r.iban, r.text, r.purpose, r.own].join('|');
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    return hash(`${key}#${n}`);
  });
}

/** Zahlungsart aus dem Buchungstext („KARTENZAHLUNG girocard“ → „Kartenzahlung“). */
export function paymentKind(text) {
  const s = String(text ?? '').toLowerCase();
  if (!s.trim()) return '';
  if (/karte|girocard|debit|kontaktlos/.test(s)) return 'Kartenzahlung';
  if (/lastschrift|einzug/.test(s)) return 'Lastschrift';
  if (/dauerauftrag/.test(s)) return 'Dauerauftrag';
  if (/gutschrift|lohn|gehalt|rente/.test(s)) return 'Gutschrift';
  if (/überweisung|ueberweisung/.test(s)) return 'Überweisung';
  if (/bargeld|geldautomat|auszahlung/.test(s)) return 'Bargeld';
  if (/entgelt|gebühr|gebuehr|abschluss|zins/.test(s)) return 'Bankentgelt';
  if (/storno|retoure|rückbuchung|rueckbuchung/.test(s)) return 'Rückbuchung';
  return ''; // unbekannt – lieber kein Tag als ein zufälliger
}

/**
 * Aussagekräftigere Beschreibung, wenn die heutige nur ein Bank-Standardtext ist:
 * der bereinigte Verwendungszweck – oder (bei Kartenzahlungen, wo der auch nichts sagt)
 * „Kartenzahlung REWE Markt GmbH“. null = nichts zu ändern.
 */
export function betterDescription(row, t) {
  if (!isGenericText(t.description)) return null;
  const purpose = cleanText(row.purpose);
  const next = !isGenericText(row.purpose) && purpose ? purpose.slice(0, 120)
    : row.name ? `${paymentKind(row.text) || 'Zahlung'} ${row.name}`.slice(0, 120) : null;
  return next && next !== String(t.description).trim() ? next : null;
}

/** Änderung für den n8n-Workflow (typ „gegenkonto_setzen“). */
export const changeFor = ({ row, t }, { iban = true, party = true, description = null, tags = null } = {}) => ({
  transaction_group_id: t.groupId,
  transaction_journal_id: t.transaction_journal_id,
  art: t.type,
  datum: String(t.date).slice(0, 10),
  betrag: t.amount,
  name: row.name,
  ...(party ? {} : { gegenkonto: false }), // nur Beschreibung/Tags ergänzen
  ...(party && iban && row.iban ? { iban: row.iban } : {}),
  ...(party && iban && row.bic ? { bic: row.bic } : {}),
  ...(description ? { beschreibung: description } : {}),
  ...(tags ? { tags } : {}),
  name_alt: counterpartyOf(t) || null,
});

/**
 * Kontostand laut Bank je Buchungstag: „Saldo nach Buchung“ der zeitlich letzten Zeile des Tages.
 * Bank-Exporte stehen neueste zuerst oder älteste zuerst – das ergibt sich aus der Datei selbst.
 */
export function bankSaldoByDay(rows) {
  const out = new Map(); // Tag → { saldo, n }
  for (const f of new Set(rows.map((r) => r.file))) {
    const list = rows.filter((r) => r.file === f && r.saldo !== null).sort((a, b) => a.line - b.line);
    if (!list.length) continue;
    const newestFirst = list[0].book > list.at(-1).book;
    const perDay = new Map();
    for (const r of newestFirst ? [...list].reverse() : list) {
      const d = perDay.get(r.book) || { saldo: 0, n: 0 };
      perDay.set(r.book, { saldo: r.saldo, n: d.n + 1 }); // die zeitlich letzte Zeile des Tages gewinnt
    }
    // Tag in mehreren Dateien (Export mitten am Tag): die Datei mit den meisten Zeilen des Tages zählt
    for (const [day, d] of perDay) if (!out.has(day) || d.n >= out.get(day).n) out.set(day, d);
  }
  return new Map([...out].sort(([a], [b]) => a.localeCompare(b)).map(([day, d]) => [day, d.saldo]));
}

/**
 * Saldo-Abgleich eines Kontos: Kontostand laut Bank-CSV gegen Firefly, Tag für Tag.
 *   rows: alle CSV-Zeilen des Kontos (mit saldo), txs: Firefly-Buchungen des Kontos ab dem ersten
 *   CSV-Tag bis heute, accountId, current: aktueller Firefly-Kontostand, today: JJJJ-MM-TT.
 * Firefly-Buchungen zählen am Buchungstag ihrer CSV-Zeile (Firefly nimmt oft die Valuta) –
 * so bleiben nur echte Abweichungen. Ergebnis:
 *   { ok, last, bank, firefly, diff, since, before, missing, extra, wrong } oder null (keine Salden).
 *   since: ab diesem Buchungstag besteht die heutige Differenz, before: letzter Tag ohne sie;
 *   missing: CSV-Zeilen ohne Firefly-Buchung, extra: Firefly-Buchungen ohne CSV-Zeile,
 *   wrong: zugeordnet, aber mit anderem Vorzeichen (z. B. Umbuchung in falscher Richtung);
 *   twins: Journal einer extra-Buchung → gleiche, der CSV zugeordnete Buchung (vermutlich doppelt);
 *   pending: vorgemerkte Zeilen (ohne Saldo) { row, t, booked } – booked: gebuchte Fassung, falls auch in Firefly;
 *   csvGaps: Tage, an denen sich der Bank-Saldo anders ändert, als die CSV-Zeilen ergeben.
 */
export function saldoCheck(rows, txs, { accountId, current, today }) {
  const bank = bankSaldoByDay(rows);
  if (!bank.size) return null;
  const days = [...bank.keys()];
  const first = days[0];
  const signed = (t) => (String(t.source_id) === String(accountId) ? -t.amount : String(t.destination_id) === String(accountId) ? t.amount : 0);
  const own = txs.filter((t) => signed(t) !== 0 && String(t.date).slice(0, 10) <= today);
  const unique = uniqueRows(rows);
  const matched = matchRows(unique, own);
  const bankDay = new Map(); // Journal → Buchungstag laut CSV
  const wrong = [];
  const missing = [];
  for (const m of matched) {
    if (!m.t) {
      if (m.status !== 'mehrdeutig') missing.push(m.row);
      continue;
    }
    bankDay.set(String(m.t.transaction_journal_id), m.row.book);
    if (cents(signed(m.t)) !== cents(m.row.amount) || Math.sign(signed(m.t)) !== Math.sign(m.row.amount)) wrong.push({ row: m.row, t: m.t, firefly: signed(m.t) });
  }
  const dayOf = (t) => bankDay.get(String(t.transaction_journal_id)) || String(t.date).slice(0, 10);
  const last = days.at(-1);
  // Firefly-Kontostand am Ende eines Tages: heutiger Stand minus alles, was danach kam
  const after = new Map();
  for (const t of own) after.set(dayOf(t), (after.get(dayOf(t)) || 0) + signed(t));
  const ffAt = (d) => {
    let bal = Number(current);
    for (const [k, v] of after) if (k > d) bal -= v;
    return bal;
  };
  const round = (n) => Math.round(n * 100) / 100;
  const diffs = days.map((d) => [d, round(bank.get(d) - ffAt(d))]);
  const diff = diffs.at(-1)[1];
  // Anfangsguthaben und Abstimmungen gibt es nur in Firefly – keine Bank-Buchungen
  const bookkeeping = (t) => /opening|reconciliation/i.test(String(t.type));
  const extra = own.filter((t) => !bookkeeping(t) && !bankDay.has(String(t.transaction_journal_id)) && dayOf(t) >= first && dayOf(t) <= last);
  // Doppelt? Eine zugeordnete Buchung mit gleichem Betrag bis 3 Tage daneben (z. B. einmal aus der CSV dieses
  // Kontos als Ausgabe, einmal aus der des anderen Kontos als Umbuchung)
  const matchedTx = matched.filter((m) => m.t).map((m) => m.t);
  const twins = new Map();
  for (const t of extra) {
    const twin = matchedTx.find((x) => cents(signed(x)) === cents(signed(t)) && Math.sign(signed(x)) === Math.sign(signed(t))
      && Math.abs(dayNum(x.date) - dayNum(t.date)) <= 3);
    if (twin) twins.set(String(t.transaction_journal_id), twin);
  }
  // Vorgemerkte Umsätze: Zeilen ohne Saldo in Dateien, die sonst einen haben. Die Bank zählt sie (noch) nicht;
  // gebucht erscheinen sie später oft mit anderem Text/Datum erneut – in Firefly dann doppelt.
  const withSaldo = new Set(rows.filter((r) => r.saldo !== null).map((r) => r.file));
  const txOfRow = new Map(matched.filter((m) => m.t).map((m) => [m.row, m.t]));
  const pending = unique.filter((r) => r.saldo === null && withSaldo.has(r.file)).map((row) => {
    const t = txOfRow.get(row) || null;
    // gebuchte Fassung: eine andere zugeordnete Buchung mit gleichem Betrag bis 7 Tage daneben
    const booked = t ? matchedTx.find((x) => x !== t && cents(signed(x)) === cents(row.amount) && Math.sign(signed(x)) === Math.sign(row.amount)
      && Math.abs(dayNum(x.date) - dayNum(row.date)) <= 7) || null : null;
    return { row, t, booked };
  });
  // Saldo-Sprünge, die die Zeilen der CSV nicht erklären (Zeile fehlt im Export, Dateien überschneiden sich halb)
  const sumByDay = new Map();
  for (const r of unique) if (r.saldo !== null) sumByDay.set(r.book, (sumByDay.get(r.book) || 0) + r.amount);
  const csvGaps = [];
  for (let i = 1; i < days.length; i++) {
    const change = round(bank.get(days[i]) - bank.get(days[i - 1]));
    const rowsSum = round(sumByDay.get(days[i]) || 0);
    if (Math.abs(change - rowsSum) >= 0.005) csvGaps.push({ day: days[i], prev: days[i - 1], change, rows: rowsSum, delta: round(change - rowsSum) });
  }
  // Warum fehlt eine Zeile? „doppelt“: dieselbe Zeile (Tag, Betrag, Name, Text) steht zweimal bei der Bank und eine davon
  // ist in Firefly – der Importer lehnt die zweite als Duplikat ab (gleicher Inhalt = gleicher Hash).
  // „neu“: nach der letzten Firefly-Buchung dieses Kontos – Import fehlt noch oder ist abgebrochen.
  const rowKey = (r) => [r.date, r.amount, r.name, r.purpose, r.text].join('|');
  const matchedKeys = new Set(matched.filter((m) => m.t).map((m) => rowKey(m.row)));
  const lastFf = own.reduce((mx, t) => (dayOf(t) > mx ? dayOf(t) : mx), '');
  const reasons = new Map(missing.map((r) => [r, matchedKeys.has(rowKey(r)) ? 'doppelt' : !lastFf || r.book > lastFf ? 'neu' : null]));
  const result = { ok: Math.abs(diff) < 0.005, last, bank: bank.get(last), firefly: round(ffAt(last)), diff, missing, reasons, lastFf, extra, wrong, twins, pending, csvGaps, since: null, before: null };
  if (result.ok) return result;
  // seit wann besteht die heutige Differenz?
  let k = diffs.length - 1;
  while (k > 0 && Math.abs(diffs[k - 1][1] - diff) < 0.005) k -= 1;
  result.since = diffs[k][0];
  result.before = k > 0 ? diffs[k - 1][0] : null; // null: schon vor der ersten CSV-Zeile
  return result;
}

// ---- Kontostand-Vergleich zusammenfassen (Browser: CSV-Archiv · Server: Import-Bericht) -------------------
const DAY_MS = 86400000;
const dayMs = (iso) => Date.parse(`${iso}T12:00:00Z`);
const isoOfMs = (ms) => new Date(ms).toISOString().slice(0, 10);
const fmtDay = (d) => String(d).slice(0, 10).split('-').reverse().join('.');

/**
 * Ergebnis von saldoCheck in kurze, speicherbare Form: Abweichung, seit wann, verdächtige Buchungen (je max. 15),
 * Lücke ohne CSV-Datei zwischen „stimmte noch“ und „stimmt nicht mehr“.
 */
export function summarizeSaldo(res, rows, accountId) {
  const inWindow = (d) => !res.since || ((!res.before || d > isoOfMs(dayMs(res.before) - 4 * DAY_MS)) && d <= isoOfMs(dayMs(res.since) + 4 * DAY_MS));
  const rowOut = (r) => ({ date: r.book, amount: r.amount, text: [r.name, r.purpose || r.text].filter(Boolean).join(' · ').slice(0, 140) });
  const describe = (t) => [t.description, t.type === 'transfer' ? `Umbuchung ${t.source_name} → ${t.destination_name}` : t.type === 'withdrawal' ? `an ${t.destination_name}` : `von ${t.source_name}`].filter(Boolean).join(' · ');
  const txOut = (t) => {
    const twin = res.twins.get(String(t.transaction_journal_id));
    return {
      date: String(t.date).slice(0, 10), amount: String(t.source_id) === String(accountId) ? -t.amount : t.amount, text: describe(t).slice(0, 140), group: t.groupId,
      ...(twin ? { twin: `${fmtDay(twin.date)}: ${describe(twin)}`.slice(0, 160), twinGroup: twin.groupId } : {}),
    };
  };
  // zuerst, was zum Zeitpunkt der Abweichung passt
  const pick = (list, dateOf) => [...list.filter((x) => inWindow(dateOf(x))), ...list.filter((x) => !inWindow(dateOf(x)))].slice(0, 15);
  // Liegt zwischen „stimmte noch“ und „stimmt nicht mehr“ gar keine CSV-Datei? Dann sind die Buchungen dort nur
  // ungeprüft, nicht verdächtig – erst der Export für diese Tage zeigt die Ursache.
  let luecke = null;
  if (res.since && res.before) {
    const ranges = new Map(); // Datei → [erster, letzter Buchungstag]
    for (const r of rows) {
      const x = ranges.get(r.file) || [r.book, r.book];
      if (r.book < x[0]) x[0] = r.book;
      if (r.book > x[1]) x[1] = r.book;
      ranges.set(r.file, x);
    }
    const from = isoOfMs(dayMs(res.before) + DAY_MS);
    const to = isoOfMs(dayMs(res.since) - DAY_MS);
    const covered = [...ranges.values()].some(([a, b]) => a <= to && b >= from && !(b <= res.before || a >= res.since));
    if (from <= to && !covered) luecke = { von: from, bis: to, ende: [...ranges.values()].filter(([, b]) => b <= res.before).map(([, b]) => b).sort().at(-1) || res.before, start: [...ranges.values()].filter(([a]) => a >= res.since).map(([a]) => a).sort()[0] || res.since };
  }
  return {
    luecke,
    last: res.last, bank: res.bank, firefly: res.firefly, diff: res.diff, since: res.since, before: res.before,
    // fehlende Zeilen mit allem, was zum Nachtragen in Firefly nötig ist
    missing: pick(res.missing, (r) => r.book).map((r) => ({
      ...rowOut(r), reason: res.reasons?.get(r) || null, valuta: r.date, name: r.name || '', iban: r.iban || '', bic: r.bic || '',
      btext: String(r.text || '').slice(0, 100), purpose: String(r.purpose || '').slice(0, 300),
    })), missingCount: res.missing.length, lastFf: res.lastFf || null,
    extra: pick(res.extra, (t) => String(t.date).slice(0, 10)).map(txOut), extraCount: res.extra.length,
    wrong: res.wrong.slice(0, 15).map((w) => ({ ...rowOut(w.row), firefly: w.firefly, group: w.t.groupId, transfer: w.t.type === 'transfer' })), wrongCount: res.wrong.length,
    // vorgemerkt: nur, was in Firefly steckt (sonst stört es den Kontostand nicht)
    pending: pick(res.pending.filter((p) => p.t), (p) => p.row.book).map((p) => ({
      ...rowOut(p.row), group: p.t.groupId,
      ...(p.booked ? { twin: `${fmtDay(p.booked.date)}: ${describe(p.booked)}`.slice(0, 160), twinGroup: p.booked.groupId } : {}),
    })),
    gaps: res.csvGaps.slice(0, 10).map((x) => ({ date: x.day, prev: x.prev, change: x.change, rows: x.rows, amount: x.delta })),
  };
}

/** Eckdaten einer Bank-CSV: eigenes Konto (häufigste IBAN Auftragskonto), Zeitraum, Zeilen. */
export function fileInfo(text) {
  try {
    const parsed = readRows(text);
    const dates = parsed.rows.map((r) => r.date).sort();
    const owns = new Map();
    parsed.rows.forEach((r) => r.own && owns.set(r.own.toUpperCase(), (owns.get(r.own.toUpperCase()) || 0) + 1));
    const own = [...owns].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    return { own, from: dates[0] || '', to: dates.at(-1) || '', rows: parsed.rows.length, ...(parsed.rows.length ? {} : { error: 'keine Buchungszeilen erkannt' }) };
  } catch (err) {
    return { own: '', from: '', to: '', rows: 0, error: err.message };
  }
}

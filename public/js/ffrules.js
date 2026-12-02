// Firefly-Regeln nachvollziehen (Browser und Server): Welche Regel trifft eine Buchung, in welcher Reihenfolge, und
// welche Kategorie steht am Ende? Und: Wo setzen Regeln für denselben Empfänger verschiedene Kategorien?
// Firefly führt die Regelgruppen nach ihrer Reihenfolge aus, darin die Regeln nach ihrer Reihenfolge; „Verarbeitung
// stoppen“ einer Regel beendet die Gruppe. Strikt = alle Bedingungen, sonst eine reicht. Spätere Regeln sehen, was
// frühere gesetzt haben (z. B. „ohne Kategorie“ ist nach einer gesetzten Kategorie nicht mehr erfüllt).

const low = (s) => String(s ?? '').trim().toLowerCase();
const num = (v) => Number(String(v ?? '').replace(',', '.'));

/** Woher eine Regelgruppe stammt (Dashboard-Bereich oder eigene Firefly-Regel). */
export function sourceOf(groupTitle) {
  const t = String(groupTitle || '');
  if (t === 'Dashboard: Händler → Kategorie (Zuordnen)') return 'zuordnen';
  if (t === 'Dashboard: Händler → Kategorie (Import)') return 'import';
  if (t === 'Dashboard: Kategorien zusammengeführt') return 'zusammen';
  if (t === 'Firefly Dashboard (Labor)') return 'labor';
  return 'eigen';
}
export const SOURCES = {
  zuordnen: { label: 'Zuordnen', href: '#/zuordnen?karte=z-ff' },
  import: { label: 'Import-Konfiguration', href: '#/aufraeumen?karte=a-import' },
  zusammen: { label: 'Kategorien zusammenführen', href: '#/aufraeumen?karte=a-catmerge' },
  labor: { label: 'Labor', href: '#/labor?tab=regeln' },
  eigen: { label: 'eigene Firefly-Regel', href: null },
};

const party = (t) => (t.type === 'deposit' ? t.source_name : t.destination_name);
const TESTS = {
  destination_account_is: (t, v) => low(t.destination_name) === low(v),
  destination_account_contains: (t, v) => low(t.destination_name).includes(low(v)),
  destination_account_starts: (t, v) => low(t.destination_name).startsWith(low(v)),
  destination_account_ends: (t, v) => low(t.destination_name).endsWith(low(v)),
  source_account_is: (t, v) => low(t.source_name) === low(v),
  source_account_contains: (t, v) => low(t.source_name).includes(low(v)),
  source_account_starts: (t, v) => low(t.source_name).startsWith(low(v)),
  source_account_ends: (t, v) => low(t.source_name).endsWith(low(v)),
  account_is: (t, v) => [t.source_name, t.destination_name].some((n) => low(n) === low(v)),
  account_contains: (t, v) => [t.source_name, t.destination_name].some((n) => low(n).includes(low(v))),
  description_is: (t, v) => low(t.description) === low(v),
  description_contains: (t, v) => low(t.description).includes(low(v)),
  description_starts: (t, v) => low(t.description).startsWith(low(v)),
  description_ends: (t, v) => low(t.description).endsWith(low(v)),
  notes_is: (t, v) => low(t.notes) === low(v),
  notes_contains: (t, v) => low(t.notes).includes(low(v)),
  notes_starts: (t, v) => low(t.notes).startsWith(low(v)),
  notes_ends: (t, v) => low(t.notes).endsWith(low(v)),
  amount_exactly: (t, v) => Math.abs(Math.abs(num(t.amount)) - num(v)) < 0.005,
  amount_is: (t, v) => Math.abs(Math.abs(num(t.amount)) - num(v)) < 0.005,
  amount_less: (t, v) => Math.abs(num(t.amount)) < num(v),
  amount_more: (t, v) => Math.abs(num(t.amount)) > num(v),
  transaction_type: (t, v) => low(t.type) === low(v),
  has_no_category: (t) => !t.category_name,
  has_any_category: (t) => Boolean(t.category_name),
  category_is: (t, v) => low(t.category_name) === low(v),
  has_no_tag: (t) => !(t.tags || []).length,
  has_any_tag: (t) => (t.tags || []).length > 0,
  tag_is: (t, v) => (t.tags || []).some((x) => low(x) === low(v)),
  currency_is: (t, v) => low(t.currency_code) === low(v),
  iban_contains: (t, v) => [t.source_iban, t.destination_iban].some((x) => low(x).replace(/\s/g, '').includes(low(v).replace(/\s/g, ''))),
};
// ohne Wirkung auf die Auswahl (der Auslöser selbst, Datumsbereich beim Anwenden)
const IGNORE = new Set(['user_action']);

/** Trifft die Regel die Buchung? true / false / null (Bedingung, die das Dashboard nicht nachbilden kann). */
export function ruleMatches(rule, t) {
  const triggers = (rule.triggers || []).filter((x) => x.active !== false && !IGNORE.has(x.type));
  if (!triggers.length) return null;
  let unknown = false;
  const results = triggers.map((x) => {
    const fn = TESTS[x.type];
    if (!fn) {
      unknown = true;
      return null;
    }
    const r = fn(t, x.value);
    return x.prohibited ? !r : r;
  });
  if (rule.strict !== false) {
    if (results.some((r) => r === false)) return false;
    return unknown ? null : true;
  }
  if (results.some((r) => r === true)) return true;
  return unknown ? null : false;
}

/** Regeln in Firefly-Reihenfolge (Gruppe, dann Regel). */
export const ordered = (rules) => [...rules].filter((r) => r.active !== false && r.gruppeAktiv !== false)
  .sort((a, b) => (a.gruppeOrder ?? 0) - (b.gruppeOrder ?? 0) || (a.order ?? 0) - (b.order ?? 0) || Number(a.id) - Number(b.id));

const categoryAction = (r) => (r.actions || []).filter((a) => a.active !== false).find((a) => a.type === 'set_category' || a.type === 'clear_category');

/**
 * Nachspielen, was Firefly mit der Buchung macht – ab „ohne Kategorie“ (wie beim Import) oder ab dem jetzigen Stand.
 * Ergebnis: { schritte: [{ regel, trifft (true/false/null), setzt, vorher, nachher }], kategorie, unklar }
 */
export function simulate(rules, tx, { fromScratch = true } = {}) {
  const t = { ...tx, category_name: fromScratch ? null : tx.category_name || null };
  const schritte = [];
  let stoppedGroup = null;
  let unklar = false;
  for (const r of ordered(rules)) {
    if (stoppedGroup && r.gruppeId === stoppedGroup) continue;
    const trifft = ruleMatches(r, t);
    if (trifft === null) unklar = true;
    const act = categoryAction(r);
    const vorher = t.category_name;
    if (trifft) {
      if (act?.type === 'set_category') t.category_name = act.value;
      if (act?.type === 'clear_category') t.category_name = null;
      if (r.stop) stoppedGroup = r.gruppeId;
    }
    if (trifft !== false) schritte.push({ regel: r, trifft, setzt: act ? (act.type === 'clear_category' ? '(keine)' : act.value) : null, vorher, nachher: t.category_name });
  }
  return { schritte, kategorie: t.category_name, unklar };
}

/** Empfänger, auf den eine Regel zielt (für Konflikte): Wert der Bedingung „Empfänger/Zahler ist/enthält …“. */
function partyKey(rule) {
  const x = (rule.triggers || []).find((tr) => /^(destination|source)_account_(is|contains|starts)$/.test(tr.type) && tr.active !== false && !tr.prohibited);
  return x ? low(x.value) : null;
}

/**
 * Regeln, die für denselben Empfänger verschiedene Kategorien setzen – aus verschiedenen Gruppen oder in derselben.
 * Je Empfänger: die Regeln in Ausführungsreihenfolge; die letzte ohne „nur ohne Kategorie“ gewinnt in der Regel.
 */
export function conflicts(rules) {
  const by = new Map();
  for (const r of ordered(rules)) {
    const act = categoryAction(r);
    const k = partyKey(r);
    if (!act || act.type !== 'set_category' || !k) continue;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push({ regel: r, kategorie: act.value, nurOhne: (r.triggers || []).some((x) => x.type === 'has_no_category' && x.active !== false),
      zusatz: (r.triggers || []).filter((x) => !/^(destination|source)_account_/.test(x.type) && !['has_no_category', 'transaction_type'].includes(x.type)).length > 0 });
  }
  const out = [];
  for (const [k, list] of by) {
    // nur echte Widersprüche: verschiedene Kategorien ohne zusätzliche Unterscheidung (z. B. Betrag, Text)
    const plain = list.filter((x) => !x.zusatz);
    if (new Set(plain.map((x) => low(x.kategorie))).size < 2) continue;
    // Gewinner bei einer Buchung ohne Kategorie: nachspielen mit einer Muster-Buchung
    const sample = { type: 'withdrawal', destination_name: k, source_name: k, description: '', notes: '', amount: '0' };
    const sim = simulate(plain.map((x) => x.regel), sample);
    out.push({ empfaenger: k, regeln: plain, gewinnt: sim.kategorie });
  }
  return out.sort((a, b) => a.empfaenger.localeCompare(b.empfaenger, 'de'));
}

/** Bedingungen lesbar. */
const OPS = { is: 'ist', contains: 'enthält', starts: 'beginnt mit', ends: 'endet mit', exactly: 'ist genau', less: 'kleiner als', more: 'größer als' };
const FIELDS = { destination_account: 'Empfänger', source_account: 'Zahler', account: 'Konto', description: 'Beschreibung', notes: 'Notiz', amount: 'Betrag' };
export function triggerText(x) {
  if (x.type === 'has_no_category') return 'ohne Kategorie';
  if (x.type === 'has_any_category') return 'mit Kategorie';
  if (x.type === 'transaction_type') return { withdrawal: 'Ausgabe', deposit: 'Einnahme', transfer: 'Umbuchung' }[x.value] || x.value;
  if (x.type === 'category_is') return `Kategorie ist „${x.value}“`;
  if (x.type === 'tag_is') return `Tag „${x.value}“`;
  const m = /^(destination_account|source_account|account|description|notes|amount)_(is|contains|starts|ends|exactly|less|more)$/.exec(x.type);
  if (m) return `${x.prohibited ? 'nicht: ' : ''}${FIELDS[m[1]]} ${OPS[m[2]]} „${x.value}“`;
  return `${x.type}${x.value ? ` „${x.value}“` : ''}`;
}
export const actionText = (a) => (a.type === 'set_category' ? `Kategorie → „${a.value}“` : a.type === 'add_tag' ? `Tag + „${a.value}“` : a.type === 'clear_category' ? 'Kategorie entfernen' : `${a.type}${a.value ? ` „${a.value}“` : ''}`);

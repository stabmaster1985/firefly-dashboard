// Buchungen aus dem Dashboard heraus ändern – über n8n-Automationen
// (Auslöser „Kategorie übernehmen“ / „Tags setzen“). Das Dashboard selbst
// schreibt nie in Firefly; das übernimmt der Workflow.

import * as api from './api.js';
import { esc } from './util.js';
import { startTask } from './activity.js';

let actionsPromise = null;
/** Automationen einmal je Seitenaufruf laden. */
function loadActions() {
  actionsPromise ||= fetch('/local/actions').then((r) => r.json()).catch(() => []);
  return actionsPromise;
}

/** Automation mit diesem Auslöser, falls eingerichtet. */
export const actionFor = (trigger) => loadActions().then((list) => list.find((a) => a.trigger === trigger) || null);

const partyOf = (t) => (t.type === 'deposit' ? t.source_name : t.destination_name);

/** Gemeinsame Angaben zur Buchung für den Workflow. */
const baseContext = (t) => ({
  transaction_group_id: t.groupId,
  transaction_journal_id: t.transaction_journal_id,
  beschreibung: t.description,
  empfaenger: partyOf(t),
  betrag: t.amount,
  datum: String(t.date).slice(0, 10),
});

/** Startet eine Automation; liefert die Antwort des Servers ({ ok, status, response }). */
export async function runAction(action, context) {
  const res = await fetch(`/local/actions/${encodeURIComponent(action.id)}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'firefly-dashboard' },
    body: JSON.stringify({ context }),
  }).then((r) => r.json());
  if (res.ok) api.forget(); // Daten haben sich geändert
  return res;
}

export const setCategory = (action, t, name, id) =>
  runAction(action, { typ: 'kategorie_setzen', ...baseContext(t), kategorie: name, kategorie_id: id ?? null });

/**
 * Buchungen in Firefly löschen (ganze Buchung samt Aufteilungen) – über den Workflow „Kategorie übernehmen“
 * (typ „buchungen_loeschen“, Zweig „Konten?“ in n8n/firefly-buchung-bearbeiten.json). Ältere Workflows kennen
 * den Typ nicht – dann sagt die Meldung, dass der Workflow aktualisiert werden muss.
 */
export async function deleteBookings(action, groupIds, info = {}) {
  const gruppen = [...new Set(groupIds.map(String))].filter((x) => /^\d+$/.test(x));
  const res = await runAction(action, { typ: 'buchungen_loeschen', gruppen, ...info }).catch((err) => ({ ok: false, response: err.message }));
  if (res.ok) return res;
  const msg = String(res.response || '');
  const old = /Unbekannter typ|Nichts zu tun|buchungen_loeschen/i.test(msg) || res.status === 500;
  throw new Error(old
    ? `Der n8n-Workflow kann noch keine Buchungen löschen – bitte die aktuelle Vorlage n8n/firefly-buchung-bearbeiten.json in n8n importieren (bzw. den Knoten „Konten-Anfragen bauen“ übernehmen). (${res.status || 'Fehler'})`
    : `n8n antwortet mit ${res.status || 'Fehler'}: ${msg.slice(0, 160)}`);
}

/** Leere Kategorien in Firefly löschen (typ „kategorien_loeschen“, Zweig „Konten?“) – das Dashboard prüft vorher, dass sie leer sind. */
export async function deleteCategories(action, ids, info = {}) {
  const list = [...new Set(ids.map(String))].filter((x) => /^\d+$/.test(x));
  const task = startTask(`${list.length} Kategorie${list.length === 1 ? '' : 'n'} in Firefly löschen`);
  const res = await runAction(action, { typ: 'kategorien_loeschen', ids: list, ...info }).catch((err) => ({ ok: false, response: err.message })).finally(() => task.done());
  if (res.ok) return res;
  const msg = String(res.response || '');
  const old = /Unbekannter typ|Nichts zu tun|kategorien_loeschen/i.test(msg) || res.status === 500;
  throw new Error(old
    ? `Der n8n-Workflow kann noch keine Kategorien löschen – bitte die aktuelle Vorlage n8n/firefly-buchung-bearbeiten.json in n8n importieren (bzw. die Knoten „Konten?“ und „Konten-Anfragen bauen“ übernehmen). (${res.status || 'Fehler'})`
    : `n8n antwortet mit ${res.status || 'Fehler'}: ${msg.slice(0, 160)}`);
}

/** Weitere Aufträge im Zweig „Konten?“ (konten_loeschen, tags_loeschen, regeln_aendern …) – mit Hinweis bei alter Vorlage. */
export async function runCleanupTask(action, typ, payload, was) {
  const task = startTask(`Aufräumen in Firefly: ${was}`);
  const res = await runAction(action, { typ, ...payload }).catch((err) => ({ ok: false, response: err.message })).finally(() => task.done());
  if (res.ok) return res;
  const msg = String(res.response || '');
  // aktuelle Vorlage: Firefly-Fehler kommen als 422 mit { fehler: [...] } zurück
  const ff = fireflyErrors(msg);
  if (ff.length) throw new Error(`Firefly lehnt ab (${res.status}): ${ff.join(' · ')}`);
  if (/Unbekannter typ|Nichts zu tun/i.test(msg)) {
    throw new Error(`Der n8n-Workflow kann noch keine ${was} – bitte die aktuelle Vorlage n8n/firefly-buchung-bearbeiten.json in n8n importieren (bzw. die Knoten „Konten?“, „Konten-Anfragen bauen“, „Konto-Anfrage“ und „Antwort Konten“ übernehmen).`);
  }
  if (res.status === 500) {
    throw new Error(`n8n meldet einen Fehler (500) – entweder ist der Workflow noch nicht die aktuelle Vorlage n8n/firefly-buchung-bearbeiten.json (Knoten „Konten?“, „Konten-Anfragen bauen“, „Konto-Anfrage“, „Antwort Konten“), oder Firefly hat abgelehnt. In n8n unter „Executions“ steht beim roten Knoten der Grund; mit der aktuellen Vorlage zeigt das Dashboard ihn direkt.${msg ? ` (${msg.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)})` : ''}`);
  }
  throw new Error(`n8n antwortet mit ${res.status || 'Fehler'}: ${msg.slice(0, 160)}`);
}
/** Fehlermeldungen von Firefly aus der Antwort „Antwort Konten“ ({ fehler: [Firefly-Antworttext …] }). */
function fireflyErrors(text) {
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return [];
  }
  return (Array.isArray(body?.fehler) ? body.fehler : []).map((f) => {
    try {
      const e = JSON.parse(f);
      const details = e.errors ? Object.values(e.errors).flat().join(', ') : '';
      return details || e.message || String(f);
    } catch {
      return String(f).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }
  }).filter(Boolean).slice(0, 3).map((x) => x.slice(0, 200));
}

/**
 * Kategorien für viele Buchungen setzen (typ „kategorien_uebernehmen“) – gemeinsam für Zuordnen, Aufräumen und „Nur im
 * Dashboard“. Kleine Pakete, Größe nach Antwortzeit (Ziel ~25 s): Ein Proxy vor n8n bricht lange Anfragen nach ~60 s mit
 * 504 ab; n8n arbeitet dann meist weiter – kurz warten, in Firefly nachsehen, nur den Rest erneut (höchstens zweimal).
 * Läuft, solange es dauert, in der Anzeige „Was gerade läuft“ (Kopfzeile) mit.
 * list: [{ g, j, kategorie, alt?, date?, description?, amount? }]
 * Rückgabe: { ok, total, last (letzte Fehlerantwort von n8n oder null), error, check (mit verify: Stichprobe aus Firefly) }
 */
export async function setCategoriesChunked(action, list, progress = () => {}, { verify = false, label = 'Kategorien in Firefly setzen' } = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'firefly-dashboard' };
  const check = (part) => fetch('/local/autocat', { method: 'POST', headers, body: JSON.stringify({ pruefeKategorien: part.map((x) => ({ g: x.g, j: x.j, kategorie: x.kategorie })) }) })
    .then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const task = startTask(label);
  const say = (msg) => {
    task.update(msg);
    progress(msg);
  };
  const total = list.length;
  const queue = list.map((x) => ({ x, tries: 0 }));
  let ok = 0;
  let last = null;
  let size = 8;
  try {
    while (queue.length) {
      const part = queue.splice(0, size);
      say(`Setze Kategorien … ${total - queue.length - part.length} von ${total}`);
      const t0 = Date.now();
      const r = await runAction(action, {
        typ: 'kategorien_uebernehmen',
        aenderungen: part.map(({ x }) => ({ transaction_group_id: x.g, transaction_journal_id: x.j, datum: x.date || null, beschreibung: x.description || null, betrag: x.amount ?? null, kategorie_alt: x.alt || null, kategorie: x.kategorie })),
      }).catch((err) => ({ ok: false, response: err.message }));
      if (r.ok) {
        ok += part.length;
        size = Math.max(2, Math.min(25, Math.round(size * 25_000 / Math.max(1000, Date.now() - t0))));
        continue;
      }
      last = r;
      const timeout = !r.status || [502, 503, 504, 524].includes(r.status);
      if (!timeout) continue; // echter Fehler: nicht wiederholen
      say(`Zeitüberschreitung bei n8n – prüfe in Firefly, was angekommen ist … (${total - queue.length - part.length} von ${total})`);
      await sleep(30_000);
      let rest = part;
      const c = await check(part.map((p) => p.x));
      if (c && !c.fehler) {
        const missing = new Set(c.fehlt.map((m) => String(m.j)));
        rest = part.filter((p) => missing.has(String(p.x.j)));
        ok += part.length - rest.length;
      }
      size = Math.max(2, Math.floor(size / 2));
      queue.unshift(...rest.filter((p) => p.tries < 2).map((p) => ({ ...p, tries: p.tries + 1 })));
    }
    let checked = null;
    if (verify && ok) {
      say('Prüfe in Firefly, ob die Kategorien angekommen sind …');
      checked = await check(list);
    }
    const body = String(last?.response || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return { ok, total, last: ok < total ? last : null, error: last && ok < total ? `${last.status ? `HTTP ${last.status}` : 'keine Antwort'}${body ? `: ${body.slice(0, 120)}` : ''}` : '', check: checked };
  } finally {
    task.done();
  }
}

export const setTags = (action, t, tags, change = {}) =>
  runAction(action, { typ: 'tags_setzen', ...baseContext(t), tags, tag_hinzugefuegt: change.added ?? null, tag_entfernt: change.removed ?? null });

let listsPromise = null;
function loadLists() {
  listsPromise ||= Promise.all([
    api.getAll('categories').then((l) => l.map((c) => ({ id: c.id, name: c.attributes.name }))).catch(() => []),
    api.getAll('tags').then((l) => l.map((x) => x.attributes.tag)).catch(() => []),
  ]).then(([categories, tags]) => {
    const byName = (a, b) => a.localeCompare(b, 'de');
    categories.sort((a, b) => byName(a.name, b.name));
    tags.sort(byName);
    // gemeinsame Auswahllisten für alle Eingabefelder
    document.getElementById('ffd-cat-list')?.remove();
    document.getElementById('ffd-tag-list')?.remove();
    document.body.insertAdjacentHTML('beforeend',
      `<datalist id="ffd-cat-list">${categories.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist>
       <datalist id="ffd-tag-list">${tags.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`);
    return { categories, tags };
  });
  return listsPromise;
}

const status = (el, text, cls = '') => {
  el.className = `tx-edit-status ${cls}`;
  el.textContent = text;
};

/**
 * Füllt den Bereich „Ändern“ in aufgeklappten Buchungsdetails. onChange wird
 * nach einer erfolgreichen Änderung aufgerufen (Details neu zeichnen).
 */
export async function enhanceTxEdit(slot, t, onChange) {
  if (!slot || t.type === 'opening balance' || t.type === 'reconciliation') return;
  const [catAction, tagAction] = await Promise.all([actionFor('categorize'), actionFor('tags')]);
  if (!slot.isConnected) return;
  if (!catAction && !tagAction) {
    slot.innerHTML = `<p class="muted">Kategorie und Tags direkt hier ändern: in den <a href="#/automationen">Automationen</a> einen n8n-Workflow mit
      Auslöser „Kategorie übernehmen“ bzw. „Tags setzen“ anlegen (Vorlage: <code>n8n/firefly-buchung-bearbeiten.json</code>).</p>`;
    return;
  }
  const { categories } = await loadLists();
  if (!slot.isConnected) return;
  const tags = [...(t.tags || [])];
  slot.innerHTML = `
    ${catAction ? `<form class="tx-edit-row" data-form="cat">
      <label>Kategorie <input name="cat" list="ffd-cat-list" value="${esc(t.category_name || '')}" placeholder="Kategorie wählen …" autocomplete="off"></label>
      <button class="btn small">Setzen</button></form>` : ''}
    ${tagAction ? `<form class="tx-edit-row" data-form="tag">
      <span class="tx-edit-tags">${tags.map((x) => `<span class="tag">${esc(x)} <button type="button" class="chip-x" data-untag="${esc(x)}" aria-label="Tag ${esc(x)} entfernen">✕</button></span>`).join('')}</span>
      <label>Tag <input name="tag" list="ffd-tag-list" placeholder="Tag hinzufügen …" autocomplete="off"></label>
      <button class="btn small">Hinzufügen</button></form>` : ''}
    <div class="tx-edit-status" role="status"></div>`;
  const out = slot.querySelector('.tx-edit-status');

  const busy = (on) => slot.querySelectorAll('button, input').forEach((el) => (el.disabled = on));
  const apply = async (label, run, onOk) => {
    busy(true);
    status(out, `${label} – sende an n8n …`);
    try {
      const res = await run();
      if (!res.ok) throw new Error(res.status ? `HTTP ${res.status}` : res.response || res.message || 'fehlgeschlagen');
      onOk();
      onChange?.();
    } catch (err) {
      busy(false);
      status(out, `Fehler: ${err.message}`, 'bad');
    }
  };

  slot.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.dataset.form === 'cat') {
      const name = form.cat.value.trim();
      if (!name || name === t.category_name) return;
      const known = categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (!known && !window.confirm(`Kategorie „${name}“ gibt es noch nicht – neu anlegen lassen?`)) return;
      const finalName = known?.name || name;
      apply(`Kategorie „${finalName}“`, () => setCategory(catAction, t, finalName, known?.id), () => {
        t.category_name = finalName;
        t.category_id = known?.id ?? null;
      });
    } else {
      const tag = form.tag.value.trim();
      if (!tag || tags.includes(tag)) return;
      apply(`Tag „${tag}“`, () => setTags(tagAction, t, [...tags, tag], { added: tag }), () => (t.tags = [...tags, tag]));
    }
  });
  slot.addEventListener('click', (e) => {
    const x = e.target.closest('[data-untag]');
    if (!x) return;
    const tag = x.dataset.untag;
    const next = tags.filter((v) => v !== tag);
    apply(`Tag „${tag}“ entfernen`, () => setTags(tagAction, t, next, { removed: tag }), () => (t.tags = next));
  });
}

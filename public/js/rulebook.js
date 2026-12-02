// „Wer setzt welche Kategorie?“ – alle Firefly-Regeln an einer Stelle:
//  - Karte in Aufräumen: Widersprüche (gleicher Empfänger, verschiedene Kategorien), Suche, Gruppen-Reihenfolge,
//    je Regel woher sie kommt und wo man sie ändert
//  - in den Buchungsdetails: „Welche Regeln?“ – nachgespielt, was Firefly beim Import mit der Buchung macht
// Grundlage: GET /local/bezuege?art=regelwerk (lib/refs.js), Logik in ffrules.js.

import { esc } from './util.js';
import { simulate, conflicts, ordered, sourceOf, SOURCES, triggerText, actionText } from './ffrules.js';
import { runAction } from './txedit.js';
import { toFireflyRules } from './rules.js';

const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'firefly-dashboard' };
const IMPORT_GROUP = 'Dashboard: Händler → Kategorie (Import)';
let bookCache = null; // { at, promise }
export function loadRuleBook(fresh = false) {
  if (fresh || !bookCache || Date.now() - bookCache.at > 5 * 60_000) {
    bookCache = { at: Date.now(), promise: fetch(`/local/bezuege?art=regelwerk${fresh ? '&frisch=1' : ''}`, { headers: { 'X-No-Cache': '1' } })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || `HTTP ${r.status}`);
        return d;
      }) };
  }
  return bookCache.promise;
}

const ffEdit = (r) => (window.FFD_CONFIG?.fireflyUrl ? `${window.FFD_CONFIG.fireflyUrl}/rules/edit/${encodeURIComponent(r.id)}` : null);
/** Wo man eine Regel ändert: im Dashboard (je Herkunft) bzw. in Firefly. */
function whereLinks(r) {
  const src = sourceOf(r.gruppe);
  const s = SOURCES[src];
  const ff = ffEdit(r);
  return `${s.href ? `<a href="${s.href}">im Dashboard ändern: ${esc(s.label)}</a>` : ''}${s.href && ff ? ' · ' : ''}${ff ? `<a href="${esc(ff)}" target="_blank" rel="noopener">in Firefly${s.href ? ' ansehen' : ' bearbeiten'} ↗</a>` : ''}`;
}
const badge = (r) => `<span class="badge${sourceOf(r.gruppe) === 'eigen' ? '' : ' auto'}" title="Regelgruppe „${esc(r.gruppe)}“">${esc(SOURCES[sourceOf(r.gruppe)].label)}</span>`;
const ruleLine = (r) => `<div class="title rb-wrap">${esc(r.titel)} ${badge(r)}${r.active === false ? ' <span class="badge">inaktiv</span>' : ''}</div>
  <div class="subtitle rb-wrap">wenn ${(r.triggers || []).filter((x) => x.active !== false).map((x) => esc(triggerText(x))).join(r.strict === false ? ' oder ' : ' und ')} → ${(r.actions || []).filter((a) => a.active !== false).map((a) => esc(actionText(a))).join(', ') || '–'}${(r.actions || []).some((a) => a.active === false) ? ' <span class="bad">(Aktion inaktiv!)</span>' : ''}</div>
  <div class="flow rb-wrap">${whereLinks(r)}</div>`;

// ================================================================================================
export function rulebookCard(el, meta, { rulesAction }) {
  let book = null; // null | 'laden' | Fehlertext | Daten
  let q = '';
  let note = '';

  async function load(fresh = false) {
    book = 'laden';
    render();
    try {
      book = await loadRuleBook(fresh);
    } catch (err) {
      book = err.message;
    }
    render();
  }

  function render() {
    if (!el.isConnected) return;
    if (book === null || book === 'laden') {
      el.innerHTML = `<p class="muted" style="margin-top:0">Zeigt alle Firefly-Regeln, die Kategorien setzen – woher sie kommen (Zuordnen, Import-Konfiguration, Labor, eigene) und wo sich Regeln für denselben Empfänger widersprechen.</p>
        <p class="muted"><span class="spinner"></span> Lese die Regeln aus Firefly …</p>`;
      return;
    }
    if (typeof book === 'string') {
      el.innerHTML = `<p class="bad">${esc(book)}</p><button class="btn small" type="button" data-rb-load>Erneut</button>`;
      return;
    }
    const rules = book.regeln;
    const conf = conflicts(rules);
    const ql = q.trim().toLowerCase();
    const found = ql.length >= 2 ? ordered(rules).filter((r) => [r.titel, r.gruppe, ...(r.triggers || []).map((x) => x.value), ...(r.actions || []).map((a) => a.value)]
      .some((v) => String(v ?? '').toLowerCase().includes(ql))) : [];
    const pos = new Map(ordered(rules).map((r, i) => [r.id, i + 1]));
    meta.textContent = `${rules.length} Regeln · ${conf.length} Widerspr${conf.length === 1 ? 'uch' : 'üche'}`;
    el.innerHTML = `<p class="muted" style="margin-top:0">Firefly führt die Regelgruppen nacheinander aus (Reihenfolge unten), darin die Regeln nach ihrer Nummer – eine spätere Regel überschreibt, was eine frühere gesetzt hat. Regeln mit „ohne Kategorie“ greifen nur, solange noch keine gesetzt ist.</p>
      ${note ? `<div class="cm-note" role="status">${note}</div>` : ''}
      <div class="rb-search"><input class="input" type="search" data-rb-q value="${esc(q)}" placeholder="Händler, Text oder Kategorie suchen – z. B. Vodafone" aria-label="Regeln suchen">
        <button class="link-btn" type="button" data-rb-load="frisch">neu laden</button></div>
      ${ql.length >= 2 ? `<h3 class="sub-h">${found.length} Regel${found.length === 1 ? '' : 'n'} zu „${esc(q)}“ – in Ausführungsreihenfolge</h3>
        ${found.length ? `<div class="list">${found.map((r) => `<div class="row" style="cursor:default;align-items:start"><div class="task-n" title="Nr. in der Ausführung">${pos.get(r.id)}</div><div style="min-width:0">${ruleLine(r)}</div></div>`).join('')}</div>` : '<div class="empty">Keine Regel gefunden.</div>'}` : ''}
      <h3 class="sub-h" style="margin-top:16px">Widersprüche: gleicher Empfänger, verschiedene Kategorien (${conf.length})</h3>
      ${conf.length ? `<div class="list">${conf.map((c) => `<div class="row rb-conf" style="cursor:default;display:block">
          <div class="title">„${esc(c.empfaenger)}“ <span class="muted small-text">→ am Ende (Buchung ohne Kategorie):</span> <b>${esc(c.gewinnt || '–')}</b></div>
          <ol class="rb-steps">${c.regeln.map((x) => `<li>${badge(x.regel)} → <b>${esc(x.kategorie)}</b>${x.nurOhne ? ' <span class="muted">(nur ohne Kategorie)</span>' : ' <span class="muted">(immer)</span>'} <span class="flow">· ${whereLinks(x.regel)}${sourceOf(x.regel.gruppe) === 'import' && x.regel.marker && rulesAction ? ` · <button class="link-btn" type="button" data-rb-off="${esc(x.regel.marker)}" data-rb-name="${esc(c.empfaenger)}">diese Import-Regel abschalten</button>` : ''}</span></li>`).join('')}</ol></div>`).join('')}</div>
        ${conf.some((c) => c.regeln.some((x) => sourceOf(x.regel.gruppe) === 'import')) && rulesAction ? `<button class="btn small" type="button" data-rb-off-all style="margin-top:8px">Alle Import-Regeln abschalten, die einer anderen Regel widersprechen</button>
          <p class="muted small-text">Die Regeln aus der Import-Konfiguration stammen aus der alten Zuordnung des Data Importers und greifen immer – auch über deine Zuordnungen. Abschalten nimmt sie aus der Gruppe „${esc(IMPORT_GROUP)}“ (im Plan unter Aufräumen → „Regeln aus der Import-Konfiguration“ wieder einschaltbar).</p>` : ''}`
    : '<div class="empty">Keine Widersprüche – jeder Empfänger bekommt von allen Regeln dieselbe Kategorie.</div>'}
      <details class="r-hidden" style="margin-top:12px"><summary>Reihenfolge der Regelgruppen (${book.gruppen.length})</summary>
        <ol>${book.gruppen.map((g) => `<li>${esc(g.titel)} <span class="muted">· ${rules.filter((r) => r.gruppeId === g.id).length} Regeln${g.aktiv ? '' : ' · inaktiv'} · ${esc(SOURCES[sourceOf(g.titel)].label)}</span></li>`).join('')}</ol>
        <p class="muted small-text">Die Reihenfolge änderst du in Firefly unter Automatisierung → Regeln (Gruppen nach oben/unten).</p></details>
      <p class="muted small-text">Für eine einzelne Buchung: Buchung aufklappen → „Welche Regeln?“ zeigt Schritt für Schritt, welche Regel was setzt.</p>`;
    const inp = el.querySelector('[data-rb-q]');
    if (inp && document.activeElement?.dataset?.rbQ === undefined && q) inp.setSelectionRange?.(q.length, q.length);
  }

  /** Import-Regeln abschalten: im Plan (Aufräumen) deaktivieren und die Gruppe in Firefly neu abgleichen. */
  async function disableImport(ids) {
    const plan = await fetch('/local/cleanup/import').then((r) => r.json());
    const known = ids.filter((id) => plan.items?.[id]);
    if (!known.length) throw new Error('Die Regel steht nicht (mehr) im Import-Plan – in Firefly von Hand löschen oder die Import-Regeln unter Aufräumen neu übertragen.');
    const changes = Object.fromEntries(known.map((id) => [id, { enabled: false }]));
    const res = await fetch('/local/cleanup/import/items', { method: 'POST', headers, body: JSON.stringify({ changes }) });
    if (!res.ok) throw new Error(`Plan: HTTP ${res.status}`);
    const fresh = await fetch('/local/cleanup/import').then((r) => r.json());
    // wie „Regeln übertragen“ in Aufräumen: alle eingeschalteten Einträge des Plans als Gruppe abgleichen
    const items = Object.entries(fresh.items || {}).map(([id, it]) => ({ id, ...it }));
    const rules = items.filter((i) => i.enabled && i.value && i.category).map((i) => ({
      id: i.id, enabled: true, direction: i.direction, when: [{ field: 'party', op: i.op, value: i.value }], setCategory: i.category, addTags: [],
    }));
    const regeln = toFireflyRules(rules).map((r, k, all) => ({ ...r, order: all.length - k, description: `Aus der Import-Konfiguration (Dashboard) · id:${r.labor_id}` }));
    const out = await runAction(rulesAction, { typ: 'regeln_anlegen', gruppe: IMPORT_GROUP, gruppe_key: 'import-mapping', regeln, anwenden: null });
    if (!out.ok) throw new Error(`n8n antwortet mit ${out.status || 'Fehler'}`);
    await fetch('/local/cleanup/import/sent', { method: 'POST', headers, body: JSON.stringify({ ids: rules.map((r) => r.id) }) }).catch(() => {});
    return known.length;
  }

  el.addEventListener('input', (e) => {
    if (e.target.dataset.rbQ === undefined) return;
    q = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const inp = el.querySelector('[data-rb-q]');
    inp.focus();
    inp.setSelectionRange(pos, pos);
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.rbLoad !== undefined) {
      note = '';
      return load(b.dataset.rbLoad === 'frisch');
    }
    const ids = b.dataset.rbOff ? [b.dataset.rbOff]
      : b.dataset.rbOffAll !== undefined ? [...new Set(conflicts(book.regeln).flatMap((c) => c.regeln.filter((x) => sourceOf(x.regel.gruppe) === 'import' && x.regel.marker).map((x) => x.regel.marker)))] : null;
    if (!ids?.length) return undefined;
    if (!window.confirm(`${ids.length === 1 ? `Die Import-Regel für „${b.dataset.rbName}“` : `${ids.length} Import-Regeln`} abschalten und die Gruppe „${IMPORT_GROUP}“ in Firefly neu abgleichen?\n\nBereits gesetzte Kategorien ändern sich dadurch nicht – dafür z. B. Zuordnen → „jetzt setzen“ bzw. in Firefly die Regelgruppe anwenden.`)) return undefined;
    b.disabled = true;
    try {
      const n = await disableImport(ids);
      note = `<span class="good">✓ ${n} Import-Regel${n === 1 ? '' : 'n'} abgeschaltet und in Firefly entfernt.</span> Schon falsch gesetzte Kategorien: Zuordnen → „In Firefly übernehmen“ → „jetzt setzen“.`;
      return load(true);
    } catch (err) {
      note = `<span class="bad">${esc(err.message)}</span>`;
      return render();
    }
  });
  load();
}

// ================================================================================================
/** In den Buchungsdetails: „Welche Regeln?“ – was Firefly beim Import mit dieser Buchung macht. */
export function enhanceRules(slot, t) {
  if (!slot || !['withdrawal', 'deposit'].includes(t.type)) return;
  slot.innerHTML = '<button class="link-btn" type="button">Welche Regeln setzen hier die Kategorie?</button>';
  slot.querySelector('button').addEventListener('click', async () => {
    slot.innerHTML = '<p class="muted small-text"><span class="spinner"></span> Lese die Regeln aus Firefly …</p>';
    let book;
    try {
      book = await loadRuleBook();
    } catch (err) {
      slot.innerHTML = `<p class="bad small-text">${esc(err.message)}</p>`;
      return;
    }
    // Firefly-Kategorie (nicht die automatische des Dashboards)
    const raw = { ...t, category_name: t.ffd_auto ? null : t.category_name };
    const sim = simulate(book.regeln, raw, { fromScratch: true });
    const steps = sim.schritte.filter((s) => s.setzt !== null || s.trifft === null);
    slot.innerHTML = `<div class="rb-tx">
      <b>Beim Import (ohne Kategorie) täte Firefly:</b>
      ${steps.length ? `<ol class="rb-steps">${steps.map((s) => `<li>${badge(s.regel)} <b>${esc(s.regel.titel)}</b> ${s.trifft === null ? '<span class="muted">– kann das Dashboard nicht sicher prüfen</span>'
        : s.setzt !== null ? `→ <b>${esc(s.setzt)}</b>${s.vorher && s.vorher !== s.nachher ? ` <span class="bad">(überschreibt „${esc(s.vorher)}“)</span>` : ''}` : ''}
        <div class="flow">${whereLinks(s.regel)}</div></li>`).join('')}</ol>` : '<p class="muted small-text">Keine Regel setzt hier eine Kategorie.</p>'}
      <p class="small-text">Ergebnis: <b>${esc(sim.kategorie || 'keine Kategorie')}</b>${raw.category_name ? ` · in Firefly steht jetzt „${esc(raw.category_name)}“` : ''}${sim.unklar ? ' · <span class="muted">manche Bedingungen kann das Dashboard nicht nachbilden</span>' : ''}</p></div>`;
  });
}


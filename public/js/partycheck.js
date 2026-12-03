// Karte „Falsch zugeordnete Gegenkonten“ (Seite Aufräumen): Buchungen, deren Text auf
// einen anderen Händler zeigt als das Gegenkonto (partycore.js) – mit Vorschlag für den
// richtigen Empfänger. Korrigiert wird über die Automation „Kategorie übernehmen“
// (n8n, typ „gegenkonto_setzen“, ohne IBAN): Firefly ordnet die Buchung dem Konto mit
// diesem Namen zu oder legt es an. Kategorie, Beschreibung und Tags bleiben.

import * as api from './api.js';
import { setCategoriesChunked } from './txedit.js';
import { bindTxDetails } from './common.js';
import { loadRuleBook } from './rulebook.js';
import { simulate, sourceOf, SOURCES } from './ffrules.js';
import { esc, money, fmtDate, storage, store } from './util.js';
import { wrongParties } from './partycore.js';
import { counterpartyOf } from './rules.js';

const NAMES_KEY = 'ffd-pc-names'; // eingetippte Empfänger je Gruppe – überstehen ein Neuladen (je Gerät)
const loadNames = () => {
  try {
    return JSON.parse(storage(NAMES_KEY, '{}')) || {};
  } catch {
    return {};
  }
};

export function partyCheckCard(el, metaEl, { txs, editAction, monate = 24 }) {
  let dismissed = new Set();
  let results = [];
  const done = new Set(); // korrigierte Journal-IDs
  const picks = new Map(); // Gruppen-Kennung → { on, name, suggestion }
  const off = new Set(); // einzeln abgewählte Buchungen (Journal-ID) in angehakten Gruppen
  const txName = new Map(); // Journal-ID → eigener Empfänger für genau diese Buchung
  const ruleCheck = new Map(); // Gruppe → 'laden' | Fehlertext | { name, kategorie, regel } – was die Regeln mit dem neuen Empfänger setzen
  const openTx = new Set(); // Gruppen mit sichtbaren Buchungen
  const closedTx = new Set(); // beim Suchen von Hand wieder zugeklappt
  let openAcc = null; // aufgeklappte Konten – bleiben beim Neuzeichnen offen
  let query = '';
  let note = '';
  let busy = '';

  const allParties = [...new Set(txs.filter((t) => t.type === 'withdrawal').map(counterpartyOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const allCats = [...new Set(txs.map((t) => t.category_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  /** Übliche Kategorie je Empfänger (einmal berechnet – Vorschlag für die Korrektur). */
  const usualByParty = (() => {
    const counts = new Map(); // Empfänger (klein) → Map(Kategorie → Anzahl)
    for (const t of txs) {
      if (!t.category_name) continue;
      const k = String(counterpartyOf(t) || '').toLowerCase();
      if (!k) continue;
      if (!counts.has(k)) counts.set(k, new Map());
      const m = counts.get(k);
      m.set(t.category_name, (m.get(t.category_name) || 0) + 1);
    }
    return new Map([...counts].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
  })();
  const usualCat = (name) => usualByParty.get(String(name || '').trim().toLowerCase()) || '';
  const jid = (t) => String(t.transaction_journal_id);
  const txByJid = new Map(txs.map((t) => [jid(t), t]));

  function analyse() {
    results = wrongParties(txs.filter((t) => !done.has(jid(t))), { dismissed })
      .map((r) => ({ ...r, groups: r.groups.map((g) => ({ ...g, id: `${r.party}|${g.key}` })) }));
    const saved = loadNames();
    for (const r of results) for (const g of r.groups) if (!picks.has(g.id)) picks.set(g.id, { on: !g.unnamed, name: saved[g.id] ?? g.suggestion, suggestion: g.suggestion, cat: '' }); // ohne Händlernamen: nur Vermutung → nicht vorab angehakt
  }

  /** Ausgewählte Buchungen mit ihrem neuen Empfänger. */
  const selected = () => results.flatMap((r) => r.groups.flatMap((g) => {
    const p = picks.get(g.id);
    if (!p?.on) return [];
    return g.txs.filter((t) => !off.has(jid(t))).map((t) => ({ t, name: (txName.get(jid(t)) || p.name).trim(), cat: (p.cat || '').trim() })).filter((x) => x.name);
  }));

  /** Kategorien einer Gruppe, z. B. „Tanken 3×, ohne 1×“ – zeigt Widersprüche (Konto ATU, Text Hornbach, Kategorie Tanken). */
  const catSummary = (list) => {
    const m = new Map();
    list.forEach((t) => m.set(t.category_name || '', (m.get(t.category_name || '') || 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c ? `<b>${esc(c)}</b>` : '<i>ohne</i>'}${list.length > 1 ? ` ${n}×` : ''}`).join(', ');
  };
  const low = (x) => String(x ?? '').toLowerCase();
  const words = () => low(query).split(/\s+/).filter(Boolean);
  const txHay = (t) => low(`${t.description} ${t.notes || ''} ${t.category_name || ''} ${fmtDate(t.date)}`);
  /** Treffer der Suche: Konto, Händler im Text, Vorschlag, Buchungstexte, Kategorien. */
  const groupHits = (r, g) => {
    const w = words();
    if (!w.length) return true;
    const hay = low(`${r.party} ${g.name} ${picks.get(g.id)?.name || ''} ${g.txs.map(txHay).join(' ')}`);
    return w.every((x) => hay.includes(x));
  };

  // Gerüst: Erklärung, Schritte und Suche bleiben stehen; nur die Liste wird neu gezeichnet (Suche behält den Fokus)
  el.innerHTML = `
    <p class="muted" style="margin-top:0">Buchungen, bei denen der Händler im Buchungstext (Beschreibung oder Notiz) nicht zum Gegenkonto passt – z. B. Tanken bei der Werkstatt.
      Meist liefert die Bank bei Kartenzahlungen die IBAN eines Zahlungsdienstleisters, und Firefly ordnet darüber alles demselben Konto zu. Geprüft: Ausgaben im oben gewählten Zeitraum.</p>
    <ol class="pc-steps">
      <li><b>Prüfen:</b> Konto aufklappen, „Buchungen ansehen“ zeigt jede einzelne.</li>
      <li><b>Richtigen Empfänger</b> eintragen – für die ganze Gruppe oder je Buchung („anderer Empfänger“).</li>
      <li><b>Auswählen:</b> Häkchen an der Gruppe (alle) oder an einzelnen Buchungen.</li>
      <li>Unten <b>„Empfänger korrigieren“</b>. Fehlalarm? „kein Fehler“ – an der Gruppe oder an einer Buchung.</li>
    </ol>
    <div class="pc-tools">
      <input class="input" type="search" data-pc-search placeholder="Suchen: Konto, Händler, Text, Kategorie …" aria-label="Falsch zugeordnete Gegenkonten durchsuchen">
      <button type="button" class="link-btn" data-pc-openall>alle aufklappen</button>
      <button type="button" class="link-btn" data-pc-closeall>alle zuklappen</button>
    </div>
    <div data-pc-iban></div>
    <div data-pc-body></div>
    <datalist id="pc-parties">${allParties.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <datalist id="pc-cats">${allCats.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  const body = el.querySelector('[data-pc-body]');
  // Ursache: Gegenkonten mit der IBAN eines Zahlungsdienstleisters (aus dem CSV-Archiv erkannt, Server)
  const ibanBox = el.querySelector('[data-pc-iban]');
  const loadIbans = (frisch = false) => fetch(`/local/importbericht?ibans=1${frisch ? '&frisch=1' : ''}`, { headers: { 'X-No-Cache': '1' } }).then((r) => r.json()).then((d) => {
    const ff = window.FFD_CONFIG?.fireflyUrl;
    ibanBox.innerHTML = d.konten?.length ? `<div class="pc-cause"><b>Ursache beheben:</b> ${d.konten.length === 1 ? 'Dieses Gegenkonto trägt' : 'Diese Gegenkonten tragen'} in Firefly die IBAN eines Zahlungsdienstleisters.
      Firefly ordnet beim Import jede Zahlung mit dieser IBAN dem Konto zu – auch die anderer Geschäfte. IBAN am Konto entfernen, dann landen neue Importe beim richtigen Händler:
      <ul>${d.konten.map((k) => `<li><b>${esc(k.name)}</b> – IBAN <code>${esc(k.iban.replace(/(.{4})/g, '$1 ').trim())}</code>${k.dienstleister ? ` von <b>${esc(k.dienstleister)}</b>` : ''}, in den Bank-CSVs bei ${k.anzahlHaendler} Händlern: ${k.haendler.slice(0, 5).map(esc).join(', ')}${ff ? ` · <a href="${esc(ff)}/accounts/edit/${encodeURIComponent(k.id)}" target="_blank" rel="noopener">in Firefly bearbeiten ↗</a>` : ''}</li>`).join('')}</ul>
      <button type="button" class="link-btn" data-pc-iban-check>erneut prüfen</button> <span class="muted">(nach dem Entfernen der IBAN – frisch aus Firefly; die Liste hängt nur an der IBAN der Konten, nicht an den einzelnen Buchungen)</span></div>` : '';
  }).catch(() => {});
  ibanBox.addEventListener('click', (e) => {
    if (e.target.closest('[data-pc-iban-check]')) loadIbans(true);
  });
  // immer frisch aus Firefly – sonst stünde ein Konto nach dem Entfernen der IBAN noch stundenlang hier (Zwischenspeicher)
  loadIbans(true);

  function render() {
    openAcc ||= new Set(results.length <= 5 ? results.map((r) => r.party) : []);
    const wrong = results.reduce((a, r) => a + r.wrongCount, 0);
    const since = fmtDate(new Date(new Date().getFullYear(), new Date().getMonth() - monate, 1), { month: 'short', year: 'numeric' }); // wie loadHistory
    metaEl.textContent = `${results.length ? `${results.length} ${results.length === 1 ? 'Konto' : 'Konten'} · ${wrong} Buchung${wrong === 1 ? '' : 'en'}` : 'nichts gefunden'} · seit ${since}`;
    const nSel = selected().length;
    const searching = words().length > 0;
    const shown = results.map((r) => ({ r, groups: r.groups.filter((g) => groupHits(r, g)) })).filter((x) => x.groups.length);
    body.innerHTML = `
      ${note ? `<div class="cm-note">${note}</div>` : ''}
      ${jobLine()}
      ${!results.length ? '<div class="empty">Keine Auffälligkeiten – die Gegenkonten passen zu den Buchungstexten. 🎉</div>' : !shown.length ? `<div class="empty">Nichts gefunden für „${esc(query)}“.</div>` : `
      <div class="pc-selbar"><button type="button" class="btn small" data-pc-all="1"${busy ? ' disabled' : ''}>Alle ${searching ? 'gefundenen ' : ''}auswählen</button>
        <button type="button" class="btn small" data-pc-all="0"${busy || !nSel ? ' disabled' : ''}>Alle abwählen</button>
        <span class="muted">${nSel} ausgewählt</span></div>
      <div class="pc-list">${shown.map(({ r, groups }) => `
        <details class="pc-acc" data-acc="${esc(r.party)}"${openAcc.has(r.party) || searching ? ' open' : ''}>
          <summary><b>${esc(r.party)}</b> <span class="muted">· ${r.wrongCount} von ${r.total} Buchungen passen nicht zum Namen</span></summary>
          ${r.iban ? `<p class="pc-iban">Dieses Konto hat in Firefly die IBAN <code>${esc(r.iban)}</code>. Gehört sie dem Zahlungsdienstleister und nicht dem Geschäft, landen dort weiter fremde Kartenzahlungen – dann die IBAN am Konto in Firefly entfernen (Konten → Ausgabenkonten → bearbeiten).</p>` : ''}
          ${groups.map((g) => groupHtml(g, searching)).join('')}
        </details>`).join('')}</div>
      <div class="pc-actions">
        ${editAction
    ? `<button type="button" class="btn primary" id="pc-send"${nSel && !busy ? '' : ' disabled'}>${nSel} Buchung${nSel === 1 ? '' : 'en'}: Empfänger${selected().some((x) => x.cat) ? ' und Kategorie' : ''} korrigieren</button>
          <span class="muted">Jede ausgewählte Buchung bekommt den eingetragenen Empfänger – als Auftrag auf dem Server über „${esc(editAction.name)}“, ohne IBAN. Ist bei der Gruppe eine Kategorie eingetragen, wird sie mit gesetzt; sonst bleiben Kategorie, Beschreibung und Tags. Firefly nimmt das Konto mit diesem Namen oder legt es an.</span>`
    : '<span class="muted">Zum Korrigieren eine Automation mit Auslöser „Kategorie übernehmen“ anlegen (Workflow n8n/firefly-buchung-bearbeiten.json).</span>'}
      </div>
      ${busy ? `<p class="muted">${esc(busy)}</p>` : ''}`}`;
    // Buchungen aufklappbar: Details, Ändern, „Welche Regeln setzen hier die Kategorie?“
    bindTxDetails(body, (k) => txByJid.get(k));
    body.querySelectorAll('[data-pc-on]').forEach((box) => {
      const g = results.flatMap((r) => r.groups).find((x) => x.id === box.closest('[data-g]').dataset.g);
      const n = g.txs.filter((t) => !off.has(jid(t))).length;
      box.indeterminate = box.checked && n > 0 && n < g.txs.length;
    });
  }

  /** Ergebnis der Regel-Prüfung für den neuen Empfänger einer Gruppe. */
  function ruleHtml(g, p) {
    const c = ruleCheck.get(g.id);
    if (!c) return '';
    if (c === 'laden') return '<p class="muted small-text pc-rules"><span class="spinner"></span> Lese die Regeln aus Firefly …</p>';
    if (typeof c === 'string') return `<p class="bad small-text pc-rules">${esc(c)}</p>`;
    if (low(c.name) !== low(p.name.trim())) return ''; // Empfänger inzwischen geändert – neu prüfen
    const src = c.regel ? SOURCES[sourceOf(c.regel.gruppe)] : null;
    return `<p class="small-text pc-rules">Mit „${esc(c.name)}“ setzen die Firefly-Regeln: ${c.kategorie
      ? `<b>${esc(c.kategorie)}</b> <span class="muted">(Regel „${esc(c.regel?.titel || '')}“${src ? ` · ${esc(src.label)}` : ''})</span>${low(c.kategorie) !== low(p.cat) ? ` <button type="button" class="chip small" data-pc-catsugg="${esc(c.kategorie)}">als Kategorie übernehmen</button>` : ' ✓'}`
      : '<b>keine Kategorie</b> <span class="muted">– für diesen Empfänger gibt es noch keine Regel. Kategorie hier eintragen und danach unter Zuordnen als Regel übertragen.</span>'}
      <span class="muted">· Gilt für künftige Importe; die Korrektur hier löst die Regeln nicht aus.</span></p>`;
  }
  async function checkRules(g) {
    const p = picks.get(g.id);
    const name = p.name.trim();
    ruleCheck.set(g.id, 'laden');
    render();
    try {
      const book = await loadRuleBook();
      const t = { ...g.txs[0], destination_name: name, category_name: null };
      const sim = simulate(book.regeln, t, { fromScratch: true });
      const last = [...sim.schritte].reverse().find((x) => x.trifft && x.setzt !== null && x.nachher === sim.kategorie);
      ruleCheck.set(g.id, { name, kategorie: sim.kategorie, regel: last?.regel || null });
    } catch (err) {
      ruleCheck.set(g.id, err.message);
    }
    render();
  }

  function groupHtml(g, searching) {
    const p = picks.get(g.id);
    const nOn = p.on ? g.txs.filter((t) => !off.has(jid(t))).length : 0;
    const showTx = openTx.has(g.id) || (searching && g.txs.length > 1 && !closedTx.has(g.id));
    const w = words();
    return `<div class="pc-group" data-g="${esc(g.id)}">
      <label class="pc-check"><input type="checkbox" data-pc-on ${p.on && nOn ? 'checked' : ''}${busy ? ' disabled' : ''} aria-label="Ganze Gruppe auswählen">
        <span>${g.unnamed
    ? `<b>Kein Händler im Text</b> <span class="muted">(nur Nummern und IBAN des Zahlungsdienstleisters) · ${g.txs.length} Buchung${g.txs.length === 1 ? '' : 'en'} · ${money(g.sum)}</span>
          <span class="pc-cats">Kategorie <b>${esc(g.category)}</b> passt nicht zum Konto (sonst meist „${esc(g.usual || '–')}“). Vorschlag aus der Kategorie – nur eine Vermutung. Den echten Namen zeigt die Bank-CSV im <a href="#/abgleich">CSV-Abgleich</a>.</span>`
    : `<span class="muted">Im Text:</span> <b>${esc(g.name)}</b> <span class="muted">· ${g.txs.length} Buchung${g.txs.length === 1 ? '' : 'en'} · ${money(g.sum)}${p.on && nOn < g.txs.length ? ` · ${nOn} ausgewählt` : ''}</span>`}
          <span class="pc-cats">${g.unnamed ? '' : `Kategorie: ${catSummary(g.txs)}`}${g.via ? ` · abgewickelt über <b>${esc(g.via)}</b> – dessen IBAN/Gläubiger-ID führt Firefly zum falschen Konto` : ''}</span></span></label>
      <div class="pc-fix"><span class="muted">neuer Empfänger</span>
        <input class="input" data-pc-name list="pc-parties" value="${esc(p.name)}" aria-label="Neuer Empfänger für ${esc(g.name)}"${busy ? ' disabled' : ''}>
        <span class="muted">Kategorie</span>
        <input class="input" data-pc-cat list="pc-cats" value="${esc(p.cat || '')}" placeholder="bleibt, wie sie ist" aria-label="Neue Kategorie für ${esc(g.name)}"${busy ? ' disabled' : ''}>
        ${(() => { const u = usualCat(p.name); return u && low(u) !== low(p.cat) && g.txs.some((t) => low(t.category_name) !== low(u)) ? `<button type="button" class="chip small" data-pc-catsugg="${esc(u)}" title="Übliche Kategorie bei „${esc(p.name)}“">${esc(u)}?</button>` : ''; })()}
        <button type="button" class="link-btn" data-pc-show>${showTx ? 'Buchungen ausblenden' : `${g.txs.length === 1 ? 'Buchung' : `${g.txs.length} Buchungen`} ansehen`}</button>
        <button type="button" class="link-btn" data-pc-ok title="Fehlalarm: Gruppe wird NICHT korrigiert und nicht mehr angezeigt (gilt auf allen Geräten)">kein Fehler</button>
        ${p.name?.trim() ? `<button type="button" class="link-btn" data-pc-rules title="Nachspielen, welche Kategorie die Firefly-Regeln bei einer solchen Buchung mit dem neuen Empfänger setzen">Regeln mit „${esc(p.name.trim())}“ prüfen</button>` : ''}</div>
      ${ruleHtml(g, p)}
      ${showTx ? `<div class="table-wrap pc-txs"><table><tbody>${g.txs.map((t) => {
        const on = p.on && !off.has(jid(t));
        const own = txName.get(jid(t));
        const hit = !w.length || w.every((x) => txHay(t).includes(x) || low(g.name).includes(x) || low(p.name).includes(x));
        return `<tr data-tx="${esc(jid(t))}" tabindex="0" aria-expanded="false" class="${hit ? '' : 'pc-miss'}" title="Klick: Details und „Welche Regeln setzen hier die Kategorie?“">
          <td class="pick-cell"><input type="checkbox" data-pc-tx ${on ? 'checked' : ''}${busy ? ' disabled' : ''} aria-label="Diese Buchung korrigieren"></td>
          <td class="date">${fmtDate(t.date)}</td>
          <td><div class="desc">${esc(String(t.description || '').slice(0, 140))}</div>${t.notes ? `<div class="flow">${esc(String(t.notes).slice(0, 160))}</div>` : ''}
            <div class="pc-tx-acts">${on ? `→ <b>${esc(own || p.name || '–')}</b>${own ? ' <span class="muted">(eigener)</span>' : ''} · ` : ''}<button type="button" class="link-btn" data-pc-txname>${own ? 'Empfänger ändern' : 'anderer Empfänger'}</button>${own ? ` · <button type="button" class="link-btn" data-pc-txreset>wie Gruppe</button>` : ''} · <button type="button" class="link-btn" data-pc-txok title="Diese Buchung ist richtig – nicht mehr anzeigen">kein Fehler</button></div></td>
          <td>${t.category_name ? esc(t.category_name) : '<span class="muted">ohne Kategorie</span>'}</td><td class="num">${money(-t.amount, t.currency_code)}</td></tr>`;
      }).join('')}</tbody></table></div>` : ''}
    </div>`;
  }

  // ---- Übertragen: als Auftrag auf dem Server (wie im CSV-Abgleich) ----
  // n8n antwortet dabei sofort und speichert im Hintergrund; der Server prüft danach jede Buchung
  // in Firefly und schickt Fehlendes erneut. So gibt es keinen Abbruch durch einen Proxy vor n8n
  // („504 Gateway Time-out“), und Handy/PC dürfen zwischendurch aus sein.
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'firefly-dashboard' };
  let job = null;
  let poll = null;
  const jobLine = () => {
    if (!job) return '';
    const stand = `${job.ok} von ${job.total} umgestellt${job.fehlt ? `, ${job.fehlt} fehlen noch` : ''}`;
    if (job.status === 'laeuft') return `<div class="cm-note">⏳ Läuft auf dem Server: ${stand}. ${esc(job.message || '')} <span class="muted">Das Gerät darf aus sein; Stand und Anhalten auch unter <a href="#/abgleich">CSV-Abgleich</a> („Übertragung auf dem Server“).</span></div>`;
    if (job.status === 'pausiert') return `<div class="cm-note"><span class="bad">Angehalten:</span> ${esc(job.message || '')} – fortsetzen unter <a href="#/abgleich">CSV-Abgleich</a> („Übertragung auf dem Server“).</div>`;
    return '';
  };
  async function refreshJob() {
    const body = await fetch('/local/syncjob', { headers: { 'X-No-Cache': '1' } }).then((r) => r.json()).catch(() => null);
    const was = job?.status;
    job = body?.job || null;
    if (job?.status === 'fertig' && was === 'laeuft') {
      note = job.fehlt
        ? `<span class="bad">${job.ok} umgestellt, ${job.fehlt} nach mehreren Versuchen nicht in Firefly – in n8n unter „Executions“ nachsehen.</span>`
        : `<span class="good">✓ Alle ${job.ok} Empfänger in Firefly umgestellt und geprüft.</span>`;
      api.forget();
    }
    if (job?.status !== 'laeuft' && poll) {
      clearInterval(poll);
      poll = null;
    }
    if (!el.isConnected) {
      clearInterval(poll);
      poll = null;
      return;
    }
    render();
  }
  const watch = () => {
    poll ||= setInterval(refreshJob, 5000);
  };

  async function send() {
    const list = selected();
    const withCat = list.filter((x) => x.cat && low(x.cat) !== low(x.t.category_name));
    if (!list.length || !window.confirm(`Bei ${list.length} Buchung${list.length === 1 ? '' : 'en'} den Empfänger in Firefly ändern?${withCat.length ? `\nBei ${withCat.length} davon außerdem die Kategorie (${[...new Set(withCat.map((x) => x.cat))].slice(0, 4).join(', ')}).` : ''}\n\nDer Empfänger läuft als Auftrag auf dem Server weiter – auch wenn du die Seite schließt.${withCat.length ? ' Die Kategorien setzt diese Seite gleich danach (bitte offen lassen).' : ''}`)) return;
    busy = 'Übergebe den Auftrag an den Server …';
    render();
    const items = list.map(({ t, name }) => ({
      j: t.transaction_journal_id,
      g: t.groupId,
      fp: '', // kein CSV-Fingerabdruck – nur der Empfänger wird umgestellt
      name,
      payload: {
        transaction_group_id: t.groupId,
        transaction_journal_id: t.transaction_journal_id,
        art: t.type,
        datum: String(t.date).slice(0, 10),
        betrag: t.amount,
        name,
        name_alt: counterpartyOf(t) || null,
      },
      check: { party: name, before: counterpartyOf(t) || '' },
    }));
    const res = await fetch('/local/syncjob', { method: 'POST', headers, body: JSON.stringify({ actionId: editAction.id, portion: 10, parallel: 1, items }) });
    const body = await res.json().catch(() => ({}));
    busy = '';
    if (!res.ok) {
      note = `<span class="bad">Nicht gestartet: ${esc(body.message || `HTTP ${res.status}`)}</span>`;
      return render();
    }
    list.forEach(({ t }) => {
      done.add(jid(t)); // aus der Liste nehmen – der Server erledigt den Rest
      off.delete(jid(t));
      txName.delete(jid(t));
    });
    note = '';
    job = body.job;
    analyse();
    render();
    watch();
    if (withCat.length) {
      busy = `Setze Kategorien … 0 von ${withCat.length}`;
      render();
      const r = await setCategoriesChunked(editAction, withCat.map(({ t, cat }) => ({ g: t.groupId, j: t.transaction_journal_id, kategorie: cat, alt: t.category_name, date: String(t.date).slice(0, 10), description: t.description, amount: t.amount })),
        (msg) => { busy = msg; render(); });
      busy = '';
      note = r.ok === withCat.length ? `<span class="good">✓ Kategorie bei ${r.ok} Buchung${r.ok === 1 ? '' : 'en'} gesetzt.</span>`
        : `<span class="bad">Kategorie nur bei ${r.ok} von ${withCat.length} gesetzt${r.error ? ` (${esc(r.error)})` : ''} – den Rest über „Buchungen“ bzw. Zuordnen nachholen.</span>`;
      api.forget();
      render();
    }
  }

  // „toggle“ steigt nicht auf – daher in der Capture-Phase
  el.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d.matches?.('details[data-acc]')) return;
    if (d.open) openAcc.add(d.dataset.acc);
    else openAcc.delete(d.dataset.acc);
  }, true);
  const groupOf = (id) => results.flatMap((r) => r.groups).find((x) => x.id === id);
  let searchTimer;
  el.addEventListener('input', (e) => {
    if (e.target.matches('[data-pc-search]')) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        query = e.target.value;
        closedTx.clear();
        render();
      }, 180);
      return;
    }
    if (e.target.matches('[data-pc-cat]')) {
      picks.get(e.target.closest('[data-g]').dataset.g).cat = e.target.value;
      return;
    }
    if (!e.target.matches('[data-pc-name]')) return;
    const id = e.target.closest('[data-g]').dataset.g;
    picks.get(id).name = e.target.value;
    rememberName(id, picks.get(id));
  });
  el.addEventListener('change', (e) => {
    const box = e.target.closest('[data-g]');
    if (!box) return;
    const g = groupOf(box.dataset.g);
    const p = picks.get(g.id);
    if (e.target.matches('[data-pc-on]')) {
      p.on = e.target.checked;
      g.txs.forEach((t) => off.delete(jid(t))); // ganze Gruppe an bzw. aus
      return render();
    }
    if (e.target.matches('[data-pc-tx]')) {
      const j = e.target.closest('[data-tx]').dataset.tx;
      if (e.target.checked) {
        if (!p.on) { // Gruppe war aus: nur diese Buchung an
          p.on = true;
          g.txs.forEach((t) => off.add(jid(t)));
        }
        off.delete(j);
      } else {
        off.add(j);
        if (g.txs.every((t) => off.has(jid(t)))) {
          p.on = false;
          g.txs.forEach((t) => off.delete(jid(t)));
        }
      }
      return render();
    }
    if (e.target.matches('[data-pc-name]')) {
      p.name = e.target.value;
      rememberName(g.id, p);
      render();
    }
    if (e.target.matches('[data-pc-cat]')) {
      p.cat = e.target.value;
      render();
    }
  });
  function rememberName(id, p) {
    const all = loadNames();
    if (p.name.trim() && p.name !== p.suggestion) all[id] = p.name;
    else delete all[id];
    store(NAMES_KEY, JSON.stringify(all));
  }
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'pc-send') return send();
    if (t.dataset.pcAll !== undefined) {
      // alle angezeigten Gruppen (bei einer Suche nur die gefundenen) an bzw. aus
      const on = t.dataset.pcAll === '1';
      const groups = results.flatMap((r) => r.groups.filter((g) => groupHits(r, g)));
      for (const g of on ? groups : results.flatMap((r) => r.groups)) {
        // ohne Händler im Text ist der Name nur eine Vermutung – die bleiben beim „Alle auswählen“ aus
        picks.get(g.id).on = on && !g.unnamed && Boolean(picks.get(g.id).name?.trim());
        g.txs.forEach((x) => off.delete(jid(x)));
      }
      return render();
    }
    if (t.matches('[data-pc-rules]')) return checkRules(groupOf(t.closest('[data-g]').dataset.g));
    if (t.dataset.pcCatsugg) {
      picks.get(t.closest('[data-g]').dataset.g).cat = t.dataset.pcCatsugg;
      return render();
    }
    if (t.matches('[data-pc-openall], [data-pc-closeall]')) {
      const open = t.matches('[data-pc-openall]');
      results.forEach((r) => (open ? openAcc.add(r.party) : openAcc.delete(r.party)));
      return render();
    }
    const g = t.closest('[data-g]');
    if (!g) return;
    const id = g.dataset.g;
    const group = groupOf(id);
    if (t.matches('[data-pc-show]')) {
      const shown = openTx.has(id) || (words().length && group.txs.length > 1 && !closedTx.has(id));
      if (shown) {
        openTx.delete(id);
        closedTx.add(id);
      } else {
        openTx.add(id);
        closedTx.delete(id);
      }
      return render();
    }
    const row = t.closest('[data-tx]');
    if (row) {
      const j = row.dataset.tx;
      if (t.matches('[data-pc-txname]')) {
        const name = window.prompt('Empfänger nur für diese Buchung:', txName.get(j) || picks.get(id).name);
        if (name === null) return;
        if (name.trim()) txName.set(j, name.trim());
        else txName.delete(j);
        off.delete(j);
        picks.get(id).on = true;
        return render();
      }
      if (t.matches('[data-pc-txreset]')) {
        txName.delete(j);
        return render();
      }
      if (t.matches('[data-pc-txok]')) {
        if (!window.confirm('Diese Buchung ist richtig zugeordnet? Sie wird nicht korrigiert und hier nicht mehr angezeigt.')) return;
        dismissed.add(`j:${j}`);
        await api.dismiss('parties', `j:${j}`);
        off.delete(j);
        txName.delete(j);
        analyse();
        return render();
      }
    }
    if (t.matches('[data-pc-ok]')) {
      if (!window.confirm(`„${group.name}“ bei „${id.split('|')[0]}“ ist kein Fehler?\n\nDie ${group.txs.length} Buchung${group.txs.length === 1 ? '' : 'en'} werden NICHT korrigiert und hier nicht mehr angezeigt. Einzelne Buchungen kannst du auch je Buchung als „kein Fehler“ markieren.`)) return;
      dismissed.add(group.key);
      await api.dismiss('parties', group.key);
      analyse();
      render();
    }
  });

  return api.loadDismissed().then(async (d) => {
    dismissed = d.parties || new Set();
    analyse();
    render();
    await refreshJob(); // läuft schon ein Auftrag? Dann Stand zeigen
    if (job?.status === 'laeuft') watch();
  });
}

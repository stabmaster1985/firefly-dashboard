// Seite „Einstellungen“ (Werkzeuge): alles Einstellbare an einer Stelle – Version und Updates, Gehaltstag und
// Schwellen, Verbindungen (Firefly, Paperless Companion, n8n, KI) und Sicherung. Die eigentlichen Formulare zu
// Automationen und Companion bleiben, wo sie gebraucht werden; hier steht ihr Stand mit Sprung dorthin.

import { esc } from './util.js';
import { card } from './common.js';
import { versionCard } from './actions.js';

const json = (url) => fetch(url, { headers: { 'X-No-Cache': '1' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export async function settingsPage(view) {
  view.innerHTML = `
    <div class="grid">
      <section class="card span-12 version-card" id="set-version"><div class="skeleton" style="height:40px"></div></section>
      ${card('set-general', 'Gehaltstag und Warnungen', { span: 'span-6' })}
      ${card('set-data', 'Daten und Sicherung', { span: 'span-6' })}
      ${card('set-links', 'Verbindungen')}
    </div>`;
  const $ = (id) => view.querySelector(`#${id}`);
  versionCard($('set-version'));

  // ---- Gehaltstag, Schwelle „große Ausgabe“ (Server: /local/settings) ----
  $('set-general').innerHTML = `<form class="settings-row" id="set-form">
      <label>Gehaltstag <input class="input" type="number" name="payday" min="2" max="28" required></label>
      <label>„Große Ausgabe“ ab <input class="input" type="number" name="alertThreshold" min="1" step="1" required> €</label>
      <button class="btn">Speichern</button><span class="muted" id="set-out"></span>
    </form>
    <p class="muted small-text">Der Gehaltstag bestimmt die Gehaltsmonate in der Zeitraum-Auswahl, den Monatsabschluss und „bis Gehalt“ auf „Wiederkehrend“. „Große Ausgabe“: ab diesem Betrag kommt ein Hinweis (Übersicht, Automation „Warnungen“).</p>`;
  const form = $('set-form');
  json('/local/settings').then((st) => {
    if (!st) return;
    form.payday.value = st.payday;
    form.alertThreshold.value = st.alertThreshold;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = $('set-out');
    try {
      const r = await fetch('/local/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'firefly-dashboard' },
        body: JSON.stringify({ payday: Number(form.payday.value), alertThreshold: Number(form.alertThreshold.value) }),
      });
      const st = await r.json();
      if (!r.ok) throw new Error(st.message || `HTTP ${r.status}`);
      try {
        localStorage.setItem('ffd-payday', String(st.payday));
      } catch {
        // ohne localStorage gilt der Wert nur auf dem Server
      }
      out.textContent = 'Gespeichert ✓';
    } catch (err) {
      out.textContent = err.message;
    }
  });

  // ---- Daten und Sicherung ----
  $('set-data').innerHTML = `<p style="margin-top:0">Alles, was du im Dashboard anlegst, liegt auf dem Server (Docker-Volume) und übersteht Updates.</p>
    <div class="settings-links">
      <a class="btn small" href="/local/nurdashboard?sicherung=1" download>Sicherung herunterladen</a>
      <a class="btn small" href="#/datenstand">Nur im Dashboard: was nicht in Firefly steht →</a>
    </div>`;

  // ---- Verbindungen: Stand und Sprung zur Einrichtung ----
  const [actions, comp] = await Promise.all([json('/local/actions'), json('/local/companion')]);
  if (!view.isConnected) return;
  const list = Array.isArray(actions) ? actions : actions?.actions || [];
  const ff = window.FFD_CONFIG?.fireflyUrl;
  const row = (title, state, cls, sub, href, label) => `<div class="row" style="cursor:default">
      <div style="min-width:0"><div class="title">${esc(title)} <span class="badge ${cls}">${esc(state)}</span></div><div class="subtitle settings-sub">${sub}</div></div>
      ${href ? `<a class="btn small" href="${esc(href)}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}>${esc(label)}</a>` : ''}</div>`;
  const has = (trigger) => list.some((a) => a.trigger === trigger);
  $('set-links').innerHTML = `<div class="list">
    ${row('Firefly III', ff ? 'verbunden' : 'verbunden', 'good', ff ? esc(ff) : 'Adresse und Token aus der Server-Einstellung (FIREFLY_URL, FIREFLY_TOKEN).', ff, 'Firefly öffnen ↗')}
    ${row('n8n-Automationen', list.length ? `${list.length} eingerichtet` : 'keine', list.length ? 'good' : 'warn',
    `Ändern in Firefly geht nur über n8n: ${['categorize', 'rules'].map((t) => `${t === 'categorize' ? '„Kategorie übernehmen“' : '„Firefly-Regeln anlegen“'} ${has(t) ? '✓' : '– fehlt'}`).join(' · ')}`, '#/automationen', 'Automationen →')}
    ${row('Paperless Companion', comp?.eingerichtet ? (comp.fehler ? 'Fehler' : 'verbunden') : 'nicht verbunden', comp?.eingerichtet ? (comp.fehler ? 'bad' : 'good') : '',
    comp?.eingerichtet ? (comp.fehler ? esc(comp.fehler) : `${comp.posten?.length || 0} offene Posten · Verträge und Fristen kommen von dort`) : 'Optional: offene Rechnungen, Verträge und Kündigungsfristen aus dem Companion.', '#/wiederkehrend?karte=r-companion', comp?.eingerichtet ? 'Verbindung ändern →' : 'Einrichten →')}
    ${row('KI (Ollama)', 'im Labor', '', 'Lokales Sprachmodell für Kategorie-Vorschläge – Adresse und Modell im Labor, Reiter „KI“.', '#/labor?tab=ki', 'Labor →')}
    ${row('Home Assistant (MQTT)', 'Server-Einstellung', '', 'Über Umgebungsvariablen (MQTT_URL …), siehe README und .env.example.', null, '')}
  </div>`;
}

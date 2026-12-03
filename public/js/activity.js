// Was läuft gerade? – Anzeige oben in der Kopfzeile, auf jeder Seite:
//  - Aufträge auf dem Server: Übertragung (CSV-Abgleich / Gegenkonten korrigieren, /local/syncjob), Import-Prüfung
//    (/local/importbericht) – laufen auch weiter, wenn die Seite zu ist
//  - lange Aktionen in diesem Browser (z. B. Kategorien in Paketen setzen) – über startTask(); solange eine läuft,
//    warnt der Browser vor dem Schließen der Seite

import { esc } from './util.js';

const local = new Map(); // id → { label, detail, href, at }
let server = []; // [{ label, detail, href, warn }]
let seq = 0;
let timer = null;
let el = null;
let open = false;

/** Lange Aktion im Browser anmelden. Rückgabe: { update(detail), done() }. */
export function startTask(label, { href = location.hash || '#/', detail = '' } = {}) {
  const id = ++seq;
  local.set(id, { label, detail, href, at: Date.now() });
  render();
  return {
    update(d) {
      const t = local.get(id);
      if (t) t.detail = d;
      render();
    },
    done() {
      local.delete(id);
      render();
      schedule(1500); // Server-Stand kurz danach neu holen (z. B. Auftrag gerade fertig)
    },
  };
}

async function poll() {
  const json = (url) => fetch(url, { headers: { 'X-No-Cache': '1' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [sync, rep] = await Promise.all([json('/local/syncjob'), json('/local/importbericht')]);
  const out = [];
  const job = sync?.job;
  if (job && ['laeuft', 'pausiert'].includes(job.status)) {
    out.push({
      label: job.status === 'pausiert' ? 'Übertragung angehalten' : 'Übertragung auf dem Server',
      detail: `${job.ok} von ${job.total} umgestellt${job.fehlt ? ` · ${job.fehlt} fehlen` : ''}${job.retryAt ? ' · neuer Versuch später' : ''}`,
      href: '#/abgleich?karte=s-job',
      warn: job.status !== 'laeuft',
    });
  }
  if (rep?.laeuft) out.push({ label: 'Import wird geprüft', detail: 'Kontostand, Duplikate, Gegenkonten …', href: '#/aufgaben' });
  else if (rep?.geplant) {
    const s = Math.max(0, Math.round((new Date(rep.geplant) - Date.now()) / 1000));
    out.push({ label: 'Import-Prüfung geplant', detail: s > 90 ? `in ${Math.round(s / 60)} Min.` : `in ${s} s`, href: '#/aufgaben' });
  }
  server = out;
  render();
  schedule(server.length || local.size ? 5000 : 30_000);
}
function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(poll, ms);
}

function render() {
  if (!el) return;
  const items = [...[...local.values()].map((t) => ({ ...t, here: true })), ...server];
  el.hidden = !items.length;
  if (!items.length) {
    open = false;
    return;
  }
  const first = items[0];
  el.innerHTML = `<button type="button" class="activity-btn${items.some((i) => i.warn) ? ' warn' : ''}" aria-expanded="${open}" title="Was gerade läuft: ${esc(items.map((i) => i.label).join(', '))}">
      ${items.some((i) => !i.warn) ? '<span class="spinner"></span>' : '⏸'}<span class="activity-text">${esc(first.label)}${items.length > 1 ? ` +${items.length - 1}` : ''}</span><span class="activity-count">${items.length > 1 ? items.length : ''}</span></button>
    ${open ? `<div class="activity-pop" role="dialog" aria-label="Was gerade läuft">${items.map((i) => `<a class="activity-item" href="${esc(i.href)}">
      <b>${esc(i.label)}</b>${i.detail ? `<span>${esc(i.detail)}</span>` : ''}${i.here ? '<span class="muted">in diesem Browser – Seite bitte offen lassen</span>' : ''}</a>`).join('')}</div>` : ''}`;
}

/** Einmal beim Start: Anzeige in die Kopfzeile hängen und regelmäßig nachsehen. */
export function initActivity(host) {
  el = host;
  el.addEventListener('click', (e) => {
    e.stopPropagation(); // sonst schließt der Klick „außerhalb“ (Knopf wird neu gezeichnet) das Fenster sofort wieder
    if (e.target.closest('.activity-btn')) {
      open = !open;
      render();
    } else if (e.target.closest('.activity-item')) {
      open = false;
      render();
    }
  });
  document.addEventListener('click', (e) => {
    if (open && !el.contains(e.target)) {
      open = false;
      render();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (!local.size) return;
    e.preventDefault();
    e.returnValue = ''; // Browser fragt nach: eine Aktion läuft noch in dieser Seite
  });
  poll();
}

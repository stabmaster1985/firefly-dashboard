// Anstehende Zahlungen aus dem Paperless Companion (offene Rechnungen, Nachzahlungen, Vorauszahlungen) –
// das Dashboard liest sie nur (GET <Companion>/api/faellig) und zeigt sie unter „Demnächst fällig“, in der
// Kontostand-Vorschau und in den Hinweisen. Gepflegt werden sie im Companion.
//
// Einstellung: in der Oberfläche (Wiederkehrend → „Aus dem Paperless Companion“, gespeichert in
// DATA_DIR/companion.json) oder per Umgebungsvariablen COMPANION_URL, COMPANION_TOKEN, COMPANION_PUBLIC_URL.
//
//   GET  /local/companion           { eingerichtet, posten, stand, link, fehler? }  (?frisch=1: neu laden)
//   GET  /local/companion?art=vertraege  { eingerichtet, vertraege, stand, link, fehler? }  (GET <Companion>/api/vertraege)
//   PUT  /local/companion           { url, token?, publicUrl? } speichern (token leer = bisherigen behalten)
//   DELETE /local/companion         Verbindung entfernen (nur die gespeicherte, nicht die Umgebungsvariablen)

import path from 'node:path';
import { jsonFile } from './store.js';

const CACHE_MS = 5 * 60_000;
const TAGE = 120;
const trim = (u) => String(u || '').trim().replace(/\/+$/, '');

export function createCompanion({ dataDir, log = console.log }) {
  const file = jsonFile(path.join(dataDir, 'companion.json'), { url: '', token: '', publicUrl: '' }, { log });
  const caches = { faellig: null, vertraege: null }; // { at, value }

  const config = () => {
    const f = file.read();
    return {
      url: trim(process.env.COMPANION_URL || f.url),
      token: process.env.COMPANION_TOKEN || f.token || '',
      publicUrl: trim(process.env.COMPANION_PUBLIC_URL || f.publicUrl),
      fromEnv: Boolean(process.env.COMPANION_URL),
    };
  };

  /** Posten säubern: nur bekannte Felder, Zahlen und Datumsangaben geprüft. */
  const clean = (p) => ({
    key: String(p.key || ''),
    art: ['rechnung', 'nachzahlung', 'vorauszahlung'].includes(p.art) ? p.art : 'rechnung',
    titel: String(p.titel || p.empfaenger || 'Zahlung').slice(0, 160),
    empfaenger: p.empfaenger ? String(p.empfaenger).slice(0, 160) : null,
    betrag: Number.isFinite(Number(p.betrag)) && p.betrag !== null ? Math.abs(Number(p.betrag)) : null,
    faellig: /^\d{4}-\d{2}-\d{2}$/.test(String(p.faellig)) ? String(p.faellig) : null,
    ueberfaellig: Boolean(p.ueberfaellig),
    zahlungsart: ['transfer', 'debit', 'other'].includes(p.zahlungsart) ? p.zahlungsart : 'other',
    iban: p.iban ? String(p.iban).slice(0, 40) : null,
    rechnungsnr: p.rechnungsnr ? String(p.rechnungsnr).slice(0, 80) : null,
    teilbezahlt: Boolean(p.teilbezahlt),
    ohneDokument: Boolean(p.ohne_dokument),
    link: typeof p.link === 'string' && p.link.startsWith('/') ? p.link : null,
  });

  const num = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.abs(Number(v)));
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null);
  const str = (v, n = 160) => (v ? String(v).slice(0, n) : null);
  /** Vertrag säubern (GET /api/vertraege). */
  const cleanContract = (c) => ({
    key: String(c.key || ''),
    art: ['vertrag', 'abo', 'bescheid'].includes(c.art) ? c.art : 'vertrag',
    name: String(c.name || c.anbieter || 'Vertrag').slice(0, 160),
    anbieter: str(c.anbieter), vertragsnr: str(c.vertragsnr, 80), empfaenger: str(c.empfaenger),
    status: c.status === 'cancelled' ? 'cancelled' : 'active',
    betrag: num(c.betrag), intervallMonate: [1, 3, 6, 12].includes(Number(c.intervall_monate)) ? Number(c.intervall_monate) : null, monatlich: num(c.monatlich),
    naechsteZahlung: day(c.naechste_zahlung), kuendigenBis: day(c.kuendigen_bis), laufzeitEnde: day(c.laufzeit_ende), endet: day(c.endet),
    jederzeitKuendbar: Boolean(c.jederzeit_kuendbar), ohneDokument: Boolean(c.ohne_dokument),
    link: typeof c.link === 'string' && c.link.startsWith('/') ? c.link : null,
  });

  async function load(fresh = false, art = 'faellig') {
    const cfg = config();
    const list = art === 'vertraege' ? 'vertraege' : 'posten';
    if (!cfg.url) return { eingerichtet: false, [list]: [] };
    const cache = caches[art];
    if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value;
    let value;
    try {
      const res = await fetch(`${cfg.url}/api/${art === 'vertraege' ? 'vertraege' : `faellig?tage=${TAGE}`}`, {
        headers: { Accept: 'application/json', ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}) },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 403 || res.status === 401) throw new Error('Der Companion lehnt das Token ab (API_TOKEN im Companion prüfen).');
      if (res.status === 404) throw new Error(`Der Companion kennt /api/${art} nicht – ist er auf dem aktuellen Stand?`);
      if (!res.ok) throw new Error(`Der Companion antwortet mit HTTP ${res.status}.`);
      const body = await res.json();
      const items = art === 'vertraege'
        ? (Array.isArray(body.vertraege) ? body.vertraege : []).map(cleanContract).filter((c) => c.key)
        : (Array.isArray(body.posten) ? body.posten : []).map(clean).filter((p) => p.key && p.faellig);
      value = { eingerichtet: true, [list]: items, stand: body.stand || new Date().toISOString(), link: cfg.publicUrl || cfg.url };
    } catch (err) {
      const msg = err.name === 'TimeoutError' || /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(`${err.message} ${err.cause?.code || ''}`)
        ? `Companion nicht erreichbar (${cfg.url}).` : err.message;
      // letzter guter Stand bleibt sichtbar, mit Hinweis
      value = { eingerichtet: true, [list]: cache?.value?.[list] || [], stand: cache?.value?.stand || null, link: cfg.publicUrl || cfg.url, fehler: msg };
      log(`Companion (${art}): ${msg}`);
      if (cache?.value && !cache.value.fehler) return value; // nicht als gut zwischenspeichern
    }
    caches[art] = { at: Date.now(), value };
    return value;
  }

  async function handle(req, res, url) {
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'firefly-dashboard') return json(403, { message: 'Anfrage abgelehnt.' });
    try {
      if (req.method === 'GET') {
        const cfg = config();
        return json(200, { ...(await load(url.searchParams.get('frisch') === '1', url.searchParams.get('art') === 'vertraege' ? 'vertraege' : 'faellig')), einstellung: { url: cfg.url, publicUrl: cfg.publicUrl, token: Boolean(cfg.token), ausUmgebung: cfg.fromEnv } });
      }
      if (req.method === 'DELETE') {
        file.write({ url: '', token: '', publicUrl: '' });
        caches.faellig = null;
        caches.vertraege = null;
        return json(200, { ok: true });
      }
      if (req.method !== 'PUT') return json(405, { message: 'Nicht erlaubt.' });
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const u = trim(input.url);
      if (u && !/^https?:\/\/[^\s]+$/i.test(u)) return json(400, { message: 'Bitte die Adresse mit http:// bzw. https:// angeben.' });
      const old = file.read();
      file.write({ url: u, token: input.token ? String(input.token).trim() : old.token || '', publicUrl: trim(input.publicUrl) });
      caches.faellig = null;
      caches.vertraege = null;
      const cfg = config();
      return json(200, { ...(await load(true)), einstellung: { url: cfg.url, publicUrl: cfg.publicUrl, token: Boolean(cfg.token), ausUmgebung: cfg.fromEnv } });
    } catch (err) {
      return json(400, { message: err.message });
    }
  }

  return Object.assign(handle, { load });
}

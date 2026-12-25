// CSV-Archiv für den Abgleich: Bank-CSV-Dateien einmal hochladen, sie bleiben auf dem
// Server (DATA_DIR/csv-archive) – auf allen Geräten und über Updates hinweg. Gelesen und
// nach Konto sortiert werden sie im Browser; hier liegen nur die Dateien, ihre Eckdaten
// (vom Browser ermittelt) und der letzte Stand „was ist davon in Firefly“ je Konto.
//
//   GET    /local/csvarchive                 { files: [{ id, name, size, at, info }], status: { konto: {…} } }
//   POST   /local/csvarchive?name=…          Rohdaten der Datei → { file, duplicate }
//   GET    /local/csvarchive/file/<id>       Rohdaten (?download=1: als Datei mit dem ursprünglichen Namen)
//   DELETE /local/csvarchive/file/<id>       Datei löschen
//   POST   /local/csvarchive/info            { infos: { id: { own, from, to, rows } } }
//   POST   /local/csvarchive/status          { status: { konto: { …zahlen, at } } }
//   POST   /local/csvarchive/link            { iban, account } – Firefly-Konto von Hand zuordnen (account null = lösen)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { jsonFile } from './store.js';
import { decodeCsv, fileInfo } from '../public/js/csvmatch.js';

const MAX_FILE = 30 * 1024 * 1024;
const MAX_FILES = 2000;
const ID = /^[0-9a-f]{24}$/;
const text = (v, n = 200) => String(v ?? '').slice(0, n);

export function createCsvArchive(dataDir, { log = console.log } = {}) {
  const dir = path.join(dataDir, 'csv-archive');
  fs.mkdirSync(dir, { recursive: true });
  const index = jsonFile(path.join(dataDir, 'csv-archive.json'), { files: {}, status: {}, links: {} }, { snapshots: true, log });

  const readBody = (req, max) => new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        reject(new Error(`Datei zu groß (höchstens ${Math.round(max / 1024 / 1024)} MB).`));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
  const readJson = async (req) => {
    const buf = await readBody(req, 2_000_000);
    try {
      return buf.length ? JSON.parse(buf.toString('utf8')) : {};
    } catch {
      throw new Error('Ungültiges JSON.');
    }
  };
  const list = () => {
    const data = index.read();
    return {
      files: Object.entries(data.files).map(([id, f]) => ({ id, ...f })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      status: data.status || {},
      links: data.links || {},
    };
  };
  const cleanInfo = (i) => ({
    own: text(i?.own, 40).replace(/[^A-Z0-9]/gi, ''), from: text(i?.from, 10), to: text(i?.to, 10),
    rows: Number(i?.rows) || 0, bank: text(i?.bank, 80), error: i?.error ? text(i.error, 200) : undefined,
  });

  // Saldo-Abgleich (Kontostand laut Bank gegen Firefly) – nur Zahlen und kurze Texte
  const num = (v) => (Number.isFinite(Number(v)) && v !== null ? Number(v) : null);
  const cleanItems = (list) => (Array.isArray(list) ? list.slice(0, 15).map((x) => ({
    date: text(x?.date, 10), amount: num(x?.amount) ?? 0, text: text(x?.text, 140),
    ...(x?.group ? { group: text(x.group, 20) } : {}), ...(x?.firefly !== undefined ? { firefly: num(x.firefly) } : {}),
    ...(x?.twin ? { twin: text(x.twin, 160), twinGroup: text(x.twinGroup, 20) } : {}),
    // fehlende Zeilen: Grund und Angaben zum Nachtragen
    ...(['doppelt', 'neu'].includes(x?.reason) ? { reason: x.reason } : {}),
    ...(x?.valuta ? { valuta: text(x.valuta, 10) } : {}),
    ...(x?.name ? { name: text(x.name, 100) } : {}), ...(x?.iban ? { iban: text(x.iban, 34) } : {}), ...(x?.bic ? { bic: text(x.bic, 11) } : {}),
    ...(x?.btext ? { btext: text(x.btext, 100) } : {}), ...(x?.purpose ? { purpose: text(x.purpose, 300) } : {}),
  })) : []);
  const cleanSaldo = (s) => (s && typeof s === 'object' && s.skipped ? { skipped: ['konto', 'spalte'].includes(s.skipped) ? s.skipped : 'spalte' } : s && typeof s === 'object' ? {
    last: text(s.last, 10), bank: num(s.bank), firefly: num(s.firefly), diff: num(s.diff) ?? 0,
    since: s.since ? text(s.since, 10) : null, before: s.before ? text(s.before, 10) : null,
    luecke: s.luecke && typeof s.luecke === 'object' ? { von: text(s.luecke.von, 10), bis: text(s.luecke.bis, 10), ende: text(s.luecke.ende, 10), start: text(s.luecke.start, 10) } : null,
    missing: cleanItems(s.missing), extra: cleanItems(s.extra), wrong: cleanItems(s.wrong), pending: cleanItems(s.pending),
    gaps: Array.isArray(s.gaps) ? s.gaps.slice(0, 10).map((x) => ({ date: text(x?.date, 10), prev: text(x?.prev, 10), change: num(x?.change) ?? 0, rows: num(x?.rows) ?? 0, amount: num(x?.amount) ?? 0 })) : [],
    lastFf: s.lastFf ? text(s.lastFf, 10) : null,
    missingCount: num(s.missingCount) ?? 0, extraCount: num(s.extraCount) ?? 0, wrongCount: num(s.wrongCount) ?? 0,
  } : null);

  /** Datei ins Archiv (gleicher Inhalt nur einmal). withInfo: Eckdaten gleich hier ermitteln (Upload ohne Browser). */
  function addFile(buf, rawName, { withInfo = false } = {}) {
    const name = text(rawName || 'umsaetze.csv', 160).replace(/[\\/]/g, '_');
    if (!buf.length) throw new Error('Leere Datei.');
    const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
    const data = index.read();
    if (data.files[id]) return { file: { id, ...data.files[id] }, duplicate: true };
    if (Object.keys(data.files).length >= MAX_FILES) throw new Error('Das Archiv ist voll – bitte alte Dateien löschen.');
    fs.writeFileSync(path.join(dir, `${id}.csv.gz`), zlib.gzipSync(buf));
    data.files[id] = { name, size: buf.length, at: new Date().toISOString(), info: withInfo ? cleanInfo(fileInfo(decodeCsv(buf))) : null };
    index.write(data);
    log(`CSV-Archiv: ${name} gespeichert (${Math.round(buf.length / 1024)} KB)`);
    return { file: { id, ...data.files[id] }, duplicate: false };
  }
  /** Rohdaten einer Archiv-Datei (null, wenn nicht vorhanden). */
  function readFile(id) {
    const file = path.join(dir, `${id}.csv.gz`);
    return ID.test(id) && fs.existsSync(file) ? zlib.gunzipSync(fs.readFileSync(file)) : null;
  }
  /** Eckdaten nachtragen, wo sie fehlen (Dateien, die noch kein Browser gelesen hat). */
  function ensureInfos() {
    const data = index.read();
    let changed = false;
    for (const [id, f] of Object.entries(data.files)) {
      if (f.info) continue;
      const buf = readFile(id);
      if (!buf) continue;
      f.info = cleanInfo(fileInfo(decodeCsv(buf)));
      changed = true;
    }
    if (changed) index.write(data);
    return list();
  }
  /** Ergebnis des Kontostand-Vergleichs eines Kontos speichern (vom Import-Bericht) – übrige Zahlen bleiben. */
  function setSaldo(key, saldo) {
    const data = index.read();
    data.status ||= {};
    data.status[key] = { ...(data.status[key] || { counts: {}, perFile: {}, rows: 0, from: '', to: '', files: '' }), saldo: cleanSaldo(saldo), saldoAt: new Date().toISOString() };
    index.write(data);
  }

  async function handle(req, res, url) {
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'firefly-dashboard') return json(403, { message: 'Anfrage abgelehnt.' });
    const p = url.pathname.replace(/^\/local\/csvarchive\/?/, '');
    try {
      if (p === '' && req.method === 'GET') return json(200, list());
      if (p === '' && req.method === 'POST') {
        const buf = await readBody(req, MAX_FILE);
        return json(200, addFile(buf, url.searchParams.get('name')));
      }
      const m = p.match(/^file\/([0-9a-f]+)$/);
      if (m && ID.test(m[1])) {
        const file = path.join(dir, `${m[1]}.csv.gz`);
        const data = index.read();
        if (req.method === 'DELETE') {
          delete data.files[m[1]];
          index.write(data);
          fs.rmSync(file, { force: true });
          return json(200, list());
        }
        if (!data.files[m[1]] || !fs.existsSync(file)) return json(404, { message: 'Datei nicht im Archiv.' });
        const gz = fs.readFileSync(file);
        if (url.searchParams.get('download') === '1') {
          // Herunterladen: Originaldatei mit ihrem Namen (z. B. versehentlich im Bank-Ordner gelöscht)
          const name = String(data.files[m[1]].name || 'umsaetze.csv');
          const ascii = name.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[^\w.-]+/g, '_');
          res.writeHead(200, { 'Content-Type': 'text/csv', 'Cache-Control': 'no-store',
            'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}` });
          return res.end(zlib.gunzipSync(gz));
        }
        const accepts = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable', // Inhalt ändert sich nie (ID = Hash)
          ...(accepts ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
        });
        return res.end(accepts ? gz : zlib.gunzipSync(gz));
      }
      if (p === 'info' && req.method === 'POST') {
        const input = await readJson(req);
        const data = index.read();
        for (const [id, info] of Object.entries(input.infos || {})) if (data.files[id]) data.files[id].info = cleanInfo(info);
        index.write(data);
        return json(200, list());
      }
      if (p === 'link' && req.method === 'POST') {
        const input = await readJson(req);
        const iban = text(input.iban, 40).replace(/[^A-Z0-9]/gi, '').toUpperCase();
        if (!iban) throw new Error('IBAN fehlt.');
        const data = index.read();
        data.links ||= {};
        if (input.account && /^\d{1,12}$/.test(String(input.account))) data.links[iban] = String(input.account);
        else delete data.links[iban];
        index.write(data);
        return json(200, list());
      }
      if (p === 'status' && req.method === 'POST') {
        const input = await readJson(req);
        const data = index.read();
        data.status ||= {};
        for (const [key, s] of Object.entries(input.status || {}).slice(0, 200)) {
          if (!/^[\w:-]{1,60}$/.test(key)) continue;
          if (s === null) {
            delete data.status[key];
            continue;
          }
          const counts = Object.fromEntries(Object.entries(s.counts || {}).slice(0, 20).map(([k, v]) => [text(k, 30), Number(v) || 0]));
          // je Datei: wie viele ihrer Zeilen fehlen in Firefly bzw. haben keinen/anderen Empfänger
          const perFile = {};
          for (const [id, f] of Object.entries(s.perFile || {}).slice(0, MAX_FILES)) {
            if (ID.test(id)) perFile[id] = { missing: Number(f?.missing) || 0, neu: Number(f?.neu) || 0, abweichend: Number(f?.abweichend) || 0 };
          }
          data.status[key] = { counts, perFile, rows: Number(s.rows) || 0, from: text(s.from, 10), to: text(s.to, 10), files: text(s.files, 60_000), saldo: cleanSaldo(s.saldo), at: new Date().toISOString() };
        }
        index.write(data);
        return json(200, list());
      }
      return json(404, { message: 'Unbekannt.' });
    } catch (err) {
      return json(400, { message: err.message });
    }
  }
  return Object.assign(handle, { addFile, readFile, ensureInfos, setSaldo, list });
}

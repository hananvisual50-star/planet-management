'use strict';
/**
 * Tiruan layanan Google Apps Script (Sheets, Drive, Cache, Lock, Utilities, dst.)
 * di memori, supaya kode .gs asli bisa dijalankan di Node untuk preview lokal.
 * HANYA untuk pengembangan. Data hilang saat server dihentikan.
 */
const crypto = require('crypto');

const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const unsigned = (arr) => Buffer.from(arr.map((b) => b & 255));

function formatDate(date, tz, fmt) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone: tz || 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).formatToParts(date).forEach((x) => { p[x.type] = x.value; });
  if (p.hour === '24') p.hour = '00';
  return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day)
    .replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
}

function newBlob(data, mime, name) {
  const buf = Buffer.isBuffer(data) ? data : typeof data === 'string' ? Buffer.from(data, 'utf8') : unsigned(data);
  const b = {
    getBytes: () => signed(buf),
    getContentType: () => mime,
    getName: () => name || '',
    setName(n) { name = n; return b; },
    // Pratinjau: "PDF" hanya salinan HTML (Apps Script asli mengonversi sungguhan).
    getAs: (m) => newBlob(buf, m, name)
  };
  return b;
}

const Utilities = {
  DigestAlgorithm: { SHA_256: 'SHA_256' },
  Charset: { UTF_8: 'UTF_8' },
  computeDigest: (alg, teks) => signed(crypto.createHash('sha256').update(teks, 'utf8').digest()),
  computeHmacSha256Signature: (isi, kunci) => signed(crypto.createHmac('sha256', unsigned(kunci)).update(unsigned(isi)).digest()),
  getUuid: () => crypto.randomUUID(),
  formatDate,
  base64Encode: (arr) => unsigned(arr).toString('base64'),
  base64EncodeWebSafe: (d) => (typeof d === 'string' ? Buffer.from(d, 'utf8') : unsigned(d)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
  sleep() {},
  base64Decode: (s) => signed(Buffer.from(String(s), 'base64')),
  newBlob
};

// ---- Sheets ----
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sh.data[this.r - 1 + i] || [];
      const o = [];
      for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; o.push(v === undefined ? '' : v); }
      out.push(o);
    }
    return out;
  }
  setValues(vals) {
    vals.forEach((rowVals, i) => {
      const idx = this.r - 1 + i;
      while (this.sh.data.length <= idx) this.sh.data.push([]);
      rowVals.forEach((v, j) => { this.sh.data[idx][this.c - 1 + j] = typeof v === 'string' && v[0] === '=' ? '#NAME?' : v; }); // seperti Google: "=..." menjadi rumus
    });
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() { return this.setValues(Array.from({ length: this.nr }, () => Array(this.nc).fill(''))); }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setNumberFormat() { return this; }
  setNumberFormats() { return this; }
}

class Sheet {
  constructor(name) { this.name = name; this.data = []; }
  getLastRow() { let n = this.data.length; while (n && this.data[n - 1].every((v) => v === '' || v === undefined)) n--; return n; }
  getMaxRows() { return 1000; }
  getMaxColumns() { return 26; }
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr || 1, nc || 1); }
  // Seperti Google: teks diperlakukan seperti ketikan, jadi "=..." menjadi rumus dan "08/09" menjadi tanggal
  appendRow(arr) {
    this.data.length = this.getLastRow();
    this.data.push(arr.map((v) => typeof v !== 'string' ? v : v[0] === '=' ? '#NAME?' : /^\d\d\/\d\d$/.test(v) ? new Date(new Date().getFullYear(), v.slice(3) - 1, +v.slice(0, 2)) : v));
  }
  deleteRow(r) { this.data.splice(r - 1, 1); }
  deleteRows(r, n) { this.data.splice(r - 1, n); }
  setFrozenRows() {}
  insertColumnsAfter() {}
  insertRowsAfter() {}
}

class Spreadsheet {
  constructor(id) { this.id = id; this.sheets = new Map(); }
  getSheetByName(n) { return this.sheets.get(n) || null; }
  insertSheet(n) { const s = new Sheet(n); this.sheets.set(n, s); return s; }
  getSheets() { return Array.from(this.sheets.values()); }
  deleteSheet(s) { this.sheets.delete(s.name); }
  getId() { return this.id; }
  getUrl() { return 'http://preview.lokal/spreadsheet/' + this.id; }
}

const spreadsheets = new Map();
const SpreadsheetApp = {
  openById(id) { if (!spreadsheets.has(id)) spreadsheets.set(id, new Spreadsheet(id)); return spreadsheets.get(id); },
  create() { return SpreadsheetApp.openById('SS-' + (++seq)); },
  flush() {}
};

// ---- Properties / Cache / Lock ----
const props = {};
const PropertiesService = {
  getScriptProperties: () => ({
    getProperty: (k) => (k in props ? props[k] : null),
    setProperty: (k, v) => { props[k] = String(v); },
    getProperties: () => Object.assign({}, props)
  })
};

const cacheMap = new Map();
const cache = {
  get(k) { const e = cacheMap.get(k); if (!e) return null; if (e.exp < Date.now()) { cacheMap.delete(k); return null; } return e.v; },
  put(k, v, ttl) { cacheMap.set(k, { v: String(v), exp: Date.now() + (ttl || 600) * 1000 }); },
  remove(k) { cacheMap.delete(k); }
};
const CacheService = { getScriptCache: () => cache };
const LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };

// ---- Drive ----
const files = new Map();
const folders = new Map();
let seq = 0;

function bungkus(f) {
  const w = {
    getId: () => f.id,
    getBlob: () => f.blob,
    setTrashed(t) { f.trashed = !!t; return w; },
    getDateCreated: () => f.created,
    makeCopy(nama, folder) {
      const s = folder.createFile(newBlob('salinan', 'text/plain', nama)), asal = spreadsheets.get(f.id);
      if (asal) asal.sheets.forEach((sh, n) => { SpreadsheetApp.openById(s.getId()).insertSheet(n).data = sh.data.map((r) => r.slice()); });
      return s;
    }
  };
  return w;
}
function getFolder(id) {
  if (!folders.has(id)) {
    const isi = [];
    folders.set(id, {
      createFile(blob) { const f = { id: 'F' + (++seq), blob, trashed: false, created: new Date() }; files.set(f.id, f); isi.push(f); return bungkus(f); },
      getFiles() { const l = isi.filter((f) => !f.trashed).map(bungkus); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }
    });
  }
  return folders.get(id);
}
const DriveApp = {
  getFolderById: getFolder,
  getRootFolder: () => getFolder('ROOT'),
  createFile(blob) { console.log('[Drive utama] ' + blob.getName() + ': ' + Buffer.from(blob.getBytes()).toString('utf8').split('\n')[0]); return getFolder('ROOT').createFile(blob); },
  createFolder: () => getFolder('FOLDER-' + (++seq)),
  getFileById(id) { return files.has(id) ? bungkus(files.get(id)) : bungkus({ id, blob: newBlob('', 'text/plain', id), trashed: false, created: new Date() }); }
};

// Preview tidak mengirim pemberitahuan sungguhan
const UrlFetchApp = { fetchAll: (l) => l.map((x) => { console.log('[Push tiruan] ' + new URL(x.url).origin); return { getResponseCode: () => 201, getContentText: () => '' }; }) };

const Logger = { log: (...a) => console.log('[Logger]', ...a) };
const pemicu = [];
const ScriptApp = {
  getProjectTriggers: () => pemicu.slice(), deleteTrigger(t) { pemicu.splice(pemicu.indexOf(t), 1); },
  newTrigger: (fn) => ({ timeBased() { return this; }, everyMinutes() { return this; }, everyDays() { return this; }, atHour() { return this; }, inTimezone() { return this; }, create() { pemicu.push({ getHandlerFunction: () => fn }); } })
};

module.exports = { Utilities, SpreadsheetApp, PropertiesService, CacheService, LockService, DriveApp, Logger, ScriptApp, UrlFetchApp, props };

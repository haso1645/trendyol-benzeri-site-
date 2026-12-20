'use strict';
/**
 * Basit JSON dosya tabanli veri deposu.
 * Sunucu tek surecte calisir; tum degisiklikler bellek uzerinden yapilir ve
 * kisa bir gecikmeyle (debounce) data/db.json dosyasina yazilir.
 * Gercek uretimde PostgreSQL'e (Supabase / Neon) tasinacak sekilde
 * tasarlandi: tablo isimleri db.* anahtarlariyla birebir ayni.
 */
const fs = require('fs');
const path = require('path');
const { buildSeed } = require('./seed');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let db = null;
let saveTimer = null;

function load() {
  if (db) return db;
  try {
    if (fs.existsSync(DB_FILE)) {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (db && db.settings) return db;
    }
  } catch (e) {
    console.warn('[store] db.json okunamadi, yeniden tohumlaniyor:', e.message);
  }
  db = buildSeed(new Date());
  saveNow();
  return db;
}

function saveNow() {
  if (!db) return;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 1), 'utf8');
  } catch (e) {
    console.error('[store] kaydetme hatasi:', e.message);
  }
}

function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 120);
}

function reset() {
  db = buildSeed(new Date());
  saveNow();
  return db;
}

function get() {
  return load();
}

module.exports = { get, save, saveNow, reset, DB_FILE };

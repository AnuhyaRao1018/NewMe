/**
 * storage.js — IndexedDB + localStorage wrapper
 * All data persists permanently until explicitly deleted.
 */

const DB_NAME = 'AcademicCalDB';
const DB_VERSION = 1;

const STORES = {
  EVENTS:    'events',
  PERSONAL:  'personal',
  FILES:     'files',
  PREFS:     'prefs',
  NOTIFS:    'notifications',
  USER:      'user',
};

let _db = null;

async function openDB() {
  if (_db) return _db;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      Object.values(STORES).forEach(store => {
        if (!db.objectStoreNames.contains(store)) {
          const s = db.createObjectStore(store, { keyPath: 'id' });
          if (store === STORES.EVENTS)   s.createIndex('date', 'date', { unique: false });
          if (store === STORES.PERSONAL) s.createIndex('type', 'type', { unique: false });
          if (store === STORES.NOTIFS)   s.createIndex('eventId', 'eventId', { unique: false });
        }
      });
    };
    req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
    req.onerror   = (e) => reject(e.target.error);
  });
}

async function dbOp(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    if (req && req.onsuccess !== undefined) {
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror   = (e) => reject(e.target.error);
    } else {
      tx.oncomplete = () => resolve();
      tx.onerror    = (e) => reject(e.target.error);
    }
  });
}

export const Storage = {

  /* ── User / Session ── */
  async saveUser(user) {
    await dbOp(STORES.USER, 'readwrite', s => s.put({ id: 'current', ...user }));
    localStorage.setItem('ac_session', JSON.stringify({ id: 'current', ...user }));
  },
  async getUser() {
    // Try localStorage first (fast)
    const cached = localStorage.getItem('ac_session');
    if (cached) { try { return JSON.parse(cached); } catch (_) {} }
    return dbOp(STORES.USER, 'readonly', s => s.get('current'));
  },
  async clearUser() {
    await dbOp(STORES.USER, 'readwrite', s => s.delete('current'));
    localStorage.removeItem('ac_session');
  },

  /* ── Preferences ── */
  async savePref(key, value) {
    await dbOp(STORES.PREFS, 'readwrite', s => s.put({ id: key, value }));
    localStorage.setItem(`ac_pref_${key}`, JSON.stringify(value));
  },
  async getPref(key, defaultVal = null) {
    const ls = localStorage.getItem(`ac_pref_${key}`);
    if (ls !== null) { try { return JSON.parse(ls); } catch (_) {} }
    const row = await dbOp(STORES.PREFS, 'readonly', s => s.get(key));
    return row ? row.value : defaultVal;
  },

  /* ── Events (academic, exam, holiday) ── */
  async saveEvents(events) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.EVENTS, 'readwrite');
      const store = tx.objectStore(STORES.EVENTS);
      events.forEach(ev => store.put(ev));
      tx.oncomplete = resolve;
      tx.onerror = (e) => reject(e.target.error);
    });
  },
  async getAllEvents() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.EVENTS, 'readonly');
      const req = tx.objectStore(STORES.EVENTS).getAll();
      req.onsuccess = e => resolve(e.target.result || []);
      req.onerror   = e => reject(e.target.error);
    });
  },
  async getEventsByDateRange(startDate, endDate) {
    const all = await this.getAllEvents();
    return all.filter(ev => ev.date >= startDate && ev.date <= endDate);
  },
  async deleteEvent(id) {
    return dbOp(STORES.EVENTS, 'readwrite', s => s.delete(id));
  },
  async clearEventsBySource(source) {
    const all = await this.getAllEvents();
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.EVENTS, 'readwrite');
      const store = tx.objectStore(STORES.EVENTS);
      all.filter(ev => ev.source === source).forEach(ev => store.delete(ev.id));
      tx.oncomplete = resolve;
      tx.onerror = e => reject(e.target.error);
    });
  },

  /* ── Personal Events ── */
  async savePersonalEvent(ev) {
    return dbOp(STORES.PERSONAL, 'readwrite', s => s.put(ev));
  },
  async getAllPersonalEvents() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORES.PERSONAL, 'readonly').objectStore(STORES.PERSONAL).getAll();
      req.onsuccess = e => resolve(e.target.result || []);
      req.onerror   = e => reject(e.target.error);
    });
  },
  async deletePersonalEvent(id) {
    return dbOp(STORES.PERSONAL, 'readwrite', s => s.delete(id));
  },

  /* ── File Storage (store PDF as ArrayBuffer) ── */
  async saveFile(key, arrayBuffer, meta = {}) {
    return dbOp(STORES.FILES, 'readwrite', s => s.put({ id: key, data: arrayBuffer, meta, savedAt: Date.now() }));
  },
  async getFile(key) {
    return dbOp(STORES.FILES, 'readonly', s => s.get(key));
  },
  async deleteFile(key) {
    return dbOp(STORES.FILES, 'readwrite', s => s.delete(key));
  },

  /* ── Notifications ── */
  async saveNotif(notif) {
    return dbOp(STORES.NOTIFS, 'readwrite', s => s.put(notif));
  },
  async getAllNotifs() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORES.NOTIFS, 'readonly').objectStore(STORES.NOTIFS).getAll();
      req.onsuccess = e => resolve(e.target.result || []);
      req.onerror   = e => reject(e.target.error);
    });
  },
  async markNotifSent(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.NOTIFS, 'readwrite');
      const store = tx.objectStore(STORES.NOTIFS);
      const req = store.get(id);
      req.onsuccess = (e) => {
        const n = e.target.result;
        if (n) { n.sent = true; n.sentAt = Date.now(); store.put(n); }
        resolve();
      };
      req.onerror = (e) => reject(e.target.error);
    });
  },

  STORES,
};

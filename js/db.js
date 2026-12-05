/* notimposible — penyimpanan lokal (IndexedDB, fallback memori) */

"use strict";

const DB_NAME = "notimposible";
const DB_VERSION = 1;
const STORE = "sessions";

const _memory = [];
let _memoryMode = false;

function dbOpen() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      _memoryMode = true;
      reject(new Error("no-idb"));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      _memoryMode = true;
      reject(e);
      return;
    }
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(STORE)) {
        d.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("db-blocked"));
  });
}

function dbTx(mode, fn) {
  return dbOpen().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req ? req.result : undefined);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      })
  );
}

/* API publik — semua async */
async function dbAdd(session) {
  if (_memoryMode) {
    const i = _memory.findIndex((s) => s.id === session.id);
    if (i >= 0) _memory[i] = session;
    else _memory.push(session);
    return;
  }
  try {
    await dbTx("readwrite", (st) => st.add(session));
  } catch (e) {
    _memoryMode = true;
    _memory.push(session);
  }
}

async function dbAll() {
  if (_memoryMode) return _memory.slice();
  try {
    return await dbTx("readonly", (st) => st.getAll());
  } catch (e) {
    _memoryMode = true;
    return _memory.slice();
  }
}

async function dbCount() {
  const all = await dbAll();
  return all.length;
}

async function dbDelete(id) {
  if (_memoryMode) {
    const i = _memory.findIndex((s) => s.id === id);
    if (i >= 0) _memory.splice(i, 1);
    return;
  }
  try {
    await dbTx("readwrite", (st) => st.delete(id));
  } catch (e) {
    _memoryMode = true;
  }
}

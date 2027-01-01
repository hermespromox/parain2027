// Parain2027 — noyau : données statiques, recherche, stockage local.
// Aucun serveur : tout est chargé depuis /data et les signatures restent dans le navigateur.

export const state = { meta: null, index: null };
let metaPromise = null, indexPromise = null;
const deptCache = new Map(), deptPromises = new Map();

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
export function norm(s) {
  return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[’'\-.]/g, " ").replace(/\s+/g, " ").trim();
}
export const fmtInt = (n) => new Intl.NumberFormat("fr-FR").format(n || 0);
export function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export async function loadMeta() {
  if (state.meta) return state.meta;
  if (!metaPromise) {
    metaPromise = fetch("data/meta.json").then((r) => { if (!r.ok) throw new Error("meta"); return r.json(); })
      .then((m) => (state.meta = m));
  }
  return metaPromise;
}

export async function loadIndex() {
  if (state.index) return state.index;
  if (!indexPromise) {
    indexPromise = fetch("data/index.json").then((r) => { if (!r.ok) throw new Error("index"); return r.json(); })
      .then((rows) => {
        state.index = rows.map((r) => ({ c: r[0], n: r[1], p: r[2], d: r[3], z: r[4] || "", nn: norm(r[1]) }));
        return state.index;
      });
  }
  return indexPromise;
}

export async function deptOfCode(code) {
  const meta = await loadMeta();
  let best = "";
  for (const k of Object.keys(meta.departements)) {
    if (code.startsWith(k) && k.length > best.length) best = k;
  }
  return best;
}

export async function loadDept(d) {
  if (deptCache.has(d)) return deptCache.get(d);
  if (!deptPromises.has(d)) {
    deptPromises.set(d, fetch(`data/c/${encodeURIComponent(d)}.json`)
      .then((r) => { if (!r.ok) throw new Error("dept " + d); return r.json(); })
      .then((j) => { deptCache.set(d, j); deptPromises.delete(d); return j; }));
  }
  return deptPromises.get(d);
}

export async function getCommune(code) {
  const d = await deptOfCode(code);
  if (!d) return null;
  const map = await loadDept(d);
  return map[code] || null;
}

export function searchIndex(q, limit = 8) {
  if (!state.index) return [];
  const nq = norm(q);
  if (!nq) return [];
  const compact = nq.replace(/ /g, "");
  if (/^[0-9]+$/.test(compact)) {
    return state.index.filter((x) => x.c.startsWith(compact) || x.z.startsWith(compact))
      .sort((a, b) => b.p - a.p).slice(0, limit);
  }
  const terms = nq.split(" ");
  const first = terms[0];
  return state.index.filter((x) => terms.every((t) => x.nn.includes(t)))
    .sort((a, b) => (a.nn.startsWith(first) ? 0 : 1) - (b.nn.startsWith(first) ? 0 : 1) || b.p - a.p)
    .slice(0, limit);
}

/* ---- Signatures locales (POC) : localStorage, aucun envoi ---- */
const KEY = "parain2027.v1";
export function loadStore() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}
function saveStore(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* stockage indisponible */ }
}
export const LOCAL_EVENT = "parain2027:local";
function notify() { window.dispatchEvent(new CustomEvent(LOCAL_EVENT)); }

async function sha(s) {
  if (globalThis.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
  }
  let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return "f" + h.toString(16);
}

export async function addSignature(code, candId, email) {
  const st = loadStore();
  st[code] = st[code] || {};
  st[code][candId] = st[code][candId] || [];
  const h = await sha(String(email).trim().toLowerCase());
  if (st[code][candId].some((x) => x.h === h)) return { ok: false, error: "dup" };
  st[code][candId].push({ h, ts: Date.now() });
  saveStore(st); notify();
  return { ok: true, count: st[code][candId].length };
}

export function simulateSignature(code, candId) {
  const st = loadStore();
  st[code] = st[code] || {};
  st[code][candId] = st[code][candId] || [];
  st[code][candId].push({ h: "sim-" + Math.random().toString(36).slice(2, 10), ts: Date.now() });
  saveStore(st); notify();
  return st[code][candId].length;
}

export function countsFor(code) {
  const st = loadStore();
  const o = {};
  for (const [k, v] of Object.entries(st[code] || {})) {
    if (Array.isArray(v) && v.length) o[k] = v.length;
  }
  return o;
}
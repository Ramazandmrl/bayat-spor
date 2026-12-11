export const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d, sep = '') => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join(sep);
export const inRange = (date, from, to) => date >= dayStart(from) && date < addDays(to, 1);
export const fmtTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fmtDay = (d) => d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) {
    const e = new Error(`HTTP ${r.status}`);
    e.status = r.status;
    throw e;
  }
  const text = await r.text(); // bazı kaynaklar veri yokken boş gövde döndürür
  return text.trim() ? JSON.parse(text) : {};
}

// Kısa süreli bellek içi önbellek: aynı isteği tekrar tekrar kaynağa göndermemek için.
const mem = new Map();
export const clearCache = () => mem.clear();
export async function cached(key, ttlMs, loader) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const v = loader();
  mem.set(key, { t: Date.now(), v });
  try {
    return await v;
  } catch (e) {
    mem.delete(key);
    throw e;
  }
}

export const ageFrom = (iso) => {
  if (!iso) return null;
  const b = new Date(iso);
  if (isNaN(b)) return null;
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};

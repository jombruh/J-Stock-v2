const SUPPLIERS_KEY = 'jstock_saved_suppliers_v1';
const LAST_SUPPLIER_KEY = 'jstock_last_supplier_v1';

export const DEFAULT_SUPPLIERS = [
  'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',
  'หจก. ภูเก็ต เปเปอร์ แอนด์ ออฟฟิศ',
  'บจก. ทักษิณ เครื่องเขียนศึกษา จำกัด',
];

export const NEW_SUPPLIER_OPTION = '__NEW_SUPPLIER__';

export function getSavedSuppliers(purchaseOrders = []) {
  let stored = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(SUPPLIERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) stored = parsed;
    } catch {
      stored = [];
    }
  }
  const fromPos = (purchaseOrders || [])
    .map((po) => String(po?.supplier || '').trim())
    .filter(Boolean);

  return [...new Set([...stored, ...fromPos, ...DEFAULT_SUPPLIERS])];
}

export function getLastSupplier(purchaseOrders = []) {
  const all = getSavedSuppliers(purchaseOrders);
  if (typeof window !== 'undefined') {
    try {
      const last = window.localStorage.getItem(LAST_SUPPLIER_KEY);
      if (last && last.trim()) return last.trim();
    } catch {
      // ignore
    }
  }
  return all[0] || DEFAULT_SUPPLIERS[0];
}

export function rememberSupplier(name, purchaseOrders = []) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return getSavedSuppliers(purchaseOrders);
  const existing = getSavedSuppliers(purchaseOrders);
  const next = [trimmed, ...existing.filter((s) => s !== trimmed)];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SUPPLIERS_KEY, JSON.stringify(next));
      window.localStorage.setItem(LAST_SUPPLIER_KEY, trimmed);
    } catch {
      // ignore
    }
  }
  return next;
}

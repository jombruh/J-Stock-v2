// ข้อมูลร้านหลักสำหรับหัวเอกสาร (ใบเสนอราคา QT / ใบแจ้งหนี้ INV / ใบส่งของ DO / ใบเสร็จ RC) — แก้ไขได้ทั้งที่นี่และหน้าตั้งค่าบริษัท (Admin)
export const SHOP_INFO = {
  brand: 'J-Stock',
  legalName: 'บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่)',
  address: '512 ถ. ภูเก็ต ตำบลตลาดใหญ่ อำเภอเมืองภูเก็ต ภูเก็ต 83000',
  taxId: '0 8355 67014 29 8',
  phone: '076-384-920',
  email: 'sales@jstock-phuket.example',
  website: 'www.jstock-phuket.example',
};

const STORAGE_KEY = 'jstock_company_info_v1';
const UPDATE_EVENT = 'jstock:company-info-updated';

export function getCompanyInfo() {
  if (typeof window === 'undefined') return { ...SHOP_INFO };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...SHOP_INFO };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...SHOP_INFO };
    return {
      ...SHOP_INFO,
      legalName: String(parsed.legalName ?? SHOP_INFO.legalName).trim() || SHOP_INFO.legalName,
      address: String(parsed.address ?? SHOP_INFO.address).trim() || SHOP_INFO.address,
      taxId: String(parsed.taxId ?? SHOP_INFO.taxId).trim(),
      phone: String(parsed.phone ?? SHOP_INFO.phone).trim(),
      email: String(parsed.email ?? SHOP_INFO.email).trim(),
      website: String(parsed.website ?? SHOP_INFO.website).trim(),
    };
  } catch {
    return { ...SHOP_INFO };
  }
}

export function saveCompanyInfo(draft) {
  const merged = {
    ...SHOP_INFO,
    legalName: String(draft?.legalName ?? SHOP_INFO.legalName).trim() || SHOP_INFO.legalName,
    address: String(draft?.address ?? SHOP_INFO.address).trim() || SHOP_INFO.address,
    taxId: String(draft?.taxId ?? SHOP_INFO.taxId).trim(),
    phone: String(draft?.phone ?? SHOP_INFO.phone).trim(),
    email: String(draft?.email ?? SHOP_INFO.email).trim(),
    website: String(draft?.website ?? SHOP_INFO.website).trim(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: merged }));
    } catch {
      // ignore storage quota errors
    }
  }
  return merged;
}

export function resetCompanyInfo() {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { ...SHOP_INFO } }));
    } catch {
      // ignore
    }
  }
  return { ...SHOP_INFO };
}

export function subscribeCompanyInfo(listener) {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (event) => {
    listener(event?.detail || getCompanyInfo());
  };
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY) {
      listener(getCompanyInfo());
    }
  };
  window.addEventListener(UPDATE_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(UPDATE_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

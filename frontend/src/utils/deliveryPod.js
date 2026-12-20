import { getCompanyInfo } from '../data/shopInfo';

const POD_STORAGE_KEY = 'jstock_delivery_pod_v1';

function escapeXml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function loadDeliveryPods() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(POD_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDeliveryPod(orderId, record) {
  const all = loadDeliveryPods();
  const updated = {
    ...all,
    [orderId]: record,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(POD_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore quota errors
    }
  }
  return updated;
}

/**
 * สร้างภาพหลักฐานใบส่งของที่ลูกค้าลงชื่อรับสินค้าแล้ว (POD จำลอง)
 */
export function buildDemoDeliveryPod({
  deliveryNo,
  orderId,
  customerName,
  productName,
  deliveredQty,
  receiverName,
}) {
  const company = getCompanyInfo();
  const now = new Date();
  const timeText = now.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const refNo = `POD-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const receiver = String(receiverName || '').trim() || `ผู้แทน ${customerName}`;

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520" viewBox="0 0 420 520">
  <rect width="420" height="520" rx="14" fill="#ffffff" stroke="#bfdbfe" stroke-width="2"/>
  <rect width="420" height="86" rx="14" fill="#1e3a8a"/>
  <rect y="70" width="420" height="16" fill="#1e3a8a"/>
  <text x="24" y="36" fill="#ffffff" font-family="sans-serif" font-size="14.5" font-weight="800">หลักฐานการรับสินค้า (POD จำลอง)</text>
  <text x="24" y="56" fill="#dbeafe" font-family="sans-serif" font-size="11">${escapeXml(company.legalName).slice(0, 44)}</text>
  <text x="24" y="74" fill="#93c5fd" font-family="sans-serif" font-size="10.5">เวลาส่งมอบ: ${escapeXml(timeText)}</text>

  <text x="24" y="114" fill="#64748b" font-family="sans-serif" font-size="11">เลขที่ใบส่งของ / ออเดอร์</text>
  <text x="396" y="114" text-anchor="end" fill="#0f172a" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(deliveryNo)} (${escapeXml(orderId)})</text>

  <text x="24" y="138" fill="#64748b" font-family="sans-serif" font-size="11">เลขอ้างอิง POD</text>
  <text x="396" y="138" text-anchor="end" fill="#1d4ed8" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(refNo)}</text>

  <rect x="24" y="156" width="372" height="62" rx="10" fill="#eff6ff" stroke="#bfdbfe"/>
  <text x="38" y="176" fill="#1d4ed8" font-family="sans-serif" font-size="10.5" font-weight="700">ลูกค้าผู้รับสินค้า</text>
  <text x="38" y="198" fill="#0f172a" font-family="sans-serif" font-size="13" font-weight="700">${escapeXml(customerName).slice(0, 38)}</text>
  <text x="38" y="212" fill="#475569" font-family="sans-serif" font-size="10.5">ผู้เซ็นรับ: ${escapeXml(receiver).slice(0, 38)}</text>

  <rect x="24" y="232" width="372" height="72" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="38" y="252" fill="#475569" font-family="sans-serif" font-size="10.5" font-weight="700">รายการสินค้าที่ส่งมอบ</text>
  <text x="38" y="274" fill="#0f172a" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(productName).slice(0, 42)}</text>
  <text x="38" y="294" fill="#15803d" font-family="sans-serif" font-size="13" font-weight="800">ตรวจรับครบจำนวน ${escapeXml(String(deliveredQty ?? '-'))} แพ็ค</text>

  <g transform="translate(278 338) rotate(-10)">
    <rect x="-64" y="-22" width="128" height="44" rx="8" fill="none" stroke="#16a34a" stroke-width="2.6" opacity="0.9"/>
    <text x="0" y="-2" text-anchor="middle" fill="#15803d" font-family="sans-serif" font-size="12.5" font-weight="800">ลูกค้ารับสินค้าแล้ว</text>
    <text x="0" y="14" text-anchor="middle" fill="#15803d" font-family="sans-serif" font-size="9.5" font-weight="700">DELIVERED</text>
  </g>

  <path d="M50 424 C70 398, 92 430, 114 408 C128 396, 144 422, 162 412" fill="none" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="34" y1="438" x2="184" y2="438" stroke="#475569" stroke-width="1.2"/>
  <text x="109" y="456" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="11" font-weight="700">ลงชื่อผู้รับสินค้า (ลูกค้า)</text>
  <text x="109" y="472" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="9.5">${escapeXml(receiver).slice(0, 26)}</text>

  <path d="M250 422 C272 402, 290 428, 312 406 C324 398, 340 420, 360 412" fill="none" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="234" y1="438" x2="384" y2="438" stroke="#475569" stroke-width="1.2"/>
  <text x="309" y="456" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="11" font-weight="700">ลงชื่อผู้ส่งสินค้า (ฝ่ายคลัง)</text>
  <text x="309" y="472" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="9.5">ส่งมอบเรียบร้อย</text>

  <text x="210" y="502" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="10">บันทึกการยืนยันรับสินค้าผ่านระบบ J-Stock</text>
</svg>`.trim();

  return {
    fileName: `${refNo}.svg`,
    refNo,
    receiverName: receiver,
    isDemo: true,
    confirmedAt: timeText,
    previewUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  };
}

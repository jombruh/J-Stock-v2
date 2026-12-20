import { getCompanyInfo } from '../data/shopInfo';

const SLIPS_STORAGE_KEY = 'jstock_payment_slips_v1';

function escapeXml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function loadSavedSlips() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SLIPS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function savePaymentSlip(orderId, slipRecord) {
  const all = loadSavedSlips();
  const list = Array.isArray(all[orderId]) ? all[orderId] : [];
  const updated = {
    ...all,
    [orderId]: [slipRecord, ...list],
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SLIPS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  }
  return updated;
}

/**
 * สร้างภาพสลิปโอนเงินจำลอง (SVG data URI) เพื่อใช้ทดสอบ/นำเสนอโดยไม่ต้องหารูปจริง
 */
export function buildDemoTransferSlip({ orderId, customerName, amount, termLabel }) {
  const company = getCompanyInfo();
  const now = new Date();
  const timeText = now.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const refNo = `SLIP-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const amountText = Number(amount || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520" viewBox="0 0 420 520">
  <defs>
    <linearGradient id="hdr" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#064e3b"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
  </defs>
  <rect width="420" height="520" rx="18" fill="#ffffff" stroke="#d1fae5" stroke-width="2"/>
  <rect width="420" height="106" rx="18" fill="url(#hdr)"/>
  <rect y="88" width="420" height="18" fill="url(#hdr)"/>
  <circle cx="210" cy="40" r="20" fill="#ffffff" fill-opacity="0.18"/>
  <path d="M201 40 l6 6 l12 -12" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="210" y="78" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="16" font-weight="700">โอนเงินสำเร็จ (E-Slip จำลอง)</text>
  <text x="210" y="97" text-anchor="middle" fill="#d1fae5" font-family="sans-serif" font-size="11">${escapeXml(timeText)}</text>

  <text x="28" y="138" fill="#6b7280" font-family="sans-serif" font-size="11">จากบัญชีผู้ชำระ</text>
  <text x="28" y="158" fill="#111827" font-family="sans-serif" font-size="13.5" font-weight="700">${escapeXml(customerName).slice(0, 38)}</text>
  <text x="28" y="176" fill="#6b7280" font-family="sans-serif" font-size="11">บัญชีออมทรัพย์ xxx-x-x8421-x</text>

  <line x1="28" y1="194" x2="392" y2="194" stroke="#e5e7eb" stroke-dasharray="5 4"/>

  <text x="28" y="218" fill="#6b7280" font-family="sans-serif" font-size="11">ไปยังบัญชีผู้รับเงิน</text>
  <text x="28" y="238" fill="#065f46" font-family="sans-serif" font-size="13" font-weight="700">${escapeXml(company.legalName).slice(0, 42)}</text>
  <text x="28" y="256" fill="#6b7280" font-family="sans-serif" font-size="11">บัญชีกระแสรายวัน xxx-x-x2904-x</text>

  <rect x="28" y="276" width="364" height="76" rx="12" fill="#ecfdf5" stroke="#a7f3d0"/>
  <text x="210" y="302" text-anchor="middle" fill="#047857" font-family="sans-serif" font-size="11.5" font-weight="600">จำนวนเงินที่โอน (บาท)</text>
  <text x="210" y="334" text-anchor="middle" fill="#064e3b" font-family="sans-serif" font-size="28" font-weight="800">฿${escapeXml(amountText)}</text>

  <text x="28" y="384" fill="#6b7280" font-family="sans-serif" font-size="11.5">เลขอ้างอิงสลิป</text>
  <text x="392" y="384" text-anchor="end" fill="#111827" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(refNo)}</text>

  <text x="28" y="410" fill="#6b7280" font-family="sans-serif" font-size="11.5">อ้างอิงใบวางบิล</text>
  <text x="392" y="410" text-anchor="end" fill="#111827" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(orderId)}</text>

  <text x="28" y="436" fill="#6b7280" font-family="sans-serif" font-size="11.5">งวดที่ชำระ</text>
  <text x="392" y="436" text-anchor="end" fill="#111827" font-family="sans-serif" font-size="12" font-weight="700">งวดที่ ${escapeXml(termLabel)}</text>

  <line x1="28" y1="462" x2="392" y2="462" stroke="#e5e7eb"/>
  <text x="210" y="492" text-anchor="middle" fill="#6b7280" font-family="sans-serif" font-size="10.5">หลักฐานการรับชำระเงิน (แนบผ่านระบบ J-Stock)</text>
</svg>`.trim();

  return {
    fileName: `${refNo}.svg`,
    refNo,
    paymentMethod: 'transfer',
    methodLabel: 'โอนเงินผ่านธนาคาร',
    isDemo: true,
    uploadedAt: timeText,
    previewUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  };
}

/**
 * สร้างภาพบิลรับเงินสดที่ลงชื่อแล้วจำลอง (SVG data URI) สำหรับลูกค้าจ่ายเงินสด
 */
export function buildDemoSignedCashBill({ orderId, customerName, amount, termLabel }) {
  const company = getCompanyInfo();
  const now = new Date();
  const timeText = now.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const refNo = `CASH-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const amountText = Number(amount || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520" viewBox="0 0 420 520">
  <rect width="420" height="520" rx="14" fill="#fffdf7" stroke="#c4b5fd" stroke-width="2"/>
  <rect width="420" height="10" rx="4" fill="#4c1d95"/>

  <text x="24" y="42" fill="#1e1b4b" font-family="sans-serif" font-size="14" font-weight="800">${escapeXml(company.legalName).slice(0, 42)}</text>
  <text x="24" y="61" fill="#6b6894" font-family="sans-serif" font-size="10.5">หลักฐานการรับชำระเงินสด (บิลลงชื่อรับเงินแล้ว · จำลอง)</text>
  <line x1="24" y1="74" x2="396" y2="74" stroke="#ddd6fe" stroke-width="1.5"/>

  <text x="24" y="100" fill="#6b6894" font-family="sans-serif" font-size="11">เลขที่เอกสารอ้างอิง</text>
  <text x="396" y="100" text-anchor="end" fill="#1e1b4b" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(refNo)}</text>

  <text x="24" y="124" fill="#6b6894" font-family="sans-serif" font-size="11">อ้างอิงใบวางบิล / งวด</text>
  <text x="396" y="124" text-anchor="end" fill="#1e1b4b" font-family="sans-serif" font-size="12" font-weight="700">${escapeXml(orderId)} (งวด ${escapeXml(termLabel)})</text>

  <text x="24" y="148" fill="#6b6894" font-family="sans-serif" font-size="11">วันที่รับเงินสด</text>
  <text x="396" y="148" text-anchor="end" fill="#1e1b4b" font-family="sans-serif" font-size="11.5">${escapeXml(timeText)}</text>

  <rect x="24" y="166" width="372" height="56" rx="10" fill="#f5f3ff" stroke="#ddd6fe"/>
  <text x="38" y="186" fill="#5b21b6" font-family="sans-serif" font-size="10.5" font-weight="700">ได้รับเงินสดจากลูกค้า</text>
  <text x="38" y="208" fill="#1e1b4b" font-family="sans-serif" font-size="13" font-weight="700">${escapeXml(customerName).slice(0, 38)}</text>

  <rect x="24" y="236" width="372" height="72" rx="10" fill="#ecfdf5" stroke="#86efac"/>
  <text x="210" y="260" text-anchor="middle" fill="#047857" font-family="sans-serif" font-size="11.5" font-weight="600">จำนวนเงินสดที่รับชำระสุทธิ (บาท)</text>
  <text x="210" y="292" text-anchor="middle" fill="#065f46" font-family="sans-serif" font-size="27" font-weight="800">฿${escapeXml(amountText)}</text>

  <!-- ตราประทับรับเงินสดแล้ว -->
  <g transform="translate(270 330) rotate(-12)">
    <rect x="-56" y="-22" width="112" height="44" rx="8" fill="none" stroke="#16a34a" stroke-width="2.6" opacity="0.88"/>
    <text x="0" y="-2" text-anchor="middle" fill="#15803d" font-family="sans-serif" font-size="13" font-weight="800">รับเงินสดแล้ว</text>
    <text x="0" y="14" text-anchor="middle" fill="#15803d" font-family="sans-serif" font-size="9.5" font-weight="700">CASH PAID</text>
  </g>

  <!-- ช่องลงชื่อ 2 ฝั่ง (ผู้จ่ายเงิน / ผู้รับเงิน) -->
  <path d="M54 422 C74 398, 92 430, 114 408 C128 396, 140 422, 160 412" fill="none" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="36" y1="436" x2="184" y2="436" stroke="#4b4876" stroke-width="1.2"/>
  <text x="110" y="454" text-anchor="middle" fill="#1e1b4b" font-family="sans-serif" font-size="11" font-weight="700">ลงชื่อผู้จ่ายเงิน (ลูกค้า)</text>
  <text x="110" y="470" text-anchor="middle" fill="#6b6894" font-family="sans-serif" font-size="9.5">ลงนามรับทราบแล้ว</text>

  <path d="M252 420 C272 400, 286 426, 308 406 C322 396, 336 420, 358 410" fill="none" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="236" y1="436" x2="384" y2="436" stroke="#4b4876" stroke-width="1.2"/>
  <text x="310" y="454" text-anchor="middle" fill="#1e1b4b" font-family="sans-serif" font-size="11" font-weight="700">ลงชื่อผู้รับเงิน (ฝ่ายบัญชี)</text>
  <text x="310" y="470" text-anchor="middle" fill="#6b6894" font-family="sans-serif" font-size="9.5">ตรวจสอบยอดเงินครบถ้วน</text>

  <text x="210" y="502" text-anchor="middle" fill="#8a86ad" font-family="sans-serif" font-size="10">แนบผ่านระบบ J-Stock · หลักฐานชำระเงินสด</text>
</svg>`.trim();

  return {
    fileName: `${refNo}.svg`,
    refNo,
    paymentMethod: 'cash',
    methodLabel: 'เงินสด (แนบบิลลงชื่อแล้ว)',
    isDemo: true,
    uploadedAt: timeText,
    previewUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  };
}

import React from 'react';
import { useCompanyInfo } from '../hooks/useCompanyInfo';
import { toBahtText } from '../utils/bahtText';

const DOC_META = {
  QT: {
    th: 'ใบเสนอราคา',
    en: 'QUOTATION',
    dark: '#134e4a',
    accent: '#0f766e',
    bright: '#14b8a6',
    soft: '#f0fdfa',
    border: '#99f6e4',
    headText: '#115e59',
  },
  INV: {
    th: 'ใบแจ้งหนี้ / ใบวางบิล',
    en: 'INVOICE / BILLING NOTE',
    dark: '#1e1b4b',
    accent: '#5b21b6',
    bright: '#7c3aed',
    soft: '#f5f3ff',
    border: '#c4b5fd',
    headText: '#312e81',
  },
  DO: {
    th: 'ใบส่งสินค้า',
    en: 'DELIVERY NOTE',
    dark: '#1e3a8a',
    accent: '#2563eb',
    bright: '#3b82f6',
    soft: '#eff6ff',
    border: '#bfdbfe',
    headText: '#1e3a8a',
  },
  RC: {
    th: 'ใบเสร็จรับเงิน',
    en: 'RECEIPT',
    dark: '#064e3b',
    accent: '#059669',
    bright: '#10b981',
    soft: '#ecfdf5',
    border: '#a7f3d0',
    headText: '#065f46',
  },
};

/**
 * แยกข้อมูลบรรจุภัณฑ์จากชื่อสินค้า เช่น "ชื่อสินค้า (แพ็ค 50 ชุด)" -> { title, packaging }
 */
function splitPackaging(rawName = '', fallbackUnit = 'แพ็ค') {
  const text = String(rawName || '-').trim();
  const match = /\(([^)]*แพ็ค[^)]*)\)/.exec(text);
  if (match) {
    return {
      title: text.replace(match[0], '').trim() || text,
      packaging: match[1].trim(),
    };
  }
  return {
    title: text,
    packaging: fallbackUnit || 'แพ็ค',
  };
}

function fmtMoney(value) {
  const n = Number(value) || 0;
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function resolveStatusTone(statusText = '') {
  const s = String(statusText);
  if (s.includes('ครบ') || s.includes('อนุมัติ') || s.includes('ชำระแล้ว')) {
    return { bg: '#dcfce7', color: '#166534', border: '#86efac' };
  }
  if (s.includes('ค้างส่ง') || s.includes('ขาด') || s.includes('ค้างชำระ')) {
    return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
  }
  return { bg: '#f5f3ff', color: '#5b21b6', border: '#ddd6fe' };
}

/**
 * เทมเพลตเอกสารธุรกิจมาตรฐานขนาด A4 สำหรับ J-Stock (QT, INV, DO, RC)
 */
export default function DocumentTemplate({
  docKind = 'INV',
  docTitleTh,
  docTitleEn,
  docNo = '-',
  issueDate = '-',
  refNo = '',
  status = '',
  customer = {},
  terms = [],
  items = [],
  pricing = null,
  paymentSummary = null,
  note = '',
  alertNote = null,
  printLabel = 'พิมพ์ / บันทึกเอกสารเป็น PDF (A4)',
}) {
  const companyInfo = useCompanyInfo();
  const meta = DOC_META[docKind] || DOC_META.INV;
  const titleTh = docTitleTh || meta.th;
  const titleEn = docTitleEn || meta.en;
  const isDelivery = docKind === 'DO';
  const statusTone = status ? resolveStatusTone(status) : null;

  const custName = customer?.name || '-';
  const custAddress = customer?.address || 'จังหวัดภูเก็ต (ตามข้อมูลที่ลงทะเบียน)';
  const custTaxId = customer?.taxId || '-';
  const custPhone = customer?.phone || '-';
  const custVatType = customer?.vatType || '';

  const showSignatures = docKind !== 'QT';
  const themeVars = {
    '--doc-dark': meta.dark,
    '--doc-accent': meta.accent,
    '--doc-bright': meta.bright,
    '--doc-soft': meta.soft,
    '--doc-border': meta.border,
    '--doc-head-text': meta.headText,
  };

  return (
    <div className="jstock-doc-wrapper">
      <div className="jstock-printable-bill jstock-doc-sheet" style={themeVars}>
        <div className="jstock-doc-top-group">
          {/* แถบสีเอกลักษณ์ด้านบน */}
          <div
            className="jstock-doc-accent-bar"
            style={{ background: `linear-gradient(90deg, ${meta.dark} 0%, ${meta.accent} 55%, ${meta.bright} 100%)` }}
          />

          {/* 1. ส่วนหัวเอกสาร (Header) */}
          <header className="jstock-doc-header">
            <div className="jstock-doc-company">
              <div className="jstock-doc-logo-row">
                <div
                  className="jstock-doc-logo"
                  style={{ background: `linear-gradient(135deg, ${meta.dark} 0%, ${meta.accent} 100%)` }}
                >
                  J
                </div>
                <div>
                  <div className="jstock-doc-brand-name">{companyInfo.brand}</div>
                  <div className="jstock-doc-legal-name" style={{ color: meta.accent }}>
                    {companyInfo.legalName}
                  </div>
                </div>
              </div>
              <div className="jstock-doc-company-meta">
                <div>{companyInfo.address}</div>
                <div>
                  เลขประจำตัวผู้เสียภาษี: <strong>{companyInfo.taxId}</strong>
                </div>
                <div>
                  โทร: {companyInfo.phone} · อีเมล: {companyInfo.email}
                </div>
              </div>
            </div>

            <div className="jstock-doc-meta-box">
              <div
                className="jstock-doc-type-badge"
                style={{ background: `linear-gradient(135deg, ${meta.dark} 0%, ${meta.accent} 100%)` }}
              >
                <div className="jstock-doc-type-th">{titleTh}</div>
                <div className="jstock-doc-type-en">{titleEn}</div>
              </div>
              <div className="jstock-doc-meta-grid">
                <span>เลขที่เอกสาร</span>
                <strong>{docNo}</strong>
                <span>วันที่ออก</span>
                <strong>{issueDate}</strong>
                {refNo ? (
                  <>
                    <span>เอกสารอ้างอิง</span>
                    <strong>{refNo}</strong>
                  </>
                ) : null}
                {status ? (
                  <>
                    <span>สถานะ</span>
                    <span>
                      <span
                        className="jstock-doc-status-pill"
                        style={{
                          backgroundColor: statusTone.bg,
                          color: statusTone.color,
                          borderColor: statusTone.border,
                        }}
                      >
                        {status}
                      </span>
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </header>

          {/* 2. ข้อมูลลูกค้า และ เงื่อนไขเอกสาร (2 คอลัมน์) */}
          <section className="jstock-doc-info-grid">
            <div className="jstock-doc-info-card">
              <div className="jstock-doc-card-title">ข้อมูลลูกค้า / ผู้รับเอกสาร</div>
              <div className="jstock-doc-card-primary">{custName}</div>
              <div className="jstock-doc-card-line">ที่อยู่: {custAddress}</div>
              <div className="jstock-doc-card-line">
                เลขประจำตัวผู้เสียภาษี: <strong>{custTaxId}</strong>
                {custVatType ? ` · ${custVatType}` : ''}
              </div>
              <div className="jstock-doc-card-line">ผู้ติดต่อ / โทร: {custPhone}</div>
            </div>

            <div className="jstock-doc-info-card">
              <div className="jstock-doc-card-title">เงื่อนไข / รายละเอียดเอกสาร</div>
              <div className="jstock-doc-terms-grid">
                {terms.map((t) => (
                  <React.Fragment key={t.label}>
                    <span className="jstock-doc-term-label">{t.label}</span>
                    <strong className="jstock-doc-term-val">{t.value}</strong>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </section>

          {/* 3. ตารางรายการสินค้า (Items Table) */}
          <section className="jstock-doc-table-wrap">
            {isDelivery ? (
              <table className="jstock-doc-table">
                <thead>
                  <tr>
                    <th style={{ width: '38px', textAlign: 'center' }}>#</th>
                    <th>รหัส / รายการสินค้า</th>
                    <th style={{ width: '108px', textAlign: 'center' }}>บรรจุภัณฑ์</th>
                    <th style={{ width: '74px', textAlign: 'right' }}>สั่งซื้อ (แพ็ค)</th>
                    <th style={{ width: '78px', textAlign: 'right' }}>ส่งจริง (แพ็ค)</th>
                    <th style={{ width: '74px', textAlign: 'right' }}>ค้างส่ง (แพ็ค)</th>
                    <th style={{ width: '92px', textAlign: 'center' }}>หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => {
                    const { title, packaging } = splitPackaging(item.name, item.unit);
                    const shortage = Number(item.shortageQty) || 0;
                    return (
                      <tr key={item.id || idx}>
                        <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                        <td>
                          {item.code ? (
                            <span className="jstock-doc-sku">{item.code}</span>
                          ) : null}
                          <div className="jstock-doc-item-name">{title}</div>
                        </td>
                        <td style={{ textAlign: 'center' }}>{packaging}</td>
                        <td style={{ textAlign: 'right' }}>{item.orderedQty ?? '-'}</td>
                        <td style={{ textAlign: 'right', color: '#15803d', fontWeight: 700 }}>
                          {item.deliveredQty ?? '-'}
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            color: shortage > 0 ? '#b91c1c' : '#1e1b4b',
                            fontWeight: 700,
                          }}
                        >
                          {shortage}
                        </td>
                        <td style={{ textAlign: 'center', fontSize: '11px' }}>
                          {item.remark || (shortage > 0 ? 'ค้างส่ง' : 'ส่งครบ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="jstock-doc-table">
                <thead>
                  <tr>
                    <th style={{ width: '36px', textAlign: 'center' }}>#</th>
                    <th>รหัส / รายการสินค้า</th>
                    <th style={{ width: '104px', textAlign: 'center' }}>บรรจุภัณฑ์</th>
                    <th style={{ width: '68px', textAlign: 'right' }}>จำนวน (แพ็ค)</th>
                    <th style={{ width: '88px', textAlign: 'right' }}>ราคา/แพ็ค</th>
                    <th style={{ width: '68px', textAlign: 'right' }}>ส่วนลด</th>
                    <th style={{ width: '98px', textAlign: 'right' }}>จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => {
                    const { title, packaging } = splitPackaging(item.name, item.unit);
                    const qtyText = item.qty !== undefined && item.qty !== null && item.qty !== '' ? item.qty : '-';
                    const unitPrice = item.unitPrice !== undefined && item.unitPrice !== null ? fmtMoney(item.unitPrice) : '-';
                    const discount = Number(item.discount) || 0;
                    const amount = item.amount !== undefined && item.amount !== null ? fmtMoney(item.amount) : '-';
                    return (
                      <tr key={item.id || idx}>
                        <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                        <td>
                          {item.code ? (
                            <span className="jstock-doc-sku">{item.code}</span>
                          ) : null}
                          <div className="jstock-doc-item-name">{title}</div>
                          {item.subtext ? (
                            <div className="jstock-doc-item-sub">{item.subtext}</div>
                          ) : null}
                        </td>
                        <td style={{ textAlign: 'center' }}>{packaging}</td>
                        <td style={{ textAlign: 'right' }}>{qtyText}</td>
                        <td style={{ textAlign: 'right' }}>{unitPrice}</td>
                        <td style={{ textAlign: 'right' }}>{discount > 0 ? fmtMoney(discount) : '-'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{amount}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>

          {/* แจ้งเตือนการจัดส่ง / ของขาด (ถ้ามี) */}
          {alertNote ? (
            <div
              className="jstock-doc-alert"
              style={{
                backgroundColor: alertNote.tone === 'danger' ? '#fef2f2' : '#f0fdf4',
                borderColor: alertNote.tone === 'danger' ? '#fecaca' : '#bbf7d0',
                color: alertNote.tone === 'danger' ? '#991b1b' : '#166534',
              }}
            >
              <strong>{alertNote.title}:</strong> {alertNote.text}
            </div>
          ) : null}

          {/* 4. ส่วนสรุปยอดเงิน (Footer Summary) */}
          {pricing ? (
            <section className="jstock-doc-summary-grid">
              <div className="jstock-doc-summary-left">
                <div className="jstock-doc-baht-box">
                  <div className="jstock-doc-baht-label">จำนวนเงินตัวอักษร (Baht Text)</div>
                  <div className="jstock-doc-baht-value">
                    ( {toBahtText(pricing.grandTotal)} )
                  </div>
                </div>
                {paymentSummary ? (
                  <div className="jstock-doc-payment-note">
                    {paymentSummary.map((line) => (
                      <div key={line.label} className="jstock-doc-payment-line">
                        <span>{line.label}</span>
                        <strong style={{ color: line.color || '#1e1b4b' }}>{line.value}</strong>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="jstock-doc-remark">
                  <strong>หมายเหตุ:</strong>{' '}
                  {note || 'กรุณาตรวจสอบจำนวนสินค้าและสภาพบรรจุภัณฑ์ก่อนลงนามรับสินค้าทุกครั้ง'}
                </div>
              </div>

              <div className="jstock-doc-totals">
                <div className="jstock-doc-total-row">
                  <span>รวมเป็นเงิน (Subtotal)</span>
                  <span>{fmtMoney(pricing.subtotal)}</span>
                </div>
                <div className="jstock-doc-total-row">
                  <span>ส่วนลด (Discount)</span>
                  <span>{fmtMoney(pricing.discount || 0)}</span>
                </div>
                <div className="jstock-doc-total-row">
                  <span>มูลค่าก่อนภาษี</span>
                  <span>{fmtMoney(pricing.beforeVat ?? pricing.subtotal)}</span>
                </div>
                <div className="jstock-doc-total-row">
                  <span>
                    ภาษีมูลค่าเพิ่ม ({pricing.vatLabel || 'VAT 7%'})
                  </span>
                  <span>{fmtMoney(pricing.vatAmount || 0)}</span>
                </div>
                <div className="jstock-doc-grand-row">
                  <span>ยอดเงินสุทธิ (บาท)</span>
                  <span>฿{fmtMoney(pricing.grandTotal)}</span>
                </div>
              </div>
            </section>
          ) : (
            <section className="jstock-doc-remark-full">
              <strong>หมายเหตุท้ายเอกสาร:</strong>{' '}
              {note || 'กรุณาตรวจสอบจำนวนสินค้าและสภาพบรรจุภัณฑ์ให้ครบถ้วนถูกต้องก่อนลงนามรับสินค้าทุกครั้ง หากพบสินค้าชำรุดหรือค้างส่ง กรุณาแจ้งฝ่ายคลังสินค้าภายใน 24 ชั่วโมง'}
            </section>
          )}
        </div>

        {/* 5. ส่วนลงนามท้ายกระดาษ (ไม่แสดงในใบเสนอราคา QT) */}
        {showSignatures ? (
          <footer className="jstock-doc-signatures">
            <div className="jstock-doc-sig-col">
              <div className="jstock-doc-sig-line" />
              <div className="jstock-doc-sig-role">ผู้รับสินค้า / ผู้สั่งซื้อ</div>
              <div className="jstock-doc-sig-date">วันที่ _____ / _____ / ________</div>
            </div>
            <div className="jstock-doc-sig-col">
              <div className="jstock-doc-sig-line" />
              <div className="jstock-doc-sig-role">ผู้ส่งสินค้า / ฝ่ายคลัง</div>
              <div className="jstock-doc-sig-date">วันที่ _____ / _____ / ________</div>
            </div>
            <div className="jstock-doc-sig-col">
              <div className="jstock-doc-sig-line" />
              <div className="jstock-doc-sig-role">ผู้มีอำนาจลงนาม</div>
              <div className="jstock-doc-sig-company">
                ในนาม <span className="jstock-doc-nowrap">{companyInfo.legalName}</span>
              </div>
              <div className="jstock-doc-sig-date">วันที่ _____ / _____ / ________</div>
            </div>
          </footer>
        ) : null}
      </div>

      {/* แถบปุ่มสั่งพิมพ์ (ถูกซ่อนอัตโนมัติใน @media print) */}
      <div className="jstock-no-print jstock-doc-actions">
        <span className="jstock-doc-print-hint">รูปแบบเอกสาร A4 แนวตั้ง · พอดี 1 หน้ากระดาษ</span>
        <button
          type="button"
          onClick={() => window.print()}
          className="jstock-doc-print-btn"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 6 2 18 2 18 9" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
          </svg>
          <span>{printLabel}</span>
        </button>
      </div>
    </div>
  );
}

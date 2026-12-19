import React, { useMemo, useState } from 'react';

const THAI_MONTHS = {
  '01': 'ม.ค.',
  '02': 'ก.พ.',
  '03': 'มี.ค.',
  '04': 'เม.ย.',
  '05': 'พ.ค.',
  '06': 'มิ.ย.',
  '07': 'ก.ค.',
  '08': 'ส.ค.',
  '09': 'ก.ย.',
  '10': 'ต.ค.',
  '11': 'พ.ย.',
  '12': 'ธ.ค.',
};

const LOW_STOCK_THRESHOLD = 20;

const isPoReceived = (status) =>
  status === 'รับสินค้าแล้ว' || status === 'ตรวจรับเข้าคลังแล้ว';

function toYearMonth(rawDate) {
  if (!rawDate) return '';
  const str = String(rawDate).trim();
  const iso = /^(\d{4})-(\d{2})/.exec(str);
  if (iso) return `${iso[1]}-${iso[2]}`;
  // รองรับรูปแบบวันที่ไทย เช่น d/m/yyyy (พ.ศ. หรือ ค.ศ.)
  const th = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
  if (th) {
    let year = Number(th[3]);
    if (year > 2400) year -= 543;
    return `${year}-${th[2].padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  }
  return '';
}

function formatMonthLabel(ym) {
  if (!ym || !ym.includes('-')) return ym || '-';
  const [y, m] = ym.split('-');
  return `${THAI_MONTHS[m] || m} ${y}`;
}

function getDeliveredQty(order) {
  if (order.canDeliverQty !== undefined && order.canDeliverQty !== null) {
    return Number(order.canDeliverQty) || 0;
  }
  if (order.deliveredQty !== undefined && order.deliveredQty !== null) {
    return Number(order.deliveredQty) || 0;
  }
  const ordered = Number(order.orderQty) || 0;
  const backorder = Number(order.backorderQty ?? order.shortageQty) || 0;
  return Math.max(0, ordered - backorder);
}

export default function MonthlyStockSummaryPanel({
  products = [],
  orders = [],
  purchaseOrders = [],
  addLog,
}) {
  const [currentYm] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // รวบรวมเดือนที่มีข้อมูลทั้งหมดจาก orders และ purchaseOrders
  const availableMonths = useMemo(() => {
    const set = new Set();
    orders.forEach((o) => {
      const ym = toYearMonth(o.date);
      if (ym) set.add(ym);
    });
    purchaseOrders.forEach((po) => {
      if (!isPoReceived(po.status)) return;
      const ym = toYearMonth(po.receivedDate);
      if (ym) set.add(ym);
    });
    set.add(currentYm);
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [orders, purchaseOrders, currentYm]);

  const [selectedMonth, setSelectedMonth] = useState(
    () => availableMonths[0] || ''
  );

  const activeMonth = availableMonths.includes(selectedMonth)
    ? selectedMonth
    : availableMonths[0] || '';

  // คำนวณสรุปยอดขายประจำเดือน และตาราง 5 คอลัมน์รายสินค้า
  const report = useMemo(() => {
    const monthOrders = orders.filter((o) => toYearMonth(o.date) === activeMonth);
    const monthSalesTotal = monthOrders.reduce(
      (sum, o) => sum + (Number(o.grandTotal ?? o.totalAmount) || 0),
      0
    );
    const monthPaidTotal = monthOrders.reduce(
      (sum, o) => sum + (Number(o.paidSoFar) || 0),
      0
    );

    const rows = products.map((p) => {
      const currentStock = Number(p.stock) || 0;

      // ยอดนำเข้าในเดือนที่เลือก & หลังเดือนที่เลือก (จาก PO ที่รับเข้าคลังแล้ว)
      let importedInMonth = 0;
      let importedAfterMonth = 0;
      purchaseOrders.forEach((po) => {
        if (!isPoReceived(po.status)) return;
        const matchProd =
          po.productId === p.id || (!po.productId && po.productName === p.name);
        if (!matchProd) return;
        const poYm = toYearMonth(po.receivedDate);
        if (!poYm) return;
        const qty = Number(po.receivedQty ?? po.orderedQty) || 0;
        if (poYm === activeMonth) importedInMonth += qty;
        else if (poYm > activeMonth) importedAfterMonth += qty;
      });

      // ยอดสินค้าออกในเดือนที่เลือก & หลังเดือนที่เลือก (จากบิลขายที่จัดส่งจริง)
      let exportedInMonth = 0;
      let exportedAfterMonth = 0;
      orders.forEach((o) => {
        const prodId = o.productId || o.product?.id;
        const prodName = o.productName || o.product?.name;
        const matchProd =
          (prodId && prodId === p.id) || (prodName && prodName === p.name);
        if (!matchProd) return;
        const oYm = toYearMonth(o.date);
        if (!oYm) return;
        const qty = getDeliveredQty(o);
        if (oYm === activeMonth) exportedInMonth += qty;
        else if (oYm > activeMonth) exportedAfterMonth += qty;
      });

      // ยอดคงเหลือ ณ สิ้นเดือนที่เลือก = คงเหลือปัจจุบัน - นำเข้าหลังเดือนนั้น + ส่งออกหลังเดือนนั้น
      const monthEndStock = Math.max(
        0,
        currentStock - importedAfterMonth + exportedAfterMonth
      );

      return {
        id: p.id,
        name: p.name,
        category: p.category,
        currentStock,
        importedInMonth,
        exportedInMonth,
        monthEndStock,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        currentStock: acc.currentStock + r.currentStock,
        importedInMonth: acc.importedInMonth + r.importedInMonth,
        exportedInMonth: acc.exportedInMonth + r.exportedInMonth,
        monthEndStock: acc.monthEndStock + r.monthEndStock,
      }),
      { currentStock: 0, importedInMonth: 0, exportedInMonth: 0, monthEndStock: 0 }
    );

    const outOfStock = products.filter((p) => (Number(p.stock) || 0) === 0);
    const lowStock = products.filter((p) => {
      const s = Number(p.stock) || 0;
      return s > 0 && s <= LOW_STOCK_THRESHOLD;
    });

    return {
      monthOrderCount: monthOrders.length,
      monthSalesTotal,
      monthPaidTotal,
      rows,
      totals,
      outOfStock,
      lowStock,
    };
  }, [products, orders, purchaseOrders, activeMonth]);

  const handleExportMonthCsv = () => {
    const lines = [];
    lines.push(`สรุปยอดสต็อกประจำเดือน ${formatMonthLabel(activeMonth)} (J-Stock)`);
    lines.push(`ยอดขายรวมประจำเดือน (บาท),${report.monthSalesTotal.toFixed(2)}`);
    lines.push(`จำนวนบิลในเดือน,${report.monthOrderCount}`);
    lines.push('');
    lines.push('ชื่อสินค้า,ยอดคงเหลือปัจจุบัน(แพ็ค),ยอดนำเข้า(แพ็ค),ยอดสินค้าออก(แพ็ค),ยอดคงเหลือในเดือนที่เลือก(แพ็ค)');
    report.rows.forEach((r) => {
      lines.push(
        `"${String(r.name).replace(/"/g, '""')}",${r.currentStock},${r.importedInMonth},${r.exportedInMonth},${r.monthEndStock}`
      );
    });
    lines.push(
      `รวมทั้งหมด,${report.totals.currentStock},${report.totals.importedInMonth},${report.totals.exportedInMonth},${report.totals.monthEndStock}`
    );

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `JStock_Monthly_Summary_${activeMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addLog?.('ส่งออกสรุปสต็อกประจำเดือน', formatMonthLabel(activeMonth));
  };

  const alertItems = [...report.outOfStock, ...report.lowStock];

  return (
    <section style={styles.panel}>
      {/* หัวข้อ + ตัวเลือกเดือน/ปี */}
      <div style={styles.headerRow}>
        <div>
          <h3 style={styles.title}>
            สรุปยอดขาย & รายการสรุปยอดสต็อกประจำเดือน ({formatMonthLabel(activeMonth)})
          </h3>
          <small style={styles.subtitle}>
            เลือกเดือนเพื่อดูยอดขาย ยอดนำเข้า ยอดสินค้าออก และยอดคงเหลือสิ้นเดือนนั้น ๆ (หน่วย: แพ็ค)
          </small>
        </div>

        <div style={styles.controlRow}>
          <label htmlFor="monthly-summary-select" style={styles.label}>
            เลือกเดือน:
          </label>
          <select
            id="monthly-summary-select"
            value={activeMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            style={styles.select}
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)} ({ym})
              </option>
            ))}
          </select>
          <button type="button" onClick={handleExportMonthCsv} style={styles.exportBtn}>
            ส่งออกเดือนนี้ (.csv)
          </button>
        </div>
      </div>

      {/* สรุปยอดขายประจำเดือนที่เลือก */}
      <div style={styles.kpiRow}>
        <div style={styles.kpiPrimary}>
          <span style={{ fontSize: '12px', color: '#ddd6fe' }}>
            ยอดขายประจำเดือน {formatMonthLabel(activeMonth)}
          </span>
          <strong style={{ fontSize: '21px', color: '#ffffff' }}>
            ฿{report.monthSalesTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
          </strong>
          <small style={{ color: '#ede9fe', fontSize: '11.5px' }}>
            รับชำระแล้ว ฿{report.monthPaidTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
          </small>
        </div>

        <div style={styles.kpiCard}>
          <span style={styles.kpiLabel}>จำนวนบิลในเดือน</span>
          <strong style={styles.kpiVal}>{report.monthOrderCount} บิล</strong>
        </div>

        <div style={styles.kpiCard}>
          <span style={styles.kpiLabel}>ยอดนำเข้ารวมเดือนนี้</span>
          <strong style={{ ...styles.kpiVal, color: '#15803d' }}>
            +{report.totals.importedInMonth.toLocaleString()} แพ็ค
          </strong>
        </div>

        <div style={styles.kpiCard}>
          <span style={styles.kpiLabel}>ยอดสินค้าออกรวมเดือนนี้</span>
          <strong style={{ ...styles.kpiVal, color: '#5b21b6' }}>
            -{report.totals.exportedInMonth.toLocaleString()} แพ็ค
          </strong>
        </div>
      </div>

      {/* กล่องแจ้งเตือนสินค้าใกล้หมด / หมดสต็อก */}
      <div
        style={{
          ...styles.alertBox,
          backgroundColor: alertItems.length > 0 ? '#fffbeb' : '#f0fdf4',
          borderColor: alertItems.length > 0 ? '#fcd34d' : '#86efac',
        }}
      >
        <div
          style={{
            fontWeight: 700,
            fontSize: '13px',
            color: alertItems.length > 0 ? '#92400e' : '#166534',
            marginBottom: alertItems.length > 0 ? '8px' : 0,
          }}
        >
          {alertItems.length > 0
            ? `แจ้งเตือนสต็อก: หมดสต็อก ${report.outOfStock.length} รายการ · ใกล้หมด (≤ ${LOW_STOCK_THRESHOLD} แพ็ค) ${report.lowStock.length} รายการ`
            : `สต็อกสินค้าทุกรายการอยู่ในเกณฑ์ปกติ (มากกว่า ${LOW_STOCK_THRESHOLD} แพ็ค)`}
        </div>
        {alertItems.length > 0 && (
          <div style={styles.chipWrap}>
            {alertItems.map((p) => {
              const isOut = (Number(p.stock) || 0) === 0;
              return (
                <span
                  key={p.id}
                  style={{
                    ...styles.alertChip,
                    backgroundColor: isOut ? '#fee2e2' : '#fef3c7',
                    color: isOut ? '#991b1b' : '#92400e',
                    borderColor: isOut ? '#fca5a5' : '#fcd34d',
                  }}
                >
                  <strong>{p.id}</strong> {p.name} —{' '}
                  <strong>{isOut ? 'หมดสต็อก (0 แพ็ค)' : `เหลือ ${p.stock} แพ็ค`}</strong>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* ตารางสรุปยอดประจำเดือน (5 คอลัมน์ตรงตามที่กำหนด) */}
      <div style={{ overflowX: 'auto' }}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>ชื่อสินค้า</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>ยอดคงเหลือปัจจุบัน</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>ยอดนำเข้า</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>ยอดสินค้าออก</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>
                ยอดคงเหลือในเดือนนั้นๆ ({formatMonthLabel(activeMonth)})
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => {
              const isOut = r.currentStock === 0;
              const isLow = r.currentStock > 0 && r.currentStock <= LOW_STOCK_THRESHOLD;
              return (
                <tr key={r.id}>
                  <td style={styles.td}>
                    <div style={styles.prodNameCell}>
                      <span style={styles.skuBadge}>{r.id}</span>
                      <span>{r.name}</span>
                    </div>
                  </td>
                  <td style={{ ...styles.td, textAlign: 'right', fontWeight: 700 }}>
                    <span
                      style={{
                        color: isOut ? '#dc2626' : isLow ? '#b45309' : '#1e1b4b',
                        marginRight: '8px',
                      }}
                    >
                      {r.currentStock.toLocaleString()} แพ็ค
                    </span>
                    <span
                      style={{
                        ...styles.statusBadge,
                        backgroundColor: isOut ? '#fee2e2' : isLow ? '#fef3c7' : '#dcfce7',
                        color: isOut ? '#991b1b' : isLow ? '#92400e' : '#166534',
                      }}
                    >
                      {isOut ? 'หมดสต็อก' : isLow ? 'ใกล้หมด' : 'ปกติ'}
                    </span>
                  </td>
                  <td
                    style={{
                      ...styles.td,
                      textAlign: 'right',
                      fontWeight: r.importedInMonth > 0 ? 700 : 400,
                      color: r.importedInMonth > 0 ? '#15803d' : '#8a86ad',
                    }}
                  >
                    {r.importedInMonth > 0 ? `+${r.importedInMonth.toLocaleString()}` : '0'} แพ็ค
                  </td>
                  <td
                    style={{
                      ...styles.td,
                      textAlign: 'right',
                      fontWeight: r.exportedInMonth > 0 ? 700 : 400,
                      color: r.exportedInMonth > 0 ? '#5b21b6' : '#8a86ad',
                    }}
                  >
                    {r.exportedInMonth > 0 ? `-${r.exportedInMonth.toLocaleString()}` : '0'} แพ็ค
                  </td>
                  <td
                    style={{
                      ...styles.td,
                      textAlign: 'right',
                      fontWeight: 700,
                      color: '#1e1b4b',
                      backgroundColor: '#faf8ff',
                    }}
                  >
                    {r.monthEndStock.toLocaleString()} แพ็ค
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={styles.totalRow}>
              <td style={styles.totalTd}>รวมทั้งหมด ({report.rows.length} รายการ)</td>
              <td style={{ ...styles.totalTd, textAlign: 'right' }}>
                {report.totals.currentStock.toLocaleString()} แพ็ค
              </td>
              <td style={{ ...styles.totalTd, textAlign: 'right', color: '#15803d' }}>
                +{report.totals.importedInMonth.toLocaleString()} แพ็ค
              </td>
              <td style={{ ...styles.totalTd, textAlign: 'right', color: '#5b21b6' }}>
                -{report.totals.exportedInMonth.toLocaleString()} แพ็ค
              </td>
              <td style={{ ...styles.totalTd, textAlign: 'right', color: '#4c1d95' }}>
                {report.totals.monthEndStock.toLocaleString()} แพ็ค
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div style={styles.formulaNote}>
        วิธีคำนวณ: ยอดคงเหลือสิ้นเดือนที่เลือก = ยอดคงเหลือปัจจุบัน − ยอดนำเข้าหลังเดือนที่เลือก + ยอดสินค้าออกหลังเดือนที่เลือก (คำนวณจากข้อมูลบิลขายและใบสั่งซื้อที่รับเข้าคลังจริงในระบบ)
      </div>
    </section>
  );
}

const styles = {
  panel: {
    backgroundColor: '#ffffff',
    padding: '22px',
    borderRadius: '16px',
    border: '1px solid #ece7fb',
    boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '12px',
  },
  title: { margin: 0, fontSize: '16px', color: '#1e1b4b' },
  subtitle: { color: '#6b6894', fontSize: '12.5px' },
  controlRow: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
  label: { fontSize: '13px', fontWeight: 600, color: '#1e1b4b' },
  select: {
    padding: '7px 10px',
    borderRadius: '8px',
    border: '1px solid #ddd6fe',
    fontSize: '13px',
    backgroundColor: '#ffffff',
    color: '#1e1b4b',
  },
  exportBtn: {
    backgroundColor: '#6d28d9',
    color: '#ffffff',
    border: 'none',
    padding: '8px 13px',
    borderRadius: '8px',
    fontSize: '12.5px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  kpiRow: {
    display: 'grid',
    gridTemplateColumns: '1.5fr 1fr 1fr 1fr',
    gap: '12px',
  },
  kpiPrimary: {
    background: 'linear-gradient(135deg, #4c1d95, #7c3aed)',
    borderRadius: '12px',
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
  },
  kpiCard: {
    backgroundColor: '#faf8ff',
    border: '1px solid #ece7fb',
    borderRadius: '12px',
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: '4px',
  },
  kpiLabel: { fontSize: '12px', color: '#6b6894' },
  kpiVal: { fontSize: '18px', color: '#1e1b4b' },
  alertBox: {
    border: '1px solid',
    borderRadius: '10px',
    padding: '12px 14px',
  },
  chipWrap: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  alertChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    border: '1px solid',
    borderRadius: '999px',
    padding: '4px 10px',
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: {
    textAlign: 'left',
    padding: '10px 12px',
    backgroundColor: '#faf8ff',
    borderBottom: '1.5px solid #ddd6fe',
    color: '#4b4876',
    fontSize: '12px',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '10px 12px',
    borderBottom: '1px solid #f1edfc',
    color: '#1e1b4b',
  },
  prodNameCell: { display: 'inline-flex', alignItems: 'center', gap: '8px' },
  skuBadge: {
    fontSize: '11px',
    fontWeight: 700,
    color: '#5b21b6',
    backgroundColor: '#f5f3ff',
    border: '1px solid #ddd6fe',
    borderRadius: '6px',
    padding: '1px 6px',
    flexShrink: 0,
  },
  statusBadge: {
    display: 'inline-block',
    fontSize: '11px',
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: '999px',
  },
  totalRow: { backgroundColor: '#f5f3ff' },
  totalTd: {
    padding: '10px 12px',
    fontWeight: 700,
    fontSize: '13px',
    color: '#1e1b4b',
    borderTop: '1.5px solid #c4b5fd',
  },
  formulaNote: {
    fontSize: '11.5px',
    color: '#6b6894',
    lineHeight: '1.5',
  },
};

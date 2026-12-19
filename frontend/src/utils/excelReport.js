function parseOrderYearMonth(rawDate) {
  if (!rawDate) {
    const now = new Date();
    return {
      year: String(now.getFullYear()),
      month: String(now.getMonth() + 1).padStart(2, '0'),
    };
  }
  const str = String(rawDate).trim();
  const isoMatch = /^(\d{4})-(\d{2})/.exec(str);
  if (isoMatch) {
    return { year: isoMatch[1], month: isoMatch[2] };
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      year: String(parsed.getFullYear()),
      month: String(parsed.getMonth() + 1).padStart(2, '0'),
    };
  }
  const now = new Date();
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, '0'),
  };
}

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

export function computeSalesComparisons(orders = [], products = []) {
  const totalOrders = orders.length;
  const totalSales = orders.reduce(
    (sum, o) => sum + (Number(o.grandTotal ?? o.totalAmount) || 0),
    0
  );
  const totalPaid = orders.reduce(
    (sum, o) => sum + (Number(o.paidSoFar) || 0),
    0
  );
  const totalRemaining = orders.reduce(
    (sum, o) => sum + (Number(o.remainingBalance) || 0),
    0
  );

  const totalStockQty = products.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
  const totalExportedQty = products.reduce((sum, p) => sum + (Number(p.exported) || 0), 0);
  const totalStockValue = products.reduce(
    (sum, p) => sum + (Number(p.stock) || 0) * (Number(p.price) || 0),
    0
  );

  // Group by YYYY-MM and YYYY
  const monthBuckets = {};
  const yearBuckets = {};

  orders.forEach((o) => {
    const { year, month } = parseOrderYearMonth(o.date);
    const ymKey = `${year}-${month}`;
    const amount = Number(o.grandTotal ?? o.totalAmount) || 0;
    const paid = Number(o.paidSoFar) || 0;
    const rem = Number(o.remainingBalance) || 0;

    if (!monthBuckets[ymKey]) {
      monthBuckets[ymKey] = {
        ymKey,
        year,
        month,
        label: `${THAI_MONTHS[month] || month} ${year}`,
        count: 0,
        total: 0,
        paid: 0,
        remaining: 0,
      };
    }
    monthBuckets[ymKey].count += 1;
    monthBuckets[ymKey].total += amount;
    monthBuckets[ymKey].paid += paid;
    monthBuckets[ymKey].remaining += rem;

    if (!yearBuckets[year]) {
      yearBuckets[year] = {
        year,
        count: 0,
        total: 0,
        paid: 0,
        remaining: 0,
      };
    }
    yearBuckets[year].count += 1;
    yearBuckets[year].total += amount;
    yearBuckets[year].paid += paid;
    yearBuckets[year].remaining += rem;
  });

  // 1. Month-over-Month (เดือนต่อเดือน)
  const sortedMonths = Object.values(monthBuckets).sort((a, b) =>
    a.ymKey.localeCompare(b.ymKey)
  );
  const monthOverMonth = sortedMonths.map((row, idx) => {
    const prev = idx > 0 ? sortedMonths[idx - 1] : null;
    const diff = prev ? row.total - prev.total : 0;
    const pct = prev && prev.total > 0 ? ((diff / prev.total) * 100).toFixed(1) : null;
    return {
      ...row,
      prevTotal: prev ? prev.total : 0,
      diff,
      pct,
    };
  });

  // 2. Year-over-Year (ปีต่อปี)
  const sortedYears = Object.values(yearBuckets).sort((a, b) =>
    a.year.localeCompare(b.year)
  );
  const yearOverYear = sortedYears.map((row, idx) => {
    const prev = idx > 0 ? sortedYears[idx - 1] : null;
    const diff = prev ? row.total - prev.total : 0;
    const pct = prev && prev.total > 0 ? ((diff / prev.total) * 100).toFixed(1) : null;
    return {
      ...row,
      prevTotal: prev ? prev.total : 0,
      diff,
      pct,
    };
  });

  // 3. Same Month Year-over-Year (เดือนต่อปี)
  const yearsList = sortedYears.map((y) => y.year);
  const latestYear = yearsList[yearsList.length - 1] || String(new Date().getFullYear());
  const prevYear =
    yearsList.length >= 2
      ? yearsList[yearsList.length - 2]
      : String(Number(latestYear) - 1);

  const activeMonths = [...new Set(sortedMonths.map((m) => m.month))].sort();
  const monthVsYear = activeMonths.map((m) => {
    const currRow = monthBuckets[`${latestYear}-${m}`];
    const prevRow = monthBuckets[`${prevYear}-${m}`];
    const thisYearTotal = currRow ? currRow.total : 0;
    const lastYearTotal = prevRow ? prevRow.total : 0;
    const diff = thisYearTotal - lastYearTotal;
    const pct =
      lastYearTotal > 0 ? ((diff / lastYearTotal) * 100).toFixed(1) : null;
    return {
      month: m,
      monthLabel: THAI_MONTHS[m] || m,
      prevYear,
      latestYear,
      lastYearTotal,
      thisYearTotal,
      diff,
      pct,
    };
  });

  return {
    summary: {
      totalOrders,
      totalSales,
      totalPaid,
      totalRemaining,
      totalStockQty,
      totalExportedQty,
      totalStockValue,
      latestYear,
      prevYear,
    },
    monthOverMonth,
    monthVsYear,
    yearOverYear,
  };
}

export function exportComprehensiveExcelReport({ products = [], orders = [] }) {
  const { summary, monthOverMonth, monthVsYear, yearOverYear } =
    computeSalesComparisons(orders, products);

  const lines = [];
  lines.push('รายงานสรุปคลังสินค้าและยอดขาย (J-Stock)');
  lines.push(`วันที่ส่งออก,${new Date().toLocaleString('th-TH')}`);
  lines.push('');

  lines.push('=== 1. สรุปยอดรวมทั้งหมด ===');
  lines.push('รายการ,จำนวน / มูลค่า');
  lines.push(`จำนวนออเดอร์ทั้งหมด,${summary.totalOrders}`);
  lines.push(`ยอดขายรวมทั้งหมด (บาท),${summary.totalSales.toFixed(2)}`);
  lines.push(`รับชำระแล้วรวม (บาท),${summary.totalPaid.toFixed(2)}`);
  lines.push(`ยอดค้างชำระรวม (บาท),${summary.totalRemaining.toFixed(2)}`);
  lines.push(`จำนวนสินค้าคงเหลือรวมในคลัง (แพ็ค),${summary.totalStockQty}`);
  lines.push(`จำนวนสินค้าส่งออกแล้วรวม (แพ็ค),${summary.totalExportedQty}`);
  lines.push(`มูลค่าสินค้าคงคลังรวม (บาท),${summary.totalStockValue.toFixed(2)}`);
  lines.push('');

  lines.push('=== 2. รายงานสินค้าคงเหลือในคลัง ===');
  lines.push('รหัสสินค้า,ชื่อสินค้า,หมวดหมู่,คงเหลือในคลัง(แพ็ค),ตัดส่งออกแล้ว(แพ็ค),ราคาต่อแพ็ค(บาท),มูลค่าคงเหลือ(บาท)');
  products.forEach((p) => {
    const val = (Number(p.stock) || 0) * (Number(p.price) || 0);
    lines.push(
      `${p.id},"${String(p.name).replace(/"/g, '""')}",${p.category},${p.stock},${p.exported},${p.price},${val.toFixed(2)}`
    );
  });
  lines.push(
    `รวมทั้งหมด,,,${summary.totalStockQty},${summary.totalExportedQty},,${summary.totalStockValue.toFixed(2)}`
  );
  lines.push('');

  lines.push('=== 3. สรุปเทียบยอดขาย เดือนต่อเดือน (Month-over-Month) ===');
  lines.push('เดือน,จำนวนบิล,ยอดขายรวม(บาท),รับชำระแล้ว(บาท),ค้างชำระ(บาท),ผลต่างจากเดือนก่อน(บาท),เปลี่ยนแปลง(%)');
  monthOverMonth.forEach((r) => {
    lines.push(
      `${r.label},${r.count},${r.total.toFixed(2)},${r.paid.toFixed(2)},${r.remaining.toFixed(2)},${r.diff.toFixed(2)},${r.pct !== null ? `${r.pct}%` : '-'}`
    );
  });
  lines.push('');

  lines.push(`=== 4. สรุปเทียบยอดขาย เดือนต่อปี (${summary.prevYear} vs ${summary.latestYear}) ===`);
  lines.push(`เดือน,ปี ${summary.prevYear}(บาท),ปี ${summary.latestYear}(บาท),ผลต่าง(บาท),เปลี่ยนแปลง(%)`);
  monthVsYear.forEach((r) => {
    lines.push(
      `${r.monthLabel},${r.lastYearTotal.toFixed(2)},${r.thisYearTotal.toFixed(2)},${r.diff.toFixed(2)},${r.pct !== null ? `${r.pct}%` : '-'}`
    );
  });
  lines.push('');

  lines.push('=== 5. สรุปเทียบยอดขาย ปีต่อปี (Year-over-Year) ===');
  lines.push('ปี,จำนวนบิล,ยอดขายรวม(บาท),รับชำระแล้ว(บาท),ค้างชำระ(บาท),ผลต่างจากปีก่อน(บาท),เปลี่ยนแปลง(%)');
  yearOverYear.forEach((r) => {
    lines.push(
      `${r.year},${r.count},${r.total.toFixed(2)},${r.paid.toFixed(2)},${r.remaining.toFixed(2)},${r.diff.toFixed(2)},${r.pct !== null ? `${r.pct}%` : '-'}`
    );
  });

  const csvContent = '\uFEFF' + lines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'JStock_Summary_Report.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

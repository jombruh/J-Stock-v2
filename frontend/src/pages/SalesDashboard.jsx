import React, { useState } from 'react';
import { initialProducts, initialCustomers } from '../data/mockData';
import { api } from '../api/client';
import DocumentTemplate from '../components/DocumentTemplate';

export default function SalesDashboard({
  user,
  onLogout,
  products: sharedProducts,
  setProducts: setSharedProducts,
  customers: sharedCustomers,
  orders: sharedOrders,
  setOrders: setSharedOrders,
  salesRecords: sharedSalesRecords,
  setSalesRecords: setSharedSalesRecords,
  restockRequests: sharedRestockRequests,
  setRestockRequests: setSharedRestockRequests,
  embedded = false,
  canManageAll = false,
  addLog,
  activeTab: controlledTab,
  onTabChange,
  dbStatus = 'offline',
  onRefreshDb,
}) {
  const [localTab, setLocalTab] = useState('create');
  const activeTab = controlledTab ?? localTab;
  const setActiveTab = onTabChange ?? setLocalTab;

  const [localProducts, setLocalProducts] = useState(initialProducts);
  const [localSalesRecords, setLocalSalesRecords] = useState([]);
  const [localRestockRequests, setLocalRestockRequests] = useState([]);

  const products = sharedProducts ?? localProducts;
  const setProducts = setSharedProducts ?? setLocalProducts;
  const customers = sharedCustomers ?? initialCustomers;
  const salesRecords = sharedSalesRecords ?? localSalesRecords;
  const setSalesRecords = setSharedSalesRecords ?? setLocalSalesRecords;
  const restockRequests = sharedRestockRequests ?? localRestockRequests;
  const setRestockRequests = setSharedRestockRequests ?? setLocalRestockRequests;

  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id || '');
  const [selectedProductId, setSelectedProductId] = useState(
    products[2]?.id || products[0]?.id || ''
  );
  const [orderQty, setOrderQty] = useState(20);

  // รูปแบบการชำระเงิน: 'full' (จ่ายครั้งเดียวปิด), 'split2' (แบ่ง 2 ครั้ง), 'split3' (แบ่ง 3 ครั้งออกบิลทีละครั้ง)
  const [paymentPlan, setPaymentPlan] = useState('full');
  const [firstPayAmount, setFirstPayAmount] = useState(0);

  const [docPreview, setDocPreview] = useState(null);

  const customer = customers.find((c) => c.id === selectedCustomerId) || customers[0];
  const product = products.find((p) => p.id === selectedProductId) || products[0];

  if (!customer || !product) {
    return (
      <div style={embedded ? styles.embeddedLayout : styles.layout}>
        {!embedded && (
          <header style={styles.navbar}>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px' }}>
                J-Stock | ระบบฝ่ายขาย (Sales & POS)
              </h2>
              <small style={{ color: '#ddd6fe' }}>
                ระบบบริหารสต็อกและออกบิล — พนักงานขาย: {user.username}
              </small>
            </div>
            <button onClick={onLogout} style={styles.logoutBtn}>
              ออกจากระบบ
            </button>
          </header>
        )}
        <main style={styles.main}>
          <section style={styles.panel}>
            <p style={{ margin: 0, color: '#6b6894' }}>
              กรุณาเพิ่มข้อมูลสินค้าและลูกค้าในระบบก่อนสร้างรายการขาย
            </p>
          </section>
        </main>
      </div>
    );
  }

  // คำนวณยอดส่งได้จริง vs ยอดของขาดที่ต้องสั่งเพิ่ม (เช่น สั่ง 20 มี 12 -> ส่งได้ 12 ขาด 8)
  const canDeliverQty = Math.min(orderQty, product.stock);
  const shortageQty = Math.max(0, orderQty - product.stock);
  const isStockEnough = orderQty <= product.stock;

  // คำนวณราคาและ VAT ตามเงื่อนไขลูกค้า
  const baseSubtotal = orderQty * product.price;
  let vatAmount = 0;
  let grandTotal = baseSubtotal;

  if (customer.vatType === 'Exclude 7%') {
    vatAmount = baseSubtotal * 0.07;
    grandTotal = baseSubtotal + vatAmount;
  } else if (customer.vatType === 'Include 7%') {
    vatAmount = baseSubtotal - baseSubtotal / 1.07;
    grandTotal = baseSubtotal;
  }

  // คำนวณยอดชำระครั้งที่ 1, ยอดคงเหลือ และจำนวนครั้งที่เหลือ
  const totalTerms = paymentPlan === 'full' ? 1 : paymentPlan === 'split2' ? 2 : 3;
  const effectiveFirstPay =
    paymentPlan === 'full'
      ? grandTotal
      : Math.min(Math.max(0, Number(firstPayAmount)), grandTotal);
  const remainingBalance = Math.max(0, grandTotal - effectiveFirstPay);
  const remainingTerms = paymentPlan === 'full' ? 0 : totalTerms - 1;

  // กดแจ้งสั่งซื้อสินค้าส่วนที่ขาดเข้าคลัง
  const handleRequestRestock = () => {
    if (shortageQty <= 0) return;
    const reqItem = {
      reqId: `REQ-${String(restockRequests.length + 1).padStart(4, '0')}`,
      productId: product.id,
      productName: product.name,
      shortageQty,
      customerName: customer.name,
      time: new Date().toLocaleTimeString('th-TH'),
      status: 'รอดำเนินการ',
    };
    setRestockRequests([reqItem, ...restockRequests]);
    addLog?.('แจ้งขอเติมสต็อก', `${product.name} (${shortageQty} แพ็ค)`);
    alert(
      `บันทึกแจ้งเตือนสั่งซื้อเพิ่มเรียบร้อย!\n• สินค้า: ${product.name}\n• จำนวนที่ขาดต้องสั่งเพิ่ม: ${shortageQty} แพ็ค`
    );
  };

  // สร้างบิลขายและออกเอกสารครั้งที่ 1
  const handleCreateOrderAndBill = async (docType) => {
    if (paymentPlan !== 'full' && effectiveFirstPay <= 0) {
      alert('กรุณาระบุจำนวนเงินที่ชำระในครั้งที่ 1');
      return;
    }

    const deliverySummaryMsg = isStockEnough
      ? `จัดส่งครบทั้ง ${canDeliverQty} แพ็ค`
      : `ส่งได้ตอนนี้ ${canDeliverQty} แพ็ค (ของขาด ${shortageQty} แพ็ค ต้องสั่งเพิ่ม)`;

    const confirmed = window.confirm(
      `ยืนยันการออก "${docType}" (${totalTerms === 1 ? 'ชำระครั้งเดียว' : `แบ่งชำระ ${totalTerms} งวด`})\n• การจัดส่ง: ${deliverySummaryMsg}\n• ยอดเรียกเก็บทั้งบิล: ฿${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}\n${docType === 'ใบเสนอราคา' ? '' : '• สถานะการชำระ: รอยืนยันรับชำระ (ยังไม่ปิดยอดจนกว่าฝ่ายบัญชีจะยืนยัน)'}\n\nต้องการดำเนินการต่อหรือไม่?`
    );
    if (!confirmed) return;

    const today = new Date().toLocaleDateString('th-TH');

    if (dbStatus === 'connected') {
      try {
        if (docType === 'ใบเสนอราคา') {
          const qtRes = await api.createQuotation({
            customerId: customer.id,
            salesUserId: user?.id || 'U502',
            subtotal: baseSubtotal,
            vatAmount,
            grandTotal,
          });
          await onRefreshDb?.();
          addLog?.('ออกใบเสนอราคา', `${qtRes.quotationNo} - ${customer.name}`);
          setDocPreview({
            docType,
            billId: qtRes.quotationNo,
            date: today,
            customer,
            product,
            orderQty,
            canDeliverQty,
            shortageQty,
            vatAmount,
            grandTotal,
            paymentPlan,
            termNumber: 1,
            totalTerms,
            amountThisBill: effectiveFirstPay,
            paidSoFar: 0,
            remainingBalance: grandTotal,
            remainingTerms: totalTerms,
          });
          return;
        }

        const soRes = await api.createSalesOrder({
          customerId: customer.id,
          productId: product.id,
          orderedQty: orderQty,
          paymentPlan,
          firstPayAmount: effectiveFirstPay,
        });
        await onRefreshDb?.();
        addLog?.('ออกใบวางบิล (รอรับชำระ)', `${soRes.orderId} / ${soRes.deliveryNo} - ${customer.name}`);
        setDocPreview({
          docType,
          billId: soRes.orderId,
          date: today,
          customer,
          product,
          orderQty,
          canDeliverQty: soRes.deliveredQty,
          shortageQty: soRes.shortageQty,
          vatAmount,
          grandTotal: soRes.grandTotal,
          paymentPlan,
          termNumber: 1,
          totalTerms,
          amountThisBill: effectiveFirstPay,
          paidSoFar: 0,
          remainingBalance: soRes.grandTotal,
          remainingTerms: totalTerms,
        });
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const newBillId = `SO-${String(salesRecords.length + 101).padStart(4, '0')}`;

    // ตัดสต็อกตามจำนวนที่ส่งได้จริง และส่งบิลเข้าคิวรอรับชำระของฝ่ายบัญชี (paidInstallments = 0)
    if (docType !== 'ใบเสนอราคา') {
      setProducts(
        products.map((p) =>
          p.id === product.id
            ? {
                ...p,
                stock: p.stock - canDeliverQty,
                exported: p.exported + canDeliverQty,
              }
            : p
        )
      );

      if (sharedOrders && setSharedOrders) {
        const roundedGrand = Math.round(grandTotal * 100) / 100;
        const newAccountOrder = {
          id: newBillId,
          date: new Date().toISOString().slice(0, 10),
          deliveryNo: `DO-${newBillId}`,
          customer: customer.name,
          vatType: customer.vatType,
          productId: product.id,
          productName: product.name,
          orderQty,
          canDeliverQty,
          shortageQty,
          totalAmount: roundedGrand,
          grandTotal: roundedGrand,
          paidSoFar: 0,
          remainingBalance: roundedGrand,
          installments: totalTerms,
          paidInstallments: 0,
          deliveryStatus: shortageQty > 0 ? 'ค้างส่งบางส่วน' : 'ส่งครบแล้ว',
          backorderQty: shortageQty,
        };
        setSharedOrders([newAccountOrder, ...sharedOrders]);
      }
    }

    const newRecord = {
      id: newBillId,
      date: today,
      docType,
      customer,
      product,
      orderQty,
      canDeliverQty,
      shortageQty,
      vatAmount,
      grandTotal,
      paymentPlan,
      totalTerms,
      currentTerm: 0,
      paidSoFar: 0,
      remainingBalance: grandTotal,
      remainingTerms: totalTerms,
    };

    setSalesRecords([newRecord, ...salesRecords]);
    addLog?.(`ออกเอกสาร${docType} (รอรับชำระ)`, `${newBillId} - ${customer.name} (฿${grandTotal.toFixed(2)})`);

    setDocPreview({
      docType,
      billId: newBillId,
      date: today,
      customer,
      product,
      orderQty,
      canDeliverQty,
      shortageQty,
      vatAmount,
      grandTotal,
      paymentPlan,
      termNumber: 1,
      totalTerms,
      amountThisBill: effectiveFirstPay,
      paidSoFar: 0,
      remainingBalance: grandTotal,
      remainingTerms: totalTerms,
    });
  };

  // กดออกบิลชำระเงินครั้งถัดไป (สำหรับกรณีแบ่ง 2 หรือ 3 ครั้ง)
  const handleIssueNextBill = async (record) => {
    if (record.remainingTerms <= 0) return;

    const nextTerm = record.currentTerm + 1;
    const isLastTerm = nextTerm === record.totalTerms;

    let payThisTime = record.remainingBalance;
    if (!isLastTerm) {
      const input = window.prompt(
        `ระบุยอดชำระสำหรับครั้งที่ ${nextTerm} จาก ${record.totalTerms} ครั้ง (ยอดคงเหลือทั้งหมด ฿${record.remainingBalance.toFixed(2)}):`,
        (record.remainingBalance / record.remainingTerms).toFixed(2)
      );
      if (input === null) return;
      payThisTime = Math.min(Math.max(1, Number(input)), record.remainingBalance);
    } else {
      const ok = window.confirm(
        `ออกบิลปิดยอดครั้งสุดท้าย (ครั้งที่ ${nextTerm}/${record.totalTerms}) จำนวน ฿${payThisTime.toLocaleString(undefined, { minimumFractionDigits: 2 })} ใช่หรือไม่?`
      );
      if (!ok) return;
    }

    const today = new Date().toLocaleDateString('th-TH');

    if (dbStatus === 'connected') {
      try {
        const res = await api.paySalesOrder(record.id, payThisTime);
        await onRefreshDb?.();
        addLog?.('ออกบิลชำระงวดถัดไป', `${record.id} (${res.receiptNo}) งวดที่ ${res.paidTerm}`);
        setDocPreview({
          docType: `ใบวางบิล (ครั้งที่ ${res.termNumber}/${res.totalTerms})`,
          billId: record.id,
          date: today,
          customer: record.customer,
          product: record.product,
          orderQty: record.orderQty,
          canDeliverQty: record.canDeliverQty,
          shortageQty: record.shortageQty,
          vatAmount: record.vatAmount || 0,
          grandTotal: record.grandTotal,
          paymentPlan: record.paymentPlan,
          termNumber: res.termNumber,
          totalTerms: res.totalTerms,
          amountThisBill: res.amount,
          paidSoFar: res.paidSoFar,
          remainingBalance: res.remainingBalance,
          remainingTerms: Math.max(0, res.totalTerms - res.termNumber),
        });
        setActiveTab('create');
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const newPaidSoFar = record.paidSoFar + payThisTime;
    const newRemainingBalance = Math.max(0, record.grandTotal - newPaidSoFar);
    const newRemainingTerms = record.totalTerms - nextTerm;

    const updatedRecords = salesRecords.map((r) =>
      r.id === record.id
        ? {
            ...r,
            currentTerm: nextTerm,
            paidSoFar: newPaidSoFar,
            remainingBalance: newRemainingBalance,
            remainingTerms: newRemainingTerms,
          }
        : r
    );
    setSalesRecords(updatedRecords);

    if (sharedOrders && setSharedOrders) {
      setSharedOrders(
        sharedOrders.map((o) =>
          o.id === record.id
            ? {
                ...o,
                paidInstallments: Math.min(o.installments, nextTerm),
                paidSoFar: newPaidSoFar,
                remainingBalance: newRemainingBalance,
              }
            : o
        )
      );
    }
    addLog?.('ออกบิลชำระงวดถัดไป', `${record.id} งวดที่ ${nextTerm}/${record.totalTerms}`);

    setDocPreview({
      docType: `ใบวางบิล (ครั้งที่ ${nextTerm}/${record.totalTerms})`,
      billId: record.id,
      date: today,
      customer: record.customer,
      product: record.product,
      orderQty: record.orderQty,
      canDeliverQty: record.canDeliverQty,
      shortageQty: record.shortageQty,
      vatAmount: record.vatAmount,
      grandTotal: record.grandTotal,
      paymentPlan: record.paymentPlan,
      termNumber: nextTerm,
      totalTerms: record.totalTerms,
      amountThisBill: payThisTime,
      paidSoFar: newPaidSoFar,
      remainingBalance: newRemainingBalance,
      remainingTerms: newRemainingTerms,
    });
    setActiveTab('create');
  };

  const handleDeleteRecord = async (rec) => {
    if (!window.confirm(`ต้องการลบบิลขาย ${rec.id} ออกจากรายการหรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deleteSalesOrder(rec.id);
        await onRefreshDb?.();
        if (docPreview?.billId === rec.id) setDocPreview(null);
        addLog?.('ลบบิลขาย', rec.id);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setSalesRecords(salesRecords.filter((r) => r.id !== rec.id));
    if (sharedOrders && setSharedOrders) {
      setSharedOrders(sharedOrders.filter((o) => o.id !== rec.id));
    }
    if (docPreview?.billId === rec.id) setDocPreview(null);
    addLog?.('ลบบิลขาย', rec.id);
  };

  return (
    <div style={embedded ? styles.embeddedLayout : styles.layout}>
      {!embedded && (
        <header style={styles.navbar}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px' }}>
              J-Stock | ระบบฝ่ายขาย (Sales & POS)
            </h2>
            <small style={{ color: '#ddd6fe' }}>
              ระบบบริหารสต็อกและออกบิล — พนักงานขาย: {user.username}
            </small>
          </div>
          <button onClick={onLogout} style={styles.logoutBtn}>
            ออกจากระบบ
          </button>
        </header>
      )}

      <main style={embedded ? styles.embeddedMain : styles.main}>
        <div className="jstock-tab-bar">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`jstock-tab-btn ${activeTab === 'create' ? 'active' : ''}`}
          >
            <span>สร้างบิลขาย & พรีวิวเอกสาร</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tracking')}
            className={`jstock-tab-btn ${activeTab === 'tracking' ? 'active' : ''}`}
          >
            <span>ติดตามส่งของ & บิลแบ่งจ่าย</span>
            {salesRecords.length > 0 && (
              <span className="jstock-tab-badge">{salesRecords.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('restock')}
            className={`jstock-tab-btn ${activeTab === 'restock' ? 'active' : ''}`}
          >
            <span>แจ้งเตือนขอเติมสต็อก</span>
            {restockRequests.length > 0 && (
              <span className="jstock-tab-badge">{restockRequests.length}</span>
            )}
          </button>
        </div>

        {activeTab === 'create' && (
          <div style={styles.grid}>
          {/* ฝั่งซ้าย: ฟอร์มเปิดรายการขาย & เช็คสต็อกส่งของ */}
          <section style={styles.panel}>
            <h3 style={styles.panelTitle}>สร้างรายการขาย & ตรวจสอบจำนวนจัดส่ง</h3>

            <div style={styles.field}>
              <label style={styles.label}>1. เลือกลูกค้า (ดึงโปรไฟล์ VAT อัตโนมัติ)</label>
              <select
                value={customer.id}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                style={styles.select}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — [เงื่อนไขภาษี: {c.vatType}]
                  </option>
                ))}
              </select>
            </div>

            <div style={styles.field}>
              <label style={styles.label}>2. เลือกสินค้า (หน่วย: แพ็ค)</label>
              <select
                value={product.id}
                onChange={(e) => setSelectedProductId(e.target.value)}
                style={styles.select}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (ในคลังมี: {p.stock} แพ็ค | ฿{p.price}/แพ็ค)
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <div style={{ ...styles.field, flex: 1 }}>
                <label style={styles.label}>3. จำนวนที่ลูกค้าสั่ง (แพ็ค)</label>
                <input
                  type="number"
                  min="1"
                  value={orderQty}
                  onChange={(e) => setOrderQty(Math.max(1, Number(e.target.value)))}
                  style={styles.input}
                />
              </div>

              <div style={{ ...styles.field, flex: 1.3 }}>
                <label style={styles.label}>4. รูปแบบการชำระเงิน</label>
                <select
                  value={paymentPlan}
                  onChange={(e) => {
                    const mode = e.target.value;
                    setPaymentPlan(mode);
                    if (mode === 'split2') setFirstPayAmount(Math.round(grandTotal * 0.5));
                    if (mode === 'split3') setFirstPayAmount(Math.round(grandTotal * 0.4));
                  }}
                  style={styles.select}
                >
                  <option value="full">จ่ายครั้งเดียวปิดยอด (1 ครั้ง)</option>
                  <option value="split2">แบ่งจ่าย 2 ครั้ง (กำหนดยอดเอง)</option>
                  <option value="split3">แบ่งจ่าย 3 ครั้ง (ออกบิลแยกทีละครั้ง)</option>
                </select>
              </div>
            </div>

            {/* กล่องแจ้งสถานะจำนวนสินค้าที่ส่งได้ vs ของขาดที่ต้องสั่งเพิ่ม */}
            <div
              style={{
                padding: '14px',
                borderRadius: '8px',
                marginTop: '8px',
                backgroundColor: isStockEnough ? '#dcfce7' : '#fef2f2',
                border: `1.5px solid ${isStockEnough ? '#86efac' : '#fca5a5'}`,
              }}
            >
              <div style={{ fontWeight: 'bold', fontSize: '14px', color: isStockEnough ? '#166534' : '#991b1b' }}>
                {isStockEnough
                  ? '✅ สินค้าในคลังมีเพียงพอ จัดส่งได้ครบตามออเดอร์'
                  : '⚠️ แจ้งเตือน: สินค้าในคลังไม่พอส่งตามจำนวนที่ลูกค้าสั่ง!'}
              </div>

              <div style={{ marginTop: '8px', fontSize: '13.5px', lineHeight: '1.7', color: '#1e1b4b' }}>
                • ลูกค้าสั่งซื้อทั้งหมด: <strong>{orderQty} แพ็ค</strong> (ในคลังมี <strong>{product.stock} แพ็ค</strong>)<br />
                • ส่งให้ลูกค้าได้ตอนนี้ทั้งหมด: <strong style={{ color: '#15803d', fontSize: '15px' }}>{canDeliverQty} แพ็ค</strong><br />
                {shortageQty > 0 ? (
                  <>
                    • สินค้าขาด / ค้างส่ง: <strong style={{ color: '#dc2626', fontSize: '15px' }}>ขาดอีก {shortageQty} แพ็ค (ต้องสั่งซื้อเพิ่มเข้าคลัง)</strong>
                  </>
                ) : (
                  <>• สินค้าขาด / ค้างส่ง: <strong>0 แพ็ค (ส่งครบ)</strong></>
                )}
              </div>

              {shortageQty > 0 && (
                <button
                  type="button"
                  onClick={handleRequestRestock}
                  style={styles.restockAlertBtn}
                >
                  + แจ้งสั่งซื้อสินค้าเพิ่มเข้าคลัง ({shortageQty} แพ็ค)
                </button>
              )}
            </div>

            {/* ช่องกรอกยอดชำระครั้งที่ 1 กรณีไม่ได้จ่ายครั้งเดียวปิด */}
            {paymentPlan !== 'full' && (
              <div style={styles.installmentInputBox}>
                <label style={styles.label}>
                  ระบุยอดชำระครั้งที่ 1 (บาท) — ไม่จำเป็นต้องเท่ากันทุกงวด:
                </label>
                <input
                  type="number"
                  min="1"
                  max={grandTotal}
                  value={firstPayAmount}
                  onChange={(e) => setFirstPayAmount(e.target.value)}
                  style={{ ...styles.input, marginTop: '6px', width: '100%', boxSizing: 'border-box' }}
                />
                <div style={{ marginTop: '6px', fontSize: '13px', color: '#4c1d95', lineHeight: '1.6' }}>
                  • ชำระครั้งแรก: <strong>฿{effectiveFirstPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> | ยอดคงเหลือ: <strong style={{ color: '#dc2626' }}>฿{remainingBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (เหลืออีก <strong>{remainingTerms} ครั้ง</strong>)
                </div>
              </div>
            )}

            {/* สรุปยอดเงินและสถานะการจ่าย */}
            <div style={styles.summaryBox}>
              <div>ประเภทภาษีลูกค้า: <strong>{customer.vatType}</strong></div>
              <div>ยอดรวมสินค้า ({orderQty} แพ็ค): ฿{baseSubtotal.toLocaleString()} | VAT 7%: ฿{vatAmount.toFixed(2)}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#5b21b6', marginTop: '4px' }}>
                ยอดสุทธิทั้งบิล: ฿{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
              <div style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed #ddd6fe' }}>
                {paymentPlan === 'full' ? (
                  <span style={{ color: '#b45309', fontWeight: 'bold' }}>
                    • แผนการชำระ: ชำระครั้งเดียว (฿{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}) — สถานะเริ่มต้น: รอยืนยันรับชำระ
                  </span>
                ) : (
                  <span style={{ color: '#b45309' }}>
                    • แผนแบ่งจ่าย {totalTerms} งวด (เรียกเก็บงวดแรก <strong>฿{effectiveFirstPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>) — <strong>รอยืนยันรับชำระจากฝ่ายบัญชี</strong>
                  </span>
                )}
              </div>
            </div>

            {/* ปุ่มออกเอกสาร (ส่วนงานฝ่ายขาย: ใบเสนอราคา & ใบวางบิล) */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '14px' }}>
              <button
                type="button"
                onClick={() => handleCreateOrderAndBill('ใบเสนอราคา')}
                style={styles.secondaryBtn}
              >
                ออกใบเสนอราคา
              </button>
              <button
                type="button"
                onClick={() => handleCreateOrderAndBill('ใบวางบิล')}
                style={styles.primaryBtn}
              >
                ออกใบวางบิล
              </button>
            </div>
          </section>

          {/* ฝั่งขวา: พรีวิวเอกสาร A4 */}
          <section style={styles.panel}>
            <h3 style={styles.panelTitle}>ตัวอย่างเอกสารฝ่ายขาย (A4)</h3>
            {docPreview ? (() => {
              const isQt = String(docPreview.docType || '').includes('ใบเสนอราคา');
              const vatType = docPreview.customer?.vatType || 'No VAT';
              const rawSubtotal = (Number(docPreview.orderQty) || 0) * (Number(docPreview.product?.price) || 0);
              const vatVal = Number(docPreview.vatAmount) || 0;
              const grandVal = Number(docPreview.grandTotal) || 0;
              const beforeVat = vatType === 'Include 7%' ? Math.max(0, grandVal - vatVal) : rawSubtotal;
              const vatLabel =
                vatType === 'Exclude 7%'
                  ? 'VAT 7% แยกนอก'
                  : vatType === 'Include 7%'
                  ? 'VAT 7% รวมใน'
                  : 'ไม่มี VAT';
              const statusText = isQt
                ? 'รอลูกค้ายืนยัน'
                : Number(docPreview.paidSoFar || 0) === 0
                ? 'รอรับชำระเงิน'
                : docPreview.remainingBalance === 0
                ? 'ชำระครบแล้ว'
                : 'ค้างชำระบางส่วน';

              return (
                <DocumentTemplate
                  docKind={isQt ? 'QT' : 'INV'}
                  docTitleTh={isQt ? 'ใบเสนอราคา' : 'ใบแจ้งหนี้ / ใบวางบิล'}
                  docTitleEn={isQt ? 'QUOTATION' : 'INVOICE / BILLING NOTE'}
                  docNo={docPreview.billId}
                  issueDate={docPreview.date}
                  refNo={!isQt && docPreview.termNumber ? `งวดที่ ${docPreview.termNumber}/${docPreview.totalTerms}` : ''}
                  status={statusText}
                  customer={{
                    name: docPreview.customer?.name,
                    address: docPreview.customer?.address,
                    taxId: docPreview.customer?.taxId,
                    phone: docPreview.customer?.phone,
                    vatType,
                  }}
                  terms={[
                    { label: 'ประเภทเอกสาร', value: docPreview.docType },
                    { label: 'เงื่อนไขภาษี', value: vatType },
                    { label: 'แผนการชำระ', value: docPreview.totalTerms === 1 ? 'ชำระครั้งเดียวเต็มจำนวน' : `แบ่งชำระ ${docPreview.totalTerms} งวด` },
                    { label: 'ผู้ออกเอกสาร', value: user?.username || 'sales' },
                  ]}
                  items={[
                    {
                      id: docPreview.product?.id,
                      code: docPreview.product?.id,
                      name: docPreview.product?.name,
                      unit: docPreview.product?.unit || 'แพ็ค',
                      qty: docPreview.orderQty,
                      unitPrice: docPreview.product?.price,
                      discount: 0,
                      amount: rawSubtotal,
                      subtext: `ส่งได้ทันที ${docPreview.canDeliverQty} แพ็ค${docPreview.shortageQty > 0 ? ` · ค้างส่ง ${docPreview.shortageQty} แพ็ค` : ''}`,
                    },
                  ]}
                  alertNote={
                    docPreview.shortageQty > 0
                      ? {
                          tone: 'danger',
                          title: 'แจ้งเตือนการจัดส่ง (สินค้าขาด)',
                          text: `จัดส่งได้ตอนนี้ ${docPreview.canDeliverQty} แพ็ค ยังขาดอีก ${docPreview.shortageQty} แพ็ค บริษัทจะดำเนินการสั่งเติมสต็อกและจัดส่งตามภายหลัง`,
                        }
                      : {
                          tone: 'success',
                          title: 'สถานะการจัดส่ง',
                          text: `มีสินค้าพร้อมจัดส่งครบทั้ง ${docPreview.canDeliverQty} แพ็ค`,
                        }
                  }
                  pricing={{
                    subtotal: rawSubtotal,
                    discount: 0,
                    beforeVat,
                    vatAmount: vatVal,
                    vatLabel,
                    grandTotal: grandVal,
                  }}
                  paymentSummary={[
                    {
                      label:
                        Number(docPreview.paidSoFar || 0) === 0
                          ? `ยอดเรียกเก็บตามใบวางบิล (งวดที่ ${docPreview.termNumber}/${docPreview.totalTerms}):`
                          : `ยอดชำระแล้ว (${docPreview.termNumber}/${docPreview.totalTerms} งวด):`,
                      value:
                        Number(docPreview.paidSoFar || 0) === 0
                          ? `฿${Number(docPreview.amountThisBill || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} (รอยืนยันรับชำระ)`
                          : `฿${Number(docPreview.paidSoFar || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                      color: Number(docPreview.paidSoFar || 0) === 0 ? '#b45309' : '#15803d',
                    },
                    {
                      label: 'ยอดคงเหลือค้างชำระ:',
                      value:
                        docPreview.remainingBalance === 0
                          ? '฿0.00 (ชำระครบปิดยอดแล้ว)'
                          : `฿${Number(docPreview.remainingBalance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} (เหลือ ${docPreview.remainingTerms} งวด)`,
                      color: docPreview.remainingBalance > 0 ? '#b91c1c' : '#15803d',
                    },
                  ]}
                  note={
                    isQt
                      ? 'ใบเสนอราคานี้มีอายุยืนราคา 30 วัน นับจากวันที่ออกเอกสาร'
                      : 'กรุณาตรวจสอบจำนวนสินค้าและสภาพบรรจุภัณฑ์ก่อนลงนามรับสินค้าทุกครั้ง'
                  }
                  printLabel="พิมพ์ / บันทึกเอกสารเป็น PDF (A4)"
                />
              );
            })() : (
              <div style={{ color: '#a09cc4', textAlign: 'center', padding: '70px 20px', fontSize: '14px' }}>
                กรอกจำนวนสินค้าทางซ้าย (เช่น สั่งมากกว่าสต็อกคงเหลือของสินค้า) เพื่อดูการแจ้งเตือนของขาดและพรีวิวเอกสารฝ่ายขาย
              </div>
            )}
          </section>
          </div>
        )}

        {/* แท็บแจ้งเตือนรายการขอสั่งซื้อเพิ่มเข้าคลัง */}
        {activeTab === 'restock' && (
          <section style={{ ...styles.panel, borderLeft: '4px solid #dc2626' }}>
            <h3 style={{ ...styles.panelTitle, color: '#991b1b' }}>
              รายการแจ้งเตือนสั่งซื้อสินค้าเพิ่มเข้าคลัง (ส่งต่อให้ฝ่ายจัดซื้อ/แอดมิน)
            </h3>
            {restockRequests.length === 0 ? (
              <p style={{ color: '#6b6894', fontSize: '14px', margin: 0 }}>
                ยังไม่มีรายการแจ้งเตือนสั่งซื้อสินค้าเพิ่มในรอบนี้ (หากสั่งซื้อเกินสต็อกในหน้าสร้างบิล สามารถกดแจ้งเตือนได้ทันที)
              </p>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>รหัสแจ้งเตือน</th>
                    <th style={styles.th}>สินค้าที่ขาด</th>
                    <th style={styles.th}>จำนวนที่ต้องสั่งเพิ่ม</th>
                    <th style={styles.th}>อ้างอิงลูกค้า</th>
                    <th style={styles.th}>เวลาแจ้ง</th>
                  </tr>
                </thead>
                <tbody>
                  {restockRequests.map((req) => (
                    <tr key={req.reqId}>
                      <td style={styles.td}><strong>{req.reqId}</strong></td>
                      <td style={styles.td}>{req.productName}</td>
                      <td style={{ ...styles.td, color: '#dc2626', fontWeight: 'bold' }}>
                        ต้องสั่งเพิ่ม {req.shortageQty} แพ็ค
                      </td>
                      <td style={styles.td}>{req.customerName}</td>
                      <td style={styles.td}>{req.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {/* แท็บติดตามรายการขาย การจัดส่ง และออกบิลครั้งที่ 2 / ครั้งที่ 3 */}
        {activeTab === 'tracking' && (
          <section style={styles.panel}>
          <h3 style={styles.panelTitle}>รายการติดตามการจัดส่ง (ส่งแล้ว / ของขาด) และบิลชำระเงิน</h3>
          {salesRecords.length === 0 ? (
            <p style={{ color: '#6b6894', fontSize: '14px', margin: 0 }}>
              ยังไม่มีรายการขายใหม่ในรอบนี้
            </p>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>เลขที่บิล</th>
                  <th style={styles.th}>ลูกค้า</th>
                  <th style={styles.th}>สถานะส่งของ (สั่ง / ส่งแล้ว / ขาด)</th>
                  <th style={styles.th}>ชำระแล้ว</th>
                  <th style={styles.th}>ยอดคงเหลือ</th>
                  <th style={styles.th}>งวดที่เหลือ</th>
                  <th style={styles.th}>ออกบิลถัดไป</th>
                </tr>
              </thead>
              <tbody>
                {salesRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td style={styles.td}><strong>{rec.id}</strong></td>
                    <td style={styles.td}>{rec.customer.name}</td>
                    <td style={styles.td}>
                      สั่ง {rec.orderQty} | <span style={{ color: '#15803d', fontWeight: 'bold' }}>ส่งแล้ว {rec.canDeliverQty}</span> |{' '}
                      {rec.shortageQty > 0 ? (
                        <span style={{ color: '#dc2626', fontWeight: 'bold' }}>ขาด {rec.shortageQty} (รอสั่งเพิ่ม)</span>
                      ) : (
                        <span>ครบ</span>
                      )}
                    </td>
                    <td style={{ ...styles.td, color: '#15803d', fontWeight: 'bold' }}>
                      ฿{rec.paidSoFar.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ ...styles.td, color: rec.remainingBalance > 0 ? '#dc2626' : '#6b6894', fontWeight: 'bold' }}>
                      ฿{rec.remainingBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td style={styles.td}>
                      {rec.remainingTerms === 0 ? (
                        <span style={styles.badgeDone}>ชำระครบเรียบร้อย</span>
                      ) : Number(rec.paidSoFar || 0) === 0 ? (
                        <span style={styles.badgePending}>รอรับชำระ ({rec.remainingTerms} งวด)</span>
                      ) : (
                        <span style={styles.badgePending}>ค้างชำระ (เหลือ {rec.remainingTerms} งวด)</span>
                      )}
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setDocPreview({
                              docType:
                                Number(rec.paidSoFar || 0) === 0
                                  ? `ใบวางบิล (รอรับชำระ 0/${rec.totalTerms})`
                                  : `ใบวางบิล (ชำระแล้ว ${rec.currentTerm}/${rec.totalTerms})`,
                              billId: rec.id,
                              date: rec.date || new Date().toLocaleDateString('th-TH'),
                              customer: rec.customer,
                              product: rec.product,
                              orderQty: rec.orderQty,
                              canDeliverQty: rec.canDeliverQty,
                              shortageQty: rec.shortageQty,
                              vatAmount: rec.vatAmount || 0,
                              grandTotal: rec.grandTotal,
                              paymentPlan: rec.paymentPlan,
                              termNumber: Math.max(1, rec.currentTerm),
                              totalTerms: rec.totalTerms,
                              amountThisBill:
                                Number(rec.paidSoFar || 0) === 0 ? rec.grandTotal : rec.paidSoFar,
                              paidSoFar: rec.paidSoFar,
                              remainingBalance: rec.remainingBalance,
                              remainingTerms: rec.remainingTerms,
                            });
                            setActiveTab('create');
                          }}
                          style={{ ...styles.nextBillBtn, backgroundColor: '#5b21b6' }}
                        >
                          พิมพ์ใบวางบิล
                        </button>
                        {rec.remainingTerms > 0 ? (
                          <button
                            onClick={() => handleIssueNextBill(rec)}
                            style={styles.nextBillBtn}
                          >
                            ยืนยันรับชำระงวดที่ {rec.currentTerm + 1}/{rec.totalTerms}
                          </button>
                        ) : (
                          <span style={{ color: '#16a34a', fontSize: '13px' }}>✓ เรียบร้อย</span>
                        )}
                        {canManageAll && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(rec)}
                            style={styles.deleteBtn}
                          >
                            ลบ
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </section>
        )}
      </main>
    </div>
  );
}

const styles = {
  layout: { minHeight: '100vh', backgroundColor: '#faf8ff', fontFamily: 'sans-serif' },
  embeddedLayout: { fontFamily: 'sans-serif' },
  navbar: { backgroundColor: '#4c1d95', color: '#fff', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  logoutBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '10px', cursor: 'pointer' },
  main: { maxWidth: '1200px', margin: '0 auto', padding: '24px' },
  embeddedMain: { padding: 0 },
  grid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1.25fr)', gap: '20px', alignItems: 'start' },
  panel: { backgroundColor: '#fff', padding: '22px', borderRadius: '16px', border: '1px solid #ece7fb', boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)' },
  panelTitle: { margin: '0 0 14px', fontSize: '16px', color: '#1e1b4b' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '12px' },
  label: { fontSize: '13px', fontWeight: '600', color: '#1e1b4b' },
  input: { padding: '9px', borderRadius: '10px', border: '1px solid #ddd6fe', fontSize: '14px' },
  select: { padding: '9px', borderRadius: '10px', border: '1px solid #ddd6fe', fontSize: '14px', backgroundColor: '#fff' },
  restockAlertBtn: {
    marginTop: '10px',
    backgroundColor: '#dc2626',
    color: '#fff',
    border: 'none',
    padding: '8px 12px',
    borderRadius: '10px',
    fontSize: '13px',
    fontWeight: 'bold',
    cursor: 'pointer',
    width: '100%',
  },
  installmentInputBox: { backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe', padding: '12px', borderRadius: '8px', marginTop: '10px' },
  summaryBox: { marginTop: '12px', padding: '12px', backgroundColor: '#f5f3ff', borderRadius: '8px', fontSize: '13px', lineHeight: '1.6' },
  primaryBtn: { flex: 1, backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '10px', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' },
  secondaryBtn: { flex: 1, backgroundColor: '#1e1b4b', color: '#fff', border: 'none', padding: '10px', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' },
  paper: { border: '1px solid #ddd6fe', padding: '18px', borderRadius: '6px', backgroundColor: '#fff' },
  billBreakdown: { marginTop: '12px', padding: '12px', backgroundColor: '#faf8ff', border: '1px solid #ddd6fe', borderRadius: '6px', fontSize: '13.5px' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', padding: '9px 12px', backgroundColor: '#faf8ff', borderBottom: '1px solid #ece7fb', color: '#6b6894', fontSize: '12px', fontWeight: '600', letterSpacing: '0.2px' },
  td: { padding: '9px 12px', borderBottom: '1px solid #f1edfc' },
  badgeDone: { backgroundColor: '#dcfce7', color: '#166534', padding: '3px 8px', borderRadius: '999px', fontSize: '12px' },
  badgePending: { backgroundColor: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: '999px', fontSize: '12px' },
  nextBillBtn: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' },
  deleteBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '10px', fontSize: '12px', cursor: 'pointer' },
};

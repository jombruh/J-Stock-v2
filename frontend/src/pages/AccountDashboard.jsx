import React, { useState } from 'react';
import { initialOrders, initialProducts, initialCustomers } from '../data/mockData';
import { api } from '../api/client';
import {
  computeSalesComparisons,
  exportComprehensiveExcelReport,
} from '../utils/excelReport';
import DocumentTemplate from '../components/DocumentTemplate';
import MonthlyStockSummaryPanel from '../components/MonthlyStockSummaryPanel';
import {
  loadSavedSlips,
  savePaymentSlip,
  buildDemoTransferSlip,
  buildDemoSignedCashBill,
} from '../utils/paymentSlip';

export default function AccountDashboard({
  user,
  onLogout,
  products = initialProducts,
  orders: sharedOrders,
  setOrders: setSharedOrders,
  customers: sharedCustomers,
  setCustomers: setSharedCustomers,
  purchaseOrders = [],
  embedded = false,
  canManageAll = false,
  addLog,
  activeTab: controlledTab,
  onTabChange,
  dbStatus = 'offline',
  onRefreshDb,
}) {
  const [localTab, setLocalTab] = useState('invoices');
  const activeTab = controlledTab ?? localTab;
  const setActiveTab = onTabChange ?? setLocalTab;

  const [localOrders, setLocalOrders] = useState(initialOrders);
  const [localCustomers, setLocalCustomers] = useState(initialCustomers);
  const orders = sharedOrders ?? localOrders;
  const setOrders = setSharedOrders ?? setLocalOrders;
  const customers = sharedCustomers ?? localCustomers;
  const setCustomers = setSharedCustomers ?? setLocalCustomers;

  const [receiptData, setReceiptData] = useState(null);
  const [receiptSeq, setReceiptSeq] = useState(1);

  // Modal แนบหลักฐานยืนยันรับชำระ (โอนเงิน = สลิป | เงินสด = บิลลงชื่อแล้ว) & ดูหลักฐานย้อนหลัง
  const [savedSlips, setSavedSlips] = useState(() => loadSavedSlips());
  const [confirmingOrder, setConfirmingOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('transfer'); // 'transfer' | 'cash'
  const [slipDraft, setSlipDraft] = useState(null);
  const [slipRefInput, setSlipRefInput] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [viewingSlip, setViewingSlip] = useState(null);

  // ฟอร์มเพิ่มลูกค้าด่วน (สำหรับ Owner/Admin)
  const [newCustName, setNewCustName] = useState('');
  const [newCustVat, setNewCustVat] = useState('Exclude 7%');
  const [newCustPhone, setNewCustPhone] = useState('');

  const getOrderCustomerName = (order) =>
    typeof order.customer === 'string'
      ? order.customer
      : order.customerName || order.customer?.name || '-';

  const getNextPayAmount = (order) => {
    const remaining = Number(order.remainingBalance ?? order.totalAmount) || 0;
    const remTerms = Math.max(1, (Number(order.installments) || 1) - (Number(order.paidInstallments) || 0));
    if (remTerms <= 1) return remaining;
    return Math.round((remaining / remTerms) * 100) / 100;
  };

  // เปิดหน้าต่างแนบหลักฐานก่อนยืนยันรับชำระ
  const openPaymentModal = (order) => {
    if (order.paidInstallments >= order.installments) return;
    setConfirmingOrder(order);
    setPaymentMethod('transfer');
    setSlipDraft(null);
    setSlipRefInput('');
  };

  const handleSelectPaymentMethod = (method) => {
    setPaymentMethod(method);
    setSlipDraft(null);
    setSlipRefInput('');
  };

  const handleUploadSlipFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const prefix = paymentMethod === 'cash' ? 'CASH' : 'SLIP';
      const refCode = `${prefix}-${Date.now().toString().slice(-6)}`;
      setSlipDraft({
        fileName: file.name,
        refNo: refCode,
        paymentMethod,
        methodLabel:
          paymentMethod === 'cash'
            ? 'เงินสด (แนบบิลลงชื่อแล้ว)'
            : 'โอนเงินผ่านธนาคาร',
        isDemo: false,
        uploadedAt: new Date().toLocaleString('th-TH'),
        previewUrl: typeof reader.result === 'string' ? reader.result : '',
      });
      setSlipRefInput(refCode);
    };
    reader.readAsDataURL(file);
  };

  const handleAttachDemoSlip = () => {
    if (!confirmingOrder) return;
    const payload = {
      orderId: confirmingOrder.id,
      customerName: getOrderCustomerName(confirmingOrder),
      amount: getNextPayAmount(confirmingOrder),
      termLabel: `${confirmingOrder.paidInstallments + 1} / ${confirmingOrder.installments}`,
    };
    const demo =
      paymentMethod === 'cash'
        ? buildDemoSignedCashBill(payload)
        : buildDemoTransferSlip(payload);
    setSlipDraft(demo);
    setSlipRefInput(demo.refNo);
  };

  // บันทึกรับชำระเงินรายงวด (หลังแนบสลิปแล้ว) และออกใบเสร็จรับเงิน (Receipt)
  const handleConfirmPaymentWithSlip = async () => {
    if (!confirmingOrder || !slipDraft) return;
    const order = confirmingOrder;
    const finalRef = slipRefInput.trim() || slipDraft.refNo;
    const slipToStore = {
      ...slipDraft,
      refNo: finalRef,
      termLabel: `${order.paidInstallments + 1} / ${order.installments}`,
      amount: getNextPayAmount(order),
    };

    if (dbStatus === 'connected') {
      try {
        setSubmittingPay(true);
        const res = await api.paySalesOrder(order.id);
        await onRefreshDb?.();
        const updatedSlips = savePaymentSlip(order.id, {
          ...slipToStore,
          receiptNo: res.receiptNo,
          amount: res.amount,
        });
        setSavedSlips(updatedSlips);
        setReceiptData({
          receiptNo: res.receiptNo,
          invoiceId: res.invoiceId,
          customer: res.customer,
          vatType: res.vatType,
          paidTerm: res.paidTerm,
          amount: res.amount,
          slipRef: finalRef,
          methodLabel: slipToStore.methodLabel,
          date: new Date().toLocaleDateString('th-TH'),
        });
        addLog?.(`ยืนยันรับชำระ (${slipToStore.methodLabel})`, `${res.receiptNo} (${order.id}) · อ้างอิง ${finalRef}`);
        setConfirmingOrder(null);
        setSlipDraft(null);
        return;
      } catch (err) {
        alert(err.message);
        return;
      } finally {
        setSubmittingPay(false);
      }
    }

    const installmentAmount = getNextPayAmount(order);
    const updatedOrders = orders.map((o) => {
      if (o.id !== order.id) return o;
      const nextPaidInstallments = o.paidInstallments + 1;
      const nextPaidSoFar = Math.min(
        Number(o.totalAmount) || 0,
        (Number(o.paidSoFar) || 0) + installmentAmount
      );
      const nextRemaining = Math.max(0, (Number(o.totalAmount) || 0) - nextPaidSoFar);
      return {
        ...o,
        paidInstallments: nextPaidInstallments,
        paidSoFar: nextPaidSoFar,
        remainingBalance: nextRemaining,
      };
    });
    setOrders(updatedOrders);
    const receiptNo = `RC-${String(receiptSeq + 3000).padStart(4, '0')}`;
    setReceiptSeq(receiptSeq + 1);

    const updatedSlips = savePaymentSlip(order.id, {
      ...slipToStore,
      receiptNo,
      amount: installmentAmount,
    });
    setSavedSlips(updatedSlips);

    setReceiptData({
      receiptNo,
      invoiceId: order.id,
      customer: getOrderCustomerName(order),
      vatType: order.vatType,
      paidTerm: `${order.paidInstallments + 1} / ${order.installments}`,
      amount: installmentAmount,
      slipRef: finalRef,
      methodLabel: slipToStore.methodLabel,
      date: new Date().toLocaleDateString('th-TH'),
    });
    addLog?.(`ยืนยันรับชำระ (${slipToStore.methodLabel})`, `${receiptNo} (${order.id}) · อ้างอิง ${finalRef}`);
    setConfirmingOrder(null);
    setSlipDraft(null);
  };

  const handleDeleteOrder = async (order) => {
    if (!window.confirm(`ต้องการลบบิล ${order.id} ออกจากรายการบัญชีหรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deleteSalesOrder(order.id);
        await onRefreshDb?.();
        addLog?.('ลบรายการใบแจ้งหนี้', order.id);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setOrders(orders.filter((o) => o.id !== order.id));
    addLog?.('ลบรายการใบแจ้งหนี้', order.id);
  };

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    const trimmed = newCustName.trim();
    if (!trimmed) {
      alert('กรุณากรอกชื่อลูกค้า');
      return;
    }
    if (dbStatus === 'connected') {
      try {
        const res = await api.createCustomer({
          name: trimmed,
          vatType: newCustVat,
          phone: newCustPhone.trim() || '-',
        });
        await onRefreshDb?.();
        setNewCustName('');
        setNewCustPhone('');
        addLog?.('เพิ่มลูกค้าใหม่', `${res.id}: ${trimmed}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    const nextNum =
      customers.reduce((maxNum, c) => {
        const m = /^C(\d+)$/.exec(c.id);
        return m ? Math.max(maxNum, Number(m[1])) : maxNum;
      }, customers.length) + 1;

    const newCustomer = {
      id: `C${String(nextNum).padStart(3, '0')}`,
      name: trimmed,
      vatType: newCustVat,
      phone: newCustPhone.trim() || '-',
    };
    setCustomers([...customers, newCustomer]);
    setNewCustName('');
    setNewCustPhone('');
    addLog?.('เพิ่มลูกค้าใหม่', `${newCustomer.id}: ${newCustomer.name}`);
  };

  const handleCycleVat = async (cust) => {
    const vatOrder = ['Exclude 7%', 'Include 7%', 'No VAT'];
    const nextVat = vatOrder[(vatOrder.indexOf(cust.vatType) + 1) % vatOrder.length];
    if (dbStatus === 'connected') {
      try {
        await api.updateCustomer(cust.id, {
          name: cust.name,
          vatType: nextVat,
          taxId: cust.taxId || '',
          phone: cust.phone,
        });
        await onRefreshDb?.();
        addLog?.('เปลี่ยนประเภท VAT ลูกค้า', `${cust.name} -> ${nextVat}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setCustomers(
      customers.map((c) => (c.id === cust.id ? { ...c, vatType: nextVat } : c))
    );
    addLog?.('เปลี่ยนประเภท VAT ลูกค้า', `${cust.name} -> ${nextVat}`);
  };

  // ส่งออกรายงานสรุปคลังสินค้าและยอดขายเป็นไฟล์ Excel (.csv)
  const handleExportMonthlyStockExcel = () => {
    exportComprehensiveExcelReport({ products, orders });
    addLog?.('ส่งออกรายงานสรุป Excel', `${products.length} สินค้า / ${orders.length} บิล`);
  };

  const reportData = computeSalesComparisons(orders, products);

  return (
    <div style={embedded ? styles.embeddedLayout : styles.layout}>
      {!embedded && (
        <header style={styles.navbar}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px' }}>
              J-Stock | ระบบฝ่ายบัญชีและการเงิน
            </h2>
            <small style={{ color: '#ddd6fe' }}>
              ระบบบริหารสต็อกและออกบิล — เจ้าหน้าที่บัญชี: {user.username}
            </small>
          </div>
          <button onClick={onLogout} style={styles.logoutBtn}>
            ออกจากระบบ
          </button>
        </header>
      )}

      <main style={embedded ? styles.embeddedMain : styles.main}>
        <div className="jstock-tab-bar" style={{ marginBottom: 0 }}>
          <button
            type="button"
            onClick={() => setActiveTab('invoices')}
            className={`jstock-tab-btn ${activeTab === 'invoices' ? 'active' : ''}`}
          >
            <span>ใบวางบิล & ออกใบเสร็จรับเงิน</span>
            <span className="jstock-tab-badge">{orders.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vat')}
            className={`jstock-tab-btn ${activeTab === 'vat' ? 'active' : ''}`}
          >
            <span>โปรไฟล์ภาษีลูกค้า (VAT)</span>
            <span className="jstock-tab-badge">{customers.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`jstock-tab-btn ${activeTab === 'report' ? 'active' : ''}`}
          >
            <span>รายงานสต็อกประจำเดือน (Excel)</span>
          </button>
        </div>

        {/* แท็บ 1: ใบแจ้งหนี้ & ออกใบเสร็จรับเงิน */}
        {activeTab === 'invoices' && (
          <div style={styles.grid}>
            <section style={styles.panel}>
              <h3 style={styles.panelTitle}>รายการใบวางบิล & ติดตามการแบ่งงวดชำระ</h3>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>เลขที่บิล</th>
                    <th style={styles.th}>ลูกค้า</th>
                    <th style={styles.th}>ประเภท VAT</th>
                    <th style={styles.th}>ยอดสุทธิ</th>
                    <th style={styles.th}>สถานะงวดชำระ</th>
                    <th style={styles.th}>ออกเอกสาร</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const isCompleted = order.paidInstallments >= order.installments;
                    return (
                      <tr key={order.id}>
                        <td style={styles.td}>{order.id}</td>
                        <td style={styles.td}>{typeof order.customer === 'string' ? order.customer : (order.customerName || order.customer?.name || '-')}</td>
                        <td style={styles.td}>{order.vatType}</td>
                        <td style={styles.td}>฿{order.totalAmount.toLocaleString()}</td>
                        <td style={styles.td}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: '999px',
                              fontSize: '12px',
                              backgroundColor: isCompleted
                                ? '#dcfce7'
                                : order.paidInstallments === 0
                                ? '#fef3c7'
                                : '#fee2e2',
                              color: isCompleted
                                ? '#166534'
                                : order.paidInstallments === 0
                                ? '#92400e'
                                : '#991b1b',
                            }}
                          >
                            {isCompleted
                              ? `ชำระครบแล้ว (${order.paidInstallments}/${order.installments} งวด)`
                              : order.paidInstallments === 0
                              ? `รอรับชำระ (0/${order.installments} งวด)`
                              : `ค้างชำระ (${order.paidInstallments}/${order.installments} งวด)`}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptData({
                                  docTitle: 'ใบวางบิล (BILLING NOTE)',
                                  receiptNo: order.id,
                                  invoiceId: order.id,
                                  customer:
                                    typeof order.customer === 'string'
                                      ? order.customer
                                      : order.customerName || order.customer?.name || '-',
                                  vatType: order.vatType,
                                  paidTerm: `${order.paidInstallments} / ${order.installments}`,
                                  amount: Number(order.remainingBalance ?? order.totalAmount) || 0,
                                  date: new Date().toLocaleDateString('th-TH'),
                                })
                              }
                              style={{ ...styles.payBtn, backgroundColor: '#1e1b4b' }}
                            >
                              พิมพ์ใบวางบิล
                            </button>
                            {!isCompleted ? (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(order)}
                                style={styles.payBtn}
                              >
                                แนบหลักฐาน & ยืนยันชำระ
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setReceiptData({
                                    docTitle: 'ใบเสร็จรับเงิน (RECEIPT)',
                                    receiptNo: `RC-${order.id.slice(-4)}`,
                                    invoiceId: order.id,
                                    customer: getOrderCustomerName(order),
                                    vatType: order.vatType,
                                    paidTerm: `${order.paidInstallments} / ${order.installments}`,
                                    amount: Number(order.totalAmount) || 0,
                                    slipRef: savedSlips[order.id]?.[0]?.refNo || '',
                                    methodLabel: savedSlips[order.id]?.[0]?.methodLabel || '',
                                    date: new Date().toLocaleDateString('th-TH'),
                                  })
                                }
                                style={{ ...styles.payBtn, backgroundColor: '#059669' }}
                              >
                                พิมพ์ใบเสร็จ
                              </button>
                            )}
                            {savedSlips[order.id]?.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingSlip({
                                    orderId: order.id,
                                    customer: getOrderCustomerName(order),
                                    slip: savedSlips[order.id][0],
                                  })
                                }
                                style={styles.slipViewBtn}
                              >
                                {savedSlips[order.id][0]?.paymentMethod === 'cash'
                                  ? `ดูบิลเงินสด (${savedSlips[order.id].length})`
                                  : `ดูสลิป (${savedSlips[order.id].length})`}
                              </button>
                            )}
                            {canManageAll && (
                              <button
                                type="button"
                                onClick={() => handleDeleteOrder(order)}
                                style={styles.deleteBtn}
                              >
                                ลบ
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            {/* พรีวิวใบวางบิล / ใบเสร็จรับเงิน (A4 PDF) */}
            <section style={styles.panel}>
              <h3 style={styles.panelTitle}>ตัวอย่างเอกสารบัญชี (A4)</h3>
              {receiptData ? (() => {
                const isInvoice = String(receiptData.docTitle || '').includes('ใบวางบิล');
                const matchedOrder = orders.find((o) => o.id === receiptData.invoiceId);
                const matchedCust = customers.find((c) => c.name === receiptData.customer);
                const amountVal = Number(receiptData.amount) || 0;
                const vatType = receiptData.vatType || matchedCust?.vatType || 'No VAT';

                let beforeVat = amountVal;
                let vatAmount = 0;
                let vatLabel = 'ไม่มี VAT';
                if (vatType === 'Exclude 7%') {
                  beforeVat = Number((amountVal / 1.07).toFixed(2));
                  vatAmount = Number((amountVal - beforeVat).toFixed(2));
                  vatLabel = 'VAT 7% แยกนอก';
                } else if (vatType === 'Include 7%') {
                  beforeVat = Number((amountVal / 1.07).toFixed(2));
                  vatAmount = Number((amountVal - beforeVat).toFixed(2));
                  vatLabel = 'VAT 7% รวมใน';
                }

                const qty = matchedOrder?.orderQty ?? 1;
                const itemPrice = qty > 0 ? beforeVat / qty : beforeVat;

                return (
                  <DocumentTemplate
                    docKind={isInvoice ? 'INV' : 'RC'}
                    docTitleTh={isInvoice ? 'ใบแจ้งหนี้ / ใบวางบิล' : 'ใบเสร็จรับเงิน'}
                    docTitleEn={isInvoice ? 'INVOICE / BILLING NOTE' : 'RECEIPT'}
                    docNo={receiptData.receiptNo}
                    issueDate={receiptData.date}
                    refNo={receiptData.invoiceId}
                    status={isInvoice ? (amountVal === 0 ? 'ชำระครบแล้ว' : 'รอชำระเงิน') : 'รับชำระแล้ว'}
                    customer={{
                      name: receiptData.customer,
                      address: matchedCust?.address,
                      taxId: matchedCust?.taxId,
                      phone: matchedCust?.phone,
                      vatType,
                    }}
                    terms={[
                      { label: 'อ้างอิงบิล', value: receiptData.invoiceId },
                      { label: 'งวดที่ชำระ', value: `งวดที่ ${receiptData.paidTerm}` },
                      { label: 'เงื่อนไขภาษี', value: vatType },
                      { label: 'ผู้ออกเอกสาร', value: user?.username || 'account' },
                    ]}
                    items={[
                      {
                        id: matchedOrder?.productId || receiptData.invoiceId,
                        code: matchedOrder?.productId || '',
                        name:
                          matchedOrder?.productName ||
                          matchedOrder?.product?.name ||
                          `ชำระตามใบวางบิลเลขที่ ${receiptData.invoiceId} (งวดที่ ${receiptData.paidTerm})`,
                        unit: matchedOrder?.unit || 'แพ็ค',
                        qty: matchedOrder?.orderQty ?? '',
                        unitPrice: matchedOrder?.orderQty ? itemPrice : null,
                        discount: 0,
                        amount: amountVal,
                        subtext: `อ้างอิงงวดชำระ: ${receiptData.paidTerm}`,
                      },
                    ]}
                    pricing={{
                      subtotal: beforeVat,
                      discount: 0,
                      beforeVat,
                      vatAmount,
                      vatLabel,
                      grandTotal: amountVal,
                    }}
                    paymentSummary={
                      matchedOrder
                        ? [
                            {
                              label: 'มูลค่าออเดอร์รวมทั้งบิล:',
                              value: `฿${Number(matchedOrder.grandTotal ?? matchedOrder.totalAmount ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                            },
                            {
                              label: 'ยอดคงเหลือค้างชำระ:',
                              value: `฿${Number(matchedOrder.remainingBalance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                              color: Number(matchedOrder.remainingBalance ?? 0) > 0 ? '#b91c1c' : '#15803d',
                            },
                          ]
                        : null
                    }
                    note={
                      isInvoice
                        ? 'กรุณาชำระเงินตามกำหนดเวลาและส่งหลักฐานการชำระเงินให้กับฝ่ายบัญชี'
                        : receiptData.slipRef
                        ? `ได้รับชำระเงินเรียบร้อยแล้ว (${receiptData.methodLabel || 'โอนเงินผ่านธนาคาร'} · อ้างอิง: ${receiptData.slipRef})`
                        : 'ใบเสร็จรับเงินฉบับนี้จะสมบูรณ์ต่อเมื่อบริษัทได้รับเงินเรียบร้อยแล้ว'
                    }
                    printLabel="พิมพ์ / บันทึกเอกสารเป็น PDF (A4)"
                  />
                );
              })() : (
                <div style={{ color: '#a09cc4', textAlign: 'center', padding: '60px 20px' }}>
                  กดปุ่ม "พิมพ์ใบวางบิล" หรือ "รับชำระ & ออกใบเสร็จ" ในตารางด้านซ้ายเพื่อสร้างเอกสาร PDF
                </div>
              )}
            </section>
          </div>
        )}

        {/* แท็บ 2: ฐานข้อมูลโปรไฟล์ภาษีลูกค้า */}
        {activeTab === 'vat' && (
          <section style={styles.panel}>
            <h3 style={styles.panelTitle}>
              ฐานข้อมูลโปรไฟล์ภาษีลูกค้า (Customer VAT Profile)
            </h3>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>รหัส</th>
                  <th style={styles.th}>ชื่อลูกค้า</th>
                  <th style={styles.th}>เงื่อนไข VAT</th>
                  <th style={styles.th}>เบอร์ติดต่อ</th>
                  {canManageAll && <th style={styles.th}>จัดการ</th>}
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td style={styles.td}>{c.id}</td>
                    <td style={styles.td}>{c.name}</td>
                    <td style={{ ...styles.td, fontWeight: 'bold', color: '#6d28d9' }}>{c.vatType}</td>
                    <td style={styles.td}>{c.phone}</td>
                    {canManageAll && (
                      <td style={styles.td}>
                        <button
                          type="button"
                          onClick={() => handleCycleVat(c)}
                          style={styles.vatToggleBtn}
                        >
                          สลับ VAT
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {canManageAll && (
              <form onSubmit={handleAddCustomer} style={styles.addCustForm}>
                <input
                  type="text"
                  placeholder="ชื่อลูกค้าใหม่..."
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  style={{ ...styles.input, flex: 1.5 }}
                />
                <select
                  value={newCustVat}
                  onChange={(e) => setNewCustVat(e.target.value)}
                  style={styles.input}
                >
                  <option value="Exclude 7%">Exclude 7%</option>
                  <option value="Include 7%">Include 7%</option>
                  <option value="No VAT">No VAT</option>
                </select>
                <input
                  type="text"
                  placeholder="เบอร์โทร..."
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  style={{ ...styles.input, flex: 1 }}
                />
                <button type="submit" style={styles.excelBtn}>
                  + เพิ่มลูกค้า
                </button>
              </form>
            )}
          </section>
        )}

        {/* แท็บ 3: รายงานสต็อกสินค้าและสรุปยอดขายเทียบ เดือนต่อเดือน / เดือนต่อปี / ปีต่อปี */}
        {activeTab === 'report' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <MonthlyStockSummaryPanel
              products={products}
              orders={orders}
              purchaseOrders={purchaseOrders}
              addLog={addLog}
            />

            <section style={styles.panel}>
              <div style={styles.topBarInline}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px' }}>
                    รายงานสรุปคลังสินค้าและยอดขาย (ส่งออก Excel)
                  </h3>
                  <small style={{ color: '#6b6894' }}>
                    สรุปจำนวนคงเหลือในคลัง, สรุปยอดขาย, เทียบเดือนต่อเดือน, เดือนต่อปี และปีต่อปี
                  </small>
                </div>
                <button onClick={handleExportMonthlyStockExcel} style={styles.excelBtn}>
                  ดาวน์โหลดรายงานสรุป Excel (.csv)
                </button>
              </div>

              <div style={styles.kpiStrip}>
                <div style={styles.kpiMini}>
                  <span style={{ fontSize: '12px', color: '#6b6894' }}>ในคลังคงเหลือรวม</span>
                  <strong style={{ fontSize: '18px', color: '#1e1b4b' }}>
                    {reportData.summary.totalStockQty.toLocaleString()} แพ็ค
                  </strong>
                  <small style={{ color: '#5b21b6' }}>
                    มูลค่า ฿{reportData.summary.totalStockValue.toLocaleString()}
                  </small>
                </div>
                <div style={styles.kpiMini}>
                  <span style={{ fontSize: '12px', color: '#6b6894' }}>ยอดขายรวม ({reportData.summary.totalOrders} บิล)</span>
                  <strong style={{ fontSize: '18px', color: '#1e1b4b' }}>
                    ฿{reportData.summary.totalSales.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
                <div style={styles.kpiMini}>
                  <span style={{ fontSize: '12px', color: '#6b6894' }}>รับชำระแล้วรวม</span>
                  <strong style={{ fontSize: '18px', color: '#16a34a' }}>
                    ฿{reportData.summary.totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
                <div style={styles.kpiMini}>
                  <span style={{ fontSize: '12px', color: '#6b6894' }}>ยอดค้างชำระรวม</span>
                  <strong style={{ fontSize: '18px', color: '#dc2626' }}>
                    ฿{reportData.summary.totalRemaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              </div>

              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>รหัส</th>
                    <th style={styles.th}>ชื่อสินค้า</th>
                    <th style={styles.th}>หมวดหมู่</th>
                    <th style={styles.th}>คงเหลือในคลัง (แพ็ค)</th>
                    <th style={styles.th}>ตัดส่งออกแล้ว</th>
                    <th style={styles.th}>ราคา/แพ็ค</th>
                    <th style={styles.th}>มูลค่าคงเหลือ</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td style={styles.td}><strong>{p.id}</strong></td>
                      <td style={styles.td}>{p.name}</td>
                      <td style={styles.td}>{p.category}</td>
                      <td style={{ ...styles.td, fontWeight: 'bold' }}>{p.stock}</td>
                      <td style={styles.td}>{p.exported}</td>
                      <td style={styles.td}>฿{p.price}</td>
                      <td style={styles.td}>฿{(p.stock * p.price).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section style={styles.panel}>
              <h3 style={styles.panelTitle}>สรุปเทียบเดือนต่อเดือน (Month-over-Month)</h3>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>เดือน</th>
                    <th style={styles.th}>จำนวนบิล</th>
                    <th style={styles.th}>ยอดขายรวม</th>
                    <th style={styles.th}>รับชำระแล้ว</th>
                    <th style={styles.th}>ค้างชำระ</th>
                    <th style={styles.th}>เทียบเดือนก่อน</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.monthOverMonth.map((r) => (
                    <tr key={r.ymKey}>
                      <td style={styles.td}><strong>{r.label}</strong></td>
                      <td style={styles.td}>{r.count}</td>
                      <td style={styles.td}>฿{r.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td style={{ ...styles.td, color: '#16a34a' }}>฿{r.paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td style={{ ...styles.td, color: r.remaining > 0 ? '#dc2626' : '#6b6894' }}>฿{r.remaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td style={{ ...styles.td, fontWeight: 'bold', color: r.diff >= 0 ? '#16a34a' : '#dc2626' }}>
                        {r.pct === null ? '-' : `${r.diff >= 0 ? '+' : ''}฿${r.diff.toLocaleString()} (${r.pct}%)`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <div style={styles.twoCol}>
              <section style={styles.panel}>
                <h3 style={styles.panelTitle}>
                  สรุปเทียบเดือนต่อปี ({reportData.summary.prevYear} vs {reportData.summary.latestYear})
                </h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>เดือน</th>
                      <th style={styles.th}>ปี {reportData.summary.prevYear}</th>
                      <th style={styles.th}>ปี {reportData.summary.latestYear}</th>
                      <th style={styles.th}>ผลต่าง</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.monthVsYear.map((r) => (
                      <tr key={r.month}>
                        <td style={styles.td}><strong>{r.monthLabel}</strong></td>
                        <td style={styles.td}>฿{r.lastYearTotal.toLocaleString()}</td>
                        <td style={styles.td}>฿{r.thisYearTotal.toLocaleString()}</td>
                        <td style={{ ...styles.td, fontWeight: 'bold', color: r.diff >= 0 ? '#16a34a' : '#dc2626' }}>
                          {r.diff >= 0 ? '+' : ''}฿{r.diff.toLocaleString()} {r.pct !== null ? `(${r.pct}%)` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section style={styles.panel}>
                <h3 style={styles.panelTitle}>สรุปเทียบปีต่อปี (Year-over-Year)</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>ปี</th>
                      <th style={styles.th}>จำนวนบิล</th>
                      <th style={styles.th}>ยอดขายรวม</th>
                      <th style={styles.th}>เทียบปีก่อน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.yearOverYear.map((r) => (
                      <tr key={r.year}>
                        <td style={styles.td}><strong>{r.year}</strong></td>
                        <td style={styles.td}>{r.count}</td>
                        <td style={styles.td}>฿{r.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td style={{ ...styles.td, fontWeight: 'bold', color: r.diff >= 0 ? '#16a34a' : '#dc2626' }}>
                          {r.pct === null ? '-' : `${r.diff >= 0 ? '+' : ''}฿${r.diff.toLocaleString()} (${r.pct}%)`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: เลือกวิธีชำระ & แนบหลักฐาน (โอนเงิน = สลิป | เงินสด = บิลลงชื่อแล้ว) */}
      {confirmingOrder && (
        <div
          className="jstock-no-print"
          style={styles.modalBackdrop}
          onClick={() => !submittingPay && setConfirmingOrder(null)}
        >
          <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', color: '#1e1b4b' }}>
                  ยืนยันรับชำระเงิน & แนบหลักฐาน
                </h3>
                <small style={{ color: '#6b6894' }}>
                  บิล {confirmingOrder.id} · {getOrderCustomerName(confirmingOrder)}
                </small>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingOrder(null)}
                style={styles.modalCloseX}
                aria-label="ปิด"
              >
                ×
              </button>
            </div>

            <div style={styles.modalSummary}>
              <div>
                <span>งวดที่รับชำระ: </span>
                <strong>
                  งวดที่ {confirmingOrder.paidInstallments + 1} / {confirmingOrder.installments}
                </strong>
              </div>
              <div>
                <span>ยอดรับชำระครั้งนี้: </span>
                <strong style={{ color: '#059669', fontSize: '16px' }}>
                  ฿{getNextPayAmount(confirmingOrder).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </strong>
              </div>
            </div>

            {/* ตัวเลือกช่องทางการชำระเงิน */}
            <div style={styles.methodTabs}>
              <button
                type="button"
                onClick={() => handleSelectPaymentMethod('transfer')}
                style={{
                  ...styles.methodTabBtn,
                  ...(paymentMethod === 'transfer' ? styles.methodTabActive : {}),
                }}
              >
                โอนเงิน (แนบสลิป)
              </button>
              <button
                type="button"
                onClick={() => handleSelectPaymentMethod('cash')}
                style={{
                  ...styles.methodTabBtn,
                  ...(paymentMethod === 'cash' ? styles.methodTabActive : {}),
                }}
              >
                เงินสด (แนบบิลลงชื่อแล้ว)
              </button>
            </div>

            {/* ปุ่มแนบไฟล์จริง หรือ ปุ่มจำลอง (Demo) ตามช่องทางที่เลือก */}
            <div style={styles.slipActionRow}>
              <label style={styles.uploadBtn}>
                <span>
                  {paymentMethod === 'cash'
                    ? 'อัปโหลดรูปบิลที่ลงชื่อแล้ว'
                    : 'อัปโหลดรูปสลิปโอนเงิน'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleUploadSlipFile}
                  style={{ display: 'none' }}
                />
              </label>
              <button
                type="button"
                onClick={handleAttachDemoSlip}
                style={styles.demoSlipBtn}
              >
                {paymentMethod === 'cash'
                  ? '+ จำลองแนบบิลลงชื่อแล้ว (Demo)'
                  : '+ จำลองแนบสลิปโอนแล้ว (Demo)'}
              </button>
            </div>

            {slipDraft ? (
              <div style={styles.slipPreviewBox}>
                <div style={styles.slipFileMeta}>
                  <span style={{ color: '#166534', fontWeight: 700 }}>
                    ✓ แนบหลักฐานแล้ว ({slipDraft.methodLabel}): {slipDraft.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSlipDraft(null);
                      setSlipRefInput('');
                    }}
                    style={styles.clearSlipBtn}
                  >
                    ลบไฟล์
                  </button>
                </div>
                {slipDraft.previewUrl && slipDraft.previewUrl.startsWith('data:image/') ? (
                  <img
                    src={slipDraft.previewUrl}
                    alt={
                      paymentMethod === 'cash'
                        ? 'ตัวอย่างบิลเงินสดที่ลงชื่อแล้ว'
                        : 'ตัวอย่างสลิปการโอนเงิน'
                    }
                    style={styles.slipImage}
                  />
                ) : (
                  <div style={{ fontSize: '12.5px', color: '#4b4876', padding: '8px 0' }}>
                    ไฟล์เอกสารแนบพร้อมบันทึก ({slipDraft.fileName})
                  </div>
                )}
                <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#1e1b4b' }}>
                    {paymentMethod === 'cash'
                      ? 'เลขอ้างอิงบิลเงินสด / ผู้รับเงิน'
                      : 'เลขอ้างอิงสลิป / หมายเหตุการโอน'}
                  </label>
                  <input
                    type="text"
                    value={slipRefInput}
                    onChange={(e) => setSlipRefInput(e.target.value)}
                    placeholder={
                      paymentMethod === 'cash' ? 'เช่น CASH-261220-1234' : 'เช่น SLIP-261220-1234'
                    }
                    style={styles.input}
                  />
                </div>
              </div>
            ) : (
              <div style={styles.slipEmptyBox}>
                {paymentMethod === 'cash' ? (
                  <>
                    ลูกค้าชำระด้วย<strong>เงินสด</strong> — กรุณาอัปโหลดรูปบิลที่ลูกค้าและผู้รับเงินลงชื่อแล้ว หรือกดปุ่ม{' '}
                    <strong>“+ จำลองแนบบิลลงชื่อแล้ว (Demo)”</strong>
                  </>
                ) : (
                  <>
                    ลูกค้าชำระด้วย<strong>โอนเงิน</strong> — กรุณาอัปโหลดรูปสลิปโอนเงิน (ไม่ต้องแนบบิล) หรือกดปุ่ม{' '}
                    <strong>“+ จำลองแนบสลิปโอนแล้ว (Demo)”</strong>
                  </>
                )}
              </div>
            )}

            <div style={styles.modalFooter}>
              <button
                type="button"
                onClick={() => setConfirmingOrder(null)}
                style={styles.cancelModalBtn}
                disabled={submittingPay}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmPaymentWithSlip}
                disabled={!slipDraft || submittingPay}
                style={{
                  ...styles.confirmPayBtn,
                  opacity: !slipDraft || submittingPay ? 0.5 : 1,
                  cursor: !slipDraft || submittingPay ? 'not-allowed' : 'pointer',
                }}
              >
                {submittingPay ? 'กำลังบันทึก...' : 'ยืนยันรับชำระ & ออกใบเสร็จ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ดูหลักฐานสลิปที่แนบไว้ย้อนหลัง */}
      {viewingSlip && (
        <div
          className="jstock-no-print"
          style={styles.modalBackdrop}
          onClick={() => setViewingSlip(null)}
        >
          <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', color: '#1e1b4b' }}>
                  หลักฐานการชำระเงิน (บิล {viewingSlip.orderId})
                </h3>
                <small style={{ color: '#6b6894' }}>
                  {viewingSlip.customer} · {viewingSlip.slip.methodLabel || 'โอนเงินผ่านธนาคาร'} · อ้างอิง {viewingSlip.slip.refNo}
                </small>
              </div>
              <button
                type="button"
                onClick={() => setViewingSlip(null)}
                style={styles.modalCloseX}
                aria-label="ปิด"
              >
                ×
              </button>
            </div>
            {viewingSlip.slip.previewUrl && viewingSlip.slip.previewUrl.startsWith('data:image/') ? (
              <img
                src={viewingSlip.slip.previewUrl}
                alt="หลักฐานสลิปการโอนเงิน"
                style={{ ...styles.slipImage, maxHeight: '380px' }}
              />
            ) : (
              <div style={styles.slipEmptyBox}>ไฟล์แนบ: {viewingSlip.slip.fileName}</div>
            )}
            <div style={{ marginTop: '12px', textAlign: 'right' }}>
              <button
                type="button"
                onClick={() => setViewingSlip(null)}
                style={styles.confirmPayBtn}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  layout: { minHeight: '100vh', backgroundColor: '#faf8ff', fontFamily: 'sans-serif' },
  embeddedLayout: { fontFamily: 'sans-serif' },
  navbar: { backgroundColor: '#4c1d95', color: '#fff', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  logoutBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '10px', cursor: 'pointer' },
  main: { maxWidth: '1200px', margin: '0 auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' },
  embeddedMain: { padding: 0, display: 'flex', flexDirection: 'column', gap: '20px' },
  topBar: { backgroundColor: '#fff', padding: '16px 20px', borderRadius: '16px', border: '1px solid #ece7fb', boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  topBarInline: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' },
  excelBtn: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' },
  grid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1.25fr)', gap: '20px', alignItems: 'start' },
  twoCol: { display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '18px' },
  kpiStrip: { display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr', gap: '14px', marginBottom: '16px' },
  kpiMini: { backgroundColor: '#faf8ff', border: '1px solid #ddd6fe', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px' },
  panel: { backgroundColor: '#fff', padding: '22px', borderRadius: '16px', border: '1px solid #ece7fb', boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)' },
  panelTitle: { margin: '0 0 14px', fontSize: '16px', color: '#1e1b4b' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', padding: '10px 12px', backgroundColor: '#faf8ff', borderBottom: '1px solid #ece7fb', color: '#6b6894', fontSize: '12px', fontWeight: '600', letterSpacing: '0.2px' },
  td: { padding: '10px 12px', borderBottom: '1px solid #f1edfc' },
  payBtn: { backgroundColor: '#5b21b6', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  deleteBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  vatToggleBtn: { backgroundColor: '#f5f3ff', color: '#5b21b6', border: '1px solid #ddd6fe', padding: '4px 8px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  addCustForm: { display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' },
  input: { padding: '8px 10px', borderRadius: '10px', border: '1px solid #ddd6fe', fontSize: '13px', backgroundColor: '#fff' },
  receiptPaper: { border: '1px solid #ddd6fe', padding: '20px', borderRadius: '6px', backgroundColor: '#fff' },
  slipViewBtn: { backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '5px 9px', borderRadius: '10px', cursor: 'pointer', fontSize: '11.5px', fontWeight: 600 },
  modalBackdrop: { position: 'fixed', inset: 0, backgroundColor: 'rgba(30, 27, 75, 0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120, padding: '16px' },
  modalCard: { backgroundColor: '#ffffff', borderRadius: '14px', padding: '22px', width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 50px rgba(30, 27, 75, 0.25)', border: '1px solid #ddd6fe' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '14px' },
  modalCloseX: { background: '#f5f3ff', border: 'none', color: '#4b4876', width: '30px', height: '30px', borderRadius: '8px', fontSize: '18px', cursor: 'pointer', lineHeight: '28px' },
  modalSummary: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', backgroundColor: '#faf8ff', border: '1px solid #ece7fb', borderRadius: '10px', padding: '10px 14px', fontSize: '13px', marginBottom: '12px' },
  methodTabs: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', backgroundColor: '#f3effd', padding: '4px', borderRadius: '10px', marginBottom: '12px' },
  methodTabBtn: { border: 'none', backgroundColor: 'transparent', color: '#6b6894', borderRadius: '8px', padding: '8px 10px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' },
  methodTabActive: { backgroundColor: '#ffffff', color: '#4c1d95', boxShadow: '0 2px 6px rgba(76, 29, 149, 0.16)' },
  slipActionRow: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' },
  uploadBtn: { flex: 1, textAlign: 'center', backgroundColor: '#ffffff', color: '#5b21b6', border: '1.5px dashed #8b5cf6', borderRadius: '10px', padding: '9px 12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' },
  demoSlipBtn: { flex: 1, backgroundColor: '#ecfdf5', color: '#065f46', border: '1px solid #6ee7b7', borderRadius: '10px', padding: '9px 12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' },
  slipPreviewBox: { backgroundColor: '#f8fafc', border: '1px solid #d1fae5', borderRadius: '10px', padding: '12px', marginBottom: '14px' },
  slipFileMeta: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', marginBottom: '8px', gap: '8px' },
  clearSlipBtn: { background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '6px', padding: '3px 8px', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' },
  slipImage: { display: 'block', width: '100%', maxHeight: '260px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' },
  slipEmptyBox: { border: '1px dashed #cbd5e1', borderRadius: '10px', padding: '20px 14px', textAlign: 'center', fontSize: '12.5px', color: '#64748b', lineHeight: '1.6', marginBottom: '14px', backgroundColor: '#faf8ff' },
  modalFooter: { display: 'flex', justifyContent: 'flex-end', gap: '8px' },
  cancelModalBtn: { backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '10px', padding: '9px 14px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' },
  confirmPayBtn: { backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '9px 16px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' },
};

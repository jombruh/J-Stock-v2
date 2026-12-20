import React, { useState } from 'react';
import {
  initialProducts,
  initialCategories,
  initialPurchaseOrders,
  initialOrders,
} from '../data/mockData';
import ProductCategoryManager from '../components/ProductCategoryManager';
import { api } from '../api/client';
import DocumentTemplate from '../components/DocumentTemplate';
import {
  NEW_SUPPLIER_OPTION,
  getSavedSuppliers,
  getLastSupplier,
  rememberSupplier,
} from '../utils/supplierStore';

const isPoReceived = (status) =>
  status === 'รับสินค้าแล้ว' || status === 'ตรวจรับเข้าคลังแล้ว';

export default function WarehouseReceiving({
  user,
  onLogout,
  products: sharedProducts,
  setProducts: setSharedProducts,
  categories: sharedCategories,
  setCategories: setSharedCategories,
  purchaseOrders: sharedPurchaseOrders,
  setPurchaseOrders: setSharedPurchaseOrders,
  orders: sharedOrders,
  restockRequests = [],
  setRestockRequests,
  embedded = false,
  canManageAll = false,
  addLog,
  activeTab: controlledTab,
  onTabChange,
  dbStatus = 'offline',
  onRefreshDb,
}) {
  const [localTab, setLocalTab] = useState('delivery');
  const activeTab = controlledTab ?? localTab;
  const setActiveTab = onTabChange ?? setLocalTab;

  const [localProducts, setLocalProducts] = useState(initialProducts);
  const [localCategories, setLocalCategories] = useState(initialCategories);
  const [localPoList, setLocalPoList] = useState(initialPurchaseOrders);

  const products = sharedProducts ?? localProducts;
  const setProducts = setSharedProducts ?? setLocalProducts;
  const categoriesList = sharedCategories ?? localCategories;
  const setCategoriesList = setSharedCategories ?? setLocalCategories;
  const poList = sharedPurchaseOrders ?? localPoList;
  const setPoList = setSharedPurchaseOrders ?? setLocalPoList;
  const ordersList = sharedOrders ?? initialOrders;

  const [selectedCategory, setSelectedCategory] = useState('ทั้งหมด');
  const [deliveryPreview, setDeliveryPreview] = useState(null);

  // State สำหรับสร้าง PO ใหม่ (จำรายชื่อซัพพลายเออร์ที่เคยใช้ไว้เลือกได้ทันที)
  const [newPoProductId, setNewPoProductId] = useState(products[0]?.id || '');
  const [savedSuppliers, setSavedSuppliers] = useState(() => getSavedSuppliers(poList));
  const [newPoSupplier, setNewPoSupplier] = useState(() => getLastSupplier(poList));
  const [customPoSupplier, setCustomPoSupplier] = useState('');
  const [newPoQty, setNewPoQty] = useState(50);

  const supplierOptions = [...new Set([...savedSuppliers, ...getSavedSuppliers(poList)])];

  // สร้าง PO ใหม่
  const handleCreatePo = async (e) => {
    e.preventDefault();
    const targetProd = products.find((p) => p.id === newPoProductId) || products[0];
    if (!targetProd) return;
    const qtyVal = Math.max(1, Number(newPoQty) || 1);
    const resolvedSupplier =
      newPoSupplier === NEW_SUPPLIER_OPTION
        ? customPoSupplier.trim()
        : newPoSupplier.trim();
    if (!resolvedSupplier) {
      alert('กรุณาระบุชื่อซัพพลายเออร์');
      return;
    }

    const updatedSuppliers = rememberSupplier(resolvedSupplier, poList);
    setSavedSuppliers(updatedSuppliers);
    setNewPoSupplier(resolvedSupplier);
    setCustomPoSupplier('');

    if (dbStatus === 'connected') {
      try {
        const res = await api.createPurchaseOrder({
          productId: targetProd.id,
          supplier: resolvedSupplier,
          orderedQty: qtyVal,
        });
        await onRefreshDb?.();
        addLog?.('สร้างใบสั่งซื้อ (PO)', `${res.poId}: ${targetProd.name} (${qtyVal} แพ็ค)`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const poNum = poList.length + 201;
    const newPo = {
      poId: `PO-2026-${String(poNum).padStart(3, '0')}`,
      supplier: resolvedSupplier,
      productId: targetProd.id,
      productName: targetProd.name,
      orderedQty: qtyVal,
      unitCost: Math.round(targetProd.price * 0.75),
      status: 'รอรับสินค้าเข้าคลัง',
    };
    setPoList([newPo, ...poList]);
    addLog?.('สร้างใบสั่งซื้อ (PO)', `${newPo.poId}: ${targetProd.name} (${newPo.orderedQty} แพ็ค)`);
  };

  // นำสินค้าจาก PO เข้าคลังโดยตรง
  const handleStockInPo = async (po) => {
    if (isPoReceived(po.status)) return;
    if (dbStatus === 'connected') {
      try {
        await api.receivePurchaseOrder(po.poId, {
          invoiceRef: `STOCK-IN-${po.poId.slice(-3)}`,
          receivedQty: po.orderedQty,
          verified: true,
        });
        await onRefreshDb?.();
        addLog?.('นำสินค้าเข้าคลัง', `${po.poId} (+${po.orderedQty} แพ็ค)`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    setPoList(
      poList.map((item) =>
        item.poId === po.poId
          ? { ...item, status: 'รับสินค้าแล้ว', receivedQty: item.orderedQty }
          : item
      )
    );
    setProducts(
      products.map((prod) =>
        prod.id === po.productId
          ? { ...prod, stock: prod.stock + Number(po.orderedQty) }
          : prod
      )
    );
    addLog?.('นำสินค้าเข้าคลัง', `${po.poId} (+${po.orderedQty} แพ็ค)`);
  };

  const handleConvertRequestToPo = async (req) => {
    if (dbStatus === 'connected') {
      try {
        const res = await api.createPurchaseOrder({
          productId: req.productId,
          supplier: 'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',
          orderedQty: req.shortageQty,
        });
        await onRefreshDb?.();
        if (setRestockRequests) {
          setRestockRequests(restockRequests.filter((r) => r.reqId !== req.reqId));
        }
        addLog?.('แปลงคำขอเติมของเป็น PO', `${req.reqId} -> ${res.poId}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const targetProd = products.find((p) => p.id === req.productId);
    const poNum = poList.length + 201;
    const newPo = {
      poId: `PO-2026-${String(poNum).padStart(3, '0')}`,
      supplier: 'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',
      productId: req.productId,
      productName: req.productName,
      orderedQty: req.shortageQty,
      unitCost: targetProd ? Math.round(targetProd.price * 0.75) : 100,
      status: 'รอรับสินค้าเข้าคลัง',
    };
    setPoList([newPo, ...poList]);
    if (setRestockRequests) {
      setRestockRequests(restockRequests.filter((r) => r.reqId !== req.reqId));
    }
    addLog?.('แปลงคำขอเติมของเป็น PO', `${req.reqId} -> ${newPo.poId}`);
  };

  const handleDeletePo = async (po) => {
    if (!window.confirm(`ต้องการยกเลิกและลบใบสั่งซื้อ ${po.poId} หรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deletePurchaseOrder(po.poId);
        await onRefreshDb?.();
        addLog?.('ลบใบสั่งซื้อ (PO)', po.poId);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setPoList(poList.filter((item) => item.poId !== po.poId));
    addLog?.('ลบใบสั่งซื้อ (PO)', po.poId);
  };

  return (
    <div style={embedded ? styles.embeddedLayout : styles.layout}>
      {!embedded && (
        <header style={styles.navbar}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px' }}>
              J-Stock | ระบบคลังสินค้าและจัดส่ง (Warehouse)
            </h2>
            <small style={{ color: '#ddd6fe' }}>
              ระบบบริหารสต็อกและออกบิล — ผู้ปฏิบัติงาน: {user?.username}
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
            onClick={() => setActiveTab('delivery')}
            className={`jstock-tab-btn ${activeTab === 'delivery' ? 'active' : ''}`}
          >
            <span>ใบส่งสินค้า (Delivery Note PDF)</span>
            <span className="jstock-tab-badge">{ordersList.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('po')}
            className={`jstock-tab-btn ${activeTab === 'po' ? 'active' : ''}`}
          >
            <span>แฟ้มใบสั่งซื้อเข้าคลัง (PO)</span>
            <span className="jstock-tab-badge">{poList.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`jstock-tab-btn ${activeTab === 'requests' ? 'active' : ''}`}
          >
            <span>คำขอเติมของจากฝ่ายขาย</span>
            {restockRequests.length > 0 && (
              <span className="jstock-tab-badge">{restockRequests.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`jstock-tab-btn ${activeTab === 'stock' ? 'active' : ''}`}
          >
            <span>สต็อกคงเหลือ & หมวดหมู่สินค้า</span>
            <span className="jstock-tab-badge">{products.length}</span>
          </button>
        </div>

        {/* แท็บ 1: ใบส่งสินค้า (Delivery Note PDF) */}
        {activeTab === 'delivery' && (
          <div style={styles.grid}>
            <section style={styles.panel}>
              <h3 style={styles.panelTitle}>รายการใบส่งสินค้า (แผนกคลังสินค้า)</h3>
              {ordersList.length === 0 ? (
                <p style={{ margin: 0, color: '#6b6894', fontSize: '13.5px' }}>
                  ยังไม่มีรายการใบส่งสินค้าในระบบ
                </p>
              ) : (
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>เลขที่ออเดอร์ / ใบส่งของ</th>
                      <th style={styles.th}>ลูกค้า</th>
                      <th style={styles.th}>สินค้า</th>
                      <th style={styles.th}>ส่งแล้ว / ขาด</th>
                      <th style={styles.th}>สถานะ</th>
                      <th style={styles.th}>พิมพ์เอกสาร</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordersList.map((ord) => {
                      const custName =
                        typeof ord.customer === 'string'
                          ? ord.customer
                          : ord.customerName || ord.customer?.name || '-';
                      return (
                        <tr key={ord.id}>
                          <td style={styles.td}>
                            <strong>{ord.deliveryNo || ord.id}</strong>
                            <div style={{ fontSize: '11.5px', color: '#6b6894' }}>{ord.id}</div>
                          </td>
                          <td style={styles.td}>{custName}</td>
                          <td style={styles.td}>{ord.productName || ord.product?.name || '-'}</td>
                          <td style={styles.td}>
                            ส่ง {ord.canDeliverQty ?? '-'} / ขาด{' '}
                            <strong style={{ color: (ord.shortageQty ?? ord.backorderQty ?? 0) > 0 ? '#dc2626' : '#16a34a' }}>
                              {ord.shortageQty ?? ord.backorderQty ?? 0}
                            </strong>
                          </td>
                          <td style={styles.td}>{ord.deliveryStatus}</td>
                          <td style={styles.td}>
                            <button
                              type="button"
                              onClick={() =>
                                setDeliveryPreview({
                                  deliveryNo: ord.deliveryNo || `DO-${ord.id}`,
                                  orderId: ord.id,
                                  date: ord.date || new Date().toLocaleDateString('th-TH'),
                                  customer: custName,
                                  productName: ord.productName || ord.product?.name || 'สินค้าตามรายการสั่งซื้อ',
                                  orderQty: ord.orderQty ?? '-',
                                  deliveredQty: ord.canDeliverQty ?? '-',
                                  shortageQty: ord.shortageQty ?? ord.backorderQty ?? 0,
                                  deliveryStatus: ord.deliveryStatus,
                                })
                              }
                              style={styles.primaryBtnSmall}
                            >
                              พิมพ์ใบส่งสินค้า
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>

            <section style={styles.panel}>
              <h3 style={styles.panelTitle}>ตัวอย่างใบส่งสินค้า (A4)</h3>
              {deliveryPreview ? (() => {
                const matchedOrder = ordersList.find((o) => o.id === deliveryPreview.orderId);
                const shortage = Number(deliveryPreview.shortageQty) || 0;

                return (
                  <DocumentTemplate
                    docKind="DO"
                    docNo={deliveryPreview.deliveryNo}
                    issueDate={deliveryPreview.date}
                    refNo={deliveryPreview.orderId}
                    status={deliveryPreview.deliveryStatus}
                    customer={{
                      name: deliveryPreview.customer,
                      address: matchedOrder?.customer?.address || '',
                      vatType: matchedOrder?.vatType || '',
                      phone: matchedOrder?.customer?.phone || '-',
                      taxId: matchedOrder?.customer?.taxId || '-',
                    }}
                    terms={[
                      { label: 'อ้างอิงออเดอร์', value: deliveryPreview.orderId },
                      { label: 'วันที่จัดส่ง', value: deliveryPreview.date },
                      { label: 'เงื่อนไขภาษี', value: matchedOrder?.vatType || '-' },
                      { label: 'ฝ่ายคลังผู้ออก', value: user?.username || 'warehouse' },
                    ]}
                    items={[
                      {
                        id: matchedOrder?.productId || deliveryPreview.orderId,
                        code: matchedOrder?.productId || '',
                        name: deliveryPreview.productName,
                        unit: matchedOrder?.unit || 'แพ็ค',
                        orderedQty: deliveryPreview.orderQty,
                        deliveredQty: deliveryPreview.deliveredQty,
                        shortageQty: shortage,
                      },
                    ]}
                    alertNote={
                      shortage > 0
                        ? {
                            tone: 'danger',
                            title: 'รายการค้างส่งบางส่วน',
                            text: `จัดส่งจริง ${deliveryPreview.deliveredQty} แพ็ค จากยอดสั่ง ${deliveryPreview.orderQty} แพ็ค ยังค้างส่งอีก ${shortage} แพ็ค`,
                          }
                        : {
                            tone: 'success',
                            title: 'การจัดส่งครบถ้วน',
                            text: `จัดส่งสินค้าครบตามคำสั่งซื้อจำนวน ${deliveryPreview.deliveredQty} แพ็ค เรียบร้อยแล้ว`,
                          }
                    }
                    note="กรุณาตรวจสอบจำนวนสินค้าและสภาพบรรจุภัณฑ์ก่อนลงนามรับสินค้าทุกครั้ง"
                    printLabel="พิมพ์ / บันทึกใบส่งสินค้าเป็น PDF (A4)"
                  />
                );
              })() : (
                <div style={{ color: '#a09cc4', textAlign: 'center', padding: '50px 20px', fontSize: '14px' }}>
                  กดปุ่ม "พิมพ์ใบส่งสินค้า" ในตารางด้านซ้ายเพื่อดูตัวอย่างและสั่งพิมพ์เป็น PDF
                </div>
              )}
            </section>
          </div>
        )}

        {/* แท็บ 2: แฟ้มใบสั่งซื้อที่รอรับเข้าคลัง */}
        {activeTab === 'po' && (
          <section style={styles.panel}>
            <h3 style={styles.panelTitle}>แฟ้มใบสั่งซื้อ (PO) & นำสินค้าเข้าคลัง</h3>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>เลขที่ PO</th>
                  <th style={styles.th}>ซัพพลายเออร์</th>
                  <th style={styles.th}>รายการสินค้า</th>
                  <th style={styles.th}>สั่งซื้อ (แพ็ค)</th>
                  <th style={styles.th}>สถานะ</th>
                  <th style={styles.th}>จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {poList.map((po) => (
                  <tr key={po.poId}>
                    <td style={styles.td}><strong>{po.poId}</strong></td>
                    <td style={styles.td}>{po.supplier}</td>
                    <td style={styles.td}>{po.productName}</td>
                    <td style={styles.td}>{po.orderedQty}</td>
                    <td style={styles.td}>
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: '999px',
                          fontSize: '12px',
                          backgroundColor: isPoReceived(po.status) ? '#dcfce7' : '#fef3c7',
                          color: isPoReceived(po.status) ? '#166534' : '#92400e',
                        }}
                      >
                        {po.status}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {!isPoReceived(po.status) && (
                          <button
                            type="button"
                            onClick={() => handleStockInPo(po)}
                            style={styles.primaryBtnSmall}
                          >
                            + นำเข้าคลัง
                          </button>
                        )}
                        {canManageAll && (
                          <button
                            type="button"
                            onClick={() => handleDeletePo(po)}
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

            {products.length > 0 && (
              <form onSubmit={handleCreatePo} style={styles.createPoForm}>
                <strong style={{ fontSize: '13px', color: '#1e1b4b' }}>สร้างใบสั่งซื้อ (PO) ใหม่:</strong>
                <select
                  value={newPoProductId}
                  onChange={(e) => setNewPoProductId(e.target.value)}
                  style={styles.select}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} — {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newPoSupplier}
                  onChange={(e) => setNewPoSupplier(e.target.value)}
                  style={styles.select}
                  title="เลือกซัพพลายเออร์ที่เคยบันทึกไว้ หรือเพิ่มชื่อใหม่"
                >
                  {supplierOptions.map((sup) => (
                    <option key={sup} value={sup}>
                      {sup}
                    </option>
                  ))}
                  <option value={NEW_SUPPLIER_OPTION}>+ เพิ่มชื่อซัพพลายเออร์ใหม่...</option>
                </select>
                {newPoSupplier === NEW_SUPPLIER_OPTION && (
                  <input
                    type="text"
                    placeholder="พิมพ์ชื่อซัพพลายเออร์ใหม่ (ระบบจะจำไว้ให้)..."
                    value={customPoSupplier}
                    onChange={(e) => setCustomPoSupplier(e.target.value)}
                    style={{ ...styles.input, minWidth: '220px' }}
                    autoFocus
                  />
                )}
                <input
                  type="number"
                  min="1"
                  value={newPoQty}
                  onChange={(e) => setNewPoQty(e.target.value)}
                  style={{ ...styles.input, width: '90px' }}
                  title="จำนวนสั่งซื้อ (แพ็ค)"
                />
                <button type="submit" style={styles.primaryBtnSmall}>
                  + เปิดใบสั่งซื้อ (PO)
                </button>
              </form>
            )}
          </section>
        )}

        {/* แท็บ 3: คำขอเติมของจากฝ่ายขาย */}
        {activeTab === 'requests' && (
          <section style={{ ...styles.panel, borderLeft: '4px solid #dc2626' }}>
            <h3 style={{ ...styles.panelTitle, color: '#991b1b' }}>
              คำขอสั่งซื้อสินค้าเพิ่มจากฝ่ายขาย ({restockRequests.length} รายการ)
            </h3>
            {restockRequests.length === 0 ? (
              <p style={{ margin: 0, color: '#6b6894', fontSize: '13.5px' }}>
                ยังไม่มีคำขอสั่งซื้อสินค้าเพิ่มจากฝ่ายขายในขณะนี้
              </p>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>รหัสแจ้งเตือน</th>
                    <th style={styles.th}>สินค้าที่ขาด</th>
                    <th style={styles.th}>จำนวนที่ขอเพิ่ม</th>
                    <th style={styles.th}>อ้างอิงลูกค้า</th>
                    <th style={styles.th}>ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody>
                  {restockRequests.map((req) => (
                    <tr key={req.reqId}>
                      <td style={styles.td}><strong>{req.reqId}</strong></td>
                      <td style={styles.td}>{req.productName}</td>
                      <td style={{ ...styles.td, color: '#dc2626', fontWeight: 'bold' }}>
                        {req.shortageQty} แพ็ค
                      </td>
                      <td style={styles.td}>{req.customerName}</td>
                      <td style={styles.td}>
                        <button
                          type="button"
                          onClick={() => handleConvertRequestToPo(req)}
                          style={styles.primaryBtnSmall}
                        >
                          + ออกใบสั่งซื้อ (PO)
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {/* แท็บ 4: ตารางสรุปสต็อกคงเหลือ & เพิ่มสินค้า/หมวดหมู่ใหม่ */}
        {activeTab === 'stock' && (
          <section style={styles.panel}>
            <div style={styles.panelHeaderRow}>
              <h3 style={{ ...styles.panelTitle, margin: 0 }}>
                ยอดสต็อกคงเหลือในคลังปัจจุบัน
              </h3>
              <div>
                <label style={{ marginRight: '8px', fontSize: '13.5px' }}>
                  กรองตามหมวดหมู่:
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  style={styles.select}
                >
                  {['ทั้งหมด', ...new Set([...categoriesList, ...products.map((p) => p.category)])].map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>รหัสสินค้า</th>
                  <th style={styles.th}>ชื่อสินค้า</th>
                  <th style={styles.th}>หมวดหมู่</th>
                  <th style={styles.th}>ราคา/แพ็ค</th>
                  <th style={styles.th}>คงเหลือในคลัง (แพ็ค)</th>
                </tr>
              </thead>
              <tbody>
                {(selectedCategory === 'ทั้งหมด'
                  ? products
                  : products.filter((p) => p.category === selectedCategory)
                ).map((p) => (
                  <tr key={p.id}>
                    <td style={styles.td}>{p.id}</td>
                    <td style={styles.td}>{p.name}</td>
                    <td style={styles.td}>{p.category}</td>
                    <td style={styles.td}>฿{p.price}</td>
                    <td style={{ ...styles.td, fontWeight: 'bold', color: p.stock > 0 ? '#16a34a' : '#dc2626' }}>
                      {p.stock} แพ็ค
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ProductCategoryManager
              products={products}
              setProducts={setProducts}
              categories={categoriesList}
              setCategories={setCategoriesList}
              accentColor="#6d28d9"
              allowDeleteCategory={canManageAll}
              dbStatus={dbStatus}
              onRefreshDb={onRefreshDb}
            />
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
  main: { maxWidth: '1200px', margin: '0 auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' },
  embeddedMain: { padding: 0, display: 'flex', flexDirection: 'column', gap: '20px' },
  grid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1.25fr)', gap: '20px', alignItems: 'start' },
  panel: { backgroundColor: '#fff', padding: '22px', borderRadius: '16px', border: '1px solid #ece7fb', boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)' },
  panelHeaderRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' },
  panelTitle: { margin: '0 0 14px', fontSize: '16px', color: '#1e1b4b' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', padding: '10px 12px', backgroundColor: '#faf8ff', borderBottom: '1px solid #ece7fb', color: '#6b6894', fontSize: '12px', fontWeight: '600', letterSpacing: '0.2px' },
  td: { padding: '10px 12px', borderBottom: '1px solid #f1edfc' },
  createPoForm: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #ddd6fe' },
  input: { padding: '9px', borderRadius: '10px', border: '1px solid #ddd6fe', fontSize: '14px' },
  select: { padding: '9px', borderRadius: '10px', border: '1px solid #ddd6fe', fontSize: '14px', backgroundColor: '#fff' },
  primaryBtn: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '11px', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer' },
  primaryBtnSmall: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '7px 12px', borderRadius: '10px', fontWeight: 'bold', fontSize: '12.5px', cursor: 'pointer' },
  deleteBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', fontSize: '12px', cursor: 'pointer' },
  paper: { border: '1px solid #ddd6fe', padding: '18px', borderRadius: '6px', backgroundColor: '#fff' },
};

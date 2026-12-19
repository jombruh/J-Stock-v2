import React, { useState } from 'react';
import { initialProducts, initialCategories } from '../data/mockData';
import ProductCategoryManager from '../components/ProductCategoryManager';
import MonthlyStockSummaryPanel from '../components/MonthlyStockSummaryPanel';
import { api } from '../api/client';
import {
  computeSalesComparisons,
  exportComprehensiveExcelReport,
} from '../utils/excelReport';

export default function OwnerDashboard({
  user,
  onLogout,
  products: sharedProducts,
  setProducts: setSharedProducts,
  categories: sharedCategories,
  setCategories: setSharedCategories,
  orders = [],
  restockRequests = [],
  purchaseOrders = [],
  embedded = false,
  canManageAll = true,
  onNavigateTab,
  addLog,
  activeTab: controlledTab,
  onTabChange,
  dbStatus = 'offline',
  onRefreshDb,
}) {
  const [localTab, setLocalTab] = useState('overview');
  const activeTab = controlledTab ?? localTab;
  const setActiveTab = onTabChange ?? setLocalTab;

  const [localProducts, setLocalProducts] = useState(initialProducts);
  const [localCategories, setLocalCategories] = useState(initialCategories);
  const products = sharedProducts ?? localProducts;
  const setProducts = setSharedProducts ?? setLocalProducts;
  const categoriesList = sharedCategories ?? localCategories;
  const setCategoriesList = setSharedCategories ?? setLocalCategories;

  const [selectedCategory, setSelectedCategory] = useState('ทั้งหมด');
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ name: '', category: '', price: 0, stock: 0 });

  const comparisons = computeSalesComparisons(orders, products);
  const totalSalesAmount = comparisons.summary.totalSales;
  const totalPaidAmount = comparisons.summary.totalPaid;
  const totalRemainingAmount = comparisons.summary.totalRemaining;
  const totalStockQty = comparisons.summary.totalStockQty;
  const outOfStockCount = products.filter((p) => p.stock === 0).length;

  // จัดอันดับสินค้าขายดี (Top Sellers)
  const topSellers = [...products].sort(
    (a, b) => b.exported * b.price - a.exported * a.price
  );

  // กรองสินค้าตามหมวดหมู่ (Intra-category / Cross-category)
  const filterCategories = [
    'ทั้งหมด',
    ...new Set([...categoriesList, ...products.map((p) => p.category)]),
  ];
  const filteredProducts =
    selectedCategory === 'ทั้งหมด'
      ? products
      : products.filter((p) => p.category === selectedCategory);

  const pendingPoCount = purchaseOrders.filter((po) => po.status !== 'รับสินค้าแล้ว').length;
  const unpaidOrdersCount = orders.filter((o) => o.paidInstallments < o.installments).length;

  // สั่งซื้อสินค้าเข้าสต็อก (ทำได้ทุกรายการ ไม่ต้องรอให้หมด)
  const handleRestock = async (item) => {
    const qtyInput = window.prompt(
      `ระบุจำนวนแพ็คที่ต้องการสั่งเติมเข้าคลังสำหรับ "${item.name}":`,
      '50'
    );
    if (qtyInput === null) return;
    const addQty = Math.max(1, Number(qtyInput) || 0);
    if (!addQty) return;

    if (dbStatus === 'connected') {
      try {
        await api.restockProduct(item.id, addQty);
        await onRefreshDb?.();
        addLog?.('เติมสต็อกสินค้า', `${item.name} (+${addQty} แพ็ค)`);
        alert(`เพิ่มสต็อก "${item.name}" จำนวน +${addQty} แพ็ค เรียบร้อยแล้ว`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    setProducts(
      products.map((p) => (p.id === item.id ? { ...p, stock: p.stock + addQty } : p))
    );
    addLog?.('เติมสต็อกสินค้า', `${item.name} (+${addQty} แพ็ค)`);
    alert(`เพิ่มสต็อก "${item.name}" จำนวน +${addQty} แพ็ค เรียบร้อยแล้ว`);
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditDraft({
      name: item.name,
      category: item.category,
      price: item.price,
      stock: item.stock,
    });
  };

  const saveEdit = async (id) => {
    const trimmedName = editDraft.name.trim();
    if (!trimmedName) {
      alert('กรุณาระบุชื่อสินค้า');
      return;
    }
    const currentItem = products.find((p) => p.id === id);
    const updatedPayload = {
      name: trimmedName,
      category: editDraft.category || currentItem?.category || 'ทั่วไป',
      price: Math.max(0, Number(editDraft.price) || 0),
      stock: Math.max(0, Number(editDraft.stock) || 0),
      exported: currentItem?.exported || 0,
    };

    if (dbStatus === 'connected') {
      try {
        await api.updateProduct(id, updatedPayload);
        await onRefreshDb?.();
        addLog?.('แก้ไขสินค้า', `${id}: ${trimmedName}`);
        setEditingId(null);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    setProducts(
      products.map((p) => (p.id === id ? { ...p, ...updatedPayload } : p))
    );
    addLog?.('แก้ไขสินค้า', `${id}: ${trimmedName}`);
    setEditingId(null);
  };

  const handleDeleteProduct = async (item) => {
    if (!window.confirm(`ต้องการลบสินค้า "${item.name}" (${item.id}) ออกจากระบบหรือไม่?`)) {
      return;
    }
    if (dbStatus === 'connected') {
      try {
        await api.deleteProduct(item.id);
        await onRefreshDb?.();
        addLog?.('ลบสินค้า', `${item.id}: ${item.name}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setProducts(products.filter((p) => p.id !== item.id));
    addLog?.('ลบสินค้า', `${item.id}: ${item.name}`);
  };

  return (
    <div style={embedded ? styles.embeddedLayout : styles.layout}>
      {!embedded && (
        <header style={styles.navbar}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px' }}>
              J-Stock | รายงานและภาพรวมร้านค้า (Admin)
            </h2>
            <small style={{ color: '#ddd6fe' }}>
              ระบบบริหารสต็อกและออกบิล — ผู้ใช้งาน: {user.username}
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
            onClick={() => setActiveTab('overview')}
            className={`jstock-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          >
            <span>ภาพรวมยอดขาย (KPI / YoY / สินค้าขายดี)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`jstock-tab-btn ${activeTab === 'inventory' ? 'active' : ''}`}
          >
            <span>คลังสินค้าคงเหลือ & จัดการสินค้า</span>
            <span className="jstock-tab-badge">{products.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportComprehensiveExcelReport({ products, orders });
              addLog?.('ส่งออกรายงานสรุป Excel', `${products.length} สินค้า / ${orders.length} บิล`);
            }}
            style={{ ...styles.quickBtnAccent, marginLeft: 'auto', backgroundColor: '#6d28d9' }}
          >
            ดาวน์โหลดรายงานสรุป Excel (.csv)
          </button>
        </div>

        {/* ทางลัดข้ามโมดูล */}
        {activeTab === 'overview' && onNavigateTab && (
          <section style={styles.quickActionBar}>
            <div style={{ fontSize: '13.5px', color: '#1e1b4b', fontWeight: '600' }}>
              ทางลัดไปยังระบบงานต่างๆ
            </div>
            <div style={styles.quickBtnGroup}>
              <button type="button" onClick={() => onNavigateTab('sales')} style={styles.quickBtn}>
                เปิดฝ่ายขาย & ออกบิล
              </button>
              <button type="button" onClick={() => onNavigateTab('account')} style={styles.quickBtn}>
                ฝ่ายบัญชี ({unpaidOrdersCount} บิลค้างชำระ)
              </button>
              <button type="button" onClick={() => onNavigateTab('warehouse')} style={styles.quickBtn}>
                คลังสินค้า ({pendingPoCount} PO รอรับ)
              </button>
              <button type="button" onClick={() => onNavigateTab('admin')} style={styles.quickBtnAccent}>
                ศูนย์จัดการทุกอย่าง ({restockRequests.length} แจ้งเติมของ)
              </button>
            </div>
          </section>
        )}

        {activeTab === 'overview' && (
          <>
            {/* KPI Cards (คำนวณจากข้อมูลจริงในฐานข้อมูล) */}
            <section style={styles.kpiGrid}>
          <div style={{ ...styles.kpiCard, backgroundColor: '#5b21b6', backgroundImage: 'linear-gradient(135deg, #5b21b6, #8b5cf6)', border: 'none' }}>
            <span style={{ ...styles.kpiLabel, color: '#ddd6fe' }}>ยอดขายรวมทั้งหมด ({orders.length} ออเดอร์)</span>
            <h3 style={{ ...styles.kpiValue, color: '#ffffff', fontSize: '30px' }}>
              ฿{totalSalesAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
            <span style={{ color: '#ede9fe', fontSize: '13px' }}>
              คำนวณจากตาราง sales_orders ในฐานข้อมูล
            </span>
          </div>

          <div style={styles.kpiCard}>
            <span style={styles.kpiLabel}>รับชำระแล้ว / ยอดค้างชำระ</span>
            <h3 style={{ ...styles.kpiValue, color: '#16a34a' }}>
              ฿{totalPaidAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
            <span style={{ color: totalRemainingAmount > 0 ? '#dc2626' : '#6b6894', fontSize: '13px' }}>
              ค้างชำระ: ฿{totalRemainingAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div style={styles.kpiCard}>
            <span style={styles.kpiLabel}>สินค้าคงเหลือรวมในคลัง</span>
            <h3 style={styles.kpiValue}>
              {totalStockQty.toLocaleString()} แพ็ค
            </h3>
            <span style={{ color: outOfStockCount > 0 ? '#dc2626' : '#16a34a', fontSize: '13px' }}>
              สินค้าหมดสต็อก: {outOfStockCount} รายการ
            </span>
          </div>
        </section>

        {/* สรุปยอดขายประจำเดือน + แจ้งเตือนสินค้าใกล้หมด + ตาราง 5 คอลัมน์ */}
        <MonthlyStockSummaryPanel
          products={products}
          orders={orders}
          purchaseOrders={purchaseOrders}
          addLog={addLog}
        />

        {/* แถว 2: สรุปเทียบเดือนต่อเดือน (จากฐานข้อมูลจริง) & Top Sellers */}
        <section style={styles.twoCol}>
          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>สรุปเทียบเดือนต่อเดือน (Month-over-Month)</h3>
            {comparisons.monthOverMonth.length === 0 ? (
              <p style={{ margin: 0, color: '#6b6894', fontSize: '13.5px' }}>
                ยังไม่มีข้อมูลออเดอร์ในฐานข้อมูล
              </p>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>เดือน</th>
                    <th style={styles.th}>บิล</th>
                    <th style={styles.th}>ยอดขายรวม</th>
                    <th style={styles.th}>เทียบเดือนก่อน</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.monthOverMonth.map((row) => (
                    <tr key={row.ymKey}>
                      <td style={styles.td}><strong>{row.label}</strong></td>
                      <td style={styles.td}>{row.count}</td>
                      <td style={styles.td}>฿{row.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td style={{ ...styles.td, color: row.diff >= 0 ? '#16a34a' : '#dc2626', fontWeight: 'bold' }}>
                        {row.pct === null ? '-' : `${row.diff >= 0 ? '+' : ''}฿${row.diff.toLocaleString()} (${row.pct}%)`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={styles.panel}>
            <h3 style={styles.panelTitle}>อันดับสินค้าขายดี (Top-Selling Products)</h3>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>อันดับ</th>
                  <th style={styles.th}>รายการสินค้า</th>
                  <th style={styles.th}>ส่งออก (แพ็ค)</th>
                  <th style={styles.th}>ยอดขายรวม</th>
                </tr>
              </thead>
              <tbody>
                {topSellers.slice(0, 4).map((item, idx) => (
                  <tr key={item.id}>
                    <td style={styles.td}>#{idx + 1}</td>
                    <td style={styles.td}>{item.name}</td>
                    <td style={styles.td}>{item.exported}</td>
                    <td style={styles.td}>
                      ฿{(item.exported * item.price).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            </section>

            {/* แถว 3: เทียบเดือนต่อปี และ ปีต่อปี */}
            <section style={styles.twoCol}>
              <div style={styles.panel}>
                <h3 style={styles.panelTitle}>
                  สรุปเทียบเดือนต่อปี ({comparisons.summary.prevYear} vs {comparisons.summary.latestYear})
                </h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>เดือน</th>
                      <th style={styles.th}>ปี {comparisons.summary.prevYear}</th>
                      <th style={styles.th}>ปี {comparisons.summary.latestYear}</th>
                      <th style={styles.th}>ผลต่าง</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisons.monthVsYear.map((r) => (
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
              </div>

              <div style={styles.panel}>
                <h3 style={styles.panelTitle}>สรุปเทียบปีต่อปี (Year-over-Year)</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>ปี</th>
                      <th style={styles.th}>บิล</th>
                      <th style={styles.th}>ยอดขายรวม</th>
                      <th style={styles.th}>เทียบปีก่อน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisons.yearOverYear.map((r) => (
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
              </div>
            </section>
          </>
        )}

        {/* แท็บ 2: ติดตามสต็อกคงเหลือ/ยอดส่งออก & เปรียบเทียบตามหมวดหมู่ */}
        {activeTab === 'inventory' && (
          <section style={styles.panel}>
          <div style={styles.panelHeaderRow}>
            <h3 style={styles.panelTitle}>
              คลังสินค้าคงเหลือ & ยอดส่งออก (หน่วย: แพ็ค)
            </h3>
            <div>
              <label style={{ marginRight: '8px', fontSize: '14px' }}>
                เปรียบเทียบตามหมวดหมู่:
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={styles.select}
              >
                {filterCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>รหัส</th>
                <th style={styles.th}>ชื่อสินค้า</th>
                <th style={styles.th}>หมวดหมู่</th>
                <th style={styles.th}>ราคา/แพ็ค</th>
                <th style={styles.th}>คงเหลือ (แพ็ค)</th>
                <th style={styles.th}>ตัดส่งออกแล้ว (แพ็ค)</th>
                <th style={styles.th}>จัดการสต็อก & ข้อมูล</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => {
                const isEditing = editingId === p.id;
                return (
                  <tr key={p.id}>
                    <td style={styles.td}>{p.id}</td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editDraft.name}
                          onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                          style={styles.inlineInput}
                        />
                      ) : (
                        p.name
                      )}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <select
                          value={editDraft.category}
                          onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                          style={styles.select}
                        >
                          {categoriesList.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      ) : (
                        p.category
                      )}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={editDraft.price}
                          onChange={(e) => setEditDraft({ ...editDraft, price: e.target.value })}
                          style={{ ...styles.inlineInput, width: '75px' }}
                        />
                      ) : (
                        `฿${p.price}`
                      )}
                    </td>
                    <td
                      style={{
                        ...styles.td,
                        fontWeight: 'bold',
                        color: p.stock === 0 ? '#dc2626' : '#1e1b4b',
                      }}
                    >
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={editDraft.stock}
                          onChange={(e) => setEditDraft({ ...editDraft, stock: e.target.value })}
                          style={{ ...styles.inlineInput, width: '75px' }}
                        />
                      ) : (
                        <>
                          {p.stock} {p.stock === 0 && '(สินค้าหมด)'}
                        </>
                      )}
                    </td>
                    <td style={styles.td}>{p.exported}</td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(p.id)}
                              style={styles.saveBtn}
                            >
                              บันทึก
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              style={styles.cancelBtn}
                            >
                              ยกเลิก
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRestock(p)}
                              style={styles.restockBtn}
                            >
                              + เติมสต็อก
                            </button>
                            {canManageAll && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startEdit(p)}
                                  style={styles.editBtn}
                                >
                                  แก้ไข
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p)}
                                  style={styles.deleteBtn}
                                >
                                  ลบ
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* ฟอร์มเพิ่มสินค้าและหมวดหมู่สินค้าใหม่ */}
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
  navbar: {
    backgroundColor: '#1e1b4b',
    color: '#fff',
    padding: '16px 24px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logoutBtn: {
    backgroundColor: '#ef4444',
    color: '#fff',
    border: 'none',
    padding: '8px 16px',
    borderRadius: '10px',
    cursor: 'pointer',
  },
  main: { maxWidth: '1200px', margin: '0 auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' },
  embeddedMain: { padding: 0, display: 'flex', flexDirection: 'column', gap: '20px' },
  quickActionBar: {
    backgroundColor: '#f5f3ff',
    border: '1px solid #ddd6fe',
    borderRadius: '10px',
    padding: '12px 16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '10px',
  },
  quickBtnGroup: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  quickBtn: {
    backgroundColor: '#fff',
    color: '#4c1d95',
    border: '1px solid #c4b5fd',
    padding: '6px 12px',
    borderRadius: '10px',
    fontSize: '12.5px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  quickBtnAccent: {
    backgroundColor: '#5b21b6',
    color: '#fff',
    border: 'none',
    padding: '6px 12px',
    borderRadius: '10px',
    fontSize: '12.5px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  kpiGrid: { display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: '16px' },
  kpiCard: { backgroundColor: '#fff', padding: '22px', borderRadius: '16px', border: '1px solid #ece7fb', boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)' },
  kpiLabel: { fontSize: '13px', color: '#6b6894' },
  kpiValue: { margin: '8px 0', fontSize: '24px', color: '#1e1b4b' },
  twoCol: { display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '18px' },
  panel: { backgroundColor: '#fff', padding: '22px', borderRadius: '16px', border: '1px solid #ece7fb', boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)' },
  panelHeaderRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' },
  panelTitle: { margin: '0 0 12px', fontSize: '16px', color: '#1e1b4b' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: { textAlign: 'left', padding: '10px 12px', backgroundColor: '#faf8ff', borderBottom: '1px solid #ece7fb', color: '#6b6894', fontSize: '12px', fontWeight: '600', letterSpacing: '0.2px' },
  td: { padding: '10px 12px', borderBottom: '1px solid #f1edfc' },
  inlineInput: { padding: '5px 8px', borderRadius: '8px', border: '1px solid #ddd6fe', fontSize: '13px', width: '100%', boxSizing: 'border-box' },
  restockBtn: { backgroundColor: '#f59e0b', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px', fontWeight: '600' },
  editBtn: { backgroundColor: '#5b21b6', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  deleteBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  saveBtn: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  cancelBtn: { backgroundColor: '#6b6894', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px' },
  select: { padding: '8px', borderRadius: '10px', border: '1px solid #ddd6fe' },
};

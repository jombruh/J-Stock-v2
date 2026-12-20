import React, { useState } from 'react';
import ProductCategoryManager from '../components/ProductCategoryManager';
import { api } from '../api/client';
import {
  NEW_SUPPLIER_OPTION,
  getSavedSuppliers,
  getLastSupplier,
  rememberSupplier,
} from '../utils/supplierStore';

const isPoReceived = (status) =>
  status === 'รับสินค้าแล้ว' || status === 'ตรวจรับเข้าคลังแล้ว';

const ROLE_LABELS = {
  admin: 'แอดมิน (Admin)',
  sales: 'ฝ่ายขาย (Sales)',
  account: 'ฝ่ายบัญชี (Account)',
  warehouse: 'คลังสินค้า (Warehouse)',
};

export default function SystemAdminPanel({
  user,
  products,
  setProducts,
  categories,
  setCategories,
  customers,
  setCustomers,
  orders,
  setOrders,
  salesRecords,
  setSalesRecords,
  restockRequests,
  setRestockRequests,
  purchaseOrders,
  setPurchaseOrders,
  users,
  setUsers,
  activityLogs,
  addLog,
  onNavigateTab,
  activeSection,
  onSectionChange,
  embeddedInShell = false,
  dbStatus = 'offline',
  onRefreshDb,
}) {
  const [localSection, setLocalSection] = useState('products');
  const section = activeSection ?? localSection;
  const setSection = onSectionChange ?? setLocalSection;

  // Product edit state
  const [editingProdId, setEditingProdId] = useState(null);
  const [prodDraft, setProdDraft] = useState({ name: '', category: '', price: 0, stock: 0, exported: 0 });
  const [renameCatFrom, setRenameCatFrom] = useState('');
  const [renameCatTo, setRenameCatTo] = useState('');

  // Customer form & edit state
  const [custName, setCustName] = useState('');
  const [custVat, setCustVat] = useState('Exclude 7%');
  const [custPhone, setCustPhone] = useState('');
  const [editingCustId, setEditingCustId] = useState(null);
  const [custDraft, setCustDraft] = useState({ name: '', vatType: 'Exclude 7%', phone: '' });

  // PO form state (จำรายชื่อซัพพลายเออร์ที่เคยใช้)
  const [poProductId, setPoProductId] = useState(products[0]?.id || '');
  const [savedSuppliers, setSavedSuppliers] = useState(() => getSavedSuppliers(purchaseOrders));
  const [poSupplier, setPoSupplier] = useState(() => getLastSupplier(purchaseOrders));
  const [customPoSupplier, setCustomPoSupplier] = useState('');
  const [poQty, setPoQty] = useState(50);

  const supplierOptions = [...new Set([...savedSuppliers, ...getSavedSuppliers(purchaseOrders)])];

  // User form state
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState('sales');

  // --- Product Handlers ---
  const startEditProd = (p) => {
    setEditingProdId(p.id);
    setProdDraft({
      name: p.name,
      category: p.category,
      price: p.price,
      stock: p.stock,
      exported: p.exported,
    });
  };

  const saveEditProd = async (id) => {
    const trimmed = prodDraft.name.trim();
    if (!trimmed) {
      alert('กรุณากรอกชื่อสินค้า');
      return;
    }
    const updatedPayload = {
      name: trimmed,
      category: prodDraft.category,
      price: Math.max(0, Number(prodDraft.price) || 0),
      stock: Math.max(0, Number(prodDraft.stock) || 0),
      exported: Math.max(0, Number(prodDraft.exported) || 0),
    };
    if (dbStatus === 'connected') {
      try {
        await api.updateProduct(id, updatedPayload);
        await onRefreshDb?.();
        setEditingProdId(null);
        addLog('แอดมินแก้ไขสินค้า', `${id}: ${trimmed}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setProducts(
      products.map((p) => (p.id === id ? { ...p, ...updatedPayload } : p))
    );
    setEditingProdId(null);
    addLog('แอดมินแก้ไขสินค้า', `${id}: ${trimmed}`);
  };

  const deleteProd = async (p) => {
    if (!window.confirm(`ลบสินค้า "${p.name}" (${p.id}) ออกจากระบบถาวรหรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deleteProduct(p.id);
        await onRefreshDb?.();
        addLog('แอดมินลบสินค้า', `${p.id}: ${p.name}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setProducts(products.filter((item) => item.id !== p.id));
    addLog('แอดมินลบสินค้า', `${p.id}: ${p.name}`);
  };

  const handleRenameCategory = async (e) => {
    e.preventDefault();
    const targetOld = renameCatFrom || categories[0];
    const trimmedNew = renameCatTo.trim();
    if (!targetOld || !trimmedNew) {
      alert('กรุณาเลือกหมวดหมู่เดิมและกรอกชื่อใหม่');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === trimmedNew.toLowerCase() && c !== targetOld)) {
      alert(`หมวดหมู่ "${trimmedNew}" มีอยู่แล้ว`);
      return;
    }
    if (dbStatus === 'connected') {
      try {
        await api.renameCategory(targetOld, trimmedNew);
        await onRefreshDb?.();
        setRenameCatTo('');
        setRenameCatFrom(trimmedNew);
        addLog('เปลี่ยนชื่อหมวดหมู่', `${targetOld} -> ${trimmedNew}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setCategories(categories.map((c) => (c === targetOld ? trimmedNew : c)));
    setProducts(products.map((p) => (p.category === targetOld ? { ...p, category: trimmedNew } : p)));
    setRenameCatTo('');
    setRenameCatFrom(trimmedNew);
    addLog('เปลี่ยนชื่อหมวดหมู่', `${targetOld} -> ${trimmedNew}`);
  };

  // --- Customer Handlers ---
  const handleAddCustomer = async (e) => {
    e.preventDefault();
    const trimmed = custName.trim();
    if (!trimmed) {
      alert('กรุณากรอกชื่อลูกค้า');
      return;
    }
    if (dbStatus === 'connected') {
      try {
        const res = await api.createCustomer({
          name: trimmed,
          vatType: custVat,
          phone: custPhone.trim() || '-',
        });
        await onRefreshDb?.();
        setCustName('');
        setCustPhone('');
        addLog('เพิ่มลูกค้าใหม่', `${res.id}: ${trimmed}`);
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
      vatType: custVat,
      phone: custPhone.trim() || '-',
    };
    setCustomers([...customers, newCustomer]);
    setCustName('');
    setCustPhone('');
    addLog('เพิ่มลูกค้าใหม่', `${newCustomer.id}: ${newCustomer.name}`);
  };

  const startEditCust = (c) => {
    setEditingCustId(c.id);
    setCustDraft({ name: c.name, vatType: c.vatType, phone: c.phone });
  };

  const saveEditCust = async (id) => {
    const trimmed = custDraft.name.trim();
    if (!trimmed) return;
    if (dbStatus === 'connected') {
      try {
        await api.updateCustomer(id, {
          name: trimmed,
          vatType: custDraft.vatType,
          phone: custDraft.phone.trim() || '-',
        });
        await onRefreshDb?.();
        setEditingCustId(null);
        addLog('แก้ไขข้อมูลลูกค้า', `${id}: ${trimmed}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setCustomers(
      customers.map((c) =>
        c.id === id
          ? { ...c, name: trimmed, vatType: custDraft.vatType, phone: custDraft.phone.trim() || '-' }
          : c
      )
    );
    setEditingCustId(null);
    addLog('แก้ไขข้อมูลลูกค้า', `${id}: ${trimmed}`);
  };

  const deleteCust = async (c) => {
    if (!window.confirm(`ต้องการลบข้อมูลลูกค้า "${c.name}" หรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deleteCustomer(c.id);
        await onRefreshDb?.();
        addLog('ลบข้อมูลลูกค้า', `${c.id}: ${c.name}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setCustomers(customers.filter((item) => item.id !== c.id));
    addLog('ลบข้อมูลลูกค้า', `${c.id}: ${c.name}`);
  };

  // --- Orders & Billing Handlers ---
  const markOrderPaidFull = async (order) => {
    if (dbStatus === 'connected') {
      try {
        const remaining = order.remainingBalance ?? order.totalAmount;
        await api.paySalesOrder(order.id, remaining);
        await onRefreshDb?.();
        addLog('ปิดยอดบิลทั้งหมด', order.id);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setOrders(
      orders.map((o) =>
        o.id === order.id ? { ...o, paidInstallments: o.installments } : o
      )
    );
    addLog('ปิดยอดบิลทั้งหมด', order.id);
  };

  const deleteOrder = async (order) => {
    if (!window.confirm(`ต้องการลบใบแจ้งหนี้ ${order.id} หรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deleteSalesOrder(order.id);
        await onRefreshDb?.();
        addLog('ลบใบแจ้งหนี้', order.id);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setOrders(orders.filter((o) => o.id !== order.id));
    setSalesRecords(salesRecords.filter((s) => s.id !== order.id));
    addLog('ลบใบแจ้งหนี้', order.id);
  };

  // --- PO & Restock Handlers ---
  const handleCreatePo = async (e) => {
    e.preventDefault();
    const targetProd = products.find((p) => p.id === poProductId) || products[0];
    if (!targetProd) return;
    const qtyVal = Math.max(1, Number(poQty) || 1);
    const resolvedSupplier =
      poSupplier === NEW_SUPPLIER_OPTION
        ? customPoSupplier.trim()
        : poSupplier.trim();
    if (!resolvedSupplier) {
      alert('กรุณาระบุชื่อซัพพลายเออร์');
      return;
    }

    const updatedSuppliers = rememberSupplier(resolvedSupplier, purchaseOrders);
    setSavedSuppliers(updatedSuppliers);
    setPoSupplier(resolvedSupplier);
    setCustomPoSupplier('');

    if (dbStatus === 'connected') {
      try {
        const res = await api.createPurchaseOrder({
          productId: targetProd.id,
          supplier: resolvedSupplier,
          orderedQty: qtyVal,
        });
        await onRefreshDb?.();
        addLog('เปิดใบสั่งซื้อ PO (Admin)', `${res.poId}: ${targetProd.name}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const poNum = purchaseOrders.length + 201;
    const newPo = {
      poId: `PO-2026-${String(poNum).padStart(3, '0')}`,
      supplier: resolvedSupplier,
      productId: targetProd.id,
      productName: targetProd.name,
      orderedQty: qtyVal,
      unitCost: Math.round(targetProd.price * 0.75),
      status: 'รอตรวจรับสินค้า',
      invoiceRef: '',
      receivedQty: 0,
      receivedBy: '',
      receivedDate: '',
    };
    setPurchaseOrders([newPo, ...purchaseOrders]);
    addLog('เปิดใบสั่งซื้อ PO (Admin)', `${newPo.poId}: ${targetProd.name}`);
  };

  const quickReceivePo = async (po) => {
    if (isPoReceived(po.status)) return;
    if (dbStatus === 'connected') {
      try {
        await api.receivePurchaseOrder(po.poId, {
          invoiceRef: po.invoiceRef || `INV-ADM-${po.poId.slice(-3)}`,
          receivedQty: po.orderedQty,
          verified: true,
        });
        await onRefreshDb?.();
        addLog('รับสินค้าเข้าคลังด่วน (Admin)', `${po.poId} (+${po.orderedQty} แพ็ค)`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    const today = new Date().toLocaleDateString('th-TH');
    setPurchaseOrders(
      purchaseOrders.map((item) =>
        item.poId === po.poId
          ? {
              ...item,
              status: 'รับสินค้าแล้ว',
              invoiceRef: item.invoiceRef || `INV-ADM-${po.poId.slice(-3)}`,
              receivedQty: item.orderedQty,
              receivedBy: user.username,
              receivedDate: today,
            }
          : item
      )
    );
    setProducts(
      products.map((p) =>
        p.id === po.productId ? { ...p, stock: p.stock + po.orderedQty } : p
      )
    );
    addLog('รับสินค้าเข้าคลังด่วน (Admin)', `${po.poId} (+${po.orderedQty} แพ็ค)`);
  };

  const convertRequestToPo = async (req) => {
    if (dbStatus === 'connected') {
      try {
        const res = await api.createPurchaseOrder({
          productId: req.productId,
          supplier: 'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',
          orderedQty: req.shortageQty,
        });
        await onRefreshDb?.();
        setRestockRequests(restockRequests.filter((r) => r.reqId !== req.reqId));
        addLog('สร้าง PO จากคำขอเติมของ', `${req.reqId} -> ${res.poId}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    const targetProd = products.find((p) => p.id === req.productId);
    const poNum = purchaseOrders.length + 201;
    const newPo = {
      poId: `PO-2026-${String(poNum).padStart(3, '0')}`,
      supplier: 'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',
      productId: req.productId,
      productName: req.productName,
      orderedQty: req.shortageQty,
      unitCost: targetProd ? Math.round(targetProd.price * 0.75) : 100,
      status: 'รอตรวจรับสินค้า',
      invoiceRef: '',
      receivedQty: 0,
      receivedBy: '',
      receivedDate: '',
    };
    setPurchaseOrders([newPo, ...purchaseOrders]);
    setRestockRequests(restockRequests.filter((r) => r.reqId !== req.reqId));
    addLog('สร้าง PO จากคำขอเติมของ', `${req.reqId} -> ${newPo.poId}`);
  };

  // --- User Management Handlers ---
  const handleAddUser = async (e) => {
    e.preventDefault();
    const trimmed = newUserName.trim();
    if (!trimmed) {
      alert('กรุณากรอกชื่อผู้ใช้งาน');
      return;
    }
    if (dbStatus === 'connected') {
      try {
        await api.createUser({ username: trimmed, role: newUserRole });
        await onRefreshDb?.();
        setNewUserName('');
        addLog('เพิ่มผู้ใช้งานระบบ', `${trimmed} (${newUserRole})`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    const nextNum =
      users.reduce((maxNum, u) => {
        const m = /^U(\d+)$/.exec(u.id);
        return m ? Math.max(maxNum, Number(m[1])) : maxNum;
      }, users.length) + 1;

    const newUser = {
      id: `U${String(nextNum).padStart(3, '0')}`,
      username: trimmed,
      role: newUserRole,
      active: true,
    };
    setUsers([...users, newUser]);
    setNewUserName('');
    addLog('เพิ่มผู้ใช้งานระบบ', `${newUser.username} (${newUser.role})`);
  };

  const handleChangeUserRole = async (uId, role) => {
    if (dbStatus === 'connected') {
      try {
        await api.updateUser(uId, { role });
        await onRefreshDb?.();
        addLog('ปรับสิทธิ์ผู้ใช้งาน', `${uId} -> ${role}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setUsers(users.map((u) => (u.id === uId ? { ...u, role } : u)));
    addLog('ปรับสิทธิ์ผู้ใช้งาน', `${uId} -> ${role}`);
  };

  const handleToggleUserActive = async (uId) => {
    const target = users.find((u) => u.id === uId);
    if (!target) return;
    const nextActive = !target.active;
    if (dbStatus === 'connected') {
      try {
        await api.updateUser(uId, { active: nextActive });
        await onRefreshDb?.();
        addLog('สลับสถานะผู้ใช้งาน', `${uId} -> ${nextActive ? 'เปิดใช้' : 'ระงับ'}`);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setUsers(users.map((u) => (u.id === uId ? { ...u, active: nextActive } : u)));
    addLog('สลับสถานะผู้ใช้งาน', `${uId} -> ${nextActive ? 'เปิดใช้' : 'ระงับ'}`);
  };

  const handleDeleteUser = async (u) => {
    if (users.length <= 1) {
      alert('ต้องมีผู้ใช้งานในระบบอย่างน้อย 1 บัญชี');
      return;
    }
    if (!window.confirm(`ต้องการลบบัญชี "${u.username}" หรือไม่?`)) return;
    if (dbStatus === 'connected') {
      try {
        await api.deleteUser(u.id);
        await onRefreshDb?.();
        addLog('ลบผู้ใช้งาน', u.username);
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }
    setUsers(users.filter((item) => item.id !== u.id));
    addLog('ลบผู้ใช้งาน', u.username);
  };

  const adminTabs = [
    { id: 'products', label: 'สินค้า & หมวดหมู่', count: products.length },
    { id: 'customers', label: 'ลูกค้า & VAT', count: customers.length },
    { id: 'purchasing', label: 'จัดซื้อ & PO', count: purchaseOrders.length },
    { id: 'orders', label: 'บิลขาย & บัญชี', count: orders.length },
    { id: 'users', label: 'ผู้ใช้ & สิทธิ์', count: users.length },
    { id: 'logs', label: 'ประวัติระบบ', count: activityLogs.length },
  ];

  return (
    <div style={embeddedInShell ? styles.shellContainer : styles.container}>
      {!embeddedInShell && (
        <section style={styles.banner}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', color: '#1e1b4b' }}>
              ศูนย์ควบคุมระบบทั้งหมด (Admin Master Control)
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#4b4876' }}>
              แอดมินสามารถจัดการข้อมูลทุกโมดูล สั่งซื้อ ปิดบิล แก้ไขราคา/สต็อก และกำหนดสิทธิ์ผู้ใช้งานได้ทั้งหมด
            </p>
          </div>
        </section>
      )}

      <div className="jstock-tab-bar" style={{ marginBottom: 0 }}>
        {adminTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`jstock-tab-btn ${section === tab.id ? 'active' : ''}`}
          >
            <span>{tab.label}</span>
            <span className="jstock-tab-badge">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* SECTION: PRODUCTS & CATEGORIES */}
      {section === 'products' && (
        <section style={styles.panel}>
          <div style={styles.panelHeader}>
            <h4 style={styles.panelTitle}>จัดการสินค้า ราคา และสต็อกคงเหลือทั้งหมด</h4>
            <form onSubmit={handleRenameCategory} style={styles.inlineForm}>
              <select
                value={renameCatFrom || categories[0] || ''}
                onChange={(e) => setRenameCatFrom(e.target.value)}
                style={styles.input}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="เปลี่ยนเป็นชื่อหมวดหมู่ใหม่..."
                value={renameCatTo}
                onChange={(e) => setRenameCatTo(e.target.value)}
                style={styles.input}
              />
              <button type="submit" style={styles.secondaryBtn}>เปลี่ยนชื่อหมวดหมู่</button>
            </form>
          </div>

          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>รหัส</th>
                <th style={styles.th}>ชื่อสินค้า</th>
                <th style={styles.th}>หมวดหมู่</th>
                <th style={styles.th}>ราคา/แพ็ค</th>
                <th style={styles.th}>สต็อก (แพ็ค)</th>
                <th style={styles.th}>ส่งออกแล้ว</th>
                <th style={styles.th}>จัดการเต็มรูปแบบ</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const isEditing = editingProdId === p.id;
                return (
                  <tr key={p.id}>
                    <td style={styles.td}><strong>{p.id}</strong></td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={prodDraft.name}
                          onChange={(e) => setProdDraft({ ...prodDraft, name: e.target.value })}
                          style={{ ...styles.input, width: '100%' }}
                        />
                      ) : p.name}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <select
                          value={prodDraft.category}
                          onChange={(e) => setProdDraft({ ...prodDraft, category: e.target.value })}
                          style={styles.input}
                        >
                          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      ) : p.category}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={prodDraft.price}
                          onChange={(e) => setProdDraft({ ...prodDraft, price: e.target.value })}
                          style={{ ...styles.input, width: '80px' }}
                        />
                      ) : `฿${p.price}`}
                    </td>
                    <td style={{ ...styles.td, fontWeight: 'bold', color: p.stock === 0 ? '#dc2626' : '#16a34a' }}>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={prodDraft.stock}
                          onChange={(e) => setProdDraft({ ...prodDraft, stock: e.target.value })}
                          style={{ ...styles.input, width: '80px' }}
                        />
                      ) : p.stock}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={prodDraft.exported}
                          onChange={(e) => setProdDraft({ ...prodDraft, exported: e.target.value })}
                          style={{ ...styles.input, width: '80px' }}
                        />
                      ) : p.exported}
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {isEditing ? (
                          <>
                            <button type="button" onClick={() => saveEditProd(p.id)} style={styles.saveBtn}>บันทึก</button>
                            <button type="button" onClick={() => setEditingProdId(null)} style={styles.cancelBtn}>ยกเลิก</button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => startEditProd(p)} style={styles.editBtn}>แก้ไข</button>
                            <button type="button" onClick={() => deleteProd(p)} style={styles.deleteBtn}>ลบ</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <ProductCategoryManager
            products={products}
            setProducts={setProducts}
            categories={categories}
            setCategories={setCategories}
            accentColor="#6d28d9"
            allowDeleteCategory={true}
            dbStatus={dbStatus}
            onRefreshDb={onRefreshDb}
          />
        </section>
      )}

      {/* SECTION: CUSTOMERS */}
      {section === 'customers' && (
        <section style={styles.panel}>
          <h4 style={styles.panelTitle}>จัดการฐานข้อมูลลูกค้าและเงื่อนไขภาษี (VAT Profile)</h4>
          <form onSubmit={handleAddCustomer} style={{ ...styles.inlineForm, marginBottom: '16px' }}>
            <input
              type="text"
              placeholder="ชื่อลูกค้า / บริษัท..."
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              style={{ ...styles.input, flex: 1.5, minWidth: '200px' }}
            />
            <select value={custVat} onChange={(e) => setCustVat(e.target.value)} style={styles.input}>
              <option value="Exclude 7%">Exclude 7%</option>
              <option value="Include 7%">Include 7%</option>
              <option value="No VAT">No VAT</option>
            </select>
            <input
              type="text"
              placeholder="เบอร์โทรศัพท์..."
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              style={{ ...styles.input, flex: 1 }}
            />
            <button type="submit" style={styles.primaryBtn}>+ เพิ่มลูกค้า</button>
          </form>

          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>รหัส</th>
                <th style={styles.th}>ชื่อลูกค้า</th>
                <th style={styles.th}>ประเภท VAT</th>
                <th style={styles.th}>เบอร์โทร</th>
                <th style={styles.th}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const isEditing = editingCustId === c.id;
                return (
                  <tr key={c.id}>
                    <td style={styles.td}><strong>{c.id}</strong></td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={custDraft.name}
                          onChange={(e) => setCustDraft({ ...custDraft, name: e.target.value })}
                          style={{ ...styles.input, width: '100%' }}
                        />
                      ) : c.name}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <select
                          value={custDraft.vatType}
                          onChange={(e) => setCustDraft({ ...custDraft, vatType: e.target.value })}
                          style={styles.input}
                        >
                          <option value="Exclude 7%">Exclude 7%</option>
                          <option value="Include 7%">Include 7%</option>
                          <option value="No VAT">No VAT</option>
                        </select>
                      ) : <strong style={{ color: '#6d28d9' }}>{c.vatType}</strong>}
                    </td>
                    <td style={styles.td}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={custDraft.phone}
                          onChange={(e) => setCustDraft({ ...custDraft, phone: e.target.value })}
                          style={styles.input}
                        />
                      ) : c.phone}
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {isEditing ? (
                          <>
                            <button type="button" onClick={() => saveEditCust(c.id)} style={styles.saveBtn}>บันทึก</button>
                            <button type="button" onClick={() => setEditingCustId(null)} style={styles.cancelBtn}>ยกเลิก</button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => startEditCust(c)} style={styles.editBtn}>แก้ไข</button>
                            <button type="button" onClick={() => deleteCust(c)} style={styles.deleteBtn}>ลบ</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* SECTION: PURCHASING & RESTOCK */}
      {section === 'purchasing' && (
        <section style={styles.panel}>
          <h4 style={styles.panelTitle}>จัดการคำขอเติมสต็อกและใบสั่งซื้อเข้าคลัง (PO)</h4>

          {restockRequests.length > 0 && (
            <div style={{ marginBottom: '18px', padding: '12px', backgroundColor: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca' }}>
              <strong style={{ color: '#991b1b', fontSize: '14px' }}>
                คำขอเติมสต็อกจากฝ่ายขาย ({restockRequests.length} รายการ)
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                {restockRequests.map((req) => (
                  <div key={req.reqId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: '8px 12px', borderRadius: '6px', fontSize: '13px' }}>
                    <span>
                      <strong>{req.reqId}</strong> — {req.productName} (ขาด {req.shortageQty} แพ็ค | ลูกค้า: {req.customerName})
                    </span>
                    <button type="button" onClick={() => convertRequestToPo(req)} style={styles.primaryBtn}>
                      + สร้าง PO ทันที
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {products.length > 0 && (
            <form onSubmit={handleCreatePo} style={{ ...styles.inlineForm, marginBottom: '16px' }}>
              <select value={poProductId} onChange={(e) => setPoProductId(e.target.value)} style={styles.input}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.id} — {p.name}</option>
                ))}
              </select>
              <select
                value={poSupplier}
                onChange={(e) => setPoSupplier(e.target.value)}
                style={styles.input}
                title="เลือกซัพพลายเออร์ที่เคยบันทึกไว้ หรือเพิ่มชื่อใหม่"
              >
                {supplierOptions.map((sup) => (
                  <option key={sup} value={sup}>{sup}</option>
                ))}
                <option value={NEW_SUPPLIER_OPTION}>+ เพิ่มชื่อซัพพลายเออร์ใหม่...</option>
              </select>
              {poSupplier === NEW_SUPPLIER_OPTION && (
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
                value={poQty}
                onChange={(e) => setPoQty(e.target.value)}
                style={{ ...styles.input, width: '90px' }}
              />
              <button type="submit" style={styles.primaryBtn}>+ เปิดใบสั่งซื้อ (PO)</button>
            </form>
          )}

          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>เลขที่ PO</th>
                <th style={styles.th}>ซัพพลายเออร์</th>
                <th style={styles.th}>สินค้า</th>
                <th style={styles.th}>สั่งซื้อ</th>
                <th style={styles.th}>สถานะ</th>
                <th style={styles.th}>ดำเนินการ</th>
              </tr>
            </thead>
            <tbody>
              {purchaseOrders.map((po) => (
                <tr key={po.poId}>
                  <td style={styles.td}><strong>{po.poId}</strong></td>
                  <td style={styles.td}>{po.supplier}</td>
                  <td style={styles.td}>{po.productName}</td>
                  <td style={styles.td}>{po.orderedQty} แพ็ค</td>
                  <td style={styles.td}>
                    <span style={isPoReceived(po.status) ? styles.badgeDone : styles.badgePending}>
                      {po.status}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {!isPoReceived(po.status) && (
                        <button type="button" onClick={() => quickReceivePo(po)} style={styles.saveBtn}>
                          ตรวจรับเข้าคลังทันที
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (dbStatus === 'connected') {
                            try {
                              await api.deletePurchaseOrder(po.poId);
                              await onRefreshDb?.();
                              addLog('ลบใบสั่งซื้อ PO', po.poId);
                              return;
                            } catch (err) {
                              alert(err.message);
                              return;
                            }
                          }
                          setPurchaseOrders(purchaseOrders.filter((item) => item.poId !== po.poId));
                          addLog('ลบใบสั่งซื้อ PO', po.poId);
                        }}
                        style={styles.deleteBtn}
                      >
                        ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* SECTION: ORDERS & INVOICES */}
      {section === 'orders' && (
        <section style={styles.panel}>
          <div style={styles.panelHeader}>
            <h4 style={styles.panelTitle}>รายการใบแจ้งหนี้ & บิลขายทั้งหมดในระบบ</h4>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" onClick={() => onNavigateTab('sales')} style={styles.secondaryBtn}>
                ไปหน้าสร้างบิลขาย
              </button>
              <button type="button" onClick={() => onNavigateTab('account')} style={styles.secondaryBtn}>
                ไปหน้าออกใบเสร็จรับเงิน
              </button>
            </div>
          </div>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>เลขที่บิล</th>
                <th style={styles.th}>ลูกค้า</th>
                <th style={styles.th}>VAT</th>
                <th style={styles.th}>ยอดรวม</th>
                <th style={styles.th}>งวดชำระ</th>
                <th style={styles.th}>สถานะส่งของ</th>
                <th style={styles.th}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const isDone = o.paidInstallments >= o.installments;
                return (
                  <tr key={o.id}>
                    <td style={styles.td}><strong>{o.id}</strong></td>
                    <td style={styles.td}>{typeof o.customer === 'string' ? o.customer : (o.customerName || o.customer?.name || '-')}</td>
                    <td style={styles.td}>{o.vatType}</td>
                    <td style={styles.td}>฿{o.totalAmount.toLocaleString()}</td>
                    <td style={styles.td}>
                      <span style={isDone ? styles.badgeDone : styles.badgePending}>
                        {isDone
                          ? `ชำระครบ (${o.paidInstallments}/${o.installments})`
                          : o.paidInstallments === 0
                          ? `รอรับชำระ (0/${o.installments})`
                          : `ค้างชำระ (${o.paidInstallments}/${o.installments})`}
                      </span>
                    </td>
                    <td style={styles.td}>{o.deliveryStatus}</td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {!isDone && (
                          <button type="button" onClick={() => markOrderPaidFull(o)} style={styles.saveBtn}>
                            ยืนยันรับชำระครบ
                          </button>
                        )}
                        <button type="button" onClick={() => deleteOrder(o)} style={styles.deleteBtn}>
                          ลบ
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* SECTION: USERS & PERMISSIONS */}
      {section === 'users' && (
        <section style={styles.panel}>
          <h4 style={styles.panelTitle}>จัดการบัญชีผู้ใช้งาน & สิทธิ์การเข้าถึงระบบ</h4>
          <form onSubmit={handleAddUser} style={{ ...styles.inlineForm, marginBottom: '16px' }}>
            <input
              type="text"
              placeholder="ชื่อผู้ใช้งานใหม่..."
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              style={{ ...styles.input, flex: 1.5, minWidth: '200px' }}
            />
            <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)} style={styles.input}>
              {Object.entries(ROLE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <button type="submit" style={styles.primaryBtn}>+ เพิ่มผู้ใช้งาน</button>
          </form>

          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>รหัส</th>
                <th style={styles.th}>ชื่อผู้ใช้งาน</th>
                <th style={styles.th}>ตำแหน่ง / สิทธิ์ (Role)</th>
                <th style={styles.th}>สถานะ</th>
                <th style={styles.th}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={styles.td}><strong>{u.id}</strong></td>
                  <td style={styles.td}>{u.username}</td>
                  <td style={styles.td}>
                    <select
                      value={u.role}
                      onChange={(e) => handleChangeUserRole(u.id, e.target.value)}
                      style={styles.input}
                    >
                      {Object.entries(ROLE_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                  </td>
                  <td style={styles.td}>
                    <span style={u.active ? styles.badgeDone : styles.badgePending}>
                      {u.active ? 'ใช้งานปกติ' : 'ระงับชั่วคราว'}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" onClick={() => handleToggleUserActive(u.id)} style={styles.editBtn}>
                        {u.active ? 'ระงับ' : 'เปิดใช้'}
                      </button>
                      <button type="button" onClick={() => handleDeleteUser(u)} style={styles.deleteBtn}>
                        ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* SECTION: ACTIVITY LOGS */}
      {section === 'logs' && (
        <section style={styles.panel}>
          <h4 style={styles.panelTitle}>ประวัติการทำงานทั้งหมดในระบบ (Activity Log)</h4>
          {activityLogs.length === 0 ? (
            <p style={{ margin: 0, color: '#6b6894', fontSize: '13.5px' }}>ยังไม่มีประวัติกิจกรรมในรอบนี้</p>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>เวลา</th>
                  <th style={styles.th}>ผู้ดำเนินการ</th>
                  <th style={styles.th}>การกระทำ</th>
                  <th style={styles.th}>รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                {activityLogs.map((log) => (
                  <tr key={log.id}>
                    <td style={styles.td}>{log.time}</td>
                    <td style={styles.td}>{log.actor}</td>
                    <td style={styles.td}><strong>{log.action}</strong></td>
                    <td style={styles.td}>{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}

const styles = {
  container: { maxWidth: '1240px', margin: '0 auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '18px' },
  shellContainer: { display: 'flex', flexDirection: 'column', gap: '18px' },
  banner: { backgroundColor: '#fff', padding: '18px 20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', gap: '14px', borderLeft: '4px solid #6d28d9' },
  subNav: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  subTab: { backgroundColor: '#f5f3ff', color: '#1e1b4b', border: '1px solid #ddd6fe', padding: '7px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
  subTabActive: { backgroundColor: '#6d28d9', color: '#fff', border: '1px solid #6d28d9', padding: '7px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
  panel: { backgroundColor: '#fff', padding: '22px', borderRadius: '6px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', border: '1px solid #ede9fe' },
  panelHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' },
  panelTitle: { margin: '0 0 14px', fontSize: '15.5px', color: '#1e1b4b' },
  inlineForm: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' },
  input: { padding: '7px 10px', borderRadius: '10px', border: '1px solid #ddd6fe', fontSize: '13px', backgroundColor: '#fff' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', padding: '10px', backgroundColor: '#faf8ff', borderBottom: '1px solid #ddd6fe', color: '#4b4876' },
  td: { padding: '10px', borderBottom: '1px solid #f5f3ff' },
  primaryBtn: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer' },
  secondaryBtn: { backgroundColor: '#1e1b4b', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
  editBtn: { backgroundColor: '#5b21b6', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', fontSize: '12px', cursor: 'pointer' },
  saveBtn: { backgroundColor: '#6d28d9', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', fontSize: '12px', cursor: 'pointer' },
  cancelBtn: { backgroundColor: '#6b6894', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', fontSize: '12px', cursor: 'pointer' },
  deleteBtn: { backgroundColor: '#ef4444', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '10px', fontSize: '12px', cursor: 'pointer' },
  badgeDone: { backgroundColor: '#dcfce7', color: '#166534', padding: '3px 8px', borderRadius: '999px', fontSize: '12px' },
  badgePending: { backgroundColor: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: '999px', fontSize: '12px' },
  matrixBox: { marginTop: '18px', padding: '14px', backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '8px' },
};

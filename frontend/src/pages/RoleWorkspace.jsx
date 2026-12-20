import React, { useState } from 'react';
import OwnerDashboard from './OwnerDashboard';
import SalesDashboard from './SalesDashboard';
import AccountDashboard from './AccountDashboard';
import WarehouseReceiving from './WarehouseReceiving';
import SystemAdminPanel from './SystemAdminPanel';
import CompanySettings from './CompanySettings';
import ProductCategoryManager from '../components/ProductCategoryManager';
import { NavIcon, FeatureCardIcon } from '../components/AppIcons';
import { api } from '../api/client';
import { useCompanyInfo } from '../hooks/useCompanyInfo';

export default function RoleWorkspace({
  user,
  onLogout,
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
  dbStatus = 'offline',
  refreshFromDb,
}) {
  const role = user.role;
  const isAdmin = role === 'admin';
  const companyInfo = useCompanyInfo();

  const [activeView, setActiveView] = useState('hub');
  const [adminSection, setAdminSection] = useState('products');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [stockFilterCat, setStockFilterCat] = useState('ทั้งหมด');

  const pendingRestockCount = restockRequests.length;
  const pendingPoCount = purchaseOrders.filter(
    (po) => po.status !== 'รับสินค้าแล้ว' && po.status !== 'ตรวจรับเข้าคลังแล้ว'
  ).length;
  const unpaidOrderCount = orders.filter((o) => o.paidInstallments < o.installments).length;

  const openView = (viewKey) => {
    setShowUserMenu(false);
    if (viewKey.startsWith('admin:')) {
      const sec = viewKey.split(':')[1];
      setAdminSection(sec);
      setActiveView('admin');
      return;
    }
    setActiveView(viewKey);
  };

  const handleNavigateTab = (tabId) => {
    if (tabId === 'admin') {
      setAdminSection('products');
      setActiveView('admin');
    } else if (tabId === 'owner') {
      setActiveView('analytics');
    } else {
      openView(tabId);
    }
  };

  // แปลงคำขอเติมของเป็น PO (สำหรับ Warehouse)
  const handleConvertRequestToPo = async (req) => {
    if (dbStatus === 'connected') {
      try {
        const res = await api.createPurchaseOrder({
          productId: req.productId,
          supplier: 'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',
          orderedQty: req.shortageQty,
        });
        await refreshFromDb?.();
        setRestockRequests(restockRequests.filter((r) => r.reqId !== req.reqId));
        addLog?.('สร้าง PO จากคำขอเติมของ', `${req.reqId} -> ${res.poId}`);
        alert(`สร้างใบสั่งซื้อ ${res.poId} เรียบร้อยแล้ว`);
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
    addLog?.('สร้าง PO จากคำขอเติมของ', `${req.reqId} -> ${newPo.poId}`);
    alert(`สร้างใบสั่งซื้อ ${newPo.poId} เรียบร้อยแล้ว`);
  };

  // --- กำหนดเมนู Sidebar, Top Bar, และ Cards ตามแต่ละ Role ---
  const roleConfigs = {
    admin: {
      badge: 'Admin',
      roleLabel: 'แอดมิน (Admin)',
      sidebarTitle: 'ศูนย์ควบคุม',
      hubTitle: 'ศูนย์ควบคุม',
      sidebar: [
        { id: 'hub', icon: 'gear', label: 'ศูนย์ควบคุม', group: 'ภาพรวม' },
        { id: 'analytics', icon: 'report', label: 'รายงาน & ภาพรวมร้านค้า', group: 'ภาพรวม' },
        { id: 'sales', icon: 'order', label: 'ออเดอร์ & งานขาย', group: 'งานขาย & การเงิน' },
        { id: 'admin:orders', icon: 'tax', label: 'ใบวางบิล & บิลขาย', group: 'งานขาย & การเงิน' },
        { id: 'account', icon: 'payment', label: 'รับชำระ & บัญชี', group: 'งานขาย & การเงิน' },
        { id: 'warehouse', icon: 'warehouse', label: 'คลังสินค้า & ตรวจรับ', group: 'คลัง & จัดซื้อ' },
        { id: 'admin:products', icon: 'product', label: 'สินค้า & หมวดหมู่', group: 'คลัง & จัดซื้อ' },
        { id: 'admin:purchasing', icon: 'po', label: 'จัดซื้อ & ใบสั่งซื้อ (PO)', group: 'คลัง & จัดซื้อ' },
        { id: 'admin:customers', icon: 'contact', label: 'ลูกค้า (CRM)', group: 'ระบบ & ผู้ใช้' },
        { id: 'admin:users', icon: 'users', label: 'ผู้ใช้งาน & สิทธิ์', group: 'ระบบ & ผู้ใช้' },
        { id: 'company', icon: 'shop', label: 'ตั้งค่าบริษัท', group: 'ระบบ & ผู้ใช้' },
        { id: 'admin:logs', icon: 'history', label: 'ประวัติการใช้งาน', group: 'ระบบ & ผู้ใช้' },
      ],
      cards: [
        {
          id: 'sales',
          icon: 'order',
          title: 'ออเดอร์ & ขาย',
          badge: salesRecords.length > 0 ? `${salesRecords.length} บิลใหม่` : null,
          bullets: [
            'เปิดบิลขาย / ใบเสนอราคา',
            'แบ่งจ่าย 2-3 งวดอัตโนมัติ',
            'เช็คสต็อกและแจ้งของขาดทันที',
          ],
        },
        {
          id: 'warehouse',
          icon: 'warehouse',
          title: 'คลังสินค้า & ใบส่งสินค้า',
          badge: pendingPoCount > 0 ? `รอรับ ${pendingPoCount} PO` : null,
          bullets: [
            'ออกและพิมพ์ใบส่งสินค้า (PDF)',
            'นำสินค้าจากใบสั่งซื้อ (PO) เข้าคลัง',
            'จัดการสต็อกคงเหลือรายแพ็ค',
          ],
        },
        {
          id: 'admin:products',
          icon: 'product',
          title: 'สินค้า',
          badge: `${products.length} รายการ`,
          bullets: [
            'เพิ่ม / แก้ไข / ลบรายการสินค้า',
            'ปรับราคาและจำนวนสต็อกทันที',
            'เพิ่ม / เปลี่ยนชื่อ / ลบหมวดหมู่',
          ],
        },
        {
          id: 'account',
          icon: 'payment',
          title: 'การชำระเงิน',
          badge: unpaidOrderCount > 0 ? `ค้างชำระ ${unpaidOrderCount}` : null,
          bullets: [
            'รับชำระเงินรายงวดลูกค้า',
            'ออกใบเสร็จรับเงิน (PDF)',
            'ส่งออกรายงานสต็อก Excel / CSV',
          ],
        },
        {
          id: 'admin:orders',
          icon: 'vat',
          title: 'ใบวางบิล & ใบเสร็จ',
          badge: `${orders.length} บิล`,
          bullets: [
            'ตรวจสอบใบวางบิลและสถานะ VAT',
            'ปิดยอดชำระครบทั้งหมดได้',
            'จัดการ / ลบบิลในระบบ',
          ],
        },
        {
          id: 'admin:purchasing',
          icon: 'po',
          title: 'จัดซื้อ & เติมสต็อก',
          badge: pendingRestockCount > 0 ? `แจ้งขาด ${pendingRestockCount}` : null,
          bullets: [
            'แปลงคำขอเติมของเป็น PO ทันที',
            'เปิดใบสั่งซื้อจากซัพพลายเออร์',
            'กดรับสินค้าเข้าคลังด่วนได้',
          ],
        },
        {
          id: 'admin:customers',
          icon: 'crm',
          title: 'ระบบติดตามลูกค้า',
          badge: `${customers.length} ราย`,
          bullets: [
            'เพิ่ม / แก้ไขฐานข้อมูลลูกค้า (CRM)',
            'ตั้งค่า VAT Exclude / Include / No VAT',
            'จัดการข้อมูลเบอร์ติดต่อ',
          ],
        },
        {
          id: 'analytics',
          icon: 'report',
          title: 'รายงาน & ภาพรวม',
          bullets: [
            'เปรียบเทียบยอดขายรายเดือน YoY',
            'จัดอันดับสินค้าขายดี (Top Sellers)',
            'เติมสต็อกด่วนและแก้ไขสินค้า',
          ],
        },
        {
          id: 'admin:users',
          icon: 'users',
          title: 'ตั้งค่าผู้ใช้งาน',
          badge: `${users.length} บัญชี`,
          bullets: [
            'เพิ่ม / ลบบัญชีพนักงาน',
            'ปรับสิทธิ์ Role ได้ทุกตำแหน่ง',
            'ระงับหรือเปิดใช้งานบัญชี',
          ],
        },
        {
          id: 'company',
          icon: 'shop',
          title: 'ตั้งค่าบริษัท',
          bullets: [
            'แก้ไขชื่อบริษัทและที่อยู่ออกเอกสาร',
            'อัปเดตเลขผู้เสียภาษี เบอร์โทร อีเมล',
            'ซิงก์หัวบิลและลายเซ็น QT/INV/DO/RC อัตโนมัติ',
          ],
        },
        {
          id: 'admin:logs',
          icon: 'history',
          title: 'ประวัติระบบ',
          badge: activityLogs.length > 0 ? `${activityLogs.length} รายการ` : null,
          bullets: [
            'บันทึกทุกการแก้ไขข้อมูล',
            'ระบุชื่อผู้ดำเนินการและเวลา',
            'ตรวจสอบความเคลื่อนไหวย้อนหลัง',
          ],
        },
      ],
    },
    sales: {
      badge: 'Sales',
      roleLabel: 'ฝ่ายขาย / เซลล์ (Sales & POS)',
      sidebarTitle: 'ฝ่ายขาย',
      hubTitle: 'ศูนย์รวมงานขาย',
      sidebar: [
        { id: 'hub', icon: 'gear', label: 'ศูนย์รวมงานขาย', group: 'ภาพรวม' },
        { id: 'sales', icon: 'order', label: 'เปิดบิล & ใบเสนอราคา', group: 'งานขาย' },
        { id: 'sales:customers', icon: 'contact', label: 'ลูกค้า & เงื่อนไข VAT', group: 'งานขาย' },
        { id: 'sales:stock', icon: 'product', label: 'เช็คสต็อกคงเหลือ', group: 'สต็อก' },
        { id: 'sales:restock', icon: 'po', label: 'รายการแจ้งเติมสต็อก', group: 'สต็อก' },
      ],
      cards: [
        {
          id: 'sales',
          icon: 'order',
          title: 'ออเดอร์ & เปิดบิลขาย',
          badge: salesRecords.length > 0 ? `${salesRecords.length} บิล` : null,
          bullets: [
            'ออกใบเสนอราคา & พิมพ์ PDF',
            'ออกใบวางบิล & พิมพ์ PDF',
            'แบ่งชำระ 2-3 งวดอัตโนมัติ',
          ],
        },
        {
          id: 'sales:stock',
          icon: 'product',
          title: 'เช็คสต็อกสินค้า',
          badge: `${products.length} รายการ`,
          bullets: [
            'ดูจำนวนคงเหลือรายแพ็ค',
            'กรองค้นหาตามหมวดหมู่สินค้า',
            'ตรวจสอบรายการสินค้าหมดสต็อก',
          ],
        },
        {
          id: 'sales:customers',
          icon: 'crm',
          title: 'รายชื่อลูกค้า & VAT',
          badge: `${customers.length} ราย`,
          bullets: [
            'เช็คเงื่อนไข VAT ของลูกค้าแต่ละราย',
            'ดูเบอร์โทรศัพท์ติดต่อลูกค้า',
            'ดึงข้อมูลใช้งานหน้าเปิดบิล',
          ],
        },
        {
          id: 'sales:restock',
          icon: 'po',
          title: 'แจ้งเติมสต็อกสินค้า',
          badge: pendingRestockCount > 0 ? `${pendingRestockCount} รายการ` : null,
          bullets: [
            'ติดตามรายการที่แจ้งของขาด',
            'ดูจำนวนที่ต้องสั่งเพิ่มเข้าคลัง',
            'อ้างอิงชื่อลูกค้าที่รอสินค้า',
          ],
        },
      ],
    },
    account: {
      badge: 'Account',
      roleLabel: 'ฝ่ายบัญชีและการเงิน (Accounting)',
      sidebarTitle: 'ฝ่ายบัญชี',
      hubTitle: 'ศูนย์รวมงานบัญชี',
      sidebar: [
        { id: 'hub', icon: 'gear', label: 'ศูนย์รวมงานบัญชี', group: 'ภาพรวม' },
        { id: 'account', icon: 'payment', label: 'รับชำระ & ใบเสร็จ', group: 'การเงิน' },
        { id: 'account:vat', icon: 'tax', label: 'ข้อมูล VAT ลูกค้า', group: 'การเงิน' },
        { id: 'account:report', icon: 'report', label: 'รายงานสต็อกประจำเดือน', group: 'รายงาน' },
      ],
      cards: [
        {
          id: 'account',
          icon: 'payment',
          title: 'ใบวางบิล & ใบเสร็จ',
          badge: unpaidOrderCount > 0 ? `ค้างชำระ ${unpaidOrderCount}` : null,
          bullets: [
            'พิมพ์ใบวางบิล (PDF)',
            'กดรับชำระและปิดยอดบิล',
            'พิมพ์ใบเสร็จรับเงิน (PDF)',
          ],
        },
        {
          id: 'account:vat',
          icon: 'vat',
          title: 'โปรไฟล์ภาษีลูกค้า (VAT)',
          badge: `${customers.length} ราย`,
          bullets: [
            'ตรวจสอบเงื่อนไข Exclude / Include 7%',
            'ตรวจสอบลูกค้ากลุ่ม No VAT',
            'ดูข้อมูลเบอร์ติดต่อฝ่ายบัญชีลูกค้า',
          ],
        },
        {
          id: 'account:report',
          icon: 'report',
          title: 'รายงานสต็อกประจำเดือน',
          badge: `${products.length} รายการ`,
          bullets: [
            'ดูสรุปสต็อกคงเหลือและยอดส่งออก',
            'คำนวณมูลค่าสินค้าคงคลังรวม',
            'ดาวน์โหลดไฟล์ Excel (.csv)',
          ],
        },
      ],
    },
    warehouse: {
      badge: 'Warehouse',
      roleLabel: 'แผนกคลังสินค้า (Warehouse)',
      sidebarTitle: 'คลังสินค้า',
      hubTitle: 'ศูนย์รวมงานคลังสินค้า',
      sidebar: [
        { id: 'hub', icon: 'gear', label: 'ศูนย์รวมงานคลัง', group: 'ภาพรวม' },
        { id: 'warehouse', icon: 'warehouse', label: 'ใบส่งสินค้า & รับ PO', group: 'งานคลัง' },
        { id: 'warehouse:confirm', icon: 'order', label: 'ยืนยันลูกค้ารับสินค้า', group: 'งานคลัง' },
        { id: 'warehouse:requests', icon: 'po', label: 'คำขอเติมของจากฝ่ายขาย', group: 'งานคลัง' },
        { id: 'warehouse:stock', icon: 'product', label: 'สต็อก & หมวดหมู่', group: 'งานคลัง' },
      ],
      cards: [
        {
          id: 'warehouse',
          icon: 'warehouse',
          title: 'ใบส่งสินค้า (PDF) & รับเข้าคลัง',
          badge: pendingPoCount > 0 ? `รอรับ ${pendingPoCount} PO` : null,
          bullets: [
            'ออกและพิมพ์ใบส่งสินค้าเป็น PDF',
            'นำสินค้าตามใบสั่งซื้อ (PO) เข้าคลัง',
            'อัปเดตยอดสต็อกคงเหลือทันที',
          ],
        },
        {
          id: 'warehouse:confirm',
          icon: 'order',
          title: 'ยืนยันการรับสินค้าจากลูกค้า',
          badge:
            orders.filter((o) => o.deliveryStatus !== 'ลูกค้ารับสินค้าแล้ว').length > 0
              ? `รอยืนยัน ${orders.filter((o) => o.deliveryStatus !== 'ลูกค้ารับสินค้าแล้ว').length}`
              : null,
          bullets: [
            'บันทึกชื่อผู้รับสินค้าและวันเวลาส่งมอบ',
            'แนบหลักฐานใบส่งของที่ลงชื่อแล้ว (หรือใช้ปุ่ม Demo)',
            'อัปเดตสถานะเป็นลูกค้ารับสินค้าแล้วทันที',
          ],
        },
        {
          id: 'warehouse:requests',
          icon: 'po',
          title: 'คำขอเติมของจากฝ่ายขาย',
          badge: pendingRestockCount > 0 ? `รอดำเนินการ ${pendingRestockCount}` : null,
          bullets: [
            'ดูรายการสินค้าขาดสต็อกจากฝ่ายขาย',
            'กดแปลงคำขอเป็นใบสั่งซื้อ (PO)',
            'เตรียมรับสินค้าเข้าคลังต่อได้ทันที',
          ],
        },
        {
          id: 'warehouse:stock',
          icon: 'product',
          title: 'สต็อกสินค้า & หมวดหมู่',
          badge: `${products.length} รายการ`,
          bullets: [
            'เช็คจำนวนคงเหลือในคลังรายแพ็ค',
            'เพิ่มสินค้าใหม่เข้าคลัง',
            'เพิ่มหมวดหมู่สินค้าใหม่',
          ],
        },
      ],
    },
  };

  const config = roleConfigs[role] || roleConfigs.sales;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleSidebarItems = normalizedQuery
    ? config.sidebar.filter((item) => item.label.toLowerCase().includes(normalizedQuery))
    : config.sidebar;

  const visibleCards = normalizedQuery
    ? config.cards.filter(
        (card) =>
          card.title.toLowerCase().includes(normalizedQuery) ||
          card.bullets.some((b) => b.toLowerCase().includes(normalizedQuery))
      )
    : config.cards;

  const currentSidebarKey =
    activeView === 'admin' ? `admin:${adminSection}` : activeView;

  const activeItemMeta =
    config.sidebar.find((item) => item.id === currentSidebarKey) || config.sidebar[0];

  const filterCategories = [
    'ทั้งหมด',
    ...new Set([...categories, ...products.map((p) => p.category)]),
  ];
  const filteredProducts =
    stockFilterCat === 'ทั้งหมด'
      ? products
      : products.filter((p) => p.category === stockFilterCat);

  const sidebarGroups = visibleSidebarItems.reduce((acc, item) => {
    const g = item.group || 'เมนู';
    const found = acc.find((x) => x.title === g);
    if (found) found.items.push(item);
    else acc.push({ title: g, items: [item] });
    return acc;
  }, []);

  const outOfStockCount = products.filter((p) => Number(p.stock) === 0).length;
  const lowStockCount = products.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= 20).length;
  const statusChips = [
    { key: 'oos', label: 'สินค้าหมดสต็อก', value: outOfStockCount, tone: outOfStockCount > 0 ? 'danger' : 'ok' },
    { key: 'low', label: 'ใกล้หมด (≤ 20 แพ็ค)', value: lowStockCount, tone: lowStockCount > 0 ? 'warn' : 'ok' },
    { key: 'po', label: 'PO รอรับเข้าคลัง', value: pendingPoCount, tone: pendingPoCount > 0 ? 'warn' : 'ok' },
    { key: 'unpaid', label: 'บิลค้างชำระ', value: unpaidOrderCount, tone: unpaidOrderCount > 0 ? 'warn' : 'ok' },
    { key: 'req', label: 'คำขอเติมของ', value: pendingRestockCount, tone: pendingRestockCount > 0 ? 'warn' : 'ok' },
  ];
  const recentLogs = (activityLogs || []).slice(0, 5);

  return (
    <div style={styles.shell}>
      {/* TOP BAR: brand · menu search · status · user */}
      <header style={styles.topBar}>
        <button
          type="button"
          onClick={() => setActiveView('hub')}
          style={styles.brandBtn}
          title="กลับศูนย์ควบคุม"
        >
          <span style={styles.brandMark}>J</span>
          <span style={styles.brandText}>J-Stock</span>
          <span style={styles.rolePill}>{config.badge}</span>
        </button>

        <div style={styles.searchWrap}>
          <NavIcon name="search" size={15} color="#a09cc4" />
          <input
            type="text"
            placeholder="ค้นหาเมนูหรือฟังก์ชัน..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={styles.searchInput}
          />
        </div>

        <div style={styles.topRight}>
          <button
            type="button"
            onClick={() => refreshFromDb?.()}
            style={{
              ...styles.statusPill,
              backgroundColor: dbStatus === 'connected' ? '#dcfce7' : '#fef3c7',
              color: dbStatus === 'connected' ? '#166534' : '#92400e',
              borderColor: dbStatus === 'connected' ? '#86efac' : '#fcd34d',
            }}
            title="คลิกเพื่อรีเฟรชข้อมูลล่าสุดจากฐานข้อมูล MySQL/MariaDB"
          >
            {dbStatus === 'connected' ? '● MySQL/MariaDB' : '○ Offline'}
          </button>
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="jstock-top-btn"
            title="คู่มือและคำแนะนำการใช้งาน"
          >
            <NavIcon name="help" size={16} />
            <span>คู่มือ</span>
          </button>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowUserMenu((prev) => !prev)}
              style={styles.userBtn}
            >
              <span style={styles.avatar}>{String(user.username || '?').trim().charAt(0).toUpperCase()}</span>
              <span style={styles.userName}>{user.username}</span>
              <span style={{ fontSize: '10px', opacity: 0.6 }}>▼</span>
            </button>

            {showUserMenu && (
              <div style={styles.dropdown}>
                <div style={styles.dropdownHeader}>
                  <div style={{ fontWeight: '700', color: '#1e1b4b', fontSize: '13px' }}>
                    {user.username}
                  </div>
                  <div style={{ fontSize: '12px', color: '#5b21b6', marginTop: '2px' }}>
                    {config.roleLabel}
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openView('admin:users')}
                    style={styles.dropdownItem}
                  >
                    จัดการผู้ใช้งาน & สิทธิ์
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openView('hub')}
                  style={styles.dropdownItem}
                >
                  กลับ{config.hubTitle}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  style={{ ...styles.dropdownItem, color: '#dc2626', borderTop: '1px solid #f1edfc' }}
                >
                  ออกจากระบบ
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* BODY: GROUPED SIDEBAR + WORKSPACE CONTENT */}
      <div style={styles.bodyWrap}>
        <aside style={styles.sidebar}>
          <div style={styles.sidebarCompanyBanner}>
            <div style={styles.sidebarCompanyApp}>J-Stock</div>
            <div style={styles.sidebarCompanyName}>{companyInfo.legalName}</div>
          </div>

          <nav style={styles.sidebarList}>
            {sidebarGroups.map((group) => (
              <div key={group.title} style={styles.sidebarGroup}>
                <div className="jstock-sidebar-group">{group.title}</div>
                {group.items.map((item) => {
                  const isActive = currentSidebarKey === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openView(item.id)}
                      className={`jstock-sidebar-btn ${isActive ? 'active' : ''}`}
                    >
                      <NavIcon
                        name={item.icon}
                        size={16}
                        color={isActive ? '#5b21b6' : '#8a86ad'}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
            {sidebarGroups.length === 0 && (
              <div style={{ padding: '12px 18px', fontSize: '12.5px', color: '#8a86ad' }}>
                ไม่พบเมนูที่ตรงกับคำค้นหา
              </div>
            )}
          </nav>

          <div style={styles.sidebarFooter}>
            <div style={{ fontWeight: 700, color: '#1e1b4b', fontSize: '12.5px' }}>J-Stock</div>
            <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#5b21b6', lineHeight: '1.45', marginTop: '2px' }}>
              {companyInfo.legalName}
            </div>
            <div style={{ fontSize: '11px', color: '#6b6894', lineHeight: '1.45', marginTop: '2px' }}>
              {config.roleLabel}
            </div>
          </div>
        </aside>

        <main style={styles.contentArea}>
          {/* Page header: title + one-line crumb */}
          <div style={styles.pageTitleRow}>
            <div>
              <div style={styles.crumb}>
                {config.hubTitle}
                {activeView !== 'hub' ? ` · ${activeItemMeta.group || ''}` : ''}
              </div>
              <h1 style={styles.pageTitle}>
                {activeView === 'hub' ? `สวัสดี, ${user.username}` : activeItemMeta.label}
              </h1>
            </div>

            {activeView !== 'hub' && (
              <button
                type="button"
                onClick={() => setActiveView('hub')}
                className="jstock-pill-btn"
              >
                ← ศูนย์ควบคุม
              </button>
            )}
          </div>

          {/* VIEW: HUB — status strip + 2-column (feature list | today panel) */}
          {activeView === 'hub' && (
            <>
              <div style={styles.statusStrip}>
                {statusChips.map((chip) => (
                  <div key={chip.key} className={`jstock-status-chip ${chip.tone}`}>
                    <strong>{chip.value}</strong>
                    <span>{chip.label}</span>
                  </div>
                ))}
              </div>

              <div style={styles.hubGrid}>
                <div style={styles.cardGrid}>
                  {visibleCards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => openView(card.id)}
                      className="jstock-card"
                    >
                      <div style={styles.cardIconWrap}>
                        <FeatureCardIcon name={card.icon} size={30} color="#6d28d9" />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={styles.cardTitleRow}>
                          <span style={styles.cardTitle}>{card.title}</span>
                          {card.badge && <span style={styles.cardBadge}>{card.badge}</span>}
                        </div>
                        <div style={styles.cardDesc}>{card.bullets.join(' · ')}</div>
                      </div>
                    </button>
                  ))}
                  {visibleCards.length === 0 && (
                    <div style={{ color: '#8a86ad', fontSize: '13px' }}>ไม่พบเมนูที่ตรงกับคำค้นหา</div>
                  )}
                </div>

                <aside style={styles.todayPanel}>
                  <h3 style={styles.todayTitle}>ความเคลื่อนไหวล่าสุด</h3>
                  {recentLogs.length === 0 ? (
                    <p style={styles.todayEmpty}>
                      ยังไม่มีกิจกรรมในรอบการใช้งานนี้ เริ่มจากเปิดบิลขายหรือรับสินค้าเข้าคลังได้เลย
                    </p>
                  ) : (
                    <ul style={styles.logList}>
                      {recentLogs.map((log) => (
                        <li key={log.id} style={styles.logItem}>
                          <span style={styles.logDot} />
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: '#1e1b4b' }}>{log.action}</div>
                            <div style={{ fontSize: '12px', color: '#6b6894' }}>
                              {log.actor} · {log.time}
                              {log.detail ? ` · ${log.detail}` : ''}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div style={styles.todayFooter}>
                    มูลค่าสต็อกคงเหลือรวม
                    <strong style={{ display: 'block', fontSize: '20px', color: '#5b21b6', marginTop: '2px' }}>
                      ฿{products.reduce((sum, p) => sum + (Number(p.stock) || 0) * (Number(p.price) || 0), 0).toLocaleString()}
                    </strong>
                  </div>
                </aside>
              </div>
            </>
          )}

          {/* VIEW: STORE ANALYTICS (Admin Only) */}
          {activeView === 'analytics' && isAdmin && (
            <OwnerDashboard
              user={user}
              onLogout={onLogout}
              products={products}
              setProducts={setProducts}
              categories={categories}
              setCategories={setCategories}
              orders={orders}
              restockRequests={restockRequests}
              purchaseOrders={purchaseOrders}
              embedded={true}
              canManageAll={true}
              onNavigateTab={handleNavigateTab}
              addLog={addLog}
              dbStatus={dbStatus}
              onRefreshDb={refreshFromDb}
            />
          )}

          {/* VIEW: SALES DASHBOARD */}
          {activeView === 'sales' && (
            <SalesDashboard
              user={user}
              onLogout={onLogout}
              products={products}
              setProducts={setProducts}
              customers={customers}
              orders={orders}
              setOrders={setOrders}
              salesRecords={salesRecords}
              setSalesRecords={setSalesRecords}
              restockRequests={restockRequests}
              setRestockRequests={setRestockRequests}
              embedded={true}
              canManageAll={isAdmin}
              addLog={addLog}
              dbStatus={dbStatus}
              onRefreshDb={refreshFromDb}
            />
          )}

          {/* VIEW: ACCOUNT DASHBOARD */}
          {activeView === 'account' && (
            <AccountDashboard
              user={user}
              onLogout={onLogout}
              products={products}
              orders={orders}
              setOrders={setOrders}
              customers={customers}
              setCustomers={setCustomers}
              purchaseOrders={purchaseOrders}
              embedded={true}
              canManageAll={isAdmin}
              addLog={addLog}
              dbStatus={dbStatus}
              onRefreshDb={refreshFromDb}
            />
          )}

          {/* VIEW: WAREHOUSE */}
          {(activeView === 'warehouse' || activeView === 'warehouse:confirm') && (
            <WarehouseReceiving
              key={activeView}
              user={user}
              onLogout={onLogout}
              products={products}
              setProducts={setProducts}
              categories={categories}
              setCategories={setCategories}
              purchaseOrders={purchaseOrders}
              setPurchaseOrders={setPurchaseOrders}
              orders={orders}
              setOrders={setOrders}
              restockRequests={restockRequests}
              setRestockRequests={setRestockRequests}
              embedded={true}
              canManageAll={isAdmin}
              addLog={addLog}
              activeTab={activeView === 'warehouse:confirm' ? 'confirm' : undefined}
              dbStatus={dbStatus}
              onRefreshDb={refreshFromDb}
            />
          )}

          {/* VIEW: COMPANY SETTINGS (Admin Only) */}
          {activeView === 'company' && isAdmin && (
            <CompanySettings addLog={addLog} />
          )}

          {/* VIEW: SYSTEM ADMIN PANEL */}
          {activeView === 'admin' && isAdmin && (
            <SystemAdminPanel
              user={user}
              products={products}
              setProducts={setProducts}
              categories={categories}
              setCategories={setCategories}
              customers={customers}
              setCustomers={setCustomers}
              orders={orders}
              setOrders={setOrders}
              salesRecords={salesRecords}
              setSalesRecords={setSalesRecords}
              restockRequests={restockRequests}
              setRestockRequests={setRestockRequests}
              purchaseOrders={purchaseOrders}
              setPurchaseOrders={setPurchaseOrders}
              users={users}
              setUsers={setUsers}
              activityLogs={activityLogs}
              addLog={addLog}
              onNavigateTab={handleNavigateTab}
              activeSection={adminSection}
              onSectionChange={setAdminSection}
              embeddedInShell={true}
              dbStatus={dbStatus}
              onRefreshDb={refreshFromDb}
            />
          )}

          {/* FOCUSED SUB-VIEW: SALES STOCK LOOKUP */}
          {activeView === 'sales:stock' && (
            <section style={styles.panel}>
              <div style={styles.panelHeader}>
                <h3 style={styles.panelTitle}>ตรวจสอบสต็อกสินค้าคงเหลือในคลัง</h3>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select
                    value={stockFilterCat}
                    onChange={(e) => setStockFilterCat(e.target.value)}
                    style={styles.select}
                  >
                    {filterCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => setActiveView('sales')} style={styles.accentBtn}>
                    ไปหน้าเปิดบิลขาย
                  </button>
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
                    <th style={styles.th}>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td style={styles.td}><strong>{p.id}</strong></td>
                      <td style={styles.td}>{p.name}</td>
                      <td style={styles.td}>{p.category}</td>
                      <td style={styles.td}>฿{p.price}</td>
                      <td style={{ ...styles.td, fontWeight: 'bold', color: p.stock > 0 ? '#16a34a' : '#dc2626' }}>
                        {p.stock} แพ็ค
                      </td>
                      <td style={styles.td}>
                        <span style={p.stock > 0 ? styles.badgeDone : styles.badgePending}>
                          {p.stock > 0 ? 'พร้อมขาย' : 'สินค้าหมด'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* FOCUSED SUB-VIEW: SALES CUSTOMERS / ACCOUNT VAT */}
          {(activeView === 'sales:customers' || activeView === 'account:vat') && (
            <section style={styles.panel}>
              <div style={styles.panelHeader}>
                <h3 style={styles.panelTitle}>ฐานข้อมูลลูกค้าและโปรไฟล์ภาษี (Customer VAT Profile)</h3>
              </div>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>รหัสลูกค้า</th>
                    <th style={styles.th}>ชื่อลูกค้า / บริษัท</th>
                    <th style={styles.th}>เงื่อนไขภาษี (VAT)</th>
                    <th style={styles.th}>เบอร์โทรศัพท์</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td style={styles.td}><strong>{c.id}</strong></td>
                      <td style={styles.td}>{c.name}</td>
                      <td style={{ ...styles.td, fontWeight: 'bold', color: '#5b21b6' }}>{c.vatType}</td>
                      <td style={styles.td}>{c.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* FOCUSED SUB-VIEW: SALES RESTOCK REQUESTS & WAREHOUSE REQUESTS */}
          {(activeView === 'sales:restock' || activeView === 'warehouse:requests') && (
            <section style={styles.panel}>
              <div style={styles.panelHeader}>
                <h3 style={styles.panelTitle}>รายการแจ้งเตือนสั่งซื้อสินค้าเพิ่มเข้าคลัง ({restockRequests.length})</h3>
                <button
                  type="button"
                  onClick={() => setActiveView(role === 'warehouse' ? 'warehouse' : 'sales')}
                  style={styles.accentBtn}
                >
                  {role === 'warehouse' ? 'ไปหน้าตรวจรับ (GR)' : 'ไปหน้าเปิดบิลขาย'}
                </button>
              </div>
              {restockRequests.length === 0 ? (
                <p style={{ margin: 0, color: '#6b6894', fontSize: '13.5px' }}>
                  ยังไม่มีรายการแจ้งเตือนสั่งซื้อสินค้าเพิ่มในขณะนี้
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
                      {role === 'warehouse' && <th style={styles.th}>ดำเนินการ</th>}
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
                        <td style={styles.td}>{req.time}</td>
                        {role === 'warehouse' && (
                          <td style={styles.td}>
                            <button
                              type="button"
                              onClick={() => handleConvertRequestToPo(req)}
                              style={styles.accentBtn}
                            >
                              + สร้างใบสั่งซื้อ (PO)
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {/* FOCUSED SUB-VIEW: ACCOUNT MONTHLY STOCK & COMPARISON REPORT */}
          {activeView === 'account:report' && (
            <AccountDashboard
              user={user}
              onLogout={onLogout}
              products={products}
              orders={orders}
              setOrders={setOrders}
              customers={customers}
              setCustomers={setCustomers}
              purchaseOrders={purchaseOrders}
              embedded={true}
              canManageAll={isAdmin}
              addLog={addLog}
              activeTab="report"
              dbStatus={dbStatus}
              onRefreshDb={refreshFromDb}
            />
          )}

          {/* FOCUSED SUB-VIEW: WAREHOUSE STOCK & CATEGORIES */}
          {activeView === 'warehouse:stock' && (
            <section style={styles.panel}>
              <div style={styles.panelHeader}>
                <h3 style={styles.panelTitle}>ยอดสต็อกคงเหลือ & จัดการหมวดหมู่สินค้า</h3>
                <select
                  value={stockFilterCat}
                  onChange={(e) => setStockFilterCat(e.target.value)}
                  style={styles.select}
                >
                  {filterCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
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
                  {filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td style={styles.td}><strong>{p.id}</strong></td>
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
                categories={categories}
                setCategories={setCategories}
                accentColor="#6d28d9"
                dbStatus={dbStatus}
                onRefreshDb={refreshFromDb}
              />
            </section>
          )}
        </main>
      </div>

      {/* HELP / GUIDE MODAL */}
      {showGuideModal && (
        <div style={styles.modalBackdrop} onClick={() => setShowGuideModal(false)}>
          <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px', color: '#1e1b4b', fontSize: '17px' }}>
              คู่มือการใช้งานระบบ ({config.badge})
            </h3>
            <ul style={{ margin: '0 0 16px', paddingLeft: '18px', fontSize: '13.5px', lineHeight: '1.7', color: '#1e1b4b' }}>
              <li>คลิกที่การ์ดเมนูไอคอนสีม่วงแต่ละใบ หรือเลือกจากแถบเมนูด้านซ้ายและด้านบนเพื่อเข้าสู่การทำงานนั้นทันที</li>
              <li>สามารถกดปุ่ม <strong>← ศูนย์ควบคุม</strong> หรือคลิกที่โลโก้ J-Stock ด้านซ้ายบนเพื่อกลับมาหน้าการ์ดเมนูได้ตลอดเวลา</li>
            </ul>
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              style={styles.modalCloseBtn}
            >
              เข้าใจแล้ว
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  shell: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#faf8ff',
  },
  topBar: {
    height: '60px',
    backgroundColor: 'rgba(255,255,255,0.92)',
    backdropFilter: 'blur(8px)',
    borderBottom: '1px solid #ece7fb',
    padding: '0 22px',
    display: 'grid',
    gridTemplateColumns: 'auto minmax(220px, 420px) auto',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '16px',
    position: 'sticky',
    top: 0,
    zIndex: 30,
  },
  brandBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    padding: '4px 6px',
    whiteSpace: 'nowrap',
  },
  brandText: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#1e1b4b',
    letterSpacing: '-0.4px',
  },
  rolePill: {
    background: 'linear-gradient(135deg, #ede9fe, #f5f3ff)',
    color: '#5b21b6',
    fontSize: '11px',
    fontWeight: '700',
    padding: '3px 10px',
    borderRadius: '999px',
    border: '1px solid #ddd6fe',
  },
  topRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    flexShrink: 0,
  },
  userBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    background: '#faf8ff',
    border: '1px solid #ece7fb',
    padding: '4px 10px 4px 4px',
    borderRadius: '999px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '500',
    color: '#1e1b4b',
  },
  dropdown: {
    position: 'absolute',
    right: 0,
    top: '120%',
    width: '230px',
    backgroundColor: '#ffffff',
    border: '1px solid #ece7fb',
    borderRadius: '14px',
    boxShadow: '0 18px 40px -12px rgba(76, 29, 149, 0.25)',
    overflow: 'hidden',
    zIndex: 50,
  },
  dropdownHeader: {
    padding: '12px 14px',
    backgroundColor: '#faf9ff',
    borderBottom: '1px solid #ddd6fe',
  },
  dropdownItem: {
    width: '100%',
    textAlign: 'left',
    background: '#ffffff',
    border: 'none',
    padding: '10px 14px',
    fontSize: '13px',
    color: '#1e1b4b',
    cursor: 'pointer',
  },
  bodyWrap: {
    flex: 1,
    display: 'flex',
    minHeight: 'calc(100vh - 60px)',
  },
  sidebar: {
    width: '248px',
    flexShrink: 0,
    backgroundColor: '#ffffff',
    borderRight: '1px solid #ece7fb',
    display: 'flex',
    flexDirection: 'column',
    position: 'sticky',
    top: '60px',
    height: 'calc(100vh - 60px)',
    overflowY: 'auto',
  },
  searchInput: {
    flex: 1,
    border: 'none',
    background: 'transparent',
    fontSize: '13px',
    outline: 'none',
    color: '#1e1b4b',
    minWidth: 0,
  },
  sidebarList: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    padding: '14px 0 12px',
  },
  sidebarFooter: {
    padding: '14px 18px',
    borderTop: '1px solid #f1edfc',
    backgroundColor: '#faf8ff',
  },
  sidebarCompanyBanner: {
    padding: '14px 18px 12px',
    borderBottom: '1px solid #f1edfc',
    backgroundColor: '#faf8ff',
  },
  sidebarCompanyApp: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#6d28d9',
    letterSpacing: '0.2px',
  },
  sidebarCompanyName: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#1e1b4b',
    lineHeight: '1.45',
    marginTop: '3px',
  },
  contentArea: {
    flex: 1,
    padding: '26px 34px 44px',
    minWidth: 0,
    maxWidth: '1320px',
  },
  pageTitleRow: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    marginBottom: '22px',
  },
  pageTitle: {
    margin: '2px 0 0',
    fontSize: '24px',
    fontWeight: '800',
    letterSpacing: '-0.4px',
    color: '#1e1b4b',
  },
  cardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '14px',
    alignContent: 'start',
  },
  cardIconWrap: {
    width: '52px',
    height: '52px',
    flexShrink: 0,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: '14px',
    background: 'linear-gradient(135deg, #f5f3ff, #ede9fe)',
  },
  cardTitleRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    marginBottom: '4px',
  },
  cardTitle: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#1e1b4b',
  },
  cardBadge: {
    background: 'linear-gradient(135deg, #6d28d9, #7c3aed)',
    color: '#ffffff',
    fontSize: '10.5px',
    fontWeight: '700',
    padding: '2px 9px',
    borderRadius: '999px',
  },
  panel: {
    backgroundColor: '#ffffff',
    padding: '22px',
    borderRadius: '16px',
    border: '1px solid #ece7fb',
    boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)',
  },
  panelHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '10px',
    marginBottom: '14px',
  },
  panelTitle: {
    margin: 0,
    fontSize: '16px',
    color: '#1e1b4b',
  },
  select: {
    padding: '7px 10px',
    borderRadius: '6px',
    border: '1px solid #ddd6fe',
    fontSize: '13px',
    backgroundColor: '#ffffff',
  },
  accentBtn: {
    backgroundColor: '#6d28d9',
    color: '#ffffff',
    border: 'none',
    padding: '8px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
  },
  th: {
    textAlign: 'left',
    padding: '10px',
    backgroundColor: '#faf9ff',
    borderBottom: '1px solid #ddd6fe',
    color: '#4b4876',
  },
  td: {
    padding: '10px',
    borderBottom: '1px solid #f5f3ff',
  },
  badgeDone: {
    backgroundColor: '#dcfce7',
    color: '#166534',
    padding: '3px 8px',
    borderRadius: '999px',
    fontSize: '12px',
  },
  badgePending: {
    backgroundColor: '#fef3c7',
    color: '#92400e',
    padding: '3px 8px',
    borderRadius: '999px',
    fontSize: '12px',
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(30, 27, 75, 0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: '16px',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: '10px',
    padding: '24px',
    maxWidth: '480px',
    width: '100%',
    boxShadow: '0 15px 35px rgba(30, 27, 75, 0.2)',
  },
  modalCloseBtn: {
    backgroundColor: '#6d28d9',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    padding: '9px 18px',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer',
    width: '100%',
  },
  brandMark: {
    width: '30px',
    height: '30px',
    borderRadius: '9px',
    background: 'linear-gradient(135deg, #6d28d9, #8b5cf6)',
    color: '#ffffff',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: '800',
    fontSize: '16px',
  },
  searchWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#faf8ff',
    border: '1px solid #ece7fb',
    borderRadius: '12px',
    padding: '0 12px',
    height: '38px',
  },
  statusPill: {
    border: '1px solid',
    padding: '5px 11px',
    borderRadius: '999px',
    fontSize: '11.5px',
    fontWeight: '600',
    cursor: 'pointer',
    marginRight: '6px',
  },
  avatar: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #6d28d9, #8b5cf6)',
    color: '#ffffff',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '12px',
    fontWeight: '700',
  },
  userName: {
    maxWidth: '150px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  sidebarGroup: { marginBottom: '10px' },
  crumb: { fontSize: '12px', fontWeight: '600', color: '#8a86ad', letterSpacing: '0.3px' },
  statusStrip: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '10px',
    marginBottom: '18px',
  },
  hubGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1.75fr) minmax(280px, 1fr)',
    gap: '20px',
    alignItems: 'start',
  },
  cardDesc: { fontSize: '12.5px', color: '#6b6894', lineHeight: '1.55' },
  todayPanel: {
    backgroundColor: '#ffffff',
    border: '1px solid #ece7fb',
    borderRadius: '16px',
    padding: '20px',
    boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)',
  },
  todayTitle: { margin: '0 0 12px', fontSize: '14.5px', color: '#1e1b4b' },
  todayEmpty: { margin: 0, fontSize: '12.5px', color: '#6b6894', lineHeight: '1.6' },
  logList: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '12px' },
  logItem: { display: 'flex', gap: '10px', alignItems: 'flex-start' },
  logDot: { width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#8b5cf6', marginTop: '6px', flexShrink: 0 },
  todayFooter: {
    marginTop: '18px',
    paddingTop: '14px',
    borderTop: '1px dashed #ddd6fe',
    fontSize: '12px',
    color: '#6b6894',
  },
};

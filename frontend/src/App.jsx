import React, { useEffect, useState, useCallback } from 'react';
import {
  initialProducts,
  initialCategories,
  initialCustomers,
  initialQuotations,
  initialOrders,
  initialReceipts,
  initialPurchaseOrders,
  initialUsers,
} from './data/mockData';
import { api } from './api/client';
import Login from './pages/Login';
import RoleWorkspace from './pages/RoleWorkspace';

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [customers, setCustomers] = useState(initialCustomers);
  const [orders, setOrders] = useState(initialOrders);
  const [salesRecords, setSalesRecords] = useState([]);
  const [quotations, setQuotations] = useState(initialQuotations);
  const [receipts, setReceipts] = useState(initialReceipts);
  const [restockRequests, setRestockRequests] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState(initialPurchaseOrders);
  const [users, setUsers] = useState(initialUsers);
  const [activityLogs, setActivityLogs] = useState([]);

  const [dbStatus, setDbStatus] = useState('connecting');
  const [dbError, setDbError] = useState('');

  const addLog = useCallback((action, detail = '', actorOverride = null) => {
    const time = new Date().toLocaleTimeString('th-TH');
    setActivityLogs((prev) => [
      {
        id: prev.length + 1,
        time,
        actor: actorOverride || currentUser?.username || 'ระบบ',
        action,
        detail,
      },
      ...prev,
    ]);
  }, [currentUser]);

  const refreshFromDb = useCallback(async () => {
    try {
      setDbStatus('connecting');
      const data = await api.bootstrap();
      setProducts(data.products || []);
      setCategories(data.categories || []);
      setCustomers(data.customers || []);
      setOrders(data.salesOrders || []);
      setSalesRecords(data.salesOrders || []);
      setQuotations(data.quotations || []);
      setReceipts(data.receipts || []);
      setPurchaseOrders(data.purchaseOrders || []);
      setUsers(data.users || []);
      setDbStatus('connected');
      setDbError('');
      return true;
    } catch (err) {
      setDbStatus('offline');
      setDbError(err.message || 'ไม่สามารถเชื่อมต่อ Backend (FastAPI / MySQL-MariaDB) ได้');
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .bootstrap()
      .then((data) => {
        if (!active) return;
        setProducts(data.products || []);
        setCategories(data.categories || []);
        setCustomers(data.customers || []);
        setOrders(data.salesOrders || []);
        setSalesRecords(data.salesOrders || []);
        setQuotations(data.quotations || []);
        setReceipts(data.receipts || []);
        setPurchaseOrders(data.purchaseOrders || []);
        setUsers(data.users || []);
        setDbStatus('connected');
        setDbError('');
      })
      .catch((err) => {
        if (!active) return;
        setDbStatus('offline');
        setDbError(err.message || 'ไม่สามารถเชื่อมต่อ Backend (FastAPI / MySQL-MariaDB) ได้');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleInitDb = async () => {
    try {
      await api.initDb();
      await refreshFromDb();
      addLog('สร้างฐานข้อมูล MySQL/MariaDB', 'jstock_db (10 ตาราง)');
      alert('สร้างฐานข้อมูล jstock_db และข้อมูลตัวอย่างใน MySQL/MariaDB เรียบร้อยแล้ว');
    } catch (err) {
      alert(`ไม่สามารถสร้างฐานข้อมูลได้: ${err.message}`);
    }
  };

  if (!currentUser) {
    return (
      <Login
        users={users}
        dbStatus={dbStatus}
        dbError={dbError}
        onRetryDb={refreshFromDb}
        onInitDb={handleInitDb}
        onLogin={(userData) => {
          setCurrentUser(userData);
          addLog('เข้าสู่ระบบ', `ตำแหน่ง: ${userData.role}`, userData.username);
        }}
      />
    );
  }

  const handleLogout = () => {
    addLog('ออกจากระบบ', currentUser.role);
    setCurrentUser(null);
  };

  const validRoles = ['admin', 'sales', 'account', 'warehouse'];
  if (!validRoles.includes(currentUser.role)) {
    return (
      <Login
        users={users}
        dbStatus={dbStatus}
        dbError={dbError}
        onRetryDb={refreshFromDb}
        onInitDb={handleInitDb}
        onLogin={(userData) => setCurrentUser(userData)}
      />
    );
  }

  return (
    <RoleWorkspace
      user={currentUser}
      onLogout={handleLogout}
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
      quotations={quotations}
      receipts={receipts}
      restockRequests={restockRequests}
      setRestockRequests={setRestockRequests}
      purchaseOrders={purchaseOrders}
      setPurchaseOrders={setPurchaseOrders}
      users={users}
      setUsers={setUsers}
      activityLogs={activityLogs}
      addLog={addLog}
      dbStatus={dbStatus}
      dbError={dbError}
      refreshFromDb={refreshFromDb}
      onInitDb={handleInitDb}
    />
  );
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  initDb: () => request('/init-db', { method: 'POST' }),
  bootstrap: () => request('/bootstrap'),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  // Products & Categories
  createProduct: (payload) =>
    request('/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id, payload) =>
    request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  restockProduct: (id, qty) =>
    request(`/products/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify({ qty }),
    }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  renameCategory: (oldName, newName) =>
    request('/categories/rename', {
      method: 'POST',
      body: JSON.stringify({ oldName, newName }),
    }),

  // Customers
  createCustomer: (payload) =>
    request('/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id, payload) =>
    request(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: 'DELETE' }),

  // Quotations & Sales Orders
  createQuotation: (payload) =>
    request('/quotations', { method: 'POST', body: JSON.stringify(payload) }),
  createSalesOrder: (payload) =>
    request('/sales-orders', { method: 'POST', body: JSON.stringify(payload) }),
  paySalesOrder: (orderId, amount) =>
    request(`/sales-orders/${orderId}/pay`, {
      method: 'POST',
      body: JSON.stringify(amount !== undefined ? { amount } : {}),
    }),
  confirmDelivery: (orderId) =>
    request(`/sales-orders/${orderId}/confirm-delivery`, { method: 'POST' }),
  deliverBackorder: (orderId) =>
    request(`/sales-orders/${orderId}/deliver-backorder`, { method: 'POST' }),
  deleteSalesOrder: (orderId) =>
    request(`/sales-orders/${orderId}`, { method: 'DELETE' }),

  // Purchase Orders & Goods Receipts
  createPurchaseOrder: (payload) =>
    request('/purchase-orders', { method: 'POST', body: JSON.stringify(payload) }),
  receivePurchaseOrder: (poNo, payload) =>
    request(`/purchase-orders/${poNo}/receive`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePurchaseOrder: (poNo) =>
    request(`/purchase-orders/${poNo}`, { method: 'DELETE' }),

  // Users
  createUser: (payload) =>
    request('/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id, payload) =>
    request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteUser: (id) => request(`/users/${id}`, { method: 'DELETE' }),
};

import React, { useState } from 'react';
import { api } from '../api/client';

const NEW_CATEGORY_OPTION = '__NEW_CATEGORY__';

export default function ProductCategoryManager({
  products,
  setProducts,
  categories,
  setCategories,
  accentColor = '#5b21b6',
  allowDeleteCategory = false,
  dbStatus = 'offline',
  onRefreshDb,
}) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newProductName, setNewProductName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(categories[0] || '');
  const [inlineCategoryName, setInlineCategoryName] = useState('');
  const [newProductStock, setNewProductStock] = useState(10);
  const [newProductPrice, setNewProductPrice] = useState(100);

  const handleDeleteCategory = (cat) => {
    if (categories.length <= 1) {
      alert('ต้องมีหมวดหมู่สินค้าอย่างน้อย 1 หมวดหมู่ในระบบ');
      return;
    }
    const usedCount = products.filter((p) => p.category === cat).length;
    const fallbackCategory = categories.find((c) => c !== cat);
    const msg =
      usedCount > 0
        ? `หมวดหมู่ "${cat}" มีสินค้าอยู่ ${usedCount} รายการ หากลบ ระบบจะย้ายสินค้าเหล่านั้นไปที่ "${fallbackCategory}" ต้องการลบหรือไม่?`
        : `ต้องการลบหมวดหมู่ "${cat}" ออกจากระบบหรือไม่?`;
    if (!window.confirm(msg)) return;

    if (usedCount > 0) {
      setProducts(
        products.map((p) =>
          p.category === cat ? { ...p, category: fallbackCategory } : p
        )
      );
    }
    const updatedCats = categories.filter((c) => c !== cat);
    setCategories(updatedCats);
    if (selectedCategory === cat) {
      setSelectedCategory(updatedCats[0] || '');
    }
  };

  const registerCategory = (rawName) => {
    const trimmed = rawName.trim();
    if (!trimmed) return null;

    const existing = categories.find(
      (cat) => cat.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;

    setCategories([...categories, trimmed]);
    return trimmed;
  };

  const handleAddCategory = (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      alert('กรุณากรอกชื่อหมวดหมู่สินค้าใหม่');
      return;
    }

    const exists = categories.some(
      (cat) => cat.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      alert(`หมวดหมู่ "${trimmed}" มีอยู่ในระบบแล้ว`);
      return;
    }

    const savedCategory = registerCategory(trimmed);
    setSelectedCategory(savedCategory);
    setNewCategoryName('');
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    const trimmedName = newProductName.trim();
    if (!trimmedName) {
      alert('กรุณากรอกชื่อสินค้า');
      return;
    }

    const targetCategory =
      selectedCategory === NEW_CATEGORY_OPTION
        ? registerCategory(inlineCategoryName)
        : selectedCategory;

    if (!targetCategory) {
      alert('กรุณาเลือกหรือระบุชื่อหมวดหมู่สินค้า');
      return;
    }

    const stockVal = Math.max(0, Number(newProductStock) || 0);
    const priceVal = Math.max(0, Number(newProductPrice) || 0);

    if (dbStatus === 'connected') {
      try {
        await api.createProduct({
          name: trimmedName,
          category: targetCategory,
          unit: 'แพ็ค',
          stock: stockVal,
          price: priceVal,
        });
        await onRefreshDb?.();
        setNewProductName('');
        setSelectedCategory(targetCategory);
        setInlineCategoryName('');
        return;
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const nextNumber = products.reduce((maxNum, item) => {
      const match = /^P(\d+)$/.exec(item.id);
      return match ? Math.max(maxNum, Number(match[1])) : maxNum;
    }, products.length) + 1;

    const newItem = {
      id: `P${String(nextNumber).padStart(3, '0')}`,
      name: trimmedName,
      category: targetCategory,
      stock: stockVal,
      exported: 0,
      price: priceVal,
    };

    setProducts([...products, newItem]);
    setNewProductName('');
    setSelectedCategory(targetCategory);
    setInlineCategoryName('');
  };

  return (
    <div style={styles.wrapper}>
      {/* ส่วนจัดการหมวดหมู่สินค้า */}
      <div style={styles.categoryBox}>
        <div style={styles.categoryHeader}>
          <strong style={{ fontSize: '14px', color: '#1e1b4b' }}>
            หมวดหมู่สินค้าในระบบ ({categories.length} หมวดหมู่)
          </strong>
          <form onSubmit={handleAddCategory} style={styles.inlineForm}>
            <input
              type="text"
              placeholder="ชื่อหมวดหมู่สินค้าใหม่..."
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              style={styles.input}
            />
            <button
              type="submit"
              style={{ ...styles.catBtn, backgroundColor: accentColor }}
            >
              + เพิ่มหมวดหมู่ใหม่
            </button>
          </form>
        </div>

        <div style={styles.chipRow}>
          {categories.map((cat) => {
            const count = products.filter((p) => p.category === cat).length;
            return (
              <span key={cat} style={styles.chip}>
                {cat} <small style={{ color: '#6b6894' }}>({count})</small>
                {allowDeleteCategory && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat)}
                    style={styles.chipDeleteBtn}
                    title={`ลบหมวดหมู่ ${cat}`}
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
        </div>
      </div>

      {/* ฟอร์มเพิ่มรายการสินค้าใหม่ */}
      <form onSubmit={handleAddProduct} style={styles.addForm}>
        <strong style={{ fontSize: '14px', color: '#1e1b4b' }}>
          เพิ่มรายการสินค้าใหม่:
        </strong>
        <input
          type="text"
          placeholder="ชื่อสินค้า (เช่น กระดาษเช็ดหน้าสำหรับห้องพัก)..."
          value={newProductName}
          onChange={(e) => setNewProductName(e.target.value)}
          style={{ ...styles.input, flex: 1.5, minWidth: '200px' }}
        />

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          style={styles.select}
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
          <option value={NEW_CATEGORY_OPTION}>+ เพิ่มหมวดหมู่ใหม่...</option>
        </select>

        {selectedCategory === NEW_CATEGORY_OPTION && (
          <input
            type="text"
            placeholder="ระบุชื่อหมวดหมู่ใหม่..."
            value={inlineCategoryName}
            onChange={(e) => setInlineCategoryName(e.target.value)}
            style={{ ...styles.input, minWidth: '160px' }}
          />
        )}

        <input
          type="number"
          min="0"
          placeholder="จำนวนแพ็ค"
          value={newProductStock}
          onChange={(e) => setNewProductStock(e.target.value)}
          style={{ ...styles.input, width: '100px' }}
          title="จำนวนสต็อกเริ่มต้น (แพ็ค)"
        />
        <input
          type="number"
          min="0"
          placeholder="ราคา/แพ็ค"
          value={newProductPrice}
          onChange={(e) => setNewProductPrice(e.target.value)}
          style={{ ...styles.input, width: '100px' }}
          title="ราคาต่อแพ็ค (บาท)"
        />
        <button
          type="submit"
          style={{ ...styles.primaryBtn, backgroundColor: accentColor }}
        >
          + บันทึกสินค้า
        </button>
      </form>
    </div>
  );
}

const styles = {
  wrapper: {
    marginTop: '16px',
    paddingTop: '16px',
    borderTop: '1px solid #ddd6fe',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  categoryBox: {
    backgroundColor: '#faf8ff',
    border: '1px solid #ddd6fe',
    borderRadius: '8px',
    padding: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  categoryHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '10px',
  },
  inlineForm: {
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  chipRow: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
  },
  chip: {
    backgroundColor: '#fff',
    border: '1px solid #ddd6fe',
    borderRadius: '999px',
    padding: '4px 10px',
    fontSize: '12.5px',
    color: '#1e1b4b',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
  },
  chipDeleteBtn: {
    border: 'none',
    backgroundColor: '#fee2e2',
    color: '#dc2626',
    borderRadius: '999px',
    width: '18px',
    height: '18px',
    lineHeight: '16px',
    textAlign: 'center',
    padding: 0,
    cursor: 'pointer',
    fontWeight: 'bold',
    fontSize: '12px',
  },
  addForm: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  input: {
    padding: '8px 10px',
    borderRadius: '10px',
    border: '1px solid #ddd6fe',
    fontSize: '13.5px',
  },
  select: {
    padding: '8px 10px',
    borderRadius: '10px',
    border: '1px solid #ddd6fe',
    fontSize: '13.5px',
    backgroundColor: '#fff',
  },
  catBtn: {
    color: '#fff',
    border: 'none',
    padding: '8px 12px',
    borderRadius: '10px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 'bold',
  },
  primaryBtn: {
    color: '#fff',
    border: 'none',
    padding: '8px 16px',
    borderRadius: '10px',
    cursor: 'pointer',
    fontSize: '13.5px',
    fontWeight: 'bold',
  },
};

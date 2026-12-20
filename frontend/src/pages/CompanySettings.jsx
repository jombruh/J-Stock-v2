import React, { useState } from 'react';
import {
  getCompanyInfo,
  saveCompanyInfo,
  resetCompanyInfo,
} from '../data/shopInfo';

export default function CompanySettings({ addLog }) {
  const [form, setForm] = useState(() => getCompanyInfo());
  const [savedNotice, setSavedNotice] = useState('');

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (savedNotice) setSavedNotice('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.legalName.trim()) {
      alert('กรุณากรอกชื่อบริษัท');
      return;
    }
    if (!form.address.trim()) {
      alert('กรุณากรอกที่อยู่บริษัท');
      return;
    }
    const saved = saveCompanyInfo(form);
    setForm(saved);
    setSavedNotice('บันทึกข้อมูลบริษัทเรียบร้อยแล้ว — อัปเดตบน Sidebar และหัวเอกสารบิลทุกประเภททันที');
    addLog?.('แก้ไขข้อมูลบริษัท', saved.legalName);
  };

  const handleReset = () => {
    if (!window.confirm('ต้องการคืนค่าข้อมูลบริษัทกลับเป็นค่าเริ่มต้น (บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่)) หรือไม่?')) {
      return;
    }
    const restored = resetCompanyInfo();
    setForm(restored);
    setSavedNotice('คืนค่าข้อมูลบริษัทเป็นค่าเริ่มต้นเรียบร้อยแล้ว');
    addLog?.('คืนค่าข้อมูลบริษัทเริ่มต้น', restored.legalName);
  };

  return (
    <div style={styles.grid}>
      {/* ฟอร์มแก้ไขข้อมูลบริษัท */}
      <section style={styles.panel}>
        <div style={styles.header}>
          <h3 style={styles.title}>ตั้งค่าข้อมูลบริษัทผู้ออกเอกสาร</h3>
          <p style={styles.subtitle}>
            ข้อมูลนี้จะแสดงบน Sidebar ของระบบ และใช้บนหัวกระดาษกับบล็อกลงนามของเอกสารทุกประเภท (QT, INV, DO, RC)
          </p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label htmlFor="company-legal-name" style={styles.label}>
              ชื่อบริษัท (สำหรับออกเอกสาร)
            </label>
            <input
              id="company-legal-name"
              type="text"
              value={form.legalName}
              onChange={handleChange('legalName')}
              placeholder="เช่น บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่)"
              style={styles.input}
              required
            />
          </div>

          <div style={styles.field}>
            <label htmlFor="company-address" style={styles.label}>
              ที่อยู่สำนักงาน / สถานประกอบการ
            </label>
            <textarea
              id="company-address"
              rows={3}
              value={form.address}
              onChange={handleChange('address')}
              placeholder="ระบุที่อยู่สำหรับพิมพ์บนหัวเอกสาร"
              style={{ ...styles.input, resize: 'vertical', lineHeight: '1.5' }}
              required
            />
          </div>

          <div style={styles.twoCol}>
            <div style={styles.field}>
              <label htmlFor="company-tax-id" style={styles.label}>
                เลขประจำตัวผู้เสียภาษี (13 หลัก)
              </label>
              <input
                id="company-tax-id"
                type="text"
                value={form.taxId}
                onChange={handleChange('taxId')}
                placeholder="0 8355 67014 29 8"
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label htmlFor="company-phone" style={styles.label}>
                เบอร์โทรศัพท์
              </label>
              <input
                id="company-phone"
                type="text"
                value={form.phone}
                onChange={handleChange('phone')}
                placeholder="076-384-920"
                style={styles.input}
              />
            </div>
          </div>

          <div style={styles.twoCol}>
            <div style={styles.field}>
              <label htmlFor="company-email" style={styles.label}>
                อีเมลติดต่อ / ฝ่ายบัญชี
              </label>
              <input
                id="company-email"
                type="email"
                value={form.email}
                onChange={handleChange('email')}
                placeholder="sales@jstock-phuket.example"
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label htmlFor="company-website" style={styles.label}>
                เว็บไซต์ (ไม่บังคับ)
              </label>
              <input
                id="company-website"
                type="text"
                value={form.website}
                onChange={handleChange('website')}
                placeholder="www.jstock-phuket.example"
                style={styles.input}
              />
            </div>
          </div>

          {savedNotice && <div style={styles.successBox}>{savedNotice}</div>}

          <div style={styles.btnRow}>
            <button type="submit" style={styles.primaryBtn}>
              บันทึกข้อมูลบริษัท
            </button>
            <button type="button" onClick={handleReset} style={styles.secondaryBtn}>
              คืนค่าเริ่มต้น
            </button>
          </div>
        </form>
      </section>

      {/* พรีวิวตัวอย่างหัวกระดาษและบล็อกลงนาม */}
      <section style={styles.panel}>
        <h3 style={{ ...styles.title, marginBottom: '12px' }}>
          ตัวอย่างการแสดงผลบนหัวเอกสาร & บล็อกลงนาม
        </h3>

        <div style={styles.previewBox}>
          <div style={styles.previewBar} />
          <div style={styles.previewHead}>
            <div style={styles.previewLogo}>J</div>
            <div>
              <div style={styles.previewBrand}>{form.brand || 'J-Stock'}</div>
              <div style={styles.previewLegal}>
                {form.legalName || 'บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่)'}
              </div>
            </div>
          </div>
          <div style={styles.previewMeta}>
            <div>{form.address || '-'}</div>
            <div>
              เลขประจำตัวผู้เสียภาษี: <strong>{form.taxId || '-'}</strong>
            </div>
            <div>
              โทร: {form.phone || '-'} · อีเมล: {form.email || '-'}
            </div>
          </div>

          <div style={styles.previewSigWrap}>
            <div style={styles.previewSigLine} />
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#1e1b4b' }}>
              ผู้มีอำนาจลงนาม
            </div>
            <div style={{ fontSize: '11px', color: '#5b21b6', marginTop: '2px' }}>
              ในนาม {form.legalName || 'บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่)'}
            </div>
          </div>
        </div>

        <p style={styles.hint}>
          • ชื่อแอปพลิเคชันยังคงเป็น <strong>J-Stock</strong> เหมือนเดิม<br />
          • การเปลี่ยนแปลงถูกบันทึกในเบราว์เซอร์ (<code>localStorage</code>) และซิงก์เข้า Sidebar + เอกสาร <code>QT / INV / DO / RC</code> ทันที
        </p>
      </section>
    </div>
  );
}

const styles = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)',
    gap: '20px',
    alignItems: 'start',
  },
  panel: {
    backgroundColor: '#ffffff',
    padding: '22px',
    borderRadius: '16px',
    border: '1px solid #ece7fb',
    boxShadow: '0 1px 2px rgba(76, 29, 149, 0.04), 0 10px 28px -14px rgba(76, 29, 149, 0.14)',
  },
  header: { marginBottom: '18px' },
  title: { margin: '0 0 6px', fontSize: '16.5px', color: '#1e1b4b' },
  subtitle: { margin: 0, fontSize: '13px', color: '#6b6894', lineHeight: '1.55' },
  form: { display: 'flex', flexDirection: 'column', gap: '14px' },
  twoCol: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
  field: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '13px', fontWeight: 600, color: '#1e1b4b' },
  input: {
    padding: '10px 12px',
    borderRadius: '10px',
    border: '1px solid #ddd6fe',
    fontSize: '13.5px',
    color: '#1e1b4b',
    backgroundColor: '#faf8ff',
  },
  successBox: {
    backgroundColor: '#f0fdf4',
    border: '1px solid #86efac',
    color: '#166534',
    padding: '10px 12px',
    borderRadius: '10px',
    fontSize: '13px',
    fontWeight: 600,
  },
  btnRow: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '4px' },
  primaryBtn: {
    backgroundColor: '#6d28d9',
    color: '#ffffff',
    border: 'none',
    padding: '10px 18px',
    borderRadius: '10px',
    fontSize: '13.5px',
    fontWeight: 700,
    cursor: 'pointer',
  },
  secondaryBtn: {
    backgroundColor: '#f5f3ff',
    color: '#5b21b6',
    border: '1px solid #ddd6fe',
    padding: '10px 16px',
    borderRadius: '10px',
    fontSize: '13.5px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  previewBox: {
    border: '1px solid #ddd6fe',
    borderRadius: '10px',
    padding: '16px',
    backgroundColor: '#ffffff',
  },
  previewBar: {
    height: '4px',
    borderRadius: '999px',
    background: 'linear-gradient(90deg, #1e1b4b 0%, #4c1d95 55%, #7c3aed 100%)',
    marginBottom: '12px',
  },
  previewHead: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginBottom: '8px',
  },
  previewLogo: {
    width: '36px',
    height: '36px',
    borderRadius: '9px',
    background: 'linear-gradient(135deg, #1e1b4b 0%, #5b21b6 100%)',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 800,
    fontSize: '19px',
    flexShrink: 0,
  },
  previewBrand: { fontSize: '16px', fontWeight: 800, color: '#1e1b4b', lineHeight: '1.15' },
  previewLegal: { fontSize: '12.5px', fontWeight: 700, color: '#4c1d95', marginTop: '2px' },
  previewMeta: {
    fontSize: '11.5px',
    color: '#4b4876',
    lineHeight: '1.55',
    paddingBottom: '14px',
    borderBottom: '1px dashed #ddd6fe',
  },
  previewSigWrap: {
    marginTop: '14px',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  previewSigLine: {
    width: '180px',
    height: '26px',
    borderBottom: '1px solid #4b4876',
    marginBottom: '6px',
  },
  hint: {
    margin: '14px 0 0',
    fontSize: '12px',
    color: '#6b6894',
    lineHeight: '1.65',
  },
};

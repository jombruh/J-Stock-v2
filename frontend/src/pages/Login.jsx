import React, { useState } from 'react';
import { api } from '../api/client';
import { useCompanyInfo } from '../hooks/useCompanyInfo';

const HIGHLIGHTS = [
  {
    title: 'จัดการสต็อกหน่วยแพ็ค',
    desc: 'ติดตามยอดคงเหลือ ตัดสต็อกส่งบางส่วน และแจ้งเตือนสินค้าขาดได้ทันที',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
    ),
  },
  {
    title: 'แยกสิทธิ์ 4 แผนกอัตโนมัติ',
    desc: 'รองรับ Admin, Sales, Account และ Warehouse จากบัญชีที่เข้าสู่ระบบ',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
  {
    title: 'ออกเอกสารบิลครบวงจร',
    desc: 'เชื่อมโยงใบเสนอราคา (QT), ใบแจ้งหนี้ (INV), ใบส่งของ (DO) และใบเสร็จ (RC)',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="8" y1="13" x2="16" y2="13" />
        <line x1="8" y1="17" x2="13" y2="17" />
      </svg>
    ),
  },
];

export default function Login({
  onLogin,
  users = [],
  dbStatus = 'offline',
  dbError = '',
  onRetryDb,
  onInitDb,
}) {
  const companyInfo = useCompanyInfo();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = username.trim();
    const trimmedPass = password.trim();
    if (!trimmedName || !trimmedPass) {
      setErrorMsg('กรุณากรอกชื่อผู้ใช้งาน/อีเมล และรหัสผ่าน');
      return;
    }

    if (dbStatus === 'connected') {
      try {
        setSubmitting(true);
        const userFromDb = await api.login({
          username: trimmedName,
          password: trimmedPass,
        });
        onLogin(userFromDb);
        return;
      } catch (err) {
        setErrorMsg(err.message || 'เข้าสู่ระบบไม่สำเร็จ');
        return;
      } finally {
        setSubmitting(false);
      }
    }

    // Fallback offline mode: ดึงสิทธิ์/บทบาทอัตโนมัติจากข้อมูลผู้ใช้ใน mockData.js
    const lowerName = trimmedName.toLowerCase();
    const matched =
      users.find((u) => u.username.toLowerCase() === lowerName) ||
      users.find((u) => u.role.toLowerCase() === lowerName);

    if (!matched) {
      setErrorMsg('ไม่พบบัญชีผู้ใช้งานนี้ในระบบ (โหมดออฟไลน์ใช้: admin, sales, account หรือ warehouse — รหัสผ่าน 1234)');
      return;
    }
    if (matched.active === false) {
      setErrorMsg('บัญชีผู้ใช้งานนี้ถูกระงับการใช้งานชั่วคราว');
      return;
    }
    if (trimmedPass !== '1234' && trimmedPass !== 'hash_1234') {
      setErrorMsg('รหัสผ่านไม่ถูกต้อง');
      return;
    }

    onLogin({
      id: matched.id,
      username: matched.username,
      role: matched.role,
      isSuperUser: matched.role === 'admin',
    });
  };

  const statusDotColor =
    dbStatus === 'connected'
      ? '#16a34a'
      : dbStatus === 'connecting'
      ? '#f59e0b'
      : '#d97706';

  const statusLabel =
    dbStatus === 'connected'
      ? 'jstock_db เชื่อมต่อแล้ว'
      : dbStatus === 'connecting'
      ? 'กำลังเชื่อมต่อ jstock_db...'
      : 'โหมดออฟไลน์ (jstock_db ยังไม่เชื่อมต่อ)';

  return (
    <div className="jstock-login-shell">
      {/* ฝั่งซ้าย (~45%): Brand Panel — ซ่อนอัตโนมัติบนมือถือ */}
      <aside className="jstock-login-brand">
        <div style={styles.brandInner}>
          <div style={styles.logoRow}>
            <div style={styles.logoMark}>J</div>
            <span style={styles.logoLabel}>J-Stock</span>
          </div>

          <div style={styles.heroBlock}>
            <h1 style={styles.heroTitle}>J-Stock</h1>
            <p style={styles.heroDesc}>
              ระบบบริหารสต็อกสินค้าและออกเอกสารขายครบวงจร
              ออกแบบมาเพื่อการทำงานที่คล่องตัวของทุกแผนก
            </p>
          </div>

          <div style={styles.featureList}>
            {HIGHLIGHTS.map((item) => (
              <div key={item.title} style={styles.featureItem}>
                <div style={styles.featureIcon}>{item.icon}</div>
                <div>
                  <div style={styles.featureTitle}>{item.title}</div>
                  <div style={styles.featureDesc}>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={styles.brandFooter}>
          {companyInfo.legalName}
        </div>
      </aside>

      {/* ฝั่งขวา (~55%): ฟอร์มเข้าสู่ระบบจัดชิดซ้ายบนพื้นขาวสะอาด */}
      <main className="jstock-login-right">
        <div />

        <div style={styles.formWrap}>
          {/* แสดงโลโก้ขนาดเล็กเฉพาะบนมือถือเมื่อซ่อนฝั่งซ้าย */}
          <div className="jstock-login-mobile-mark">
            <div style={styles.mobileLogoMark}>J</div>
            <span style={styles.mobileLogoText}>J-Stock</span>
          </div>

          <div style={styles.headingBlock}>
            <h2 style={styles.heading}>เข้าสู่ระบบ</h2>
            <p style={styles.subheading}>
              กรอกบัญชีผู้ใช้งานของคุณ ระบบจะนำเข้าสู่หน้างานตามสิทธิ์ให้อัตโนมัติ
            </p>
          </div>

          <form onSubmit={handleSubmit} style={styles.form}>
            <div style={styles.inputGroup}>
              <label htmlFor="login-username" style={styles.label}>
                ชื่อผู้ใช้งาน / อีเมล
              </label>
              <input
                id="login-username"
                type="text"
                placeholder="เช่น admin, sales, account, warehouse"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={styles.input}
                autoComplete="username"
                required
              />
            </div>

            <div style={styles.inputGroup}>
              <label htmlFor="login-password" style={styles.label}>
                รหัสผ่าน
              </label>
              <div style={styles.passwordWrap}>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="กรอกรหัสผ่าน"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ ...styles.input, paddingRight: '44px', width: '100%' }}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="jstock-login-eye"
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeBtn}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  title={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {errorMsg && <div style={styles.errorBox}>{errorMsg}</div>}

            <button
              type="submit"
              disabled={submitting}
              className="jstock-login-submit"
              style={styles.submitBtn}
            >
              {submitting ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>
        </div>

        {/* สถานะการเชื่อมต่อฐานข้อมูลแบบมินิมอลที่มุมล่างขวา */}
        <footer style={styles.statusFooter}>
          <div style={styles.statusRow} title={dbError || statusLabel}>
            <span style={{ ...styles.statusDot, backgroundColor: statusDotColor }} />
            <span style={styles.statusText}>{statusLabel}</span>
            {dbStatus === 'offline' && (
              <span style={styles.statusLinks}>
                <button
                  type="button"
                  onClick={onRetryDb}
                  className="jstock-login-link"
                  style={styles.statusLinkBtn}
                >
                  เชื่อมต่อใหม่
                </button>
                <span style={{ color: '#cbd5e1' }}>·</span>
                <button
                  type="button"
                  onClick={onInitDb}
                  className="jstock-login-link"
                  style={styles.statusLinkBtn}
                >
                  สร้างตาราง DB
                </button>
              </span>
            )}
          </div>
          {dbStatus === 'offline' && dbError && (
            <div style={styles.dbErrText}>{dbError}</div>
          )}
        </footer>
      </main>
    </div>
  );
}

const styles = {
  brandInner: {
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '36px',
    maxWidth: '420px',
  },
  logoRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  logoMark: {
    width: '38px',
    height: '38px',
    borderRadius: '11px',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    border: '1px solid rgba(255, 255, 255, 0.25)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '20px',
    fontWeight: '800',
    color: '#ffffff',
  },
  logoLabel: {
    fontSize: '15px',
    fontWeight: '600',
    letterSpacing: '0.4px',
    color: 'rgba(255, 255, 255, 0.88)',
  },
  heroBlock: {
    marginTop: '12px',
  },
  heroTitle: {
    margin: '0 0 14px',
    fontSize: '52px',
    lineHeight: '1.05',
    fontWeight: '800',
    letterSpacing: '-1.2px',
    color: '#ffffff',
  },
  heroDesc: {
    margin: 0,
    fontSize: '15.5px',
    lineHeight: '1.7',
    color: 'rgba(237, 233, 254, 0.86)',
  },
  featureList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    marginTop: '4px',
  },
  featureItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '14px',
  },
  featureIcon: {
    width: '40px',
    height: '40px',
    flexShrink: 0,
    borderRadius: '11px',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    border: '1px solid rgba(255, 255, 255, 0.18)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#ddd6fe',
  },
  featureTitle: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: '3px',
  },
  featureDesc: {
    fontSize: '13px',
    lineHeight: '1.55',
    color: 'rgba(221, 214, 254, 0.8)',
  },
  brandFooter: {
    position: 'relative',
    zIndex: 1,
    fontSize: '12.5px',
    color: 'rgba(221, 214, 254, 0.68)',
  },
  formWrap: {
    width: '100%',
    maxWidth: '400px',
    textAlign: 'left',
  },
  mobileLogoMark: {
    width: '32px',
    height: '32px',
    borderRadius: '9px',
    background: 'linear-gradient(135deg, #6d28d9, #8b5cf6)',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '17px',
    fontWeight: '800',
  },
  mobileLogoText: {
    fontSize: '20px',
    fontWeight: '800',
    color: '#1e1b4b',
    letterSpacing: '-0.4px',
  },
  headingBlock: {
    marginBottom: '28px',
  },
  heading: {
    margin: '0 0 8px',
    fontSize: '30px',
    fontWeight: '800',
    letterSpacing: '-0.5px',
    color: '#1e1b4b',
  },
  subheading: {
    margin: 0,
    fontSize: '14px',
    lineHeight: '1.6',
    color: '#6b6894',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '7px',
  },
  label: {
    fontSize: '13.5px',
    fontWeight: '600',
    color: '#1e1b4b',
  },
  input: {
    padding: '12px 14px',
    borderRadius: '10px',
    border: '1px solid #ddd6fe',
    fontSize: '14.5px',
    color: '#1e1b4b',
    backgroundColor: '#faf8ff',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  },
  passwordWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  eyeBtn: {
    position: 'absolute',
    right: '6px',
    width: '34px',
    height: '34px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'transparent',
    border: 'none',
    borderRadius: '8px',
    color: '#6b6894',
    cursor: 'pointer',
    padding: 0,
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#b91c1c',
    padding: '10px 13px',
    borderRadius: '10px',
    fontSize: '13px',
    lineHeight: '1.5',
  },
  submitBtn: {
    marginTop: '6px',
    padding: '13px 16px',
    backgroundColor: '#6d28d9',
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    fontSize: '15px',
    fontWeight: '700',
    cursor: 'pointer',
    letterSpacing: '0.1px',
  },
  statusFooter: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '4px',
    paddingTop: '16px',
  },
  statusRow: {
    display: 'inline-flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: '7px',
    fontSize: '12px',
    color: '#6b6894',
  },
  statusDot: {
    width: '7px',
    height: '7px',
    borderRadius: '50%',
    flexShrink: 0,
  },
  statusText: {
    fontWeight: '500',
  },
  statusLinks: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    marginLeft: '4px',
  },
  statusLinkBtn: {
    background: 'transparent',
    border: 'none',
    padding: 0,
    fontSize: '12px',
    fontWeight: '600',
    color: '#6d28d9',
    cursor: 'pointer',
  },
  dbErrText: {
    fontSize: '11px',
    color: '#b45309',
    textAlign: 'right',
    maxWidth: '380px',
  },
};

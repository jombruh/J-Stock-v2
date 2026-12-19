import React from 'react';
import { SHOP_INFO } from '../data/shopInfo';

// หัวเอกสารร้านค้า ใช้ร่วมกันทุกเอกสารที่พิมพ์ (ใบเสนอราคา / ใบวางบิล / ใบเสร็จ / ใบส่งสินค้า)
export default function ShopLetterhead() {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '6px' }}>
      <div
        style={{
          width: '34px',
          height: '34px',
          borderRadius: '9px',
          backgroundColor: '#6d28d9',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          fontSize: '18px',
          flexShrink: 0,
        }}
      >
        J
      </div>
      <div style={{ fontSize: '11.5px', lineHeight: '1.55', color: '#4b4876' }}>
        <div style={{ fontSize: '15px', fontWeight: 800, color: '#1e1b4b' }}>{SHOP_INFO.legalName}</div>
        <div>{SHOP_INFO.address}</div>
        <div>
          เลขประจำตัวผู้เสียภาษี {SHOP_INFO.taxId} · โทร {SHOP_INFO.phone}
        </div>
        <div>
          {SHOP_INFO.email} · {SHOP_INFO.website}
        </div>
      </div>
    </div>
  );
}
